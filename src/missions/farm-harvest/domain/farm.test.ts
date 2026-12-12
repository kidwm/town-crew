import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance,
  chooseRound,
  createFarm,
  drive,
  type FarmState,
  grab,
  manual,
  other,
  progress,
  release,
  resumeFarm,
  type Row,
  rows,
  secondTune,
  type Stage,
  stages,
  steps,
  targetOnly,
  times,
} from './farm.ts';
import { drag } from './gesture.ts';
import { balePose, crop, deck, depth, fieldPose, header, loaderPose, pickup, radius, road, rollX, slots, truckX } from './site.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} differs from ${b}`);
const edge = 25;

for (const layout of [0, 1] as const) {
  for (const cutFirst of rows) {
    for (const baleFirst of rows) {
      for (const loadFirst of rows) {
        test(`farm ${layout}/${cutFirst}/${baleFirst}/${loadFirst} completes with two independent crop passes and two unique loads`, () => {
          let state = createFarm('intro', { layout, pet: layout ? 'cat' : 'dog' }), actions = 0, tunes = 0;
          const orders: Partial<Record<Stage, Row>> = { choose: cutFirst, straw: baleFirst, pick: loadFirst, last: other(loadFirst) };
          for (const phase of stages) {
            assert.equal(state.phase, phase);
            assert.deepEqual(resumeFarm(structuredClone(state)), state);
            if (phase === 'complete') break;
            const before = state;
            if (manual(phase)) {
              actions++;
              const held = grab(state);
              assert.deepEqual(release(held, false), state);
              const aiming = advance(drive(held, 0.5, orders[phase]), 0.17);
              const cancelled = release(aiming, true);
              assert.equal(cancelled.phase, phase);
              assert.deepEqual(resumeFarm(aiming), cancelled);
              assert.equal(advance(cancelled, 3), cancelled);
              if (!targetOnly(phase)) {
                assert.ok(cancelled.travel > 0 && cancelled.travel < 1);
                near(advance(drive(grab(cancelled), 0), 0.1).travel, cancelled.travel);
              }
              state = release(drive(grab(cancelled), 1, orders[phase]), false);
              if (state.phase === phase) {
                assert.equal(state.action, 'auto');
                assert.deepEqual(resumeFarm(state), state);
                state = advance(state, 4);
              }
            } else {
              state = advance(state, times[phase] * 0.5);
              assert.deepEqual(resumeFarm(state), state);
              state = advance(state, times[phase]);
            }
            assert.ok(progress(state) >= progress(before));
            if (secondTune(state) !== secondTune(before)) {
              assert.equal(phase, 'haul');
              tunes++;
            }
            if (phase === 'cut') {
              near(crop(state, cutFirst).grain, 1);
              near(crop(state, other(cutFirst)).grain, 0);
            }
            if (phase === 'back') { for (const row of rows) near(crop(state, row).grain, 1); }
            if (phase === 'roll') {
              near(crop(state, baleFirst).roll, 1);
              near(crop(state, other(baleFirst)).roll, 0);
            }
            if (phase === 'roll-last') {
              for (const row of rows) {
                const b = balePose(state, row, edge);
                assert.equal(b.owner, 'field');
                near(b.x, rollX(state, row));
                near(b.z, depth(row));
              }
            }
            if (phase === 'clamp' || phase === 'clamp-last') {
              const row = phase === 'clamp' ? loadFirst : other(loadFirst);
              const b = balePose(state, row, edge), l = loaderPose(state, edge);
              assert.equal(b.owner, 'loader');
              near(l.x, b.x);
              near(l.z, b.z);
              near(l.height, b.y);
              assert.ok(b.y > radius);
              assert.equal(balePose(state, other(row), edge).owner, phase === 'clamp' ? 'field' : 'flat');
            }
            if (phase === 'place-last' || phase === 'dispatch' || phase === 'depart') {
              for (const row of rows) {
                const b = balePose(state, row, edge);
                assert.equal(b.owner, 'flat');
                near(b.y, deck + radius);
                near(b.z, road);
                near(b.x, truckX(state, true, edge) + slots[Number(row !== loadFirst)]);
              }
            }
          }
          assert.deepEqual([state.cutFirst, state.baleFirst, state.loadFirst], [cutFirst, baleFirst, loadFirst]);
          assert.deepEqual([progress(state), actions, tunes], [1, 16, 1]);
          assert.equal(advance(state, 10), state);
          assert.notEqual(chooseRound(state.round).layout, layout);
        });
      }
    }
  }
}

