import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';

export { PASSENGER_PALETTES as PALETTES } from '../../runtime/passenger-palettes.ts';
export { createTaxi } from '../../runtime/taxi.ts';
export { createBus } from '../../runtime/passenger-bus.ts';
export function createSuitcase(shapes: Shapes) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  const body = shapes.panel(root, [0.65, 0.75, 0.4], [0, 0.44, 0], '#cd997d');
  for (const x of [-0.23, 0.23]) cylinder(root, 0.07, 0.07, [x, 0.08, 0.1], '#5f7471', 8).rotation.x = Math.PI / 2;
  for (const x of [-0.181, 0.181]) box(root, [0.054, 0.24, 0.06], [x, 0.93, 0], '#8a9e94');
  box(root, [0.44, 0.089, 0.094], [0, 1.05, 0], '#364f57');
  box(root, [0.096, 0.773, 0.413], [-0.164, 0.44, 0], '#ffda99');
  box(root, [0.19, 0.21, 0.015], [0.04, 0.54, 0.207], '#f3e6bf');
  return { root, hit: shapes.hitbox(root, [0.95, 1.25, 0.75], [0, 0.55, 0]), color(value: string) { body.material = shapes.material(value, 'paint'); } };
}
