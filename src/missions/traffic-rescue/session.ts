import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { trafficPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import { ambience, createAudio } from '../../runtime/audio.ts';
import { ambulanceDepartureSound, patientOnStretcher, startsAmbulanceClose, startsAmbulanceDeparture, startsAmbulanceOpen, startsStretcherRoll, stretcherStopSound } from '../../runtime/stretcher.ts';
import { taxiBrakeLead, taxiDoorLatchLead } from '../vehicle-sounds.ts';
import { createTraffic, chooseColors, stages, grab, drive, moveHandle, accept, release, advance, progress, isDriving, PALETTE, FLASH_START, SETTLE_SECONDS, PATROL_DEPART_AT, REOPEN_PASS_START, REOPEN_ACTIONS, TAXI_STOP_AT, TAXI_OPEN_AT, TAXI_CLOSED_AT, DEBRIS, TOW_ARRIVAL_SECONDS, towDirection, towIndex, towType, canFinishTraffic } from './domain/traffic.ts';
import { flatbedDepartureSound, rampLowerSound, startsRampLowerSound, startsRampRaiseSound } from '../../runtime/tow-ramp.ts';
import { PULL_START, RAISE_START, rearOnRamp } from './domain/towing.ts';
import type { Stage, Point, Goal, TrafficState } from './domain/traffic.ts';
import type { TrafficScene } from './scene.ts';
import { mountTrafficUI, names, instruction, icons, liftIcon, goalNames } from './ui.ts';
export const trafficSounds = {
  bird: ambience('field-bird', 0.25), leaves: ambience('street-leaves', 0.25),
  photo: 'shutter', clamp: 'wheel-clamp', open: { clip: 'rear-open', rate: 1, trim: 0.85 },
  patrolStop: { clip: 'patrol-stop', rate: 1, trim: 0.85 },
  patrolDepart: { clip: 'patrol-start', rate: 1, trim: 0.78 },
  ambulanceStop: { clip: 'ambulance-stop', rate: 1, trim: 0.85 },
  ambulanceDepart: { ...ambulanceDepartureSound, trim: ambulanceDepartureSound.trim * 0.85 },
  flatbedDepart: flatbedDepartureSound,
  wheelLiftDepart: { clip: 'roller-start', trim: 0.72, rate: 1.04 },
  taxiStop: { clip: 'taxi-stop', trim: 0.75, rate: 1 },
  taxiOpen: { clip: 'taxi-open', trim: 0.65, rate: 1 },
  taxiClose: { clip: 'taxi-door', trim: 0.65, rate: 1 },
  taxiDepart: { clip: 'taxi-start', trim: 0.65, rate: 1 },
  sweeperStop: 'sweeper-stop', sweeperDepart: { clip: 'sweeper-start', trim: 0.65, rate: 1 },
  stretcherStop: stretcherStopSound, lower: rampLowerSound,
  pull: 'tow-winch', longPull: { clip: 'tow-winch', rate: 1.04, trim: 1 },
  ramp: 'ramp-tyres', longRamp: { clip: 'ramp-tyres', rate: 1.04, trim: 1 },
  raise: 'ramp-raise', lift: 'wheel-raise', ambulance: { clip: 'ambulance', rate: 1, trim: 0.85 },
  connected: 'tow-hook', farConnected: { clip: 'tow-hook', rate: 1, trim: 0.84 },
  cone: 'cone', secondCone: { clip: 'cone', rate: 1.04, trim: 0.85 },
  sweep: 'debris', sweepMiddle: { clip: 'debris', rate: 1.04, trim: 0.9 },
  sweepEnd: { clip: 'debris', rate: 1.04, trim: 0.76 },
  parked: { clip: 'recycle-stop', rate: 0.95, trim: 0.95 },
  bump: { clip: 'taxi-door', rate: 0.96, trim: 1 }, strap: 'ratchet',
  patient: 'stretcher-pad', stretcher: 'stretcher', closed: { clip: 'rear-doors', rate: 1, trim: 0.85 },
} as const;

export function trafficSound(s: TrafficState, next: TrafficState) {
  if (s.phase === 'collision' && next.phase === s.phase && s.elapsed < 1.45 && next.elapsed >= 1.45) return 'bump';
  if (s.phase === 'ambulance' && s.action === 'entering' && s.elapsed < 0.45 && next.elapsed >= 0.45) return 'ambulance';
  if (startsAmbulanceOpen(s, next, 'traffic')) return 'open';
  if (s.phase === 'cones' && s.action === 'working' && s.cones.every(Boolean) &&
      s.elapsed <= FLASH_START && next.elapsed > FLASH_START) return 'photo';
  if (s.phase === 'tow-arrival') {
    if (s.towed.some(Boolean) && next.phase === s.phase && s.elapsed < 0.45 && next.elapsed >= 0.45 && next.elapsed < 0.65) return 'bird';
    if (towType(s) === 'flatbed') {
      if (startsRampLowerSound(s.elapsed, next.elapsed, TOW_ARRIVAL_SECONDS)) return 'lower';
    } else if (next.phase === 'hook') return 'parked';
  }
  if (s.phase === 'hook' && s.action === 'working') {
    const flatbed = towType(s) === 'flatbed', across = s.selected !== towIndex(s);
    if (flatbed && next.phase === 'tow-exit') return 'strap';
    // The clamp clicks 60 ms into the recording, just as the yoke meets the axle.
    const engage = flatbed ? PULL_START : PULL_START - 0.06;
    if (s.elapsed < engage && next.elapsed >= engage) {
      if (!flatbed) return 'clamp';
      return across ? 'longPull' : 'pull';
    }
    if (flatbed && !rearOnRamp(s) && rearOnRamp(next)) return across ? 'longRamp' : 'ramp';
    if (flatbed && startsRampRaiseSound(s.elapsed, next.elapsed, RAISE_START)) return 'raise';
    if (!flatbed && s.elapsed < RAISE_START && next.elapsed >= RAISE_START) return 'lift';
  }
  // Leave the last brush impact clear before the automatic drive off.
  if (s.phase === 'sweep' && s.action === 'working' && s.elapsed < 0.55 && next.elapsed >= 0.55) return 'sweeperDepart';
  if (s.phase === 'reopen' && next.phase === s.phase) {
    // Skip stale crossings after a delayed frame and check the current action instead.
    const crossed = (at: number) => s.elapsed < at && next.elapsed >= at && next.elapsed < at + 0.2;
    if (crossed(PATROL_DEPART_AT)) return 'patrolDepart';
    if (crossed((REOPEN_PASS_START + REOPEN_ACTIONS) / 2)) return 'leaves';
    if (crossed(9.6)) return 'bird';
    if (crossed(TAXI_STOP_AT - taxiBrakeLead)) return 'taxiStop';
    if (crossed(TAXI_OPEN_AT)) return 'taxiOpen';
    // Start just before contact so the latch lands as the taxi pulls away.
    if (crossed(TAXI_CLOSED_AT - taxiDoorLatchLead)) return 'taxiClose';
    if (crossed(TAXI_CLOSED_AT + 0.4)) return 'taxiDepart';
  }
  if (s.phase === 'sweep' && next.cleaned > s.cleaned) {
    // First, middle and last patch only. A long drag sounds the latest one crossed.
    if (next.cleaned === DEBRIS.length) return 'sweepEnd';
    const middle = Math.ceil(DEBRIS.length / 2);
    if (s.cleaned < middle && next.cleaned >= middle) return 'sweepMiddle';
    if (s.cleaned === 0) return 'sweep';
  }
  if (s.action === 'dragging' && next.action === 'working') {
    if (s.phase === 'stretcher') return 'stretcherStop';
    if (s.phase === 'cones') return next.cones.every(Boolean) ? 'secondCone' : 'cone';
    if (s.phase === 'hook' && towType(s) === 'flatbed') {
      // Car 0 is farther from the camera. Both cars later reach the same tow lane.
      return next.selected === 0 ? 'farConnected' : 'connected';
    }
    if (s.phase === 'police') return 'patrolStop';
    if (s.phase === 'tow-exit') return towType(s) === 'flatbed' ? 'flatbedDepart' : 'wheelLiftDepart';
    if (s.phase === 'ambulance') return 'ambulanceStop';
    if (s.phase === 'sweeper') return 'sweeperStop';
  }
  if (!patientOnStretcher(s) && patientOnStretcher(next)) return 'patient';
  if (startsStretcherRoll(s, next)) return 'stretcher';
  if (startsAmbulanceClose(s, next)) return 'closed';
  if (startsAmbulanceDeparture(s, next)) return 'ambulanceDepart';
}

export const createTrafficAudio = (context?: AudioContext) => createAudio(trafficSounds, context);
function trafficMusic(phase: Stage) {
  return phase === 'reopen' || phase === 'complete' ? 'la-rejouissance' : openingMusic['traffic-rescue'];
}

export function createTrafficSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = trafficPersistence) {
  const query = new URLSearchParams(location.search).get('stage'), stage: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'collision';
  const devKey = `town-crew:traffic:dev:v1:${location.search}`;
  const restored = fresh ? undefined : persistence.load(dev, devKey);
  let state = restored ?? createTraffic(stage, dev ? [0, 2] : persistence.newColors());
  if (!dev && restored) persistence.rememberColors(state.colors);
  function save() { persistence.save(dev, devKey, state); }
  mountTrafficUI(app, dev);
  const connect = (scene: TrafficScene, audio: ReturnType<typeof createTrafficAudio>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const hint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    let previous = performance.now(), time = 0, muted = persistence.isMuted();
    const unlockAudio = createAudioUnlocker('traffic-rescue', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, trafficMusic(state.phase), persistence, muted, unlockAudio, events.signal);
    music.preload('la-rejouissance');
    const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, { muted, restored: !!restored, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save));
    audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    function update(next: TrafficState) {
      narration.update(next);
      if (next === state) return;
      if (next.phase === 'reopen' && state.phase !== 'reopen') music.restart(trafficMusic(next.phase));
      const cue = trafficSound(state, next);
      if (cue) audio.play(cue);
      const justOpened = canFinishTraffic(next) && !canFinishTraffic(state);
      state = next;
      if (justOpened) {
        if (!dev) persistence.markCompleted();
        save();
      }
    }
    const pointer = bindPrimaryDrag<{ phase: Stage; plane: number; offset: Point; origin: { x: number; y: number }; screen: { x: number; y: number }; goal?: Goal; settle: number }>(scene.canvas, {
      start(event) {
        unlock();
        if (!scene.hit(event.clientX, event.clientY, state)) return;
        const plane = isDriving(state) ? 1 : 0.7, p = scene.onPlane(event.clientX, event.clientY, plane, state); if (!p) return;
        const anchor = scene.anchor(state), screen = { x: event.clientX, y: event.clientY }; update(grab(state));
        return { phase: state.phase, plane, origin: screen, screen, settle: 0, offset: { x: anchor.x - p.x, y: anchor.y - p.y, z: anchor.z - p.z } };
      },
      move(event, held) {
        if (state.phase !== held.phase || state.action !== 'dragging') return;
        held.screen = { x: event.clientX, y: event.clientY };
        const p = scene.onPlane(event.clientX, event.clientY, held.plane, state); if (!p) return;
        const position = { x: p.x + held.offset.x, y: p.y + held.offset.y, z: p.z + held.offset.z };
        update(isDriving(state) ? drive(state, position.x) : moveHandle(state, position));
        const goal = scene.targets(state, held.screen, held.origin).find(t => t.accepted)?.id;
        if (goal !== held.goal) { held.goal = goal; held.settle = 0; }
      },
      end(held, cancelled) {
        if (held.phase !== state.phase) return;
        const goal = scene.targets(state, held.screen, held.origin).find(t => t.accepted)?.id; update(release(state, cancelled, goal)); save(); },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createTraffic('collision', dev ? chooseColors(state.colors) : persistence.newColors()); music.restart(trafficMusic(state.phase)); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(b => b.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(b => b.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    function syncSound() { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); }
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound(); narration.replay();
    }, options);
    const select = app.querySelector<HTMLSelectElement>('#stage');
    const resetStage = () => { pointer.cancel(); state = createTraffic(select!.value as Stage, state.colors, state.towTypes, state.firstTow); music.restart(trafficMusic(state.phase)); audio.stop(); narration.restart(state); save(); };
    select?.addEventListener('change', resetStage, options); app.querySelector('.reset-stage')?.addEventListener('click', resetStage, options);
    document.addEventListener('visibilitychange', () => { previous = performance.now(); if (document.hidden) save(); }, options); window.addEventListener('pagehide', save, options);
    app.querySelector('.loading')!.remove(); const targets = app.querySelector<HTMLElement>('.traffic-targets')!;
    let targetKey = '', displayed: Stage | undefined, displayedDone = false;
    function label(selector: string, text: string) { const node = app.querySelector(selector); if (node && node.textContent !== text) node.textContent = text; }
    function animate(now: number) {
      const elapsed = document.hidden ? 0 : Math.max(0, (now - previous) / 1000);
      const dt = Math.min(elapsed, 0.1); previous = now; time += dt;
      update(advance(state, elapsed));
      music.frame(state.phase === 'reopen' ? state.elapsed : undefined);
      let held = pointer.context();
      if (held && (held.phase !== state.phase || state.action !== 'dragging')) { pointer.cancel(); held = undefined; }
      if (held && !isDriving(state)) {
        const goal = scene.targets(state, held.screen, held.origin).find(t => t.accepted)?.id;
        if (goal !== held.goal) { held.goal = goal; held.settle = 0; }
        held.settle = goal ? held.settle + dt : 0;
        if (goal && held.settle >= SETTLE_SECONDS) { update(accept(state, goal)); pointer.cancel(); held = undefined; }
      }
      scene.render(state, time); hint.update(scene.dragHint(state), time);
      const items = scene.targets(state, held?.screen, held?.origin), key = items.map(t => t.id).join(',');
      if (key !== targetKey) { targets.innerHTML = items.map(t => `<div class="fire-target traffic-target" role="img" aria-label="目的地：${goalNames[t.id]}" data-goal="${t.id}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/></svg><span>${goalNames[t.id]}</span></div>`).join(''); targetKey = key; }
      items.forEach(t => { const node = targets.querySelector<HTMLElement>(`[data-goal="${t.id}"]`)!; node.style.left = `${t.x}px`; node.style.top = `${t.y}px`; node.dataset.ready = String(t.accepted); node.querySelector('circle')!.style.strokeDashoffset = String(1 - Math.min(1, (t.accepted ? held?.settle ?? 0 : 0) / SETTLE_SECONDS)); });
      const towing = ['tow-arrival', 'hook', 'tow-exit'].includes(state.phase);
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.towed = String(state.towed.filter(Boolean).length); app.dataset.cleaned = String(state.cleaned); app.dataset.colors = state.colors.join(','); app.dataset.selected = String(state.selected); app.dataset.towTypes = state.towTypes.join(','); app.dataset.firstTow = String(state.firstTow); app.dataset.towType = towing ? towType(state) : ''; app.dataset.towSide = towing ? towDirection(state) < 0 ? 'left' : 'right' : '';
      const value = progress(state); app.querySelector<HTMLElement>('.progress span')!.style.transform = `scaleX(${value})`; app.querySelector('.progress')!.setAttribute('aria-valuenow', String(Math.round(value * 100)));
      label('.house-instruction', narration.text() ?? instruction(state, items.some(t => t.accepted)));
      label('.house-detail', towing ? `送去修理 · ${state.towed.filter(Boolean).length} / 2` : state.phase === 'sweep' ? `道路清掃 · ${Math.round(state.cleaned / DEBRIS.length * 100)}%` : '');
      app.querySelectorAll<HTMLElement>('[data-car]').forEach((node, i) => { node.style.color = PALETTE[state.colors[i]]; node.dataset.done = String(state.towed[i]); node.querySelector('b')!.textContent = state.towed[i] ? '✓' : '○'; });
      app.querySelector<HTMLElement>('.traffic-tally')!.hidden = stages.indexOf(state.phase) < 3 || stages.indexOf(state.phase) > stages.indexOf('sweep');
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = !canFinishTraffic(state);
      scene.canvas.style.cursor = state.action === 'dragging' ? 'grabbing' : state.action === 'ready' && state.phase !== 'complete' ? 'grab' : 'default';
      const done = canFinishTraffic(state);
      if (displayed !== state.phase || done !== displayedDone) {
        displayedDone = done;
        const index = stages.indexOf(state.phase), active = index < 3 ? 0 : index < stages.indexOf('sweeper') ? 1 : index < stages.indexOf('ambulance') ? 2 : 3;
        label('#vehicle-name', towing ? (towType(state) === 'flatbed' ? '平板拖吊車' : '吊掛拖吊車') + (state.phase === 'hook' ? ' · 接好小客車' : state.phase === 'tow-exit' ? ' · 送去修理' : '來了') : names[state.phase]);
        app.querySelector('.badge-icon')!.innerHTML = towing && towType(state) === 'wheel-lift' ? liftIcon : Object.values(icons)[active];
        app.querySelectorAll<HTMLElement>('[data-step]').forEach((node, i) => { node.dataset.state = done || i < active ? 'done' : i === active ? 'active' : 'upcoming'; });
        if (select) select.value = state.phase; displayed = state.phase;
      }
      if (dev) { label('#phase', names[state.phase]); label('#action', state.action); }
    }
    narration.start();
    return withAutosave('traffic-rescue', runFrameLoop('traffic-rescue', animate), save, 800);
  });
  return { connect, save };
}
