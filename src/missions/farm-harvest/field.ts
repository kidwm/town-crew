import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { createTownHouse, createTownTree } from '../../runtime/town-scenery.ts';
import { createResident } from '../../runtime/resident.ts';
import { createCat, createDog } from '../../runtime/pets.ts';
import { type FarmState, rows } from './domain/farm.ts';
import { crop, depth, road } from './domain/site.ts';

/** The truck stops at x=0. Its chassis is centred 0.85 units towards the cab. */
export function createGrainBay(site: THREE.Group, { box }: Shapes) {
  const bay = new THREE.Group();
  bay.name = 'grain-parking-bay';
  bay.position.set(-0.85, 0, road);
  site.add(bay);
  // Keep both layers of paint just above the wheel tracks and below the truck.
  const pitch = 0.52;
  for (const side of [-1, 1]) {
    for (const alongRoad of [true, false]) {
      const count = alongRoad ? 10 : 6;
      const offset = side * (alongRoad ? 3 : 5) * pitch;
      const stripe = (at: number, length: number, width: number, y: number, color: string) => {
        const size = alongRoad ? [length, 0.006, width] : [width, 0.006, length];
        const pos = alongRoad ? [at, y, offset] : [offset, y, at];
        box(bay, size, pos, color).castShadow = false;
      };
      stripe(0, count * pitch + 0.2, 0.2, 0.004, '#998659');
      for (let i = 0; i < count; i++) stripe((i + 0.5 - count / 2) * pitch, 0.34, 0.12, 0.012, '#fff9df');
    }
  }
  return bay;
}

