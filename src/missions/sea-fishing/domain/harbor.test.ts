import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Result } from 'effect';
import { readScore } from '../../../runtime/midi-score.ts';
import { decodeFishingSnapshot } from '../persistence.ts';
import { advance, canReplay, createFishing, drive, grab, homecomingTime, phrase, release, showEnd, showStart, times } from './fishing.ts';
import { crossings, kitten, visit, visitors } from './harbor.ts';

test('Barcarolle has room for a complete phrase before replay and three more for the harbor', () => {
  const score = readScore(readFileSync(new URL('../../../../public/music/barcarolle.mid', import.meta.url)));
  assert.equal(score.length, 4);
  for (const p of score) assert.ok(Math.abs(p.duration - phrase) < 0.00001);
  const turn = createFishing('turn');
  assert.equal(homecomingTime(turn), 0);
  const dock = advance(turn, times.turn);
  assert.equal(advance(dock, 50), dock);
  const stopped = release(advance(drive(grab(dock), 0.5), 0.55), true);
  assert.equal(stopped.phase, 'dock');
  const unload = advance(release(drive(grab(stopped), 1), false), 0.55);
  assert.equal(unload.phase, 'unload');
  const delivered = advance(unload, times.unload);
  assert.equal(delivered.phase, 'complete');
  assert.equal(homecomingTime(delivered)! + showStart, phrase);
  assert.ok(!canReplay(advance(delivered, showStart - 0.001)));
  assert.ok(canReplay(advance(delivered, showStart)));
  assert.equal(homecomingTime(advance(delivered, showEnd)), undefined);
  for (const elapsed of [0, 1.4, 8.4, 15.1, 22, showEnd]) {
    const state = advance(delivered, elapsed);
    const decoded = decodeFishingSnapshot(structuredClone(state), 'harbor');
    assert.ok(Result.isSuccess(decoded));
    assert.deepEqual(decoded.success, state);
    assert.equal(advance(state, 0), state);
    assert.equal(grab(state), state);
  }
  for (const elapsed of [-1, showEnd + 0.01, Infinity]) {
    assert.ok(Result.isFailure(decodeFishingSnapshot({ ...delivered, elapsed }, 'harbor')));
  }
});

test('the three pair draws send two different craft past the dock on opposite headings', () => {
  const combinations = new Set();
  for (const pair of [0, 1, 2] as const) {
    const round = { pair, layout: 0 as const };
    const routes = crossings(round, 0, 22);
    assert.notEqual(routes[0].kind, routes[1].kind);
    assert.equal(routes[0].direction, -routes[1].direction);
    assert.notEqual(routes[0].z, routes[1].z);
    combinations.add(routes.map(r => r.kind).sort().join());
    const seen = new Set();
    for (let elapsed = 0; elapsed < showEnd; elapsed += 0.05) {
      const visible = crossings(round, elapsed, 22).filter(r => r.visible);
      assert.ok(visible.length <= 1);
      if (visible.length) seen.add(visible[0].kind);
    }
    assert.deepEqual([...seen], routes.map(r => r.kind));
    assert.equal(crossings(round, showEnd, 22).some(r => r.visible), false);
  }
  assert.equal(combinations.size, 3);
});

test('both children lead the way, the kitten passes behind the adults and comes to rest by the first basket', () => {
  for (const edge of [12.2, 15, 17.1, 22]) {
    for (let t = 0; t < 3 * phrase; t += 0.05) {
      const cat = kitten(t, edge);
      const people = visitors.map((_, i) => visit(i, t, edge));
      for (const [i, p] of people.entries()) {
        if (Math.abs(p.x) > edge - 0.5) continue;
        assert.ok(Math.hypot(cat.x - p.x, cat.z - p.z) > 0.79, 'cat at ' + t);
        for (const other of people.slice(i + 1)) {
          assert.ok(Math.hypot(other.x - p.x, other.z - p.z) > 0.72, 'family at ' + t);
        }
      }
    }
    assert.equal(kitten(12, edge).sitting, 0);
    assert.equal(kitten(14.7, edge).sniff, 1);
    assert.equal(kitten(18, edge).sitting, 1);
    assert.equal(kitten(18, edge).sniff, 0);
    assert.ok(visit(2, 12, edge).examine > 0.9);
    assert.ok(visitors.every((_, i) => visit(i, 20, edge).wave > 0.9));
  }
});
