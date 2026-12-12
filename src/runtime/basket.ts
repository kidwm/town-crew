import type { Group } from 'three';
import type { Shapes } from './geometry.ts';

export function addBasket(root: Group, { box }: Shapes) {
  box(root, [1.3, 0.12, 0.95], [0, -0.32, 0], '#8aa999');
  for (const z of [-0.46, 0.46]) { box(root, [1.3, 0.17, 0.08], [0, -0.16, z], '#739587'); box(root, [1.3, 0.1, 0.08], [0, 0.1, z], '#739587'); }
  for (const z of [-0.439, 0.439]) box(root, [1.32, 0.058, 0.13], [0, 0.16, z], '#537c75');
  for (const x of [-0.61, 0.61]) box(root, [0.08, 0.5, 0.95], [x, -0.07, 0], '#739587');
}
