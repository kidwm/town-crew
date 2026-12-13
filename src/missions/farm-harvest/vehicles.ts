import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { createFlatbed } from '../../runtime/construction-models.ts';
import { createDumpTruck } from '../../runtime/dump-truck.ts';
import { createLoader } from '../../runtime/skid-loader.ts';
import { deck, header, pickup, pipeLength, radius, slots, tow } from './domain/site.ts';

const dark = '#405359', cream = '#fff0cd', red = '#d85f46', green = '#7ea653', orange = '#ef9745';
const half = Math.PI / 2;
function child(parent: THREE.Object3D, x: number, y: number, z = 0) {
  const node = new THREE.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function cab(shapes: Shapes, root: THREE.Group, color: string) {
  const { box, cylinder } = shapes;
  shapes.panel(root, [1.43, 1.4, 1.55], [0, 0, 0], dark);
  box(root, [1.24, 1.07, 1.59], [0, 0.03, 0], '#9eced2', 'glass');
  box(root, [1.45, 1.07, 1.34], [0, 0.03, 0], '#afd9d6', 'glass');
  shapes.panel(root, [1.69, 0.19, 1.8], [0, 0.73, 0], cream);
  for (const z of [-0.81, 0.81]) {
    box(root, [0.08, 1.13, 0.04], [-0.3, 0, z], dark);
    box(root, [0.22, 0.055, 0.06], [-0.12, -0.39, z], cream);
    box(root, [1.51, 0.21, 0.1], [0, -0.68, z], color);
  }
  cylinder(root, 0.115, 0.19, [-0.47, 0.92, 0], orange, 10);
}
function tire(shapes: Shapes, parent: THREE.Group, x: number, z: number, r: number) {
  const wheel = shapes.wheel(parent, x, z, r);
  wheel.scale.z = 1.32;
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI / 7;
    shapes.box(wheel, [r * 0.25, 0.09, 0.38], [r * Math.sin(a), r * Math.cos(a), 0], '#3f4a4c').rotation.z = -a;
  }
  shapes.cylinder(wheel, r * 0.4, 0.4, [0, 0, 0], '#f2bf52', 12).rotation.x = half;
  return (distance: number) => {
    wheel.rotation.z = -distance / r;
  };
}

function grain(shapes: Shapes, group: THREE.Group, width: number, length: number) {
  const heap = child(group, 0, 0);
  shapes.box(heap, [width, 0.62, length], [0, 0.31, 0], '#ecc04e');
  for (let i = 0; i < 5; i++) {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1), shapes.material(i % 2 ? '#ffdb71' : '#ffd461'));
    crown.scale.set(width * 0.28, 0.38 - Math.abs(2 - i) * 0.07, length * 0.49);
    crown.position.set((i - 2) * width * 0.125, 0.59, 0);
    heap.add(crown);
  }
  return (amount: number) => {
    heap.visible = amount > 0;
    heap.scale.y = amount;
  };
}

