import { Effect } from 'effect';
import { releaseAll } from './cleanup.ts';
import { musicTitles, type Tune } from './music-catalog.ts';
import { arrange, type Arrangement } from './music/arrangement.ts';
import { createPhraseAudio, type PhraseAudio } from './music/phrase-audio.ts';
import { readScore, type ScoreNote } from './midi-score.ts';
import type { NarrationStatus } from './narration.ts';

const colors = {
  wood: [0, 1, 0.08, 0.03, 0.36],
  bell: [0, 1, 0.32, 0, 0.12, 0, 0.08],
  piano: [0, 1, 0.42, 0.18, 0.09, 0.04],
  flute: [0, 1, 0.06, 0.12, 0.02],
  strings: [0, 1, 0.36, 0.23, 0.12, 0.05],
  horn: [0, 1, 0.48, 0.2, 0.07],
};
async function loadScore(tune: Tune, signal: AbortSignal) {
  const response = await fetch('/music/' + tune + '.mid', { signal });
  if (!response.ok) throw new Error('Music unavailable: ' + tune);
  return readScore(new Uint8Array(await response.arrayBuffer()));
}

export function createMusicPlayer(context: () => AudioContext | undefined, load = loadScore,
  audio: PhraseAudio = createPhraseAudio()) {
  const requests = new AbortController(), scores = new Map<Tune, Arrangement[]>();
  const loading = new Set<Tune>(), voices = new Set<AudioScheduledSourceNode>();
  let wanted: Tune | undefined, playing: Tune | undefined, nextPhrase = 0, nextTime = 0;
  const waves = new Map<keyof typeof colors, PeriodicWave>();
  let oneShot: Tune | undefined;
  let renderer: 'worker' | 'oscillator' | 'fallback' | undefined;
  let bus: GainNode | undefined, hidden = false, muted = false, ducked = false, failed = false;
  function stop() {
    const output = bus, scheduled = [...voices];
    bus = undefined; voices.clear();
    oneShot = undefined; playing = undefined; renderer = undefined; nextPhrase = 0; nextTime = 0;
    releaseAll([() => output?.disconnect(), ...scheduled.map(voice => () => voice.stop())]);
  }
  function preload(tune: Tune) {
    if (requests.signal.aborted) return;
    if (scores.has(tune) || loading.has(tune)) return;
    loading.add(tune);
    void load(tune, requests.signal).then(score => {
      if (requests.signal.aborted) return;
      const phrases = arrange(tune, score);
      scores.set(tune, phrases);
      const ctx = context();
      if (!muted && !hidden && ctx?.state === 'running') audio.prepare(phrases[0], ctx);
    }).catch(() => { /* Optional music. A later gesture can retry. */ })
      .finally(() => loading.delete(tune));
  }
  function setTune(tune: Tune) { wanted = tune; preload(tune); }
  function sound(ctx: AudioContext, note: ScoreNote, start: number, output: GainNode, instrument: keyof typeof colors) {
    const voice = ctx.createOscillator(), envelope = ctx.createGain();
    function disconnect() { voice.disconnect(); envelope.disconnect(); voices.delete(voice); }
    voice.onended = disconnect;
    try {
      if (note.bass) voice.type = 'triangle';
      else {
        let wave = waves.get(instrument);
        if (!wave) {
          const partials = colors[instrument];
          wave = ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials));
          waves.set(instrument, wave);
        }
        voice.setPeriodicWave(wave);
      }
      voice.frequency.value = 440 * 2 ** ((note.pitch - 69) / 12);
      const peak = note.velocity * (note.bass ? 0.50 : 0.85);
      const end = start + Math.max(0.04, note.length) + 0.055;
      const sustained = !note.bass && (instrument === 'flute' || instrument === 'strings' || instrument === 'horn');
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peak, start + (sustained ? 0.025 : 0.009));
      envelope.gain.exponentialRampToValueAtTime(peak * (sustained ? 0.70 : 0.22), start + (end - start) * 0.65);
      envelope.gain.exponentialRampToValueAtTime(0.001, end);
      voice.connect(envelope); envelope.connect(output);
      voice.start(start); voice.stop(end); voices.add(voice);
    } catch (error) { disconnect(); throw error; }
  }
  const level = () => ducked ? 0.035 : 0.12;
  function frame() {
    if (muted || hidden || failed || requests.signal.aborted || !wanted) return;
    const ctx = context();
    if (ctx?.state !== 'running' || ctx.currentTime + 0.12 < nextTime) return;
    // Schedule one complete phrase on the audio clock. Slow frames never replay missed phrases.
    const requested = oneShot ?? wanted;
    const tune = scores.has(requested) ? requested : playing;
    if (!tune) return;
    const phrases = scores.get(tune)!;
    const index = tune === playing ? nextPhrase : 0;
    const phrase = phrases[index];
    try {
      const prepared = audio.prepare(phrase, ctx);
      if (prepared === 'pending') return;
      if (!bus) { bus = ctx.createGain(); bus.gain.value = level(); bus.connect(ctx.destination); }
      const start = Math.max(ctx.currentTime + 0.015, nextTime);
      if (prepared && prepared !== 'fallback') {
        const source = ctx.createBufferSource();
        source.buffer = prepared;
        source.onended = () => { voices.delete(source); source.disconnect(); };
        try { source.connect(bus); source.start(start); voices.add(source); }
        catch (error) { source.disconnect(); throw error; }
      }
      const live = prepared === 'fallback' ? [...phrase.live, ...phrase.rendered] : phrase.live;
      for (const note of live) sound(ctx, note, start + note.at, bus, note.instrument);
      renderer = prepared === 'fallback' ? 'fallback' : prepared ? 'worker' : 'oscillator';
      playing = tune;
      nextTime = start + phrase.duration;
      nextPhrase = (index + 1) % phrases.length;
      if (nextPhrase === 0) oneShot = undefined;
      const following = scores.get(oneShot ?? wanted);
      if (following) audio.prepare(following[following === phrases ? nextPhrase : 0], ctx);
    } catch { failed = true; stop(); }
  }
  return {
    setTune, preload, frame, current: () => playing, renderer: () => renderer,
    playOnce(tune: Tune) {
      if (muted || hidden || failed || requests.signal.aborted || context()?.state !== 'running' || !scores.has(tune)) return;
      stop(); oneShot = tune; frame();
    },
    retry() { failed = false; audio.retry(); if (wanted) setTune(wanted); },
    setMuted(value: boolean) { muted = value; if (value) stop(); },
    setHidden(value: boolean) { hidden = value; if (value) stop(); },
    restart(tune: Tune) { stop(); setTune(tune); },
    voiceStatus(status: NarrationStatus) {
      ducked = status === 'loading' || status === 'playing';
      if (bus) bus.gain.setTargetAtTime(level(), bus.context.currentTime, ducked ? 0.025 : 0.16);
    },
    dispose() { releaseAll([() => requests.abort(), audio.dispose, stop, () => scores.clear()]); },
  };
}

