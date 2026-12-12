import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShapes } from '../runtime/geometry.ts';
import { createDumpTruck } from '../runtime/dump-truck.ts';
import { createDump } from './house-build/vehicles.ts';
import { createRecyclingTruck } from './sanitation/vehicles.ts';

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
