import { Effect } from 'effect';
import type { AudioOutput } from './audio.ts';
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
  let renderer: 'worker' | 'oscillator' | 'fallback' | undefined;
  let bus: GainNode | undefined, hidden = false, muted = false, ducked = false, failed = false;
  // The menu can borrow this same audio graph for a single, seekable pass.
  let preview: { tune: Tune; offset: number; running: boolean; origin?: number; scheduledTo: number; last: boolean } | undefined;
  const unavailable = new Set<Tune>();
  function position() {
    if (!preview) return 0;
    if (preview.origin === undefined) return preview.offset;
    return Math.max(preview.offset, Math.min(preview.scheduledTo, (context()?.currentTime ?? 0) - preview.origin));
  }
  function stop() {
    if (preview) {
      preview.offset = position();
      preview.origin = undefined;
      preview.last = false;
    }
    const output = bus, scheduled = [...voices];
    bus = undefined; voices.clear();
    playing = undefined; renderer = undefined; nextPhrase = 0; nextTime = 0;
    releaseAll([() => output?.disconnect(), ...scheduled.map(voice => () => voice.stop())]);
  }
  function preload(tune: Tune, warmOpening = true) {
    if (requests.signal.aborted) return;
    if (scores.has(tune) || loading.has(tune)) return;
    loading.add(tune);
    void load(tune, requests.signal).then(score => {
      if (requests.signal.aborted) return;
      const phrases = arrange(tune, score);
      scores.set(tune, phrases);
      const ctx = context();
      if (warmOpening && (!preview || preview.tune === tune) && !muted && !hidden && ctx?.state === 'running') audio.prepare(phrases[0], ctx);
    }).catch(() => { if (!requests.signal.aborted) unavailable.add(tune); })
      .finally(() => loading.delete(tune));
  }
  function setTune(tune: Tune) { wanted = tune; preload(tune); }
  function leavePreview() {
    const completed = preview && scores.get(preview.tune);
    if (completed && preview?.tune !== wanted) audio.release(completed);
    preview = undefined;
  }
  function audition(tune: Tune, offset: number, running: boolean) {
    stop();
    if (preview?.tune !== tune) leavePreview();
    preview = { tune, offset, scheduledTo: offset, running, last: false };
    unavailable.delete(tune);
    failed = false;
    preload(tune, false);
  }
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
      const sustained = !note.bass && (instrument === 'strings' || instrument === 'horn');
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peak, start + (sustained ? 0.025 : 0.009));
      envelope.gain.exponentialRampToValueAtTime(peak * (sustained ? 0.70 : 0.22), start + (end - start) * 0.65);
      envelope.gain.exponentialRampToValueAtTime(0.001, end);
      voice.connect(envelope); envelope.connect(output);
      voice.start(start); voice.stop(end); voices.add(voice);
    } catch (error) { disconnect(); throw error; }
  }
  const level = () => ducked ? 0.035 : 0.12;
  function frame(sceneSeconds?: number) {
    if (muted || hidden || failed || requests.signal.aborted || !wanted || (preview && (!preview.running || preview.last))) return;
    const ctx = context();
    if (ctx?.state !== 'running' || ctx.currentTime + 0.12 < nextTime) return;
    // Schedule one complete phrase on the audio clock. Slow frames never replay missed phrases.
    const requested = preview?.tune ?? wanted;
    const tune = scores.has(requested) ? requested : playing;
    if (!tune) return;
    const phrases = scores.get(tune)!;
    let index = tune === playing ? nextPhrase : 0;
    let skip = 0;
    // A scored scene supplies its foreground clock. A late render, unmute or reload can
    // enter mid-phrase; normal background music still uses the queued phrase boundary.
    const catchUp = !preview && sceneSeconds !== undefined && tune === wanted && (!playing || nextTime < ctx.currentTime);
    if ((preview && !playing) || catchUp) {
      skip = preview ? preview.offset : sceneSeconds!;
      index = 0;
      while (index + 1 < phrases.length && skip >= phrases[index].duration) {
        skip -= phrases[index].duration;
        index++;
      }
      if (skip >= phrases[index].duration - 1e-7) {
        if (preview) { preview.last = true; nextTime = ctx.currentTime; }
        return;
      }
    }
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
        try { source.connect(bus); source.start(start, skip); voices.add(source); }
        catch (error) { source.disconnect(); throw error; }
      }
      const live = prepared === 'fallback' ? [...phrase.live, ...phrase.rendered] : phrase.live;
      for (const note of live) {
        const elapsed = Math.max(0, skip - note.at);
        if (elapsed < note.length) sound(ctx, elapsed ? { ...note, length: note.length - elapsed } : note,
          start + Math.max(0, note.at - skip), bus, note.instrument);
      }
      renderer = prepared === 'fallback' ? 'fallback' : prepared ? 'worker' : 'oscillator';
      playing = tune;
      nextTime = start + phrase.duration - skip;
      nextPhrase = (index + 1) % phrases.length;
      if (preview) {
        const from = preview.origin === undefined ? preview.offset : preview.scheduledTo;
        preview.origin = start - from;
        preview.scheduledTo = from + phrase.duration - skip;
        preview.last = nextPhrase === 0;
      }
      const following = scores.get(requested);
      if (following && !preview?.last) audio.prepare(following[following === phrases ? nextPhrase : 0], ctx);
    } catch { failed = true; stop(); }
  }
  return {
    setTune, preload, frame, current: () => playing, renderer: () => renderer,
    audition,
    endAudition() {
      stop(); leavePreview(); failed = false;
      if (wanted) preload(wanted);
    },
    auditionStatus() {
      if (!preview) return;
      return { position: position(), duration: scores.get(preview.tune)?.reduce((seconds, phrase) => seconds + phrase.duration, 0),
        ended: preview.last && (context()?.currentTime ?? 0) >= nextTime,
        audible: !!playing && context()?.state === 'running', error: failed || unavailable.has(preview.tune) };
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
export function acquireMusicControls(app: HTMLElement, output: AudioOutput, tune: Tune,
  preferences: Preferences, masterMuted: boolean, unlock: () => void, signal: AbortSignal) {
  return Effect.gen(function* () {
    const context = output.musicContext;
    const player = yield* Effect.acquireRelease(Effect.sync(() => createMusicPlayer(context)), p => Effect.sync(p.dispose));
    const button = app.querySelector<HTMLButtonElement>('.music-toggle')!;
    const options = { signal };
    let musicMuted = preferences.isMusicMuted();
    let awaitingGesture = context()?.state !== 'running';
    function sync() {
      player.setMuted(masterMuted || musicMuted);
      button.setAttribute('aria-pressed', String(!musicMuted && (!awaitingGesture || masterMuted)));
    }
    function setMusicMuted(value: boolean) {
      musicMuted = value;
      preferences.setMusicMuted(value); sync();
    }
    function setHidden(hidden: boolean) {
      output.setHidden(hidden);
      player.setHidden(hidden);
    }
    sync(); setHidden(document.hidden); player.setTune(tune);
    button.addEventListener('click', () => {
      if (awaitingGesture && !musicMuted && !masterMuted) { unlock(); player.retry(); return; }
      setMusicMuted(!musicMuted);
      if (!musicMuted) { unlock(); player.retry(); }
    }, options);
    document.addEventListener('visibilitychange', () => setHidden(document.hidden), options);
    window.addEventListener('pagehide', () => setHidden(true), options);
    window.addEventListener('pageshow', () => setHidden(document.hidden), options);
    let displayed: Tune | undefined;
    return {
      restart: (next: Tune = tune) => player.restart(next), preload: player.preload, retry: player.retry, setTune: player.setTune,
      voiceStatus(status: NarrationStatus) { output.voiceStatus(status); player.voiceStatus(status); },
      audition: player.audition, endAudition: player.endAudition, auditionStatus: player.auditionStatus,
      frame(sceneSeconds?: number) {
        if (awaitingGesture && context()?.state === 'running') { awaitingGesture = false; sync(); }
        player.frame(sceneSeconds);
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
      setMusicMuted,
    };
  });
}
