import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readScore } from './midi-score.ts';
import { createMusicPlayer } from './mission-music.ts';
import { musicTitles, openingMusic, type Tune } from './music-catalog.ts';

const tracks = Object.keys(musicTitles) as Tune[];
function score(tune: Tune) {
  return readScore(readFileSync(new URL('../../public/music/' + tune + '.mid', import.meta.url)));
}

test('shipped MIDI arrangements retain melody, bass, handoff markers and a bounded loop', () => {
  for (const tune of tracks) {
    const phrases = score(tune);
    assert.ok(tune === 'flight-of-the-bumblebee' ? phrases.length === 1 : phrases.length >= 3, tune);
    for (const phrase of phrases) {
      assert.ok(phrase.duration > 0 && phrase.duration < 16);
      assert.ok(phrase.notes.some(n => !n.bass) && phrase.notes.some(n => n.bass));
      assert.ok(phrase.notes.every(n => n.at >= 0 && n.length > 0 && n.at + n.length <= phrase.duration + 1e-6));
    }
  }
});

test('passenger pickups open with Chopin’s piano motif and the left hand enters in waltz time', () => {
  const tune = openingMusic['passenger-transfer'];
  assert.equal(tune, 'minute-waltz');
  const [first] = score(tune);
  const lead = first.notes.filter(n => !n.bass && n.at < 1 && n.program === 0);
  assert.deepEqual(lead.map(n => n.pitch), [68, 67, 68, 72, 70]);
  const beat = 60 / 168;
  const fifthBar = first.notes.filter(n => n.at >= 11.99 * beat && n.at < 14.99 * beat);
  assert.deepEqual(fifthBar.filter(n => n.bass).map(n => n.pitch), [49]);
  const chords = fifthBar.filter(n => !n.bass && n.pitch <= 65);
  assert.deepEqual(chords.map(n => Math.round(n.at / beat)), [13, 13, 14, 14]);
  assert.ok(chords.every(n => n.program === 0 && n.velocity < lead[0].velocity));
});

test('mountain work opens with the low piano melody of The Happy Farmer over soft bass pulses', () => {
  assert.equal(openingMusic['mountain-clearance'], 'happy-farmer');
  const phrases = score('happy-farmer');
  const lead = phrases[0].notes.filter(n => n.channel === 0);
  assert.deepEqual(lead.slice(0, 8).map(n => n.pitch), [48, 53, 57, 60, 53, 58, 62, 65]);
  assert.ok(phrases.every(p => p.notes.every(n => n.bass ? n.program === 43 : n.program === 0)));
  assert.ok(phrases[0].notes.filter(n => n.bass || n.channel === 2).every(n => n.velocity < lead[0].velocity));
});

test('the house canon opens with piano and answers two bars later with softer strings', () => {
  const [first, second] = score('canon-in-d');
  const lead = first.notes.filter(n => n.program === 0);
  const echo = second.notes.filter(n => n.program === 48);
  assert.equal(lead[0].at, 0);
  assert.equal(first.notes.some(n => n.program === 48), false);
  assert.deepEqual(lead.map(n => n.pitch), [78, 76, 74, 73, 71, 69, 71, 73]);
  assert.deepEqual(echo.map(n => [n.at, n.pitch]), lead.map(n => [n.at, n.pitch]));
  assert.ok(echo.every((n, i) => n.velocity < lead[i].velocity));
});

test('the dock work theme pairs a horn melody with quieter offbeat metal strikes', () => {
  const [first] = score('anvil-chorus');
  const horn = first.notes.filter(n => n.program === 60);
  const taps = first.notes.filter(n => n.program === 11);
  assert.equal(horn[0].at, 0);
  const beat = first.duration / 16;
  assert.deepEqual(taps.map(n => Math.round(n.at / beat)), [1, 3, 5, 7, 9, 11, 13]);
  assert.ok(taps.every(n => n.velocity < horn[0].velocity && n.length < beat / 2));
});

test('Mozart finales retain the variation, major-key march refrain and quiet-to-tutti entrance', () => {
  const star = score('twinkle-variations');
  const melody = (phrase: ReturnType<typeof score>[number]) => phrase.notes.filter(n => !n.bass);
  assert.deepEqual(melody(star[0]).map(n => n.pitch), [72, 72, 79, 79, 81, 81, 79, 79]);
  const variation = melody(star[6]);
  assert.deepEqual(variation.slice(0, 8).map(n => n.pitch), [74, 72, 71, 72, 71, 72, 71, 72]);
  assert.ok(variation[1].at < melody(star[0])[1].at / 3);
  assert.deepEqual(melody(score('alla-turca')[0]).slice(0, 6).map(n => n.pitch), [81, 83, 85, 81, 83, 85]);
  const figaro = score('figaro-overture');
  assert.ok(figaro.slice(0, 2).every(p => melody(p).every(n => n.program === 48)));
  assert.ok(melody(figaro[2]).some(n => n.program === 60 && n.at === 0));
  assert.ok(melody(figaro[2]).some(n => n.program === 48 && n.velocity > melody(figaro[0])[0].velocity));
  const duration = figaro.reduce((seconds, p) => seconds + p.duration, 0);
  assert.ok(duration >= 12 && duration <= 16);
});

