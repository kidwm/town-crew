import * as THREE from 'three';
import type { Shapes } from './geometry.ts';

export function createTownTree(shapes: Shapes, leaning = false) {
  const root = new THREE.Group();
  shapes.cylinder(root, 0.145, 1.83, [0, 0.79, 0], '#a88462', 8);
  shapes.cylinder(root, 0.227, 0.28, [0, 0.08, 0], '#967656', 8);
  for (const [x, y, z, radius, color] of [
    [0.02, 2.58, -0.12, 1.04, '#87b489'],
    [-0.56, 2.15, 0.19, 0.72, '#76a47f'],
    [0.54, 2.29, 0.26, 0.74, '#9bc084'],
  ] as const) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), shapes.material(color));
    crown.position.set(x + (leaning ? (y - 1.8) * 0.36 : 0), y, z);
    crown.scale.y = leaning ? 0.91 : 1.1;
    root.add(crown);
  }
  shapes.fuse(root);
  return root;
}

export function createTownHouse(shapes: Shapes, color = '#e4c79e', roof = '#c8917a') {
  const root = new THREE.Group(), { box } = shapes;
  box(root, [5.3, 2.74, 3], [0, 1.32, 0], color);
  box(root, [5.38, 0.21, 3.08], [0, 0.09, 0], '#c8b49c');
  box(root, [5.52, 0.14, 3.16], [0, 2.64, 0], '#fff0d2');
  box(root, [5.34, 0.083, 3.04], [0, 2.536, 0], '#b2997b');
  const gable = new THREE.Shape([new THREE.Vector2(-1.65, 0), new THREE.Vector2(0, 0.49), new THREE.Vector2(1.65, 0)]);
  const ridge = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 5.65, bevelEnabled: false }), shapes.material(roof));
  ridge.rotation.y = Math.PI / 2;
  ridge.position.set(-2.825, 2.68, 0);
  root.add(ridge);
  for (const x of [-1.6, 1.6]) {
    box(root, [1.13, 1.17, 0.14], [x, 1.6, 1.53], '#fff0d2');
    box(root, [0.91, 0.94, 0.07], [x, 1.6, 1.585], '#92b9be', 'glass');
    box(root, [1.26, 0.13, 0.31], [x, 1.04, 1.61], '#f8e4bd');
  }
  box(root, [1.12, 1.92, 0.18], [0, 0.96, 1.56], '#ffebc7');
  box(root, [0.88, 1.77, 0.12], [0, 0.88, 1.62], '#7da6a2');
  box(root, [1.44, 0.13, 0.63], [0, 1.98, 1.74], roof);
  shapes.fuse(root);
  return root;
}

export function createStation(shapes: Shapes, color: string, roof: string) {
  const root = new THREE.Group(), { box } = shapes;
  box(root, [5.3, 2.62, 3], [0, 1.27, 0], color);
  box(root, [5.62, 0.23, 3.2], [0, 2.65, 0], roof);
  box(root, [4.97, 1.1, 0.12], [0, 1.32, 1.5], '#8db4bf');
  box(root, [2.19, 2.1, 0.21], [0, 1.05, 1.58], '#527885');
  for (const side of [-1, 1]) {
    box(root, [0.91, 1.93, 0.12], [side * 0.51, 0.97, 1.655], '#aed4d3', 'glass');
    box(root, [0.12, 2.1, 0.13], [side * 2.22, 1.05, 1.93], '#fff3d7');
  }
  shapes.panel(root, [5.53, 0.18, 0.8], [0, 2.15, 1.8], roof);
  box(root, [5.5, 0.074, 0.8], [0, 2.03, 1.8], '#fff0cf');
  shapes.fuse(root);
  return root;
}

export function createTownBench(shapes: Shapes) {
  const root = new THREE.Group(), { box } = shapes;
  box(root, [3.1, 0.16, 0.78], [0, 0.48, 0], '#ba9e79');
  box(root, [3.1, 0.7, 0.1], [0, 0.9, -0.35], '#c9af85');
  for (const x of [-1.15, 1.15]) box(root, [0.12, 0.5, 0.65], [x, 0.23, 0], '#809889');
  return root;
}
