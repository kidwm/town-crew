import { addDaylight, addGround } from '../../runtime/daylight.ts';
import { createParkingBay, parkingGrip } from '../../runtime/parking.ts';
import { Effect } from 'effect';
import { acquireRenderer, acquireScene } from '../../runtime/scene-lifecycle.ts';
import * as THREE from 'three';
import { motionPreference, rebound } from '../../runtime/motion.ts';
import { createShapes } from '../../runtime/geometry.ts';
import { createBoulder } from '../../runtime/rocks.ts';
import { createDumpTruck } from '../../runtime/dump-truck.ts';
import { createExcavatorModel } from '../../runtime/excavator-model.ts';
import { createSweeper } from '../../runtime/sweeper.ts';
import { createCar } from '../../runtime/car.ts';
import { createPerson } from '../../runtime/emergency-models.ts';
import { createTownTree } from '../../runtime/town-scenery.ts';
import { createTrafficCone } from '../../runtime/traffic-cone.ts';
import { createRoadBarrier } from '../../runtime/road-barrier.ts';
import { PASSENGER_PALETTES } from '../../runtime/passenger-palettes.ts';
import { createBulldozer, bulldozerPose, createLoader, createSoilPile, createMountainShuttle } from './vehicles.ts';
import { roadSections, roadMarkings, mountainLane, traffic } from './domain/road.ts';
import { brushEdgeX, residueXs, sweeperPose } from './sweep.ts';
import { stageOrder, rocks, cargo, smooth, mix, canGrab, PUSH_Z, PUSH_HEADING, pushPoint, soilPoint, ARM_Z, BED, CARRY_HEIGHT, HAUL_START, HAUL_END, SWEEP_START, SWEEP_END, GUARDRAIL_Z } from './domain/mountain.ts';
import { approachLimit, loaderPose, wheelTravel, soilRemaining, soilInTruck, POUR_START, POUR_END, LOADER_DOCK } from './domain/loader.ts';
import type { SoilId } from './domain/loader.ts';
import type { MountainState, Point } from './domain/mountain.ts';
import { dragHintCycleLength, type DragHint } from '../../runtime/drag-hint.ts';
interface Screen { x: number; y: number }

