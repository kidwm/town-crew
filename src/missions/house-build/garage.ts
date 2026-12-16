import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { ROOF_COLORS } from './domain/house.ts';
import type { HouseState } from './domain/house.ts';
import { HOUSE_PALETTES } from './domain/round.ts';
import { GARAGE, PAVERS, garageBuild, paverProgress } from './domain/arrival.ts';

// Reuse the same petal geometry for all six flowers, with a separate centre.
function createFlower(shapes: Shapes) {
  const flower = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const angle = i * 2 * Math.PI / 5;
    shapes.oval(flower, [0.07, 0.105, 0.055], [0.09 * Math.sin(angle), 0.09 * Math.cos(angle), 0], '#ffffff').rotation.z = -angle;
  }
  shapes.fuse(flower).name = 'petals';
  shapes.oval(flower, [0.073, 0.073, 0.047], [0, 0, 0.046], '#ffcd52');
  flower.rotation.x = -0.63;
  return flower;
}

export function createGarage(shapes: Shapes, parent: THREE.Group) {
  const { box, material } = shapes, root = new THREE.Group(); root.name = 'house-garage';
  root.position.set(GARAGE.x, 0, GARAGE.z); parent.add(root);
  const gravel = box(root, [GARAGE.width, 0.08, GARAGE.depth], [0, -0.015, 0], '#b0a285');
  const slab = box(root, [GARAGE.width, GARAGE.floor, GARAGE.depth], [0, GARAGE.floor / 2, 0], '#c5cdbf');
  const walls = [new THREE.Group(), new THREE.Group()];
  const tinted: THREE.Mesh[] = [], trims: THREE.Mesh[] = [];
  walls.forEach(wall => { wall.position.y = GARAGE.floor; root.add(wall); });
  tinted.push(box(walls[0], [0.16, 2.08, GARAGE.depth], [-1.87, 1.04, 0], '#ead0a4'));
  tinted.push(box(walls[1], [GARAGE.width - 0.2, 2.08, 0.16], [0, 1.04, -1.87], '#ead0a4'));
  // The house-facing side has a low wall and pillars, keeping passengers
  // visible while preserving a clear, covered single-car bay.
  tinted.push(box(walls[1], [0.16, 0.55, GARAGE.depth], [1.87, 0.275, 0], '#ead0a4'));
  for (const x of [-1.87, 1.87]) for (const z of [-1.87, 1.87]) trims.push(box(walls[x < 0 ? 0 : 1], [0.18, 2.08, 0.18], [x, 1.04, z], '#fff0d2'));
  for (const x of [-1.87, 1.87]) {
    const wall = walls[x < 0 ? 0 : 1];
    trims.push(shapes.panel(wall, [0.29, 0.29, 0.28], [x, 0.145, 1.87], '#fff0d2'));
    trims.push(shapes.panel(wall, [0.29, 0.16, 0.28], [x, 1.99, 1.87], '#fff0d2'));
  }
  const roof = new THREE.Group(); root.add(roof);
  const lid = shapes.panel(roof, [4.16, 0.16, 4.06], [0, GARAGE.height - 0.08, 0], ROOF_COLORS[0]);
  trims.push(box(roof, [4.18, 0.1, 0.1], [0, GARAGE.height - 0.14, 2.04], '#fff0d2'));
  const apron = box(parent, [4, 0.035, 3], [GARAGE.x, -0.01, 3.55], '#d5cbb2');
  apron.name = 'house-driveway';
  const width = 11.6 / PAVERS;
  const path = Array.from({ length: PAVERS }, (_, i) => {
    const tile = shapes.panel(parent, [width - 0.023, 0.12, 0.82], [-7.6 + (i + 0.5) * width, -0.025, 2.75], '#e9ddbe', 0.025, 'matte');
    tile.name = `house-paver-${i}`;
    return tile;
  });
  const flower = createFlower(shapes);
  const planters = [1.85, 3.17].map((x, i) => {
    const pot = new THREE.Group();
    pot.name = `house-planter-${i}`; pot.position.set(x, -0.09, 2.05); parent.add(pot);
    shapes.panel(pot, [1.14, 0.25, 0.42], [0, 0.13, 0], '#bb7957');
    shapes.panel(pot, [1.24, 0.09, 0.49], [0, 0.28, 0], '#df9e72');
    const offsets = [-0.39, 0, 0.39];
    for (const dx of offsets) shapes.oval(pot, [0.22, 0.13, 0.2], [dx, 0.34, 0], dx ? '#649258' : '#7eac62');
    shapes.fuse(pot);
    const flowers = offsets.map(dx => {
      const bloom = flower.clone();
      bloom.position.set(dx, dx ? 0.48 : 0.55, 0.035);
      pot.add(bloom);
      return bloom;
    });
    return { pot, flowers };
  });
  // Outside the family's sightline in both the standard and mirrored yards.
  const mailbox = new THREE.Group();
  mailbox.name = 'house-mailbox'; mailbox.position.set(5.02, -0.09, 3.26); parent.add(mailbox);
  box(mailbox, [0.12, 0.87, 0.12], [0, 0.435, 0], '#ac8e69');
  const letterBox = shapes.panel(mailbox, [0.57, 0.44, 0.44], [0, 0.98, 0], '#ce7154', 0.08);
  box(mailbox, [0.35, 0.07, 0.04], [0, 1.02, 0.22], '#fff1d4');
  let appearance = '';
  return { update(s: HouseState) {
    const build = garageBuild(s), key = `${s.round.palette}/${s.color}`;
    if (appearance !== key) {
      appearance = key;
      const palette = HOUSE_PALETTES[s.round.palette];
      tinted.forEach(mesh => { mesh.material = material(palette.lower); });
      trims.forEach(mesh => { mesh.material = material(palette.trim); });
      lid.material = material(ROOF_COLORS[s.color]);
      letterBox.material = material(palette.door, 'paint');
      for (const { flowers } of planters) flowers.forEach((bloom, i) => {
        const petals = bloom.getObjectByName('petals') as THREE.Mesh;
        petals.material = material(i === 1 ? '#fff4d6' : palette.flower);
      });
    }
    gravel.visible = build.gravel > 0; gravel.scale.z = Math.max(0.001, build.gravel);
    slab.visible = build.slab > 0; slab.scale.z = Math.max(0.001, build.slab);
    walls.forEach((wall, i) => { wall.visible = build.walls[i] > 0; wall.scale.y = Math.max(0.001, build.walls[i]); });
    roof.visible = build.roof > 0; roof.position.y = (1 - build.roof) * 0.6;
    apron.visible = build.driveway > 0;
    apron.scale.z = Math.max(0.001, build.driveway);
    apron.position.z = 2.05 + build.driveway * 1.5;
    path.forEach((tile, i) => {
      const amount = paverProgress(build.path, i);
      tile.visible = amount > 0;
      tile.position.y = -0.025 - (1 - amount) * 0.13;
    });
    planters.forEach(({ pot, flowers }, i) => {
      pot.visible = build.planters[i] > 0;
      pot.scale.setScalar(build.planters[i]);
      flowers.forEach(bloom => {
        bloom.visible = build.blooms[i] > 0;
        bloom.scale.setScalar(build.blooms[i]);
      });
    });
    mailbox.visible = build.mailbox > 0;
    mailbox.scale.setScalar(build.mailbox);
  } };
}
