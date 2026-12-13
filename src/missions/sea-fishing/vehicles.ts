import * as THREE from 'three';
import { createCoastalBoat } from '../../runtime/boats.ts';
import { addBasket } from '../../runtime/basket.ts';
import { createPerson } from '../../runtime/emergency-models.ts';
import type { Shapes } from '../../runtime/geometry.ts';
import { point, type Point, scales } from './domain/site.ts';

const rope = '#466668', ivory = '#fff3cb', orange = '#fa7940', dark = '#274b58';
export function group(parent: THREE.Object3D, name = '') {
  const root = new THREE.Group();
  root.name = name;
  parent.add(root);
  return root;
}
export function put(node: THREE.Object3D, p: Point) {
  node.position.set(p.x, p.y, p.z);
}
export function oval(root: THREE.Group, shapes: Shapes, size: number[], xyz: number[], color: string) {
  return shapes.oval(root, size, xyz, color);
}
export function line(root: THREE.Group, shapes: Shapes, radius = 0.028, color = rope) {
  const mesh = shapes.cylinder(root, radius, 1, [0, 0, 0], color, 6);
  const up = new THREE.Vector3(0, 1, 0), delta = new THREE.Vector3();
  return (a: Point, b: Point) => {
    delta.set(b.x - a.x, b.y - a.y, b.z - a.z);
    mesh.position.set(a.x, a.y, a.z).addScaledVector(delta, 0.5);
    mesh.scale.y = delta.length();
    mesh.quaternion.setFromUnitVectors(up, delta.normalize());
  };
}

