import { ambience, createAudio } from '../../runtime/audio.ts';
import { taxiBrakeLead, taxiDoorLatchLead } from '../vehicle-sounds.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { transferPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { oncePerDrag } from '../drag-sound.ts';
import { createTransit, chooseRound, validRound, stages, available, currentVehicle, doorClosingStart, DOOR_CLOSE_SECONDS, isDoor, isDriving, grab, drive, moveLuggage, release, advance, progress, canFinish } from './domain/transit.ts';
import type { Stage, TransitState, Vehicle } from './domain/transit.ts';
import { companion, ENTRANCE, FINAL_ENTRANCE_SECONDS, finalVehicle, suitcaseHome } from './domain/terminal.ts';
import { FAREWELL } from './domain/farewell.ts';
import type { TransferScene } from './scene.ts';
import { mountTransferUI, stageName, instruction, vehicleNames } from './ui.ts';
import { transferIcons } from '../../app/transfer-art.ts';

const coachStop = { clip: 'bus-stop', rate: 0.95, trim: 0.92 } as const;
const schoolStop = { clip: 'sweeper-stop', rate: 1.04, trim: 1 } as const;
export const createTransferAudio = (context?: AudioContext) => createAudio({
  leaves: ambience('street-leaves'), farewellLeaves: ambience('street-leaves', 0.25),
  farewellBird: ambience('field-bird', 0.25),
  schoolWait: { ...schoolStop, trim: 0.5 },
  coachWait: { ...coachStop, trim: coachStop.trim * 0.5 },
  taxiWait: { clip: 'taxi-stop', rate: 1, trim: 0.55 },
  busStop: 'bus-stop', door: { clip: 'hsr-open', rate: 0.96, trim: 0.92 }, fold: 'bus-fold',
  busDepart: { clip: 'bus-start', rate: 1, trim: 0.85 },
  schoolStop, schoolOpen: 'school-open', schoolClose: 'school-close',
  schoolDepart: { clip: 'school-start', rate: 1, trim: 0.85 },
  coachStop,
  hatchOpen: { clip: 'hatch-open', rate: 1, trim: 0.85 }, hatch: 'luggage-hatch',
  coachDepart: { clip: 'bus-start', rate: 0.96, trim: 0.96 * 0.85 },
  taxiStop: 'taxi-stop', taxiOpen: 'taxi-open', taxiClose: { clip: 'taxi-door', rate: 1, trim: 0.82 },
  taxiDepart: { clip: 'taxi-start', rate: 1, trim: 0.85 },
  wheels: { clip: 'suitcase', rate: 1, trim: 0.78 }, luggage: 'case-settle',
  platformStep: { clip: 'shoe-landing', rate: 1, trim: 0.25 / 0.72 },
  platformCase: { clip: 'case-settle', rate: 1, trim: 0.55 },
}, context);

