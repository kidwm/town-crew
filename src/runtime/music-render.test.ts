import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SoundBankLoader } from 'spessasynth_core';
import { readScore } from './midi-score.ts';
import { musicTitles, type Tune } from './music-catalog.ts';
import { arrange, sampleRate } from './music/arrangement.ts';
import { createOrchestra } from './music/orchestra.ts';
import { createPhraseAudio } from './music/phrase-audio.ts';
import { createPhraseRenderer } from './music/render.ts';
import type { RenderReply, RenderRequest } from './music/worker.ts';

function arrangement(tune: Tune) {
  return arrange(tune, readScore(readFileSync(new URL('../../public/music/' + tune + '.mid', import.meta.url))));
}
test('every cue routes its MIDI parts through the intended synthesizer', () => {
  const routes = new Map<string, string[]>();
  for (const id of Object.keys(musicTitles) as Tune[]) {
    const phrases = arrangement(id);
    const key = [...new Set(phrases.flatMap(p => p.rendered.map(n => n.instrument)))].sort().join('+');
    routes.set(key, [...(routes.get(key) ?? []), id]);
    assert.ok(phrases.every(p => p.live.every(n => n.bass && n.program !== 0)));
  }
  const expected = {
    piano: ['alla-turca', 'die-forelle', 'happy-farmer', 'minute-waltz', 'traumerei', 'twinkle-variations'],
    strings: ['barcarolle', 'eine-kleine-nachtmusik', 'flight-of-the-bumblebee', 'william-tell-finale'],
    horn: ['la-rejouissance', 'marche-militaire', 'ode-to-joy'],
    'piano+strings': ['canon-in-d', 'royal-march-of-the-lion'],
    'horn+strings': ['alla-hornpipe', 'country-dance', 'figaro-overture', 'shepherds-song'],
    'bell+horn': ['anvil-chorus'],
    wood: ['bahn-frei', 'clock-andante', 'minuet-in-g'],
    bell: ['fur-elise', 'maidens-prayer'],
  };
  assert.deepEqual(Object.fromEntries([...routes].map(([key, tunes]) => [key, tunes.sort()])), expected);
});

test('waltz articulation follows only the close right-hand onsets, across markers and the loop', () => {
  const phrases = arrangement('minute-waltz');
  const notes = phrases.flatMap(p => p.rendered);
  assert.ok(phrases.every(p => !p.live.length));
  assert.deepEqual(phrases[0].rendered.slice(0, 4).map(n => [n.pitch, n.short]), [[68, false], [67, true], [68, true], [72, true]]);
  assert.ok(notes.filter(n => n.channel !== 0).every(n => !n.short));
  assert.ok(arrangement('traumerei').every(p => !p.live.length && p.rendered.every(n => !n.short)));
  const right = { at: 0, length: 0.12, pitch: 67, velocity: 0.6, channel: 0, bass: false, program: 0 };
  const crossing = arrange('minute-waltz', [{ duration: 0.2, notes: [right] }, { duration: 0.19, notes: [right] }]);
  assert.deepEqual(crossing.map(p => [p.rendered[0].short, p.rendered[0].repeat]), [[true, 0], [true, 1]]);
});

