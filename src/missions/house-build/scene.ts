import { addDaylight, addGround } from '../../runtime/daylight.ts';
import { createTownHouse, createTownTree } from '../../runtime/town-scenery.ts';
import { createParkingBay, directParking, parkingGrip } from '../../runtime/parking.ts';
import { Effect } from 'effect';
import { acquireRenderer, acquireScene } from '../../runtime/scene-lifecycle.ts';
import * as THREE from 'three';
import { gravelFlight, motionPreference } from '../../runtime/motion.ts';
import { createShapes } from '../../runtime/geometry.ts';
import { createDump, createMixer, createFlatbed, createCrane, link } from './vehicles.ts';
import { BED_LEVEL_AT, ALIGN_SECONDS, RETRACT_START, HOUSE, PARTS, LOAD_HOME, EMPTY_HOOK_HEIGHT, pickupPoint, pickupHeight, POUR_TARGETS, DELIVERY_START, DELIVERY_STOP, isCrane, isDelivery, leavingDuration, smooth, partFor, pourIndex } from './domain/house.ts';
import { nearCraneHook, craneHint, HOOK_GRIP_HEIGHT, convexOutline, crossesOutline, strokeAt, screenDistance, type ScreenPoint, CRANE_ATTACH_SECONDS, CRANE_RELEASE_SECONDS } from '../../runtime/crane-control.ts';
import type { HouseState, Point } from './domain/house.ts';
import { craneTargetReached } from './domain/crane-target.ts';
import { siteX } from './domain/round.ts';
import { createHouseParts } from './house-model.ts';
import { createResidents } from './residents.ts';
import { familyHome } from './domain/arrival.ts';
import { createGarage } from './garage.ts';
import { createCraneFollow, craneDragPoint } from '../../runtime/crane-motion.ts';
import type { DragHint } from '../../runtime/drag-hint.ts';

