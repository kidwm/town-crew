import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { ambience, createAudio, samples } from './audio.ts';

const settled = () => new Promise<void>(resolve => setImmediate(resolve));

test('effect masters are short, non-silent mono PCM clips with headroom', () => {
  const dir = new URL('../../sfx-masters/', import.meta.url);
  // Keep checking the original masters even when a cue now shares another recording.
  const archived = [
    'scrape', 'hook', 'wood', 'pin', 'van-stop', 'coach-stop', 'coach-start', 'empty-dump-stop',
    'trawl-moor', 'empty-moor', 'cargo-hook', 'bale-full', 'grain-full', 'asphalt-full',
    'roof-seat', 'crane-start', 'wheel-lift-stop', 'tram-open',
    'brake', 'empty-wake', 'container', 'fork-raise', 'dozer-start', 'trawl-fill',
    'ramp-down', 'bed-seat', 'bumper', 'tow-stop', 'freight-stop', 'foundation-gravel', 'bus-open', 'empty-haul',
    'garbage-stop', 'ambulance-start', 'loader-start',
    'food-start', 'stretcher-stop', 'wheel-lift-start', 'recycle-start', 'trawl-drum',
    'school-stop', 'brush-deploy', 'basket-secure', 'bale-seat',
  ];
  const masters = [...samples, ...archived];
  assert.deepEqual(readdirSync(dir).sort(), masters.map(name => name + '.wav').sort());
  for (const clip of masters) {
    const wav = readFileSync(new URL(clip + '.wav', dir));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF', clip);
    assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ', clip);
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt32LE(24), 24000);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.ok(wav.length > 4800 && wav.length < 48044, clip);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.ok(peak > 1000 && peak < 26000, clip);
  }
});

function rig() {
  const events: string[] = [], levels: number[] = [];
  const sources: { onended: null | (() => void); playbackRate: { value: number } }[] = [];
  const ctx = {
    state: 'running', currentTime: 0, destination: {},
    async decodeAudioData() { return { duration: 0.5 }; },
    createBufferSource() {
      const source = {
        onended: null, playbackRate: { value: 1 }, connect: (gain: unknown) => gain,
        start() { events.push('start'); },
        stop() { events.push('stop'); },
        disconnect() { events.push('source'); },
      };
      sources.push(source);
      return source;
    },
    createGain() {
      return {
        gain: {
          set value(v: number) { levels.push(v); },
          setTargetAtTime(v: number) { levels.push(v); },
        },
        connect() {}, disconnect() { events.push('gain'); },
      };
    },
    async close() { events.push('close'); },
  };
  const audio = createAudio({
    a: 'door', b: 'gravel', c: 'rail-brake', alias: 'door', slow: { clip: 'door', rate: 0.9, trim: 0.65 },
    background: ambience('rail-brake', 0.25),
  }, ctx as unknown as AudioContext);
  return { ctx, events, levels, sources, audio };
}

test('only mission samples load, concurrent unlocks share work, bursts coalesce and speech ducks active and new sounds', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('ok'));
  const { audio, events, levels, sources, ctx } = rig();
  audio.play('a');
  assert.equal(fetch.mock.callCount(), 0);
  await Promise.all([audio.unlock(), audio.unlock()]);
  await settled();
  assert.equal(fetch.mock.callCount(), 3);
  audio.play('a'); ctx.currentTime += 0.25; audio.play('alias');
  assert.deepEqual(events, ['start']);
  audio.voiceStatus('loading'); audio.play('b');
  assert.ok(levels[0] > levels[1] && levels[1] === levels[2]);
  audio.voiceStatus('idle');
  assert.equal(levels.at(-1), levels[0]);
  audio.play('c');
  assert.equal(levels.at(-1), levels[0] * 0.72);
  assert.deepEqual(events, ['start', 'start', 'stop', 'source', 'gain', 'start']);
  assert.equal(sources[0].onended, null);
  sources[1].onended!();
  assert.deepEqual(events.slice(-2), ['source', 'gain']);
  ctx.currentTime += 0.2; audio.play('alias');
  assert.equal(sources.length, 4);
  await audio.dispose();
  assert.deepEqual(events.slice(-7), ['stop', 'source', 'gain', 'stop', 'source', 'gain', 'close']);
});

test('a slower, quieter reuse shares decoding and cooldown, but keeps its own mix while ducking', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('ok'));
  const { audio, sources, ctx, levels } = rig();
  await audio.unlock(); await settled();
  assert.equal(fetch.mock.callCount(), 3);
  audio.play('slow');
  assert.equal(sources[0].playbackRate.value, 0.9);
  audio.voiceStatus('playing');
  audio.voiceStatus('idle');
  assert.deepEqual(levels, [0.65 * 0.46, 0.65 * 0.24, 0.65 * 0.46]);
  ctx.currentTime = 0.42;
  audio.play('a');
  assert.equal(sources.length, 1);
  ctx.currentTime = 0.45;
  audio.play('a');
  assert.equal(sources[1].playbackRate.value, 1);
  assert.equal(levels.at(-1), 0.46);
  await audio.dispose();
});

