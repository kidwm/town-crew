import * as THREE from 'three';
import type { Shapes } from './geometry.ts';

export function createTownTree(shapes: Shapes, leaning = false, kind: 'broadleaf' | 'pine' | 'palm' = 'broadleaf') {
  const root = new THREE.Group();
  const dir = leaning ? 1 : -1;
  const trunk = shapes.cylinder(root, 0.145, kind === 'palm' ? 2.5 : 1.83, [0, kind === 'palm' ? 1.24 : 0.79, 0], '#a88462', 8);
  shapes.cylinder(root, 0.227, 0.28, [0, 0.08, 0], '#967656', 8);
  if (kind === 'pine') {
    for (const [i, color] of ['#558777', '#689c81', '#85b08b'].entries()) {
      const tier = new THREE.Mesh(new THREE.CylinderGeometry(i === 2 ? 0.045 : 0.27, 1 - i * 0.16, 1.3, 8), shapes.material(color));
      tier.position.set(i * dir * 0.056, 1.43 + i * 0.77, 0);
      tier.rotation.y = i * 0.37;
      root.add(tier);
    }
  } else if (kind === 'palm') {
    trunk.rotation.z = -dir * 0.18;
    trunk.position.x = dir * 0.22;
    // Each frond rises from the crown, folds along its midrib, then droops at the tip.
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.BufferGeometry();
      leaf.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0, 0.72, 0.26, -0.32, 0.79, 0.44, 0, 0.72, 0.26, 0.32, 1.51, -0.26, 0,
      ], 3));
      leaf.setIndex([0, 2, 1, 0, 3, 2, 2, 4, 1, 2, 3, 4]);
      leaf.computeVertexNormals();
      const frond = new THREE.Mesh(leaf, shapes.material(i % 2 ? '#68a77c' : '#90bc77'));
      frond.position.set(dir * 0.44, 2.44, 0);
      frond.rotation.set(0, i * 2 * Math.PI / 7, (i % 3) * 0.17, 'YXZ');
      root.add(frond);
    }
    for (const x of [-0.15, 0.15]) shapes.oval(root, [0.19, 0.23, 0.19], [dir * 0.44 + x, 2.34, 0.14], '#bb8c58');
  } else for (const [x, y, z, radius, color] of [
    [0.02, 2.58, -0.12, 1.04, '#87b489'],
    [-0.56, 2.15, 0.19, 0.72, '#76a47f'],
    [0.54, 2.29, 0.26, 0.74, '#9bc084'],
  ] as const) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), shapes.material(color));
    crown.position.set(x + (leaning ? (y - 1.8) * 0.36 : 0), y, z);
    crown.scale.y = leaning ? 0.91 : 1.1;
    root.add(crown);
  }
  shapes.fuse(root).name = 'tree-' + kind;
  return root;
}

type StreetBuilding = 'cottage' | 'shop' | 'warehouse' | 'barn';