interface Preferences { isMusicMuted(): boolean; setMusicMuted(value: boolean): void }
export function acquireMusicControls(app: HTMLElement, context: () => AudioContext | undefined, tune: Tune,
  preferences: Preferences, masterMuted: boolean, unlock: () => void, signal: AbortSignal) {
  return Effect.gen(function* () {
    const player = yield* Effect.acquireRelease(Effect.sync(() => createMusicPlayer(context)), p => Effect.sync(p.dispose));
    const button = app.querySelector<HTMLButtonElement>('.music-toggle')!;
    const options = { signal };
    let musicMuted = preferences.isMusicMuted();
    let awaitingGesture = context()?.state !== 'running';
    function sync() {
      player.setMuted(masterMuted || musicMuted);
      button.setAttribute('aria-pressed', String(!musicMuted && (!awaitingGesture || masterMuted)));
    }
    sync(); player.setHidden(document.hidden); player.setTune(tune);
    button.addEventListener('click', () => {
      if (awaitingGesture && !musicMuted && !masterMuted) { unlock(); player.retry(); return; }
      musicMuted = !musicMuted;
      preferences.setMusicMuted(musicMuted); sync();
      if (!musicMuted) { unlock(); player.retry(); }
    }, options);
    document.addEventListener('visibilitychange', () => player.setHidden(document.hidden), options);
    window.addEventListener('pagehide', () => player.setHidden(true), options);
    window.addEventListener('pageshow', () => player.setHidden(document.hidden), options);
    let displayed: Tune | undefined;
    return {
      restart: (next: Tune = tune) => player.restart(next), preload: player.preload, playOnce: player.playOnce, retry: player.retry, setTune: player.setTune, voiceStatus: player.voiceStatus,
      frame() {
        if (awaitingGesture && context()?.state === 'running') { awaitingGesture = false; sync(); }
        player.frame();
        const current = player.current();
        const renderer = player.renderer();
        if (displayed === current && button.dataset.renderer === renderer) return;
        if (renderer) button.dataset.renderer = renderer;
        else delete button.dataset.renderer;
        displayed = current;
        button.title = current ? '背景音樂 · ' + musicTitles[current] : '背景音樂';
        button.dataset.tune = current ?? '';
      },
      setMasterMuted(value: boolean) { masterMuted = value; sync(); },
    };
  });
}
