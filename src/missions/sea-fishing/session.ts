import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { fishingPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint, dragHintCycleLength } from '../../runtime/drag-hint.ts';
import { ambience, createAudio } from '../../runtime/audio.ts';
import { basketOnShelf, catchInBasket, firstCrabInside, schoolX, secondDip, trawlCatch, unloadStages } from './domain/site.ts';
import { kittenHeadLift, crossingCenter } from './domain/harbor.ts';
import { advance, fraction, canReplay, createFishing, type FishingState, grab, homecomingTime, progress, release, secondTune, showStart, type Stage, stages, boat, parking, times } from './domain/fishing.ts';
import { drag, type Held } from './domain/gesture.ts';
import type { FishingScene } from './scene.ts';
import { mountFishingUI, names } from './ui.ts';
import { fishingIcons, fishingNames } from '../../app/fishing-art.ts';

export function createFishingAudio(context?: AudioContext) {
  return createAudio({
    lap: ambience('quay-lap', 0.25), shallows: ambience('shoal-ripple'), returning: ambience('wake', 0.25), fry: ambience('school-swim', 0.25),
    gull: ambience('distant-gull', 0.25), sailboat: ambience('shoal-ripple', 0.25),
    speedboat: ambience('skiff-wake', 0.25), claws: ambience('crab-crawl', 0.25),
    skiff: 'skiff-wake', sail: 'wake', crabWake: 'crab-wake', trawlWake: 'trawl-wake',
    dockWake: { clip: 'trawl-wake', rate: 1, trim: 0.5 },
    skiffMoor: 'skiff-moor', netMoor: 'mooring', crabMoor: 'crab-moor',
    trawlMoor: { clip: 'mooring', rate: 0.95, trim: 1 },
    school: 'school-swim', farSchool: { clip: 'school-swim', rate: 1, trim: 0.8 },
    crawl: 'crab-crawl', fill: { clip: 'trawl-full', rate: 1.04, trim: 0.76 }, fullNet: 'trawl-full',
    splash: 'splash', net: 'net-splash', farNet: { clip: 'net-splash', rate: 1, trim: 0.8 },
    trawl: 'trawl-set', trap: 'trap-splash',
    unfold: { clip: 'net-open', rate: 1.04, trim: 1 }, farUnfold: { clip: 'net-open', rate: 1.04, trim: 0.8 },
    bite: 'bobber', reel: 'reel', pot: 'crab-pot', drain: 'wet-net', drum: { clip: 'tow-winch', rate: 0.95, trim: 1 },
    farDrain: { clip: 'wet-net', rate: 1, trim: 0.8 }, farHaul: { clip: 'fish-haul', rate: 1, trim: 0.8 },
    landed: 'catch', secondFish: { clip: 'second-fish', rate: 1, trim: 0.84 },
    haul: 'fish-haul', trawlCatch: 'trawl-catch', crabs: 'crabs',
    skiffBasket: 'skiff-basket', basket: 'fish-basket', crabBasket: 'crab-basket', cat: 'harbor-cat',
  }, context);
}

const sounds: Partial<Record<Stage, Parameters<ReturnType<typeof createFishingAudio>['play']>[0]>> = {
  bite: 'splash', 'bite-last': 'splash', crawl: 'trap', tow: 'trawl',
  land: 'reel', 'land-last': 'reel', empty: 'pot', hoist: 'drum',
};

const dockSounds = {
  'skiff-unload': { moor: 'skiffMoor', basket: 'skiffBasket' },
  'net-unload': { moor: 'netMoor', basket: 'basket' },
  'crab-unload': { moor: 'crabMoor', basket: 'crabBasket' },
  unload: { moor: 'trawlMoor', basket: 'basket' },
} as const;

const crawlStart = times.crawl * firstCrabInside - 0.12;

