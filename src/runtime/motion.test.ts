import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShapes } from './geometry.ts';
import { eyeOpening, gravelFlight, rebound, swell } from './motion.ts';
import { createResident } from './resident.ts';
import { createCat, createDog } from './pets.ts';

test('blinks are brief, asynchronous and repeatable after a seek', () => {
  const person = createResident(createShapes());
  const eyes = person.root.getObjectByName('eyes')!;
  const smile = person.root.getObjectByName('smile')!;
  const origin = person.root.position.clone();
  person.look(0, 0);
  const neutral = smile.scale.x;
  person.look(1.598, 0, -0.42, true);
  assert.ok(eyes.parent!.scale.y < 0.12);
  assert.equal(eyeOpening(1.598, 1), 1);
  assert.ok(smile.scale.x > neutral);
  const turned = person.pivot.quaternion.clone();
  person.look(1.76, 0);
  assert.equal(eyes.parent!.scale.y, 1);
  person.look(1.598, 0, -0.42, true);
  assert.ok(person.pivot.quaternion.equals(turned));
  assert.deepEqual(person.root.position, origin);
});

test('pets react around their necks and ears without moving the feet', () => {
  for (const create of [createCat, createDog]) {
    const pet = create(createShapes());
    const head = pet.root.getObjectByName('pet-head')!;
    const ear = head.getObjectByName('pet-ear')!.parent!;
    const feet = pet.root.getObjectByName('cat-foreleg') ?? pet.root.getObjectByName('dog-foreleg')!;
    pet.react(0, 0, false);
    const planted = feet.getWorldPosition(new THREE.Vector3());
    const anchor = head.position.clone(), rest = ear.rotation.z;
    pet.react(0.65, 0.27, true);
    assert.ok(Math.abs(ear.rotation.z - rest) > 0.2);
    assert.ok(Math.abs(pet.tail.rotation.z) > 0.1);
    assert.deepEqual(head.position, anchor);
    assert.deepEqual(feet.getWorldPosition(new THREE.Vector3()), planted);
    pet.react(0, 0, false);
    assert.equal(ear.rotation.z, rest);
    assert.equal(pet.tail.rotation.z, 0);
  }
});

function liftedPaws(root: THREE.Group, species: 'cat' | 'dog') {
  return ['-foreleg', '-hind-leg'].map(suffix => root.getObjectsByProperty('name', species + suffix)
    .map(mesh => mesh.parent!).sort((a, b) => a.position.x - b.position.x).map(leg => leg.position.y > 0.01));
}

for (const [species, create, cycle] of [['cat', createCat, 1.05], ['dog', createDog, 1.15]] as const) {
  test(species + ' alternates diagonal paws by distance and plants all four at rest', () => {
    const pet = create(createShapes());
    const lifted = () => liftedPaws(pet.root, species);
    pet.react(0, 0, false, { stride: 1, distance: 0 });
    assert.deepEqual(lifted(), [[false, true], [true, false]]);
    pet.react(0, 0, false, { stride: 1, distance: cycle / 2 });
    assert.deepEqual(lifted(), [[true, false], [false, true]]);
    pet.react(1, 0, true);
    assert.deepEqual(lifted(), [[false, false], [false, false]]);
  });
}

test('kitten raises its head and plants all four paws when sitting in the basket', () => {
  const cat = createCat(createShapes());
  const head = cat.root.getObjectByName('pet-head')!;
  const rest = head.position.clone();
  cat.react(1, 0, false, { sitting: 1 });
  assert.deepEqual(liftedPaws(cat.root, 'cat'), [[false, false], [false, false]]);
  assert.ok(head.position.y > rest.y && head.position.z < rest.z);
  const seated = head.rotation.x;
  cat.react(1, 0, false);
  assert.ok(head.rotation.x > seated);
  assert.deepEqual(head.position, rest);
});

test('gravel leaves in staggered streams, accelerates and settles before the bed lowers', () => {
  for (const cycles of [4, 6]) {
    for (let i = 0; i < 18; i++) {
      assert.equal(gravelFlight(1, i, cycles).visible, false);
      for (let frame = 0; frame <= 80; frame++) {
        const g = gravelFlight(frame / 80, i, cycles);
        assert.ok(g.height >= 0 && g.height <= 1 && g.bounce >= 0 && g.bounce <= 1);
        if (g.bounce > 0) assert.equal(g.height, 0);
      }
    }
    assert.ok(gravelFlight(0.36 / cycles, 0, cycles).height > 0.7);
    assert.equal(gravelFlight(0.36 / cycles, 1, cycles).visible, false);
  }
  assert.equal(rebound(0), 0);
  assert.ok(rebound(0.32) > rebound(0.82));
  assert.equal(rebound(1), 0);
  assert.equal(swell(0), 0);
  for (let t = 0; t < 25; t += 0.05) assert.ok(Math.abs(swell(t)) < 0.11);
});
