import * as THREE from 'three';
import type { Shapes } from './geometry.ts';

export function createPalletCargo(shapes: Shapes, id?: number) {
  const root = new THREE.Group(); root.name = id === undefined ? 'port-pallet-preview' : `port-pallet-${id}`;
  for (const x of [-0.47, 0, 0.47]) shapes.box(root, [0.17, 0.13, 1.35], [x, 0.08, 0], '#755941');
  for (const z of [-0.54, -0.27, 0, 0.27, 0.54]) shapes.box(root, [1.3, 0.08, 0.19], [0, 0.185, z], '#c7a879');
  for (const z of [-0.646, 0.646]) shapes.box(root, [1.3, 0.079, 0.033], [0, 0.185, z], '#efc58c');
  shapes.fuse(root);
  const crate = shapes.box(root, [1.17, 0.95, 1.18], [0, 0.69, 0], id === undefined ? '#fff0c7' : id ? '#b1c8b7' : '#e1c49a');
  for (const x of [-0.457, 0.457]) for (const z of [-0.606, 0.606]) shapes.box(root, [0.09, 0.96, 0.035], [x, 0.69, z], '#efe0b5');
  // Large, distinct shapes identify the two supplies without relying on colour.
  for (const angle of id === undefined ? [] : [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const face = new THREE.Group(); face.rotation.y = angle; root.add(face);
    const z = 0.604;
    if (id === 0) {
      for (const x of [-0.081, 0.081]) shapes.oval(face, [0.261, 0.285, 0.061], [x, 0.67, z], '#c94236').rotation.z = -x * 2;
      shapes.box(face, [0.06, 0.13, 0.05], [0, 0.97, z], '#8a795b');
      shapes.box(face, [0.21, 0.097, 0.05], [0.112, 0.981, z], '#46825f').rotation.z = 0.4;
    } else {
      shapes.box(face, [0.336, 0.336, 0.06], [-0.172, 0.539, z], '#f89b25');
      shapes.box(face, [0.336, 0.336, 0.06], [0.172, 0.539, z], '#297693');
      shapes.box(face, [0.336, 0.336, 0.06], [0, 0.887, z], '#d54e42');
    }
    shapes.fuse(face);
  }
  const hit = shapes.hitbox(root, [1.65, 1.5, 1.65], [0, 0.72, 0]);
  return { root, hit, crate };
}