function graph() {
  const starts: number[] = [], stops: number[] = [], levels: number[] = [];
  const context = {
    state: 'running', currentTime: 0, destination: {},
    createPeriodicWave: () => ({}),
    createBufferSource: () => ({ buffer: undefined, connect() {}, disconnect() {},
      start(time: number) { starts.push(time); }, stop() { stops.push(-1); },
    }),
    createGain: () => ({ context, connect() {}, disconnect() {}, gain: {
      value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
      setTargetAtTime(level: number) { levels.push(level); },
    } }),
    createOscillator: () => ({ setPeriodicWave() {}, connect() {}, disconnect() {}, frequency: { value: 0 },
      start(time: number) { starts.push(time); }, stop(time = -1) { stops.push(time); },
    }),
  };
  return { context, starts, stops, levels };
}

test('handoff follows the audio clock, ducking leaves cues alone and stops cancel queued voices', async () => {
  const { context, starts, stops, levels } = graph();
  const player = createMusicPlayer(() => context as unknown as AudioContext, async id => score(id), {
    prepare: phrase => phrase.rendered.length ? {} as AudioBuffer : undefined, dispose() {}, retry() {},
  });
  player.setTune('fur-elise'); await Promise.resolve(); player.frame();
  assert.equal(player.current(), 'fur-elise');
  const count = starts.length; assert.ok(count > 1);
  player.setTune('maidens-prayer'); await Promise.resolve(); player.frame();
  assert.equal(starts.length, count);
  player.voiceStatus('playing'); player.voiceStatus('idle'); assert.ok(levels[0] < levels[1]);
  context.currentTime = score('fur-elise')[0].duration - 0.05;
  player.frame(); assert.equal(player.current(), 'maidens-prayer');
  player.setMuted(true); assert.equal(stops.filter(t => t === -1).length, starts.length);
  player.setHidden(true); player.setMuted(false); player.frame(); assert.equal(player.current(), undefined);
  player.setHidden(false); player.frame(); assert.equal(player.current(), 'maidens-prayer');
  player.dispose(); player.frame(); assert.equal(player.current(), undefined);
});

test('missing music can retry, and a score arriving after disposal never starts', async () => {
  let signal: AbortSignal | undefined, attempts = 0, finish!: (value: ReturnType<typeof score>) => void;
  const { context, starts } = graph();
  const player = createMusicPlayer(() => context as unknown as AudioContext, async (_, scope) => {
    signal = scope; attempts++;
    if (attempts === 1) throw new Error('missing');
    return new Promise(resolve => { finish = resolve; });
  });
  player.setTune('minuet-in-g'); await new Promise(resolve => setImmediate(resolve));
  player.frame(); assert.equal(player.current(), undefined);
  player.retry(); player.dispose(); assert.equal(signal?.aborted, true);
  finish(score('minuet-in-g')); await new Promise(resolve => setImmediate(resolve));
  player.frame(); assert.equal(starts.length, 0);
});

test('motorcycle cue plays once and returns to the patrol tune, including after interruption', async () => {
  const { context } = graph();
  const player = createMusicPlayer(() => context as unknown as AudioContext, async id => score(id), {
    prepare: phrase => phrase.rendered.length ? {} as AudioBuffer : undefined, dispose() {}, retry() {},
  });
  const patrol = openingMusic['police-patrol'], bee = 'flight-of-the-bumblebee';
  assert.equal(patrol, 'minuet-in-g');
  player.setTune(patrol); player.preload(bee); await Promise.resolve(); player.frame();
  assert.equal(player.current(), patrol);
  player.playOnce(bee); assert.equal(player.current(), bee);
  context.currentTime = 1; player.frame(); assert.equal(player.current(), bee);
  context.currentTime = score(bee)[0].duration; player.frame(); assert.equal(player.current(), patrol);
  player.playOnce(bee); player.setHidden(true); player.setHidden(false); player.frame();
  assert.equal(player.current(), patrol);
  player.setMuted(true); player.playOnce(bee); player.setMuted(false); player.frame();
  assert.equal(player.current(), patrol); player.dispose();
});

test('worker audio enters on the music clock and a late phrase cannot play through mute or restart', async () => {
  const { context, starts, stops } = graph();
  let ready = false;
  const player = createMusicPlayer(() => context as unknown as AudioContext, async id => score(id), {
    prepare: () => ready ? {} as AudioBuffer : 'pending', dispose() {}, retry() {},
  });
  player.setTune('minute-waltz'); await Promise.resolve(); player.frame();
  assert.equal(player.current(), undefined);
  player.setMuted(true); ready = true; player.frame(); assert.equal(starts.length, 0);
  player.setMuted(false); player.frame();
  assert.equal(player.renderer(), 'worker'); assert.equal(player.current(), 'minute-waltz');
  assert.deepEqual(starts, [0.015]);
  ready = false; player.restart('traumerei'); await Promise.resolve(); player.frame();
  assert.deepEqual(stops, [-1]); assert.equal(player.current(), undefined);
  player.dispose(); ready = true; player.frame(); assert.equal(starts.length, 1);
});