export function fishingSound(s: FishingState, next: FishingState, reducedMotion = false) {
  if (s.phase === 'land' || s.phase === 'land-last' || s.phase === 'tip' || s.phase === 'empty' || s.phase === 'hoist') {
    const contact = catchInBasket[s.phase];
    if (fraction(s, s.phase) < contact && fraction(next, s.phase) >= contact) {
      if (s.phase === 'empty') return 'crabs';
      if (s.phase === 'hoist') return 'trawlCatch';
      if (s.phase === 'tip') return s.school === 0 ? 'farHaul' : 'haul';
      return s.phase === 'land-last' ? 'secondFish' : 'landed';
    }
  }
  if (s.phase === 'tow') {
    // If one update crosses both schools, play only the latest catch.
    for (let i = schoolX.length - 1; i >= 0; i--) {
      if (trawlCatch(s, i) < 0.5 && trawlCatch(next, i) >= 0.5) return i === 0 ? 'fill' : 'fullNet';
    }
  }
  if (s.phase !== next.phase) {
    if (next.phase === 'gather') return s.school === 0 ? 'farNet' : 'net';
    if (next.phase === 'tip') return s.school === 0 ? 'farDrain' : 'drain';
    return sounds[next.phase];
  }
  // Finish these cues before the instructions for lowering or lifting the gear.
  if (s.phase === 'unfold' && s.elapsed < 0.54 && next.elapsed >= 0.54) return s.school === 0 ? 'farUnfold' : 'unfold';
  if (s.phase === 'gather' && fraction(s, 'gather') < 0.65 && fraction(next, 'gather') >= 0.65) {
    return s.school === 0 ? 'farSchool' : 'school';
  }
  if (s.phase === 'crawl' && s.elapsed < crawlStart && next.elapsed >= crawlStart) return 'crawl';
  // Leave room for the catch announcement on the way home and the mooring at the dock.
  if (s.phase === 'skiff-home' && s.elapsed < 1.6 && next.elapsed >= 1.6) return 'lap';
  if (s.phase === 'crab-home' && s.elapsed < 1.8 && next.elapsed >= 1.8) return 'shallows';
  if (s.phase === 'net-out' && s.elapsed < 0.45 && next.elapsed >= 0.45) return 'lap';
  if (s.phase === 'crab-out' && s.elapsed < 0.45 && next.elapsed >= 0.45) return 'gull';
  if (!reducedMotion && s.phase === 'hoist' && fraction(s, 'hoist') < 0.55 && fraction(next, 'hoist') >= 0.55) return 'fry';
  if (s.phase === 'sail' && s.travel === 0 && next.travel > 0) return 'skiff';
  if (s.phase === 'dock' && s.travel === 0 && next.travel > 0) return 'dockWake';
  if (s.phase === 'net-in' && s.elapsed < 0.55 && next.elapsed >= 0.55) return 'sail';
  if ((s.phase === 'crab-in' || s.phase === 'trawl-in') && s.elapsed < 0.65 && next.elapsed >= 0.65) {
    return s.phase === 'crab-in' ? 'crabWake' : 'trawlWake';
  }
  if (s.phase === 'complete') {
    if (reducedMotion) return;
    // The first child leans over the basket between the first passing boat and the crabs.
    const shore = showStart + 8.5;
    if (s.elapsed < shore && next.elapsed >= shore && next.elapsed < shore + 0.2) return 'lap';
    const start = showStart + kittenHeadLift.start;
    if (s.elapsed < start && next.elapsed >= start && next.elapsed < showStart + kittenHeadLift.end) return 'cat';
    // Both crabs rise together on the completion clock, before the kitten reacts.
    if (s.elapsed < 14.3 && next.elapsed >= 14.3 && next.elapsed < 14.5) return 'claws';
    const { kind, center } = crossingCenter(s.round, next.elapsed);
    if (s.elapsed < center && next.elapsed >= center && next.elapsed < center + 0.2) {
      return kind === 'yacht' ? 'returning' : kind;
    }
    return;
  }
  if ((s.phase === 'bite' || s.phase === 'bite-last') &&
      fraction(s, s.phase) < secondDip && fraction(next, s.phase) >= secondDip) return 'bite';
  const unloading = unloadStages[boat(s.phase)];
  if (s.phase === unloading) {
    if (s.elapsed === 0 && next.elapsed > 0) return dockSounds[unloading].moor;
    if (fraction(s, unloading) < basketOnShelf && fraction(next, unloading) >= basketOnShelf) return dockSounds[unloading].basket;
  }
}

const homecomingMusic = 'barcarolle';
export const fishingMusic = (s: FishingState) => secondTune(s) ? homecomingMusic : openingMusic['sea-fishing'];