test('only strings and horns load the shipped bank, and the corrected piano damps its fast tail', async () => {
  const data = readFileSync(new URL('../../public/music/generaluser-ensemble.sf3', import.meta.url));
  const bank = data.buffer.slice(data.byteOffset, data.byteOffset + data.length);
  assert.deepEqual(SoundBankLoader.fromArrayBuffer(bank).presets.map(p => [p.bankMSB, p.program]), [[0, 48], [0, 60]]);
  let loads = 0;
  const render = createPhraseRenderer(() => { loads++; return createOrchestra(bank); });
  const key = { ...arrangement('minute-waltz')[0].rendered.find(n => n.short)!, at: 0 };
  const normal = await render([{ ...key, short: false }]);
  const short = await render([key]);
  const energy = (samples: Float32Array, from: number, to: number) =>
    samples.subarray(Math.round(from * sampleRate), Math.round(to * sampleRate)).reduce((s, v) => s + v * v, 0);
  assert.ok(energy(short, 0, 0.009) > energy(normal, 0, 0.009));
  assert.ok(energy(short, key.length + 0.02, key.length + 0.10) < 0.25 * energy(normal, key.length + 0.02, key.length + 0.10));
  assert.equal(loads, 0);
  const samples = [];
  for (const instrument of ['wood', 'bell', 'strings', 'horn'] as const) {
    const sound = await render([{ ...key, instrument }]);
    assert.equal(loads, instrument === 'wood' || instrument === 'bell' ? 0 : 1, instrument);
    assert.ok(energy(sound, 0, 0.15) > 1 && sound.every(Number.isFinite), instrument);
    for (const other of samples) assert.notDeepEqual(sound, other);
    samples.push(sound);
  }
  assert.equal(loads, 1);
});

test('mallets cover the published registers and mix with the sampled horns at the scored level', async () => {
  const bell = arrangement('anvil-chorus')[0].rendered.find(n => n.instrument === 'bell')!;
  const render = createPhraseRenderer(async () => (notes, output) => {
    assert.ok(notes.every(n => n.instrument === 'horn'));
    output.fill(0.25);
  });
  for (const [tune, limit] of [['maidens-prayer', Math.min], ['bahn-frei', Math.max]] as const) {
    const notes = arrangement(tune).flatMap(p => p.rendered);
    const pitch = limit(...notes.map(n => n.pitch));
    const sound = await render([{ ...notes.find(n => n.pitch === pitch)!, at: 0 }]);
    assert.ok(sound.every(Number.isFinite) && sound.some(v => Math.abs(v) > 0.05), tune);
  }
  const hit = { ...bell, at: 0 };
  const quiet = await render([hit]);
  const normal = await render([{ ...hit, velocity: 93 / 127 }]);
  const peak = (audio: Float32Array) => audio.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
  assert.ok(peak(quiet) > 0.14 * peak(normal) && peak(quiet) < 0.20 * peak(normal));
  const mixed = await render([hit, { ...hit, instrument: 'horn' }]);
  assert.ok(mixed.every((v, i) => Math.abs(v - quiet[i] - 0.25) < 1e-6));
});

test('render jobs share cached audio, fall back on failure, retry, and ignore replies after release', () => {
  const [phrase] = arrangement('minute-waltz');
  const jobs: RenderRequest[] = [];
  let stopped = false, copies = 0;
  const thread = { onmessage: (_event: { data: RenderReply }) => {}, postMessage: (r: RenderRequest) => jobs.push(r),
    terminate: () => { stopped = true; } };
  const audio = createPhraseAudio(() => thread as unknown as Worker);
  const buffer = { copyToChannel() { copies++; } };
  const ctx = { createBuffer: () => buffer } as unknown as AudioContext;
  assert.equal(audio.prepare(phrase, ctx), 'pending');
  assert.equal(audio.prepare(phrase, ctx), 'pending');
  assert.equal(jobs.length, 1);
  thread.onmessage({ data: { id: jobs[0].id } });
  assert.equal(audio.prepare(phrase, ctx), 'fallback');
  audio.retry();
  assert.equal(audio.prepare(phrase, ctx), 'pending');
  thread.onmessage({ data: { id: jobs[1].id, samples: new Float32Array(128) } });
  assert.equal(audio.prepare(phrase, ctx), buffer);
  const another = arrangement('traumerei')[0];
  audio.prepare(another, ctx);
  audio.release([another]);
  thread.onmessage({ data: { id: jobs[2].id, samples: new Float32Array(128) } });
  assert.equal(audio.prepare(another, ctx), 'pending');
  audio.dispose();
  thread.onmessage({ data: { id: jobs[3].id, samples: new Float32Array(128) } });
  assert.equal(stopped, true); assert.equal(copies, 1);
});