test('ambience yields to speech and foreground cues without queuing or displacing them', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('ok'));
  const { audio, sources, events, levels } = rig();
  await audio.unlock(); await settled();
  assert.equal(fetch.mock.callCount(), 3);
  audio.voiceStatus('loading'); audio.play('background');
  audio.voiceStatus('playing'); audio.play('background');
  audio.voiceStatus('idle');
  assert.deepEqual(events, []);
  audio.play('a'); audio.play('background');
  audio.play('b'); audio.play('background');
  assert.deepEqual(events, ['start', 'start']);
  sources[0].onended!(); sources[1].onended!();
  assert.equal(sources.length, 2);
  audio.play('background');
  assert.equal(levels.at(-1), 0.25 * 0.46);
  audio.voiceStatus('loading'); audio.voiceStatus('idle');
  assert.equal(levels.at(-1), 0);
  sources[2].onended!();
  audio.play('c');
  assert.equal(sources.length, 3); // The two uses still share the same cooldown.
  await audio.dispose();
});

test('an action fades active ambience and keeps its own gain and normal cleanup', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('ok'));
  const { audio, sources, events, levels } = rig();
  await audio.unlock(); await settled();
  audio.play('background'); audio.play('a');
  assert.deepEqual(levels, [0.25 * 0.46, 0, 0.46]);
  sources[0].onended!();
  audio.setMuted(true); audio.play('background'); audio.setMuted(false);
  assert.deepEqual(events, ['start', 'start', 'source', 'gain', 'stop', 'source', 'gain']);
  audio.play('background'); audio.setHidden(true); audio.setHidden(false);
  assert.equal(sources.length, 3);
  assert.equal(sources[2].onended, null);
  await audio.dispose();
});

test('mute, background and restart silence current shots and never replay a past event', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('ok'));
  const { audio, events } = rig();
  await audio.unlock(); await settled();
  for (const silence of [audio.setMuted, audio.setHidden]) {
    events.length = 0;
    audio.play('a'); silence(true); audio.play('b'); silence(false);
    assert.deepEqual(events, ['start', 'stop', 'source', 'gain']);
  }
  events.length = 0;
  audio.play('a'); audio.stop(); audio.play('a');
  assert.deepEqual(events, ['start', 'stop', 'source', 'gain', 'start']);
  await audio.dispose();
});

test('missing files, failed decode and partial node setup are isolated and retry on new input', async t => {
  let broken = true;
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL) => {
    if (broken && url.pathname.endsWith('door.ogg')) return new Response(null, { status: 404 });
    if (broken && url.pathname.endsWith('gravel.ogg')) throw Error('offline');
    return new Response('ok');
  });
  const { audio, events, ctx } = rig();
  t.mock.method(ctx, 'decodeAudioData', async () => {
    if (broken) throw Error('bad clip');
    return { duration: 0.5 };
  });
  await audio.unlock(); await settled(); audio.play('a'); audio.play('b'); audio.play('c');
  assert.deepEqual(events, []);
  broken = false;
  await audio.unlock(); await settled(); await audio.unlock();
  assert.equal(fetch.mock.callCount(), 6);
  t.mock.method(ctx, 'createGain', () => { throw Error('gain'); }, { times: 1 });
  audio.play('a'); audio.play('a');
  assert.deepEqual(events, ['source', 'start']);
  await audio.dispose();
});

test('close cancels pending requests and late decoding cannot start playback', async t => {
  let signal!: AbortSignal, resolve!: (v: { duration: number }) => void;
  const pending = new Promise<{ duration: number }>(r => { resolve = r; });
  t.mock.method(globalThis, 'fetch', async (_url: URL, init: { signal: AbortSignal }) => {
    signal = init.signal;
    return new Response('ok');
  });
  const { audio, ctx, events } = rig();
  t.mock.method(ctx, 'decodeAudioData', () => pending);
  await audio.unlock(); await settled(); audio.play('a');
  await audio.dispose();
  assert.equal(signal.aborted, true);
  resolve({ duration: 0.5 }); await settled(); audio.play('b');
  assert.deepEqual(events, ['close']);
});

test('a failed stop still disconnects every node and closes the context', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('ok'));
  const { audio, ctx, events } = rig();
  const create = ctx.createBufferSource;
  t.mock.method(ctx, 'createBufferSource', () => ({ ...create(), stop() { throw Error('stop'); } }), { times: 1 });
  await audio.unlock(); await settled(); audio.play('a'); audio.play('b');
  await assert.rejects(audio.dispose(), AggregateError);
  assert.deepEqual(events.slice(-6), ['source', 'gain', 'stop', 'source', 'gain', 'close']);
});
