import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic, type Tune } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { portPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { screenDistance } from '../../runtime/crane-control.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import { CRANE_ATTACH_SECONDS } from '../../runtime/crane-control.ts';
import { ambience, createAudio } from '../../runtime/audio.ts';
import { freightStopSound } from '../construction-sounds.ts';
import { FORK_EXIT_TURN_SECONDS, HIGH_PICKUP_AT, QUAY_FORK_LOWER_AT, DEPLOY_SECONDS, RETRACT_SECONDS, FERRY_MIDPOINT, farewellTime, createPort, chooseRound, missionStages, isCraneStage, loweringStart, craneSource, forkCount, available, grab, drive, moveLoad, release, advance, canFinish, progress, smooth } from './domain/port.ts';
import type { Stage, PortState, Cargo } from './domain/port.ts';
import type { PortScene } from './scene.ts';
import { mountPortUI, iconsFor, stepIndex, vehicleIcon, phaseName, stageOptions, instruction } from './ui.ts';
export const createPortAudio = (context?: AudioContext) => createAudio({
  quayLap: ambience('quay-lap', 0.25),
  gull: ambience('distant-gull', 0.25), ferry: ambience('trawl-wake', 0.25),
  moored: { clip: 'ship-moor', rate: 1, trim: 0.84 }, emptyMoor: { clip: 'mooring', rate: 1.04, trim: 0.9 },
  parked: 'empty-flatbed-stop', freightStop: freightStopSound,
  pickup: { clip: 'sling-lift', rate: 0.96, trim: 1 }, shipPickup: { clip: 'sling-lift', rate: 0.96, trim: 0.84 },
  lower: 'cargo-winch', shipLower: { clip: 'cargo-winch', rate: 1, trim: 0.84 },
  fork: { clip: 'forklift', rate: 1, trim: 0.84 }, emptyFork: { clip: 'hydraulic', rate: 1, trim: 0.5 }, highFork: 'fork-high',
  lowerFork: { clip: 'hydraulic', rate: 1, trim: 0.38 },
  withdraw: 'fork-out', farWithdraw: { clip: 'fork-out', rate: 1, trim: 0.84 },
  fruit: { clip: 'fruit-crate', rate: 1, trim: 0.9 }, toys: { clip: 'toy-crate', rate: 1, trim: 0.9 },
  raise: { clip: 'wheel-raise', rate: 1.04, trim: 0.82 },
  ship: { clip: 'deck-full', rate: 1.04, trim: 0.92 * 0.84 }, fullShip: { clip: 'deck-full', rate: 1, trim: 0.84 },
  truck: 'truck-seat', fullTruck: 'flatbed-full',
  sail: 'ship-wake', emptyWake: { clip: 'trawl-wake', rate: 1.04, trim: 0.88 },
  deploy: { clip: 'hydraulic', rate: 1, trim: 0.72 }, retract: 'outrigger',
  craneDepart: { clip: 'roller-start', rate: 0.95, trim: 0.6 },
  freightDepart: { clip: 'freight-start', rate: 1, trim: 0.65 },
  emptyTruck: { clip: 'diesel', rate: 1, trim: 0.7 },
  forkDepart: { clip: 'fork-exit', rate: 1, trim: 0.65 },
}, context);

export function portSound(s: PortState, next: PortState) {
  const outbound = s.round.direction === 'load';
  if (s.action === 'hoisting' && s.elapsed < CRANE_ATTACH_SECONDS && next.elapsed >= CRANE_ATTACH_SECONDS) {
    return outbound ? 'pickup' : 'shipPickup';
  }
  if (s.action === 'lowering' && next.action === 'lowering') {
    const start = loweringStart(s);
    // On the long traverse, align the winch peak with the fastest part of the descent.
    const winch = s.lift === 1 && start > 0
      ? s.elapsed < 0.85 && next.elapsed >= 0.85
      : s.elapsed <= start && next.elapsed > start;
    if (winch) return outbound ? 'shipLower' : 'lower';
  }
  if (s.phase === 'crane-ready') {
    // Finish the hydraulic stroke as the supports touch down.
    const deployAt = DEPLOY_SECONDS - 0.4;
    if (s.elapsed < deployAt && next.elapsed >= deployAt) return 'deploy';
  }
  if (s.phase === 'crane-exit') {
    const retractAt = RETRACT_SECONDS - 0.5;
    if (s.elapsed < retractAt && next.elapsed >= retractAt) return 'retract';
    const departAt = RETRACT_SECONDS + 0.35;
    if (s.elapsed < departAt && next.elapsed >= departAt) return 'craneDepart';
  }
  // The empty ship and loaded truck leave together. Let the wake fade first.
  if (s.phase === 'departure' && !outbound && s.elapsed < 0.9 && next.elapsed >= 0.9) return 'freightDepart';
  if (s.phase === 'arrival' && next.phase === 'arrival') {
    // One final lap as the ferry recedes, 15 seconds after departure.
    if (next.elapsed >= 11.4) return s.elapsed < 11.4 && next.elapsed < 11.6 ? 'quayLap' : undefined;
    if (s.elapsed < 2.4 && next.elapsed >= 2.4) return 'gull';
    if (farewellTime(s) < FERRY_MIDPOINT && farewellTime(next) >= FERRY_MIDPOINT) return 'ferry';
  }
  if (s.phase === 'forklift-exit') {
    // Only the outbound route sends the flatbed away. Let its engine fade before the forklift.
    if (outbound && s.elapsed < 0.2 && next.elapsed >= 0.2) return 'emptyTruck';
    const depart = outbound ? 1.15 : FORK_EXIT_TURN_SECONDS;
    if (s.elapsed < depart && next.elapsed >= depart) return 'forkDepart';
  }
  // Both crates are on the quay. Let the first machine's motor die away before the shore lap.
  if (s.phase === (outbound ? 'forklift-exit' : 'crane-exit')) {
    const at = outbound ? 2.3 : 2.7, until = outbound ? 2.5 : 2.9;
    if (s.elapsed < at && next.elapsed >= at && next.elapsed < until) return 'quayLap';
  }
  // On the quay the load rises immediately. At the truck the empty forks rise first.
  if (s.action === 'dragging' && next.action === 'picking') return outbound ? 'emptyFork' : 'fork';
  if (outbound) {
    // The pallet leaves the truck before the forklift reverses and turns.
    if (s.action === 'picking' && s.elapsed < HIGH_PICKUP_AT && next.elapsed >= HIGH_PICKUP_AT) return 'highFork';
    if (s.action === 'loading' && next.action === 'loading' &&
        s.elapsed < QUAY_FORK_LOWER_AT && next.elapsed >= QUAY_FORK_LOWER_AT) return 'lowerFork';
  } else {
    // Only the shore-to-truck route raises a loaded pallet before insertion.
    if (s.action === 'dragging' && next.action === 'loading') return 'raise';
  }
  if (s.action === 'returning') {
    // The tines take longer to clear the second truck slot on the return route.
    const at = !outbound && s.loaded.length === 2 ? 0.54 : 0.35;
    if (s.elapsed < at && next.elapsed >= at) return outbound ? 'farWithdraw' : 'withdraw';
  }
  // Both routes stage pallets on the quay, then seat them on the ship or flatbed.
  if (next.unloaded.length > s.unloaded.length) return next.unloaded[s.unloaded.length] === 0 ? 'fruit' : 'toys';
  if (next.loaded.length > s.loaded.length) {
    if (next.loaded.length === 2) return outbound ? 'fullShip' : 'fullTruck';
    return outbound ? 'ship' : 'truck';
  }
  if (s.phase === next.phase) return;
  if (s.phase === 'boat') return outbound ? 'emptyMoor' : 'moored';
  if (s.phase === 'truck') return outbound ? 'freightStop' : 'parked';
  if (next.phase === 'departure') return outbound ? 'sail' : 'emptyWake';
}

const departureMusic = 'alla-hornpipe';
function portMusic(state: PortState) {
  const shipUnderway = state.phase === 'ship-transport' && state.haul > 0;
  return shipUnderway || state.phase === 'departure' || state.phase === 'arrival' || state.phase === 'complete'
    ? departureMusic : openingMusic['port-cargo'];
}

export function createPortSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = portPersistence) {
  const params = new URLSearchParams(location.search), requested = params.get('stage'), direction = params.get('direction') === 'load' ? 'load' : 'unload';
  const phase: Stage = dev && !fresh && missionStages(direction).includes(requested as Stage) ? requested as Stage : 'boat';
  const devKey = `town-crew:port:dev:v1:${location.search}`;
  const restored = fresh ? undefined : persistence.load(dev, devKey);
  const palette = Number(params.get('palette') ?? 0), layout = params.get('layout') === '1' ? 1 : 0;
  let state = restored ?? createPort(phase, dev ? { layout, direction, palette: Number.isInteger(palette) && palette >= 0 && palette < 4 ? palette : 0 } : persistence.newRound());
  if (!dev && restored) persistence.rememberRound(state.round);
  function save() { persistence.save(dev, devKey, state); }
  mountPortUI(app, dev, state.round.direction);
  const connect = (scene: PortScene, audio: ReturnType<typeof createPortAudio>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const hint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    let previous = performance.now(), time = 0, muted = persistence.isMuted();
    const unlockAudio = createAudioUnlocker('port-cargo', audio, events.signal, dev);
    let tune: Tune = portMusic(state);
    const music = yield* acquireMusicControls(app, audio, tune, persistence, muted, unlockAudio, events.signal);
    function restartMusic() {
      tune = portMusic(state);
      music.restart(tune);
    }
    music.preload(departureMusic);
    const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, { muted, restored: !!restored, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save));
    audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    function update(next: PortState) {
      narration.update(next);
      if (next === state) return;
      const checkpoint = next.phase !== state.phase || next.action !== state.action || next.unloaded.length !== state.unloaded.length || next.loaded.length !== state.loaded.length;
      const cue = portSound(state, next);
      if (cue) audio.play(cue);
      if (tune !== departureMusic && portMusic(next) === departureMusic) {
        tune = departureMusic;
        music.restart(tune);
      }
      const finished = canFinish(next) && !canFinish(state);
      if (finished && !dev) persistence.markCompleted();
      state = next; if (checkpoint || finished) save();
    }
    const pointer = bindPrimaryDrag<{ phase: Stage; cargo: boolean; drop?: number; preview?: Cargo; previous: { x: number; y: number }; origin: { x: number; y: number }; offset: { x: number; y: number } }>(scene.canvas, {
      start(event) {
        unlock(); const hit = scene.hit(event.clientX, event.clientY, state); if (hit === undefined) return;
        const id = typeof hit === 'number' ? hit : undefined, info = scene.task(state, id)!, r = scene.canvas.getBoundingClientRect();
        update(grab(state, id));
        const origin = { x: event.clientX, y: event.clientY };
        return { phase: state.phase, cargo: isCraneStage(state), origin, previous: origin, offset: { x: r.x + info.from.x - event.clientX, y: r.y + info.from.y - event.clientY } };
      },
      move(event, held) {
        const threshold = state.phase === 'forklift' && state.selected === null && available(state).length > 1 ? 25 : 10;
        if (state.phase !== held.phase || state.action !== 'dragging') return;
        if (!held.cargo && Math.hypot(event.clientX - held.origin.x, event.clientY - held.origin.y) < threshold) return;
        const pointer = { x: event.clientX, y: event.clientY }, adjusted = { x: pointer.x + held.offset.x, y: pointer.y + held.offset.y };
        if (held.cargo) {
          const target = scene.loadTarget(state, pointer, adjusted, held.previous, held.origin);
          held.previous = pointer; held.preview = target.preview; held.drop = target.drop;
          update(moveLoad(state, target, target.id));
        }
        else { const target = scene.driveTarget(state, adjusted, { x: held.origin.x + held.offset.x, y: held.origin.y + held.offset.y }); update(drive(state, target.value, target.id)); }
      },
      end(held, cancelled) {
        if (state.phase !== held.phase) return;
        if (!cancelled && held.preview !== undefined) update(moveLoad(state, craneSource(state, held.preview), held.preview));
        update(release(state, cancelled)); save();
      },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createPort('boat', dev ? chooseRound(state.round) : persistence.newRound(state.round)); restartMusic(); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(b => b.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(b => b.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    function syncSound() { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); }
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound(); narration.replay();
    }, options);
    const stage = app.querySelector<HTMLSelectElement>('#stage'), layout = app.querySelector<HTMLSelectElement>('#layout'), palette = app.querySelector<HTMLSelectElement>('#palette'), directionControl = app.querySelector<HTMLSelectElement>('#direction');
    if (directionControl) directionControl.value = state.round.direction;
    const reset = () => { pointer.cancel(); state = createPort(stage!.value as Stage, { layout: Number(layout!.value) as 0 | 1, palette: Number(palette!.value), direction: directionControl!.value === 'load' ? 'load' : 'unload' }); restartMusic(); audio.stop(); narration.restart(state); save(); };
    [stage, layout, palette, directionControl].forEach(node => node?.addEventListener('change', reset, options)); app.querySelector('.reset-stage')?.addEventListener('click', reset, options);
    document.addEventListener('visibilitychange', () => { previous = performance.now(); if (document.hidden) save(); }, options); window.addEventListener('pagehide', save, options);
    app.querySelector('.loading')!.remove();
    const target = app.querySelector<HTMLElement>('.port-target')!, sources = app.querySelector<HTMLElement>('.port-sources')!;
    let sourceKey = '', displayed = '';
    const label = (selector: string, text: string) => { const node = app.querySelector(selector)!; if (node.textContent !== text) node.textContent = text; };
    function animate(now: number) {
      music.frame();
      const dt = document.hidden ? 0 : Math.min((now - previous) / 1000, 0.1); previous = now; time += dt; update(advance(state, dt));
      const held = pointer.context(); if (held && (held.phase !== state.phase || state.action !== 'dragging')) pointer.cancel();
      scene.render(state, time, held?.drop); hint.update(scene.hint(state), time);
      const crane = isCraneStage(state);
      const flash = (state.action === 'hoisting' || state.action === 'lowering') && state.elapsed < 0.32;
      const info = scene.task(state);
      const parking = state.phase === 'boat' || state.phase === 'truck';
      target.hidden = !info || parking;
      if (info && !parking) {
        target.dataset.crane = String(crane);
        target.dataset.pickup = String(crane && !state.craneAttached);
        target.style.left = `${info.to.x}px`; target.style.top = `${info.to.y}px`;
        const near = crane && state.craneAttached && screenDistance(info.from, info.to) <= 54;
        target.dataset.ready = String(flash || state.action === 'dragging' && (near || state.elapsed > 0));
        target.querySelector('span')!.textContent = isCraneStage(state) ? !state.craneAttached ? '吊起貨箱' : state.round.direction === 'load' ? '裝到船上' : '卸在這裡' : state.phase === 'forklift' ? state.carrying ? state.round.direction === 'load' ? '卸在這裡' : '裝到車上' : '叉起貨箱' : '出發';
        if (!crane) target.querySelector('circle')!.style.strokeDashoffset = String(1 - Math.min(1, state.elapsed / 0.4));
      }
      const availableSources = scene.sources(state), key = availableSources.map(p => p.id).join(',');
      if (key !== sourceKey) { sources.innerHTML = availableSources.map(p => `<div class="port-source" data-cargo="${p.id}" role="img" aria-label="可搬運的${p.id ? '玩具' : '食物'}貨箱"></div>`).join(''); sourceKey = key; }
      // A nearby outline is only feedback. Release accepts an actual preview.
      const near = crane && held && info && state.action === 'dragging'
        ? availableSources.filter(p => screenDistance(info.from, p) <= (p.size ?? 0) / 2 + 20)
          .sort((a, b) => screenDistance(info.from, a) - screenDistance(info.from, b))[0]?.id
        : undefined;
      availableSources.forEach(p => {
        const node = sources.querySelector<HTMLElement>(`[data-cargo="${p.id}"]`)!;
        node.style.left = `${p.x}px`; node.style.top = `${p.y}px`;
        node.dataset.preview = String((held?.preview ?? near) === p.id);
        node.style.width = node.style.height = p.size !== undefined ? `${p.size + 4}px` : '';
      });
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.layout = String(state.round.layout); app.dataset.palette = String(state.round.palette);
      app.dataset.direction = state.round.direction;
      app.dataset.attached = String(state.craneAttached);
      app.dataset.unloaded = state.unloaded.join(','); app.dataset.loaded = state.loaded.join(','); app.dataset.selected = state.selected === null ? '' : String(state.selected); app.dataset.carrying = String(state.carrying);
      app.dataset.work = JSON.stringify({ boat: state.boat, truck: state.truck, haul: state.haul, fork: state.forkTravel }); app.dataset.load = JSON.stringify(state.load);
      const value = progress(state); app.querySelector<HTMLElement>('.progress span')!.style.transform = `scaleX(${value})`; app.querySelector('.progress')!.setAttribute('aria-valuenow', String(Math.round(value * 100)));
      const outgoing = state.round.direction === 'load';
      label('.house-instruction', narration.text() ?? instruction(state)); label('.house-detail', isCraneStage(state) || state.phase === 'crane-exit' ? outgoing ? `裝上貨船 · ${state.loaded.length} / 2` : `卸貨到岸 · ${state.unloaded.length} / 2` : state.phase === 'forklift' || state.phase === 'forklift-exit' ? `${outgoing ? '卸車到岸' : '裝好物資'} · ${forkCount(state)} / 2` : outgoing ? '裝船送出去 · 平板車 → 碼頭 → 貨船' : '卸船送進城 · 貨船 → 碼頭 → 平板車');
      app.querySelectorAll<HTMLElement>('[data-cargo-status]').forEach(node => { const id = Number(node.dataset.cargoStatus) as Cargo; node.dataset.done = String(state.loaded.includes(id)); node.querySelector('b')!.textContent = state.loaded.includes(id) ? '✓' : state.unloaded.includes(id) ? '↓' : ''; });
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = !canFinish(state);
      const arrival = app.querySelector<HTMLElement>(outgoing ? '.port-boat-arrival' : '.port-truck-arrival')!;
      app.querySelectorAll<HTMLElement>('.port-arrival').forEach(node => { node.hidden = node !== arrival || state.phase !== 'arrival' || canFinish(state); });
      const elapsed = state.elapsed;
      arrival.querySelector(outgoing ? '.port-arrival-boat' : '.port-arrival-truck')!.setAttribute('transform', `translate(${35 - (1 - smooth(elapsed / 2)) * 145} ${outgoing ? 82 : 80})`);
      arrival.querySelector('.port-arrival-boxes')!.setAttribute('opacity', String(smooth((elapsed - 2) / 1.5)));
      arrival.querySelector(outgoing ? '.boat-cargo' : '.freight-cargo')!.setAttribute('opacity', String(1 - smooth((elapsed - 2) / 1.5)));
      const active = stepIndex(state), displayKey = `${state.round.direction}:${state.phase}`;
      if (displayed !== displayKey) {
        const steps = app.querySelector('.mission-steps')!;
        steps.innerHTML = iconsFor(state.round.direction).map((icon, n) => `<span data-step="${n}">${icon}</span>`).join('');
        steps.setAttribute('aria-label', outgoing ? '平板車、堆高機、吊車、貨船' : '貨船、吊車、堆高機、平板車');
        label('#vehicle-name', phaseName(state.phase, state.round.direction)); app.querySelector('.badge-icon')!.innerHTML = vehicleIcon(state);
        label('.mission-badge .eyebrow', outgoing ? '一起，把物資送往對岸' : '一起，把物資送進城');
        if (stage) { stage.innerHTML = stageOptions(state.round.direction); stage.value = state.phase; label('.dev-intro', outgoing ? '平板車 → 兩趟卸車 → 兩次吊裝 → 貨船' : '貨船 → 兩次吊卸 → 兩趟叉運 → 平板車'); }
        displayed = displayKey;
      }
      app.querySelectorAll<HTMLElement>('[data-step]').forEach((node, n) => { const done = n === 0 ? state.boat === 1 && state.truck === 1 : n === 1 ? state.unloaded.length === 2 : n === 2 ? state.loaded.length === 2 : state.haul === 1; node.dataset.state = active === n && !canFinish(state) ? 'active' : done ? 'done' : 'upcoming'; });
      scene.canvas.style.cursor = state.action === 'dragging' ? 'grabbing' : info && !flash ? 'grab' : 'default';
      if (dev) { label('#phase', phaseName(state.phase, state.round.direction)); label('#action', state.action); layout!.value = String(state.round.layout); palette!.value = String(state.round.palette); directionControl!.value = state.round.direction; }
    }
    narration.start();
    return withAutosave('port-cargo', runFrameLoop('port-cargo', animate), save, 700);
  });
  return { connect, save };
}
