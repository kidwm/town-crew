import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';

import { chassis, link } from '../../runtime/emergency-models.ts';
export { createAmbulance, createStretcher, createPerson, link } from '../../runtime/emergency-models.ts';

export function createEngine(shapes: Shapes) {
  const vehicle = chassis(shapes, '#ce7967'), { box, cylinder } = shapes;
  vehicle.root.name = 'fire-engine';
  const lockers = new THREE.Group();
  vehicle.root.add(lockers);
  box(lockers, [3.6, 1.4, 1.9], [-0.8, 1.62, 0], '#c97565');
  for (const z of [-0.98, 0.98]) {
    box(lockers, [3.5, 0.19, 0.07], [-0.8, 1.16, z], '#f9e9bd');
    for (const x of [-1.85, -0.75, 0.35]) {
      box(lockers, [1.04, 0.95, 0.087], [x, 1.78, z], '#79534b');
      box(lockers, [0.92, 0.79, 0.087], [x, 1.76, z * 1.024], '#9aafad');
      for (const y of [1.61, 1.81, 2.01]) box(lockers, [0.87, 0.046, 0.09], [x, y, z * 1.037], '#e0e1ce');
      box(lockers, [0.45, 0.113, 0.13], [x, 1.49, z * 1.059], '#3f5960');
    }
  }
  for (const z of [-0.75, 0.75]) {
    box(lockers, [3.42, 0.09, 0.1], [-0.78, 2.44, z], '#fff3da');
    for (const x of [-2.39, -1, 0.84]) box(lockers, [0.09, 0.22, 0.1], [x, 2.38, z], '#956352');
  }
  for (const z of [-0.49, 0.49]) {
    cylinder(lockers, 0.467, 0.109, [-1.8, 2.51, z], '#617c82', 16).rotation.x = Math.PI / 2;
    cylinder(lockers, 0.165, 0.147, [-1.8, 2.51, z], '#fff0c1', 12).rotation.x = Math.PI / 2;
  }
  for (let i = -2; i <= 2; i++) cylinder(lockers, 0.37, 0.168, [-1.8, 2.51, i * 0.177], i % 2 ? '#df933b' : '#ffd066', 14).rotation.x = Math.PI / 2;
  cylinder(lockers, 0.36, 0.2, [0.2, 2.38, 0], '#a45447', 14);
  shapes.fuse(lockers, 'paint').name = 'hose-reel-and-lockers';
  const cannon = cylinder(vehicle.root, 0.12, 1, [0, 0, 0], '#567d82');
  const tip = new THREE.Vector3(0.7, 2.75, 0.1);
  return { ...vehicle, nozzle: new THREE.Vector3(), aim(target: THREE.Vector3) {
    const base = new THREE.Vector3(0.2, 2.35, 0);
    const direction = target.clone().sub(vehicle.root.position).sub(base).normalize();
    tip.copy(base).addScaledVector(direction, 0.75);
    link(cannon, base, tip); this.nozzle.copy(tip).add(vehicle.root.position);
  } };
}
export function createLadder(shapes: Shapes) {
  const vehicle = chassis(shapes, '#cd7666'), { box, cylinder } = shapes;
  vehicle.root.name = 'aerial-fire-truck';
  box(vehicle.root, [3.45, 0.7, 1.9], [-0.8, 1.32, 0], '#e5dbc1');
  for (const z of [-0.98, 0.98]) {
    box(vehicle.root, [3.4, 0.22, 0.07], [-0.8, 1.35, z], '#cc7c69');
    for (const x of [-1.9, -0.9, 0.1]) box(vehicle.root, [0.8, 0.48, 0.08], [x, 1.42, z], '#aebfb5');
  }
  cylinder(vehicle.root, 0.66, 0.25, [-0.7, 1.82, 0], '#7d9794');
  const supports = [-1.8, 1.05].flatMap(x => [-1, 1].map(side => {
    const root = new THREE.Group(); root.position.set(x, 0, side); vehicle.root.add(root);
    box(root, [0.21, 0.2, 0.9], [0, 0.7, 0], '#738d89');
    box(root, [0.16, 0.65, 0.16], [0, 0.35, side * 0.38], '#d5ae68');
    box(root, [0.6, 0.13, 0.55], [0, 0.06, side * 0.38], '#6e837a');
    return { root, side };
  }));
  const ladder = new THREE.Group(); vehicle.root.add(ladder);
  const rails = [-0.35, 0.35].map(x => box(ladder, [0.09, 1, 0.12], [x, 0, 0], '#f4e8c6'));
  const extension = new THREE.Group(); ladder.add(extension);
  for (const side of [-1, 1]) {
    box(extension, [0.078, 1, 0.13], [side * 0.266, 0, 0.046], '#709394');
    for (const y of [-0.46, 0.46]) box(extension, [0.2, 0.065, 0.16], [side * 0.317, y, 0.029], '#e7a64a');
  }
  shapes.fuse(extension);
  const rungs = Array.from({ length: 32 }, () => box(ladder, [0.72, 0.065, 0.12], [0, 0, 0], '#a5bcb3'));
  const inset = box(ladder, [0.23, 1, 0.15], [0, 0, -0.13], '#b7c7bd');
  const basket = new THREE.Group(); basket.name = 'rescue-basket'; vehicle.root.add(basket);
  shapes.panel(basket, [1.5, 0.15, 1.2], [0, 0.04, 0], '#9f604f');
  shapes.panel(basket, [1.48, 0.083, 1.17], [0, 0.115, 0], '#fae7b8');
  for (const x of [-0.7, 0.7]) for (const z of [-0.53, 0.53]) box(basket, [0.055, 0.93, 0.055], [x, 0.53, z], '#fff0d2');
  for (const y of [0.55, 0.97]) {
    box(basket, [1.44, 0.075, 0.065], [0, y, 0.53], '#fff1cf');
    for (const x of [-0.53, 0.53]) box(basket, [0.38, 0.075, 0.065], [x, y, -0.53], '#fff1cf');
    for (const x of [-0.7, 0.7]) box(basket, [0.065, 0.075, 1.06], [x, y, 0], '#f0e5c5');
  }
  box(basket, [1.25, 0.24, 0.07], [0, 0.23, 0.59], '#d48067');
  const nozzle = cylinder(basket, 0.1, 0.6, [0.48, 1.1, -0.44], '#69898b'); nozzle.rotation.x = Math.PI / 2;
  const basketHit = shapes.hitbox(basket, [1.95, 1.6, 1.7], [0, 0.6, 0]);
  return { ...vehicle, basket, basketHit, pose(endpoint: THREE.Vector3, deployed: number) {
    const local = endpoint.clone().sub(vehicle.root.position), pivot = new THREE.Vector3(-0.7, 1.92, 0);
    basket.position.copy(local);
    const end = local.clone().add(new THREE.Vector3(0, 0.18, 0.2)), length = pivot.distanceTo(end);
    ladder.position.copy(pivot).add(end).multiplyScalar(0.5);
    ladder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(pivot).normalize());
    extension.scale.y = length * 0.57;
    extension.position.y = length * 0.187;
    rails.forEach(rail => { rail.scale.y = length; }); inset.scale.y = length * 0.5;
    const count = Math.min(rungs.length, Math.max(2, Math.ceil(length / 0.33)));
    rungs.forEach((rung, i) => { rung.visible = i < count; rung.position.y = -length / 2 + (i + 0.5) / count * length; });
    supports.forEach(({ root, side }) => { root.position.z = side * (0.85 + deployed * 0.52); root.position.y = (1 - deployed) * 0.6; root.scale.y = 0.3 + deployed * 0.7; });
  } };
}
export { createCat } from '../../runtime/pets.ts';
