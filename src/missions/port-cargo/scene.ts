import { addDaylight, addGround } from '../../runtime/daylight.ts';
import { waterStroke } from '../../runtime/boats.ts';
import { DEPLOY_SECONDS, RETRACT_SECONDS, FAREWELL_PHRASE, BOAT_START, DEPARTURE_SECONDS, FERRY_ENTRANCE, TRUCK_START, farewellTime } from './domain/port.ts';
import { Effect } from 'effect';
import { acquireRenderer, acquireScene } from '../../runtime/scene-lifecycle.ts';
import * as THREE from 'three';
import { motionPreference, swell, rebound } from '../../runtime/motion.ts';
import { createShapes } from '../../runtime/geometry.ts';
import { createCrane, createFlatbed, link } from '../../runtime/construction-models.ts';
import { createPerson } from '../../runtime/emergency-models.ts';
import { createTownHouse, createTownTree } from '../../runtime/town-scenery.ts';
import { createCraneFollow, craneDragPoint } from '../../runtime/crane-motion.ts';
import type { DragHint } from '../../runtime/drag-hint.ts';
import { parkingGrip } from '../../runtime/parking.ts';
import { createPortParking } from './parking.ts';
import { createCargoBoat, createPassengerFerry, createForklift, createPalletCargo } from './vehicles.ts';
import { DECK, QUAY, ROAD_Z, SHIP_Z, LOAD_HEIGHT, EMPTY_HOOK_HEIGHT, craneHome, FORK_OFFSET, HIGH_PICKUP_AT, LOADING_APPROACH, HAUL_END, SHIP_HAUL_END, TRUCK_SLOTS, missionStages, stageIndex, isCraneStage, craneSource, craneTarget, craneLandingHeight, forkSource, forkDestination, forkHeight, forkLoadingDuration, available, forkPose, forkRoute, pickupYaw, quayYaw, mirror, mix, smooth, clamp, distance, pathLength, loweringStart, loweringDuration, exitDistance } from './domain/port.ts';
import { nearCraneHook, craneHint, HOOK_GRIP_HEIGHT, convexOutline, crossesOutline, crossesCircle, screenDistance, segmentDistance, strokeAt, CRANE_ATTACH_SECONDS, CRANE_RELEASE_SECONDS } from '../../runtime/crane-control.ts';
import type { PortState, Cargo, Point } from './domain/port.ts';
type Screen = { x: number; y: number };
export type Task = { from: Screen; to: Screen; via: Screen[]; points: Screen[]; route: Point[]; value: number; id?: Cargo; label: string };

