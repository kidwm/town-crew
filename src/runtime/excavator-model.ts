import * as THREE from 'three';
import type { Shapes } from './geometry.ts';
import { BOOM, STICK, PIVOT, elbow } from './excavator-arm.ts';
import type { Point } from './excavator-arm.ts';

/** Original road excavator, including its fixed-length arm, bucket and grip. */
export function createExcavatorModel(shapes: Shapes) {
  const { box, cylinder } = shapes;
  const root = new THREE.Group();
  root.name = 'excavator';
  for (const z of [-0.85, 0.85]) {
    box(root, [2.35, 0.55, 0.48], [-4.8, 0.32, z], '#39474b');
    for (const x of [-5.975, -3.625]) cylinder(root, 0.275, 0.48, [x, 0.32, z], '#39474b').rotation.x = Math.PI / 2;
    box(root, [2.34, 0.32, 0.5], [-4.8, 0.33, z], '#2d414a');
    for (let x = -5.8; x <= -3.8; x += 0.5) {
      cylinder(root, 0.206, 0.518, [x, 0.34, z], '#919e93', 12).rotation.x = Math.PI / 2;
      cylinder(root, 0.108, 0.54, [x, 0.34, z], '#435b61', 10).rotation.x = Math.PI / 2;
    }
    for (let x = -5.96; x < -3.6; x += 0.23) box(root, [0.08, 0.08, 0.5], [x, 0.63, z], '#6a7773');
  }
  cylinder(root, 0.87, 0.24, [-4.8, 0.68, 0], '#576d6d', 16);
  shapes.panel(root, [2.6, 0.48, 1.6], [-4.8, 0.91, 0], '#e5a741');
  shapes.panel(root, [1.25, 1.45, 1.4], [-5.35, 1.83, 0], '#edb84f');
  shapes.panel(root, [1.4, 0.13, 1.55], [-5.35, 2.61, 0], '#ffda7e');
  for (const z of [-0.71, 0.71]) box(root, [0.86, 0.88, 0.04], [-5.25, 1.97, z], '#b6e0e1', 'glass');
  box(root, [0.04, 0.88, 1.13], [-4.7, 1.97, 0], '#a0d2d9', 'glass');
  box(root, [0.9, 0.95, 1.45], [-4.13, 1.46, 0], '#dba03d');
  for (const z of [-0.7, 0.7]) box(root, [0.99, 1.03, 0.032], [-5.25, 1.97, z], '#42616b');
  for (const side of [-1, 1]) {
    box(root, [0.073, 0.91, 0.049], [-5.49, 1.97, side * 0.736], '#446574');
    box(root, [1.05, 0.13, 0.15], [-5.3, 1.4, side * 0.71], '#ce863c');
    box(root, [0.23, 0.074, 0.095], [-5.64, 1.36, side * 0.77], '#4b636a');
    box(root, [1.18, 0.107, 0.25], [-5.33, 0.8, side * 0.89], '#f3ca78');
    box(root, [0.72, 0.52, 0.045], [-4.13, 1.49, side * 0.731], '#906638');
    for (const y of [1.34, 1.48, 1.62]) box(root, [0.57, 0.064, 0.068], [-4.13, y, side * 0.75], '#e5aa48');
    box(root, [0.19, 0.14, 0.32], [-4.67, 2.53, side * 0.5], '#fff3c2');
  }
  box(root, [1.35, 0.085, 1.49], [-5.35, 2.504, 0], '#3c5964');
  shapes.panel(root, [0.73, 0.077, 0.81], [-5.41, 2.703, 0], '#e7b551', 0.015);
  box(root, [0.8, 0.56, 0.72], [-4.06, 2.04, 0], '#ecad41');
  shapes.fuse(root, 'paint');
  shapes.contact(root, 2.88, 2.15, -4.8);
  const boom = shapes.panel(root, [0.36, BOOM, 0.38], [0, 0, 0], '#efb54c');
  const stick = shapes.panel(root, [0.27, STICK, 0.29], [0, 0, 0], '#efb54c');
  // Sleeve and chrome extension sit on the moving stick's own axis.
  const linkage = new THREE.Group();
  for (const y of [-1.39, 1.39]) box(linkage, [0.25, 0.22, 0.33], [0, y, 0.204], '#c88739');
  cylinder(linkage, 0.081, 2.82, [0, 0, 0.29], '#ebecd8', 9);
  cylinder(linkage, 0.118, 1.6, [0, -0.56, 0.29], '#59747a', 9);
  cylinder(linkage, 0.138, 0.14, [0, 0.23, 0.29], '#f5c057', 10);
  shapes.fuse(linkage); stick.add(linkage);
  const piston = cylinder(root, 0.061, 1, [0, 0, 0], '#e6e9dc', 10);
  cylinder(piston, 0.095, 0.52, [0, -0.24, 0], '#647e7d', 10);
  cylinder(piston, 0.11, 0.064, [0, 0.016, 0], '#ffd479', 10);
  const joint = cylinder(root, 0.25, 0.48, [0, 0, 0], '#69766d');
  joint.rotation.x = Math.PI / 2;
  cylinder(joint, 0.143, 0.53, [0, 0, 0], '#ffd478');
  cylinder(root, 0.3, 0.53, [PIVOT.x, PIVOT.y, PIVOT.z], '#69766d').rotation.x = Math.PI / 2;
  const bucket = new THREE.Group();
  shapes.panel(bucket, [0.9, 0.22, 0.95], [0.12, -0.24, 0], '#dd9335');
  box(bucket, [0.18, 0.68, 0.95], [-0.26, 0.02, 0], '#e6a242');
  box(bucket, [0.68, 0.05, 0.72], [0.165, -0.12, 0], '#94623c');
  box(bucket, [0.06, 0.47, 0.72], [-0.16, 0.09, 0], '#b47437');
  for (const z of [-0.42, 0.42]) {
    shapes.panel(bucket, [0.82, 0.58, 0.13], [0.07, 0, z], '#f1b350');
    cylinder(bucket, 0.11, 0.075, [-0.16, 0.11, z * 1.16], '#6b766c', 12).rotation.x = Math.PI / 2;
  }
  for (const z of [-0.3, 0, 0.3]) box(bucket, [0.32, 0.12, 0.14], [0.62, -0.27, z], '#f6d184');
  for (const z of [-0.3, 0, 0.3]) box(bucket, [0.082, 0.13, 0.15], [0.74, -0.27, z], '#fff0bd');
  shapes.fuse(bucket, 'paint');
  const hitbox = shapes.hitbox(bucket, [1.55, 1.5, 1.6], [0.1, 0, 0]);
  root.add(bucket);
  const vec = (p: Point) => new THREE.Vector3(p.x, p.y, p.z);
  const orient = (mesh: THREE.Mesh, from: Point, to: Point) => {
    const a = vec(from), b = vec(to);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  };
  return { root, bucket, hitbox, pose(bucketPoint: Point, tilt = 0) {
      const armElbow = elbow(bucketPoint);
      orient(boom, PIVOT, armElbow);
      orient(stick, armElbow, bucketPoint);
      joint.position.copy(vec(armElbow));
      const rodStart = { x: PIVOT.x + 0.15, y: PIVOT.y - 0.35, z: 0.25 };
      const rodEnd = { x: (PIVOT.x + armElbow.x) / 2, y: (PIVOT.y + armElbow.y) / 2, z: 0.25 };
      orient(piston, rodStart, rodEnd);
      piston.scale.y = vec(rodStart).distanceTo(vec(rodEnd));
      bucket.position.copy(vec(bucketPoint));
      bucket.rotation.z = tilt;
  } };
}