export function fisher(parent: THREE.Group, shapes: Shapes) {
  const person = createPerson(shapes, true);
  const { root } = person;
  parent.add(root);
  shapes.cylinder(person.pivot, 0.38, 0.06, [0, 0.17, 0], '#e9ac49');
  for (const x of [-0.13, 0.13]) {
    shapes.box(root, [0.19, 0.45, 0.15], [x, 0.75, 0.16], '#ef7145');
    shapes.box(root, [0.17, 0.09, 0.035], [x, 0.8, 0.24], ivory);
  }
  return person;
}
export function vessel(parent: THREE.Group, shapes: Shapes, n: number) {
  const root = group(parent, ['skiff', 'lift-boat', 'crabber', 'trawler'][n]);
  const body = createCoastalBoat(shapes, n === 0 ? 'none' : n === 3 ? 'bow' : 'aft');
  root.add(body.root);
  body.root.name = 'hull-' + n;
  body.root.scale.setScalar(scales[n]);
  const color = ['#f5b037', '#268d98', '#5686be', '#df6451'][n];
  body.hull.material = shapes.material(color);
  const { box, cylinder } = shapes;
  const crew = fisher(root, shapes);
  crew.root.scale.setScalar(n ? 1.05 : 0.95);
  crew.root.position.set(n === 3 ? -1.84 : -0.72, scales[n] * 0.61, -0.35);
  if (n === 0) {
    box(root, [0.62, 0.89, 0.81], [-2.82, 0.35, 0], dark);
    box(root, [0.72, 0.34, 0.87], [-2.84, 0.83, 0], '#467381');
    for (const x of [-1.69, 0.28]) box(root, [0.38, 0.19, 1.98], [x, 0.63, 0], '#bc8058');
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.087, 6, 14), shapes.material(orange));
    ring.position.set(n === 3 ? 1.62 : -2.75, 1.09, 1.24);
    body.root.add(ring);
    for (const x of [-0.28, 0.28]) box(body.root, [0.135, 0.14, 0.16], [ring.position.x + x, 1.09, 1.24], ivory);
    shapes.panel(body.root, [2.115, 0.089, 2.59], [n === 3 ? 1.54 : -2.69, 2.156, 0], color);
  }
  if (n === 1 || n === 2) {
    cylinder(root, 0.11, 2.75, [0.08, 1.92, 0.77], dark);
    cylinder(root, 0.15, 0.22, [0.08, 3.36, 0.77], '#efb951');
    if (n === 2) {
      for (const x of [-2.54, -1.72]) {
        cylinder(root, 0.38, 0.48, [x, 0.77, -0.59], '#376877', 8);
        cylinder(root, 0.4, 0.09, [x, 1.04, -0.59], '#efb951', 8);
      }
    }
  }
  const drum = group(root, 'winch');
  if (n === 3) {
    for (const z of [-1.25, 1.25]) {
      line(root, shapes, 0.106, dark)(point(-2.64, 0.66, z), point(-3.54, 3.33, z));
      line(root, shapes, 0.085, '#e8a451')(point(-3.6, 0.66, z), point(-3.54, 3.33, z));
    }
    box(root, [0.32, 0.23, 3.03], [-3.54, 3.33, 0], '#f4ac45');
    drum.position.set(-2.95, 1.17, 0);
    cylinder(drum, 0.38, 1.91, [0, 0, 0], '#497481').rotation.x = Math.PI / 2;
    for (const z of [-1, 1]) cylinder(drum, 0.48, 0.12, [0, 0, z], orange).rotation.x = Math.PI / 2;
    box(drum, [0.77, 0.12, 0.09], [0, 0, 1.07], ivory);
  }
  return { root, drum, crew };
}
export function fish(parent: THREE.Group, shapes: Shapes, kind: number) {
  const root = group(parent, 'fish');
  const color = ['#e68533', '#4194b1', '#e46859'][kind];
  const tall = kind === 1 ? 0.46 : 0.32;
  oval(root, shapes, [0.65, tall, tall], [0, 0, 0], color);
  const tail = group(root);
  tail.position.x = -0.52;
  for (const side of [-1, 1]) {
    const fin = oval(tail, shapes, [kind ? 0.25 : 0.37, 0.085, 0.15], [-0.16, 0, side * 0.13], color);
    fin.rotation.y = side * 0.62;
    oval(root, shapes, [0.16, 0.054, 0.1], [0, tall * 0.49, side * tall], '#f6b64f').rotation.y = side * 0.66;
    oval(root, shapes, [0.088, 0.066, 0.085], [0.36, tall * 0.71, side * tall * 0.44], ivory);
    oval(root, shapes, [0.047, 0.047, 0.047], [0.39, tall * 0.81, side * tall * 0.48], '#1e4047');
  }
  if (kind === 2) for (const x of [-0.32, 0.03]) {
    oval(root, shapes, [0.078, x < 0 ? 0.295 : 0.334, x < 0 ? 0.295 : 0.334], [x, 0, 0], ivory);
  }
  return { root, tail };
}
export function crab(parent: THREE.Group, shapes: Shapes) {
  const root = group(parent, 'crab'), color = '#e45538';
  oval(root, shapes, [0.5, 0.25, 0.39], [0, 0, 0], color);
  const claws = [-1, 1].map(side => {
    for (let i = 0; i < 3; i++) {
      oval(root, shapes, [0.29, 0.06, 0.066], [side * 0.48, -0.05, -0.27 + i * 0.2], orange).rotation.y = side * (0.6 - i * 0.47);
    }
    oval(root, shapes, [0.087, 0.118, 0.08], [side * 0.19, 0.21, 0.24], ivory);
    oval(root, shapes, [0.052, 0.066, 0.04], [side * 0.19, 0.26, 0.302], dark);
    const claw = group(root);
    claw.position.set(side * 0.55, 0.09, 0.36);
    oval(claw, shapes, [0.21, 0.16, 0.22], [0, 0, 0], color);
    for (const k of [-1, 1]) oval(claw, shapes, [0.066, 0.1, 0.18], [k * 0.102, 0, 0.18], orange).rotation.y = k * 0.24;
    return claw;
  });
  return { root, claws };
}
export function basket(parent: THREE.Group, shapes: Shapes) {
  const root = group(parent, 'catch-basket');
  const frame = group(root);
  addBasket(frame, shapes);
  frame.scale.set(1.55, 1.1, 1.35);
  for (const z of [-0.63, 0.63]) shapes.box(root, [2.05, 0.085, 0.095], [0, 0.18, z], ivory);
  return root;
}
export function buoy(parent: THREE.Group, shapes: Shapes) {
  const root = group(parent, 'bobber');
  root.scale.set(1.34, 1.1, 1.34);
  const profile = [[0, -0.26], [0.24, -0.21], [0.35, -0.042], [0.36, 0.12],
    [0.33, 0.31], [0.18, 0.59], [0.096, 0.69], [0, 0.71]];
  const shell = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  root.add(new THREE.Mesh(shell, shapes.material('#ef4a32')));
  shapes.cylinder(root, 0.369, 0.255, [0, 0.132, 0], ivory);
  shapes.cylinder(root, 0.055, 0.434, [0, 0.805, 0], dark);
  shapes.cylinder(root, 0.09, 0.19, [0, 1.032, 0], '#ffc349');
  shapes.fuse(root, 'paint');
  return root;
}
export function liftGear(parent: THREE.Group, shapes: Shapes, pot: boolean) {
  const root = group(parent, pot ? 'pot-gear' : 'square-gear');
  const load = group(root, pot ? 'crab-pot' : 'square-net');
  const arm = line(root, shapes, 0.095, '#e5a333');
  const cord = line(root, shapes, 0.036);
  const ropes = Array.from({length: 4}, () => line(root, shapes));
  const floats = pot ? buoy(load, shapes) : undefined;
  const w = pot ? 1.19 : 1.68, d = pot ? 0.9 : 1.29;
  if (floats) floats.position.y = 0.94;
  const corners: Point[] = [];
  for (const x of [-w, w]) for (const z of [-d, d]) {
    corners.push(point(x, pot ? 0.8 : 0, z));
    if (pot) shapes.cylinder(load, 0.078, 0.85, [x, 0.4, z], dark);
    else oval(load, shapes, [0.15, 0.14, 0.15], [x, 0, z], orange);
  }
  const gauge = pot ? 0.126 : 0.092;
  for (const y of pot ? [0, 0.8] : [0]) {
    for (const k of [-1, 1]) {
      shapes.box(load, [2 * w, gauge, gauge], [0, y, k * d], dark);
      shapes.box(load, [gauge, gauge, 2 * d], [k * w, y, 0], dark);
    }
  }
  for (let i = -4; i <= 4; i += pot ? 2 : 1) {
    const t = i / 5;
    for (const k of [-1, 1]) {
      const low = point(w * t, pot ? 0 : -0.32 * (1 - t * t), 0);
      line(load, shapes, 0.018)(low, point(w * t, 0, k * d));
      line(load, shapes, 0.018)(point(0, low.y, d * t), point(w * k, 0, d * t));
      if (pot) shapes.cylinder(load, 0.024, 0.78, [w * t, 0.39, k * d], rope, 5);
    }
  }
  return (p: Point, scale: number, tilt: number) => {
    put(load, p);
    load.scale.setScalar(scale);
    load.rotation.x = tilt;
    const top = point(p.x, Math.max(3.6, p.y + (pot ? 2.05 : 1.3)), p.z);
    const knot = point(p.x, p.y + scale * (pot ? 1.22 : 1.06), p.z);
    arm(point(0.08, 3.26, 0.77), top);
    cord(top, knot);
    corners.forEach((v, i) => {
      const q = new THREE.Vector3(v.x, v.y, v.z).multiplyScalar(scale).applyQuaternion(load.quaternion).add(load.position);
      ropes[i](q, knot);
    });
  };
}
export function trawl(parent: THREE.Group, shapes: Shapes) {
  const bag = group(parent, 'trawl-bag');
  // Tapered mesh with a wide mouth, narrowing towards the cod end.
  for (let i = 0; i <= 8; i++) {
    const x = 2.7 * i / 8;
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1, i === 8 ? 0.074 : 0.023, 5, 12), shapes.material(rope));
    hoop.rotation.y = Math.PI / 2;
    hoop.position.x = x;
    hoop.scale.set(0.51 + x * 0.283, 0.5, 1);
    bag.add(hoop);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    line(bag, shapes, 0.02)(point(0, 0.5 * Math.sin(a), 0.51 * Math.cos(a)), point(2.7, 0.5 * Math.sin(a), 1.27 * Math.cos(a)));
  }
  const cords = [-1, 1].map(k => {
    oval(bag, shapes, [0.18, 0.18, 0.18], [2.7, 0.2, k * 1.27], orange);
    return line(parent, shapes, 0.045);
  });
  return (p: Point, scale: number, fullness: number) => {
    put(bag, p);
    bag.scale.set(scale, scale * (0.8 + 0.45 * fullness), scale * (0.85 + 0.15 * fullness));
    cords.forEach((draw, i) => {
      const k = i ? 1 : -1;
      draw(point(-3.54, 3.31, k * 1.25), point(p.x + scale * 2.7, p.y + 0.2 * bag.scale.y, p.z + k * 1.27 * bag.scale.z));
    });
  };
}
