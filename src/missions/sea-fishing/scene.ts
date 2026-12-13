import { swell } from '../../runtime/motion.ts';
import { addDaylight } from '../../runtime/daylight.ts';
import { Effect } from 'effect';
import * as THREE from 'three';
import { acquireRenderer, acquireScene } from '../../runtime/scene-lifecycle.ts';
import { createShapes } from '../../runtime/geometry.ts';
import { createBoulder } from '../../runtime/rocks.ts';
import { createTownHouse, createTownTree } from '../../runtime/town-scenery.ts';
import { cargoBoatOutline, waterStroke } from '../../runtime/boats.ts';
import { createParkingMarker } from '../../runtime/parking.ts';
import { boat, createFishing, fraction, parking, type FishingState, type Stage } from './domain/fishing.ts';
import { dock, point, pose, scales, shore, station, taskPoints, unloadStages, type Point } from './domain/site.ts';
import { distance, type Screen, type Task } from './domain/gesture.ts';
import { group, line, oval, put, vessel } from './vehicles.ts';
import { harbor } from './harbor.ts';
import { catches } from './catch.ts';

export const createFishingScene = (host: HTMLElement, makeRenderer = () => new THREE.WebGLRenderer({ antialias: true })) =>
  Effect.gen(function* () {
    const renderer = yield* acquireRenderer(makeRenderer);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor('#95d8d6');
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-label', '海上捕魚：釣魚、升網、捕蟹、拖網和靠岸');
    host.append(canvas);
    const scene = yield* acquireScene();
    const camera = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.1, 320);
    camera.position.set(0, 84.5, 96);
    camera.lookAt(0, 0.5, 0);
    const site = group(scene, 'bay');
    const sun = addDaylight(scene, [-9, 19, 8], { left: -16, right: 16, top: 16, bottom: -16, far: 70 });
    yield* Effect.addFinalizer(() => Effect.sync(() => sun.shadow.dispose()));
    const shapes = createShapes(), { box, cylinder } = shapes;
    yield* Effect.addFinalizer(() => Effect.sync(() => shapes.disposeMaterials()));
    // A single translucent surface reveals the bottom of the lowered nets.
    const sea = new THREE.PlaneGeometry(340, 340, 1, 20);
    sea.rotateX(-Math.PI / 2);
    const colors = [];
    for (let i = 0; i < sea.attributes.position.count; i++) {
      const z = sea.attributes.position.getZ(i);
      const color = new THREE.Color(z < 0 ? '#278fbc' : z > 0 ? '#a5ddbb' : '#51b9c9');
      colors.push(color.r, color.g, color.b);
    }
    sea.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const water = new THREE.Mesh(sea, new THREE.MeshStandardMaterial({
      vertexColors: true, transparent: true, opacity: 0.64, depthWrite: false,
    }));
    water.position.y = -0.02;
    water.receiveShadow = true;
    water.renderOrder = -1;
    site.add(water);
    box(site, [340, 0.2, 340], [0, -1.48, 0], '#76c4bd').castShadow = false;
    // Keep islands behind the far berth and the entire sweep of the turning bow.
    for (const [x, z, size] of [[-9.8, -9, 1], [10.7, -10.6, 1.4], [-6.8, -19.3, 1.6]]) {
      const island = group(site);
      island.position.set(x, 0, z);
      island.scale.setScalar(size);
      oval(island, shapes, [3.47, 0.26, 2.04], [0.19, -0.13, 0.12], '#a1dcca');
      const beach = oval(island, shapes, [2.92, 0.47, 1.67], [0, 0, 0], '#ebcd99');
      beach.rotation.y = x < 0 ? 0.2 : -0.29;
      oval(island, shapes, [1.76, 0.33, 1.03], [x < 0 ? -0.6 : 0.66, 0.224, -0.27], '#a8c586');
      for (const i of [-1, 0, 1]) {
        if (x > 0 && i < 0) continue;
        const tree = createTownTree(shapes, i !== 0, i === 0 ? 'palm' : 'broadleaf');
        tree.scale.setScalar(i === 0 ? 0.74 : 0.51);
        tree.position.set(i * 1.1, 0.31, i * 0.32 - 0.2);
        island.add(tree);
        const rock = createBoulder(shapes, i ? 0.37 : 0.55, i);
        rock.position.set(1.5 + i * 0.61, 0.24, 0.81 - i * 0.44);
        island.add(rock);
      }
    }
    for (const x of [-6.8, 7.65]) {
      for (let i = 0; i < 4; i++) {
        const rock = createBoulder(shapes, i === 1 ? 0.54 : 0.32, i);
        rock.position.set(x + i * 0.46, -0.95, 2.9 + Math.cos(i) * 0.44);
        site.add(rock);
      }
    }
    box(site, [300, 0.56, 140], [0, 0.05, shore + 70], '#efd19b');
    // On tall screens the quay continues into the fishing village.
    for (const x of [-7.7, 5.6]) {
      const house = createTownHouse(shapes, '#f1d5ae', x < 0 ? '#a7b4a6' : '#d08c70');
      house.position.set(x, 0.32, 17);
      house.rotation.y = x < 0 ? 0.28 : -0.25;
      site.add(house);
      for (let i = 0; i < 3; i++) {
        const tree = createTownTree(shapes);
        tree.position.set(x + (i === 0 ? -3.6 : 3.9), 0.33, 14.7 + 2.1 * i);
        tree.scale.setScalar(0.69 + 0.1 * i);
        site.add(tree);
      }
    }
    for (let i = 0; i < 28; i++) box(site, [0.77, 0.18, 3.44], [(i - 13.5) * 0.8, 0.38, shore + 1.72], i % 3 ? '#cf9969' : '#dba878');
    box(site, [22.4, 0.53, 0.18], [0, 0.19, shore], '#a97454');
    for (const x of [-10, -7.7, -4.8, 2.95, 5.5, 9.9]) {
      box(site, [0.85, 0.38, 0.18], [x, 0.22, shore - 0.15], '#627582');
      box(site, [0.35, 0.3, 0.4], [x, 0.55, shore + 0.26], '#7e8a7b');
      cylinder(site, 0.12, 0.32, [x, 0.86, shore + 0.26], '#677976', 8);
    }
    for (const x of [-9.45, 8.45]) {
      for (const dz of [0, 0.75]) cylinder(site, 0.36, 0.72, [x, 0.84, 7.6 + dz], '#527e87', 10);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.125, 7, 18), shapes.material('#ec674e'));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 1.26, 7.96);
      site.add(ring);
      for (const k of [-1, 1]) box(site, [0.17, 0.25, 0.26], [x, 1.26, 7.96 + 0.46 * k], '#fff4cd');
    }
    const hawsers = group(site, 'mooring-lines');
    const moor = [-1, 1].map(() => line(hawsers, shapes, 0.043, '#97704e'));
    const waves = Array.from({length: 72}, (_, i) => waterStroke(site, 0.5 + i % 4 * 0.22));
    const wake = group(site);
    const foam = Array.from({length: 12}, () => waterStroke(wake, 0.65));
    const boats = scales.map((_, n) => vessel(site, shapes, n));
    const animateCatch = catches(site, shapes, boats);
    const animateHarbor = harbor(site, shapes);
    const confetti = Array.from({length: 54}, (_, i) => box(site, [0.14, 0.2, 0.045], [0, 0, 0], ['#f7bb3f','#fff7c9','#eb7768','#73a798'][i%4]));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const hull = cargoBoatOutline().getPoints().slice(0, -1);
    function berth(p: Stage, next: Stage, at: Point, choice?: number) {
      const k = scales[boat(p)];
      const guide = createParkingMarker(site, 'berth-' + p + (choice ?? ''), hull.map(v =>
        new THREE.Vector2(v.x * k * 1.13, v.y * k * 1.22)), new THREE.Vector3(at.x, 0.025, at.z));
      if (p === 'dock') guide.mesh.rotation.z = Math.PI;
      return (s: FishingState, time: number) => {
        const selected = choice === undefined || (s.phase === p ? Number(s.offset > 0) : s.school) === choice;
        const aligned = s.travel === 1 && s.contact;
        guide.update(time, s.phase === p ? aligned ? selected ? 'aligned' : undefined :
          s.action === 'ready' ? 'ready' : 'dragging' : s.phase === next && selected ? 'parked' : undefined);
      };
    }
    const markers = [berth('sail', 'cast', point(0, 0, -2.7)), berth('choose', 'unfold', station(0), 0),
      berth('choose', 'unfold', station(1), 1), berth('reef', 'pot', point(0, 0, -2.7)), berth('dock', 'unload', dock)];
    let width = 1, height = 1, scale = 1, edge = 17;
    function resize() {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      width = r.width; height = r.height;
      const h = Math.max(15.65, 22.4 * height / width);
      scale = height / h;
      edge = width / scale / 2 + 5.5;
      Object.assign(camera, { left: -width / scale / 2, right: width / scale / 2, top: h / 2, bottom: -h / 2 });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      renderer.setSize(width, height);
    }
    const observer = yield* Effect.acquireRelease(Effect.sync(() => new ResizeObserver(resize)), v => Effect.sync(() => v.disconnect()));
    observer.observe(host);
    resize();
    let last: Point | undefined, strength = 0;
    function render(s: FishingState, time: number) {
      const n = boat(s.phase), p = pose(s, edge);
      site.scale.x = s.round.layout ? -1 : 1;
      const t = reduced.matches ? 0 : time;
      const offshore = Math.min(1, Math.max(0, (dock.z - p.z) / 3));
      boats.forEach(({ root, crew }, i) => {
        root.visible = n === i;
        if (!root.visible) return;
        put(root, p); root.rotation.y = p.yaw;
        root.position.y += offshore * swell(t);
        crew.look(t, n, n === 3 ? -0.43 : 0.38, offshore === 0);
        const pull = s.phase === 'pull' || s.phase === 'lift' || s.phase === 'haul' ? s.travel : 0;
        crew.arm.rotation.x = -0.24 - 1.16 * Math.sin(Math.PI * pull);
        crew.otherArm.rotation.x = crew.arm.rotation.x * 0.79;
        const welcome = s.phase === 'complete' ? (reduced.matches ? 1 : Math.min(1, s.elapsed / 0.85)) : 0;
        crew.root.rotation.y = Math.PI * welcome;
        crew.arm.rotation.z = welcome * (2.38 + 0.36 * Math.sin(t * 4.5));
      });
      const unloading = fraction(s, unloadStages[n]);
      hawsers.visible = unloading > 0 && (unloading < 0.94 || n === 3);
      if (hawsers.visible) moor.forEach((draw, i) => {
        draw(point(dock.x + (i ? 3.5 : -2.5) * scales[n], 0.82 * scales[n], dock.z + 1.55 * scales[n]),
          point(i ? 2.95 : -4.8, 0.84, shore + 0.26));
      });
      animateCatch(s, time, reduced.matches);
      animateHarbor(s, time, reduced.matches, camera.right);
      markers.forEach(update => update(s, time));
      waves.forEach((w, i) => {
        const u = (t / 12 + i * 0.137) % 1, fade = Math.sin(u * Math.PI);
        w.position.set(-16 + (i * 7 % 11) * 3.1 + (u - 0.5) * 2.3, 0.012, 5.8 - Math.floor(i / 11) * 2.9 - (i % 4) * 0.56);
        w.material.opacity = fade * 0.32;
        w.scale.x = 0.7 + fade * 0.5;
      });
      const moving = last && Math.hypot(p.x - last.x, p.z - last.z) > 0.0001;
      last = p;
      strength += ((moving ? 1 : 0) - strength) * 0.13;
      wake.visible = !reduced.matches && strength > 0.01;
      put(wake, p); wake.rotation.y = p.yaw;
      foam.forEach((w, i) => {
        const row = Math.floor(i / 2), sign = i % 2 ? 1 : -1;
        w.position.set(-4 * scales[n] - row * 0.48 - (t * 0.35) % 0.5, 0.02, sign * (scales[n] + row * 0.14));
        w.rotation.y = sign * 0.28;
        w.material.opacity = strength * (1 - row / 6) * 0.56;
      });
      confetti.forEach((m, i) => {
        const k = (s.elapsed - (i % 9) * 0.07) / 2.18;
        m.visible = s.phase === 'complete' && !reduced.matches && k > 0 && k < 1;
        if (!m.visible) return;
        m.position.set(Math.sin(13 * i) * 9, 8 - k * 7, Math.cos(i) * 4);
        m.rotation.set(s.elapsed, i, s.elapsed); m.scale.setScalar(Math.sin(k * Math.PI));
      });
      renderer.render(scene, camera);
    }
    function screen(s: FishingState, p: Point) {
      const v = new THREE.Vector3(s.round.layout ? -p.x : p.x, p.y, p.z).project(camera);
      return { x: (v.x + 1) * width / 2, y: (1 - v.y) * height / 2 };
    }
    function task(s: FishingState): Task | undefined {
      const points = taskPoints(s);
      if (!points) return;
      const goals = points.goals.map(p => screen(s, p));
      const origin = screen(s, taskPoints(createFishing(s.phase, s.round, s))!.from);
      const from = screen(s, points.from);
      // A nearly finished lift still has a visible upward stroke after a reload.
      const nearest = goals.reduce((a, b) => distance(a, from) < distance(b, from) ? a : b);
      if (distance(nearest, from) < 18) {
        const k = 20 / Math.max(1, distance(nearest, origin));
        from.x = nearest.x + k * (origin.x - nearest.x);
        from.y = nearest.y + k * (origin.y - nearest.y);
      }
      return { from, goals, origin, size: Math.max(36, Math.min(82, scale * 2.25)) };
    }
    function hit(s: FishingState, at: Screen, task: Task) {
      if (distance(at, task.from) <= Math.max(48, task.size * 0.76)) return true;
      const p = pose(s);
      if (parking(s.phase) || s.phase === 'tow') {
        const k = scale * scales[boat(s.phase)];
        return Math.abs(at.x - task.from.x) <= k * 4.2 && Math.abs(at.y - task.from.y) < k * 2.1;
      }
      if (s.phase === 'reel' || s.phase === 'reel-last') {
        const rod = screen(s, point(p.x - 0.52, 1.21, p.z));
        return distance(at, rod) <= Math.max(48, scale * 1.7);
      }
      return false;
    }
    return { canvas, render, task, hit };
  });
export type FishingScene = Effect.Success<ReturnType<typeof createFishingScene>>;
