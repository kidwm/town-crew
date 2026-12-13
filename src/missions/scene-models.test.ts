import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShapes } from '../runtime/geometry.ts';
import { createCar } from '../runtime/car.ts';
import { createCoastalBoat, SHIP_COLORS } from '../runtime/boats.ts';
import { createTownHouse, createTownTree, createStation } from '../runtime/town-scenery.ts';
import { createBale } from './farm-harvest/vehicles.ts';
import { createHouseParts } from './house-build/house-model.ts';
import { createHouse, ROOF_COLORS } from './house-build/domain/house.ts';
import { DEFAULT_ROUND, ROOF_TYPES } from './house-build/domain/round.ts';
import { createDumpTruck } from '../runtime/dump-truck.ts';
import { createDump } from './house-build/vehicles.ts';
import { createRecyclingTruck } from './sanitation/vehicles.ts';

test('fixed wheel arches clear the tyres and adjacent tandem axles', () => {
  const shapes = createShapes(), chassis = new THREE.Group();
  for (const r of [0.43, 0.46, 0.48]) {
    const arch = shapes.fender(chassis, 0.4, 1, r, 0.43, '#465f69');
    const positions = arch.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      assert.ok(Math.hypot(positions.getX(i), positions.getY(i)) > r);
    }
    if (r === 0.46) {
      const rear = shapes.fender(chassis, 1.5, 1, r, 0.43, '#465f69');
      assert.ok(new THREE.Box3().setFromObject(arch).max.x < new THREE.Box3().setFromObject(rear).min.x);
    }
  }
});

test('the raised hood follows rescue car paint and disappears on normal traffic', () => {
  const shapes = createShapes(), car = createCar(shapes);
  const dent = car.root.getObjectByName('bent-hood');
  assert.ok(dent && !dent.visible);
  for (const color of ['#dc8464', '#7aaaba']) {
    car.pose(color, 0, 0, true, true);
    assert.ok(dent.visible);
    assert.ok(dent.children.some(m => m instanceof THREE.Mesh && m.material === shapes.material(color, 'paint')));
    car.pose(color, 0, 0, false, false);
    assert.equal(dent.visible, false);
  }
});

test('roof details follow only the selected solid piece and repaint with it', () => {
  const shapes = createShapes(), house = createHouseParts(shapes, new THREE.Group());
  const roof = house.parts.at(-1)!, ghost = house.ghosts.at(-1)!;
  for (const kind of ROOF_TYPES) {
    const state = createHouse('complete', { ...DEFAULT_ROUND, roof: kind });
    const selected = roof.getObjectByName('roof-' + kind);
    assert.ok(selected);
    assert.ok(selected.getObjectByName('roof-trim-' + kind));
    assert.equal(ghost.getObjectByName('roof-trim-' + kind), undefined);
    const colors = new Set<number>();
    for (const [color, tint] of ROOF_COLORS.entries()) {
      state.color = color;
      house.update(state);
      for (const type of ROOF_TYPES) {
        for (const part of [roof, ghost]) assert.equal(part.getObjectByName('roof-' + type)?.visible, type === kind);
      }
      const outline = selected.getObjectByName('roof-seams-' + kind);
      if (kind !== 'flat') {
        assert.ok(outline instanceof THREE.Mesh);
        assert.ok(outline.material.color.getHSL({}).l < new THREE.Color(tint).getHSL({ h: 0, s: 0, l: 0 }).l);
        colors.add(outline.material.color.getHex());
      }
    }
    assert.equal(colors.size, kind === 'flat' ? 0 : ROOF_COLORS.length);
  }
});

test('scenery and straw stay batched and deck fittings are independent of hull paint', () => {
  const shapes = createShapes();
  const objects = [
    ...(['cottage', 'shop', 'warehouse', 'barn'] as const).map(k => createTownHouse(shapes, undefined, undefined, k)),
    ...(['broadleaf', 'pine', 'palm'] as const).map(k => createTownTree(shapes, false, k)),
    createStation(shapes, '#f1dfbd', '#9ab5ae', [1.25, 0.72, 0.85]), createBale(shapes),
  ];
  for (const root of objects) {
    assert.equal(root.children.length, 1);
    const solid = root.children[0];
    assert.ok(solid instanceof THREE.Mesh);
    for (const attr of ['position', 'normal', 'color']) assert.ok(solid.geometry.attributes[attr].array.every(Number.isFinite));
  }
  for (const cabin of ['aft', 'bow', 'none'] as const) {
    const boat = createCoastalBoat(shapes, cabin);
    const fittings = boat.root.getObjectByName('deck-fittings');
    assert.ok(fittings instanceof THREE.Mesh);
    const finish = fittings.material;
    for (const [i, tint] of SHIP_COLORS.entries()) {
      boat.color(i);
      assert.equal(boat.hull.material, shapes.material(tint));
      assert.equal(fittings.material, finish);
    }
  }
});

test('the top of both folded lips stays at least 90% flat on each dump bed', () => {
  const shapes = createShapes();
  for (const { bed, cargo } of [createDumpTruck(shapes), createDumpTruck(shapes, true), createDump(shapes)]) {
    const shell = bed.getObjectByName('folded-dump-bed');
    assert.ok(shell instanceof THREE.Mesh);
    const pos = shell.geometry.attributes.position;
    shell.geometry.computeBoundingBox();
    const top = shell.geometry.boundingBox.max.y;
    for (const side of [-1, 1]) {
      const rim = [];
      for (let i = 0; i < pos.count; i++) {
        if (pos.getZ(i) * side > 0 && Math.abs(top - pos.getY(i)) < 1e-5) rim.push(pos.getZ(i));
      }
      assert.ok(Math.max(...rim) - Math.min(...rim) >= 0.21 * 0.9);
    }
    assert.equal(cargo.parent, bed);
    assert.ok(cargo !== shell);
  }
});

test('recycling cab, fenders and four boards keep their palette when the side opens', () => {
  const shapes = createShapes(), truck = createRecyclingTruck(shapes, 0);
  const painted = (color: string) => {
    const meshes: THREE.Mesh[] = [];
    truck.root.traverse(obj => {
      if (obj instanceof THREE.Mesh && obj.material === shapes.material(color, 'paint')) meshes.push(obj);
    });
    return meshes;
  };
  assert.equal(painted('#719d8c').length, 7);
  truck.repaint(1);
  truck.pose(1);
  assert.equal(painted('#719d8c').length, 0);
  const panels = painted('#789faa');
  assert.equal(panels.length, 7);
  assert.equal(panels.filter(mesh => mesh.parent!.rotation.x > 1).length, 1);
});
