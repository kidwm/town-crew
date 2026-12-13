import test from 'node:test';
import assert from 'node:assert/strict';
import { Result } from 'effect';
import { decodeFishingSnapshot } from '../persistence.ts';
import {
  advance, after, boat, chooseRound, createFishing, drive, grab, manual, progress, release,
  resumeFishing, secondTune, stages, steps, times, canReplay, homecomingTime, phrase, showEnd, showStart, type Side,
} from './fishing.ts';
import { voicePlan } from './narration.ts';
import { countLanded, dock, pose, trawlCatch } from './site.ts';

const feedback = new Map([
  ['sail', 'parked'], ['choose', 'parked'], ['reef', 'parked'], ['dock', 'parked'],
  ['land', 'fish'], ['land-last', 'fish'], ['empty', 'crab'], ['tip', 'net'], ['hoist', 'net'],
]);
const sides = [0, 1] as const;
const sign = (n: Side) => n === 0 ? -1 : 1;

test('all 24 fishing routes keep choices, unload exactly once per ship and resume every handoff', () => {
  assert.equal(steps.length, 15);
  for (const layout of sides) for (const pair of [0, 1, 2] as const) {
    const round = { layout, pair };
    const replay = chooseRound(round, () => 0.9);
    assert.notEqual(replay.layout, layout);
    assert.notEqual(replay.pair, pair);
    for (const firstFish of sides) for (const school of sides) {
      let s = createFishing('intro', round);
      for (const phase of stages) {
        assert.equal(s.phase, phase);
        assert.deepEqual(s.round, round);
        assert.equal(s.firstFish, after(s, 'cast') ? firstFish : null);
        assert.equal(s.school, after(s, 'choose') ? school : null);
        const before = progress(s);
        const previous = s;
        if (phase === 'complete') break;
        if (manual(phase)) {
          assert.equal(countLanded(s), boat(phase));
          const input = drive(grab(s), 1, sign(phase === 'cast' ? firstFish : school));
          s = release(input, false);
          if (s.phase === phase) {
            assert.equal(s.action, 'auto');
            s = advance(s, 0.23);
            assert.deepEqual(resumeFishing(s), s);
            s = advance(s, 3);
          }
        } else {
          assert.equal(grab(s), s);
          s = advance(s, times[phase] / 2);
          const decoded = decodeFishingSnapshot(JSON.parse(JSON.stringify(s)), 'sea');
          assert.ok(Result.isSuccess(decoded));
          assert.deepEqual(decoded.success, s);
          s = advance(decoded.success, times[phase] / 2);
        }
        assert.ok(progress(s) >= before);
        assert.equal(secondTune(previous) !== secondTune(s), phase === 'hoist');
        assert.equal(voicePlan.feedback(previous, s), feedback.get(phase));
      }
      assert.equal(countLanded(s), 4);
      assert.equal(progress(s), 1);
      assert.equal(canReplay(s), false);
      const watching = advance(s, showStart + 1.5 * phrase);
      assert.equal(canReplay(watching), true);
      const restored = resumeFishing(watching)!;
      assert.deepEqual(restored, watching);
      assert.equal(homecomingTime(restored), 2.5 * phrase);
      const finished = advance(restored, 50);
      assert.equal(finished.elapsed, showEnd);
      assert.equal(advance(finished, 10), finished);
      assert.equal(canReplay(finished), true);
      assert.equal(progress(finished), 1);
      assert.ok(Math.abs(pose(s).x - dock.x) < 1e-10);
    }
  }
});

test('changing either choice resets the hold, and losing contact never commits an order', () => {
  for (const phase of ['cast', 'choose'] as const) {
    const old = advance(drive(grab(createFishing(phase)), 1, -1), 0.39);
    const changed = advance(drive(old, 1, 1), 0.3);
    assert.equal(changed.phase, phase);
    const restored = resumeFishing(changed)!;
    assert.deepEqual(restored, release(changed, true));
    assert.equal(restored.action, 'ready');
    assert.equal(restored.offset, 1);
    assert.equal(advance(restored, 8).phase, phase);
    const accepted = advance(drive(grab(restored), 1, -1), 0.4);
    assert.equal(accepted[phase === 'cast' ? 'firstFish' : 'school'], 0);
    assert.equal(release(accepted, false), accepted);
  }
});

test('a partial tow retains both the boat and the catches on reversal, cancel and reload', () => {
  const half = advance(drive(grab(createFishing('tow')), 0.55), 2);
  assert.equal(trawlCatch(half, 0), 1);
  assert.equal(trawlCatch(half, 1), 0);
  const back = advance(drive(half, 0), 1);
  assert.equal(back.travel, half.travel);
  const restored = resumeFishing(back)!;
  assert.deepEqual(pose(restored), pose(half));
  assert.equal(restored.travel, half.travel);
  const released = advance(drive(grab(restored), 1), 0.4);
  assert.equal(released.action, 'auto');
  assert.equal(release(released, true), released);
  const done = advance(released, 2);
  assert.equal(done.phase, 'haul');
  assert.equal(trawlCatch(done, 1), 1);
});

test('incomplete saves, inconsistent catch orders, impossible automatic flights and expired holds are rejected', () => {
  const base = createFishing('pull');
  for (const key of Object.keys(base)) {
    const partial = Object.fromEntries(Object.entries(base).filter(([k]) => k !== key));
    assert.ok(Result.isFailure(decodeFishingSnapshot(partial, 'sea')), key);
  }
  for (const patch of [
    { version: 0 }, { round: { layout: 0, pair: 3 } }, { offset: 0.2 }, { firstFish: null },
    { school: null }, { action: 'auto', aim: 0.7 }, { contact: true }, { aim: 0.1, travel: 0.2 },
    { phase: 'crawl', action: 'auto', elapsed: times.crawl }, { dwell: 0.4 }, { phase: 'cast' },
  ]) assert.ok(Result.isFailure(decodeFishingSnapshot({ ...base, ...patch }, 'sea')), JSON.stringify(patch));
});
