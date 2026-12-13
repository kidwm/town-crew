import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';

export { PASSENGER_PALETTES as PALETTES } from '../../runtime/passenger-palettes.ts';
export { createTaxi } from '../../runtime/taxi.ts';
export { createBus } from '../../runtime/passenger-bus.ts';
export function createSuitcase(shapes: Shapes) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  root.name = 'transfer-suitcase';
  const body = shapes.panel(root, [1.02, 0.8, 0.4], [0, 0.465, 0], '#cd997d');
  for (const x of [-0.38, 0.38]) cylinder(root, 0.07, 0.07, [x, 0.08, 0.1], '#5f7471', 8).rotation.x = Math.PI / 2;
  for (const x of [-0.23, 0.23]) box(root, [0.07, 0.24, 0.06], [x, 0.93, 0], '#45606a');
  box(root, [0.56, 0.112, 0.11], [0, 1.05, 0], '#364f57');
  box(root, [0.155, 0.826, 0.413], [-0.25, 0.465, 0], '#ffe4ac');
  box(root, [0.27, 0.25, 0.015], [0.16, 0.54, 0.207], '#f3e6bf');
  return { root, hit: shapes.hitbox(root, [1.06, 1.25, 0.75], [0, 0.55, 0]), color(value: string) { body.material = shapes.material(value, 'paint'); } };
}