/** Remote buildings share the same lot and are one static mesh apiece. */
export function createTownHouse(shapes: Shapes, color = '#e4c79e', roof = '#c8917a', kind: StreetBuilding = 'cottage') {
  const root = new THREE.Group(), { box } = shapes;
  box(root, [5.3, 2.74, 3], [0, 1.32, 0], color);
  box(root, [5.38, 0.21, 3.08], [0, 0.09, 0], '#c8b49c');
  box(root, [5.52, 0.14, 3.16], [0, 2.64, 0], '#fff0d2');
  box(root, [5.34, 0.083, 3.04], [0, 2.536, 0], '#b2997b');
  const trim = '#fff0d2';
  if (kind === 'shop') {
    box(root, [5.58, 0.21, 3.25], [0, 2.81, 0], roof);
    box(root, [5.18, 0.07, 2.86], [0, 2.94, 0], '#b6bda6');
    for (const x of [-1.51, 1.51]) {
      box(root, [1.73, 1.44, 0.09], [x, 1.18, 1.55], '#729ba4', 'glass');
      box(root, [0.09, 1.46, 0.105], [x, 1.18, 1.59], trim);
      box(root, [1.91, 0.18, 0.19], [x, 0.41, 1.58], roof);
    }
    box(root, [1, 2, 0.12], [0, 1, 1.56], '#648689');
    box(root, [0.8, 1.46, 0.08], [0, 1.15, 1.61], '#b0d5d0', 'glass');
    for (let i = -4; i <= 4; i++) {
      const fabric = i % 2 ? trim : roof;
      box(root, [0.55, 0.09, 0.79], [i * 0.55, 2.16, 1.84], fabric).rotation.x = 0.32;
      box(root, [0.55, 0.2, 0.07], [i * 0.55, 1.96, 2.19], fabric);
    }
  } else {
    const rise = kind === 'barn' ? 1.72 : kind === 'warehouse' ? 0.72 : 0.62;
    const across = kind === 'cottage';
    const half = across ? 1.68 : 2.84, length = across ? 5.66 : 3.4;
    const gable = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(0, rise), new THREE.Vector2(half, 0)]);
    const ridge = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: length - 0.28, bevelEnabled: false }), shapes.material(across ? roof : color));
    ridge.rotation.y = across ? Math.PI / 2 : 0;
    ridge.position.set(across ? -2.69 : 0, 2.68, across ? 0 : -1.56);
    root.add(ridge);
    const span = Math.hypot(half, rise);
    for (const side of [-1, 1]) {
      const slope = box(root, across ? [length, 0.15, span] : [span, 0.15, length],
        [across ? 0 : side * half / 2, 2.73 + rise / 2, across ? side * half / 2 : 0], roof);
      if (across) slope.rotation.x = side * Math.atan2(rise, half);
      else slope.rotation.z = -side * Math.atan2(rise, half);
    }
    box(root, across ? [length, 0.17, 0.21] : [0.22, 0.17, length], [0, 2.74 + rise, 0], roof);
  }
  if (kind === 'barn' || kind === 'warehouse') {
    const farm = kind === 'barn';
    const width = farm ? 2.38 : 3.24;
    box(root, [width + 0.3, 2.31, 0.19], [0, 1.15, 1.57], trim);
    box(root, [width, 2.14, 0.11], [0, 1.07, 1.68], farm ? '#ac5444' : '#607e87');
    if (farm) {
      for (const dir of [-1, 1]) box(root, [3, 0.15, 0.08], [0, 1.08, 1.76], trim).rotation.z = dir * 0.72;
      box(root, [0.09, 2.09, 0.07], [0, 1.07, 1.78], trim);
      box(root, [0.93, 0.81, 0.12], [0, 3.19, 1.58], trim);
      box(root, [0.68, 0.57, 0.14], [0, 3.19, 1.61], '#644f43');
    } else {
      for (let i = 0; i < 5; i++) box(root, [width - 0.13, 0.19, 0.09], [0, 1.12 + 0.215 * i, 1.74], '#92adb2');
      box(root, [width + 0.57, 0.14, 0.65], [0, 2.33, 1.79], roof);
      for (const side of [-1, 1]) box(root, [0.39, 1.48, 0.18], [side * 2.15, 1.48, 1.52], '#98bfbb', 'glass');
    }
  }
  if (kind === 'cottage') {
    box(root, [0.54, 0.91, 0.53], [-1.77, 3.17, -0.51], '#c79976');
    box(root, [0.69, 0.14, 0.67], [-1.77, 3.61, -0.51], trim);
    for (const x of [-1.6, 1.6]) {
      box(root, [1.13, 1.17, 0.14], [x, 1.6, 1.53], '#fff0d2');
      box(root, [0.91, 0.94, 0.07], [x, 1.6, 1.585], '#92b9be', 'glass');
      box(root, [1.26, 0.13, 0.31], [x, 1.04, 1.61], '#f8e4bd');
    }
    box(root, [1.12, 1.92, 0.18], [0, 0.96, 1.56], '#ffebc7');
    box(root, [0.88, 1.77, 0.12], [0, 0.88, 1.62], '#7da6a2');
    box(root, [1.44, 0.13, 0.63], [0, 1.98, 1.74], roof);
    for (const side of [-1, 1]) {
      box(root, [0.072, 1, 0.08], [side * 1.6, 1.6, 1.62], trim);
      box(root, [0.08, 1.02, 0.98], [side * 2.65, 1.46, 0], '#a0c2bf', 'glass');
      box(root, [0.26, 0.13, 1.21], [side * 2.67, 0.95, 0], trim);
      box(root, [1.65, 0.42, 0.44], [side * 1.64, 0.25, 1.88], '#86ab77');
    }
    box(root, [1.32, 0.13, 0.57], [0, 0.1, 1.9], '#e3d3ad');
  }
  shapes.fuse(root).name = 'town-' + kind;
  return root;
}

