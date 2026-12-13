import { addDaylight, addGround } from '../../runtime/daylight.ts';
import { createParkingBay } from '../../runtime/parking.ts';
import { Effect } from 'effect';
import * as THREE from 'three';
import { motionPreference } from '../../runtime/motion.ts';
import { acquireRenderer, acquireScene } from '../../runtime/scene-lifecycle.ts';
import { createShapes } from '../../runtime/geometry.ts';
import { createResident } from '../../runtime/resident.ts';
import { createPerson } from '../../runtime/emergency-models.ts';
import { createTownBench, createStation, createTownTree } from '../../runtime/town-scenery.ts';
import { createMaintenanceTrain, createFreightTrain } from './service-trains.ts';
import { freightStop } from './domain/service-arrival.ts';
import { createTrain, palettes } from './vehicles.ts';
import { createRailCamera, resizeRailCamera } from './view.ts';
import { available, departureSeconds, finaleTime, smooth, trains, type RailState, type Train } from './domain/rail.ts';
import { bay, boardingRoute, destinationTrain, doorPoint, seatPoint, sourceTrain, trainPose, transferRoute, waitingPoint, walkPose, WIDTH, type Point } from './domain/station.ts';
import { CAB_TIP, carSegments, profiles } from './domain/formation.ts';
interface Screen { x: number; y: number }
export const createRailScene = (host: HTMLElement, makeRenderer = () => new THREE.WebGLRenderer({ antialias: true })) => Effect.gen(function* () {
  const renderer = yield* acquireRenderer(makeRenderer); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearColor('#dfe8ce');
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.setAttribute('aria-label', '列車轉乘：拖列車靠站、拉開車門，幫乘客轉乘出發'); host.append(canvas);
  const scene = yield* acquireScene(), camera = createRailCamera();
  const sun = addDaylight(scene, [-14, 25, 16], { left: -22, right: 22, top: 18, bottom: -18, far: 90 });
  yield* Effect.addFinalizer(() => Effect.sync(() => sun.shadow.dispose()));
  const shapes = createShapes();
  const reduced = motionPreference(); yield* Effect.addFinalizer(() => Effect.sync(() => shapes.disposeMaterials()));
  const { box, material, cylinder } = shapes;
  addGround(scene, 220, -0.06, '#c4d6ac');
  box(scene, [4.2, 0.25, 10.15], [0, 0.12, 1.82], '#e9ddbe');
  // Short dashed paths make the pedestrian concourse legible without covering the people.
  for (let z = -2.5; z < 6.5; z += 0.65) for (const x of [-0.6, 0.6]) box(scene, [0.12, 0.018, 0.25], [x, 0.26, z], '#c4bb98');
  const platforms = Object.fromEntries(trains.map(t => {
    const group = new THREE.Group(); group.name = `rail-platform-${t}`; scene.add(group);
    const floor = profiles[t].floor;
    box(group, [57, floor, 2.3], [31.5, floor / 2, 2.12], '#e4d8b9');
    box(group, [57, 0.028, 0.16], [31.5, floor + 0.014, 1.1], '#f8e3a0');
    box(group, [57, 0.12, 0.052], [31.5, floor - 0.081, 3.25], '#b7a485');
    const shape = new THREE.Shape(); shape.moveTo(1.9, 0.02); shape.lineTo(3, 0.02); shape.lineTo(3, floor); shape.lineTo(1.9, 0.25); shape.closePath();
    const ramp = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.3, bevelEnabled: false }), material('#f3e7cb')); ramp.position.z = 0.97; ramp.receiveShadow = true; group.add(ramp);
    box(group, [75, 0.08, 2.05], [40.5, 0.015, 0], '#91a199');
    for (const z of [-0.65, 0.65]) box(group, [75, 0.055, 0.07], [40.5, 0.09, z], '#7b8e8a');
    // Short sections can be culled as units even on portrait screens.
    for (let section = 0; section < 13; section++) {
      const details = new THREE.Group(); group.add(details);
      for (let i = section * 12; i < (section + 1) * 12; i++) {
        const edge = 3.1 + i * 0.48, tie = 3 + i * 0.52;
        if (edge < 60) box(details, [0.2, 0.025, 0.07], [edge, floor + 0.02, 1.34], '#c7b68a');
        if (tie < 78) box(details, [0.14, 0.045, 1.6], [tie, 0.05, 0], '#a08e70');
      }
      shapes.fuse(details);
    }
    // Physical buffer stop terminates each rail before the pedestrian concourse.
    for (const z of [-0.65, 0.65]) box(group, [0.14, 0.42, 0.13], [2.65, 0.3, z], '#8c9d8a');
    box(group, [0.22, 0.13, 1.55], [2.65, 0.54, 0], '#d2a47a');
    const bench = createTownBench(shapes); bench.scale.setScalar(0.34); bench.position.set(10.8, floor, 2.64); group.add(bench);
    cylinder(group, 0.045, 1.35, [9.8, floor + 0.7, 2.68], '#8fa495', 8);
    const sign = box(group, [0.7, 0.5, 0.08], [9.8, floor + 1.45, 2.68], palettes[0][t]);
    // Shelter just the far benches. Keep the cab, doorway and central walk unobstructed.
    const shelter = new THREE.Group(); group.add(shelter);
    for (const x of [9.32, 12.22]) {
      box(shelter, [0.091, 1.79, 0.095], [x, floor + 0.88, 2.91], '#688887');
      box(shelter, [0.109, 0.096, 1.24], [x, floor + 1.73, 2.57], '#678887');
    }
    box(shelter, [3.85, 0.09, 1.27], [10.77, floor + 1.841, 2.61], '#79a5a8');
    for (const x of [9.32, 10.28, 11.25, 12.22]) box(shelter, [0.088, 0.053, 1.25], [x, floor + 1.903, 2.61], '#acc7bb');
    box(shelter, [3.91, 0.153, 0.097], [10.77, floor + 1.83, 3.208], '#ffebbd');
    shapes.fuse(shelter).name = 'platform-shelter';
    // A small train-shaped silhouette is physical station decoration, alongside the matching SVG label.
    box(group, [0.43, 0.19, 0.09], [9.8, floor + 1.43, 2.74], '#fff0cb');
    // The near rim crosses the platform lip, clear of its safety stripe.
    const parking = createParkingBay(group, 'rail-parking-' + t, profiles[t].headLength + 0.4, WIDTH + 0.76, 0, floor + 0.05, 0);
    return [t, { group, sign, parking }];
  })) as Record<Train, { group: THREE.Group; parking: ReturnType<typeof createParkingBay>; sign: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial> }>;
  const station = createStation(shapes, '#efdfbf', '#a1b5a3', [0.56, 0.42, 0.5]);
  station.position.set(0, 0, -7.9);
  scene.add(station);
  for (const [x, z] of [[-11.8, -7.4], [11.8, -7.4], [-12.8, 8.7], [12.8, 8.7]]) {
    const tree = createTownTree(shapes, x > 0); tree.position.set(x, 0, z); tree.scale.setScalar(0.5); scene.add(tree);
  }
  const models = Object.fromEntries(trains.map(t => { const model = createTrain(shapes, t); scene.add(model.root); return [t, model]; })) as Record<Train, ReturnType<typeof createTrain>>;
  const passengers = Array.from({ length: 6 }, (_, id) => {
    const p = createResident(shapes, id); p.root.name = `rail-passenger-${id}`; p.root.scale.setScalar(id === 1 || id === 4 ? 0.62 : 0.74); scene.add(p.root);
    if (id === 1 || id === 4) box(p.root, [0.27, 0.3, 0.13], [0, 0.5, -0.2], '#b99674');
    return p;
  });
  const steward = createPerson(shapes, true); steward.root.scale.setScalar(0.74); steward.root.position.set(0, 0.25, 1.4); scene.add(steward.root);
  const confetti = Array.from({ length: 40 }, (_, i) => box(scene, [0.11, 0.14, 0.04], [0, 0, 0], ['#d9b76a', '#a3bb9b', '#ce9c87', '#afa0c2'][i % 4]));
  const resize = yield* Effect.acquireRelease(Effect.sync(() => new ResizeObserver(() => {
    const r = host.getBoundingClientRect(); if (!r.width || !r.height) return;
    resizeRailCamera(camera, r.width / r.height); renderer.setSize(r.width, r.height);
  })), observer => Effect.sync(() => observer.disconnect())); resize.observe(host);
  const outside = () => Math.max(22, camera.right + CAB_TIP + 3);
  function screen(p: Point): Screen {
    camera.updateMatrixWorld(true); const r = canvas.getBoundingClientRect(), v = new THREE.Vector3(p.x, p.y, p.z).project(camera);
    return { x: (v.x + 1) * r.width / 2, y: (1 - v.y) * r.height / 2 };
  }
  function task(s: RailState, t: Train) {
    const b = bay(s.round, t), pose = trainPose(s, t, outside());
    if (s.phase === 'door') {
      const from = screen(doorPoint(s, t, outside()));
      return { train: t, kind: 'door' as const, value: s.door, from, to: { x: from.x - b.side * Math.max(72, canvas.clientWidth * 0.08) * (1 - s.door), y: from.y } };
    }
    const exit = s.phase === 'exit', value = s.phase === 'choose' ? 0 : s.travel;
    if (!exit) {
      const cab = (x: number) => screen({ x: x - b.side * (CAB_TIP - 0.9), y: 0.95, z: b.z });
      const to = cab(b.x);
      return { train: t, kind: 'drive' as const, value, from: cab(pose.x), to };
    }
    return { train: t, kind: 'drive' as const, value, from: screen({ ...pose, x: pose.x - b.side * profiles[t].door, y: 1.1 }), to: screen({ x: b.x + b.side * 1.7 - b.side * profiles[t].door, y: 1.1, z: b.z }) };
  }
  function bounds(s: RailState, t: Train) {
    const p = trainPose(s, t, outside()), bank = bay(s.round, t), cab = carSegments(t)[0];
    const centreX = p.x - bank.side * (cab.front + cab.rear) / 2;
    const a = screen({ x: p.x - bank.side * cab.rear, y: 0.1, z: p.z }), b = screen({ x: p.x - bank.side * cab.front, y: profiles[t].roof + 0.6, z: p.z });
    return { centre: screen({ ...p, x: centreX, y: 0.12 }), label: screen({ ...p, x: centreX, y: 3.2 }), width: Math.abs(b.x - a.x) + 16, height: Math.abs(b.y - a.y) + 12 };
  }

  function hit(x: number, y: number, s: RailState): Train | undefined {
    const eligible = available(s), r = canvas.getBoundingClientRect();
    if (s.phase === 'door') {
      const point = task(s, s.selected!).from;
      return Math.hypot(x - r.x - point.x, y - r.y - point.y) <= 48 ? s.selected! : undefined;
    }
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((x - r.x) / r.width * 2 - 1, -(y - r.y) / r.height * 2 + 1), camera);
    scene.updateMatrixWorld(true);
    const hits = ray.intersectObjects(eligible.map(t => models[t].root), true);
    return eligible.find(t => hits.some(h => { for (let parent: THREE.Object3D | null = h.object; parent; parent = parent.parent) if (parent === models[t].root) return true; return false; }));
  }
  let workTrains: ReturnType<typeof createMaintenanceTrain>[] | undefined;
  function render(s: RailState, time: number) {
    const idle = reduced.matches ? 0 : time;
    const choices = s.phase === 'choose' ? available(s) : [];
    for (const t of trains) {
      const p = trainPose(s, t, outside()), b = bay(s.round, t), model = models[t];
      const parking = platforms[t].parking;
      parking.mesh.position.x = b.side * b.x - CAB_TIP + profiles[t].headLength / 2;
      const arriving = s.phase === 'approach' && s.selected === t;
      parking.update(time, choices.includes(t) ? 'ready'
        : arriving ? s.action === 'ready' ? 'ready' : s.dwell > 0 ? 'aligned' : 'dragging'
        : s.phase === 'door' && s.selected === t ? 'parked' : undefined);
      model.root.visible = p.visible; model.root.position.set(p.x, p.y, p.z); model.root.scale.x = -b.side; model.pose(-b.side * p.x, s.selected === t ? s.door : 0, s.round.palette, -b.side * p.direction);
      platforms[t].group.scale.x = b.side; platforms[t].group.position.z = b.z; platforms[t].sign.material = material(palettes[s.round.palette][t]);
    }
    for (let id = 0; id < passengers.length; id++) {
      const person = passengers[id], source = sourceTrain(s.round, id), destination = destinationTrain(s.round, id);
      const unloading = s.selected === source && s.phase === 'passengers', boarding = s.selected === destination && s.phase === 'passengers';
      const leftSource = s.order.includes(source) || s.selected === source && ['closing', 'exit', 'departure'].includes(s.phase);
      const onDestination = s.order.includes(destination) || s.selected === destination && ['closing', 'exit', 'departure'].includes(s.phase);
      let p: Point & { heading?: number }, walking = false;
      if (unloading) { const f = Math.min(1, Math.max(0, (s.elapsed - (id % 3) * 0.3) / 6.1)); p = walkPose(transferRoute(s, id), f); walking = f > 0 && f < 1; }
      else if (boarding) { const f = Math.min(1, Math.max(0, (s.elapsed - Math.floor(id / 2) * 0.3) / 2.8)); p = walkPose(boardingRoute(s, id), f); walking = f > 0 && f < 1; }
      else p = onDestination ? seatPoint(s, destination, id, outside()) : leftSource ? waitingPoint(s.round, id) : seatPoint(s, source, id, outside());
      person.root.visible = unloading || boarding || (leftSource && !onDestination) || trainPose(s, onDestination ? destination : source, outside()).visible;
      person.shirt.material = material(['#dcaa7b', '#93b2a3', '#e9c26e', '#b2a0c2'][(id + s.round.cast) % 4]);
      person.root.position.set(p.x, p.y + 0.08, p.z); person.root.rotation.y = p.heading ?? 0;
      person.legs.forEach((leg, n) => { leg.rotation.x = walking ? Math.sin(time * 9 + id + n * Math.PI) * 0.48 : !leftSource || onDestination ? -0.9 : 0; });
      const waiting = !walking && leftSource && !onDestination && !boarding;
      person.look(idle, id, waiting ? bay(s.round, destination).side * 0.42 : 0, boarding || onDestination);
      person.root.rotation.z = waiting && idle ? 0.049 * Math.sin(idle * 1.74 + id * 2.3) : 0;
      person.arm.rotation.x = walking ? -0.42 * Math.sin(time * 9 + id) : 0;
      person.otherArm.rotation.x = -person.arm.rotation.x;
      person.arm.rotation.z = onDestination && s.selected === destination ? 2.18 + Math.sin(idle * 5 + id) * 0.4 : 0.08;
    }
    const seconds = finaleTime(s);
    const serviceTime = seconds ?? -1;
    if (serviceTime >= departureSeconds && !workTrains) {
      workTrains = [createMaintenanceTrain(shapes), createFreightTrain(shapes)];
      scene.add(...workTrains.map(train => train.root));
    }
    if (workTrains) for (const train of workTrains) train.render(s.round, serviceTime, camera.right);
    const lastTrain = s.selected ?? s.order.at(-1);
    if (seconds !== undefined && lastTrain) {
      const side = bay(s.round, lastTrain).side;
      const lookBack = smooth((seconds - departureSeconds) / 0.8);
      steward.root.rotation.y = side * (1.3 * smooth(seconds / 0.5) + (Math.PI - 1.3) * lookBack);
      steward.arm.rotation.z = -0.12 + smooth(seconds / 0.6) * (1 - lookBack) * (2.3 + 0.24 * Math.sin(seconds * 7));
    } else { steward.root.rotation.y = 0; steward.arm.rotation.z = -0.12; }
    if (seconds !== undefined && seconds >= freightStop) {
      const salute = smooth((seconds - freightStop) / 0.32);
      steward.root.rotation.y = Math.PI - bay(s.round, 'regional').side * 0.8 * salute;
      steward.arm.rotation.z = -0.12 + 2.5 * salute;
    }
    const celebrating = seconds !== undefined && seconds >= freightStop;
    steward.look(idle, 7, s.selected && seconds === undefined ? bay(s.round, s.selected).side * 0.44 : 0, celebrating);
    confetti.forEach((m, i) => { m.visible = celebrating; if (celebrating) { m.position.set(Math.sin(i * 2.4) * 6, 3.5 + ((i * 0.37 - time * 0.8) % 3 + 3) % 3, 0.3 + Math.cos(i * 1.3) * 3); m.rotation.set(time + i, i, time * 0.7); } });
    renderer.render(scene, camera);
  }
  return { canvas, render, task, hit, bounds };
});
export type RailScene = Effect.Success<ReturnType<typeof createRailScene>>;