export function createCombine(shapes: Shapes) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  root.name = 'rice-combine';
  shapes.contact(root, 3.21, 2.48, -0.08);
  box(root, [3.2, 0.69, 1.82], [-0.08, 1.14, 0], red);
  box(root, [1.6, 0.82, 1.74], [-0.91, 1.76, 0], cream);
  const wheels = [-1, 1].flatMap((z) => {
    box(root, [2.84, 0.72, 0.52], [-0.08, 0.46, z], dark);
    return [-1.12, -0.42, 0.26, 0.98].map((x) => {
      const wheel = shapes.wheel(root, x, z * 1.11, 0.43);
      return wheel;
    });
  });
  cab(shapes, child(root, 0.69, 2.15), red);
  for (const side of [-1, 1]) {
    for (const x of [-1.45, -1.23, -1.01]) box(root, [0.11, 0.38, 0.05], [x, 1.72, 0.89 * side], '#9e9f81');
    box(root, [1.55, 0.52, 0.09], [-0.91, 2.28, side * 0.82], red);
    box(root, [0.1, 0.52, 1.63], [-0.91 + side * 0.74, 2.28, 0], red);
  }
  const tank = grain(shapes, child(root, -0.91, 2.15), 1.36, 1.53);
  const table = child(root, 1.21, 0.07);
  box(table, [1.4, 0.22, 3.76], [0.8, 0.25, 0], red);
  box(table, [0.16, 0.68, 3.65], [0.15, 0.56, 0], cream);
  const reel = child(table, header - 1.21, 0.93);
  cylinder(reel, 0.125, 3.66, [0, 0, 0], dark).rotation.x = half;
  for (const z of [-1.77, 1.77]) {
    box(table, [1.6, 0.35, 0.18], [0.91, 0.58, z], red).rotation.z = -0.34;
    cylinder(reel, 0.23, 0.18, [0, 0, z], cream).rotation.x = half;
  }
  for (let i = 0; i < 6; i++) {
    const spoke = child(reel, 0, 0);
    spoke.rotation.z = i * Math.PI / 3;
    for (const z of [-1.63, 0, 1.63]) box(spoke, [0.09, 0.56, 0.08], [0, 0.25, z], dark);
    box(spoke, [0.1, 0.09, 3.47], [0, 0.52, 0], '#e6ab48');
  }
  for (let i = -5; i <= 5; i++) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.51, 4), shapes.material(cream));
    tip.position.set(1.61, 0.24, i * 0.33);
    tip.rotation.z = -half;
    table.add(tip);
  }
  cylinder(root, 0.17, 1.68, [-0.55, 2.49, 0.9], red);
  const pipe = child(root, -0.55, 3.27, 0.9);
  cylinder(pipe, 0.147, pipeLength, [-pipeLength / 2, 0, 0], cream).rotation.z = half;
  const tip = child(pipe, -pipeLength, -0.42);
  cylinder(tip, 0.19, 0.58, [0, 0.28, 0], dark);
  cylinder(tip, 0.215, 0.13, [0, 0.14, 0], red);
  return {
    root,
    tip,
    pipe,
    tank,
    table,
    roll(distance: number) {
      wheels.forEach((w) => {
        w.rotation.z = -distance / 0.43;
      });
      reel.rotation.z = distance / 0.53;
    },
  };
}

export function createBale(shapes: Shapes) {
  const { cylinder, box } = shapes;
  const root = new THREE.Group();
  for (let i = 0; i < 23; i++) {
    const angle = i * 2 * Math.PI / 23, r = radius - 0.015;
    box(root, [i % 3 ? 0.078 : 0.129, 0.051, 1.32], [r * Math.sin(angle), r * Math.cos(angle), 0], i % 2 ? '#d99845' : '#ffd479').rotation.z = -angle;
  }
  cylinder(root, radius, 1.35, [0, 0, 0], '#e9b558', 24).rotation.x = half;
  for (const side of [-1, 1]) {
    cylinder(root, radius + 0.01, 0.065, [0, 0, 0.39 * side], '#ae8042', 24).rotation.x = half;
    cylinder(root, 0.68, 0.025, [0, 0, 0.676 * side], '#f6d983', 24).rotation.x = half;
    for (let i = 0; i < 30; i++) {
      const a = i * 0.42, r = 0.08 + i * 0.019;
      box(root, [r * 0.46, 0.051, 0.033], [r * Math.sin(a), r * Math.cos(a), 0.7 * side], '#c99042').rotation.z = -a;
    }
  }
  shapes.fuse(root).name = 'coiled-straw';
  return root;
}