export function createStation(shapes: Shapes, color: string, roof: string, scale: [number, number, number]) {
  const root = new THREE.Group(), { box } = shapes;
  root.scale.set(...scale);
  // Keep the dial circular when fitting the station to a wide, low lot.
  const dial = scale[1] / scale[0];
  box(root, [5.3, 2.62, 3], [0, 1.27, 0], color);
  box(root, [5.78, 0.17, 3.27], [0, 2.58, 0], '#557d7d');
  // Clerestory, deep eaves and a clock identify the station even without text.
  box(root, [5.87, 0.12, 3.42], [0, 2.72, 0], roof);
  box(root, [4.36, 0.5, 1.5], [0, 2.96, -0.12], '#76989c', 'glass');
  box(root, [4.72, 0.18, 1.88], [0, 3.26, -0.12], roof);
  for (const x of [-1.9, -1, 1, 1.9]) box(root, [0.11, 0.44, 0.12], [x, 2.98, 0.65], '#fff2d8');
  box(root, [1.62 * dial, 1.93, 1.11], [0, 3.08, 1.17], color);
  box(root, [1.93 * dial, 0.17, 1.36], [0, 4.12, 1.17], '#567d80');
  for (const [r, z, tint] of [[0.64, 1.76, '#507584'], [0.53, 1.83, '#fff2d2']] as const) {
    const face = shapes.cylinder(root, r, 0.09, [0, 3.23, z], tint, 20);
    face.rotation.x = Math.PI / 2;
    face.scale.x = dial;
  }
  box(root, [0.095 * dial, 0.46, 0.05], [0, 3.41, 1.89], '#436471');
  box(root, [0.35 * dial, 0.088, 0.05], [0.14 * dial, 3.16, 1.9], '#436471').rotation.z = -0.46;
  box(root, [4.97, 1.1, 0.12], [0, 1.32, 1.5], '#8db4bf');
  box(root, [2.19, 2.1, 0.21], [0, 1.05, 1.58], '#527885');
  for (const side of [-1, 1]) {
    box(root, [0.91, 1.93, 0.12], [side * 0.51, 0.97, 1.655], '#aed4d3', 'glass');
    box(root, [0.12, 2.1, 0.13], [side * 2.22, 1.05, 1.93], '#fff3d7');
  }
  shapes.panel(root, [5.53, 0.18, 0.8], [0, 2.15, 1.8], roof);
  box(root, [5.5, 0.074, 0.8], [0, 2.03, 1.8], '#fff0cf');
  shapes.fuse(root).name = 'station-clock';
  return root;
}

export function createStreetLamp(shapes: Shapes) {
  const root = new THREE.Group();
  shapes.cylinder(root, 0.089, 3.02, [0, 1.48, 0], '#657f7c', 8);
  shapes.cylinder(root, 0.19, 0.42, [0, 0.2, 0], '#66817e', 8);
  shapes.box(root, [0.14, 0.14, 0.86], [0, 2.99, 0.32], '#657f7c');
  shapes.cylinder(root, 0.35, 0.14, [0, 2.87, 0.74], '#668587', 10);
  shapes.cylinder(root, 0.27, 0.16, [0, 2.75, 0.74], '#fff1c8', 10);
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
