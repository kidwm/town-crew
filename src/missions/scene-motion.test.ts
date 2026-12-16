import assert from 'node:assert/strict';
import test from 'node:test';
import { Effect } from 'effect';
import * as THREE from 'three';
import { framingHarness, framingSizes } from '../../tests/helpers/framing.ts';
import { browser, Element, renderer } from '../../tests/helpers/lifecycle.ts';
import { createShapes } from '../runtime/geometry.ts';
import { createFarm } from './farm-harvest/domain/farm.ts';
import { createField } from './farm-harvest/field.ts';
import { createFarmScene } from './farm-harvest/scene.ts';
import { accept, advance, createFire, grab } from './fire-rescue/domain/fire.ts';
import { createFireScene } from './fire-rescue/scene.ts';
import { createHouse } from './house-build/domain/house.ts';
import { DEFAULT_ROUND } from './house-build/domain/round.ts';
import { SHOW_END, YARD_SECONDS } from './house-build/domain/arrival.ts';
import { createResidents } from './house-build/residents.ts';
import { createHouseScene } from './house-build/scene.ts';
import { createTrain } from './rail-transfer/vehicles.ts';
import { createFishing } from './sea-fishing/domain/fishing.ts';
import { createFishingScene } from './sea-fishing/scene.ts';

test('kitten keeps its rescue tolerance and stays in frame from the ledge to the ground', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const view = yield* createFireScene(h.host, h.make);
    const start = grab(createFire('rescue'));
    for (const [width, height] of framingSizes) {
      h.resize(width, height);
      view.render(start, 0);
      const target = view.targets(start).find(g => g.id === 'cat')!;
      assert.equal(target.radius, 34);
      const accepted = (dx: number) => view.targets(start, { x: target.x + dx, y: target.y }, target)
        .find(g => g.id === 'cat')!.accepted;
      assert.equal(accepted(41), true);
      assert.equal(accepted(43), false);
      let state = accept(start, 'cat');
      for (let i = 0; i < 37; i++) {
        view.render(state, i / 10);
        h.visible('family-cat');
        state = advance(state, 0.1);
      }
      assert.equal(state.rescued[1], true);
      assert.ok(Math.abs(h.worldBounds('family-cat').min.y) < 0.01);
    }
  })));
});

test('family pets stay in frame from garage to doorstep in both house layouts', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const view = yield* createHouseScene(h.host, h.make);
    for (const [width, height] of framingSizes) {
      h.resize(width, height);
      for (const layout of [0, 1] as const) for (const pet of ['cat', 'dog'] as const) {
        const round = { ...DEFAULT_ROUND, family: 2 as const, layout, pet };
        for (const elapsed of [5.4, 6.9, 8.3, 9.7, 10]) {
          const state = { ...createHouse('complete', round), elapsed: YARD_SECONDS + elapsed };
          view.render(state, elapsed);
          h.visible(pet === 'cat' ? 'house-cat' : 'family-dog');
        }
      }
    }
  })));
});

test('the puppy resumes the same step and keeps its route with reduced motion', t => {
  browser(t);
  const media = { matches: false };
  globalThis.matchMedia = () => media as MediaQueryList;
  const site = new THREE.Group();
  const family = createResidents(createShapes(), site);
  const dog = site.getObjectByName('family-dog')!;
  const paws = dog.getObjectsByProperty('name', 'dog-foreleg').map(mesh => mesh.parent!);
  const round = { ...DEFAULT_ROUND, family: 2, pet: 'dog' } as const;
  const walking = { ...createHouse('complete', round), elapsed: YARD_SECONDS + 8.3 };
  family.update(walking, 8.3);
  const position = dog.position.clone(), step = paws.map(paw => paw.position.clone());
  assert.ok(step.some(p => p.y > 0.01));
  family.update({ ...createHouse('complete', round), elapsed: SHOW_END }, 10);
  assert.ok(paws.every(paw => paw.position.y === 0));
  family.update(walking, 0);
  assert.deepEqual(paws.map(paw => paw.position), step);
  media.matches = true;
  family.update(walking, 1);
  assert.deepEqual(dog.position, position);
  assert.ok(paws.every(paw => paw.position.y === 0));
  family.update(createHouse('complete', DEFAULT_ROUND), 0);
  assert.equal(dog.visible, false);
  assert.equal(site.getObjectByName('house-cat')!.visible, false);
});