export function transferSound(s: TransitState, next: TransitState) {
  if (s.phase === next.phase) {
    if (s.phase === 'transfer-entrance' || s.phase === 'coach-entrance') {
      const final = s.phase === 'coach-entrance';
      const vehicle = final ? finalVehicle(s.round) : companion(s.round);
      // End the last bus brake just before the instruction to drive it to the platform.
      const end = final ? FINAL_ENTRANCE_SECONDS - 0.1 : ENTRANCE.companionStart + ENTRANCE.companionSeconds;
      const brake = end - (vehicle === 'school' ? 0.51 : 0.52);
      if (s.elapsed < brake && next.elapsed >= brake && next.elapsed < end) {
        return vehicle === 'school' ? 'schoolWait' : 'coachWait';
      }
      if (!final) {
        const taxi = ENTRANCE.taxiStart + ENTRANCE.taxiSeconds;
        if (s.elapsed < taxi - taxiBrakeLead && next.elapsed >= taxi - taxiBrakeLead && next.elapsed < taxi) return 'taxiWait';
        if (s.elapsed < 1.4 && next.elapsed >= 1.4 && next.elapsed < brake - 1) return 'leaves';
      }
      return;
    }
    // The steward waves after the last vehicle leaves, whether it was the school bus or coach.
    const wave = 3.1 - FAREWELL.departure;
    if (s.phase === 'celebrate' && s.elapsed < wave && next.elapsed >= wave) return 'farewellLeaves';
    if (s.phase === 'celebrate' && s.elapsed < 4.8 && next.elapsed >= 4.8 && next.elapsed < 5) return 'farewellBird';
    // The hard case lands 0.1 s into the recording, at the end of the 1.1 s slide.
    if (s.phase === 'loading' && s.elapsed < 1 && next.elapsed >= 1) return 'luggage';
    const start = doorClosingStart[s.phase];
    if (start !== undefined) {
      // Only the sixth traveller's step, 30 ms before reaching platform height at 4.28 s.
      if (s.phase === 'unloading' && s.elapsed < 4.25 && next.elapsed >= 4.25 && next.elapsed < 4.45) return 'platformStep';
      // The case lands at 5.2 s, just before the folding door starts closing.
      if (s.phase === 'unloading' && s.elapsed < 5.1 && next.elapsed >= 5.1 && next.elapsed < start) return 'platformCase';
      // The coach shuts both doors together. Use only the hatch and time its latch to contact.
      const vehicle = currentVehicle(s);
      const end = start + DOOR_CLOSE_SECONDS;
      const at = vehicle === 'taxi' ? end - taxiDoorLatchLead : vehicle === 'coach' ? end - 0.4 : start;
      if (s.elapsed < at && next.elapsed >= at) {
        if (vehicle === 'taxi') return 'taxiClose';
        if (vehicle === 'coach') return 'hatch';
        return vehicle === 'school' ? 'schoolClose' : 'fold';
      }
    }
    if (s.phase === 'luggage' && s.action === 'dragging' && next.action === 'dragging' && !s.aim && !next.aim) {
      const home = suitcaseHome(s.round);
      // scene.world projects pointer drags onto y = 0.6, above the resting case.
      const rolled = (bag: TransitState['luggage']) => Math.hypot(bag.x - home.x, bag.z - home.z) >= 0.18 - 1e-9;
      if (s.luggage.y <= 0.6 && next.luggage.y <= 0.6 && !rolled(s.luggage) && rolled(next.luggage)) return 'wheels';
    }
    return;
  }
  if (next.phase.endsWith('-door')) return `${currentVehicle(next)}Stop` as const;
  if (isDoor(s)) {
    const vehicle = currentVehicle(s);
    if (vehicle === 'taxi') return 'taxiOpen';
    if (vehicle === 'coach') return 'hatchOpen';
    return vehicle === 'school' ? 'schoolOpen' : 'door';
  }
  if (next.phase.endsWith('-departure')) return `${currentVehicle(s)}Depart` as const;
}

function transferMusic(phase: Stage) {
  return phase === 'coach-departure' || phase === 'celebrate' || phase === 'complete' ? 'twinkle-variations' : openingMusic['passenger-transfer'];
}

