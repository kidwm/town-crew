import * as THREE from 'three';
import type { Shapes } from './geometry.ts';
import { eyeOpening } from './motion.ts';

/** Hats share the neck pivot. The paired eyes close about their own centres. */
export function addHead(shapes: Shapes, parent: THREE.Group, y: number, radius: number, hair = 0) {
  const pivot = new THREE.Group(), head = new THREE.Group(), { oval } = shapes;
  pivot.name = 'neck';
  pivot.position.y = y;
  parent.add(pivot);
  pivot.add(head);
  head.scale.setScalar(radius);
  oval(head, [1, 1, 1], [0, 0, 0], '#edbc94');
  const color = ['#715346', '#493f43', '#b47d4e', '#6f574f'][hair % 4];
  oval(head, [1.035, 0.62, 1.04], [0, 0.53, -0.07], color);
  if (hair % 2) oval(head, [0.64, 0.42, 0.58], [0, 0.71, -0.71], color);
  else oval(head, [0.64, 0.32, 0.37], [-0.31, 0.59, 0.57], color).rotation.z = 0.22;
  if (hair % 4 === 2) {
    for (const side of [-1, 1]) oval(head, [0.35, 0.39, 0.36], [side * 0.88, 0.35, -0.34], color);
  }
  const eyes = new THREE.Group();
  for (const side of [-1, 1]) {
    oval(head, [0.155, 0.088, 0.071], [side * 0.56, -0.19, 0.774], '#ea937b');
    oval(eyes, [0.117, 0.158, 0.098], [side * 0.366, 0, 0.92], '#423738');
    oval(eyes, [0.039, 0.044, 0.032], [side * 0.366 - 0.029, 0.061, 1.005], '#fff7db');
  }
  shapes.fuse(head);
  shapes.fuse(eyes).name = 'eyes';
  eyes.position.y = 0.025;
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.21, 0.04, 0), new THREE.Vector3(0, -0.17, -0.01), new THREE.Vector3(0.21, 0.04, 0));
  const smile = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.048, 5), shapes.material('#873f38'));
  smile.name = 'smile';
  smile.position.set(0, -0.288, 0.954);
  head.add(eyes, smile);
  return { pivot, look(time: number, offset: number, toward = 0, happy = false) {
    const t = time * 1.67 + offset * 2.31, moving = time !== 0;
    const glance = moving ? Math.sin(t) : 0;
    const nod = moving ? Math.sin(2.3 * t) : 0;
    pivot.rotation.set(-0.11 + nod * (happy ? 0.09 : 0.029), Math.max(-0.59, Math.min(0.59, toward)) + glance * 0.105, glance * (happy ? 0.12 : 0.046));
    eyes.scale.y = eyeOpening(time, offset);
    smile.scale.set(happy ? 1.24 : 0.9, happy ? 1.53 : 0.75, 1);
  } };
}

export function createResident(shapes: Shapes, index = 0, shirtColor = ['#dcaa7b', '#93b2a3', '#e9c26e', '#b2a0c2'][index % 4]) {
  const root = new THREE.Group(), { cylinder, panel, oval } = shapes;
  const shirt = cylinder(root, 0.18, 0.52, [0, 0.52, 0], shirtColor, 12);
  cylinder(root, 0.139, 0.052, [0, 0.78, 0], '#fff0d4', 12);
  const face = addHead(shapes, root, 0.98, 0.19, index);
  const legs = [-0.085, 0.085].map(x => {
    const leg = new THREE.Group(); leg.position.set(x, 0.3, 0); root.add(leg);
    shapes.box(leg, [0.13, 0.25, 0.16], [0, -0.12, 0], '#627b80');
    panel(leg, [0.14, 0.1, 0.21], [0, -0.25, 0.022], '#475962');
    shapes.fuse(leg);
    return leg;
  });
  const [arm, otherArm] = [1, -1].map(side => {
    const limb = new THREE.Group();
    limb.position.set(side * 0.221, 0.724, 0);
    root.add(limb);
    oval(limb, [0.075, 0.153, 0.079], [0, -0.16, 0], '#edbc94');
    oval(limb, [0.092, 0.124, 0.102], [0, -0.056, 0], '#fff0d4');
    shapes.fuse(limb);
    return limb;
  });
  return { root, shirt, arm, otherArm, legs, ...face };
}