export function createTractor(shapes: Shapes) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  root.name = 'tractor-with-round-baler';
  box(root, [2.95, 0.51, 1.51], [0, 0.85, 0], dark);
  box(root, [1.37, 0.75, 1.31], [0.94, 1.33, 0], green);
  box(root, [0.08, 0.47, 0.99], [1.63, 1.28, 0], dark);
  cylinder(root, 0.085, 1.07, [1, 2.08, -0.43], dark);
  cab(shapes, child(root, -0.44, 1.95), green);
  const tires = [-1, 1].flatMap((k) => {
    box(root, [0.12, 0.18, 0.23], [1.64, 1.52, k * 0.46], cream);
    box(root, [1.63, 0.14, 0.51], [-0.76, 1.74, k], green);
    return [tire(shapes, root, -0.78, k * 0.99, 0.8), tire(shapes, root, 1.04, k * 0.86, 0.49)];
  });
  const hitch = child(root, -1.38, 0);
  const unit = child(hitch, 1.38 - tow, 0);
  box(unit, [1.91, 0.16, 0.23], [0.88, 0.61, 0], dark);
  const drum = child(unit, tow + pickup, 0.32);
  cylinder(drum, 0.3, 2.64, [0, 0, 0], dark).rotation.x = half;
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9;
    box(drum, [0.085, 0.085, 2.7], [0.29 * Math.cos(a), 0.29 * Math.sin(a), 0], '#f7c052');
  }
  box(unit, [0.44, 1.44, 1.85], [0.8, 1.22, 0], orange);
  box(unit, [1.73, 0.22, 1.79], [0.1, 0.36, 0], '#be6741');
  const hatch = child(unit, 0.23, 2.21);
  box(hatch, [1.34, 0.22, 1.96], [-0.57, 0, 0], orange);
  box(hatch, [0.24, 1.82, 1.91], [-1.13, -0.83, 0], orange);
  const handle = child(hatch, -1.33, -1.38);
  box(handle, [0.17, 0.2, 1.83], [0, 0, 0], cream);
  for (const side of [-1, 1]) {
    tires.push(tire(shapes, unit, 0.34, side * 1.01, 0.44));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.12, 6, 20), shapes.material(orange));
    rim.position.set(-0.23, -1.025, side * 0.88);
    hatch.add(rim);
  }
  const window = createBale(shapes);
  window.position.y = 1.185;
  unit.add(window);
  return {
    root,
    unit,
    hitch,
    hatch,
    handle,
    window,
    roll(distance: number) {
      tires.forEach((tire) => tire(distance));
      drum.rotation.z = distance / 0.31;
    },
  };
}

export function createBaleLoader(shapes: Shapes) {
  const loader = createLoader(shapes, 'grab');
  const tool = child(loader.bucket, 0, 0.283);
  shapes.box(tool, [0.16, 0.45, 1.34], [0, 0, 0], '#537477');
  const arms = [-1, 1].map((side) => {
    const joint = child(tool, 0.02, 0, side * 0.55);
    for (let i = 0; i < 6; i++) {
      const angle = (i - 2.5) * 0.33;
      const x = 0.82 + 0.89 * Math.sin(angle), z = side * (0.86 * Math.cos(angle) - 0.55);
      const pad = shapes.panel(joint, [0.32, 0.53, 0.105], [x, 0, z], i === 5 ? cream : '#40666d', 0.018);
      shapes.box(joint, [0.27, 0.35, 0.061], [x, 0, z - side * 0.053], '#284a54').rotation.y = side * angle;
      pad.rotation.y = side * angle;
    }
    shapes.cylinder(joint, 0.105, 0.67, [0, 0, 0], '#db894a');
    shapes.fuse(joint);
    return joint;
  });
  return {
    ...loader,
    arms,
    grip(t: number, fold: number) {
      arms.forEach((arm, i) => {
        // At the deck the neighbouring load limits sideways clearance.
        // Fold the open tips upwards until the carrier has backed clear.
        arm.rotation.y = (i ? -1 : 1) * (0.32 - 0.275 * fold) * (1 - t);
        arm.rotation.z = 1.04 * fold;
      });
    },
  };
}

export function createTrucks(shapes: Shapes) {
  const truck = createDumpTruck(shapes, true), flat = createFlatbed(shapes, false);
  truck.cargo.visible = false;
  truck.bed.name = 'grain-bed';
  shapes.box(truck.bed, [0.11, 0.72, 1.61], [0.03, 0.15, 0], '#ad7761');
  const fill = grain(shapes, child(truck.bed, -1.28, -0.08), 2.48, 1.35);
  for (const x of [-1.34, 0.35, 2.04]) shapes.box(flat.root, [0.14, 0.18, 1.73], [x, deck + 0.08, 0], '#9d724c');
  const straps = slots.map((x) => {
    const band = child(flat.root, x, deck + radius);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.035, 0.057, 6, 22, Math.PI), shapes.material('#4c8581'));
    band.add(arc);
    for (const k of [-1, 1]) shapes.box(band, [0.085, radius, 0.12], [k * (radius + 0.035), -radius / 2, 0], '#4c8581');
    return band;
  });
  return { truck, flat, straps, fill };
}
