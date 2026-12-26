import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { pushPoint, DOZER_TURN_AT, DOZER_EXIT_TURN_AT, PUSH_HEADING, mix, smooth, REOPEN_SECONDS, SHUTTLE_STOP_AT, SHUTTLE_DEPART_AT } from './domain/mountain.ts';
import type { MountainState } from './domain/mountain.ts';
import { createBoulder } from '../../runtime/rocks.ts';
import { createBus } from '../../runtime/passenger-bus.ts';
import { createResident } from '../../runtime/resident.ts';

/** Follow the bend from the outer lane onto the cleared section. */
export function mountainLane(x: number) {
  const bend = Math.max(0, Math.min(1, (Math.abs(x) - 8) / 4));
  return { z: 0.3 - 1.5 * smooth(bend), heading: Math.atan(Math.sign(x) * 2.25 * bend * (1 - bend)) };
}

export function createMountainShuttle(shapes: Shapes) {
  const bus = createBus(shapes, 'bus');
  bus.root.scale.set(0.84, 1, 0.92);
  const riders = [-2.04, -0.22].map((x, i) => {
    const rider = createResident(shapes, i, i === 0 ? '#ce815c' : '#9887b4');
    rider.legs.forEach(leg => { leg.rotation.x = -1.1; });
    rider.root.position.set(x, 0.99, 0.95);
    bus.root.add(rider.root);
    return rider;
  });
  function render(t: number, edge: number, color: string, idle: number) {
    bus.root.visible = t > 4 && t < REOPEN_SECONDS;
    if (!bus.root.visible) return;
    // Ease to a greeting beside the crew, then carry on around the bend.
    const greetingX = 3;
    const x = t < SHUTTLE_STOP_AT ? -edge + (greetingX + edge) * smooth((t - 4) / (SHUTTLE_STOP_AT - 4))
      : greetingX + (edge - greetingX) * smooth((t - SHUTTLE_DEPART_AT) / (REOPEN_SECONDS - SHUTTLE_DEPART_AT));
    const lane = mountainLane(x);
    bus.root.position.set(x, 0.04, lane.z); bus.root.rotation.y = lane.heading;
    bus.pose(x + edge, t, 0, color);
    riders.forEach((rider, i) => {
      const wave = smooth((t - 7.5 - i * 0.35) / 0.8) * (1 - smooth((t - 13.5) / 1.4));
      rider.look(idle, i, 0.22, true);
      rider.arm.rotation.z = wave * (2.55 + 0.45 * Math.sin(idle * 6 + i));
    });
  }
  return { root: bus.root, render };
}

/** Retreat behind both soil strips before changing lanes or leaving the road. */
export function bulldozerPose(s: MountainState, exit: number) {
  const start = pushPoint(s.pushIndex, 0), back = { ...start, x: start.x - 0.5, z: start.z };
  let point = pushPoint(s.pushIndex, s.pushes[s.pushIndex]), heading = PUSH_HEADING;
  let lift = s.action === 'dragging' || s.motion === 'drive-finish' ? 0 : 0.7;
  const t = s.elapsed;
  if (s.phase === 'intro') {
    point = t < 0.95 ? { ...back, x: back.x - (1 - smooth(t / 0.95)) * exit } : mix(back, start, smooth((t - 0.95) / 0.35));
    heading = t < 0.95 ? 0 : PUSH_HEADING; lift = 1;
  } else if (s.motion === 'push-return') {
    const next = pushPoint(1, 0), nextBack = { ...next, x: next.x - 0.5, z: next.z };
    point = t < DOZER_TURN_AT ? mix(point, back, smooth(t / DOZER_TURN_AT))
      : t < 1.25 ? mix(back, nextBack, smooth((t - DOZER_TURN_AT) / (1.25 - DOZER_TURN_AT)))
      : mix(nextBack, next, smooth((t - 1.25) / 0.35));
    heading = t >= DOZER_TURN_AT && t < 1.25 ? -Math.PI / 2 : PUSH_HEADING; lift = 1;
  } else if (s.phase === 'dozer-exit') {
    point = t < DOZER_EXIT_TURN_AT ? mix(point, back, smooth(t / DOZER_EXIT_TURN_AT))
      : { ...back, x: back.x - exit * smooth((t - DOZER_EXIT_TURN_AT) / 1.8) };
    heading = t < DOZER_EXIT_TURN_AT ? PUSH_HEADING : Math.PI; lift = 1;
  }
  return { point, heading, lift };
}