export const createPortScene = (host: HTMLElement, makeRenderer = () => new THREE.WebGLRenderer({ antialias: true })) => Effect.gen(function* () {
  const renderer = yield* acquireRenderer(makeRenderer); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearColor('#c9e2dd');
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.setAttribute('aria-label', '碼頭搬貨：貨船、吊車、堆高機、平板車合作搬貨'); host.append(canvas);
  const scene = yield* acquireScene();
  const site = new THREE.Group(); scene.add(site);
  // Same viewing axis, with enough depth for the tall portrait ground footprint.
  const camera = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.1, 300); camera.position.set(28, 50.5, 83); camera.lookAt(0, 0.5, -1);
  const sun = addDaylight(scene, [-7, 16, 9], { left: -18, right: 18, top: 16, bottom: -16, far: 50 });
  yield* Effect.addFinalizer(() => Effect.sync(() => sun.shadow.dispose()));
  const shapes = createShapes();
  const reduced = motionPreference();
  yield* Effect.addFinalizer(() => Effect.sync(() => shapes.disposeMaterials()));
  const { box, cylinder, material } = shapes;
  // Keep the shoreline at z=-3.6; only extend distant water and foreground land.
  addGround(site, 300, -0.05, '#d9d0b3', { depth: 150, z: 71.4, edge: '#baaa8c' });
  addGround(site, 300, -0.47, '#9dc8c6', { depth: 150, z: -78.6, edge: '#55a7be' });
  box(site, [70, 0.72, 0.38], [0, -0.26, -3.55], '#c3b89b');
  box(site, [70, 0.16, 0.12], [0, -0.38, -3.714], '#7d998e');
  box(site, [70, 0.088, 0.44], [0, 0.088, -3.55], '#e8d8af');
  box(site, [70, 0.09, 3.6], [0, 0, ROAD_Z], '#a8ab99');
  for (let x = -24; x <= 24; x += 2.5) box(site, [1.1, 0.02, 0.075], [x, 0.058, ROAD_Z], '#f5e9ca');
  for (const x of [-8, -5, -2, 1, 4, 7]) {
    box(site, [0.35, 0.3, 0.4], [x, 0.18, -3.32], '#7e8a7b'); cylinder(site, 0.12, 0.32, [x, 0.47, -3.32], '#78897e', 8);
    cylinder(site, 0.224, 0.098, [x, 0.626, -3.32], '#506f71', 12);
    shapes.panel(site, [0.6, 0.53, 0.18], [x, -0.18, -3.83], '#587278');
  }
  // Shore-side scenery clears the foreground road and the crane's exit lane.
  for (const side of [-1, 1]) {
    const house = createTownHouse(shapes, '#d7c6a1', '#73969e', 'warehouse'); house.position.set(side * 10.5, 0.03, 1.6); house.scale.set(0.65, 0.52, 0.45); site.add(house);
    const stack = new THREE.Group();
    for (const [i, shade] of ['#ab8972', '#7d9c9c', '#bc9d69'].entries()) {
      const x = (i % 2) * side * 1.04;
      const y = i === 2 ? 0.99 : 0.34;
      box(stack, [0.98, 0.61, 0.67], [x, y, 0], shade);
      for (const r of [-0.38, 0.38]) box(stack, [0.07, 0.64, 0.7], [x + r, y, 0], '#decda6');
    }
    shapes.fuse(stack); stack.position.set(side * 9.58, 0, 3.01); site.add(stack);
    const tree = createTownTree(shapes); tree.position.set(side * 13, 0, 0.8); tree.scale.setScalar(0.65); site.add(tree);
  }
  const showParking = createPortParking(site);
  // The neutral preview shares the real pallet and box geometry, without supply symbols.
  const preview = createPalletCargo(shapes);
  const previewMaterial = new THREE.MeshBasicMaterial({ color: '#a3c1ad', transparent: true, opacity: 0.16, depthWrite: false });
  preview.root.traverse(o => { if (o instanceof THREE.Mesh && o !== preview.hit) { o.material = previewMaterial; o.castShadow = o.receiveShadow = false; } });
  const previewEdgeMaterial = new THREE.LineBasicMaterial({ color: '#7f9f90', transparent: true, opacity: 0.75, depthWrite: false });
  const previewEdges = new THREE.LineSegments(new THREE.EdgesGeometry(preview.crate.geometry), previewEdgeMaterial);
  previewEdges.position.copy(preview.crate.position); preview.root.add(previewEdges); site.add(preview.root);
  const boat = createCargoBoat(shapes), truck = createFlatbed(shapes, false), crane = createCrane(shapes), forklift = createForklift(shapes);
  crane.root.position.set(-4.6, 0, -1); site.add(boat.root, truck.root, crane.root, forklift.root);
  const ferry = createPassengerFerry(shapes); site.add(ferry.root);
  const cargo = [createPalletCargo(shapes, 0), createPalletCargo(shapes, 1)]; cargo.forEach(c => site.add(c.root));
  const sling = [0, 1].map(() => cylinder(site, 0.023, 1, [0, 0, 0], '#647c70', 8));
  const mooring = [0, 1].map(() => cylinder(site, 0.026, 1, [0, 0, 0], '#9c947b', 8));
  const workers = [createPerson(shapes, true), createPerson(shapes)];
  workers.forEach((p, i) => { p.root.position.set(7.4 + i * 0.85, 0, 5.5); site.add(p.root); });
  const waves = Array.from({ length: 24 }, (_, i) => waterStroke(site, 0.7 + i % 3 * 0.35));
  const wake = Array.from({ length: 12 }, () => waterStroke(site, 0.65));
  let previousTime: number | undefined, previousBoatX: number | undefined, wakeStrength = 0;
  const confetti = Array.from({ length: 28 }, (_, i) => box(site, [0.13, 0.13, 0.05], [0, 0, 0], ['#e4bc6c', '#84b2a4', '#d5927a'][i % 3]));
  const routeDots = Array.from({ length: 45 }, () => { const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.09, 8), material('#f8edc9')); mesh.rotation.x = -Math.PI / 2; site.add(mesh); return mesh; });
  const resize = yield* Effect.acquireRelease(Effect.sync(() => new ResizeObserver(() => {
    const r = host.getBoundingClientRect(); if (!r.width || !r.height) return;
    const aspect = r.width / r.height, height = Math.max(15, 23 / aspect);
    camera.left = -height * aspect / 2; camera.right = height * aspect / 2; camera.top = height / 2 + 0.64; camera.bottom = -height / 2 + 0.64;
    camera.updateProjectionMatrix(); renderer.setSize(r.width, r.height);
  })), value => Effect.sync(() => value.disconnect()));
  resize.observe(host);
  function screen(s: PortState, p: Point, y = 1): Screen {
    const q = mirror(s.round, p), r = canvas.getBoundingClientRect(); camera.updateMatrixWorld(true);
    const v = new THREE.Vector3(q.x, y, q.z).project(camera); return { x: (v.x + 1) * r.width / 2, y: (1 - v.y) * r.height / 2 };
  }
  const boatX = (s: PortState) => s.phase === 'ship-transport' ? SHIP_HAUL_END * s.haul : s.phase === 'departure' ? (s.round.direction === 'load' ? SHIP_HAUL_END : 0) + (exitDistance(camera.right) - (s.round.direction === 'load' ? SHIP_HAUL_END : 0)) * smooth(s.elapsed / DEPARTURE_SECONDS) : BOAT_START * (1 - s.boat);
  const truckX = (s: PortState) => s.round.direction === 'load' ? s.phase === 'forklift-exit' ? -exitDistance(camera.right) * smooth(s.elapsed / 3.5) : stageIndex(s) > 3 ? -exitDistance(camera.right) : TRUCK_START * (1 - s.truck) : s.phase === 'transport' ? HAUL_END * s.haul : s.phase === 'departure' ? HAUL_END - (exitDistance(camera.right) + HAUL_END) * smooth(s.elapsed / DEPARTURE_SECONDS) : stageIndex(s) > 7 ? -exitDistance(camera.right) : TRUCK_START * (1 - s.truck);
  const follow = createCraneFollow(crane.grip);
  const traverseAmount = (s: PortState) => s.lift === 1 ? smooth(s.elapsed / CRANE_ATTACH_SECONDS) : smooth((s.elapsed - 0.6) / 0.6);
  function cargoPose(s: PortState, id: Cargo, from = s.load) {
    const index = s.loaded.indexOf(id), outgoing = s.round.direction === 'load';
    if (index >= 0) return outgoing ? { ...DECK[index], x: DECK[index].x + boatX(s), y: 0.62 } : { ...TRUCK_SLOTS[index], x: TRUCK_SLOTS[index].x + truckX(s), y: 1.24 };
    if (isCraneStage(s) && s.craneAttached && s.selected === id) {
      const target = craneTarget(s), landed = craneLandingHeight(s), sourceHeight = outgoing ? 0.04 : 0.62;
      if (s.action === 'hoisting') return { ...craneSource(s, id), y: sourceHeight + (LOAD_HEIGHT - sourceHeight) * smooth(s.lift) };
      if (s.action === 'lowering' && loweringDuration(s) === 2) {
        const startLowering = loweringStart(s);
        const raise = smooth(s.elapsed / 0.6), traverse = traverseAmount(s);
        const lower = smooth((s.elapsed - startLowering) / (loweringDuration(s) - startLowering));
        return { ...mix(from, target, traverse), y: (sourceHeight + (LOAD_HEIGHT - sourceHeight) * smooth(s.lift)) * (1 - raise) + LOAD_HEIGHT * raise - (LOAD_HEIGHT - landed) * lower };
      }
      const t = s.action === 'lowering' ? smooth(s.elapsed / 0.8) : 0;
      return { ...mix(from, target, t), y: s.action === 'lowering' ? LOAD_HEIGHT * (1 - t) + landed * t : sourceHeight + (LOAD_HEIGHT - sourceHeight) * smooth(s.lift) };
    }
    if (s.phase === 'forklift' && s.selected === id && (s.carrying || s.action === 'picking') && (!outgoing || s.action !== 'picking' || s.elapsed >= HIGH_PICKUP_AT)) {
      const p = forkPose(s); return { x: p.x - Math.sin(p.yaw) * FORK_OFFSET, z: p.z - Math.cos(p.yaw) * FORK_OFFSET, y: forkHeight(s) };
    }
    if (s.unloaded.includes(id)) return { ...QUAY[s.unloaded.indexOf(id)], y: 0.04 };
    return outgoing ? { ...TRUCK_SLOTS[id], x: TRUCK_SLOTS[id].x + truckX(s), y: 1.24 } : { ...DECK[id], x: DECK[id].x + boatX(s), y: 0.62 };
  }
  function cargoYaw(s: PortState, id: Cargo, forkYaw: number) {
    if (s.loaded.includes(id)) return 0;
    if (s.phase === 'forklift' && s.selected === id && (s.carrying || s.action === 'picking') && (s.round.direction !== 'load' || s.action !== 'picking' || s.elapsed >= HIGH_PICKUP_AT)) return forkYaw;
    if (s.round.direction === 'load') return 0;
    if (s.unloaded.includes(id)) return pickupYaw(s, id);
    if (s.phase === 'unload' && s.selected === id && s.action === 'lowering') {
      const turning = loweringDuration(s) === 2 ? traverseAmount(s) : smooth(s.elapsed / 0.8);
      return quayYaw(s.unloaded.length) * turning;
    }
    return 0;
  }
  function task(s: PortState, candidate?: Cargo): Task | undefined {
    const flashing = (s.action === 'hoisting' || s.action === 'lowering') && s.elapsed < 0.32;
    if (!flashing && !['ready', 'dragging'].includes(s.action)) return;
    const width = canvas.getBoundingClientRect().width;
    let route: Point[], value = 0, y = 1.25, id = candidate;
    let label = '', from: Screen, to: Screen;
    if (isCraneStage(s)) {
      id = s.selected ?? candidate ?? available(s)[0]; if (id === undefined) return;
      from = hookScreen();
      const p = cargoPose(s, id), placing = s.craneAttached && s.action !== 'hoisting';
      to = placing ? screen(s, craneTarget(s), craneLandingHeight(s) + 0.56) : screen(s, p, p.y + 0.7);
      return { id, from, to, route: [], points: [], via: [], value: 0, label: placing ? '拖吊鉤或貨箱到目的地' : '拖吊鉤到任一貨箱，吊車幫你掛起來' };
    }
    if (s.phase === 'boat') { route = [{ x: BOAT_START, z: SHIP_Z }, { x: 0, z: SHIP_Z }]; value = s.boat; label = '拖貨船靠岸'; }
    else if (s.phase === 'truck') { route = [{ x: TRUCK_START - 2.1, z: ROAD_Z }, { x: -2.1, z: ROAD_Z }]; value = s.truck; label = '拖平板車停到碼頭'; }
    else if (s.phase === 'transport') { route = [{ x: -2.1, z: ROAD_Z }, { x: HAUL_END - 2.1, z: ROAD_Z }]; value = s.haul; label = '拖載好的平板車，送貨進城'; }
    else if (s.phase === 'ship-transport') { route = [{ x: 0, z: SHIP_Z }, { x: SHIP_HAUL_END, z: SHIP_Z }]; value = s.haul; label = '拖載好物資的貨船，送往對岸'; }
    else if (s.phase === 'forklift') {
      id = s.selected ?? candidate ?? available(s)[0]; if (id === undefined) return;
      route = forkRoute(s, id); value = s.forkTravel; y = 1;
      label = s.round.direction === 'load' ? s.carrying ? '拖堆高機，把貨箱放到碼頭' : '拖堆高機到車上任一貨箱前' : s.carrying ? '拖堆高機到平板車側邊的光圈' : '拖堆高機到任一棧板貨箱前';
    } else return;
    const points = route.map(p => screen(s, p, y));
    from = s.phase === 'forklift' ? screen(s, forkPose(s), 1) : { x: points[0].x + (points.at(-1)!.x - points[0].x) * value, y: points[0].y + (points.at(-1)!.y - points[0].y) * value };
    to = points.at(-1)!;
    if (s.phase === 'forklift') to = screen(s, s.carrying ? s.round.direction === 'load' ? forkDestination(s) : { ...forkDestination(s), z: ROAD_Z - LOADING_APPROACH } : forkSource(s, id!), s.round.direction === 'load' && !s.carrying ? 1.85 : 0.75);
    if (s.phase === 'transport' || s.phase === 'ship-transport') { from = { x: clamp(from.x, 72, width - 72), y: from.y }; to = { x: clamp(to.x, 32, width - 32), y: to.y }; }
    const length = pathLength(route); let traversed = 0;
    const via = points.slice(1, -1).filter((_, i) => { traversed += distance(route[i], route[i + 1]); return traversed / length > value + 0.015; });
    return { id, from, to, points, via: s.phase === 'forklift' && !s.carrying ? [] : via, value, label, route };
  }
  function hookScreen(node: THREE.Object3D = crane.grip): Screen {
    const p = node.getWorldPosition(new THREE.Vector3()).project(camera), r = canvas.getBoundingClientRect();
    return { x: (p.x + 1) * r.width / 2, y: (1 - p.y) * r.height / 2 };
  }
  function hit(x: number, y: number, s: PortState): Cargo | 'vehicle' | 'hook' | undefined {
    if (s.action !== 'ready') return;
    const r = canvas.getBoundingClientRect(), p = { x: x - r.x, y: y - r.y };
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    ray.setFromCamera(new THREE.Vector2(p.x / r.width * 2 - 1, 1 - p.y / r.height * 2), camera);
    if (isCraneStage(s)) {
      if (nearCraneHook(p, hookScreen(), hookScreen(crane.tip))) return 'hook';
      if (!s.craneAttached) return;
      const candidates = available(s).map(id => { const box = cargoPose(s, id); return { id, p: screen(s, box, box.y + 0.7), actual: ray.intersectObject(cargo[id].hit)[0] }; });
      const nearest = candidates.sort((a, b) => Math.hypot(p.x - a.p.x, p.y - a.p.y) - Math.hypot(p.x - b.p.x, p.y - b.p.y))[0];
      if (nearest && (nearest.actual || Math.hypot(p.x - nearest.p.x, p.y - nearest.p.y) <= 48)) return nearest.id;
      return;
    }
    const info = task(s); if (!info) return;
    const model = s.phase === 'boat' || s.phase === 'ship-transport' ? boat : s.phase === 'forklift' ? forklift : truck;
    if (ray.intersectObject(model.hit)[0] || Math.hypot(p.x - info.from.x, p.y - info.from.y) <= 38) return 'vehicle';
  }
  const ray = new THREE.Raycaster();
  function relative(p: Screen) { const r = canvas.getBoundingClientRect(); return { x: p.x - r.x, y: p.y - r.y }; }
  function driveTarget(s: PortState, pointer: Screen, origin?: Screen) {
    const finger = relative(pointer);
    const id = s.selected ?? available(s).sort((a, b) => {
      const pa = task(s, a)!.to, pb = task(s, b)!.to;
      if (s.phase === 'forklift' && origin) {
        const start = relative(origin), dx = finger.x - start.x, dy = finger.y - start.y;
        const alignment = (p: Screen) => ((p.x - start.x) * dx + (p.y - start.y) * dy) / (Math.hypot(p.x - start.x, p.y - start.y) || 1);
        return alignment(pb) - alignment(pa);
      }
      return Math.hypot(finger.x - pa.x, finger.y - pa.y) - Math.hypot(finger.x - pb.x, finger.y - pb.y);
    })[0];
    const info = task(s, id)!;
    if (Math.hypot(finger.x - info.to.x, finger.y - info.to.y) < 32) return { value: 1, id };
    const length = pathLength(info.route); let traversed = 0, nearest = Infinity, value = info.value;
    for (let i = 1; i < info.points.length; i++) {
      const a = info.points[i - 1], b = info.points[i], dx = b.x - a.x, dy = b.y - a.y;
      const t = clamp(((finger.x - a.x) * dx + (finger.y - a.y) * dy) / (dx * dx + dy * dy || 1));
      const d = Math.hypot(finger.x - a.x - dx * t, finger.y - a.y - dy * t), segment = distance(info.route[i - 1], info.route[i]);
      if (d < nearest) { nearest = d; value = (traversed + segment * t) / length; } traversed += segment;
    }
    return { value: value > 0.985 ? 1 : value, id };
  }
  function pallet(s: PortState, p: Point, y: number, yaw: number) {
    const outline = convexOutline([0, 1.2].flatMap(h => [[-1,-1], [-1,1], [1,-1], [1,1]].map(([i, j]) => {
      const x = 0.65 * i, z = 0.68 * j;
      return screen(s, { x: p.x + x * Math.cos(yaw) + z * Math.sin(yaw),
        z: p.z - x * Math.sin(yaw) + z * Math.cos(yaw) }, y + h);
    })));
    const size = Math.max(...outline.map(v => v.x)) - Math.min(...outline.map(v => v.x));
    return { outline, size, ...screen(s, p, y + 0.7) };
  }
  function sources(s: PortState) {
    return available(s).map(id => {
      const p = cargoPose(s, id);
      return { id, ...pallet(s, p, p.y, s.round.direction === 'load' ? pickupYaw(s, id) : 0) };
    });
  }
  function loadTarget(s: PortState, pointer: Screen, adjusted: Screen, previous: Screen, origin: Screen):
    Point & { id?: Cargo | null; preview?: Cargo; drop?: number } {
    const object = relative(adjusted), finger = { from: relative(previous), to: relative(pointer) };
    const hook = strokeAt(previous, pointer, pointer, object);
    const down = pointer.y - origin.y;
    const drag = () => craneDragPoint(camera, canvas, object, down, !!s.round.layout,
      s.craneAttached ? LOAD_HEIGHT + 1.4 : EMPTY_HOOK_HEIGHT,
      s.craneAttached ? LOAD_HEIGHT - craneLandingHeight(s) : EMPTY_HOOK_HEIGHT - 0.6, -5.8, -1.35);
    // Feedback begins at the first pixel. Keep the movement threshold for hits.
    if (screenDistance(origin, pointer) < 10) return { ...drag(), id: null };
    let preview: Cargo | undefined;
    if (!s.craneAttached) {
      const boxes = sources(s);
      // With two choices an offset grip can send the hook across the other
      // box first. Let the finger choose and keep ambiguous hits reversible.
      for (const path of [finger, hook]) {
        const [first, other] = [...boxes].sort((a, b) => screenDistance(path.to, a) - screenDistance(path.to, b));
        if (!first) break;
        const padding = other ? Math.max(8, (screenDistance(first, other) - first.size) / 2 + 6) : 16;
        if (!crossesOutline(path, first.outline, padding)) continue;
        const start = path === finger ? relative(origin) : { x: object.x + origin.x - pointer.x, y: object.y + origin.y - pointer.y };
        if (screenDistance(start, first) < screenDistance(path.to, first) && screenDistance(start, first) < first.size) continue;
        if (other) {
          // Extend the gesture past the nearer box. On narrow screens an
          // oblique drag to the far box can cross the near one's face.
          const reach = Math.max(screenDistance(start, first), screenDistance(start, other)) / Math.max(1, screenDistance(start, path.to));
          const ahead = { x: start.x + (path.to.x - start.x) * reach, y: start.y + (path.to.y - start.y) * reach };
          const headingToOther = segmentDistance(other, start, ahead) + 2 < segmentDistance(first, start, ahead);
          const between = screenDistance(path.to, other) - screenDistance(path.to, first) < 6;
          if (path === hook || between || headingToOther) {
            preview = first.id;
            break;
          }
        }
        return { ...craneSource(s, first.id), id: first.id };
      }
      if (preview === undefined) {
        for (const box of boxes) {
          const p = craneSource(s, box.id);
          if (screenDistance(hook.to, screen(s, p, EMPTY_HOOK_HEIGHT + HOOK_GRIP_HEIGHT)) > box.size * 0.35) continue;
          preview = box.id;
          break;
        }
      }
    } else {
      const goal = craneTarget(s), landed = craneLandingHeight(s);
      const target = pallet(s, goal, landed, s.round.direction === 'load' ? 0 : quayYaw(s.unloaded.length));
      const center = screen(s, s.load, LOAD_HEIGHT + 0.7);
      const cargoPath = strokeAt(previous, pointer, pointer, {
        x: object.x, y: object.y + center.y - screen(s, s.load, LOAD_HEIGHT + 1.4 + HOOK_GRIP_HEIGHT).y,
      });
      if ([finger, hook, cargoPath].some(path => crossesOutline(path, target.outline, 14))
        || crossesCircle(hook, screen(s, goal, LOAD_HEIGHT + 1.4 + HOOK_GRIP_HEIGHT), 16)) return goal;
    }
    return { ...drag(), id: null, preview };
  }
  return {
    canvas, hit, task, driveTarget, loadTarget,
    sources(s: PortState): (Screen & { id: Cargo; size?: number })[] {
      if (s.action !== 'ready' && !(isCraneStage(s) && !s.craneAttached && s.action === 'dragging')) return [];
      if (isCraneStage(s)) return s.craneAttached ? [] : sources(s);
      if (s.phase === 'forklift' && !s.carrying) return available(s).map(id => ({ id, ...task(s, id)!.to }));
      return [];
    },
    hint(s: PortState): DragHint | undefined {
      if (s.action !== 'ready') return;
      const info = task(s); if (!info) return;
      // Demonstrate from the bow or cab so the arrow lands inside the marking.
      // On a short resume, move only the grip back to clear the drag threshold.
      if (s.phase === 'boat' || s.phase === 'truck') {
        const ship = s.phase === 'boat';
        const to = screen(s, { x: ship ? 1.55 : -1.8, z: info.route[1].z }, ship ? 0.24 : 0.43);
        const dx = info.from.x - info.to.x, dy = info.from.y - info.to.y;
        const from = parkingGrip({ x: to.x + dx, y: to.y + dy }, to, 22);
        return { from, to, direction: to.x < from.x ? 'left' : 'right', label: info.label };
      }
      if (isCraneStage(s)) return craneHint(info.from, info.to, canvas.getBoundingClientRect().height / (camera.top - camera.bottom), info.label);
      return { from: info.from, to: info.to, via: info.via, direction: info.to.x < info.from.x ? 'left' : 'right', label: info.label };
    },
    render(s: PortState, time: number, cableDrop?: number) {
      const idle = reduced.matches ? 0 : time;
      const i = stageIndex(s), sequence = missionStages(s.round.direction), outgoing = s.round.direction === 'load'; site.scale.x = s.round.layout ? -1 : 1;
      boat.root.visible = i < sequence.indexOf('arrival'); boat.root.position.set(boatX(s), 0, SHIP_Z); boat.color(s.round.palette);
      // Ease into the fixed mooring height before the crane becomes active.
      const atSea = s.phase === 'departure' ? smooth(s.elapsed / 0.85)
        : s.phase === 'ship-transport' ? smooth(s.haul * 5) : 1 - smooth((s.boat - 0.78) / 0.22);
      const heave = swell(idle) * atSea;
      boat.root.position.y = heave;
      showParking(s, time);
      preview.root.visible = isCraneStage(s) && s.craneAttached || outgoing && s.phase === 'forklift' && s.carrying;
      if (preview.root.visible) {
        const cranePlacement = isCraneStage(s), p = cranePlacement ? craneTarget(s) : forkDestination(s);
        const duration = s.action === 'lowering' ? loweringDuration(s) : s.action === 'loading' ? forkLoadingDuration(s) : undefined;
        const fade = duration === undefined ? 1 : 1 - smooth((s.elapsed - duration + 0.3) / 0.3);
        preview.root.position.set(p.x, cranePlacement ? craneLandingHeight(s) : 0.04, p.z); preview.root.rotation.y = outgoing ? 0 : quayYaw(s.unloaded.length);
        previewMaterial.opacity = 0.16 * fade; previewEdgeMaterial.opacity = 0.75 * fade;
      }
      truck.root.visible = i <= sequence.indexOf(outgoing ? 'forklift-exit' : 'departure'); truck.root.position.set(truckX(s), 0.05, ROAD_Z); truck.roll(truckX(s));
      const craneLeaving = s.phase === 'crane-exit', craneWaiting = outgoing && i < sequence.indexOf('crane-ready'); crane.root.visible = i <= sequence.indexOf('crane-exit');
      crane.root.position.x = craneLeaving ? -4.6 - smooth((s.elapsed - RETRACT_SECONDS) / 2.8) * (exitDistance(camera.right) - 4.6) : -4.6;
      crane.retract(craneWaiting ? 1 : s.phase === 'crane-ready' ? 1 - smooth(s.elapsed / DEPLOY_SECONDS) : craneLeaving ? smooth(s.elapsed / RETRACT_SECONDS) : 0); crane.roll(crane.root.position.x + 4.6);
      const alignment = s.action === 'hoisting' || s.action === 'lowering' ? s.elapsed / CRANE_ATTACH_SECONDS : undefined;
      const { from, drop } = follow({
        round: s.round, time, position: s.load,
        dragging: isCraneStage(s) && s.action === 'dragging', cableDrop, alignment,
      });
      const stowed = { x: crane.root.position.x + 0.5, z: -1.15, y: 1.1 }, hookHome = { ...craneHome(s.round.direction), y: EMPTY_HOOK_HEIGHT - 1.4 };
      let raised = craneWaiting ? stowed : hookHome;
      if (s.phase === 'crane-ready') {
        const t = smooth(s.elapsed / DEPLOY_SECONDS);
        raised = { ...mix(stowed, hookHome, t), y: stowed.y + (hookHome.y - stowed.y) * t };
      } else if (isCraneStage(s)) {
        raised = s.craneAttached ? cargoPose(s, s.selected!, from) : { ...s.load, y: EMPTY_HOOK_HEIGHT - 1.4 };
      }
      if (s.action === 'hoisting') {
        const t = smooth(s.elapsed / CRANE_ATTACH_SECONDS);
        raised = { ...mix(from, raised, t), y: raised.y + (EMPTY_HOOK_HEIGHT - (outgoing ? 0.04 : 0.62) - 1.4) * (1 - t) };
      }
      if (s.action === 'unhooking') raised.y = craneLandingHeight(s) + (EMPTY_HOOK_HEIGHT - 1.4 - craneLandingHeight(s)) * smooth(s.elapsed / CRANE_RELEASE_SECONDS);
      if (craneLeaving) {
        const t = smooth(s.elapsed / 1.2), landed = craneLandingHeight(s);
        raised = { ...mix(s.load, stowed, t), y: landed + (stowed.y - landed) * t };
      }
      raised.y -= drop;
      const extension = s.action === 'lowering' ? LOAD_HEIGHT - raised.y :
        s.action === 'hoisting' ? Math.max(0, EMPTY_HOOK_HEIGHT - 1.4 - raised.y) :
        s.action === 'unhooking' || craneLeaving ? (LOAD_HEIGHT - craneLandingHeight(s)) * (1 - smooth(s.elapsed / (craneLeaving ? 1.2 : CRANE_RELEASE_SECONDS))) : drop;
      crane.aim(new THREE.Vector3(raised.x, raised.y + 0.9, raised.z), 0.3, extension);
      sling.forEach((m, n) => { m.visible = isCraneStage(s) && s.craneAttached && (s.action !== 'hoisting' || s.elapsed >= CRANE_ATTACH_SECONDS); link(m, new THREE.Vector3(raised.x, raised.y + 1.4, raised.z), new THREE.Vector3(raised.x + (n ? 0.45 : -0.45), raised.y + 1.15, raised.z)); });
      const f = forkPose(s, exitDistance(camera.right)); forklift.root.visible = i <= sequence.indexOf('forklift-exit'); forklift.root.position.set(f.x, 0.02, f.z); forklift.root.rotation.y = f.yaw;
      forklift.pose(forkHeight(s), s.forkTravel * (s.selected !== null && s.phase === 'forklift' && s.action !== 'returning' ? pathLength(forkRoute(s)) : 0));
      cargo.forEach((c, n) => {
        const suspended = s.craneAttached && n === s.selected && s.action !== 'hoisting';
        const p = suspended ? raised : cargoPose(s, n as Cargo);
        c.root.visible = !s.loaded.includes(n as Cargo) || (outgoing ? boat.root.visible : truck.root.visible);
        const aboard = outgoing ? s.loaded.includes(n as Cargo) : !s.unloaded.includes(n as Cargo);
        const landed = (outgoing ? s.loaded : s.unloaded).at(-1) === n && (s.action === 'unhooking' || craneLeaving);
        const settle = landed && !reduced.matches ? rebound(s.elapsed / 0.27) * 0.065 : 0;
        c.root.position.set(p.x, p.y + (aboard ? heave : 0) + settle, p.z);
        c.root.rotation.y = cargoYaw(s, n as Cargo, f.yaw);
      });
      mooring.forEach((m, n) => { m.visible = s.boat === 1 && i < sequence.indexOf('departure') && (s.phase !== 'ship-transport' || s.haul === 0); link(m, new THREE.Vector3(n ? 2.4 : -3.5, 0.7, -4.65), new THREE.Vector3(n ? 4 : -5, 0.5, -3.32)); });
      const farewell = farewellTime(s);
      const crossing = (farewell - FERRY_ENTRANCE) / (2 * FAREWELL_PHRASE - FERRY_ENTRANCE);
      ferry.root.visible = crossing > 0 && crossing < 1;
      if (ferry.root.visible) {
        const centre = s.round.layout ? 3.5 : -3.5;
        ferry.root.position.set(centre + (1 - 2 * crossing) * (camera.right * 1.1 + 6), -0.28 + 0.035 * Math.sin(farewell * 2.4), -10.1);
        ferry.passengers.forEach((person, i) => {
          const raised = smooth((farewell - FAREWELL_PHRASE - i * 0.18) / 0.8);
          person.look(idle, i, 0.17, true);
          person.arm.rotation.z = 0.12 + raised * (2.4 + 0.4 * Math.sin(4.1 * farewell + i));
        });
      }
      workers.forEach((p, i) => {
        const waving = s.phase === 'complete' || s.phase === 'arrival';
        p.look(idle, i, -0.49, waving);
        p.arm.rotation.z = waving ? 2.31 + Math.sin(idle * 4 + i) * 0.41 : 0.13;
      });
      waves.forEach((w, n) => {
        const t = (time / 12 + n * 0.137) % 1, fade = Math.sin(t * Math.PI);
        w.position.set(-13 + n % 8 * 3.7 + (t - 0.5) * 3.2, -0.455, -8.7 - Math.floor(n / 8) * 2.8);
        w.material.opacity = fade * 0.65; w.scale.x = 0.7 + fade * 0.5;
      });
      const dt = previousTime === undefined ? 0 : clamp(time - previousTime, 0, 0.1);
      const moving = previousBoatX !== undefined && dt > 0 && boat.root.visible && Math.abs(boat.root.position.x - previousBoatX) > 0.0001;
      wakeStrength += ((moving ? 1 : 0) - wakeStrength) * Math.min(1, dt * 3);
      previousTime = time; previousBoatX = boat.root.position.x;
      wake.forEach((w, n) => {
        const row = Math.floor(n / 2), side = n % 2 ? 1 : -1, ripple = (time * 0.35) % 0.55;
        w.visible = boat.root.visible && wakeStrength > 0.01;
        w.position.set(boat.root.position.x - 4.2 - row * 0.55 - ripple, -0.451, SHIP_Z + side * (1.15 + row * 0.16));
        w.rotation.y = side * 0.28; w.material.opacity = wakeStrength * (1 - row / 6) * 0.45;
      });
      confetti.forEach((p, n) => { p.visible = s.phase === 'complete'; const t = (time * 0.23 + n / 28) % 1; p.position.set(Math.sin(n * 5) * 8, 7 - t * 6, 1 + Math.cos(n * 7) * 3); p.rotation.set(time, n, time + n); p.scale.setScalar(Math.sin(t * Math.PI)); });
      const info = task(s), path = s.phase === 'forklift' ? info?.route : undefined;
      routeDots.forEach((m, n) => {
        m.visible = !!path && n * 0.35 < pathLength(path);
        if (path && m.visible) {
          let left = n * 0.35;
          for (let j = 1; j < path.length; j++) { const length = distance(path[j - 1], path[j]); if (left <= length) { const p = mix(path[j - 1], path[j], length ? left / length : 1); m.position.set(p.x, 0.035, p.z); break; } left -= length; }
        }
      });
      renderer.render(scene, camera);
    },
  };
});

export type PortScene = Effect.Success<ReturnType<typeof createPortScene>>;