export function createTransferSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = transferPersistence) {
  const params = new URLSearchParams(location.search), query = params.get('stage'), phase: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'intro';
  const devKey = `town-crew:transfer:dev:v1:${location.search}`;
  const restored = fresh ? undefined : persistence.load(dev, devKey);
  const configured = { layout: Number(params.get('layout') ?? 0), palette: Number(params.get('palette') ?? 0), cast: 0, companion: params.get('companion') ?? 'school' };
  let state = restored ?? createTransit(phase, dev ? validRound(configured) ? configured : { layout: 0, palette: 0, cast: 0 } : persistence.newRound());
  if (!dev && restored) persistence.rememberRound(state.round);
  function save() { persistence.save(dev, devKey, state); }
  mountTransferUI(app, dev);
  const connect = (scene: TransferScene, audio: ReturnType<typeof createTransferAudio>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const hint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    let previous = performance.now(), time = 0, muted = persistence.isMuted(), preferred: Vehicle | undefined;
    const unlockAudio = createAudioUnlocker('passenger-transfer', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, transferMusic(state.phase), persistence, muted, unlockAudio, events.signal);
    music.preload('twinkle-variations');
    const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, { muted, restored: !!restored, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save));
    audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    const nextSound = oncePerDrag(transferSound, 'wheels');
    function update(next: TransitState) {
      narration.update(next);
      if (next === state) return;
      const phaseChanged = next.phase !== state.phase, justFinished = canFinish(next) && !canFinish(state);
      if (phaseChanged) {
        const tune = transferMusic(next.phase);
        if (tune !== transferMusic(state.phase)) music.restart(tune);
        if (next.phase === 'choose') preferred = undefined;
      }
      const cue = nextSound(state, next);
      if (cue) audio.play(cue);
      if (justFinished && !dev) persistence.markCompleted();
      state = next;
      if (phaseChanged || justFinished) save();
    }
    interface Held { phase: Stage; vehicle: Vehicle; value: number; origin: { x: number; y: number }; offset: { x: number; y: number }; vector: { x: number; y: number }; bagOffset: { x: number; z: number } }
    const pointer = bindPrimaryDrag<Held>(scene.canvas, {
      start(event) {
        unlock(); const vehicle = scene.hit(event.clientX, event.clientY, state); if (!vehicle) return;
        const t = scene.task(state, vehicle), r = scene.canvas.getBoundingClientRect(), p = scene.world({ x: event.clientX, y: event.clientY });
        update(grab(state, vehicle)); preferred = vehicle;
        return { phase: state.phase, vehicle, value: t.value, origin: { x: event.clientX, y: event.clientY }, offset: { x: r.x + t.from.x - event.clientX, y: r.y + t.from.y - event.clientY }, vector: { x: (t.to.x - t.from.x) / Math.max(0.01, 1 - t.value), y: (t.to.y - t.from.y) / Math.max(0.01, 1 - t.value) }, bagOffset: { x: state.luggage.x - p.x, z: state.luggage.z - p.z } };
      },
      move(event, held) {
        if (state.phase !== held.phase || state.action !== 'dragging') return;
        const dx = event.clientX - held.origin.x, dy = event.clientY - held.origin.y;
        const unfinished = isDriving(state) ? state.travel > 0 : isDoor(state) ? state.doors[held.vehicle] > 0 : false;
        if (Math.hypot(dx, dy) < 10 && !unfinished) return;
        if (state.phase === 'luggage') {
          const p = scene.world({ x: event.clientX, y: event.clientY }); p.x += held.bagOffset.x; p.z += held.bagOffset.z;
          update(moveLuggage(state, p, scene.nearCargo(state, { x: event.clientX, y: event.clientY }, p)));
        } else if (isDoor(state)) {
          const v = held.vector, value = held.value + (dx * v.x + dy * v.y) / (v.x * v.x + v.y * v.y);
          update(drive(state, value));
        } else update(drive(state, scene.target(state, held.vehicle, { x: event.clientX + held.offset.x, y: event.clientY + held.offset.y })));
      },
      end(held, cancelled) { if (held.phase === state.phase) update(release(state, cancelled)); save(); },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createTransit('intro', dev ? chooseRound(state.round) : persistence.newRound(state.round)); preferred = undefined; music.restart(transferMusic(state.phase)); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(b => b.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(b => b.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    app.querySelectorAll<HTMLButtonElement>('[data-vehicle]').forEach(b => b.addEventListener('click', () => { preferred = b.dataset.vehicle as Vehicle; unlock(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    function syncSound() { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); }
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound(); narration.replay();
    }, options);
    const select = app.querySelector<HTMLSelectElement>('#stage'), layout = app.querySelector<HTMLSelectElement>('#layout'), palette = app.querySelector<HTMLSelectElement>('#palette'), paired = app.querySelector<HTMLSelectElement>('#companion');
    if (paired) paired.value = companion(state.round);
    const reset = () => { pointer.cancel(); state = createTransit(select!.value as Stage, { ...state.round, layout: Number(layout!.value) as 0 | 1, palette: Number(palette!.value), companion: paired!.value as 'school' | 'coach' }); preferred = undefined; music.restart(transferMusic(state.phase)); audio.stop(); narration.restart(state); save(); };
    select?.addEventListener('change', reset, options); layout?.addEventListener('change', reset, options); palette?.addEventListener('change', reset, options); paired?.addEventListener('change', reset, options); app.querySelector('.reset-stage')?.addEventListener('click', reset, options);
    document.addEventListener('visibilitychange', () => { previous = performance.now(); if (document.hidden) save(); }, options); window.addEventListener('pagehide', save, options);
    app.querySelector('.loading')!.remove();
    const goal = app.querySelector<HTMLElement>('.transfer-goal')!, grip = app.querySelector<HTMLElement>('.transfer-grip')!;
    const label = (selector: string, text: string) => { const node = app.querySelector(selector)!; if (node.textContent !== text) node.textContent = text; };
    let displayed = '';
    function animate(now: number) {
      music.frame();
      const dt = document.hidden ? 0 : Math.min((now - previous) / 1000, 0.1); previous = now; time += dt; update(advance(state, dt));
      const held = pointer.context(); if (held && (held.phase !== state.phase || state.action !== 'dragging')) pointer.cancel();
      scene.render(state, time, preferred); hint.update(scene.hint(state, preferred), time);
      const eligible = available(state), choosing = state.phase === 'choose' && eligible.length === 2, vehicle = preferred && eligible.includes(preferred) ? preferred : choosing ? undefined : eligible[0];
      const t = vehicle ? scene.task(state, vehicle) : undefined;
      goal.hidden = !t || t.kind === 'drive' && !state.phase.endsWith('-exit'); grip.hidden = !t || t.kind === 'drive';
      if (t && !goal.hidden) {
        goal.style.left = `${t.to.x}px`; goal.style.top = `${t.to.y}px`; goal.dataset.kind = t.kind; goal.dataset.ready = String(state.phase === 'luggage' && state.aim === 1);
        goal.querySelector('span')!.textContent = t.kind === 'door' ? '拉開' : t.kind === 'luggage' ? '行李艙' : '出發';
        goal.setAttribute('aria-label', t.kind === 'luggage' ? '目的地：遊覽車行李艙' : t.kind === 'door' ? '目的地：拉開車門' : '目的地：出發');
        grip.style.left = `${t.from.x}px`; grip.style.top = `${t.from.y}px`;
      }
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.layout = String(state.round.layout); app.dataset.palette = String(state.round.palette); app.dataset.companion = companion(state.round); app.dataset.order = state.order.join(','); app.dataset.vehicle = currentVehicle(state); app.dataset.travel = String(state.travel); app.dataset.doors = JSON.stringify(state.doors); app.dataset.luggage = JSON.stringify(state.luggage); app.dataset.elapsed = String(state.elapsed);
      const value = progress(state); app.querySelector<HTMLElement>('.progress span')!.style.transform = `scaleX(${value})`; app.querySelector('.progress')!.setAttribute('aria-valuenow', String(Math.round(value * 100)));
      label('.house-instruction', narration.text() ?? instruction(state)); label('.house-detail', choosing ? `計程車到專屬載客區・${vehicleNames[companion(state.round)]}到大型車月台` : state.phase === 'luggage' ? '對準敞開的行李艙，就會自動放好' : '');
      const picker = app.querySelector<HTMLElement>('.transfer-picker')!; picker.hidden = state.phase !== 'choose' || state.action !== 'ready' || eligible.length < 2;
      picker.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
        const v = b.dataset.vehicle as 'taxi' | 'school' | 'coach', p = scene.choice(state, v), ring = app.querySelector<HTMLElement>(`[data-choice="${v}"]`)!;
        b.hidden = !eligible.includes(v); ring.hidden = !choosing || !eligible.includes(v); ring.style.left = `${p.from.x}px`; ring.style.top = `${p.from.y}px`; ring.style.width = `${p.width}px`; ring.style.height = `${p.height}px`;
        b.style.left = `${p.button.x}px`; b.style.top = `${p.button.y}px`;
        b.disabled = !eligible.includes(v); b.setAttribute('aria-pressed', String(preferred === v));
      });
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = !canFinish(state);
      app.querySelector<HTMLElement>('.transfer-finish')!.hidden = state.phase !== 'complete';
      scene.canvas.style.cursor = state.action === 'dragging' ? 'grabbing' : eligible.length ? 'grab' : 'default';
      app.querySelectorAll<HTMLElement>('[data-step]').forEach(node => { const v = node.dataset.step as Vehicle, done = v === 'bus' ? stages.indexOf(state.phase) >= stages.indexOf('transfer-entrance') : state.order.includes(v) || v === finalVehicle(state.round) && ['celebrate', 'complete'].includes(state.phase); node.dataset.state = done ? 'done' : choosing && eligible.includes(v) || currentVehicle(state) === v ? 'active' : 'upcoming'; });
      const shown = state.phase === 'choose' ? vehicle ?? currentVehicle(state) : currentVehicle(state), key = `${state.phase}:${shown}:${companion(state.round)}`;
      if (displayed !== key) { label('#vehicle-name', state.phase.startsWith('transfer-') && state.phase !== 'transfer-entrance' ? `${vehicleNames[shown]} · ${state.phase.endsWith('-door') ? '打開車門' : state.phase.endsWith('-exit') ? '出發' : state.phase.endsWith('-departure') ? '離站中' : '接送乘客'}` : stageName(state.phase, state.round)); const badge = app.querySelector<HTMLElement>('.badge-icon')!; badge.innerHTML = choosing ? transferIcons.taxi + transferIcons[companion(state.round)] : transferIcons[shown]; badge.dataset.choice = String(choosing); if (select) { select.value = state.phase; for (const option of select.options) option.textContent = stageName(option.value as Stage, state.round); } displayed = key; }
      if (dev) { label('#phase', stageName(state.phase, state.round)); label('#action', state.action); layout!.value = String(state.round.layout); palette!.value = String(state.round.palette); paired!.value = companion(state.round); }
    }
    narration.start();
    return withAutosave('passenger-transfer', runFrameLoop('passenger-transfer', animate), save, 700);
  });
  return { connect, save };
}
