import * as THREE from 'three';
import { createCoastalBoat, waterStroke } from '../../runtime/boats.ts';
import type { Shapes } from '../../runtime/geometry.ts';
import { createResident } from '../../runtime/resident.ts';
import { swell } from '../../runtime/motion.ts';
import type { Craft } from './domain/harbor.ts';
import { group, line } from './vehicles.ts';
import { point } from './domain/site.ts';

const white = '#fffaf0', navy = '#234763', aqua = '#2babaf', coral = '#f15a41';

function yacht(deck: THREE.Group, shapes: Shapes) {
  const { panel, cylinder } = shapes;
  // Raked glazing and two staggered, overhanging sun decks.
  for (const [x, y, width, depth] of [[-0.25, 0.6, 4.54, 2.32], [-0.73, 1.97, 2.36, 1.85]]) {
    panel(deck, [width, 0.52, depth], [x, y + 0.26, 0], white, 0.19);
    panel(deck, [width - 0.46, 0.71, depth - 0.04], [x - 0.18, y + 0.79, 0], navy, 0.18, 'glass');
    panel(deck, [0.18, 0.86, depth - 0.14], [x + width / 2 - 0.32, y + 0.8, 0], '#336681', 0.1, 'glass').rotation.z = 0.52;
    for (const side of [-1, 1]) {
      panel(deck, [0.12, 0.76, 0.096], [x - 0.38, y + 0.8, side * depth / 2], white).rotation.z = 0.27;
    }
    panel(deck, [width + 0.32, 0.14, depth + 0.14], [x - 0.38, y + 1.15, 0], aqua);
    panel(deck, [width + 0.52, 0.2, depth + 0.26], [x - 0.38, y + 1.27, 0], white, 0.12);
  }
  for (const z of [-1.06, 1.06]) {
    panel(deck, [1.52, 0.066, 0.064], [1.09, 2.43, z], white);
    for (const x of [0.54, 1.76]) cylinder(deck, 0.045, 0.48, [x, 2.19, z], white);
  }
  cylinder(deck, 0.07, 0.73, [-1.41, 3.61, 0], navy);
  panel(deck, [0.42, 0.14, 0.86], [-1.41, 3.96, 0], white);
  shapes.oval(deck, [0.25, 0.24, 0.25], [-0.61, 3.38, 0], white);
  for (const side of [-1, 1]) {
    panel(deck, [5.86, 0.18, 0.06], [-0.61, 0.22, side * 1.75], aqua);
    for (const x of [-1.95, -1.14, -0.33, 0.48, 1.29]) {
      cylinder(deck, 0.138, 0.07, [x, 0.88, side * 1.16], navy, 10).rotation.x = Math.PI / 2;
    }
  }
}

function rig(boat: THREE.Group, deck: THREE.Group, shapes: Shapes) {
  shapes.cylinder(deck, 0.071, 5.89, [0.14, 3.52, 0], navy);
  line(deck, shapes, 0.068, navy)(point(0.14, 1.38, 0), point(-3.57, 1.38, -0.72));
  line(deck, shapes, 0.026, navy)(point(0.14, 6.12, 0), point(3.88, 0.78, 0));
  shapes.box(deck, [0.85, 0.42, 0.055], [-0.3, 6.22, 0], coral);
  // Loft two striped sails. The cloth bows away from the mast under wind.
  for (const side of [-1, 1]) {
    const cloth = new THREE.BufferGeometry();
    const vertices: number[] = [], colors: number[] = [], faces: number[] = [];
    const strips = [white, aqua, white, '#ffba36', coral, white];
    for (const [i, tint] of strips.entries()) {
      const color = new THREE.Color(tint);
      for (const row of [i, i + 1]) {
        const v = row / strips.length;
        for (let j = 0; j <= 6; j++) {
          const u = j / 6;
          const x = 0.14 + side * (0.12 + (0.08 + 3.25 * v) * u);
          const y = 1.49 + (1 - v) * (side > 0 ? 3.94 : 4.51);
          const z = v * (0.79 * Math.sin(u * Math.PI) - (side < 0 ? 0.71 * u : 0));
          vertices.push(x, y, z);
          colors.push(color.r, color.g, color.b);
        }
      }
      for (let j = 0; j < 6; j++) {
        const k = i * 14 + j;
        faces.push(k, k + 1, k + 7, k + 1, k + 8, k + 7);
      }
    }
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    cloth.setIndex(faces);
    cloth.computeVertexNormals();
    const sail = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true }));
    sail.castShadow = sail.receiveShadow = true;
    boat.add(sail);
  }
}

