import { addGround } from '../../runtime/daylight.ts';
import * as THREE from 'three';
import { motionPreference } from '../../runtime/motion.ts';
import type { Shapes } from '../../runtime/geometry.ts';
import { createTownHouse, createTownTree } from '../../runtime/town-scenery.ts';
import { createResident } from '../../runtime/resident.ts';
import { createCat, createDog } from '../../runtime/pets.ts';
import { type FarmState, rows } from './domain/farm.ts';
import { crop, depth, road } from './domain/site.ts';

export function createField(site: THREE.Group, shapes: Shapes, owned: THREE.InstancedMesh[]) {
  const reduced = motionPreference();
  const { box, cylinder, material } = shapes;
  addGround(site, 240, -0.08, '#b0cc8d');
  box(site, [220, 0.08, 3.8], [0, -0.047, road], '#e8cd9e');
  for (const z of [-1, 1]) {
    box(site, [220, 0.04, 0.33], [0, -0.022, road + z], '#ddbf8e');
    box(site, [220, 0.05, 0.17], [0, -0.04, road + z * 1.82], '#f2d9ab');
  }
  box(site, [22.8, 0.08, 10.65], [0, -0.044, -1.68], '#d3ac75');
  box(site, [22.5, 0.08, 10.34], [0, -0.04, -1.68], '#e2bc81');
  const house = createTownHouse(shapes, '#e0a177', '#a95641', 'barn');
  house.scale.setScalar(0.56);
  house.position.set(-7.9, 0, -9.28);
  site.add(house);
  // Irrigation runs behind the fence, outside both turning headlands.
  const farmstead = new THREE.Group(); site.add(farmstead);
  box(farmstead, [13.3, 0.086, 0.81], [4.46, -0.043, -8.67], '#7dbbb4');
  for (const z of [-9.08, -8.26]) box(farmstead, [13.4, 0.133, 0.129], [4.43, 0.022, z], '#d3b677');
  for (let i = -2; i <= 2; i++) box(farmstead, [0.31, 0.104, 1.28], [i * 0.34, 0.133, -8.67], '#c19561');
  cylinder(farmstead, 0.721, 2.37, [-5.41, 1.15, -9.19], '#bdc3ae', 12);
  for (const y of [0.32, 1.69, 2.33]) cylinder(farmstead, 0.76, 0.109, [-5.41, y, -9.19], '#849d96', 12);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.74, 12), material('#bc7356'));
  cap.position.set(-5.41, 2.744, -9.19);
  farmstead.add(cap);
  shapes.fuse(farmstead);
  for (
    const [x, z, scale] of [
      [-11, -9, 0.8],
      [-4.13, -10.44, 0.55],
      [5.2, -10, 0.78],
      [8, -9.6, 0.6],
      [11, -10, 0.87],
      [-13, 10, 0.72],
      [12, 10, 0.6],
      [8, 11, 0.53],
      [-9, 11, 0.42],
    ]
  ) {
    const tree = createTownTree(shapes, x > 0);
    tree.scale.setScalar(scale);
    tree.position.set(x, 0, z);
    site.add(tree);
  }
  for (const side of [-1, 1]) {
    for (const k of [0, 1, 2, 3, 4]) box(site, [0.18, 0.75, 0.19], [side * (5.5 + k * 1.45), 0.35, -7.6], '#bb8155');
    for (const y of [0.22, 0.49]) box(site, [5.9, 0.12, 0.17], [side * 8.4, y, -7.53], '#f1cf96');
  }
  // Beyond the two headlands, portrait views reveal the irrigation pond
  // and orchard. Nothing on the approach or on the road is interactive.
  for (const z of [-16.7, 15.3]) {
    const bank = cylinder(site, 1, 0.09, [z < 0 ? 2 : -3, -0.111, z], '#e0ce95', 18);
    bank.scale.set(8, 1, 3.4);
    const pond = cylinder(site, 1, 0.1, [bank.position.x, -0.094, z], '#91c6be', 18);
    pond.scale.set(7.58, 1, 3.07);
    if (z > 0) {
      pond.rotation.y = bank.rotation.y = -0.155;
      const inlet = cylinder(site, 1, 0.1, [0.1, -0.095, z + 1.36], '#91c6be', 15);
      inlet.scale.set(3.1, 1, 2.32);
    }
    for (let i = 0; i < 5; i++) {
      const ripple = cylinder(site, 0.4, 0.04, [bank.position.x + i * 1.75 - 3.7, -0.034, z + Math.sin(4 * i)], '#c3ded1', 10);
      ripple.scale.z = 0.14;
    }
    for (const x of [-11, -7, 6, 10]) {
      const tree = createTownTree(shapes, x > 0);
      tree.scale.setScalar(0.77);
      tree.position.set(x, 0, z * 1.34 + Math.sin(x));
      site.add(tree);
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = Math.cos(i * 13.1) * 11.3, z = 9.1 + Math.sin(i * 7.7) * 0.82;
    for (const side of [-1, 1]) {
      const bloom = cylinder(site, 0.14, 0.16, [x + side * 0.13, 0.04, z + side * 0.16], i % 2 ? '#f4e2aa' : '#d8956d', 6);
      bloom.rotation.z = side * 0.2;
    }
  }
  const farmer = createResident(shapes, 0, '#618e94');
  farmer.root.position.set(0.6, 0, -7.68);
  farmer.root.scale.setScalar(1.58);
  site.add(farmer.root);
  const hat = new THREE.Group();
  hat.position.set(0, 0.15, 0);
  hat.rotation.x = -0.46;
  farmer.pivot.add(hat);
  cylinder(hat, 0.38, 0.06, [0, 0, 0], '#efba56');
  cylinder(hat, 0.23, 0.19, [0, 0.1, 0], '#f8cf68');
  cylinder(hat, 0.24, 0.06, [0, 0.06, 0], '#b76340');
  const pets = { cat: createCat(shapes), dog: createDog(shapes) };
  for (const pet of Object.values(pets)) {
    site.add(pet.root);
    pet.root.position.set(-0.95, 0, -7.7);
    pet.root.scale.setScalar(pet === pets.cat ? 1.1 : 1.22);
  }

  // One draw per colour, independent of how many stalks are standing.
  const matrix = new THREE.Object3D();
  const wind = new THREE.Group();
  wind.name = 'standing-rice';
  wind.matrixAutoUpdate = false;
  site.add(wind);
  function batch(color: string, size: number, shape: THREE.BufferGeometry, parent = wind) {
    const mesh = new THREE.InstancedMesh(shape, material(color), size);
    owned.push(mesh);
    parent.add(mesh);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return (x: number, y: number, z: number, sx: number, sy: number, sz: number, a = 0, b = 0) => {
      matrix.position.set(x, y, z);
      matrix.scale.set(sx, sy, sz);
      matrix.rotation.set(0, b, a);
      matrix.updateMatrix();
      mesh.setMatrixAt(mesh.count++, matrix.matrix);
    };
  }
  const tuft = new THREE.ConeGeometry(0.5, 1, 4);
  const leaf = batch('#a4a849', 2400, tuft), stem = batch('#c39b39', 1300, new THREE.BoxGeometry());
  // Smooth the light across each ear so the field reads as clumps at a distance.
  const grain = new THREE.IcosahedronGeometry(0.5);
  grain.setAttribute('normal', grain.attributes.position.clone());
  grain.normalizeNormals();
  const head = [batch('#e7ae47', 2000, grain), batch('#f5c663', 2000, grain)];
  const straw = batch('#ffdc86', 2600, new THREE.BoxGeometry(), site);
  const stalks = rows.flatMap((row) => {
    const z = depth(row);
    box(site, [9.75, 0.05, 3.77], [0, -0.011, z], '#b98151');
    const furrows = new THREE.Group(); site.add(furrows);
    for (let i = -4; i <= 4; i++) {
      box(furrows, [9.41, 0.011, 0.076], [0, 0.017, z + i * 0.352], i % 2 ? '#a9774d' : '#c89154');
    }
    shapes.fuse(furrows);
    for (const edge of [-1, 1]) box(site, [9.75, 0.062, 0.112], [0, 0.012, z + edge * 1.855], '#c8955e');
    return Array.from({ length: 44 * 11 }, (_, i) => ({
      row,
      i,
      x: (Math.floor(i / 11) - 21.5) * 0.208 + 0.066 * Math.sin(i * 17),
      z: z + (i % 11 - 5) * 0.32 + 0.098 * Math.cos(i * 37),
      y: 0.98 + 0.067 * Math.sin(i * 53) + 0.061 * Math.cos(Math.floor(i / 11) * 0.56),
      b: Math.cos(i * 65) * 2.9,
    }));
  });
  let prior = '';
  return (s: FarmState, time: number) => {
    const idle = reduced.matches ? 0 : time;
    pets.cat.root.visible = s.round.pet === 'cat';
    pets.dog.root.visible = !pets.cat.root.visible;
    const waving = ['dispatch', 'depart', 'complete'].includes(s.phase);
    if (pets.cat.root.visible) pets.cat.react(idle, 0.45, waving);
    else pets.dog.react(idle, 0.51, waving);
    farmer.look(idle, 1, -0.13, waving);
    farmer.arm.rotation.z = waving ? 2.37 + 0.46 * Math.sin(idle * 5.5) : 0.22;
    // Shear once about soil height, including the ears and leaves. No per-frame
    // rebuild of 968 plants. Cut straw stays on the ground.
    const breeze = 0.116 * Math.sin(idle * 2.14) + 0.061 * Math.sin(idle * 3.65);
    wind.matrix.makeShear(0, 0, breeze, Math.sin(idle * 1.55) * 0.047, 0, 0);
    wind.matrixWorldNeedsUpdate = true;
    const crops = { near: crop(s, 'near'), far: crop(s, 'far') };
    const key = rows.map((r) => [crops[r].direction, crops[r].cut, crops[r].tail, crops[r].sweep, crops[r].picked].join(',')).join('/');
    if (prior === key) return;
    prior = key;
    for (const mesh of owned) mesh.count = 0;
    for (const { row, i, x, y, z, b } of stalks) {
      const c = crops[row], standing = c.direction * x > c.cut;
      if (standing || i % 3 !== 0) stem(x, standing ? y / 2 : 0.075, z, 0.047, standing ? y : 0.107, 0.047);
      if (standing) {
        for (const side of [-1, 1]) leaf(x + side * 0.085, 0.42, z, 0.116, 0.8, 0.065, side * -0.39, b);
        const tone = Math.cos(x * 2.5 + z) + Math.sin(z * 3.1 - x) > 0 ? 1 : 0;
        for (let k = 0; k < 2; k++) {
          const reach = 0.128 * k;
          head[tone](
            x + reach * Math.cos(b),
            y + 0.026 - 0.097 * k,
            z - reach * Math.sin(b),
            0.169,
            0.238,
            0.164,
            1.2 - k * 0.65,
            b,
          );
        }
      } else if (c.direction * x <= c.tail && c.sweep * x > c.picked) {
        for (let j = 0; j < 2; j++) {
          straw(
            x,
            0.145 + 0.175 * (1 - Math.abs(i % 11 - 5) / 5) + j * 0.045 + b * 0.014,
            depth(row) + (i % 11 - 5) * 0.122 + 0.074 * b + 0.084 * Math.sin(x * 1.5),
            0.44,
            0.087,
            0.105,
            b * 0.05,
            b * 0.16 + j * 0.18,
          );
        }
      }
    }
    for (const mesh of owned) mesh.instanceMatrix.needsUpdate = true;
  };
}