export function createField(site: THREE.Group, shapes: Shapes, owned: THREE.InstancedMesh[]) {
  const { box, cylinder, material } = shapes;
  box(site, [240, 0.2, 240], [0, -0.18, 0], '#b0cc8d');
  box(site, [220, 0.08, 3.8], [0, -0.047, road], '#e8cd9e');
  for (const z of [-1, 1]) {
    box(site, [220, 0.04, 0.33], [0, -0.022, road + z], '#ddbf8e');
    box(site, [220, 0.05, 0.17], [0, -0.04, road + z * 1.82], '#f2d9ab');
  }
  box(site, [22.8, 0.08, 10.65], [0, -0.044, -1.68], '#d3ac75');
  box(site, [22.5, 0.08, 10.34], [0, -0.04, -1.68], '#e2bc81');
  const house = createTownHouse(shapes, '#f1dcb1', '#b45d48');
  house.scale.setScalar(0.61);
  house.position.set(-7.9, 0, -9.7);
  site.add(house);
  for (
    const [x, z, scale] of [
      [-11, -9, 0.8],
      [-5.3, -10, 0.6],
      [5.2, -10, 0.78],
      [8, -9.6, 0.6],
      [11, -10, 0.87],
      [-13, 10, 0.72],
      [12, 10, 0.6],
      [8, 11, 0.53],
      [-9, 11, 0.42],
    ]
  ) {
    const tree = createTownTree(shapes);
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
    for (let i = 0; i < 5; i++) {
      const ripple = cylinder(site, 0.4, 0.04, [bank.position.x + i * 1.75 - 3.7, -0.034, z + Math.sin(4 * i)], '#c3ded1', 10);
      ripple.scale.z = 0.14;
    }
    for (const x of [-11, -7, 6, 10]) {
      const tree = createTownTree(shapes);
      tree.scale.setScalar(0.77);
      tree.position.set(x, 0, z * 1.34 + Math.sin(x));
      site.add(tree);
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.cos(i * 13.1) * 11.3, z = 9.1 + Math.sin(i * 7.7) * 0.82;
    for (const side of [-1, 1]) {
      const bloom = cylinder(site, 0.14, 0.16, [x + side * 0.13, 0.04, z + side * 0.16], i % 2 ? '#fff3bf' : '#d9825d', 6);
      bloom.rotation.z = side * 0.2;
    }
  }
  const farmer = createResident(shapes, 0, '#618e94');
  farmer.root.position.set(0.6, 0, -7.68);
  farmer.root.scale.setScalar(1.58);
  site.add(farmer.root);
  const hat = new THREE.Group();
  hat.position.set(0, 1.13, 0);
  hat.rotation.x = -0.46;
  farmer.root.add(hat);
  cylinder(hat, 0.38, 0.06, [0, 0, 0], '#efba56');
  cylinder(hat, 0.23, 0.19, [0, 0.1, 0], '#f8cf68');
  cylinder(hat, 0.24, 0.06, [0, 0.06, 0], '#b76340');
  box(farmer.root, [0.11, 0.42, 0.13], [-0.19, 0.58, 0], '#e6b594');
  for (const side of [-1, 1]) box(farmer.root, [0.034, 0.046, 0.025], [side * 0.071, 0.99, 0.17], '#644e41');
  const pets = { cat: createCat(shapes), dog: createDog(shapes) };
  for (const pet of Object.values(pets)) {
    site.add(pet.root);
    pet.root.position.set(-0.95, 0, -7.7);
    pet.root.scale.setScalar(1.15);
  }

  // One draw per colour, independent of how many stalks are standing.
  const matrix = new THREE.Object3D();
  function batch(color: string, size: number, shape: THREE.BufferGeometry) {
    const mesh = new THREE.InstancedMesh(shape, material(color), size);
    owned.push(mesh);
    site.add(mesh);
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
  const head = [batch('#f3b537', 3400, new THREE.IcosahedronGeometry(0.5)), batch('#ffdb62', 3400, new THREE.IcosahedronGeometry(0.5))];
  const straw = batch('#ffdc86', 2600, new THREE.BoxGeometry());
  const stalks = rows.flatMap((row) => {
    const z = depth(row);
    box(site, [9.75, 0.05, 3.77], [0, -0.011, z], '#b98151');
    for (let k = 0; k < 11; k++) box(site, [9.6, 0.05, 0.14], [0, 0, z + (k - 5) * 0.33], '#c9975c');
    return Array.from({ length: 44 * 11 }, (_, i) => ({
      row,
      i,
      x: (Math.floor(i / 11) - 21.5) * 0.208 + 0.032 * Math.sin(i * 17),
      z: z + (i % 11 - 5) * 0.32 + 0.065 * Math.cos(i * 44),
      y: 0.99 + 0.12 * Math.sin(i * 53),
      b: Math.cos(i * 65) * 2.9,
    }));
  });
  let prior = '';
  return (s: FarmState, time: number) => {
    pets.cat.root.visible = s.round.pet === 'cat';
    pets.dog.root.visible = !pets.cat.root.visible;
    pets[s.round.pet].tail.rotation.z = Math.sin(time * 6) * 0.43;
    const waving = ['dispatch', 'depart', 'complete'].includes(s.phase);
    farmer.arm.position.y = waving ? 0.85 : 0.6;
    farmer.arm.rotation.z = waving ? -0.68 + 0.49 * Math.sin(time * 6) : 0.28;
    const crops = { near: crop(s, 'near'), far: crop(s, 'far') };
    const key = rows.map((r) => [crops[r].direction, crops[r].cut, crops[r].tail, crops[r].sweep, crops[r].picked].join(',')).join('/');
    if (prior === key) return;
    prior = key;
    for (const mesh of owned) mesh.count = 0;
    for (const { row, i, x, y, z, b } of stalks) {
      const c = crops[row], standing = c.direction * x > c.cut;
      stem(x, standing ? y / 2 : 0.11, z, 0.047, standing ? y : 0.18, 0.047);
      if (standing) {
        for (const side of [-1, 1]) leaf(x + side * 0.085, 0.42, z, 0.116, 0.8, 0.065, side * -0.39, b);
        for (let k = 0; k < 4; k++) {
          const reach = 0.065 * k;
          head[(i + k) % 2](
            x + reach * Math.cos(b),
            y + 0.026 - 0.033 * k * k,
            z - reach * Math.sin(b),
            0.114,
            0.185,
            0.116,
            1.23 - k * 0.41,
            b,
          );
        }
      } else if (c.direction * x <= c.tail && c.sweep * x > c.picked) {
        for (let j = 0; j < 2; j++) {
          straw(
            x,
            0.21 + 0.21 * (1 - Math.abs(i % 11 - 5) / 5) + j * 0.045,
            depth(row) + (i % 11 - 5) * 0.122 + 0.09 * b,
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
