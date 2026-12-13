import * as THREE from 'three';
import type { Shapes } from './geometry.ts';
import { createBedGrip } from './bed-grip.ts';

// Original road-repair truck; the cleanup variant only changes paint.
export function createDumpTruck(shapes: Shapes, cleanup = false) {
  const { box, cylinder, panel } = shapes;
  const colors = cleanup
    ? { chassis: '#405961', cab: '#579e8a', roof: '#abd5b2', bed: '#b7674f', floor: '#884b37', trim: '#d98561', lip: '#e6a679', inside: '#995642' }
    : { chassis: '#28587c', cab: '#3c98be', roof: '#70b7d0', bed: '#eda943', floor: '#b87332', trim: '#f6bf61', lip: '#ffda87', inside: '#c98336' };
  const truck = new THREE.Group();
  truck.name = 'dump-truck';
  panel(truck, [4.7, 0.42, 1.65], [-0.85, 0.78, 0], colors.chassis);
  panel(truck, [1.55, 1.55, 1.55], [-2.2, 1.62, 0], colors.cab, 0.115);
  panel(truck, [1.65, 0.16, 1.68], [-2.2, 2.42, 0], colors.roof);
  box(truck, [1.57, 0.055, 1.58], [-2.2, 2.32, 0], '#365964');
  panel(truck, [0.15, 0.84, 1.36], [-2.93, 1.91, 0], '#375766');
  panel(truck, [0.2, 0.18, 1.76], [-3.03, 0.95, 0], '#f5e9cf');
  box(truck, [0.11, 0.28, 0.67], [-2.98, 1.24, 0], '#314f54');
  for (const y of [1.19, 1.29]) box(truck, [0.026, 0.035, 0.54], [-3.04, y, 0], '#7fa09b');
  for (const side of [-1, 1]) {
    panel(truck, [1.18, 0.85, 0.12], [-2.19, 1.92, side * 0.76], '#375766');
    box(truck, [0.25, 0.07, 0.075], [-1.81, 1.34, side * 0.79], '#f0e4be');
    box(truck, [0.09, 0.085, 0.33], [-2.74, 1.77, side * 0.92], '#354a54');
    panel(truck, [0.17, 0.3, 0.13], [-2.74, 1.88, side * 1.05], '#375766');
    box(truck, [0.13, 0.2, 0.045], [-2.74, 1.9, side * 1.11], '#d5eee8');
    panel(truck, [0.09, 0.25, 0.3], [-3, 1.3, side * 0.55], '#ffda89');
    box(truck, [0.025, 0.14, 0.21], [-3.05, 1.32, side * 0.55], '#fff7d4');
    shapes.fender(truck, -2.1, side * 1.039, 0.48, 0.51, colors.cab);
    shapes.fender(truck, 0.1, side * 1.039, 0.48, 0.51, colors.chassis);
    box(truck, [0.71, 0.44, 0.36], [-1.02, 0.7, side * 0.96], '#70888a');
    box(truck, [0.74, 0.09, 0.39], [-1.02, 0.93, side * 0.96], '#cad5bf');
    box(truck, [0.36, 0.51, 0.14], [-0.91, 0.7, side * 1.1], colors.chassis);
    // Chassis rails and hinge cheeks meet the pivot even with the bed tipped.
    box(truck, [2.72, 0.3, 0.21], [0, 1.135, side * 0.52], colors.chassis);
    panel(truck, [0.32, 0.69, 0.09], [1.25, 1.27, side * 0.93], colors.chassis);
    box(truck, [0.16, 0.105, 0.05], [1.35, 0.8, side * 0.825], '#f49b58');
  }
  shapes.fuse(truck, 'paint');
  shapes.contact(truck, 4.58, 2.46, -0.89);
  panel(truck, [0.1, 0.7, 1.21], [-2.99, 1.91, 0], '#86bfd0', 0.02, 'glass');
  for (const side of [-1, 1]) {
    panel(truck, [1.04, 0.7, 0.065], [-2.19, 1.92, side * 0.81], '#7ab5cc', 0.014, 'glass');
    box(truck, [0.065, 0.49, 0.012], [-2.37, 1.97, side * 0.846], '#b8e5e8').rotation.z = -0.48;
  }
  const wheels: THREE.Group[] = [];
  for (const x of [-2.1, 0.1]) {
    cylinder(truck, 0.1, 2.24, [x, 0.48, 0], '#60727a').rotation.x = Math.PI / 2;
    for (const z of [-1.12, 1.12]) wheels.push(shapes.wheel(truck, x, z));
  }
  const bed = new THREE.Group();
  bed.position.set(1.25, 1.6, 0);
  truck.add(bed);
  panel(bed, [2.8, 0.24, 1.65], [-1.3, -0.2, 0], colors.floor);
  for (const side of [-1, 1]) {
    // Flat folded lip, with its inner face flush against the dark load cavity.
    box(bed, [2.8, 0.58, 0.16], [-1.3, 0.14, side * 0.76], colors.bed);
    box(bed, [2.8, 0.51, 0.012], [-1.3, 0.175, side * 0.678], colors.inside);
    panel(bed, [2.8, 0.08, 0.21], [-1.3, 0.47, side * 0.777], colors.lip, 0.01);
    box(bed, [2.8, 0.105, 0.2], [-1.3, -0.13, side * 0.78], colors.floor);
    box(bed, [2.59, 0.069, 0.077], [-1.22, 0.36, side * 0.655], colors.bed);
    for (const x of [-2.5, -1.7, -0.9, -0.1]) {
      box(bed, [0.17, 0.21, 0.095], [x, 0.016, side * 0.864], colors.trim);
      box(bed, [0.11, 0.51, 0.06], [x, 0.175, side * 0.85], colors.trim);
    }
    cylinder(bed, 0.124, 0.24, [0, 0, side * 0.9], colors.trim).rotation.x = Math.PI / 2;
    cylinder(bed, 0.068, 0.03, [0, 0, side * 1.027], colors.chassis, 10).rotation.x = Math.PI / 2;
  }
  panel(bed, [0.2, 0.68, 1.36], [-2.6, 0.15, 0], colors.bed, 0.018);
  shapes.fuse(bed, 'paint').name = 'folded-dump-bed';
  const cargo = box(bed, [2.4, 0.23, 1.34], [-1.3, 0.08, 0], '#bc956b');
  const hitbox = shapes.hitbox(bed, [2.4, 1.9, 2.25], [-1.7, 0.05, 0]);
  const bedGrip = createBedGrip(bed, [-2.62, 0.51, 0.85]);
  const driveHitbox = shapes.hitbox(truck, [4.9, 2.9, 2.7], [-0.85, 1.45, 0]);
  return { root: truck, bed, cargo, hitbox, driveHitbox, bedGrip, roll(x: number) {
    for (const wheel of wheels) wheel.rotation.z = -x / 0.48;
  } };
}