test('transient selection and dwell are cancelled, last pick excludes the loaded row', () => {
  for (const phase of ['choose', 'straw', 'pick'] as const) {
    const s = createFarm(phase), a = advance(drive(grab(s), 0, 'near'), 0.39);
    assert.deepEqual(resumeFarm(a), s);
    const b = advance(drive(a, 0, 'far'), 0.1);
    assert.equal(b.phase, phase);
    assert.equal(b.dwell, 0.1);
    assert.equal(advance(b, 0.31).action, 'auto');
    assert.deepEqual(release(drive(b, 0, null), false), s);
  }
  const last = createFarm('last');
  assert.deepEqual(release(drive(grab(last), 0, last.loadFirst), false), last);
});

test('the first physical grain truck motion is the only score boundary', () => {
  const waiting = createFarm('haul'), held = grab(waiting), aiming = drive(held, 1);
  for (const state of [waiting, held, aiming, release(aiming, true), release(aiming, false)]) assert.ok(!secondTune(state));
  const moved = advance(aiming, 0.01);
  assert.ok(secondTune(moved));
  assert.ok(secondTune(resumeFarm(moved)!));
  assert.ok(truckX(moved, false, edge) < truckX(waiting, false, edge));
  assert.ok(secondTune(createFarm('dispatch')));
  assert.ok(!secondTune(createFarm()));
});

test('cutting edge and trailing pickup advance only through their physical intersections', () => {
  for (const phase of ['cut', 'back', 'bale', 'again'] as const) {
    const tractor = phase === 'bale' || phase === 'again', row = phase === 'cut' || phase === 'bale' ? 'near' : 'far';
    for (let n = 0; n < 100; n++) {
      const s = { ...createFarm(phase), travel: n / 100, aim: n / 100 };
      const p = fieldPose(s, tractor, edge), c = crop(s, row);
      near(p.z, depth(row));
      near(p.x * Math.cos(p.yaw) + (tractor ? pickup : header), tractor ? c.picked : c.cut);
      assert.ok(c.tail < c.cut);
    }
  }
});

test('invalid orders, stale contacts, mismatched auto clocks and incomplete snapshots are rejected', () => {
  const s = createFarm('carry');
  for (const key of Object.keys(s)) {
    const v = { ...s };
    Reflect.deleteProperty(v, key);
    assert.equal(resumeFarm(v), undefined, key);
  }
  for (
    const invalid of [
      { ...s, version: 0 },
      { ...s, cutFirst: null },
      { ...s, loadFirst: 'east' },
      { ...s, travel: 0.1 },
      { ...s, candidate: 'far' },
      { ...s, elapsed: 0.3 },
      { ...s, dwell: 0.2 },
      { ...s, action: 'auto' },
      { ...createFarm('choose'), cutFirst: 'far' },
      { ...createFarm('secure'), elapsed: times.secure },
      { ...createFarm('complete'), action: 'dragging' },
      { ...createFarm('complete'), baleFirst: null },
      { ...createFarm('last'), action: 'dragging', candidate: 'near' },
    ]
  ) assert.equal(resumeFarm(invalid), undefined, JSON.stringify(invalid));
});

test('all linear tasks keep remaining travel on cancellation and allow a short continuation', () => {
  for (const phase of steps.filter((p) => !targetOnly(p))) {
    const partial = { ...createFarm(phase), travel: 0.975, aim: 0.975 };
    const from = { x: 60, y: 60 }, to = { x: 60, y: 38 };
    const held = { phase, start: from, from, goals: [to], travel: partial.travel, size: 30 };
    assert.deepEqual(release(drag(grab(partial), held, from), false), partial);
    assert.equal(release(drag(grab(partial), held, to), false).action, 'auto');
  }
});

test('a cancelled arrival still needs a new forward movement, even on the handoff line', () => {
  for (const phase of steps.filter((p) => !targetOnly(p))) {
    const paused = { ...createFarm(phase), travel: 1, aim: 1 };
    const s = resumeFarm(paused)!;
    assert.deepEqual(release(advance(grab(s), 0.8), false), s);
    assert.notEqual(release(drive(grab(s), 1), false).phase, phase);
  }
});
