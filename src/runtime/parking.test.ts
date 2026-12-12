import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createParkingBay, directParking, parkingGrip } from './parking.ts';

test('a stop only flashes on a live handoff, never on restore or a change of choice', () => {
  const { mesh, update } = createParkingBay(new THREE.Group(), 'bay', 6, 3, 0, 0, 0);
  const uniforms = mesh.material.uniforms;
  update(0, 'parked');
  assert.equal(mesh.visible, false);
  update(1, 'ready');
  update(2, 'parked');
  assert.equal(mesh.visible, false);
  update(3, 'dragging');
  update(4, 'aligned');
  update(5, 'ready');
  assert.ok(mesh.visible && !uniforms.aligned.value);
  update(6, 'dragging');
  update(7, 'parked');
  assert.ok(mesh.visible && uniforms.aligned.value && uniforms.fade.value === 1);
  update(7.3, 'parked');
  assert.ok(uniforms.fade.value > 0 && uniforms.fade.value < 1);
  update(7.5, 'parked');
  assert.equal(mesh.visible, false);
  update(8, directParking(true, 'ready'));
  update(8.1, directParking(true, 'working'));
  assert.ok(mesh.visible && uniforms.aligned.value);
  update(8.2, undefined);
  assert.equal(mesh.visible, false);
  update(8.3, directParking(true, 'working'));
  assert.equal(mesh.visible, false);
});

test('short parking demonstrations extend from the same destination in either direction', () => {
  const to = { x: 120, y: 80 };
  assert.deepEqual(parkingGrip({ x: 123, y: 84 }, to), { x: 132, y: 96 });
  assert.deepEqual(parkingGrip({ x: 117, y: 76 }, to), { x: 108, y: 64 });
  assert.equal(parkingGrip(to, to), to);
});
