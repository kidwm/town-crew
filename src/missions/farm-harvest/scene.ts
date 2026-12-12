import { Effect } from 'effect';
import * as THREE from 'three';
import { acquireRenderer, acquireScene } from '../../runtime/scene-lifecycle.ts';
import { releaseAll } from '../../runtime/cleanup.ts';
import { createShapes } from '../../runtime/geometry.ts';
import { after, clamp, type FarmState, fraction, index, lifting, manual, other, type Row, rows, type Stage } from './domain/farm.ts';
import {
  balePose,
  crop,
  cutEnd,
  deck,
  depth,
  fieldPose,
  loaderPose,
  radius,
  road,
  rollX,
  segment,
  slots,
  tractorEnd,
  truckX,
} from './domain/site.ts';
import { createBale, createBaleLoader, createCombine, createTractor, createTrucks } from './vehicles.ts';
import { createParkingBay } from '../../runtime/parking.ts';
import { createField } from './field.ts';

import type { Point, Task } from './domain/gesture.ts';
const half = Math.PI / 2;

export const createFarmScene = (host: HTMLElement, makeRenderer = () => new THREE.WebGLRenderer({ antialias: true })) =>
  Effect.gen(function* () {
    const renderer = yield* acquireRenderer(makeRenderer);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor('#cadcb2');
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-label', '農場收穫：拖車收稻子、捲稻草，裝上貨車運走');
    host.append(canvas);
    const scene = yield* acquireScene(), camera = new THREE.OrthographicCamera(-12, 12, 9, -9, 0.1, 250);
    camera.position.set(3, 36, 39);
    camera.lookAt(0, 0.75, 0.25);
    const site = new THREE.Group();
    scene.add(site);
    scene.add(new THREE.HemisphereLight('#fff7df', '#a4b49d', 2.28));
    const sun = new THREE.DirectionalLight('#fff1d7', 2.42);
    sun.position.set(-14, 25, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.035;
    Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 18, bottom: -18, far: 90 });
    yield* Effect.addFinalizer(() => Effect.sync(() => sun.shadow.dispose()));
    scene.add(sun);
    const shapes = createShapes();
    yield* Effect.addFinalizer(() => Effect.sync(() => shapes.disposeMaterials()));
    const batches: THREE.InstancedMesh[] = [];
    yield* Effect.addFinalizer(() => Effect.sync(() => releaseAll(batches.map((m) => () => m.dispose()))));
    const field = createField(site, shapes, batches);
    // At the stop the grain truck's chassis is centred 0.85 units towards the cab.
    const parking = createParkingBay(site, 'grain-parking-bay', 5.2, 3.12, -0.85, 0.012, road);
    const grainBay = parking.mesh;
    const combine = createCombine(shapes), tractor = createTractor(shapes), loader = createBaleLoader(shapes);
    const { truck, flat, straps, fill } = createTrucks(shapes);
    const bales = { near: createBale(shapes), far: createBale(shapes) };
    site.add(combine.root, tractor.root, loader.root, truck.root, flat.root, bales.near, bales.far);
    combine.table.name = 'header';
    combine.tip.name = 'auger-tip';
    tractor.hatch.name = 'baler-gate';
    bales.near.name = 'near-bale';
    bales.far.name = 'far-bale';
    const seeds = Array.from(
      { length: 46 },
      (_, i) => shapes.box(site, [0.063, 0.138, 0.065], [0, 0, 0], i % 2 ? '#ffe374' : '#e9a039'),
    );
    const confetti = Array.from(
      { length: 54 },
      (_, i) => shapes.box(scene, [0.13, 0.19, 0.05], [0, 0, 0], ['#efa15a', '#ef876c', '#eae3b3', '#81ac9a'][i % 4]),
    );
    let width = 1, height = 1, edge = 21, scale = 1;
    function resize() {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      width = r.width;
      height = r.height;
      const h = Math.max(16.7, 24.2 * height / width);
      scale = height / h;
      edge = width / scale / 2 + 6.5;
      Object.assign(camera, { left: -width / scale / 2, right: width / scale / 2, top: h / 2, bottom: -h / 2 });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      renderer.setSize(width, height);
    }
    const observer = yield* Effect.acquireRelease(
      Effect.sync(() => new ResizeObserver(resize)),
      (v) => Effect.sync(() => v.disconnect()),
    );
    observer.observe(host);
    resize();

    function render(s: FarmState, time: number) {
      const f = (p: Stage) => fraction(s, p);
      const during = (start: Stage, end: Stage) => index(s.phase) >= index(start) && !after(s, end);
      site.scale.x = s.round.layout ? -1 : 1;
      field(s, time);
      combine.root.visible = !after(s, 'combine-out');
      tractor.root.visible = during('tractor-in', 'tractor-out');
      truck.root.visible = during('truck-in', 'truck-out');
      parking.update(time, s.phase === 'park'
        ? s.action === 'ready' ? 'ready' : s.travel === 1 && s.contact ? 'aligned' : 'dragging'
        : s.phase === 'pipe' ? 'parked' : undefined);
      flat.root.visible = during('flat-in', 'depart');
      loader.root.visible = during('loader-in', 'loader-out');
      const load = segment(f('unload'), 0.04, 0.98);
      if (combine.root.visible) {
        const c = fieldPose(s, false, edge);
        combine.root.position.set(c.x, 0, c.z);
        combine.root.rotation.y = c.yaw;
        combine.roll(c.distance);
        combine.table.position.y = 0.07 + 0.48 * (1 - segment(f('align'), 0.7, 1) + segment(f('turn'), 0, 0.2) -
              segment(f('turn'), 0.8, 1) + segment(f('dock'), 0, 0.15));
        combine.pipe.rotation.y = half * (f('pipe') - segment(f('combine-out'), 0, 0.31));
        combine.tank((crop(s, 'near').grain + crop(s, 'far').grain) * 0.5 * (1 - load));
      }
      const tx = truckX(s, false, edge), fx = truckX(s, true, edge);
      truck.root.position.set(tx, 0, road);
      truck.roll(tx);
      fill(load);
      flat.root.position.set(fx, 0, road);
      flat.roll(fx);
      straps.forEach((strap, i) => {
        const t = segment(f('secure'), 0.31 * i, 0.69 + 0.31 * i);
        strap.visible = t > 0;
        strap.scale.y = t;
      });
      const tip = combine.tip.getWorldPosition(new THREE.Vector3());
      seeds.forEach((seed, i) => {
        const t = f('unload') * 7 - i / seeds.length;
        seed.visible = t > 0 && t < 6;
        if (!seed.visible) return;
        const k = t % 1;
        seed.position.set(
          tip.x * site.scale.x + Math.sin(i * 177) * (0.08 + k * 0.43),
          tip.y - k ** 1.65 * (tip.y - 1.56 - 0.66 * load),
          tip.z + Math.cos(i * 33) * (0.07 + k * 0.3),
        );
      });
      if (tractor.root.visible) {
        const tr = fieldPose(s, true, edge);
        tractor.root.position.set(tr.x, 0, tr.z);
        tractor.root.rotation.y = tr.yaw;
        tractor.hitch.rotation.y = tr.hinge;
        tractor.roll(tr.distance);
        const second = after(s, 'roll'), row = second ? other(s.baleFirst!) : s.baleFirst ?? 'near';
        const a = f(second ? 'gate-last' : 'gate'), close = segment(f(second ? 'tractor-out' : 'tractor-turn'), 0, 0.2);
        tractor.hatch.rotation.z = -1.3 * (a - close);
        const size = Math.sqrt(crop(s, row).roll);
        tractor.window.visible = size > 0 && !f(second ? 'roll-last' : 'roll');
        tractor.window.scale.set(size, size, 1);
        tractor.window.rotation.z = -size * 10;
      }
      if (loader.root.visible) {
        const l = loaderPose(s, edge);
        loader.root.position.set(l.x - Math.cos(l.yaw) * l.reach, 0, l.z + Math.sin(l.yaw) * l.reach);
        loader.root.rotation.y = l.yaw;
        loader.pose(l.lift, 0, 0, l.distance);
        loader.grip(l.grip, l.fold);
      }
      for (const row of rows) {
        const bale = bales[row];
        bale.visible = f(row === s.baleFirst ? 'roll' : 'roll-last') > 0 && s.phase !== 'complete';
        if (bale.visible) {
          const b = balePose(s, row, edge);
          bale.position.set(b.x, b.y, b.z);
          bale.rotation.set(0, b.yaw ?? 0, b.spin);
        }
      }
      confetti.forEach((c, i) => {
        c.visible = s.phase === 'complete';
        if (!c.visible) return;
        c.position.set(10.6 * Math.sin(i * 24) + Math.cos(time + i), 11 - (time * 2 + i * 0.9) % 11, 3 + Math.cos(i) * 3);
        c.rotation.set(time + i, i, time * 2);
      });
      renderer.render(scene, camera);
    }

    function screen(node: THREE.Object3D, x = 0, y = 0, z = 0) {
      const v = node.localToWorld(new THREE.Vector3(x, y, z)).project(camera);
      return { x: (1 + v.x) * width / 2, y: (1 - v.y) * height / 2 };
    }
    const point = (x: number, y: number, z: number) => screen(site, x, y, z);
    function task(s: FarmState): Task | undefined {
      if (!manual(s.phase) || s.action === 'auto') return;
      const phase = s.phase;
      const goal = (from: Point, to: Point, size = 1.4) => {
        // A cancelled drag may leave the vehicle exactly at the handoff line.
        // Give the next finger a short, visible continuation in that direction.
        if (Math.hypot(from.x - to.x, from.y - to.y) < 20) {
          const forward = phase === 'cut' || phase === 'bale';
          const sign = (s.round.layout ? -1 : 1) * (forward ? 1 : -1);
          if (phase === 'pipe' || phase.startsWith('carry')) to = { x: from.x, y: from.y + 21 };
          else to = { x: from.x + 21 * sign, y: from.y };
        }
        return { from, goals: [to], size: size * scale };
      };
      if (phase === 'choose' || phase === 'straw') {
        const cut = phase === 'choose';
        return {
          from: screen(cut ? combine.root : tractor.root, 0, 1.4),
          goals: rows.map((row) => ({ ...point(-4.25, cut ? 0.86 : 0.22, depth(row)), row })),
          size: scale * 1.55,
        };
      }
      if (phase === 'pick' || phase === 'last') {
        return {
          from: screen(loader.root, 0, 1.22),
          goals: rows.filter((row) => row !== s.loadFirst).map((row) => ({ ...point(rollX(s, row), radius, depth(row)), row })),
          size: 1.9 * scale,
        };
      }
      if (lifting(phase)) {
        const from = screen(tractor.handle);
        return goal(from, { x: from.x, y: from.y - Math.max(22, Math.min(from.y - 65, (1 - s.travel) * 2.65 * scale)) });
      }
      if (phase === 'pipe') return goal(screen(combine.tip), screen(truck.root, 0, 1.87), 1.97);
      if (phase === 'park') {
        // On a short resume, start the hand farther back on the chassis.
        // The bay and the end of the arrow always stay fixed on the road.
        const from = screen(truck.root, grainBay.position.x), to = screen(grainBay);
        const start = Math.hypot(from.x - to.x, from.y - to.y) < 20
          ? screen(truck.root, grainBay.position.x + 21 / scale)
          : from;
        return { from: start, goals: [to], size: 5.2 * scale };
      }
      if (phase === 'haul' || phase === 'dispatch') {
        const model = phase === 'dispatch' ? flat : truck;
        return goal(screen(model.root, -0.6, 1.32), point(-6.1, 1.32, road));
      }
      if (phase === 'carry' || phase === 'carry-last') {
        const l = loaderPose(s, edge);
        return goal(point(l.x, l.height, l.z), point(slots[Number(phase === 'carry-last')], deck + radius, road), 1.81);
      }
      const cutting = phase === 'cut' || phase === 'back', back = phase === 'back' || phase === 'again';
      const model = cutting ? combine : tractor;
      return goal(screen(model.root, 0, 1.3), point((back ? -1 : 1) * (cutting ? cutEnd : tractorEnd), 1.3, model.root.position.z));
    }
    function hit(s: FarmState, start: Point, t: Task) {
      const pad = Math.max(27, scale * 0.84);
      if (Math.hypot(start.x - t.from.x, start.y - t.from.y) <= pad) return true;
      const p = s.phase;
      const node = p === 'pipe'
        ? combine.pipe
        : lifting(p)
        ? tractor.hatch
        : p === 'park' || p === 'haul'
        ? truck.root
        : p === 'dispatch'
        ? flat.root
        : after(s, 'loader-in')
        ? loader.root
        : after(s, 'tractor-in')
        ? tractor.root
        : combine.root;
      const bounds = new THREE.Box3().setFromObject(node);
      const projected = new THREE.Box2();
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            const b = screen(scene, x, y, z);
            projected.expandByPoint(new THREE.Vector2(b.x, b.y));
          }
        }
      }
      return projected.expandByScalar(clamp(17 / scale) * scale).containsPoint(new THREE.Vector2(start.x, start.y));
    }
    return { canvas, render, task, hit };
  });
export type FarmScene = Effect.Success<ReturnType<typeof createFarmScene>>;