/** A tracked dozer, with a broad blade and visible hydraulic lift arms. */
export function createBulldozer(shapes: Shapes) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  root.name = 'mountain-bulldozer';
  for (const z of [-0.82, 0.82]) {
    box(root, [3, 0.55, 0.48], [0, 0.35, z], '#39474b');
    for (let x = -1.1; x <= 1.2; x += 0.46) cylinder(root, 0.22, 0.51, [x, 0.36, z], '#8c998c', 12).rotation.x = Math.PI / 2;
    for (let x = -1.4; x < 1.5; x += 0.23) box(root, [0.08, 0.08, 0.5], [x, 0.65, z], '#6a7773');
  }
  box(root, [2.7, 0.48, 1.5], [0, 0.98, 0], '#e5a741');
  box(root, [1.35, 1.25, 1.45], [-0.55, 1.78, 0], '#edb84f');
  box(root, [1.53, 0.14, 1.65], [-0.55, 2.45, 0], '#ffda7e');
  for (const z of [-0.74, 0.74]) box(root, [1.02, 0.81, 0.04], [-0.55, 1.86, z], '#b6e0e1');
  box(root, [0.04, 0.81, 1.19], [0.14, 1.86, 0], '#b6e0e1');
  box(root, [0.93, 0.73, 1.3], [0.78, 1.37, 0], '#dba03d');
  for (const z of [-0.4, 0, 0.4]) box(root, [0.04, 0.37, 0.08], [1.26, 1.35, z], '#7d7b5f');
  cylinder(root, 0.09, 0.65, [0.9, 2, -0.36], '#65736a', 8);
  const blade = new THREE.Group(); blade.position.set(1.9, 0.68, 0); root.add(blade);
  const face = shapes.panel(blade, [0.21, 1.05, 2.55], [0, 0, 0], '#e5ad4b'); face.rotation.z = 0.12;
  shapes.panel(blade, [0.27, 0.14, 2.66], [0.07, -0.53, 0], '#e2dfbd');
  for (const z of [-1.22, 1.22]) box(blade, [0.48, 1.05, 0.1], [0.12, 0, z], '#f6ce79');
  const rods = [-0.8, 0.8].map(z => {
    const arm = box(root, [1.6, 0.18, 0.16], [1.07, 0.54, z], '#db9b3f');
    const piston = box(root, [1.23, 0.08, 0.09], [1.07, 0.95, z], '#dce0ce'); piston.rotation.z = -0.27;
    return { arm, piston };
  });
  const hit = shapes.hitbox(root, [4.4, 2.8, 2.8], [0.25, 1.35, 0]);
  return { root, hit, pose(lift: number) {
    blade.position.y = 0.68 + lift * 0.6;
    rods.forEach(({ arm, piston }) => { arm.rotation.z = lift * 0.3; piston.rotation.z = -0.27 + lift * 0.45; });
  } };
}

export { createLoader } from '../../runtime/skid-loader.ts';

export function createSoilPile(shapes: Shapes, row: number) {
  const root = new THREE.Group();
  shapes.oval(root, [1.15, 0.144, 0.91], [0, 0.064, 0], '#a87d56');
  shapes.oval(root, [0.89, 0.47, 0.69], [0.13, 0.107, -0.11], '#c29360');
  shapes.oval(root, [0.62, 0.34, 0.49], [-0.46, 0.11, 0.23], '#cc9e6d');
  for (let i = 0; i < 4; i++) {
    const stone = createBoulder(shapes, 0.09 + (i % 3) * 0.032, row + i);
    stone.position.set(Math.sin(i * 4) * 0.77, 0.221, Math.cos(i * 3) * 0.6); root.add(stone);
  }
  shapes.fuse(root);
  root.rotation.y = PUSH_HEADING - Math.PI / 2; return root;
}
