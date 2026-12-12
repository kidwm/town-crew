import * as THREE from 'three';
import type { Shapes } from './geometry.ts';

/** A single rigid face, sized separately for residents and emergency crews. */
export function addHead(shapes: Shapes, parent: THREE.Group, y: number, radius: number, hair = 0) {
  const head = new THREE.Group(), { oval } = shapes;
  head.position.y = y;
  head.scale.setScalar(radius);
  parent.add(head);
  oval(head, [1, 1, 1], [0, 0, 0], '#edbc94');
  const color = ['#715346', '#493f43', '#b47d4e', '#6f574f'][hair % 4];
  oval(head, [1.035, 0.62, 1.04], [0, 0.53, -0.07], color);
  if (hair % 2) oval(head, [0.64, 0.42, 0.58], [0, 0.71, -0.71], color);
  else oval(head, [0.64, 0.32, 0.37], [-0.31, 0.59, 0.57], color).rotation.z = 0.22;
  for (const x of [-0.36, 0.36]) oval(head, [0.096, 0.136, 0.086], [x, 0.01, 0.92], '#433933');
  oval(head, [0.15, 0.065, 0.05], [0, -0.32, 0.94], '#a05a49');
  shapes.fuse(head);
}

export function createResident(shapes: Shapes, index = 0, shirtColor = ['#dcaa7b', '#93b2a3', '#e9c26e', '#b2a0c2'][index % 4]) {
  const root = new THREE.Group(), { cylinder, panel, oval } = shapes;
  const shirt = cylinder(root, 0.18, 0.52, [0, 0.52, 0], shirtColor, 12);
  cylinder(root, 0.139, 0.052, [0, 0.78, 0], '#fff0d4', 12);
  addHead(shapes, root, 0.98, 0.19, index);
  const legs = [-0.085, 0.085].map(x => {
    const leg = new THREE.Group(); leg.position.set(x, 0.3, 0); root.add(leg);
    shapes.box(leg, [0.13, 0.25, 0.16], [0, -0.12, 0], '#627b80');
    panel(leg, [0.14, 0.1, 0.21], [0, -0.25, 0.022], '#475962');
    shapes.fuse(leg);
    return leg;
  });
  const [arm, otherArm] = [1, -1].map(side => {
    const limb = new THREE.Group();
    limb.position.set(side * 0.221, 0.65, 0);
    root.add(limb);
    oval(limb, [0.075, 0.218, 0.079], [0, -0.015, 0], '#edbc94');
    oval(limb, [0.092, 0.127, 0.102], [0, 0.054, 0], '#fff0d4');
    shapes.fuse(limb);
    return limb;
  });
  return { root, shirt, arm, otherArm, legs };
}