export const createMountainScene = (host: HTMLElement, makeRenderer = () => new THREE.WebGLRenderer({ antialias: true })) => Effect.gen(function* () {
  const renderer = yield* acquireRenderer(makeRenderer); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearColor('#d4e7e3');
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.setAttribute('aria-label', '山路搶通：推土機集中土石、鏟裝機鏟土裝車、挖土機裝大石頭、砂石車清運、清掃車刷乾淨'); host.append(canvas);
  const scene = yield* acquireScene();
  const site = new THREE.Group(); scene.add(site);
  const camera = new THREE.OrthographicCamera(-14, 14, 9, -9, 0.1, 200); camera.position.set(8, 19, 30); camera.lookAt(0, 0.4, -0.8);
  const sun = addDaylight(scene, [-8, 17, 10], { left: -25, right: 25, top: 24, bottom: -24, far: 60 });
  yield* Effect.addFinalizer(() => Effect.sync(() => sun.shadow.dispose()));
  const shapes = createShapes();
  const reduced = motionPreference();
  yield* Effect.addFinalizer(() => Effect.sync(() => shapes.disposeMaterials()));
  const { box, material } = shapes;
  addGround(site, 150, -0.17, '#b6cc9b');
  const outline = new THREE.Shape();
  roadSections.forEach(({ x, far }, i) => i ? outline.lineTo(x, -far) : outline.moveTo(x, -far));
  for (const { x, near } of [...roadSections].reverse()) outline.lineTo(x, -near);
  outline.closePath();
  const roadGeometry = new THREE.ShapeGeometry(outline); roadGeometry.rotateX(-Math.PI / 2);
  const road = new THREE.Mesh(roadGeometry, material('#a1a794')); road.position.y = 0.02; road.receiveShadow = true; site.add(road);
  // Excavator loads the original-size truck first, then leaves its rear clear for the loader.
  box(site, [16.3, 0.12, 3.35], [0.6, -0.05, -4.35], '#c8b895');
  const divider = new THREE.Group();
  for (const { x, z, heading } of roadMarkings()) {
    box(divider, [1, 0.012, 0.095], [x, 0.03, z], '#f4e9ca').rotation.y = heading;
  }
  shapes.fuse(divider);
  site.add(divider);
  // One continuous silhouette, with broad facets behind the lighter grass verge.
  const ridge = new THREE.Group();
  const peaks = [[-24, 2.8], [-16, 3.1], [-12, 4.6], [-9, 4.4], [-5, 3.1],
    [-1, 5.1], [1, 5.35], [5, 3.7], [9, 4.32], [14, 2.8], [18, 4.7], [25, 3.1]];
  function slope(front: number[][], back: number[][], color: string) {
    const points: number[] = [];
    for (let i = 1; i < front.length; i++) {
      points.push(...front[i - 1], ...front[i], ...back[i], ...front[i - 1], ...back[i], ...back[i - 1]);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.computeVertexNormals();
    ridge.add(new THREE.Mesh(geometry, material(color)));
  }
  const shoulder = peaks.map(([x, h], i) => [x + Math.sin(i * 3.7), h * 0.55, -9.7 + Math.sin(i * 1.5)]);
  const verge = peaks.map(([x, h], i) => [x, h * 0.31, -8 + 0.37 * Math.cos(i * 2)]);
  // Offset the distant crest, the cliff face and the foot of the bank.
  slope(peaks.map(([x], i) => [x, 1.2, -12 + Math.cos(i)]),
    peaks.map(([x, h], i) => [x - 2.7, h * 1.39 + 1.52, -17 + Math.sin(i)]), '#8fafa9');
  slope(shoulder, peaks.map(([x, h], i) => [x, h, -13 + Math.cos(i * 3)]), '#8cae9f');
  slope(verge, shoulder, '#85a88e');
  slope(peaks.map(([x], i) => [x, -0.2, -6.45 + 0.35 * Math.sin(i * 2.5)]), verge, '#9bb97e');
  for (const [x, width, height] of [[-11.6, 2.2, 1.4], [-5.88, 2.1, 1], [-2.95, 1.66, 1.33], [3.26, 1.57, 0.75], [9.68, 1.93, 1.22]]) {
    for (const [i, color] of ['#8b8373', '#b19e81', '#c0b090', '#90ae72'].entries()) {
      const seam = new THREE.Mesh(new THREE.DodecahedronGeometry(1), material(color));
      seam.scale.set(width * (1 - i * 0.068), height * (i === 3 ? 0.237 : 0.438), 0.98);
      seam.rotation.set(0.07, 0.176 * Math.sin(x + i), 0.113 * Math.sin(x));
      seam.position.set(x + i * 0.121, height * (0.176 + i * 0.466), -7.26 - i * 0.41);
      ridge.add(seam);
    }
    for (const dir of [-1, 1]) shapes.oval(ridge, [0.63, 0.39, 0.44], [x + dir * width * 0.75, 0.21, -6.9], '#779c6b');
  }
  for (const [x, h] of [[-10.5, 0.79], [-8.1, 0.93], [-7.1, 0.59], [0.12, 0.88], [1.09, 0.61], [5.2, 0.81], [10.76, 0.97]]) {
    const pine = createTownTree(shapes, x > 0, 'pine');
    pine.scale.setScalar(h); pine.position.set(x, 0.61, -7.8); site.add(pine);
  }
  shapes.fuse(ridge);
  site.add(ridge);
  for (const [x, z, scale] of [[-8.5, -6.32, 0.8], [11.6, -6.18, 0.85], [13.3, -6.28, 1], [-12, 8, 0.75], [12, 9, 0.8]]) {
    const tree = createTownTree(shapes, x > 0, z < 0 ? 'pine' : 'broadleaf'); tree.position.set(x, 0, z); tree.scale.setScalar(scale); site.add(tree);
  }
  for (let x = -7; x <= 7; x += 1.75) {
    box(site, [0.12, 0.78, 0.12], [x, 0.35, GUARDRAIL_Z], '#899b8c');
    shapes.panel(site, [1.8, 0.17, 0.1], [x + 0.7, 0.65, GUARDRAIL_Z], '#d5d6ba');
  }
  const gates = traffic[0].gates.map(() => {
    const barrier = createRoadBarrier(shapes), cone = createTrafficCone(shapes);
    site.add(barrier, cone);
    return { barrier, cone };
  });
  const parking = createParkingBay(site, 'loader-parking', 4.45, 2.5, LOADER_DOCK.x - 0.45, 0.05, LOADER_DOCK.z);
  const dozer = createBulldozer(shapes), loader = createLoader(shapes), excavator = createExcavatorModel(shapes), truck = createDumpTruck(shapes, true), sweeper = createSweeper(shapes), car = createCar(shapes);
  [dozer.root, loader.root, excavator.root, truck.root, sweeper.root, car.root].forEach(v => site.add(v)); truck.cargo.visible = false;
  car.root.name = 'mountain-car'; car.root.scale.setScalar(0.72);
  const shuttle = createMountainShuttle(shapes); site.add(shuttle.root);
  const workers = [createPerson(shapes, true), createPerson(shapes, true)]; workers.forEach((w, i) => { w.root.position.set(6.7 + i * 0.85, 0, -6.3); site.add(w.root); });
  const boulders = ['#887262', '#756b66', '#817366'].map((color, i) => {
    const b = createBoulder(shapes, 0.57, i);
    b.material = shapes.material(color);
    b.scale.set(1 + 0.12 * (1 - i), 1 - 0.08 * Math.abs(i - 1), 0.96 + 0.04 * i);
    site.add(b);
    return b;
  });
  const traces = PUSH_Z.map(() => shapes.oval(site, [0.82, 0.012, 0.54], [0, 0.028, 0], '#ae9572'));
  const soil = PUSH_Z.map((_, row) => { const root = createSoilPile(shapes, row); site.add(root); return root; });
  const residues = residueXs.map((x, i) => {
    const root = new THREE.Group(); site.add(root); root.position.set(x, 0.04, 1.75 + Math.floor(i / 8) * 0.75 + Math.cos(i) * 0.12);
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.31, 7), material('#b69c76')); patch.rotation.x = -Math.PI / 2; patch.rotation.z = i * 0.7; patch.scale.set(1.2, 0.65, 1); patch.position.y = 0.015; root.add(patch);
    for (let j = 0; j < 3; j++) { const pebble = createBoulder(shapes, 0.065, i + j); pebble.position.set(j * 0.11 - 0.12, 0.045, Math.sin(i + j) * 0.12); root.add(pebble); }
    return root;
  });
  const dust = Array.from({ length: 12 }, (_, i) => { const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), material('#d5bd91')); site.add(puff); return puff; });
  const soilStream = Array.from({ length: 28 }, (_, i) => {
    const grain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 + i % 3 * 0.025, 0), material(i % 4 ? '#bb9870' : '#9f947d'));
    grain.castShadow = true; site.add(grain); return grain;
  });
  const confetti = Array.from({ length: 28 }, (_, i) => box(site, [0.13, 0.13, 0.05], [0, 0, 0], ['#edba63', '#8bb6a1', '#df9b81'][i % 3]));
  const resize = yield* Effect.acquireRelease(Effect.sync(() => new ResizeObserver(() => {
    const r = host.getBoundingClientRect(); if (!r.width || !r.height) return;
    // The work apron sets the width, not the mountain peaks or road extensions.
    const aspect = r.width / r.height, height = Math.max(15, 22 / aspect);
    camera.left = -height * aspect / 2; camera.right = height * aspect / 2; camera.top = height / 2; camera.bottom = -height / 2;
    camera.updateProjectionMatrix(); renderer.setSize(r.width, r.height);
  })), value => Effect.sync(() => value.disconnect()));
  resize.observe(host);
  let roundSide = 1, previousTime = 0, loaderRoll = 0;
  const exit = () => Math.max(19, camera.right + 8);
  function screen(p: Point): Screen {
    camera.updateMatrixWorld(true); const r = canvas.getBoundingClientRect(), v = new THREE.Vector3(p.x * roundSide, p.y, p.z).project(camera);
    return { x: (v.x + 1) * r.width / 2, y: (1 - v.y) * r.height / 2 };
  }
  const pushPose = (s: MountainState): Point => pushPoint(s.pushIndex, s.pushes[s.pushIndex]);
  function task(s: MountainState) {
    if (s.phase === 'load-soil') {
      const pose = loaderPose(s), id = s.loaderSelected ?? ([0, 1] as const).find(id => !s.soilLoaded.includes(id)) ?? 0;
      const from = screen({ ...pose.point, y: 1.1 });
      const to = s.loaderDocked ? { x: from.x, y: from.y - Math.min(130, Math.max(80, canvas.clientHeight * 0.18)) } : screen(s.loaderCarrying ? { ...LOADER_DOCK, y: 0.15 } : soilPoint(id));
      return { from, to, value: s.loaderTravel };
    }
    if (s.phase === 'excavate') {
      const remaining = rocks(s.round).map((p, i) => ({ p, i })).filter(v => !s.delivered.includes(v.i));
      remaining.sort((a, b) => Math.hypot(a.p.x - s.bucket.x, a.p.z - s.bucket.z) - Math.hypot(b.p.x - s.bucket.x, b.p.z - s.bucket.z));
      const to = s.carried !== null ? BED : remaining[0]?.p ?? BED;
      return { from: screen(s.bucket), to: screen(to), value: 0 };
    }
    if (s.phase === 'push') return { from: screen(pushPose(s)), to: screen(pushPoint(s.pushIndex, 1)), value: s.pushes[s.pushIndex] };
    if (s.phase === 'haul') return { from: screen({ x: HAUL_START + (HAUL_END - HAUL_START) * s.haul, y: 1.2, z: ARM_Z }), to: screen({ x: HAUL_END, y: 1.2, z: ARM_Z }), value: s.haul };
    return { from: screen(sweeperPose(SWEEP_START + (SWEEP_END - SWEEP_START) * s.swept, s.round.layout)), to: screen(sweeperPose(SWEEP_END, s.round.layout)), value: s.swept };
  }
  function goals(s: MountainState) {
    if (s.phase === 'load-soil' && s.action !== 'auto') {
      if (s.loaderCarrying) return s.loaderDocked ? [{ id: 'raise', point: task(s).to }] : [];
      return ([0, 1] as const).flatMap(id => s.soilLoaded.includes(id) ? [] : [{ id: `soil-${id}`, point: screen(soilPoint(id)) }]);
    }
    if (s.phase !== 'excavate' || s.action === 'auto') return [];
    return s.carried !== null ? [{ id: 'bed', point: screen(BED) }] : rocks(s.round).flatMap((p, i) => s.delivered.includes(i) ? [] : [{ id: String(i), point: screen(p) }]);
  }
  const ray = new THREE.Raycaster();
  function setRay(x: number, y: number) {
    const r = canvas.getBoundingClientRect(); scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    ray.setFromCamera(new THREE.Vector2((x - r.x) / r.width * 2 - 1, 1 - (y - r.y) / r.height * 2), camera);
  }
  function hit(x: number, y: number, s: MountainState) {
    if (!canGrab(s)) return false; setRay(x, y);
    const mesh = s.phase === 'load-soil' ? loader.hit : s.phase === 'push' ? dozer.hit : s.phase === 'excavate' ? excavator.hitbox : s.phase === 'haul' ? truck.driveHitbox : sweeper.hit;
    const r = canvas.getBoundingClientRect(), from = task(s).from;
    return ray.intersectObject(mesh, true).length > 0 || Math.hypot(x - r.x - from.x, y - r.y - from.y) <= 48;
  }
  function driveTarget(s: MountainState, point: Screen) {
    const r = canvas.getBoundingClientRect(), finger = { x: point.x - r.x, y: point.y - r.y }, info = task(s);
    const start = s.phase === 'push' ? screen(pushPoint(s.pushIndex, 0)) : s.phase === 'haul' ? screen({ x: HAUL_START, y: 1.2, z: ARM_Z }) : screen(sweeperPose(SWEEP_START, s.round.layout));
    if (Math.hypot(finger.x - info.to.x, finger.y - info.to.y) < 22) return 1;
    const dx = info.to.x - start.x, dy = info.to.y - start.y;
    return ((finger.x - start.x) * dx + (finger.y - start.y) * dy) / (dx * dx + dy * dy);
  }
  function bucketTarget(s: MountainState, point: Screen): Point {
    const r = canvas.getBoundingClientRect(), finger = { x: point.x - r.x, y: point.y - r.y };
    const candidates = s.carried !== null ? [BED] : rocks(s.round).filter((_, i) => !s.delivered.includes(i));
    const goal = candidates.map(p => ({ p, d: Math.hypot(screen(p).x - finger.x, screen(p).y - finger.y) })).sort((a, b) => a.d - b.d)[0];
    if (goal && goal.d < 32) return goal.p;
    setRay(point.x, point.y); const p = new THREE.Vector3();
    ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(s.carried === null ? 0.85 : CARRY_HEIGHT)), p);
    return { x: p.x * roundSide, y: p.y, z: p.z };
  }
  function loaderTarget(s: MountainState, point: Screen, raw: Screen, travelAtGrab = 0) {
    const r = canvas.getBoundingClientRect(), finger = { x: point.x - r.x, y: point.y - r.y }, actual = { x: raw.x - r.x, y: raw.y - r.y };
    const distance = (p: Screen) => Math.min(Math.hypot(p.x - finger.x, p.y - finger.y), Math.hypot(p.x - actual.x, p.y - actual.y));
    const { from, to } = task({ ...s, loaderTravel: s.loaderCarrying ? 0 : travelAtGrab });
    const project = (goal: Screen) => {
      const dx = goal.x - from.x, dy = goal.y - from.y;
      return ((finger.x - from.x) * dx + (finger.y - from.y) * dy) / (dx * dx + dy * dy);
    };
    if (s.loaderCarrying) return { id: s.loaderSelected!, desired: distance(to) < 25 ? 1 : project(to) };

    // Follow the gesture direction while the finger is still between the cab
    // and the heaps. Only an actual hit (including the grip offset) can dig.
    const choices = ([0, 1] as const).filter(id => !s.soilLoaded.includes(id)).map(id => {
      const goal = screen(soilPoint(id)), along = project(goal), d = distance(goal);
      const t = THREE.MathUtils.clamp(along, 0, 1);
      const miss = Math.hypot(finger.x - from.x - (goal.x - from.x) * t, finger.y - from.y - (goal.y - from.y) * t);
      return { id, along, score: d < 25 ? d - 25 : miss, reached: d < 25 };
    });
    const { id, along, reached } = choices.sort((a, b) => a.score - b.score)[0];
    const initial = travelAtGrab / approachLimit(s);
    return { id, desired: reached ? 1 : Math.min(0.98, initial + along * (along > 0 ? 1 - initial : 1)) };
  }
  return { canvas, screen, task, goals, hit, driveTarget, bucketTarget, loaderTarget,
    hint(s: MountainState, choiceTime = 0): DragHint | undefined {
      if (!canGrab(s)) return;
      const t = task(s);
      if (s.phase === 'load-soil' && !s.loaderCarrying && !s.soilLoaded.length && !s.loaderTravel && !reduced.matches) {
        t.to = screen(soilPoint(Math.floor(choiceTime / dragHintCycleLength({})) % 2 === 0 ? 0 : 1));
      }
      const dx = t.to.x - t.from.x, dy = t.to.y - t.from.y;
      const from = s.phase === 'load-soil' && s.loaderCarrying && !s.loaderDocked ? parkingGrip(t.from, t.to) : t.from;
      return { from, to: t.to, direction: dy < 0 && Math.abs(dy) > Math.abs(dx) ? 'up' : dx < 0 ? 'left' : 'right', label: s.phase === 'load-soil' ? s.loaderDocked ? '向上拖曳，抬高鏟斗倒料' : s.loaderCarrying ? '拖鏟裝機到車斗後方停好' : '拖鏟裝機到任一土堆' : s.phase === 'excavate' ? s.carried !== null ? '拖挖斗到砂石車車斗' : '拖挖斗到任一大石頭' : s.phase === 'push' ? '拖推土機，把土石推到旁邊' : '按住車子，沿箭頭拖曳' };
    },
    render(s: MountainState, time: number) {
      const idle = reduced.matches ? 0 : time;
      const docking = s.phase === 'load-soil' && s.loaderCarrying && !s.loaderDocked;
      parking.update(time, !docking ? undefined : s.motion === 'loader-park' ? 'parked'
        : s.action === 'ready' ? 'ready' : s.dwell > 0 ? 'aligned' : 'dragging');
      roundSide = s.round.layout === 0 ? 1 : -1; site.scale.x = roundSide;
      const order = stageOrder(s.workOrder), index = order.indexOf(s.phase), at = (name: MountainState['phase']) => order.indexOf(name), t = s.elapsed;
      dozer.root.visible = index <= at('dozer-exit');
      const { point: p, heading, lift } = bulldozerPose(s, exit());
      dozer.root.position.set(p.x, 0.04, p.z); dozer.root.rotation.y = heading; dozer.pose(lift);
      loader.root.visible = index >= at('loader-arrival') && index <= at('loader-exit');
      const loading = loaderPose(s, exit());
      // Ease a change of mind across the shared stretch without snapping the bucket.
      const turn = (time - previousTime) * 5;
      previousTime = time;
      loader.root.rotation.y = s.phase === 'load-soil' && !s.loaderCarrying && !s.soilLoaded.length && s.action === 'dragging' && turn > 0
        ? THREE.MathUtils.clamp(loading.heading, loader.root.rotation.y - turn, loader.root.rotation.y + turn)
        : loading.heading;
      loaderRoll = loader.root.visible
        ? loaderRoll + wheelTravel(loader.root.position, loading.point, loader.root.rotation.y) : 0;
      loader.root.position.set(loading.point.x, 0.04, loading.point.z);
      loader.pose(loading.lift, loading.tilt, loading.fill, loaderRoll);
      truck.root.visible = index >= at('truck-arrival') && index <= at('truck-exit');
      let truckX = HAUL_START;
      if (s.phase === 'truck-arrival') truckX += (1 - smooth(t / 2.2)) * exit();
      if (s.phase === 'haul') truckX += (HAUL_END - HAUL_START) * s.haul;
      if (s.phase === 'truck-exit') truckX = HAUL_END - (exit() + HAUL_END) * smooth(t / 2.2);
      truck.root.position.set(truckX, 0.04, ARM_Z); truck.roll(truckX); truck.bed.rotation.z = 0;
      const filled = soilInTruck(s); truck.cargo.visible = filled > 0;
      truck.cargo.scale.y = 0.25 + filled * 0.9; truck.cargo.position.y = 0.08 + filled * 0.25;
      excavator.root.visible = index >= at('excavator-arrival') && index <= at('excavator-exit');
      const offset = s.phase === 'excavator-arrival' ? -(1 - smooth(t / 2.2)) * exit() : s.phase === 'excavator-exit' ? -exit() * smooth(t / 2.5) : 0;
      excavator.root.position.set(offset, 0.04, ARM_Z);
      excavator.pose({ ...s.bucket, z: s.bucket.z - ARM_Z }, s.motion === 'unload' ? -0.28 - smooth((t - 0.85) / 0.2) * 0.8 : s.carried !== null ? -0.28 : 0);
      const source = rocks(s.round);
      boulders.forEach((b, i) => {
        const slot = s.delivered.indexOf(i); let point = source[i];
        b.visible = slot < 0 || truck.root.visible;
        if (slot >= 0) point = { ...cargo(slot), x: cargo(slot).x + truckX - HAUL_START };
        else if (s.carried === i && (s.motion !== 'lift' || t >= 0.3)) {
          point = { ...s.bucket, x: s.bucket.x + 0.12, y: s.bucket.y + 0.15 };
          if (s.motion === 'unload' && t > 0.9) point = mix(point, cargo(s.delivered.length), Math.min(1, (t - 0.9) / 0.25) ** 2);
        }
        const landing = !reduced.matches && s.motion === 'return' && slot === s.delivered.length - 1 ? rebound(t / 0.39) : 0;
        b.position.set(point.x, point.y + 0.04 + 0.1 * landing, point.z);
        b.rotation.set(0.2, i * 0.8, 0.1 + 0.16 * landing);
      });
      soil.forEach((mound, i) => {
        const point = soilPoint(i as SoilId, s.pushes[i]), remaining = soilRemaining(s, i as SoilId);
        traces[i].visible = remaining < 0.2 && s.phase === 'load-soil';
        traces[i].position.set(point.x, 0.028, point.z);
        mound.position.set(point.x, 0, point.z);
        mound.scale.set(1, remaining, 1); mound.visible = remaining > 0.001;
      });
      // Ground, bucket and truck exchange the same two soil loads during contact/pouring.
      loader.root.updateWorldMatrix(true, true);
      const lip = site.worldToLocal(loader.lip.getWorldPosition(new THREE.Vector3()));
      soilStream.forEach((grain, i) => {
        grain.visible = s.motion === 'loader-tip' && t >= POUR_START && t <= POUR_END;
        if (!grain.visible) return;
        const u = ((t - POUR_START) * 2.6 + i / soilStream.length) % 1;
        grain.position.set(lip.x + (Math.sin(i * 4) * 0.2 - 0.2) * u, lip.y + (2.1 - lip.y) * u * u, lip.z + (Math.cos(i * 3) * 0.16 - 0.1) * u);
        grain.rotation.set(t * 3 + i, i, t * 2); grain.scale.setScalar(0.65 + Math.sin(u * Math.PI) * 0.45);
      });
      const edge = brushEdgeX(s.swept);
      residues.forEach(r => { r.visible = r.position.x > edge; });
      sweeper.root.visible = index >= at('sweeper-arrival') && index <= at('sweeper-exit');
      const sweepX = s.phase === 'sweeper-arrival' ? SWEEP_START - (1 - smooth(t / 2)) * exit() : s.phase === 'sweeper-exit' ? SWEEP_END + (exit() - SWEEP_END) * smooth(t / 2.2) : SWEEP_START + (SWEEP_END - SWEEP_START) * s.swept;
      const sweep = sweeperPose(sweepX, s.round.layout);
      sweeper.root.position.set(sweepX, 0.04, sweep.z); sweeper.root.rotation.y = sweep.heading;
      sweeper.stow(sweep.stow); sweeper.roll(sweepX); sweeper.brush(time, s.phase === 'sweep' && s.action !== 'ready'); sweeper.beacon(time, false);
      const reopened = s.phase === 'reopen' || s.phase === 'complete', opening = s.phase === 'complete' ? 1 : reopened ? smooth(t / 1) : 0;
      const road = traffic[s.round.layout];
      gates.forEach(({ barrier, cone }, i) => {
        const gate = road.gates[i];
        barrier.position.set(gate.x, 0, gate.z + opening * (gate.openZ - gate.z));
        cone.position.set(gate.coneX, 0, gate.coneZ);
        cone.visible = !reopened || (s.phase === 'reopen' && t < 0.9);
      });
      const u = s.phase === 'complete' ? 1 : s.phase === 'reopen' ? smooth((t - 1.2) / 4.8) : 0;
      const carDistance = exit() - road.waitX, carX = road.waitX + carDistance * u, lane = mountainLane(carX, s.round.layout, 1.2);
      car.root.position.set(carX, 0.04, lane.z); car.root.rotation.y = lane.heading; car.pose('#d99679', u * carDistance, time, false, false);
      shuttle.render(s.phase === 'reopen' ? t : 0, exit(), PASSENGER_PALETTES[s.round.palette].bus, idle, s.round.layout);
      workers.forEach((w, i) => {
        const greetCar = smooth(t - i * 0.2) * (1 - smooth((t - 4.5) / 1.2));
        const greetBus = smooth((t - 8.8 - i * 0.3) / 0.8) * (1 - smooth((t - 14) / 1.5));
        const wave = s.phase === 'reopen' ? greetCar + greetBus : 0;
        w.look(idle, i, ((reopened ? carX : p.x) - w.root.position.x) * 0.11, reopened);
        w.arm.rotation.z = 0.12 + wave * (2.26 + Math.sin(idle * 5 + i) * 0.4);
      });
      dust.forEach((d, i) => {
        d.visible = (s.phase === 'push' || s.phase === 'sweep') && s.action !== 'ready'; const u = (time * 0.8 + i / 12) % 1;
        d.position.set(s.phase === 'push' ? p.x + Math.cos(PUSH_HEADING) * 2 + Math.sin(i * 4) * 0.6 : sweepX + 0.6, 0.25 + u * 0.55, s.phase === 'push' ? p.z - Math.sin(PUSH_HEADING) * 2 + Math.cos(i * 4) * 0.6 : sweep.z + Math.sin(i * 3)); d.scale.setScalar(Math.sin(u * Math.PI));
      });
      confetti.forEach((c, i) => { c.visible = s.phase === 'complete'; const u = (time * 0.25 + i / 28) % 1; c.position.set(Math.sin(i * 5) * 7, 7 - u * 6, Math.cos(i * 7) * 4); c.rotation.set(time, i, time + i); c.scale.setScalar(Math.sin(u * Math.PI)); });
      renderer.render(scene, camera);
    },
  };
});

export type MountainScene = Effect.Success<ReturnType<typeof createMountainScene>>;
