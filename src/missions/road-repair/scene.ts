import { addDaylight, addGround } from '../../runtime/daylight.ts';
import { createTownHouse, createTownTree } from '../../runtime/town-scenery.ts';
import { createTrafficCone } from '../../runtime/traffic-cone.ts';
import { Effect } from 'effect';
import { acquireRenderer, acquireScene } from '../../runtime/scene-lifecycle.ts';
import { createRoadBarrier } from '../../runtime/road-barrier.ts';
import * as THREE from 'three';
import { motionPreference, gravelFlight } from '../../runtime/motion.ts';
import { pose } from './domain/dump-truck.ts';
import type { Tuning } from './domain/dump-truck.ts';
import { HAUL_EXIT, HAUL_Z, HAUL_SCALE, BARRIER_X, ROLLER_LEFT, ROLLER_RIGHT, roadPose, marchPhrase, trafficEnd } from './domain/road.ts';
import type { RoadState } from './domain/road.ts';
import { HOME, UNLOAD, hasBucketLoad, nearestChunk, smooth } from './domain/excavator.ts';
import type { Point } from './domain/excavator.ts';
import { createShapes } from '../../runtime/geometry.ts';
import type { DragHint } from '../../runtime/drag-hint.ts';
import { DAMAGE, DAMAGE_PATTERNS, DEFAULT_ROUND, roadDamage, siteX, haulDirection, rollerDirection } from './domain/round.ts';
import { createRepairSurface, roadHalfLength, roadHalfWidth } from './road-surface.ts';
import { createDumpTruck } from '../../runtime/dump-truck.ts';
import { createExcavatorVisual, createRollerVisual, createCarVisual, createDeliveryTruck } from './vehicles.ts';

