import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHouse, resumeHouse, advance, grab, leavingDuration, progress, stages } from './house.ts';
import { DEFAULT_ROUND, siteX } from './round.ts';
import { ARRIVAL, GARAGE, SHOW_END, YARD_SECONDS, PAVERS, arrivalTime, familyHome, paverProgress, FAMILY_CAR_SCALE, arrivalCar, arrivalDoors, arrivingResident, arrivingPet, garageBuild } from './arrival.ts';

test('arrival resumes its precise clock, preserves the round and cannot be dragged or replay a completed home', () => {
  const round = { ...DEFAULT_ROUND, family: 2 as const, pet: 'dog' as const, layout: 1 as const };
  for (const elapsed of [0.5, 1.2, 1.5, 2.1, 2.8, 3.2, 3.7, 4.3, 4.6, 4.84, 5, 7.6, 9.8, 12.6, 14.9, SHOW_END]) {
    const state = { ...createHouse('complete', round), elapsed };
    const restored = resumeHouse(JSON.parse(JSON.stringify(state)))!;
    assert.deepEqual(restored, state); assert.deepEqual(grab(restored), restored);
    assert.deepEqual(advance(restored, 0.02), advance(state, 0.02));
    assert.equal(resumeHouse({ ...state, version: 4 }), undefined);
  }
  for (const patch of [{ phase: 'decorate' }, { action: 'finishing' }, { placed: 5 }, { attached: true },
    { elapsed: SHOW_END + 0.01 }, { elapsed: -0.1 }, { pours: [1, 0.5, 1] }]) {
    assert.equal(resumeHouse({ ...createHouse('complete'), ...patch }), undefined);
  }
  const complete = resumeHouse({ ...createHouse('complete', round), elapsed: SHOW_END })!;
  assert.equal(advance(complete, 0.1), complete); assert.deepEqual(complete.round, round);
  for (const version of [1, 2, 3, 4, 5, 6]) assert.equal(resumeHouse({ ...complete, version }), undefined);
});

test('the whole turning car clears garage walls in both layouts and stops before anyone exits', () => {
  const parked = arrivalCar(ARRIVAL.parked);
  assert.deepEqual(arrivalCar(10), parked); assert.equal(parked.yaw, Math.PI / 2);
  assert.equal(arrivalDoors(ARRIVAL.parked), 0); assert.equal(arrivalDoors(6.4), 0);
  // Sample the actual body perimeter, not only its centre, against the garage
  // side/back walls and house. Opening width must accommodate the whole turn.
  for (const layout of [0, 1] as const) for (let step = 0; step <= 380; step++) {
    const p = arrivalCar(step / 100), round = { ...DEFAULT_ROUND, layout };
    for (let edge = 0; edge < 4; edge++) for (let i = 0; i <= 20; i++) {
      const a = i / 20 * 2 - 1;
      const x = (edge < 2 ? (edge ? -1 : 1) * 1.7 : a * 1.7) * FAMILY_CAR_SCALE;
      const z = (edge >= 2 ? (edge === 3 ? -1 : 1) * 0.98 : a * 0.98) * FAMILY_CAR_SCALE;
      const worldX = siteX(round, p.x + x * Math.cos(p.yaw) + z * Math.sin(p.yaw));
      const localX = siteX(round, worldX), worldZ = p.z - x * Math.sin(p.yaw) + z * Math.cos(p.yaw);
      if (worldZ < GARAGE.z + 1.95) {
        assert.ok(localX > GARAGE.x - 1.76 && localX < GARAGE.x + 1.76, `wall at ${step / 100}`);
        assert.ok(worldZ > GARAGE.z - 1.76, 'back wall');
      }
    }
  }
});

