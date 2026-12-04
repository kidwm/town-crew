import assert from 'node:assert/strict';
import test from 'node:test';
import { Effect } from 'effect';
import { createAudio } from '../runtime/audio.ts';
import { createMissionEntryAudio } from './mission-entry-audio.ts';

test('card gesture unlocks immediately and transfers exactly one context to the selected mission', async t => {
  const calls: string[] = [];
  class BrowserAudio {
    state = 'suspended';
    async resume() { calls.push('resume'); this.state = 'running'; }
    async close() { calls.push('close'); this.state = 'closed'; }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { value: BrowserAudio, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });
  const entry = createMissionEntryAudio(false);
  entry.select('fire-rescue');
  assert.deepEqual(calls, ['resume']);
  entry.select('port-cargo');
  const audio = await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const take = yield* entry.acquire('port-cargo');
    const audio = createAudio({}, take());
    assert.equal(audio.musicContext()?.state, 'running');
    assert.equal(take(), undefined);
    return audio;
  })));
  assert.deepEqual(calls, ['resume']);
  await audio.dispose(); assert.deepEqual(calls, ['resume', 'close']);

  // A failed startup, a different route, and HMR before mounting all release an unclaimed context.
  entry.select('fire-rescue');
  await Effect.runPromise(Effect.scoped(entry.acquire('fire-rescue')));
  entry.select('fire-rescue');
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const take = yield* entry.acquire('port-cargo'); assert.equal(take(), undefined);
  })));
  entry.select('fire-rescue'); await Effect.runPromise(entry.dispose()); await Effect.runPromise(entry.dispose());
  assert.deepEqual(calls, ['resume', 'close', 'resume', 'close', 'resume', 'close', 'resume', 'close']);
});
