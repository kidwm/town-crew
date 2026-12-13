import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShapes } from './geometry.ts';
import { addDaylight, addGround } from './daylight.ts';

test('daylight keeps one shadow map and shades the ground without covering the work surface', () => {
  const scene = new THREE.Scene();
  const sun = addDaylight(scene, [-5, 12, 8], { left: -12, right: 12, top: 12, bottom: -12, far: 40 });
  assert.deepEqual(scene.children.filter(child => child.castShadow), [sun]);
  assert.deepEqual(sun.shadow.mapSize.toArray(), [1024, 1024]);
  addGround(scene, 300, -0.05, '#d9d0b3', { depth: 150, z: 71.4, edge: '#baaa8c' });
  const ground = scene.children.find(obj => obj instanceof THREE.Mesh);
  assert.ok(ground instanceof THREE.Mesh && ground.receiveShadow && !ground.castShadow);
  const bounds = new THREE.Box3().setFromObject(ground);
  assert.ok(Math.abs(bounds.min.z + 3.6) < 0.0001 && Math.abs(bounds.max.y + 0.05) < 0.0001);
  const color = ground.geometry.attributes.color;
  assert.ok(color.getX(0) > color.getX(color.count - 1));
});

test('a fused cab preserves the window gradient without tinting opaque panels', () => {
  const shapes = createShapes(), group = new THREE.Group();
  const pane = shapes.panel(group, [1, 0.8, 0.04], [0, 1, 0], '#99ced6', 0.01, 'glass');
  const frame = shapes.box(group, [1, 0.3, 0.1], [0, 0, 0], '#405961');
  const { color, position } = shapes.fuse(group, 'paint').geometry.attributes;
  const n = pane.geometry.attributes.position.count;
  let lower = 0, upper = Infinity;
  for (let i = 0; i < n; i++) {
    if (position.getY(i) < 0.7) lower = Math.max(lower, color.getY(i));
    if (position.getY(i) > 1.3) upper = Math.min(upper, color.getY(i));
  }
  assert.ok(lower > 0 && upper < Infinity && upper > lower);
  assert.ok(Math.abs(color.getY(n) - frame.material.color.g) < 1e-6);
});

test('the chassis shade shares buffers within a scene and cannot intercept a pointer', () => {
  const shapes = createShapes(), root = new THREE.Group();
  shapes.contact(root, 4, 2);
  shapes.contact(root, 3, 1, 2);
  const [a, b] = root.children;
  assert.ok(a instanceof THREE.Mesh && b instanceof THREE.Mesh);
  assert.equal(a.geometry, b.geometry);
  assert.equal(a.material, b.material);
  assert.equal(a.material.depthWrite, false);
  assert.equal(a.geometry.attributes.color.getW(1), 0);
  root.updateMatrixWorld();
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 3, 0), new THREE.Vector3(0, -1, 0));
  assert.deepEqual(ray.intersectObject(root), []);
});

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
