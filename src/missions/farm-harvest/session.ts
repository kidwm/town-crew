import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { farmPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint, dragHintCycleLength } from '../../runtime/drag-hint.ts';
import { createFarmAudio } from './audio.ts';
import {
  advance,
  createFarm,
  type FarmState,
  fraction,
  grab,
  lifting,
  other,
  progress,
  release,
  type Row,
  secondTune,
  type Stage,
  stages,
  times,
} from './domain/farm.ts';
import { drag, type Held } from './domain/gesture.ts';
import {
  baleContact, baleOnDeck, balerClosed, carryTurnStart, combineExitStart, crop, dockTurnStart, emptyClampLowering,
  fieldTurnStart, headerLowering, headerRaised, loaderTurnedOut, pipeStowed, tractorExitStart, vehicle,
} from './domain/site.ts';
import type { FarmScene } from './scene.ts';
import { mountFarmUI, names } from './ui.ts';
import { farmIcons, farmNames } from '../../app/farm-art.ts';

export { createFarmAudio };
const cuttingMarks = [0.03, 0.32, 0.61];
const lastCuttingMark = 0.9;

export function farmSound(s: FarmState, next: FarmState, reducedMotion = false) {
  if ((s.phase === 'align' || s.phase === 'turn') && s.cutFirst) {
    const start = headerLowering[s.phase];
    if (fraction(s, s.phase) < start && fraction(next, s.phase) >= start) {
      // On a turn the cutter lifts from the finished row and lowers into the next.
      const row = s.phase === 'align' ? s.cutFirst : other(s.cutFirst);
      return row === 'far' ? 'farHeader' : 'header';
    }
  }
  if ((s.phase === 'bale' || s.phase === 'again') && s.baleFirst) {
    const row = s.phase === 'bale' ? s.baleFirst : other(s.baleFirst);
    if (crop(s, row).roll === 0 && crop(next, row).roll > 0) return row === 'far' ? 'farPickup' : 'pickup';
  }
  if ((s.phase === 'place' || s.phase === 'place-last') &&
      fraction(s, s.phase) < baleOnDeck && fraction(next, s.phase) >= baleOnDeck) {
    return s.phase === 'place-last' ? 'lastBale' : 'placed';
  }
  if ((s.phase === 'roll' || s.phase === 'roll-last') && s.baleFirst &&
      fraction(s, s.phase) < baleContact && fraction(next, s.phase) >= baleContact) {
    if (s.phase === 'roll-last') return other(s.baleFirst) === 'far' ? 'farLastRolled' : 'lastRolled';
    return s.baleFirst === 'far' ? 'farRolled' : 'rolled';
  }
  if (s.phase === next.phase) {
    // Only the first approach passes two standing rows. Reduced motion freezes the stalks.
    if (!reducedMotion && s.phase === 'align' && s.elapsed < 0.15 && next.elapsed >= 0.15) return 'breeze';
    if (s.phase === 'truck-in' && s.elapsed < 0.55 && next.elapsed >= 0.55 && next.elapsed < 0.75) return 'bird';
    if (s.phase === 'tractor-in' && s.elapsed < 1.45 && next.elapsed >= 1.45 && next.elapsed < 1.6) return 'tractorStop';
    if (s.phase === 'flat-in') {
      if (s.elapsed < 0.7 && next.elapsed >= 0.7 && next.elapsed < 0.9) return 'bird';
      if (s.elapsed < 1.66 && next.elapsed >= 1.66 && next.elapsed < 1.81) return 'flatbedStop';
    }
    if (s.phase === 'loader-in' && s.elapsed < 1.51 && next.elapsed >= 1.51 && next.elapsed < 1.66) return 'loaderStop';
    // The hay starts rustling 0.22 s before the grip closes at 1.76 s.
    if ((s.phase === 'clamp' || s.phase === 'clamp-last') && s.loadFirst && s.elapsed < 1.54 && next.elapsed >= 1.54) {
      const row = s.phase === 'clamp' ? s.loadFirst : other(s.loadFirst);
      return row === 'far' ? 'farGrip' : 'grip';
    }
    if ((s.phase === 'carry' || s.phase === 'carry-last') && s.loadFirst && s.travel < carryTurnStart && next.travel >= carryTurnStart) {
      const row = s.phase === 'carry' ? s.loadFirst : other(s.loadFirst);
      if (row === 'far') return 'farCarry';
    }
    // The implement and the following turn or departure share the row just finished.
    if ((s.phase === 'turn' || s.phase === 'dock') && s.cutFirst) {
      const row = s.phase === 'turn' ? s.cutFirst : other(s.cutFirst);
      const raise = times[s.phase] * headerRaised[s.phase] - 0.4;
      if (s.elapsed < raise && next.elapsed >= raise) return row === 'far' ? 'farRaise' : 'raise';
      const turn = times[s.phase] * (s.phase === 'dock' ? dockTurnStart : fieldTurnStart) + 0.2;
      if (s.elapsed < turn && next.elapsed >= turn) return row === 'far' ? 'farCombineTurn' : 'combineTurn';
    }
    if ((s.phase === 'tractor-turn' || s.phase === 'tractor-out') && s.baleFirst) {
      const turning = s.phase === 'tractor-turn', row = turning ? s.baleFirst : other(s.baleFirst);
      const close = times[s.phase] * balerClosed - 0.3;
      if (s.elapsed < close && next.elapsed >= close) return row === 'far' ? 'farCloseGate' : 'closeGate';
      const move = turning ? times[s.phase] * fieldTurnStart + 0.2 : times[s.phase] * tractorExitStart + 0.3;
      if (s.elapsed < move && next.elapsed >= move) {
        if (turning) return row === 'far' ? 'farTractorTurn' : 'tractorTurn';
        return row === 'far' ? 'farTractorDepart' : 'tractorDepart';
      }
    }
    // Give the truck brake a head start even when the pipe is dragged immediately.
    if (s.phase === 'pipe' && s.travel < 0.2 && next.travel >= 0.2) return 'pipe';
    if (s.phase === 'combine-out') {
      // The tube lands in its cradle 0.4 seconds into the clip.
      const start = pipeStowed * times[s.phase] - 0.4;
      if (s.elapsed < start && next.elapsed >= start) return 'stow';
      const depart = times[s.phase] * combineExitStart + 0.3;
      if (s.elapsed < depart && next.elapsed >= depart) return 'combineDepart';
    }
    if ((s.phase === 'retreat' || s.phase === 'loader-out') && !emptyClampLowering(s) && emptyClampLowering(next)) return 'lower';
    if (s.phase === 'loader-out' && fraction(s, 'loader-out') < loaderTurnedOut && fraction(next, 'loader-out') >= loaderTurnedOut) return 'loaderDepart';
    // Place the last click as the second strap pulls tight at 1.45 s.
    if (s.phase === 'secure' && s.elapsed < 0.93 && next.elapsed >= 0.93) return 'strap';
    if (s.phase === 'haul' && s.travel === 0 && next.travel > 0) return 'haul';
    if (s.phase === 'dispatch' && s.travel === 0 && next.travel > 0) return 'flatbedDepart';
    if ((s.phase === 'cut' || s.phase === 'back') && s.cutFirst && next.travel > s.travel) {
      // The header clears the field well before the combine finishes its pass.
      const row = s.phase === 'cut' ? s.cutFirst : other(s.cutFirst);
      const before = crop(s, row).grain, after = crop(next, row).grain;
      if (after >= 1) return;
      if (before < lastCuttingMark && after >= lastCuttingMark) return row === 'far' ? 'farLastStalks' : 'lastStalks';
      if (cuttingMarks.some(at => before < at && after >= at)) return row === 'far' ? 'farStalks' : 'stalks';
    }
    if (s.phase === 'unload') {
      const pour = Math.floor((next.elapsed - 0.15) / 1.1);
      if (pour > Math.floor((s.elapsed - 0.15) / 1.1)) {
        if (pour === 0) return 'firstGrain';
        return pour === 2 ? 'lastGrain' : 'grain';
      }
    }
    return;
  }
  if (lifting(s.phase) && s.baleFirst) {
    const row = s.phase === 'gate' ? s.baleFirst : other(s.baleFirst);
    return row === 'far' ? 'farGate' : 'gate';
  }
  if (next.phase === 'place' || next.phase === 'place-last') return 'lift';
  if (next.phase === 'pipe') return 'parked';
  if (s.phase === 'dispatch' && next.phase === 'depart') return s.round.pet;
}