export const createHouseScene = (host: HTMLElement, makeRenderer = () => new THREE.WebGLRenderer({ antialias: true })) => Effect.gen(function* () {
  const renderer = yield* acquireRenderer(makeRenderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setClearColor('#d2e8e5');
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '蓋房子工地：拖車斗倒砂石、移動出料槽、運送材料和吊裝兩層樓');
  host.append(canvas);
  const scene = yield* acquireScene();
  const camera = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.1, 300);
  // Preserve the view axis while clearing the portrait ground from the near plane.
  const target = new THREE.Vector3(0, 1.8, 0.5);
  camera.position.set(32, 34.6, 70.5); camera.lookAt(target);
  const site = new THREE.Group(); scene.add(site);
  const slope = camera.position.x / (camera.position.z - target.z);
  // Local X at the edge of each lane, plus clearance for the vehicle overhang.
  const offscreen = (z: number, side: -1 | 1, clearance: number) =>
    (z - target.z) * slope * site.scale.x + side * (camera.right * Math.hypot(1, slope) + clearance);
  const sun = addDaylight(scene, [-7, 14, 7], { left: -15, right: 15, top: 15, bottom: -15, far: 45 });
  yield* Effect.addFinalizer(() => Effect.sync(() => sun.shadow.dispose()));
  const shapes = createShapes();
  const reduced = motionPreference();
  yield* Effect.addFinalizer(() => Effect.sync(() => shapes.disposeMaterials()));
  const { box, cylinder, material } = shapes;
  addGround(site, 300, -0.25, '#b7cf9e');
  box(site, [17.5, 0.12, 8], [0, -0.15, -0.2], '#e2cea7');
  box(site, [70, 0.09, 3.2], [0, -0.13, 5.1], '#c8b393');
  for (let x = -14; x < 16; x += 2) box(site, [0.85, 0.02, 0.08], [x, -0.075, 6.3], '#f9ebc7');
  // Fences stay behind the site; the full foreground vehicle lane remains open.
  for (const x of [-7.7, -5.4, -3.1, -0.8, 1.5, 3.8, 6.1, 8.4]) {
    box(site, [2.3, 0.1, 0.12], [x, 0.6, -6.3], '#b7a888');
    box(site, [2.3, 0.1, 0.12], [x, 1, -6.3], '#c2b494');
    box(site, [0.15, 1.3, 0.15], [x - 1.05, 0.5, -6.3], '#a09275');
  }
  for (const [x, z, scale] of [[-9, -7.5, 1.2], [8, -4, 1.1], [9, 2, 0.8]]) {
    const tree = createTownTree(shapes, x > 0);
    tree.position.set(x, 0, z); tree.scale.setScalar(scale * 0.84); site.add(tree);
  }
  for (const [x, z] of [[-4, -9], [1.5, -10], [7, -9]]) {
    const house = createTownHouse(shapes, '#e1d7b7', '#b7c6b0');
    house.scale.set(0.51, 0.68, 0.7); house.position.set(x, -0.15, z); site.add(house);
  }
  box(site, [4.9, 0.08, 4.1], [HOUSE.x, -0.025, HOUSE.z], '#897d63');
  for (const z of [-2.47, 1.67]) box(site, [5.05, 0.27, 0.12], [HOUSE.x, 0.11, z], '#c49f72');
  for (const x of [-0.5, 4.5]) box(site, [0.12, 0.27, 4.2], [x, 0.11, HOUSE.z], '#c49f72');
  const gravelFill = box(site, [4.8, 0.17, 4], [HOUSE.x, 0.08, HOUSE.z], '#b0a285');
  const stones = Array.from({ length: 35 }, (_, i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.025), material('#c4b797'));
    rock.position.set(0 + (i % 7) * 0.65, 0.2, -1.9 + Math.floor(i / 7) * 0.7); site.add(rock); return rock;
  });
  const slabs = POUR_TARGETS.map(p => box(site, [1.58, 0.18, 4], [p.x, 0.25, p.z], '#b9c5bc'));
  const completeSlab = box(site, [4.8, 0.2, 4], [HOUSE.x, 0.25, HOUSE.z], '#c5cdbf');
  const pourSurface = (state: HouseState, index: number) => state.pours[index] > 0 ? 0.36 : 0.185;
  const pourZones = POUR_TARGETS.map(p => {
    const root = new THREE.Group(); root.position.set(p.x, 0, p.z); site.add(root);
    for (const x of [-0.79, 0.79]) box(root, [0.035, 0.015, 4], [x, 0, 0], '#e8dec1');
    for (const z of [-2, 2]) box(root, [1.58, 0.015, 0.035], [0, 0, z], '#e8dec1');
    return root;
  });
  const home = createHouseParts(shapes, site);
  const { parts, ghosts } = home;
  const roofPickup = new THREE.Vector3(-0.55, 1.3, 5.1);
  const loadHit = shapes.hitbox(site, [5.2, 2.8, 4.4], [0, 0, 0]);
  const slingA = cylinder(site, 0.022, 1, [0, 0, 0], '#65796b', 8);
  const slingB = cylinder(site, 0.022, 1, [0, 0, 0], '#65796b', 8);
  const dump = createDump(shapes), mixer = createMixer(shapes), flatbed = createFlatbed(shapes), crane = createCrane(shapes);
  site.add(dump.root, mixer.root, flatbed.root, crane.root);
  const chute = box(site, [0.36, 1, 0.25], [0, 0, 0], '#8faaa4');
  const chuteTip = cylinder(site, 0.26, 0.22, [0, 0, 0], '#ecd092', 16);
  const chuteHit = shapes.hitbox(chuteTip, [1.1, 1.1, 1.1], [0, 0, 0]);
  const particles = Array.from({ length: 18 }, () => box(site, [0.12, 0.12, 0.12], [0, 0, 0], '#bdab8a'));
  const stream = cylinder(site, 0.09, 0.8, [0, 0, 0], '#b8c5bd', 12);
  const rings = POUR_TARGETS.map(target => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.83, 36), new THREE.MeshBasicMaterial({ color: '#fff2b4', side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(target.x, 0.185, target.z); site.add(ring); return ring;
  });
  const parking = createParkingBay(site, 'delivery-parking', 6.6, 2.76, DELIVERY_STOP + 0.55, -0.04, 5.1);
  const confetti = Array.from({ length: 28 }, (_, i) => box(site, [0.12, 0.12, 0.06], [0, 0, 0], ['#e8b964', '#85b5ac', '#d88770'][i % 3]));
  const residents = createResidents(shapes, site);
  const garage = createGarage(shapes, site);
  const ray = new THREE.Raycaster();
  function setRay(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    ray.setFromCamera(new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1), camera);
  }
  const resize = yield* Effect.acquireRelease(Effect.sync(() => new ResizeObserver(() => {
    const { width, height } = host.getBoundingClientRect(); if (!width || !height) return;
    // Roof lifts and the empty hook set the top edge; delivery sets the width.
    const aspect = width / height, view = Math.max(14, 21 / aspect);
    camera.left = -view * aspect / 2; camera.right = view * aspect / 2; camera.top = view / 2 + 1.68; camera.bottom = -view / 2 + 1.68;
    camera.updateProjectionMatrix(); renderer.setSize(width, height);
  })), value => Effect.sync(() => value.disconnect()));
  resize.observe(host);
  function projectPoint(p: THREE.Vector3) {
    const r = canvas.getBoundingClientRect(); camera.updateMatrixWorld(true);
    const v = p.clone().project(camera); return { x: (v.x + 1) * r.width / 2, y: (1 - v.y) * r.height / 2 };
  }
  const follow = createCraneFollow(crane.grip);
  const hookScreen = () => projectPoint(crane.grip.getWorldPosition(new THREE.Vector3()));
  function craneDropTarget(s: HouseState) {
    const project = (x: number, y: number, z: number) => projectPoint(new THREE.Vector3(siteX(s.round, x), y, z));
    const corners = (p: Point, y: number, w: number, d: number) =>
      [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => project(p.x + x, y, p.z + z));
    const pickup = !s.attached || s.action === 'pickup';
    if (pickup) {
      // Match the remaining stack on the rotated flatbed, including its sides.
      const p = pickupPoint(s), top = pickupHeight(s) + 0.12;
      const outline = convexOutline([1.18, top].flatMap(y => corners(p, y, 1.43, 0.85)));
      return { ...project(p.x, top, p.z), footprint: outline, assembly: outline, raised: project(p.x, EMPTY_HOOK_HEIGHT + HOOK_GRIP_HEIGHT, p.z), pickup };
    }
    const part = partFor(s.round, s.placed);
    const footprint = corners(HOUSE, part.base + 0.03, 2.4, 2);
    const assembly = convexOutline([...footprint, ...corners(HOUSE, part.base + part.height, 2.4, 2)]);
    return { ...project(HOUSE.x, part.base + 0.03, HOUSE.z), footprint, assembly, pickup,
      raised: project(HOUSE.x, part.lift + part.height / 2, HOUSE.z) };
  }
  return {
    canvas, craneDropTarget, hookScreen,
    craneAim(s: HouseState, grip: ScreenPoint, down: number) {
      const part = partFor(s.round, s.placed);
      const height = s.attached ? part.lift + part.height + 0.2 : EMPTY_HOOK_HEIGHT;
      return craneDragPoint(camera, canvas, grip, down, !!s.round.layout, height,
        s.attached ? part.lift - part.base : height - 0.6, s.attached ? -2.5 : -3.5, s.attached ? 2.2 : 5.7);
    },
    craneReached(s: HouseState, origin: ScreenPoint, previous: ScreenPoint, pointer: ScreenPoint, startHook: ScreenPoint, released = false) {
      const r = canvas.getBoundingClientRect();
      const local = (p: ScreenPoint) => ({ x: p.x - r.left, y: p.y - r.top });
      const finger = { from: local(previous), to: local(pointer) };
      const hook = strokeAt(previous, pointer, origin, startHook);
      const target = craneDropTarget(s);
      if (target.pickup) {
        // The old high waypoint can sit halfway down a direct pull to the
        // flatbed. Accept release there without intercepting a continuing pull.
        return screenDistance(pointer, origin) >= 10 && (crossesOutline(finger, target.assembly, 16)
          || crossesOutline(hook, target.assembly, 16) || released && screenDistance(hook.to, target.raised) <= 16);
      }
      const part = partFor(s.round, s.placed);
      // The panel and hook travel together, including while the cable extends.
      const center = projectPoint(new THREE.Vector3(0, part.lift + part.height / 2, 0));
      const grip = projectPoint(new THREE.Vector3(0, part.lift + part.height + 0.2 + HOOK_GRIP_HEIGHT, 0));
      const material = strokeAt(previous, pointer, origin, { x: startHook.x, y: startHook.y + center.y - grip.y });
      return craneTargetReached(finger, hook, material, target, local(origin));
    },
    dragHint(state: HouseState): DragHint | undefined {
      if (state.action !== 'ready') return;
      const bounds = canvas.getBoundingClientRect();
      const project = (x: number, y: number, z: number) => {
        const point = new THREE.Vector3(siteX(state.round, x), y, z).project(camera);
        return { x: (point.x + 1) * bounds.width / 2, y: (1 - point.y) * bounds.height / 2 };
      };
      if (state.phase === 'gravel') {
        const from = dump.grip.project(camera, canvas);
        return { from, to: { x: from.x, y: from.y - 80 }, direction: 'up', label: '按住車斗前端，往上拉' };
      }
      if (isDelivery(state)) {
        const to = project(DELIVERY_STOP + 1.8, 0.4, 5.1);
        const from = parkingGrip(project(state.truckX + 1.8, 0.4, 5.1), to);
        return { from, to, direction: state.round.layout === 0 ? 'right' : 'left', label: `按住車子，往${state.round.layout === 0 ? '右' : '左'}拖到停車位` };
      }
      if (isCrane(state)) {
        const from = hookScreen(), to = craneDropTarget(state);
        return craneHint(from, to, bounds.height / (camera.top - camera.bottom), state.attached ? '拖吊鉤或材料到房子上' : '拖吊鉤到車上的材料');
      }
    },
    hit(x: number, y: number, state: HouseState) {
      setRay(x, y);
      if (isCrane(state)) {
        const r = canvas.getBoundingClientRect();
        if (nearCraneHook({ x: x - r.left, y: y - r.top }, hookScreen(), projectPoint(crane.tip.getWorldPosition(new THREE.Vector3())))) return 'hook';
        return state.attached && (ray.intersectObject(loadHit).length > 0 || screenDistance({ x: x - r.left, y: y - r.top }, projectPoint(loadHit.getWorldPosition(new THREE.Vector3()))) <= 48) ? 'load' : false;
      }
      if (state.phase === 'gravel' && dump.grip.hit(x, y, camera, canvas)) return true;
      const target = state.phase === 'gravel' ? dump.hit : state.phase === 'concrete' ? chuteHit : isDelivery(state) ? flatbed.hit : isCrane(state) ? loadHit : undefined;
      return !!target && ray.intersectObject(target).length > 0;
    },
    onPlane(x: number, y: number, height: number) {
      setRay(x, y);
      const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
      return p ? { x: p.x * site.scale.x, z: p.z } : undefined;
    },
    concreteAim(x: number, y: number, state: HouseState, aim: Point): Point {
      setRay(x, y);
      // Prefer the finger on an unfinished ground region; an elevated outlet
      // also works. Each partially filled region retains its own surface height.
      let nearest = -1, distance = Infinity;
      state.pours.forEach((value, i) => {
        if (value >= 1) return;
        const ground = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -pourSurface(state, i)), new THREE.Vector3());
        if (!ground) return;
        const point = { x: siteX(state.round, ground.x), z: ground.z }, target = POUR_TARGETS[i];
        const d = Math.hypot(point.x - target.x, point.z - target.z);
        if (pourIndex(state, point) === i && d < distance) { nearest = i; distance = d; }
      });
      const index = nearest >= 0 ? nearest : pourIndex(state, aim);
      return index >= 0 ? { ...POUR_TARGETS[index] } : aim;
    },
    render(s: HouseState, time: number, cableDrop?: number) {
      site.scale.x = siteX(s.round, 1);
      home.update(s); residents.update(s, time, offscreen(5.1, -1, 2.1)); garage.update(s);
      const craneStage = isCrane(s), delivery = isDelivery(s), roofChoosing = s.phase === 'roof-color';
      const interactive = s.action === 'ready' || s.action === 'dragging';
      const arriving = s.action === 'entering' ? 1 - smooth(s.elapsed / 1.2) : 0;
      const departing = s.action === 'leaving' ? smooth(s.elapsed / leavingDuration(s)) : 0;
      const craneLeaving = s.phase === 'crane-two' && s.action === 'leaving';
      const craneTravel = craneLeaving ? smooth((s.elapsed - 0.9) / (leavingDuration(s) - 0.9)) : 0;
      crane.root.visible = s.phase !== 'complete';
      const craneOffset = craneTravel * (offscreen(-4.2, -1, 4.2) + 2.6);
      crane.root.position.set(-2.6 + craneOffset, 0, -4.2);
      crane.retract(craneLeaving ? smooth((s.elapsed - RETRACT_START) / 0.4) : 0);
      crane.roll(craneOffset);
      dump.root.visible = s.phase === 'gravel';
      dump.root.position.set(THREE.MathUtils.lerp(-2.6, offscreen(0, -1, 3.4), arriving + departing), 0, 0); dump.roll(dump.root.position.x);
      dump.bed.rotation.z = s.action === 'dragging' ? -s.dragPx / 60 * 0.85 : s.action === 'working' ? -0.95 : s.action === 'leaving' ? -0.95 * (1 - Math.min(s.elapsed / BED_LEVEL_AT, 1)) : 0;
      const remaining = Math.sqrt(Math.max(0.01, 1 - s.gravel));
      dump.cargo.scale.x = dump.cargo.scale.y = remaining;
      dump.cargo.position.set(-0.05 - 1.2 * remaining, 0.22 + 0.16 * remaining, 0);
      dump.cargo.visible = s.gravel < 1;
      gravelFill.scale.x = Math.max(0.001, s.gravel); gravelFill.visible = s.gravel > 0;
      stones.forEach((stone, i) => {
        const zone = Math.min(2, Math.max(0, Math.floor((stone.position.x - (HOUSE.x - 2.4)) / 1.6)));
        stone.visible = s.gravel > (i + 1) / 36 && s.pours[zone] < 1;
      });
      slabs.forEach((slab, i) => { slab.visible = s.pours[i] > 0; slab.scale.z = Math.max(0.001, s.pours[i]); });
      pourZones.forEach((zone, i) => { zone.visible = s.phase === 'concrete' && s.pours[i] < 1; zone.position.y = pourSurface(s, i); });
      completeSlab.visible = s.pours.every(v => v >= 1);
      mixer.root.visible = s.phase === 'concrete';
      mixer.root.position.set(THREE.MathUtils.lerp(-3.2, offscreen(0.3, -1, 3.8), arriving + departing), 0, 0.3);
      mixer.roll(mixer.root.position.x); mixer.drum.rotation.y = time * 1.1;
      chute.visible = chuteTip.visible = s.phase === 'concrete' && arriving === 0 && departing === 0;
      chuteTip.position.set(s.chute.x, 1.1, s.chute.z);
      link(chute, new THREE.Vector3(-1.6, 1.82, 0.3), chuteTip.position);
      const pouring = s.phase === 'concrete' && s.action === 'dragging' && pourIndex(s) >= 0;
      stream.visible = pouring; stream.position.set(s.chute.x, 0.65, s.chute.z);
      particles.forEach((particle, i) => {
        particle.visible = s.phase === 'gravel' && s.action === 'working' && s.gravel < 1;
        if (!particle.visible) return;
        const g = gravelFlight(s.gravel, i, 6);
        particle.visible = g.visible;
        particle.position.set(-0.92 + g.distance * 3.3, 0.196 + 1.05 * g.height + (reduced.matches ? 0 : 0.16 * g.bounce),
          Math.sin(i * 4) * (0.39 + g.distance));
        particle.rotation.set(g.spin, g.spin * 1.35, i);
      });
      flatbed.root.visible = delivery || craneStage || roofChoosing;
      const truckX = delivery ? THREE.MathUtils.lerp(s.truckX, offscreen(5.1, -1, 4.4), arriving)
        : THREE.MathUtils.lerp(DELIVERY_STOP, offscreen(5.1, 1, 3.7), departing);
      flatbed.root.position.set(truckX, 0, 5.1); flatbed.root.rotation.y = Math.PI; flatbed.roll(-truckX);
      const delivered = s.placed % 3;
      const carrying = s.attached && (s.action !== 'pickup' || s.elapsed >= CRANE_ATTACH_SECONDS);
      flatbed.cargo.forEach((cargo, i) => { cargo.visible = delivery || (s.action !== 'leaving' && i < (carrying ? 2 : 3) - delivered); });
      parking.update(time, directParking(delivery, s.action));
      const currentPart = Math.min(s.placed, 5), definition = partFor(s.round, currentPart);
      const alignment = s.action === 'pickup' ? s.elapsed / CRANE_ATTACH_SECONDS : s.action === 'placing' ? s.elapsed / ALIGN_SECONDS : undefined;
      const { from, drop } = follow({
        round: s.round, time, position: alignment === undefined ? s.load : s.from,
        dragging: craneStage && s.action === 'dragging', cableDrop, alignment,
      });
      const load = new THREE.Vector3(s.load.x, definition.lift, s.load.z);
      if (s.action === 'pickup' && craneStage) {
        // Lift above the parked transporter, then carry into the working plane.
        const rise = smooth((s.elapsed - CRANE_ATTACH_SECONDS) / 0.6), carry = smooth((s.elapsed - CRANE_ATTACH_SECONDS - 0.6) / 0.65);
        const p = pickupPoint(s), origin = new THREE.Vector3(p.x, pickupHeight(s), p.z);
        load.set(origin.x + (LOAD_HOME.x - origin.x) * carry, origin.y + (definition.lift - origin.y) * rise, origin.z + (LOAD_HOME.z - origin.z) * carry);
      }
      if (s.action === 'placing') {
        const align = smooth(s.elapsed / ALIGN_SECONDS), lower = smooth((s.elapsed - ALIGN_SECONDS) / 0.8);
        load.set(from.x + (HOUSE.x - from.x) * align, definition.lift + (definition.base - definition.lift) * lower, from.z + (HOUSE.z - from.z) * align);
      }
      if (s.attached && s.action !== 'pickup') load.y -= drop;
      const holding = craneStage && s.attached && s.action !== 'leaving';
      parts.forEach((piece, i) => {
        piece.visible = i < s.placed || (holding && carrying && i === s.placed) || (roofChoosing && i === 5);
        piece.position.set(HOUSE.x, PARTS[i].base, HOUSE.z);
        if (holding && i === s.placed) piece.position.copy(load);
        if (roofChoosing && i === 5) piece.position.copy(roofPickup);
      });
      ghosts.forEach((ghost, i) => { ghost.visible = holding && i === s.placed && s.action !== 'placing'; ghost.position.set(HOUSE.x, PARTS[i].base, HOUSE.z); });
      loadHit.scale.y = (definition.height + 0.6) / 2.8;
      loadHit.position.copy(load).add(new THREE.Vector3(0, definition.height / 2, 0));
      if (craneLeaving) {
        const fold = smooth(s.elapsed / 0.6);
        const stowed = crane.root.position.clone().add(new THREE.Vector3(-1.2, 1.8, 0));
        const lastLoad = new THREE.Vector3(HOUSE.x, definition.base, HOUSE.z).lerp(stowed, fold);
        crane.aim(lastLoad, definition.height + (0.3 - definition.height) * fold, (definition.lift - definition.base) * (1 - fold));
      } else if (holding) {
        const approach = s.action === 'pickup' ? 1 - smooth(s.elapsed / CRANE_ATTACH_SECONDS) : 0;
        const gap = s.action === 'pickup' ? (EMPTY_HOOK_HEIGHT - pickupHeight(s) - definition.height - 0.2) * approach - drop : 0;
        const aim = load.clone();
        aim.x += (from.x - load.x) * approach;
        aim.z += (from.z - load.z) * approach;
        const extension = s.action === 'pickup' ? Math.max(0, EMPTY_HOOK_HEIGHT - (load.y + definition.height + gap + 0.2)) : definition.lift - load.y;
        crane.aim(aim, definition.height + gap, extension);
      } else if ((craneStage && interactive) || s.action === 'unhooking') {
        const previous = partFor(s.round, Math.max(0, s.placed - 1)), start = previous.base + previous.height + 0.2;
        const released = s.action === 'unhooking' ? smooth(s.elapsed / CRANE_RELEASE_SECONDS) : 1;
        const y = start + (EMPTY_HOOK_HEIGHT - start) * released;
        crane.aim(new THREE.Vector3(s.load.x, y - 0.5 - drop, s.load.z), 0.3, drop + (previous.lift - previous.base) * (1 - released));
      } else crane.aim(new THREE.Vector3(-3.3, 2.2, -2.6), 0.3);
      slingA.visible = slingB.visible = holding && (s.action !== 'pickup' || s.elapsed >= CRANE_ATTACH_SECONDS);
      const hook = load.clone().add(new THREE.Vector3(0, definition.height + 0.2, 0));
      link(slingA, hook, load.clone().add(new THREE.Vector3(-1.3, definition.height - 0.05, 0)));
      link(slingB, hook, load.clone().add(new THREE.Vector3(1.3, definition.height - 0.05, 0)));
      // All unfinished concrete regions are equally available; no forced first target.
      rings.forEach((ring, i) => {
        ring.visible = interactive && s.phase === 'concrete' && s.pours[i] < 1;
        ring.position.y = pourSurface(s, i);
        ring.scale.setScalar(1 + Math.sin(time * 3) * 0.04);
        ring.material.color.set(pouring && pourIndex(s) === i ? '#bfe0a1' : '#fff2b4');
      });
      confetti.forEach((piece, i) => {
        piece.visible = familyHome(s) || (s.phase === 'crane-one' && s.action === 'leaving');
        const t = (time * 0.25 + i / confetti.length) % 1;
        piece.position.set(HOUSE.x + Math.sin(i * 5) * 3.1, 7 - t * 6, HOUSE.z + Math.cos(i * 7) * 2);
        piece.rotation.set(time + i, time, i); piece.scale.setScalar(Math.sin(t * Math.PI));
      });
      renderer.render(scene, camera);
    },
  };
});

export type HouseScene = Effect.Success<ReturnType<typeof createHouseScene>>;