test('pets fit both farm layouts', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const view = yield* createFarmScene(h.host, h.make);
    for (const [width, height] of framingSizes) {
      h.resize(width, height);
      for (const layout of [0, 1] as const) for (const pet of ['cat', 'dog'] as const) {
        view.render(createFarm('choose', { layout, pet }), 1.08);
        h.visible(pet === 'cat' ? 'family-cat' : 'family-dog');
      }
    }
  })));
});

test('wind bends the crop at soil level without uploading fresh instances or moving cut straw', () => {
  const site = new THREE.Group(), batches: THREE.InstancedMesh[] = [];
  const render = createField(site, createShapes(), batches);
  const state = createFarm('choose');
  render(state, 0);
  const crop = site.getObjectByName('standing-rice')!;
  const versions = batches.map(mesh => mesh.instanceMatrix.version);
  const root = new THREE.Vector3(2, 0, -1);
  const grain = new THREE.Vector3(2, 1, -1);
  render(state, 0.55);
  assert.ok(grain.clone().applyMatrix4(crop.matrix).x > grain.x + 0.1);
  assert.deepEqual(root.clone().applyMatrix4(crop.matrix), root);
  assert.deepEqual(batches.map(mesh => mesh.instanceMatrix.version), versions);
  assert.equal(batches.filter(mesh => mesh.parent === site).length, 1);
  render(state, 0);
  assert.ok(crop.matrix.equals(new THREE.Matrix4()));
});

test('each pair of train doors clears the sill, stays symmetric and returns fully closed', () => {
  for (const kind of ['high-speed', 'regional', 'metro', 'tram'] as const) {
    const train = createTrain(createShapes(), kind);
    const left = train.root.getObjectByName('rail-' + kind + '-door-left')!.position;
    const right = train.root.getObjectByName('rail-' + kind + '-door-right')!.position;
    const a = left.clone(), b = right.clone();
    train.pose(0, 0.08, 0, 1);
    assert.ok(left.z > a.z && left.z === right.z);
    assert.ok(left.x < a.x && right.x > b.x);
    train.pose(0, 1, 0, 1);
    assert.ok(Math.abs(left.x + right.x - a.x - b.x) < 1e-8);
    assert.ok(right.x - left.x > (b.x - a.x) * 2);
    train.pose(0, 0, 0, 1);
    assert.deepEqual(left, a);
    assert.deepEqual(right, b);
  }
});

test('lifting gear disturbs the surface, while moored boats and reduced motion stay still', async t => {
  browser(t);
  const media = { matches: false };
  globalThis.matchMedia = () => media as MediaQueryList;
  const host = new Element(), stub = renderer();
  let world: THREE.Scene;
  Object.assign(stub.fake, { render(scene: THREE.Scene) { world = scene; } });
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const view = yield* createFishingScene(host as unknown as HTMLElement, stub.make);
    for (const phase of ['lift', 'pull', 'haul'] as const) {
      const state = createFishing(phase);
      view.render(state, 0);
      const ring = world.getObjectByName('lift-ripple')!;
      assert.equal(ring.visible, false);
      view.render({ ...state, travel: 0.78 }, 0.45);
      assert.equal(ring.visible, true);
      view.render({ ...state, travel: 1 }, 0.85);
      assert.equal(ring.visible, false);
    }
    const lifting = { ...createFishing('pull'), travel: 0.84 };
    view.render(lifting, 0.48);
    const boat = world.getObjectByName('crabber')!;
    assert.ok(boat.position.y > 0.04);
    media.matches = true;
    view.render(lifting, 0.48);
    assert.equal(boat.position.y, 0);
    assert.equal(world.getObjectByName('lift-ripple')!.visible, false);
    media.matches = false;
    const unloading = createFishing('crab-unload');
    view.render(unloading, 0.48);
    const docked = boat.position.clone();
    view.render(unloading, 1.94);
    assert.deepEqual(boat.position, docked);
  })));
});
