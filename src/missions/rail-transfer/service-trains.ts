import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { addRailBogie } from './vehicles.ts';
import { hornEntrance, serviceArrival, type ServiceTrain } from './domain/service-arrival.ts';
import type { Round } from './domain/rail.ts';

function makeChassis(shapes: Shapes, kind: ServiceTrain, length: number) {
  const root = new THREE.Group(), wheels: THREE.Group[] = [];
  root.name = `rail-${kind}`; root.visible = false;
  const deck = (parent: THREE.Group, length: number, color: string) => {
    shapes.box(parent, [length, 0.26, 1.64], [-length / 2, 0.55, 0], color);
    for (const x of [-0.67, -length + 0.67]) addRailBogie(shapes, parent, x, wheels);
  };
  deck(root, length, '#526560');
  function arrive(round: Round, seconds: number, halfWidth: number) {
    const pose = serviceArrival(kind, round, seconds, halfWidth);
    root.visible = pose.visible;
    if (!pose.visible) return;
    root.position.set(pose.x, 0.13, pose.z);
    root.scale.x = pose.facing;
    for (const wheel of wheels) wheel.rotation.z = -pose.distance / 0.25;
  }
  return { root, deck, arrive };
}

export function createMaintenanceTrain(shapes: Shapes) {
  const car = makeChassis(shapes, 'maintenance', 3.95), { root } = car;
  const { box, cylinder } = shapes;
  // Short inspection cab and stowed scissor platform on the open work deck.
  box(root, [3.87, 0.2, 1.65], [-1.98, 0.76, 0], '#d99a36');
  box(root, [1.52, 1.12, 1.48], [-0.91, 1.41, 0], '#e5ad43');
  box(root, [1.63, 0.15, 1.61], [-0.91, 2.02, 0], '#f1c866');
  box(root, [0.035, 0.54, 1.18], [-0.14, 1.64, 0], '#52777a');
  for (const z of [-0.75, 0.75]) {
    for (const x of [-1.22, -0.58]) box(root, [0.51, 0.49, 0.04], [x, 1.65, z], '#557d80');
    for (const x of [-3.25, -2.78, -2.31]) {
      box(root, [0.13, 0.22, 0.04], [x, 0.76, z * 1.11], '#4a5951').rotation.z = -0.48;
    }
    const railZ = z * 0.83;
    for (const tilt of [-0.20, 0.20]) box(root, [1.48, 0.10, 0.11], [-2.84, 1.09, railZ], '#657571').rotation.z = tilt;
    for (const x of [-3.6, -2.12]) box(root, [0.075, 0.42, 0.075], [x, 1.54, railZ], '#d69c3b');
    box(root, [1.55, 0.075, 0.075], [-2.86, 1.76, railZ], '#ebbd60');
  }
  box(root, [1.72, 0.13, 1.42], [-2.84, 1.31, 0], '#ba8d45');
  for (const z of [-0.5, 0.5]) box(root, [0.045, 0.15, 0.18], [-0.13, 1.19, z], '#fff3c6');
  cylinder(root, 0.19, 0.07, [-0.62, 2.13, 0], '#5d695f', 12);
  const lamp = cylinder(root, 0.145, 0.23, [-0.62, 2.27, 0], '#ad7437', 12);
  const lit = lamp.material.clone();
  lit.emissive.setHex(0xffa620);
  lamp.material = lit;
  return { root, render(round: Round, seconds: number, halfWidth: number) {
    car.arrive(round, seconds, halfWidth);
    lit.emissiveIntensity = seconds >= hornEntrance ? 0.72 : 0;
  } };
}

export function createFreightTrain(shapes: Shapes) {
  const car = makeChassis(shapes, 'freight', 4.15), { root } = car;
  const { box, cylinder } = shapes;
  // Diesel switcher: narrow long hood, high cab and a visible running board on either side.
  box(root, [4.08, 0.17, 1.62], [-2.07, 0.76, 0], '#d8c6a2');
  box(root, [2.29, 1.00, 1.05], [-2.77, 1.32, 0], '#b96445');
  box(root, [1.28, 1.48, 1.52], [-1.06, 1.55, 0], '#c57750');
  box(root, [1.46, 0.16, 1.66], [-1.06, 2.31, 0], '#535e58');
  box(root, [0.5, 0.57, 1.1], [-0.29, 1.10, 0], '#bc6648');
  box(root, [0.04, 0.48, 1.24], [-0.40, 1.99, 0], '#4b6c72');
  for (const z of [-1, 1]) {
    for (const x of [-1.36, -0.80]) box(root, [0.44, 0.46, 0.035], [x, 1.98, z * 0.765], '#4b6c72');
    box(root, [2.27, 0.13, 0.04], [-2.77, 1.08, z * 0.53], '#ead4a8');
    for (const x of [-3.63, -3.45, -3.27, -3.09, -2.91]) box(root, [0.08, 0.40, 0.04], [x, 1.44, z * 0.54], '#885e4d');
    for (const x of [-3.96, -2.95, -1.91]) box(root, [0.06, 0.43, 0.06], [x, 1.00, z * 0.76], '#d8c9a5');
    box(root, [2.11, 0.055, 0.055], [-2.94, 1.22, z * 0.76], '#d8c9a5');
    box(root, [0.05, 0.16, 0.18], [-0.03, 1.22, z * 0.36], '#fff1c1');
  }
  cylinder(root, 0.23, 0.10, [-3.39, 1.87, 0], '#58635e', 12);
  cylinder(root, 0.12, 0.28, [-2.32, 1.98, 0], '#4d5956', 8);
  box(root, [0.38, 0.14, 0.25], [-4.30, 0.44, 0], '#58645f');

  const wagon = new THREE.Group(); wagon.position.x = -4.45; root.add(wagon);
  wagon.name = 'rail-container-wagon'; car.deck(wagon, 4.12, '#876952');
  for (const [x, color, rib] of [[-1.05, '#6d9996', '#558480'], [-3.06, '#b98369', '#a57059']] as const) {
    box(wagon, [1.90, 1.22, 1.42], [x, 1.30, 0], color);
    for (const offset of [-0.77, -0.46, -0.15, 0.16, 0.47, 0.78]) {
      for (const z of [-0.72, 0.72]) box(wagon, [0.055, 1.12, 0.035], [x + offset, 1.30, z], rib);
      box(wagon, [0.055, 0.035, 1.33], [x + offset, 1.92, 0], rib);
    }
  }
  return { root, render: car.arrive };
}
