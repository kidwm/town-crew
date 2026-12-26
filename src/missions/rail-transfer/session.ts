import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { railPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { parkingGrip } from '../../runtime/parking.ts';
import { createDragHint, dragHintCycleLength } from '../../runtime/drag-hint.ts';
import { ambience, createAudio } from '../../runtime/audio.ts';
import { available, advance, canFinish, chooseRound, createRail, departureSeconds, drive, finaleTime, grab, progress, release, stages, validRound, origins, destinations, type RailState, type Direction, type Stage, type Train } from './domain/rail.ts';
import { createGesture, gestureValue, type RailGesture } from './domain/gesture.ts';
import type { RailScene } from './scene.ts';
import { mountRailUI, instruction, names } from './ui.ts';
import { railIcons, railNames } from '../../app/rail-art.ts';
export const createRailAudio = (context?: AudioContext) => createAudio({
  leaves: ambience('street-leaves', 0.25), bird: ambience('field-bird', 0.25),
  maintenanceRun: ambience('tram', 0.25),
  maintenanceBrake: { clip: 'tram-stop', rate: 1.04, trim: 0.55 },
  freightBrake: { clip: 'rail-brake', rate: 0.96, trim: 0.45 },
  // Both layouts keep high-speed and regional trains on the back tracks.
  'high-speed-stop': { clip: 'hsr-stop', rate: 1, trim: 0.9 }, 'regional-stop': { clip: 'rail-brake', rate: 1, trim: 0.9 },
  'metro-stop': 'metro-stop', 'tram-stop': 'tram-stop',
  'high-speed-open': { clip: 'hsr-open', rate: 1, trim: 0.9 }, 'regional-open': { clip: 'rail-open', rate: 1, trim: 0.9 },
  'metro-open': 'metro-open',
  'tram-open': { clip: 'rail-open', rate: 1.08, trim: 0.92 },
  'high-speed-close': { clip: 'hsr-close', rate: 1, trim: 0.85 }, 'regional-close': { clip: 'train-door', rate: 1, trim: 0.85 },
  'metro-close': 'metro-close', 'tram-close': 'tram-close',
  'high-speed': { clip: 'hsr', rate: 1, trim: 0.85 }, regional: { clip: 'train', rate: 1, trim: 0.85 },
  metro: { clip: 'metro', rate: 1, trim: 0.88 }, tram: 'tram',
}, context);

const finaleCues = [
  [departureSeconds + 0.25, 0.2, 'maintenanceRun'],
  [6.25, 0.15, 'maintenanceBrake'],
  [8.7, 0.2, 'bird'],
  [10.9, 0.15, 'freightBrake'],
] as const;

export function railSound(s: RailState, next: RailState) {
  if (s.phase === 'entrance' && s.order.length === 2 && s.elapsed < 1.5 && next.elapsed >= 1.5) return 'leaves';
  if (s.phase === 'passengers' && next.phase === 'passengers' && s.order.length === 0 &&
      s.elapsed < 3.2 && next.elapsed >= 3.2 && next.elapsed < 3.4) return 'leaves';
  // The finale clock can cross a phase boundary or skip an entire braking motion.
  const before = finaleTime(s), after = finaleTime(next);
  if (before !== undefined && after !== undefined) {
    for (const [at, window, cue] of finaleCues) {
      if (before < at && after >= at && after < at + window) return cue;
    }
  }
  if (!s.selected) return;
  if (s.phase === 'approach' && next.phase === 'door') return `${s.selected}-stop` as const;
  if (s.phase === 'door' && next.phase === 'passengers') return `${s.selected}-open` as const;
  if (s.phase === 'passengers' && next.phase === 'closing') return `${s.selected}-close` as const;
  if (s.phase === 'exit' && next.phase === 'departure') return s.selected;
}

function railMusic(state: RailState) {
  return finaleTime(state) !== undefined ? 'figaro-overture' : openingMusic['rail-transfer'];
}

export function createRailSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = railPersistence) {
  const params = new URLSearchParams(location.search), query = params.get('stage'), phase: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'intro';
  const devKey = `town-crew:rail:dev:v1:${location.search}`, restored = fresh ? undefined : persistence.load(dev, devKey);
  const configured = { direction: params.get('direction') ?? 'city', layout: Number(params.get('layout') ?? 0), palette: Number(params.get('palette') ?? 0), cast: 0 };
  let state = restored ?? createRail(phase, dev && validRound(configured) ? configured : dev ? undefined : persistence.newRound(), dev ? Number(params.get('visit') ?? 0) : 0);
  if (!dev && restored) persistence.rememberRound(state.round);
  function save() { persistence.save(dev, devKey, state); }
  mountRailUI(app, dev);
  const connect = (scene: RailScene, audio: ReturnType<typeof createRailAudio>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort())), options = { signal: events.signal };
    const hint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    let previous = performance.now(), time = 0, choiceTime = 0, muted = persistence.isMuted();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)'); let wasReduced = reduced.matches;
    const unlockAudio = createAudioUnlocker('rail-transfer', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, railMusic(state), persistence, muted, unlockAudio, events.signal);
    music.preload('figaro-overture');
    const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, { muted, restored: !!restored, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save)); audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    function update(next: typeof state) {
      narration.update(next);
      if (next === state) return;
      const phaseChanged = next.phase !== state.phase, justFinished = canFinish(next) && !canFinish(state);
      if (phaseChanged) {
        const tune = railMusic(next);
        if (tune !== railMusic(state)) music.restart(tune);
        choiceTime = 0;
      }
      // The second entrance has a cue before the stage changes to train selection.
      const cue = railSound(state, next);
      if (cue) audio.play(cue);
      if (justFinished && !dev) persistence.markCompleted();
      state = next;
      if (phaseChanged || justFinished) save();
    }
    interface Held extends RailGesture { phase: Stage }
    const pointer = bindPrimaryDrag<Held>(scene.canvas, {
      start(event) {
        unlock(); const train = scene.hit(event.clientX, event.clientY, state); if (!train) return;
        const task = scene.task(state, train); update(grab(state, train)); choiceTime = 0;
        return { phase: state.phase, ...createGesture(task, { x: event.clientX, y: event.clientY }) };
      },
      move(event, held) {
        if (state.phase !== held.phase || state.action !== 'dragging') return;
        const value = gestureValue(held, { x: event.clientX, y: event.clientY }, state.moved);
        if (value !== undefined) update(drive(state, value));
      },
      end(held, cancelled) { if (held.phase === state.phase) update(release(state, cancelled)); save(); },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createRail('intro', dev ? chooseRound(state.round) : persistence.newRound(state.round)); choiceTime = 0; music.restart(railMusic(state)); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(b => b.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(b => b.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    function syncSound() { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); }
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound(); narration.replay();
    }, options);
    const select = app.querySelector<HTMLSelectElement>('#stage'), layout = app.querySelector<HTMLSelectElement>('#layout'), palette = app.querySelector<HTMLSelectElement>('#palette'), direction = app.querySelector<HTMLSelectElement>('#direction'), visit = app.querySelector<HTMLSelectElement>('#visit');
    const reset = () => {
      pointer.cancel(); state = createRail(select!.value as Stage, { ...state.round, layout: Number(layout?.value ?? state.round.layout) as 0 | 1, palette: Number(palette?.value ?? state.round.palette), direction: (direction?.value ?? state.round.direction) as Direction }, Number(visit?.value ?? state.order.length)); choiceTime = 0; music.restart(railMusic(state)); audio.stop(); narration.restart(state); save();
    };
    [select, layout, palette, direction, visit].forEach(control => control?.addEventListener('change', reset, options)); app.querySelector('.reset-stage')?.addEventListener('click', reset, options);
    document.addEventListener('visibilitychange', () => { previous = performance.now(); if (document.hidden) save(); }, options); window.addEventListener('pagehide', save, options);
    app.querySelector('.loading')!.remove();
    const goal = app.querySelector<HTMLElement>('.rail-goal')!, source = app.querySelector<HTMLElement>('.rail-source')!;
    const label = (selector: string, text: string) => { const node = app.querySelector(selector); if (node && node.textContent !== text) node.textContent = text; };
    const steps = app.querySelector<HTMLElement>('.mission-steps')!;
    const stepNodes = [...steps.querySelectorAll<HTMLElement>('[data-step]')];
    let displayed = '', stepOrder = '';

    function animate(now: number) {
      const elapsed = document.hidden ? 0 : Math.max(0, (now - previous) / 1000);
      const dt = Math.min(elapsed, 0.1); previous = now; time += dt; update(advance(state, elapsed));
      music.frame(state.phase === 'complete' ? undefined : finaleTime(state));
      const held = pointer.context(); if (held && (held.phase !== state.phase || state.action !== 'dragging')) pointer.cancel();
      scene.render(state, time);
      const eligible = available(state);
      if (wasReduced !== reduced.matches) { choiceTime = 0; wasReduced = reduced.matches; }
      choiceTime += state.phase === 'choose' && !reduced.matches ? dt : 0;
      const train = state.selected ?? eligible[reduced.matches ? 0 : Math.floor(choiceTime / dragHintCycleLength({})) % Math.max(1, eligible.length)];
      const task = train && eligible.includes(train) ? scene.task(state, train) : undefined;
      const approaching = state.phase === 'choose' || state.phase === 'approach';
      const from = task && (approaching ? parkingGrip(task.from, task.to, 16) : task.from);
      goal.hidden = !task || approaching;
      source.hidden = !task || state.phase === 'choose';
      if (task && !goal.hidden) {
        goal.style.left = `${task.to.x}px`; goal.style.top = `${task.to.y}px`; goal.dataset.kind = task.kind;
        goal.querySelector('span')!.textContent = task.kind === 'door' ? '拉開' : '出發';
        goal.setAttribute('aria-label', task.kind === 'door' ? '目的地：拉開列車車門' : '目的地：列車出發');
      }
      if (task && from && !source.hidden) {
        source.style.left = `${from.x}px`; source.style.top = `${from.y}px`; source.dataset.train = task.train;
      }
      hint.update(task && from && state.action === 'ready' ? {
        from, to: task.to, direction: task.to.x >= from.x ? 'right' : 'left',
        handSide: task.kind === 'door' ? 'below' : undefined,
        label: task.kind === 'door' ? '沿箭頭拉開列車車門' : `拖${railNames[task.train]}${state.phase === 'exit' ? '出發' : '靠站'}`,
      } : undefined, time);
      app.querySelectorAll<HTMLElement>('[data-choice]').forEach(node => {
        const t = node.dataset.choice as Train, b = scene.bounds(state, t); node.hidden = state.phase !== 'choose' || !eligible.includes(t);
        node.style.left = `${b.centre.x}px`; node.style.top = `${b.centre.y - b.height * 0.35}px`; node.style.width = `${b.width}px`; node.style.height = `${b.height}px`;
        // Expose the visible cab grip to CI without adding a second input surface.
        const target = scene.task(state, t).from; node.dataset.x = String(target.x); node.dataset.y = String(target.y);
      });
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.direction = state.round.direction; app.dataset.layout = String(state.round.layout); app.dataset.palette = String(state.round.palette); app.dataset.vehicle = state.selected ?? ''; app.dataset.order = state.order.join(','); app.dataset.travel = String(state.travel); app.dataset.door = String(state.door);
      label('.house-instruction', narration.text() ?? instruction(state)); label('.house-detail', finaleTime(state) !== undefined ? '' : `${origins(state.round).map(t => railNames[t]).join('・')} → ${destinations(state.round).map(t => railNames[t]).join('・')}`);
      const value = Math.round(progress(state) * 100); app.querySelector<HTMLElement>('.progress > span')!.style.width = `${value}%`; app.querySelector('.progress')!.setAttribute('aria-valuenow', String(value));
      const recap = state.phase === 'complete';
      const orderKey = recap ? state.order.join(',') : '';
      if (orderKey !== stepOrder) {
        const ordered = recap ? [...stepNodes].sort((a, b) =>
          state.order.indexOf(a.dataset.step as Train) - state.order.indexOf(b.dataset.step as Train)) : stepNodes;
        steps.append(...ordered);
        steps.setAttribute('aria-label', recap ? '本局發車順序：' + state.order.map(t => railNames[t]).join('、') : '高速鐵路、區間鐵路、捷運、輕軌');
        steps.dataset.recap = String(recap);
        stepOrder = orderKey;
      }
      stepNodes.forEach(node => { const t = node.dataset.step as Train; node.dataset.state = state.order.includes(t) ? 'done' : state.selected === t || eligible.includes(t) ? 'active' : 'upcoming'; });
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = !canFinish(state);
      scene.canvas.style.cursor = state.action === 'dragging' ? 'grabbing' : eligible.length ? 'grab' : 'default';
      const badgeTrain = state.selected ?? state.order.at(-1);
      const title = state.selected ? `${railNames[state.selected]} · ${names[state.phase]}` : names[state.phase], key = `${state.phase}:${badgeTrain}:${state.round.direction}`;
      if (displayed !== key) { label('#vehicle-name', title); app.querySelector('.badge-icon')!.innerHTML = state.selected ? railIcons[state.selected] : eligible.length ? eligible.map(t => railIcons[t]).join('') : railIcons[badgeTrain ?? 'high-speed']; displayed = key; }
      if (dev) { if (select) select.value = state.phase; if (layout) layout.value = String(state.round.layout); if (palette) palette.value = String(state.round.palette); if (direction) direction.value = state.round.direction; if (visit) visit.value = String(Math.min(3, state.order.length)); label('#phase', names[state.phase]); label('#action', state.action); }
    }
    narration.start();
    return withAutosave('rail-transfer', runFrameLoop('rail-transfer', animate), save, 700);
  });
  return { connect, save };
}