test('family and pets leave through the garage opening before walking across to the front door', () => {
  for (let i = 0; i < 4; i++) {
    assert.equal(arrivingResident(ARRIVAL.parked, i).seated, true);
    assert.equal(arrivingResident(ARRIVAL.duration, i).home, true);
    assert.ok(Math.abs(arrivingResident(ARRIVAL.duration, i).x - (1.1 + i * 0.65)) < 1e-9);
    for (let t = ARRIVAL.walk; t < ARRIVAL.duration; t += 0.02) {
      const p = arrivingResident(t, i);
      if (p.x > GARAGE.x + 1.6) assert.ok(p.z >= 2.5, 'walk in front of the garage side wall');
      assert.ok(p.z > -1.3, 'do not exit through the back wall');
      if (p.x > -0.6) assert.ok(p.z > 2.1, 'stay in front of the main house');
    }
  }
  const pet = arrivingPet(ARRIVAL.duration);
  assert.equal(pet.x, 3.7); assert.equal(pet.z, 2.65);
});

const empty = garageBuild(createHouse());
test('all construction and vehicle handoffs leave the garage and yard empty', () => {
  assert.ok(Object.values(empty).flat().every(n => n === 0));
  for (const phase of stages) {
    if (phase !== 'complete') assert.deepEqual(garageBuild({ ...createHouse(phase), elapsed: 20 }), empty);
  }
  for (const [phase, next, placed] of [
    ['gravel', 'concrete', 0], ['concrete', 'delivery-one', 0],
    ['crane-one', 'delivery-two', 3], ['crane-two', 'complete', 6],
  ] as const) {
    const s = { ...createHouse(phase), placed, gravel: 1, pours: phase === 'gravel' ? [0, 0, 0] : [1, 1, 1], action: 'leaving' as const };
    const last = { ...s, elapsed: leavingDuration(s) - 0.01 };
    assert.deepEqual(resumeHouse(last), last);
    assert.ok(progress(last) < 1);
    assert.deepEqual(garageBuild(last), empty);
    const start = advance(last, 0.02);
    assert.equal(start.phase, next); assert.equal(start.elapsed, 0);
    assert.equal(start.action, next === 'complete' ? 'ready' : 'entering');
    assert.equal(progress(start) === 1, next === 'complete');
    assert.deepEqual(garageBuild(start), empty);
    assert.equal(resumeHouse({ ...s, action: 'finishing' }), undefined);
    assert.equal(resumeHouse({ ...s, elapsed: leavingDuration(s) }), undefined);
  }
});

test('only the optional show builds the yard, then the car arrives before the lights come on', () => {
  const at = (elapsed: number) => ({ ...createHouse('complete'), elapsed });
  const build = (t: number) => garageBuild(at(t));
  assert.deepEqual(build(1), empty);
  assert.ok(build(1.2).gravel > 0 && build(1.2).slab === 0);
  assert.ok(build(1.5).slab > 0 && build(1.5).walls[0] === 0);
  assert.ok(build(2).walls[0] > build(2).walls[1] && build(2).roof === 0);
  assert.deepEqual(build(2.6).walls, [1, 1]);
  assert.ok(build(2.6).roof > 0 && build(2.6).driveway === 0);
  assert.ok(build(3.2).driveway > 0 && build(3.2).path === 0);
  const tiles = Array.from({ length: PAVERS }, (_, i) => paverProgress(build(3.625).path, i));
  assert.equal(tiles[0], 1); assert.equal(tiles.at(-1), 0);
  assert.ok(tiles.some(p => p > 0 && p < 1));
  assert.deepEqual(tiles, [...tiles].sort((a, b) => b - a));
  assert.ok(build(4.1).planters[0] > 0 && build(4.1).planters[1] === 0);
  assert.ok(build(4.4).blooms[0] > 0 && build(4.4).blooms[1] === 0);
  assert.ok(build(4.85).mailbox > 0 && build(4.85).mailbox < 1);
  assert.equal(arrivalTime(at(YARD_SECONDS - 0.01)), -1);
  assert.equal(arrivalTime(at(YARD_SECONDS)), 0);
  assert.ok(Object.values(build(YARD_SECONDS)).flat().every(n => n === 1));
  assert.deepEqual(build(SHOW_END), build(YARD_SECONDS));
  assert.equal(familyHome(at(SHOW_END - 0.01)), false);
  assert.equal(familyHome(at(SHOW_END)), true);
  assert.equal(arrivalTime(at(SHOW_END)), ARRIVAL.duration);
});