export const farmMusic = (s: FarmState) => secondTune(s) ? 'country-dance' : openingMusic['farm-harvest'];

export function createFarmSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = farmPersistence) {
  const params = new URLSearchParams(location.search),
    query = params.get('stage'),
    phase: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'intro';
  const devKey = `town-crew:farm:dev:v1:${location.search}`, restored = fresh ? undefined : persistence.load(dev, devKey);
  const order = { cutFirst: 'near', baleFirst: 'near', loadFirst: 'near' } as Record<'cutFirst' | 'baleFirst' | 'loadFirst', Row>;
  const orderKeys = Object.keys(order) as (keyof typeof order)[];
  if (dev) { for (const k of orderKeys) if (params.get(k) === 'far') order[k] = 'far'; }
  let state = restored ?? createFarm(
    phase,
    dev
      ? {
        layout: params.get('layout') === '1' ? 1 : 0,
        pet: params.get('pet') === 'cat' ? 'cat' : 'dog',
      }
      : persistence.newRound(),
    order,
  );
  if (!dev && restored) persistence.rememberRound(state.round);
  function save() {
    persistence.save(dev, devKey, state);
  }
  mountFarmUI(app, dev);
  const connect = (scene: FarmScene, audio: ReturnType<typeof createFarmAudio>) =>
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
      let previous = performance.now(), time = 0, choiceTime = 0, muted = persistence.isMuted();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      let wasReduced = reduced.matches;
      const unlockAudio = createAudioUnlocker('farm-harvest', audio, events.signal, dev);
      const music = yield* acquireMusicControls(
        app,
        audio,
        farmMusic(state),
        persistence,
        muted,
        unlockAudio,
        events.signal,
      );
      music.preload('country-dance');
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
        narration.update(next);
        const phaseChanged = next.phase !== state.phase, changedTune = secondTune(next) !== secondTune(state);
        if (changedTune) music.restart(farmMusic(next));
        const cue = farmSound(state, next, reduced.matches);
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
          return { ...task, phase: state.phase, start, travel: state.travel };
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
        state = createFarm('intro', dev ? state.round : persistence.newRound(state.round));
        choiceTime = 0;
        music.restart(farmMusic(state));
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
        for (const key of orderKeys) order[key] = (control(key)?.value ?? state[key] ?? order[key]) as Row;
        state = createFarm(control('stage')!.value as Stage, {
          layout: (control('layout')?.value ?? String(state.round.layout)) === '1' ? 1 : 0,
          pet: (control('pet')?.value ?? state.round.pet) === 'cat' ? 'cat' : 'dog',
        }, order);
        choiceTime = 0;
        music.restart(farmMusic(state));
        audio.stop(); narration.restart(state);
        save();
      };
      for (const id of ['stage', 'layout', 'pet', ...orderKeys]) control(id)?.addEventListener('change', reset, options);
      app.querySelector('.reset-stage')?.addEventListener('click', reset, options);
      document.addEventListener('visibilitychange', () => {
        previous = performance.now();
        if (document.hidden) save();
      }, options);
      window.addEventListener('pagehide', save, options);
      app.querySelector('.loading')!.remove();
      const goals = [...app.querySelectorAll<HTMLElement>('.farm-goal')], source = app.querySelector<HTMLElement>('.farm-source')!;
      const label = (selector: string, text: string) => {
        const node = app.querySelector(selector);
        if (node && node.textContent !== text) node.textContent = text;
      };
      let displayed = '';
      const place = (node: HTMLElement, p: { x: number; y: number }) => {
        node.style.left = p.x + 'px';
        node.style.top = p.y + 'px';
      };
      function animate(now: number) {
        const dt = document.hidden ? 0 : Math.max(0, Math.min((now - previous) / 1000, 0.1));
        previous = now;
        time += dt;
        update(advance(state, dt));
        music.frame();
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
          const g = phase === 'park' ? undefined : task?.goals[i];
          node.hidden = !g;
          if (!task || !g) return;
          place(node, g);
          node.dataset.row = g.row ?? '';
          node.dataset.active = String(g.row === state.candidate);
          node.style.width = Math.max(30, task.size) + 'px';
          node.style.height = node.style.width;
        });
        const target = task?.goals[Math.floor(choiceTime / dragHintCycleLength({})) % task.goals.length];
        hint.update(
          task && target && action === 'ready'
            ? {
              from: task.from,
              to: target,
              label: names[phase],
              direction: lifting(phase) ? 'up' : target.x >= task.from.x ? 'right' : 'left',
            }
            : undefined,
          time,
        );
        const done = phase === 'complete';
        const value = Math.round(progress(state) * 100);
        app.querySelector<HTMLElement>('.progress > span')!.style.width = value + '%';
        app.querySelector('.progress')!.setAttribute('aria-valuenow', String(value));
        label('.house-instruction', narration.text() ?? names[phase]);
        scene.canvas.style.cursor = action === 'dragging' ? 'grabbing' : task ? 'grab' : 'default';
        app.dataset.action = action;
        app.dataset.travel = String(state.travel);
        if (displayed !== phase + round.layout + round.pet) {
          displayed = phase + round.layout + round.pet;
          app.dataset.phase = phase;
          app.dataset.layout = String(round.layout);
          app.dataset.pet = round.pet;
          const v = vehicle(phase);
          label('#vehicle-name', done ? names.complete : farmNames[v]);
          app.querySelector('.badge-icon')!.innerHTML = farmIcons[v];
          app.querySelectorAll<HTMLElement>('[data-step]').forEach((node, i) => {
            node.dataset.state = done || i < v ? 'done' : i === v ? 'active' : 'upcoming';
          });
          app.querySelector<HTMLElement>('.finish-actions')!.hidden = !done;
          if (dev) {
            control('stage')!.value = phase;
            control('layout')!.value = String(round.layout);
            control('pet')!.value = round.pet;
            for (const key of orderKeys) {
              order[key] = state[key] ?? order[key];
              control(key)!.value = order[key];
            }
            label('#phase', names[phase]);
          }
        }
        if (dev) label('#action', action);
      }
      narration.start();
      return withAutosave('farm-harvest', runFrameLoop('farm-harvest', animate), save, 700);
    });
  return { connect, save };
}