function speedboat(deck: THREE.Group, shapes: Shapes) {
  const { panel } = shapes;
  panel(deck, [1.78, 0.54, 2.66], [1.77, 0.85, 0], white, 0.16);
  panel(deck, [1.84, 0.08, 0.68], [1.79, 1.13, 0], coral);
  panel(deck, [0.15, 0.88, 2.53], [0.81, 1.38, 0], '#488ca5', 0.12, 'glass').rotation.z = 0.48;
  for (const side of [-1, 1]) {
    panel(deck, [4.71, 0.42, 0.28], [-0.33, 0.83, 1.43 * side], coral);
    panel(deck, [0.81, 0.22, 0.92], [-0.83, 0.8, 0.63 * side], white);
    panel(deck, [0.26, 0.81, 0.94], [-1.2, 1.05, 0.63 * side], white, 0.1).rotation.z = 0.19;
    panel(deck, [0.76, 1.21, 0.74], [-4.12, 0.62, side * 0.61], navy, 0.2);
    panel(deck, [0.79, 0.21, 0.76], [-4.12, 0.98, side * 0.61], coral);
  }
}

export function leisureCraft(site: THREE.Group, shapes: Shapes, kind: Craft) {
  const root = group(site, kind);
  const { root: boat, hull } = createCoastalBoat(shapes, 'none');
  root.add(boat);
  const fast = kind === 'speedboat', sailing = kind === 'sailboat';
  const scale = fast ? 0.56 : sailing ? 0.57 : 0.79;
  boat.scale.set(scale, scale, scale * 0.86);
  hull.material = shapes.material(fast ? coral : sailing ? '#2880ae' : white, 'paint');
  const deck = group(boat);
  if (sailing) rig(boat, deck, shapes);
  else if (fast) speedboat(deck, shapes);
  else yacht(deck, shapes);
  shapes.fuse(deck, 'paint');
  const seats = fast ? [[-0.73, 0.63, -0.65], [-0.73, 0.63, 0.65]]
    : sailing ? [[-1.88, 0.62, 1.02]] : [[1.12, 1.97, 0.46], [2.66, 0.62, 0.34]];
  const crew = seats.map(([x, y, z], i) => {
    const person = createResident(shapes, i + 1, i ? '#ffab3c' : '#e45f54');
    person.root.position.set(x, y, z);
    person.root.scale.setScalar(fast ? 1.28 : 1.15);
    if (fast) for (const leg of person.legs) leg.rotation.x = -1.44;
    boat.add(person.root);
    return person;
  });
  const foam = Array.from({ length: fast ? 26 : 14 }, () => waterStroke(root, fast ? 0.93 : 0.59));
  return { root, sail(x: number, z: number, direction: number, t: number) {
    root.position.set(x, 0, z);
    root.scale.x = direction;
    boat.position.y = 0.56 * swell(t);
    boat.rotation.x = (sailing ? 0.087 : 0.022) * Math.sin(t * 2.1);
    boat.rotation.z = fast ? 0.06 + 0.018 * Math.sin(t * 5.3) : 0.012 * Math.sin(t * 1.6);
    crew.forEach(({ root, arm, look }, i) => {
      const driver = fast && !i;
      root.rotation.y = driver ? Math.PI / 2 : 0.16;
      look(t, 9 + i, driver ? 0 : 0.19, !driver);
      arm.rotation.z = driver ? 0 : 2.43 + 0.41 * Math.sin(t * 5.3 + i);
      arm.rotation.x = driver ? -1.26 : 0;
    });
    foam.forEach((w, i) => {
      const side = i % 2 ? 1 : -1;
      const u = (2 * Math.floor(i / 2) / foam.length + t * (fast ? 1.58 : 0.78)) % 1;
      const d = u * (fast ? 5.3 : 3.12);
      w.position.set(-3.36 * scale - d, 0.042, side * (scale + d * 0.25));
      w.rotation.y = side * 0.24;
      w.scale.z = (fast ? 5.2 : 2.95) * (1 - u);
      w.material.opacity = (sailing ? 0.48 : 0.94) * (1 - u);
    });
  } };
}
