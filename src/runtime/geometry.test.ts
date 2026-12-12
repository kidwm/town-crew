import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShapes } from './geometry.ts';

test('finishes and wheel buffers are shared per scene, with independent rolling pivots', () => {
  const shapes = createShapes(), root = new THREE.Group();
  const finish = (kind: 'matte' | 'paint' | 'rubber' | 'glass') => shapes.material('#7799aa', kind);
  assert.equal(finish('paint'), finish('paint'));
  assert.ok(finish('glass').roughness < finish('paint').roughness);
  assert.ok(finish('paint').roughness < finish('matte').roughness);
  assert.ok(finish('matte').roughness < finish('rubber').roughness);
  const l = shapes.wheel(root, 0, -1), r = shapes.wheel(root, 0, 1);
  const wheel = (pivot: THREE.Group) => (pivot.children[0] as THREE.Mesh).geometry;
  assert.equal(wheel(l), wheel(r));
  assert.notEqual(wheel(l), wheel(shapes.wheel(root, 1, 1, 0.3)));
  assert.notEqual(wheel(l), wheel(createShapes().wheel(root, 0, 1)));
  l.rotation.z = 1.6;
  assert.equal(r.rotation.z, 0);
});

test('rigid batching preserves shape, normals and linear colours under a movable parent', () => {
  const shapes = createShapes(), root = new THREE.Group();
  root.position.set(2, 3, -1);
  root.rotation.z = 0.38;
  const panel = shapes.panel(root, [3, 1, 2], [-1, 2, 1], '#834500');
  panel.rotation.y = 0.2;
  const oval = shapes.oval(root, [1.5, 0.6, 2.3], [3, 1, -1], '#d8ab77');
  const before = new THREE.Box3().setFromObject(root, true);
  const batch = shapes.fuse(root, 'paint');
  const after = new THREE.Box3().setFromObject(root, true);
  assert.ok(before.min.distanceTo(after.min) < 1e-5 && before.max.distanceTo(after.max) < 1e-5);
  assert.deepEqual(root.children, [batch]);
  const { color, normal } = batch.geometry.attributes;
  const n = new THREE.Vector3();
  for (let i = 0; i < normal.count; i++) {
    assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-5);
    const part = i < panel.geometry.attributes.position.count ? panel : oval;
    assert.ok(n.fromBufferAttribute(color, i).distanceTo(new THREE.Vector3(...part.material.color.toArray())) < 1e-5);
  }
});

test('a hit target or nested joint cannot be accidentally baked into a solid', () => {
  const shapes = createShapes(), root = new THREE.Group();
  const plate = shapes.box(root, [1, 2, 1], [0, 0, 0], '#eeeedd');
  const hit = shapes.hitbox(root, [2, 3, 2], [0, 0, 0]);
  assert.throws(() => shapes.fuse(root), /static opaque/);
  assert.equal(hit.parent, root);
  plate.add(hit);
  assert.throws(() => shapes.fuse(root), /static opaque/);
  assert.equal(plate.parent, root);
});
