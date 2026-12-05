import { Effect, Schedule } from 'effect';
import { createAudio } from '../runtime/audio.ts';
import { createAudioUnlocker } from '../runtime/audio-unlock.ts';
import { closeMissionAudio } from '../runtime/mission-lifecycle.ts';
import { acquireMusicControls } from '../runtime/mission-music.ts';
import { openingMusic } from '../runtime/music-catalog.ts';
import * as preferences from './progress.ts';
import { mountMusicPlayer } from './music-player.ts';

export function runMenuMusic(app: HTMLElement) {
  return Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), e => Effect.sync(() => e.abort()));
    const audio = yield* Effect.acquireRelease(Effect.sync(() => createAudio({})), a => closeMissionAudio('menu', a));
    const unlock = createAudioUnlocker('menu', audio, events.signal);
    let muted = preferences.isMuted();
    const music = yield* acquireMusicControls(app, audio.musicContext, openingMusic.menu, preferences, muted, unlock, events.signal);
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    function sync() {
      sound.setAttribute('aria-pressed', String(muted));
      sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效');
      music.setMasterMuted(muted);
    }
    sync();
    const options = { signal: events.signal };
    sound.addEventListener('click', () => {
      muted = !muted; preferences.setMuted(muted); sync();
      if (!muted) { unlock(); music.retry(); }
    }, options);
    function start() {
      if (!muted && !preferences.isMusicMuted()) { unlock(); music.retry(); }
    }
    app.addEventListener('click', event => {
      if (event.target instanceof Element && !event.target.closest('button, dialog')) start();
    }, options);
    // A return from the Home button can still have transient browser activation.
    if (navigator.userActivation?.isActive) start();
    const enableSound = () => {
      if (muted) { muted = false; preferences.setMuted(false); sync(); }
      if (preferences.isMusicMuted()) music.setMusicMuted(false);
      start();
    };
    const refresh = mountMusicPlayer(app, music, () => muted || preferences.isMusicMuted(), start, enableSound, events.signal);
    return yield* Effect.repeat(Effect.sync(() => { music.frame(); refresh(); }), Schedule.spaced('80 millis'));
  });
}
