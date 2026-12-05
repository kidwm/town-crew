import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';

export { PASSENGER_PALETTES as PALETTES } from '../../runtime/passenger-palettes.ts';
export { createTaxi } from '../../runtime/taxi.ts';
export { createBus } from '../../runtime/passenger-bus.ts';
export function createSuitcase(shapes: Shapes) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  const body = box(root, [0.65, 0.75, 0.4], [0, 0.44, 0], '#cd997d');
  for (const x of [-0.23, 0.23]) cylinder(root, 0.07, 0.07, [x, 0.08, 0.1], '#5f7471', 8).rotation.x = Math.PI / 2;
  for (const x of [-0.14, 0.14]) box(root, [0.035, 0.24, 0.035], [x, 0.93, 0], '#8a9e94');
  box(root, [0.32, 0.055, 0.06], [0, 1.05, 0], '#627f7c');
  for (const x of [-0.21, 0.21]) box(root, [0.035, 0.59, 0.02], [x, 0.44, 0.21], '#e9c8a0');
  box(root, [0.19, 0.21, 0.025], [0.04, 0.54, 0.22], '#f3e6bf');
  return { root, hit: shapes.hitbox(root, [0.95, 1.25, 0.75], [0, 0.55, 0]), color(value: string) { body.material = shapes.material(value); } };
}
