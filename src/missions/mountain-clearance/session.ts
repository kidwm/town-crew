import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { mountainPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import { pourFraction, scoopFraction, TIP_START, LOWER_START } from './domain/loader.ts';
import { ambience, createAudio } from '../../runtime/audio.ts';
import { loaderDepartureSound } from '../construction-sounds.ts';
import { brushEdgeX, residueXs } from './sweep.ts';
import { validPassengerPalette } from '../../runtime/passenger-palettes.ts';
import { createMountain, DOZER_TURN_AT, DOZER_EXIT_TURN_AT, SHUTTLE_STOP_AT, SHUTTLE_DEPART_AT, chooseRound, stages, grab, drive, moveLoader, moveBucket, release, advance, progress, canGrab, canFinish } from './domain/mountain.ts';
import type { Stage, Pattern, MountainState } from './domain/mountain.ts';
import type { MountainScene } from './scene.ts';
import { mountMountainUI, names, instruction, step, vehicleSteps } from './ui.ts';
import { mountainIcons } from '../../app/mountain-art.ts';

const brush = (trim: number) => ({ clip: 'brush', rate: 1, trim } as const);
const push = (rate: number, trim: number) => ({ clip: 'dozer', rate, trim } as const);

export const createMountainAudio = (context?: AudioContext) => createAudio({
  pines: ambience('pine-wind', 0.35), bird: ambience('valley-bird', 0.25), breeze: ambience('pine-wind', 0.25),
  shuttleStop: ambience('bus-stop', 0.35),
  push: 'dozer', pushHeavy: push(0.96, 1), pushEnd: push(1.04, 0.84),
  farPush: push(1, 0.84), farPushHeavy: push(0.96, 0.84), farPushEnd: push(1.04, 0.84 * 0.84),
  scoop: 'rock-scoop', rock: 'boulder', cushioned: 'rock-on-soil', stacked: 'rock-stack',
  soil: 'soil', farSoil: { clip: 'soil', rate: 1, trim: 0.84 }, pour: 'sand',
  sweep: 'brush', sweep2: brush(0.88), sweep3: brush(0.76), sweep4: brush(0.7),
  parked: { clip: 'empty-flatbed-stop', rate: 0.95, trim: 1 }, tip: 'hydraulic',
  scoopLift: { clip: 'hydraulic', rate: 1, trim: 0.5 }, farScoopLift: { clip: 'hydraulic', rate: 1, trim: 0.42 },
  haul: { clip: 'loaded-haul', rate: 1, trim: 0.85 }, reopen: 'barrier',
  excavatorStop: 'excavator-stop', lower: 'loader-lower', turn: 'dozer-turn', cover: 'soil-on-rocks',
  loaderStop: { clip: 'loader-stop', rate: 1, trim: 0.84 },
  loaderWait: { clip: 'loader-stop', rate: 1, trim: 0.6 },
  dozerDepart: { clip: 'excavator-start', trim: 0.6, rate: 0.96 },
  excavatorDepart: { clip: 'excavator-start', trim: 0.65, rate: 1 },
  loaderDepart: loaderDepartureSound,
  sweeperStop: 'sweeper-stop', sweeperDepart: { clip: 'sweeper-start', trim: 0.65, rate: 1 },
}, context);

const pushCues = [['farPush', 'farPushHeavy', 'farPushEnd'], ['push', 'pushHeavy', 'pushEnd']] as const;
const sortedXs = [...residueXs].sort((a, b) => a - b);
// Try the last crossing first when a single frame clears multiple patches.
const sweepCues = [[24, 'sweep4'], [16, 'sweep3'], [9, 'sweep2'], [1, 'sweep']] as const;

export function mountainSound(s: MountainState, next: MountainState) {
  if (s.phase === 'push') {
    const pass = s.pushIndex, cues = pushCues[pass], reached = Math.floor(next.pushes[pass] * cues.length);
    if (reached > Math.floor(s.pushes[pass] * cues.length)) return cues[reached - 1];
  }
  if (s.motion === 'push-return' && s.elapsed < DOZER_TURN_AT && next.elapsed >= DOZER_TURN_AT) return 'turn';
  if (s.phase === 'sweep' && next.swept > s.swept) {
    const from = brushEdgeX(s.swept), to = brushEdgeX(next.swept);
    for (const [piece, cue] of sweepCues) {
      const x = sortedXs[piece - 1];
      if (from < x && to >= x) return cue;
    }
  }
  if (s.motion === 'lift' && s.elapsed < 0.15 && next.elapsed >= 0.15) return 'scoop';
  if (s.motion === 'unload' && s.elapsed < 1.08 && (next.elapsed >= 1.08 || next.delivered.length > s.delivered.length)) {
    // The clock resets at contact, so identify the bed from the previous frame.
    if (s.delivered.length === 2) return 'stacked';
    return s.soilLoaded.length > 0 ? 'cushioned' : 'rock';
  }
  // Use the gaps between machines, before the approaching vehicle brakes.
  if (s.phase === next.phase && (s.phase === 'loader-arrival' || s.phase === 'excavator-arrival')) {
    if (s.phase === 'loader-arrival' && s.elapsed < 1.5 && next.elapsed >= 1.5 && next.elapsed < 1.7) return 'loaderWait';
    if (s.phase === 'excavator-arrival' && s.elapsed < 1.66 && next.elapsed >= 1.66 && next.elapsed < 1.86) return 'excavatorStop';
    const second = s.phase === (s.workOrder === 'rocks-first' ? 'loader-arrival' : 'excavator-arrival');
    if (second && s.elapsed < 0.35 && next.elapsed >= 0.35 && next.elapsed < 0.5) return 'breeze';
  }
  if (s.phase === 'sweeper-arrival' && next.phase === s.phase) {
    if (s.elapsed < 0.35 && next.elapsed >= 0.35 && next.elapsed < 0.5) return 'bird';
    if (s.elapsed < 1.47 && next.elapsed >= 1.47 && next.elapsed < 1.67) return 'sweeperStop';
  }
  if (s.phase === 'truck-arrival' && next.phase === s.phase) {
    if (s.elapsed < 1.63 && next.elapsed >= 1.63 && next.elapsed < 1.83) return 'parked';
    if (s.elapsed < 0.65 && next.elapsed >= 0.65 && next.elapsed < 0.85) return 'pines';
  }
  // Finish braking as the loader turns into alignment at 0.6 s on either trip.
  if (s.motion === 'loader-park' && next.motion === 'loader-park' &&
      s.elapsed < 0.11 && next.elapsed >= 0.11 && next.elapsed < 0.31) return 'loaderStop';
  if (scoopFraction(s) === 0 && scoopFraction(next) > 0) {
    // Mirroring the site leaves pile 0 in the back row, whichever is dug first.
    return s.loaderSelected === 0 ? 'farSoil' : 'soil';
  }
  if (s.motion === 'loader-scoop' && s.soilLoaded.length === 0 &&
      s.elapsed < 1 && next.elapsed >= 1 && next.elapsed < 1.2) return s.loaderSelected === 0 ? 'farScoopLift' : 'scoopLift';
  if (s.motion === 'loader-tip' && s.elapsed < TIP_START && next.elapsed >= TIP_START) return 'tip';
  if (s.motion === 'loader-return' && next.motion === 'loader-return') {
    const lower = LOWER_START + 0.22;
    if (s.elapsed < lower && next.elapsed >= lower && next.elapsed < lower + 0.2) return 'lower';
    if (s.soilLoaded.length === 1 && s.elapsed < 2.55 && next.elapsed >= 2.55 && next.elapsed < 2.75) return 'breeze';
  }
  // The dozer backs up first. The other machines accelerate as soon as they clear the truck.
  if (s.phase === 'dozer-exit' && s.elapsed < DOZER_EXIT_TURN_AT && next.elapsed >= DOZER_EXIT_TURN_AT) return 'dozerDepart';
  if (s.elapsed < 0.35 && next.elapsed >= 0.35) {
    if (s.phase === 'excavator-exit') return 'excavatorDepart';
    if (s.phase === 'loader-exit') return 'loaderDepart';
  }
  if (s.phase === 'haul' && next.phase === 'truck-exit') return 'haul';
  if (s.phase === 'sweeper-exit' && next.phase === s.phase &&
      s.elapsed < 0.2 && next.elapsed >= 0.2 && next.elapsed < 0.4) return 'sweeperDepart';
  if (s.phase === 'sweeper-exit' && next.phase === 'reopen') return 'reopen';
  if (s.phase === 'reopen' && next.phase === 'reopen') {
    // End the rustle before the brake and the short brake before the bird.
    const brake = SHUTTLE_STOP_AT - 0.65;
    if (s.elapsed < 6.4 && next.elapsed >= 6.4 && next.elapsed < brake - 1) return 'breeze';
    if (s.elapsed < brake && next.elapsed >= brake && next.elapsed < SHUTTLE_STOP_AT - 0.5) return 'shuttleStop';
    if (s.elapsed < SHUTTLE_STOP_AT && next.elapsed >= SHUTTLE_STOP_AT && next.elapsed < SHUTTLE_DEPART_AT) return 'bird';
  }
  if (pourFraction(s) === 0 && pourFraction(next) > 0) {
    return s.delivered.length > 0 && s.soilLoaded.length === 0 ? 'cover' : 'pour';
  }
}

function mountainMusic(phase: Stage) {
  return phase === 'reopen' || phase === 'complete' ? 'shepherds-song' : openingMusic['mountain-clearance'];
}

export function createMountainSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = mountainPersistence) {
  const params = new URLSearchParams(location.search), query = params.get('stage');
  const phase: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'intro';
  const devKey = `town-crew:mountain:dev:v1:${location.search}`;
  const restored = fresh ? undefined : persistence.load(dev, devKey);
  const requestedPalette = Number(params.get('palette'));
  // New games stay rocks-first. The other order is valid in current saves.
  const devOrder = dev && params.get('workOrder') === 'soil-first' ? 'soil-first' : undefined;
  let state = restored ?? createMountain(phase, dev ? { pattern: params.get('pattern') === 'cluster' ? 'cluster' : 'spread', layout: params.get('layout') === '1' ? 1 : 0, palette: validPassengerPalette(requestedPalette) ? requestedPalette : 0 } : persistence.newRound(), devOrder);
  if (!dev && restored) persistence.rememberRound(state.round);
  function save() { persistence.save(dev, devKey, state); }
  mountMountainUI(app, dev, state.workOrder);
  const connect = (scene: MountainScene, audio: ReturnType<typeof createMountainAudio>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const hint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    let previous = performance.now(), time = 0, muted = persistence.isMuted();
    const unlockAudio = createAudioUnlocker('mountain-clearance', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, mountainMusic(state.phase), persistence, muted, unlockAudio, events.signal);
    music.preload('shepherds-song');
    const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, { muted, restored: !!restored, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save));
    audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    function update(next: MountainState) {
      narration.update(next);
      if (next === state) return;
      if (next.phase === 'reopen' && state.phase !== 'reopen') music.restart(mountainMusic(next.phase));
      const checkpoint = next.phase !== state.phase || next.motion !== state.motion || next.delivered.length !== state.delivered.length || next.carried !== state.carried || next.loaderCarrying !== state.loaderCarrying || next.soilLoaded.length !== state.soilLoaded.length;
      const cue = mountainSound(state, next);
      if (cue) audio.play(cue);
      const finished = canFinish(next) && !canFinish(state);
      if (finished && !dev) persistence.markCompleted();
      state = next; if (checkpoint || finished) save();
    }
    const pointer = bindPrimaryDrag<{ phase: Stage; loaderTravel: number; origin: { x: number; y: number }; offset: { x: number; y: number } }>(scene.canvas, {
      start(event) {
        unlock(); if (!scene.hit(event.clientX, event.clientY, state)) return;
        const r = scene.canvas.getBoundingClientRect(), from = scene.task(state).from; update(grab(state));
        return { phase: state.phase, loaderTravel: state.loaderTravel, origin: { x: event.clientX, y: event.clientY }, offset: { x: r.x + from.x - event.clientX, y: r.y + from.y - event.clientY } };
      },
      move(event, held) {
        if (state.phase !== held.phase || state.action !== 'dragging' || Math.hypot(event.clientX - held.origin.x, event.clientY - held.origin.y) < 10) return;
        const p = { x: event.clientX + held.offset.x, y: event.clientY + held.offset.y };
        if (state.phase === 'load-soil') { const target = scene.loaderTarget(state, p, { x: event.clientX, y: event.clientY }, held.loaderTravel); update(moveLoader(state, target.id, target.desired)); return; }
        update(state.phase === 'excavate' ? moveBucket(state, scene.bucketTarget(state, p)) : drive(state, scene.driveTarget(state, p)));
      },
      end(held, cancelled) { if (state.phase === held.phase) update(release(state, cancelled)); save(); },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createMountain('intro', dev ? chooseRound(state.round) : persistence.newRound(state.round), devOrder); music.restart(mountainMusic(state.phase)); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(b => b.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(b => b.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    function syncSound() { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); }
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound(); narration.replay();
    }, options);
    const select = app.querySelector<HTMLSelectElement>('#stage'), layout = app.querySelector<HTMLSelectElement>('#layout'), pattern = app.querySelector<HTMLSelectElement>('#pattern');
    const palette = app.querySelector<HTMLSelectElement>('#palette');
    const reset = () => { pointer.cancel(); state = createMountain(select!.value as Stage, { layout: Number(layout!.value) as 0 | 1, pattern: pattern!.value as Pattern, palette: Number(palette!.value) }, devOrder); music.restart(mountainMusic(state.phase)); audio.stop(); narration.restart(state); save(); };
    select?.addEventListener('change', reset, options); layout?.addEventListener('change', reset, options); pattern?.addEventListener('change', reset, options); palette?.addEventListener('change', reset, options); app.querySelector('.reset-stage')?.addEventListener('click', reset, options);
    document.addEventListener('visibilitychange', () => { previous = performance.now(); if (document.hidden) save(); }, options); window.addEventListener('pagehide', save, options);
    app.querySelector('.loading')!.remove();
    const targets = app.querySelector<HTMLElement>('.mountain-targets')!, grip = app.querySelector<HTMLElement>('.mountain-grip')!;
    let targetKey = '', choiceTime = 0, displayed: Stage | undefined, displayedOrder: MountainState['workOrder'] | undefined;
    const label = (selector: string, text: string) => { const n = app.querySelector(selector)!; if (n.textContent !== text) n.textContent = text; };
    function animate(now: number) {
      music.frame();
      const dt = document.hidden ? 0 : Math.min((now - previous) / 1000, 0.1); previous = now; time += dt; update(advance(state, dt));
      const held = pointer.context(); if (held && (held.phase !== state.phase || state.action !== 'dragging')) pointer.cancel();
      choiceTime = state.phase === 'load-soil' && state.action === 'ready' && !state.loaderCarrying && !state.soilLoaded.length ? choiceTime + dt : 0;
      scene.render(state, time); hint.update(scene.hint(state, choiceTime), time);
      const goals = scene.goals(state), key = goals.map(g => g.id).join(',');
      if (key !== targetKey) { targets.innerHTML = goals.map(g => `<div class="mountain-goal ${g.id === 'bed' ? 'mountain-bed' : g.id === 'raise' ? 'mountain-raise' : ''}" role="img" aria-label="${g.id === 'bed' ? '砂石車車斗' : g.id === 'raise' ? '向上抬升鏟斗' : g.id.startsWith('soil-') ? '待鏟土堆' : '大石頭'}" data-goal="${g.id}">${g.id === 'bed' ? '<span>↓</span>' : g.id === 'raise' ? '<span>↑</span>' : ''}</div>`).join(''); targetKey = key; }
      goals.forEach(g => {
        const node = targets.querySelector<HTMLElement>(`[data-goal="${g.id}"]`)!;
        node.style.left = `${g.point.x}px`; node.style.top = `${g.point.y}px`;
        const soil = g.id === `soil-${state.loaderSelected}`;
        node.dataset.aimed = String(soil && state.action === 'dragging' && state.desired > 0);
        node.dataset.ready = String(state.dwell > 0 && (g.id === 'bed' || g.id === 'raise' || String(state.aimed) === g.id || soil));
      });
      grip.hidden = state.phase !== 'excavate' || state.action === 'auto'; if (!grip.hidden) { const p = scene.task(state).from; grip.style.left = `${p.x}px`; grip.style.top = `${p.y}px`; }
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.motion = state.motion; app.dataset.layout = String(state.round.layout); app.dataset.pattern = state.round.pattern; app.dataset.palette = String(state.round.palette); app.dataset.delivered = state.delivered.join(','); app.dataset.carried = state.carried === null ? '' : String(state.carried); app.dataset.work = JSON.stringify({ pushes: state.pushes, haul: state.haul, swept: state.swept });
      app.dataset.soilLoaded = state.soilLoaded.join(','); app.dataset.loaderCarrying = String(state.loaderCarrying); app.dataset.loaderSelected = state.loaderSelected === null ? '' : String(state.loaderSelected); app.dataset.loaderTravel = String(state.loaderTravel); app.dataset.loaderDocked = String(state.loaderDocked); app.dataset.workOrder = state.workOrder;
      const value = progress(state); app.querySelector<HTMLElement>('.progress span')!.style.transform = `scaleX(${value})`; app.querySelector('.progress')!.setAttribute('aria-valuenow', String(Math.round(value * 100)));
      label('.house-instruction', narration.text() ?? instruction(state)); label('.house-detail', state.phase === 'push' ? `集中土石 · ${state.pushIndex + 1} / 2` : state.phase === 'load-soil' ? `散土裝車 · ${state.soilLoaded.length} / 2` : state.phase === 'excavate' ? `大石頭裝車 · ${state.delivered.length} / 3` : '');
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = !canFinish(state); app.querySelector<HTMLElement>('.success')!.hidden = state.phase !== 'complete';
      scene.canvas.style.cursor = state.action === 'dragging' ? 'grabbing' : canGrab(state) ? 'grab' : 'default';
      const vehicles = vehicleSteps(state.workOrder), active = vehicles.indexOf(step(state));
      if (displayedOrder !== state.workOrder) {
        const steps = app.querySelector<HTMLElement>('.mission-steps')!;
        vehicles.forEach(id => steps.append(app.querySelector(`[data-step="${id}"]`)!));
        steps.setAttribute('aria-label', vehicles.map(id => ['推土機', '鏟裝機', '挖土機', '砂石車', '清掃車'][id]).join('、'));
        displayedOrder = state.workOrder; displayed = undefined;
      }
      app.querySelectorAll<HTMLElement>('[data-step]').forEach(n => { const rank = vehicles.indexOf(Number(n.dataset.step)); n.dataset.state = canFinish(state) || rank < active ? 'done' : rank === active ? 'active' : 'upcoming'; });
      if (displayed !== state.phase) { label('#vehicle-name', names[state.phase]); app.querySelector('.badge-icon')!.innerHTML = mountainIcons[step(state)]; if (select) select.value = state.phase; displayed = state.phase; }
      if (dev) { label('#phase', names[state.phase]); label('#action', `${state.action} · ${state.motion}`); layout!.value = String(state.round.layout); pattern!.value = state.round.pattern; palette!.value = String(state.round.palette); }
    }
    narration.start();
    return withAutosave('mountain-clearance', runFrameLoop('mountain-clearance', animate), save, 700);
  });
  return { connect, save };
}