export function createFishingSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = fishingPersistence) {
  const params = new URLSearchParams(location.search),
    query = params.get('stage'),
    phase: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'intro';
  const devKey = `town-crew:fishing:dev:v1:${location.search}`, restored = fresh ? undefined : persistence.load(dev, devKey);
  const orderKeys = ['firstFish', 'school'] as const;
  const order = { firstFish: 0, school: 0 } as Record<typeof orderKeys[number], 0 | 1>;
  if (dev) for (const k of orderKeys) order[k] = params.get(k) === '1' ? 1 : 0;
  const pair = params.get('pair');
  let state = restored ?? createFishing(phase, dev ? {
    layout: params.get('layout') === '1' ? 1 : 0, pair: pair === '1' ? 1 : pair === '2' ? 2 : 0,
  } : persistence.newRound(), order);
  if (!dev && restored) persistence.rememberRound(state.round);
  function save() {
    persistence.save(dev, devKey, state);
  }
  mountFishingUI(app, dev);
  const connect = (scene: FishingScene, audio: ReturnType<typeof createFishingAudio>) =>
    Effect.gen(function* () {
      const events = yield* Effect.acquireRelease(
          Effect.sync(() => new AbortController()),
          (value) => Effect.sync(() => value.abort()),
        ),
        options = { signal: events.signal };
      const hint = yield* Effect.acquireRelease(
        Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)),
        (value) => Effect.sync(() => value.dispose()),
      );
      let time = 0, choiceTime = 0, muted = persistence.isMuted();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      let wasReduced = reduced.matches;
      const unlockAudio = createAudioUnlocker('sea-fishing', audio, events.signal, dev);
      const music = yield* acquireMusicControls(
        app,
        audio,
        fishingMusic(state),
        persistence,
        muted,
        unlockAudio,
        events.signal,
      );
      music.preload(homecomingMusic);
      const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, {
        muted,
        restored: !!restored,
        signal: events.signal,
        onStatus: music.voiceStatus,
      });
      yield* Effect.addFinalizer(() => Effect.sync(save));
      audio.setMuted(muted);
      const unlock = () => {
        unlockAudio();
        music.retry();
        narration.unlock();
      };
      function update(next: typeof state) {
        if (next === state) return;
        if (state.phase !== 'complete') narration.update(next);
        const phaseChanged = next.phase !== state.phase, changedTune = secondTune(next) !== secondTune(state);
        if (changedTune) music.restart(fishingMusic(next));
        const cue = fishingSound(state, next, reduced.matches);
        if (cue) audio.play(cue);
        if (phaseChanged) {
          choiceTime = 0;
          if (next.phase === 'complete' && !dev) persistence.markCompleted();
        }
        state = next;
        if (phaseChanged || changedTune) save();
      }
      function local(e: PointerEvent) {
        const rect = scene.canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      }
      const pointer = bindPrimaryDrag<Held>(scene.canvas, {
        start(event) {
          unlock();
          const task = scene.task(state), start = local(event);
          if (!task || !scene.hit(state, start, task)) return;
          update(grab(state));
          choiceTime = 0;
          return { ...task, phase: state.phase, start, travel: state.travel, offset: state.offset };
        },
        move(event, held) {
          update(drag(state, held, local(event)));
        },
        end(held, cancelled) {
          if (held.phase === state.phase) update(release(state, cancelled));
          save();
        },
      }, events.signal);
      yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
      const restart = () => {
        unlock();
        pointer.cancel();
        state = createFishing('intro', dev ? state.round : persistence.newRound(state.round));
        choiceTime = 0;
        music.restart(fishingMusic(state));
        audio.stop(); narration.restart(state);
        save();
      };
      app.querySelectorAll('.restart, .finish-restart').forEach((b) => b.addEventListener('click', restart, options));
      app.querySelectorAll('.home, .finish-home').forEach((b) =>
        b.addEventListener('click', () => {
          pointer.cancel();
          save();
          onHome();
        }, options)
      );
      const sound = app.querySelector<HTMLButtonElement>('.sound')!;
      function syncSound() {
        sound.setAttribute('aria-pressed', String(muted));
        sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效');
      }
      syncSound();
      sound.addEventListener('click', () => {
        unlock();
        muted = !muted;
        persistence.setMuted(muted);
        audio.setMuted(muted);
        music.setMasterMuted(muted);
        narration.setMuted(muted);
        syncSound();
      }, options);
      app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
        unlock();
        muted = false;
        persistence.setMuted(false);
        audio.setMuted(false);
        music.setMasterMuted(false);
        narration.setMuted(false);
        syncSound();
        narration.replay();
      }, options);
      const control = (id: string) => app.querySelector<HTMLSelectElement>('#' + id);
      const reset = () => {
        pointer.cancel();
        for (const key of orderKeys) order[key] = Number(control(key)?.value ?? state[key] ?? order[key]) === 1 ? 1 : 0;
        state = createFishing(control('stage')!.value as Stage, {
          layout: (control('layout')?.value ?? String(state.round.layout)) === '1' ? 1 : 0,
          pair: Number(control('pair')!.value) as 0 | 1 | 2,
        }, order);
        choiceTime = 0;
        music.restart(fishingMusic(state));
        audio.stop(); narration.restart(state);
        save();
      };
      for (const id of ['stage', 'layout', 'pair', ...orderKeys]) control(id)?.addEventListener('change', reset, options);
      app.querySelector('.reset-stage')?.addEventListener('click', reset, options);
      document.addEventListener('visibilitychange', () => {
        previous = performance.now();
        if (document.hidden) save();
      }, options);
      window.addEventListener('pagehide', save, options);
      app.querySelector('.loading')!.remove();
      const goals = [...app.querySelectorAll<HTMLElement>('.fishing-goal')], source = app.querySelector<HTMLElement>('.fishing-source')!;
      const label = (selector: string, text: string) => {
        const node = app.querySelector(selector);
        if (node && node.textContent !== text) node.textContent = text;
      };
      let displayed = '';
      const finish = app.querySelector<HTMLElement>('.finish-actions')!;
      const place = (node: HTMLElement, p: { x: number; y: number }) => {
        node.style.left = p.x + 'px';
        node.style.top = p.y + 'px';
      };
      let previous = performance.now();
      function animate(now: number) {
        const elapsed = document.hidden ? 0 : Math.max(0, (now - previous) / 1000);
        const dt = Math.min(elapsed, 0.1);
        previous = now;
        time += dt;
        update(advance(state, state.phase === 'complete' ? elapsed : dt));
        music.frame(homecomingTime(state));
        const held = pointer.context();
        if (held && (held.phase !== state.phase || state.action !== 'dragging')) pointer.cancel();
        scene.render(state, time);
        const task = scene.task(state);
        if (wasReduced !== reduced.matches) {
          choiceTime = 0;
          wasReduced = reduced.matches;
        }
        if (task && !reduced.matches && state.action === 'ready') choiceTime += dt;
        const { phase, action, round } = state;
        source.hidden = !task;
        if (task) place(source, task.from);
        goals.forEach((node, i) => {
          const g = parking(phase) ? undefined : task?.goals[i];
          node.hidden = !g;
          if (!task || !g) return;
          place(node, g);
          node.dataset.goal = String(i);
          node.dataset.active = String(state.contact && (task.goals.length === 1 || i === Number(state.offset > 0)));
          node.style.width = Math.max(30, task.size) + 'px';
          node.style.height = node.style.width;
        });
        const target = task?.goals[Math.floor(choiceTime / dragHintCycleLength({})) % task.goals.length];
        hint.update(
          task && target && action === 'ready'
            ? {
              from: task.from,
              handSide: ['cast', 'again', 'reel', 'reel-last', 'pull'].includes(phase)
                ? (task.from.x > scene.canvas.clientWidth / 2 ? 'left' : 'right') : undefined,
              to: target,
              label: names[phase],
              direction: Math.abs(target.y - task.from.y) > Math.abs(target.x - task.from.x) ? 'up' : target.x >= task.from.x ? 'right' : 'left',
            }
            : undefined,
          time,
        );
        const done = phase === 'complete';
        const hideFinish = !(canReplay(state) || (done && reduced.matches));
        if (finish.hidden !== hideFinish) finish.hidden = hideFinish;
        const value = done ? 100 : Math.min(99, Math.round(progress(state) * 100));
        app.querySelector<HTMLElement>('.progress > span')!.style.width = value + '%';
        app.querySelector('.progress')!.setAttribute('aria-valuenow', String(value));
        label('.house-instruction', narration.text() ?? names[phase]);
        scene.canvas.style.cursor = action === 'dragging' ? 'grabbing' : task ? 'grab' : 'default';
        app.dataset.action = action;
        app.dataset.travel = String(state.travel);
        if (displayed !== phase + round.layout + round.pair) {
          displayed = phase + round.layout + round.pair;
          app.dataset.phase = phase;
          app.dataset.layout = String(round.layout);
          app.dataset.pair = String(round.pair);
          const v = boat(phase);
          label('#vehicle-name', done ? names.complete : fishingNames[v]);
          app.querySelector('.badge-icon')!.innerHTML = fishingIcons[v];
          app.querySelectorAll<HTMLElement>('[data-step]').forEach((node, i) => {
            node.dataset.state = done || i < v ? 'done' : i === v ? 'active' : 'upcoming';
          });
          if (dev) {
            control('stage')!.value = phase;
            control('layout')!.value = String(round.layout);
            control('pair')!.value = String(round.pair);
            for (const key of orderKeys) {
              order[key] = state[key] ?? order[key];
              control(key)!.value = String(order[key]);
            }
            label('#phase', names[phase]);
          }
        }
        if (dev) label('#action', action);
      }
      narration.start();
      return withAutosave('sea-fishing', runFrameLoop('sea-fishing', animate), save, 700);
    });
  return { connect, save };
}