export const createScene = (host: HTMLElement, makeRenderer = () => new THREE.WebGLRenderer({ antialias: true, alpha: false })) => Effect.gen(function* () {
  const renderer = yield* acquireRenderer(makeRenderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor('#bde6eb');
  renderer.domElement.setAttribute('aria-label', '修路工地：挖除舊路面、裝車清運、運料填補與壓平通車');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.append(renderer.domElement);
  const scene = yield* acquireScene();
  const site = new THREE.Group(); scene.add(site);
  let currentRound = DEFAULT_ROUND;
  const camera = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 300);
  // Move back along the same view axis so portrait ground is not near-clipped.
  camera.position.set(24, 30.8, 64);
  camera.lookAt(0, 0.4, 0);
  const sun = addDaylight(scene, [-5, 12, 8], { left: -12, right: 12, top: 12, bottom: -12, near: 0.5, far: 40 });
  yield* Effect.addFinalizer(() => Effect.sync(() => sun.shadow.dispose()));
  const shapes = createShapes();
  const reduced = motionPreference();
  yield* Effect.addFinalizer(() => Effect.sync(() => shapes.disposeMaterials()));
  const { box, cylinder, material } = shapes;

  addGround(site, 300, -0.25, '#99c98a');
  const surfaces = Object.fromEntries(DAMAGE_PATTERNS.map(pattern => {
    const surface = createRepairSurface(shapes, DAMAGE[pattern]); site.add(surface.root);
    return [pattern, surface];
  })) as Record<typeof DAMAGE_PATTERNS[number], ReturnType<typeof createRepairSurface>>;
  for (const z of [-3.15, 3.15]) box(site, [2 * roadHalfLength, 0.24, 0.35], [0, -0.05, z], '#e2ddc9');
  const repairedMarkings: THREE.Mesh[] = [];
  for (let x = 1.5 - roadHalfLength; x < roadHalfLength; x += 3) {
    const marking = box(site, [1.25, 0.015, 0.1], [x, -0.045, 0], '#e6dfba');
    if (x > 0.2 && x < 4.3) repairedMarkings.push(marking);
  }
  // A few simple landmarks keep the scene readable without external assets.
  for (const [x, z, scale] of [[-8, -6, 1], [5, -6, 1.2], [9, -4, 0.8], [-9, 5, 0.85]]) {
    const tree = createTownTree(shapes, x > 0);
    tree.position.set(x, 0, z); tree.scale.setScalar(scale * 0.84); site.add(tree);
  }
  for (const x of [-4, 0, 3.5]) {
    const house = createTownHouse(shapes, x === 0 ? '#f0d7a1' : '#c8d7c2', x < 0 ? '#a0b59e' : x > 0 ? '#80a9af' : '#db9876');
    house.scale.set(0.42, 0.68, 0.56); house.position.set(x, -0.15, -10); site.add(house);
  }
  const verge = new THREE.Group();
  for (const x of [-4, 0, 3.5]) {
    box(verge, [0.91, 0.05, 5.4], [x, -0.213, -5.99], '#e3d5af');
    for (const dir of [-1, 1]) {
      box(verge, [1, 0.37, 0.42], [x + dir * 1.08, -0.08, -5.6], '#80ac73');
      for (const dx of [-0.44, 0.44]) box(verge, [0.13, 0.59, 0.15], [x + dir * 1.08 + dx, 0.02, -5.4], '#f2d9ad');
    }
  }
  shapes.fuse(verge);
  site.add(verge);
  const siteEquipment = new THREE.Group(); site.add(siteEquipment);
  for (const [x, z] of [[4.9, -1.7], [4.9, 1.7], [-6.5, -1.7]]) {
    const cone = createTrafficCone(shapes);
    cone.position.set(x, 0, z); siteEquipment.add(cone);
  }

  const delivery = createDumpTruck(shapes);
  const { root: truck, bed, cargo, hitbox, bedGrip } = delivery;
  site.add(truck);
  const hauler = createDumpTruck(shapes, true);
  hauler.root.name = 'cleanup-truck';
  hauler.root.scale.setScalar(HAUL_SCALE); hauler.cargo.visible = false;
  site.add(hauler.root);
  const gravel: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) gravel.push(box(site, [0.16, 0.15, 0.15], [0, 0, 0], '#c3a077'));
  const excavator = createExcavatorVisual(shapes);
  site.add(excavator.root, ...excavator.chunks, ...excavator.halos);
  hauler.root.add(...excavator.loaded);
  const roller = createRollerVisual(shapes);
  site.add(roller.root);
  const car = createCarVisual(shapes), cargoTruck = createDeliveryTruck(shapes);
  const traffic = new THREE.Group();
  car.root.position.z = roadHalfWidth / 2;
  cargoTruck.root.position.z = -roadHalfWidth / 2;
  traffic.add(car.root, cargoTruck.root);
  scene.add(traffic);
  // A metre along the road projects shorter than a metre across the screen.
  // Include each vehicle's width so its far bumper clears the edge in either layout.
  const skew = Math.abs(camera.position.x / camera.position.z);
  const roadToScreen = camera.position.z / Math.hypot(camera.position.x, camera.position.z);
  function crossing(root: THREE.Group) {
    const box = new THREE.Box3().setFromObject(root);
    return (progress: number) => {
      const edge = camera.right / roadToScreen;
      const left = -edge - box.max.x + box.min.z * skew;
      const right = edge - box.min.x + box.max.z * skew;
      return THREE.MathUtils.lerp(left, right, progress);
    };
  }
  const carX = crossing(car.root), cargoX = crossing(cargoTruck.root);
  const barriers = BARRIER_X.map(x => {
    const root = createRoadBarrier(shapes);
    root.position.x = x;
    site.add(root);
    return root;
  });
  const confetti: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) {
    confetti.push(box(site, [0.12, 0.12, 0.08], [0, 0, 0], ['#f0b950', '#68b3ba', '#f49a7d'][i % 3]));
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const resize = yield* Effect.acquireRelease(Effect.sync(() => new ResizeObserver(() => {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    const aspect = width / height;
    // Keep both mirrored work sites; trim only the unused vertical surround.
    const viewHeight = Math.max(10.25, 15.4 / aspect);
    camera.left = -viewHeight * aspect / 2;
    camera.right = viewHeight * aspect / 2;
    camera.top = viewHeight / 2 + 1.2;
    camera.bottom = -viewHeight / 2 + 1.2;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  })), value => Effect.sync(() => value.disconnect()));
  resize.observe(host);
  function setRay(clientX: number, clientY: number) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((clientX - bounds.left) / bounds.width * 2 - 1, -(clientY - bounds.top) / bounds.height * 2 + 1);
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);
  }
  function excavationControls(state: RoadState) {
    const bounds = renderer.domElement.getBoundingClientRect();
    const project = (p: Point) => {
      const v = new THREE.Vector3(siteX(state.round, p.x), p.y, p.z).project(camera);
      return { x: (v.x + 1) * bounds.width / 2, y: (1 - v.y) * bounds.height / 2 };
    };
    const loaded = hasBucketLoad(state.excavator);
    const b = state.excavator.bucket;
    const from = project({ ...b, x: b.x + 0.15, y: b.y - 0.1 });
    const damage = roadDamage(state.round);
    const suggested = nearestChunk(state.excavator, b, damage.chunks);
    const target = loaded ? { ...UNLOAD, y: 1.45 } : { ...(suggested === undefined ? HOME : damage.chunks[suggested]), y: 0.11 };
    const to = project(target);
    const bedEdge = project({ ...target, x: target.x + 1 });
    const width = Math.max(88, Math.abs(bedEdge.x - to.x) * 2 + 24);
    return { bounds, from, to, gripSize: Math.max(64, Math.abs(project({ ...b, x: b.x + 1 }).x - project(b).x) + 22), width, height: Math.max(60, width * 0.55) };
  }
  function excavationChunkHit(clientX: number, clientY: number, state: RoadState) {
    setRay(clientX, clientY);
    const surface = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.11), new THREE.Vector3());
    if (!surface) return;
    const point = { x: siteX(state.round, surface.x), y: HOME.y, z: surface.z };
    const chunks = roadDamage(state.round).chunks;
    const index = nearestChunk(state.excavator, point, chunks);
    return index !== undefined && Math.hypot(chunks[index].x - point.x, chunks[index].z - point.z) <= 0.9 ? index : undefined;
  }
  function excavationTargetHit(clientX: number, clientY: number, state: RoadState) {
    if (!hasBucketLoad(state.excavator)) return excavationChunkHit(clientX, clientY, state) !== undefined;
    const { bounds, to, width, height } = excavationControls(state);
    return ((clientX - bounds.left - to.x) / (width / 2)) ** 2 + ((clientY - bounds.top - to.y) / (height / 2)) ** 2 <= 1;
  }
  return {
    canvas: renderer.domElement,
    excavationControls,
    excavationTargetHit,
    excavationChunkHit,
    dragHint(state: RoadState, tuning: Tuning): DragHint | undefined {
      if (state.access !== 'working') return;
      const bounds = renderer.domElement.getBoundingClientRect();
      const project = (x: number, y: number, z: number) => {
        const point = new THREE.Vector3(siteX(state.round, x), y, z).project(camera);
        return { x: (point.x + 1) * bounds.width / 2, y: (1 - point.y) * bounds.height / 2 };
      };
      if (state.phase === 'excavator' && ['ready', 'carrying'].includes(state.excavator.action)) {
        const { from, to } = excavationControls(state);
        return { from, to, direction: to.x >= from.x ? 'right' : 'left', label: hasBucketLoad(state.excavator) ? '拖到車斗，放開' : '拖過去，挖起來' };
      }
      if (state.phase === 'dump-truck' && state.truck.phase === 'ready') {
        const from = bedGrip.project(camera, renderer.domElement);
        return { from, to: { x: from.x, y: from.y - tuning.dragThreshold - 20 }, direction: 'up', label: '按住車斗前端，往上拉' };
      }
      if (state.phase === 'haul-away' && state.hauler.action === 'ready') {
        return { from: project(state.hauler.x - 0.6, 1.1, HAUL_Z), to: project(HAUL_EXIT - 0.6, 1.1, HAUL_Z), direction: haulDirection(state.round), label: `按住清運車，往${haulDirection(state.round) === 'left' ? '左' : '右'}拖，把舊路面載走` };
      }
      if (state.phase === 'roller' && state.roller.action === 'ready') {
        const right = state.roller.passes === 0;
        return { from: project(state.roller.x, 1.2, 0), to: project(right ? ROLLER_RIGHT : ROLLER_LEFT, 1.2, 0), direction: rollerDirection(state.round, state.roller.passes), label: `按住車子，往${rollerDirection(state.round, state.roller.passes) === 'right' ? '右' : '左'}拖` };
      }
    },
    hit(clientX: number, clientY: number, state: RoadState) {
      if (state.phase === 'excavator') {
        const { bounds, from, gripSize } = excavationControls(state);
        if (Math.hypot(clientX - bounds.left - from.x, clientY - bounds.top - from.y) <= gripSize / 2) return true;
      }
      setRay(clientX, clientY);
      if (state.phase === 'dump-truck' && bedGrip.hit(clientX, clientY, camera, renderer.domElement)) return true;
      const target = state.phase === 'excavator' ? excavator.hitbox : state.phase === 'haul-away' ? hauler.driveHitbox : state.phase === 'dump-truck' ? hitbox : state.phase === 'roller' ? roller.hitbox : undefined;
      return !!target && raycaster.intersectObject(target).length > 0;
    },
    onPlane(clientX: number, clientY: number, height: number) {
      setRay(clientX, clientY);
      const point = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
      return point ? { x: siteX(currentRound, point.x), y: point.y, z: point.z } : undefined;
    },
    excavationAim(clientX: number, clientY: number, state: RoadState, aim: Point): Point {
      if (hasBucketLoad(state.excavator)) return excavationTargetHit(clientX, clientY, state) ? UNLOAD : aim;
      const index = excavationChunkHit(clientX, clientY, state);
      return index === undefined ? aim : { ...roadDamage(state.round).chunks[index], y: HOME.y };
    },
    render(state: RoadState, tuning: Tuning, time: number) {
      currentRound = state.round; site.scale.x = siteX(state.round, 1);
      // Turn both lanes around with the layout so each driver's right stays on the right.
      traffic.rotation.y = state.round.layout * Math.PI;
      for (const pattern of DAMAGE_PATTERNS) surfaces[pattern].root.visible = pattern === state.round.pattern;
      const { pit, fill, asphalt, repairedRoad, fillStones } = surfaces[state.round.pattern];
      const current = pose(state.truck, tuning);
      const road = roadPose(state, tuning);
      const celebrating = state.phase === 'complete' || (state.phase === 'traffic' && state.elapsed >= 3.9);
      // Temporary equipment is cleared before the first car enters.
      siteEquipment.visible = state.phase !== 'traffic' && state.phase !== 'complete';
      const excavatorOffset = state.excavator.action === 'entering' ? -9 * (1 - smooth(state.excavator.elapsed / 0.9)) : -10 * road.departure;
      excavator.root.scale.setScalar(1);
      excavator.root.position.z = 0;
      excavator.root.position.y = 0;
      excavator.render(state.excavator, state.phase === 'excavator', excavatorOffset, time, state.access === 'working', roadDamage(state.round), reduced.matches);
      truck.visible = state.phase === 'dump-truck';
      truck.scale.setScalar(1);
      truck.position.set(current.x - (state.truck.phase === 'complete' ? 10 * road.departure : 0), 0, 0);
      bed.rotation.z = -current.tilt;
      delivery.roll(truck.position.x + 9);
      hauler.root.visible = state.phase === 'excavator' || state.phase === 'haul-away';
      hauler.root.position.set(road.haulerX, 0, HAUL_Z); hauler.roll(road.haulerX / HAUL_SCALE);
      pit.visible = road.flatten < 1;
      fill.visible = road.fill > 0 && road.flatten < 1;
      fill.scale.set(Math.max(0.01, road.fill), 1 - road.compact * 0.9, Math.max(0.01, road.fill));
      // The truck fills the base, then a short spreading animation lays the
      // darker road material before the roller arrives to compact it.
      const paving = state.phase === 'dump-truck' && ['lowering', 'complete'].includes(state.truck.phase)
        ? state.truck.phase === 'complete' ? 1 : smooth(state.truck.elapsed / 0.7)
        : state.phase === 'roller' || state.phase === 'traffic' || state.phase === 'complete' ? 1 : 0;
      asphalt.visible = paving > 0 && road.flatten < 1;
      asphalt.scale.x = Math.max(0.001, paving);
      asphalt.position.y = fill.position.y + 0.08 * fill.scale.y + 0.02;
      repairedRoad.visible = road.flatten > 0;
      repairedRoad.scale.x = Math.max(0.01, road.flatten);
      repairedMarkings.forEach(marking => { marking.visible = road.flatten === 1; });
      // Site-local coordinates keep the contact line aligned in both layouts.
      const drumX = road.rollerX + roller.drumOffset;
      for (let i = 0; i < fillStones.length; i++) {
        const paved = paving >= (i + 1) / 17;
        fillStones[i].visible = road.fill > (i + 1) / 17 && road.flatten < 1;
        fillStones[i].material = material(paved ? '#626e74' : '#c9a574');
        const distance = drumX - fillStones[i].position.x;
        const swept = state.phase !== 'roller' ? 0 : state.roller.passes === 0
          ? 0.5 * smooth(0.5 + distance * 2) : 0.5 + 0.5 * smooth(0.5 - distance * 2);
        fillStones[i].scale.y = 1 - Math.max(road.compact, swept) * 0.96;
        fillStones[i].position.y = (paved ? asphalt.position.y + 0.02 : fill.position.y + 0.08 * fill.scale.y) + 0.06 * fillStones[i].scale.y;
      }
      cargo.visible = current.fill < 0.95;
      const remaining = Math.max(0.01, 1 - current.fill);
      cargo.scale.x = cargo.scale.y = Math.sqrt(remaining);
      cargo.position.set(-0.1 - 1.2 * cargo.scale.x, -0.035 + 0.115 * cargo.scale.y, 0);
      gravel.forEach((stone, i) => {
        stone.visible = truck.visible && state.truck.phase === 'dumping' && current.fill > 0 && current.fill < 1;
        if (!stone.visible) return;
        const g = gravelFlight(current.fill, i, 4);
        stone.visible = g.visible;
        const contact = 0.13 + (reduced.matches ? 0 : 0.13 * g.bounce);
        stone.position.set(0.14 + g.distance * 2.1, contact + 1.41 * g.height, Math.sin(i * 5) * (0.35 + 0.36 * g.distance));
        stone.rotation.set(g.spin, i, g.spin * 0.71);
      });
      confetti.forEach((piece, i) => {
        piece.visible = celebrating;
        const t = (time * 0.28 + i / confetti.length) % 1;
        piece.position.set(1.8 + Math.sin(i * 8) * 2.4, 4.8 - t * 4.5, Math.cos(i * 3) * 1.3);
        piece.rotation.set(time + i, time, i);
        piece.scale.setScalar(Math.sin(t * Math.PI));
      });
      roller.root.visible = state.phase === 'roller';
      roller.root.scale.setScalar(1);
      roller.root.position.y = roller.root.position.z = 0;
      roller.render(road.rollerX - (state.roller.action === 'complete' ? 10 * road.departure : 0));
      const trafficTime = state.phase === 'complete' ? trafficEnd : state.phase === 'traffic' ? state.elapsed : 0;
      barriers.forEach((barrier, index) => {
        barrier.position.z = road.barrierZ[index];
        barrier.visible = state.phase !== 'complete' && trafficTime < 0.85;
      });
      car.root.visible = trafficTime >= 0.85 && trafficTime < 3.9;
      if (car.root.visible) car.render(carX(smooth((trafficTime - 0.85) / (3.9 - 0.85))));
      cargoTruck.root.visible = trafficTime >= marchPhrase && trafficTime < trafficEnd;
      if (cargoTruck.root.visible) cargoTruck.render(cargoX((trafficEnd - trafficTime) / marchPhrase));
      renderer.render(scene, camera);
    },
  };
});

export type RoadScene = Effect.Success<ReturnType<typeof createScene>>;
