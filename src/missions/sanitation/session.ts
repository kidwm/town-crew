import { ambience, createAudio } from '../../runtime/audio.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { sanitationPersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { oncePerDrag } from '../drag-sound.ts';
import { sweepContacts } from './sweep.ts';
import { createSanitation, chooseRound, validRound, stages, available, currentVehicle, driving, lifting, grab, drive, moveItem, release, advance, progress, vehicles, cargoPairs, vehicleOrder, stageOrder, phaseDuration, isRecyclable } from './domain/sanitation.ts';
import type { Stage, SanitationState, Item, Service } from './domain/sanitation.ts';
import { BIN_RETURN_AT, BRUSH_DEPLOY_START, BRUSH_STOW_END, LID_CLOSED_AT, home } from './domain/site.ts';
import type { SanitationScene } from './scene.ts';
import { mountSanitationUI, names, instruction, vehicleNames } from './ui.ts';
import { sanitationIcons } from '../../app/sanitation-art.ts';
const tuneFor = (state: SanitationState) => currentVehicle(state) === 'garbage' ? openingMusic.sanitation : 'maidens-prayer';
export const createSanitationAudio = (context?: AudioContext) => createAudio({
  rustle: ambience('street-leaves'), quietStreet: ambience('street-leaves', 0.25), bird: ambience('field-bird', 0.25),
  garbageStop: { clip: 'bus-stop', rate: 0.96, trim: 0.65 / 0.72 }, recycleStop: 'recycle-stop', foodStop: 'food-stop',
  bag: 'bag', secondBag: 'bag-on-bag', press: 'compactor', lock: 'bin-mount', tip: 'bin-tip', scraps: 'scraps', lid: 'bin-lid',
  fullRoll: { clip: 'bin-roll', rate: 0.96, trim: 0.65 },
  farLock: { clip: 'bin-mount', rate: 1, trim: 0.84 },
  farTip: { clip: 'bin-tip', rate: 1, trim: 0.84 },
  spill: { clip: 'bin-spill', rate: 1, trim: 0.84 },
  farLid: { clip: 'bin-lid', rate: 1, trim: 0.84 },
  lower: { clip: 'hydraulic', rate: 1, trim: 0.45 }, farLower: { clip: 'hydraulic', rate: 1, trim: 0.45 * 0.84 },
  sweep: 'leaves', sweepLight: { clip: 'leaves', rate: 1.04, trim: 0.87 }, sweepEnd: { clip: 'leaves', rate: 1.04, trim: 0.72 },
  sideboard: 'sideboard', roll: 'bin-roll', foodReturn: 'food-hatch',
  deploy: { clip: 'hydraulic', rate: 1.12, trim: 0.8 }, stow: 'brush-stow',
  garbageDepart: { clip: 'garbage-start', trim: 0.65, rate: 1 },
  sweeperDepart: { clip: 'sweeper-start', trim: 0.55, rate: 1 },
  recycleDepart: { clip: 'excavator-start', trim: 0.56, rate: 1.04 },
  foodDepart: { clip: 'mixer-start', trim: 0.59, rate: 1.01 }, foodOpen: 'food-open',
  cardboard: 'cardboard', paper: 'newspaper', bottles: 'bottles', cans: 'cans',
  secondCardboard: { clip: 'cardboard', rate: 1, trim: 0.85 }, secondPaper: { clip: 'newspaper', rate: 1, trim: 0.85 },
  secondBottles: { clip: 'bottles', rate: 1, trim: 0.85 }, secondCans: { clip: 'cans', rate: 1, trim: 0.85 },
}, context);

const sweepCues = ['sweep', 'sweepLight', 'sweep', 'sweepEnd'] as const;
const secondCargo = { cardboard: 'secondCardboard', paper: 'secondPaper', bottles: 'secondBottles', cans: 'secondCans' } as const;

export function sanitationSound(s: SanitationState, next: SanitationState) {
  // A completed automatic step resets elapsed. Count its final frame only if the cue is still ahead.
  const crossed = (at: number) => s.elapsed < at && (next.phase !== s.phase || next.elapsed >= at);
  if (s.phase === 'bin-lock' || s.phase === 'food-lock') {
    if (crossed(0.5)) return s.phase === 'bin-lock' ? 'farLock' : 'lock';
  }
  if (s.phase === 'bag-loading') {
    if (s.bags.length === 0) return next.bags.length > 0 ? 'bag' : undefined;
    if (crossed(0.8)) return 'secondBag';
  }
  if (s.phase === 'recycle-loading' && s.held && isRecyclable(s.held)) {
    const lands = s.held === 'bottles' ? crossed(0.75) : next.recycled.length > s.recycled.length;
    if (lands) return s.recycled.length === 0 ? s.held : secondCargo[s.held];
  }
  if (s.phase === 'sweep') {
    // Every fourth pair, starting at the first. Keep only the latest crossing in a long frame.
    for (let i = sweepCues.length - 1; i >= 0; i--) {
      const contact = sweepContacts[i * 4];
      if (s.swept < contact && next.swept >= contact) return sweepCues[i];
    }
  }
  if (s.phase !== next.phase) {
    if (s.phase === 'garbage-arrival') return 'garbageStop';
    if (s.phase === 'recycle-arrival') return 'recycleStop';
    if (s.phase === 'food-arrival') return 'foodStop';
    if (s.phase === 'garbage-exit') return 'garbageDepart';
    if (s.phase === 'recycle-exit') return 'recycleDepart';
    if (s.phase === 'food-exit') return 'foodDepart';
    // The roof hatch opens as the bin moves into position, before its rim locks.
    if (next.phase === 'food-lock') return 'foodOpen';
    if (next.phase === 'bin-tip') return 'farTip';
    if (next.phase === 'food-tip') return 'tip';
  } else if (s.phase === 'bin-dock' && s.held === 'bin' && next.held === 'bin' && !s.near && !next.near) {
    const origin = home(s.round, 'bin'), from = s.positions.bin, to = next.positions.bin;
    const rolled = (p: typeof origin) => Math.hypot(p.x - origin.x, p.z - origin.z) >= 0.25;
    if (from.y <= origin.y && to.y <= origin.y && !rolled(from) && rolled(to)) return 'fullRoll';
  } else if (s.phase === 'garbage-departure') {
    if (s.elapsed < 1.45 && next.elapsed >= 1.45 && next.elapsed < 1.65) return 'quietStreet';
  } else if (s.phase === 'recycle-entrance' || s.phase === 'food-entrance') {
    // Only the last collection truck, whichever service goes second.
    if (s.elapsed < 1.7 && next.elapsed >= 1.7 && next.elapsed < 1.85 && currentVehicle(s) === vehicleOrder(s.round)[2]) return 'quietStreet';
  } else if (s.phase === 'sweeper-entrance') {
    if (s.elapsed < 0.85 && next.elapsed >= 0.85) return 'rustle';
    const at = BRUSH_DEPLOY_START * phaseDuration(s.phase);
    if (s.elapsed < at && next.elapsed >= at) return 'deploy';
  } else if (s.phase === 'sweeper-departure') {
    // Keep the final sweep audible, then latch both brushes together.
    const at = BRUSH_STOW_END * phaseDuration(s.phase) - 0.18;
    // The sweeper has merged back into the travel lane by this point.
    if (s.elapsed < 1.25 && next.elapsed >= 1.25) return 'sweeperDepart';
    if (s.elapsed < at && next.elapsed >= at) return 'stow';
  } else if (s.phase === 'celebrate') {
    if (s.elapsed < 0.75 && next.elapsed >= 0.75 && next.elapsed < 0.95) return 'bird';
  } else if (s.phase === 'recycle-stow') {
    // The panel latches a quarter second into the clip.
    const at = phaseDuration('recycle-stow') - 0.25;
    if (s.elapsed < at && next.elapsed >= at) return 'sideboard';
  } else if (s.phase === 'compact') {
    // The heavy stroke peaks around 0.82 s, just before maximum compression at 0.85 s.
    if (s.elapsed < 0.78 && next.elapsed >= 0.78) return 'press';
  } else if (s.phase === 'bin-tip' || s.phase === 'food-tip') {
    if (s.elapsed < 0.55 && next.elapsed >= 0.55) return s.phase === 'bin-tip' ? 'spill' : 'scraps';
    if (s.elapsed < LID_CLOSED_AT && next.elapsed >= LID_CLOSED_AT) return s.phase === 'bin-tip' ? 'farLid' : 'lid';
    // Leave the last 0.41 s for the hydraulic stroke before the bin rolls away.
    if (s.elapsed < 2.18 && next.elapsed >= 2.18 && next.elapsed < 2.29) return s.phase === 'bin-tip' ? 'farLower' : 'lower';
    // The food hatch closes as soon as the bin starts rolling. The shorter dry roll starts later.
    const roll = s.phase === 'food-tip' ? BIN_RETURN_AT : 2.82;
    if (s.elapsed < roll && next.elapsed >= roll) return s.phase === 'food-tip' ? 'foodReturn' : 'roll';
  }
}

export function createSanitationSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = sanitationPersistence) {
  const params = new URLSearchParams(location.search), query = params.get('stage'), phase: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'intro';
  const devKey = `town-crew:sanitation:dev:v1:${location.search}`, restored = fresh ? undefined : persistence.load(dev, devKey);
  const configured = { layout: Number(params.get('layout') ?? 0), palette: Number(params.get('palette') ?? 0), cast: Number(params.get('cast') ?? 0), service: params.get('service') === 'food-first' ? 'food-first' as const : 'recycle-first' as const, cargo: cargoPairs[Number(params.get('cargo') ?? 0)] ?? cargoPairs[0] };
  let state = restored ?? createSanitation(phase, dev && validRound(configured) ? configured : dev ? undefined : persistence.newRound());
  if (!dev && restored) persistence.rememberRound(state.round);
  function save() { persistence.save(dev, devKey, state); }
  mountSanitationUI(app, dev);
  const connect = (scene: SanitationScene, audio: ReturnType<typeof createSanitationAudio>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const hint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(value.dispose));
    let previous = performance.now(), time = 0, muted = persistence.isMuted();
    const unlockAudio = createAudioUnlocker('sanitation', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, tuneFor(state), persistence, muted, unlockAudio, events.signal);
    const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, { muted, restored: !!restored, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save)); audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    const nextSound = oncePerDrag(sanitationSound, 'fullRoll');
    function update(next: SanitationState) {
      narration.update(next);
      if (next === state) return;
      const cue = nextSound(state, next);
      if (cue) audio.play(cue);
      const changed = next.phase !== state.phase;
      state = next;
      if (changed) {
        music.setTune(tuneFor(next));
        if (next.phase === 'complete' && !dev) persistence.markCompleted(); save();
      }
    }
    interface Held { phase: Stage; origin: { x: number; y: number }; offset: { x: number; y: number }; value: number; liftDistance: number; item?: Item; objectOffset: { x: number; z: number }; height: number }
    const pointer = bindPrimaryDrag<Held>(scene.canvas, {
      start(event) {
        unlock(); const selected = scene.hit({ x: event.clientX, y: event.clientY }, state); if (!selected) return;
        const item = selected === 'vehicle' ? undefined : selected, t = scene.task(state, item), r = scene.canvas.getBoundingClientRect();
        const height = item ? state.positions[item].y : 0.55, p = scene.world({ x: event.clientX, y: event.clientY }, height);
        update(grab(state, item, t.kind === 'item' && Math.hypot(t.to.x - t.from.x, t.to.y - t.from.y) <= 28)); if (state.action !== 'dragging') return;
        return { phase: state.phase, origin: { x: event.clientX, y: event.clientY }, offset: { x: r.x + t.from.x - event.clientX, y: r.y + t.from.y - event.clientY }, value: state.travel, liftDistance: Math.max(85, Math.min(130, scene.canvas.clientHeight * 0.16)), item, objectOffset: { x: item ? state.positions[item].x - p.x : 0, z: item ? state.positions[item].z - p.z : 0 }, height };
      },
      move(event, held) {
        if (state.phase !== held.phase || state.action !== 'dragging') return;
        const dx = event.clientX - held.origin.x, dy = event.clientY - held.origin.y;
        if (Math.hypot(dx, dy) < 10 && !state.moved) return;
        if (lifting(state)) update(drive(state, held.value - dy / held.liftDistance));
        else if (driving(state)) update(drive(state, scene.target(state, { x: event.clientX + held.offset.x, y: event.clientY + held.offset.y })));
        else {
          const p = scene.world({ x: event.clientX, y: event.clientY }, held.height); p.x += held.objectOffset.x; p.z += held.objectOffset.z;
          update(moveItem(state, p, scene.near(state, { x: event.clientX, y: event.clientY }, p)));
        }
      },
      end(held, cancelled) { if (held.phase === state.phase) update(release(state, cancelled)); save(); },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createSanitation('intro', dev ? chooseRound(state.round) : persistence.newRound(state.round)); music.restart(tuneFor(state)); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(b => b.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(b => b.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    function syncSound() { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); }
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound(); narration.replay();
    }, options);
    const select = app.querySelector<HTMLSelectElement>('#stage'), layout = app.querySelector<HTMLSelectElement>('#layout'), palette = app.querySelector<HTMLSelectElement>('#palette'), service = app.querySelector<HTMLSelectElement>('#service'), cargo = app.querySelector<HTMLSelectElement>('#cargo');
    const reset = () => { pointer.cancel(); state = createSanitation(select!.value as Stage, { ...state.round, layout: Number(layout!.value) as 0 | 1, palette: Number(palette!.value), service: service!.value as Service, cargo: cargoPairs[Number(cargo!.value)] }); music.restart(tuneFor(state)); audio.stop(); narration.restart(state); save(); };
    select?.addEventListener('change', reset, options); layout?.addEventListener('change', reset, options); palette?.addEventListener('change', reset, options); service?.addEventListener('change', reset, options); cargo?.addEventListener('change', reset, options); app.querySelector('.reset-stage')?.addEventListener('click', reset, options);
    document.addEventListener('visibilitychange', () => { previous = performance.now(); if (document.hidden) save(); }, options); window.addEventListener('pagehide', save, options);
    app.querySelector('.loading')!.remove();
    const goal = app.querySelector<HTMLElement>('.sanitation-goal')!;
    const label = (selector: string, text: string) => { const node = app.querySelector(selector)!; if (node.textContent !== text) node.textContent = text; };
    let displayed = '', displayedService = '';
    function animate(now: number) {
      music.frame();
      const dt = document.hidden ? 0 : Math.min((now - previous) / 1000, 0.1); previous = now; time += dt; update(advance(state, dt));
      const held = pointer.context(); if (held && (held.phase !== state.phase || state.action !== 'dragging')) pointer.cancel();
      scene.render(state, time); hint.update(scene.hint(state), time);
      const eligible = available(state), interactive = state.action !== 'auto' && state.phase !== 'complete', t = interactive ? scene.task(state) : undefined;
      goal.hidden = !t || state.phase.endsWith('-arrival');
      if (t && !goal.hidden) { goal.style.left = `${t.to.x}px`; goal.style.top = `${t.to.y}px`; goal.dataset.kind = t.kind; goal.dataset.ready = String(state.near); label('.sanitation-goal span', t.kind === 'lift' ? '往上抬' : t.kind === 'drive' ? state.phase === 'sweep' ? '刷乾淨' : '出發' : state.phase === 'bags' ? '投入口' : state.phase === 'recycling' ? '回收車斗' : '掛架'); }
      app.querySelectorAll<HTMLElement>('.sanitation-source').forEach(node => { const id = node.dataset.item as Item; node.hidden = !eligible.includes(id); if (!node.hidden) { const p = scene.task(state, id).from; node.style.left = `${p.x}px`; node.style.top = `${p.y}px`; } });
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.layout = String(state.round.layout); app.dataset.palette = String(state.round.palette); app.dataset.vehicle = currentVehicle(state); app.dataset.travel = String(state.travel); app.dataset.bags = state.bags.join(','); app.dataset.recycled = state.recycled.join(','); app.dataset.binEmpty = String(state.binEmpty); app.dataset.foodEmpty = String(state.foodEmpty); app.dataset.swept = String(state.swept); app.dataset.elapsed = String(state.elapsed); app.dataset.service = state.round.service; app.dataset.cargo = state.round.cargo.join(',');
      app.querySelector<HTMLElement>('.progress span')!.style.transform = `scaleX(${progress(state)})`; app.querySelector('.progress')!.setAttribute('aria-valuenow', String(Math.round(progress(state) * 100)));
      label('.house-instruction', narration.text() ?? instruction(state)); label('.house-detail', lifting(state) ? '放手會停在原高度，可以接著抬' : state.phase === 'bin-dock' || state.phase === 'food-dock' ? '掛好後，再用新的向上拖曳抬桶' : state.phase === 'bags' || state.phase === 'recycling' ? '對準停一下，就會自動放好' : '');
      const complete = state.phase === 'complete'; app.querySelector<HTMLElement>('.finish-actions')!.hidden = !complete; app.querySelector<HTMLElement>('.sanitation-finish')!.hidden = !complete;
      const order = vehicleOrder(state.round), active = order.indexOf(currentVehicle(state)); app.querySelectorAll<HTMLElement>('[data-step]').forEach(node => { const i = order.indexOf(node.dataset.step as typeof vehicles[number]); node.style.order = String(i); node.dataset.state = complete || i < active ? 'done' : i === active ? 'active' : 'upcoming'; });
      scene.canvas.style.cursor = state.action === 'dragging' ? 'grabbing' : interactive ? 'grab' : 'default';
      if (displayedService !== state.round.service) {
        if (select) { select.innerHTML = stageOrder(state.round).map(p => `<option value="${p}">${names[p]}</option>`).join(''); select.value = state.phase; }
        app.querySelector('.mission-steps')!.setAttribute('aria-label', order.map(v => vehicleNames[v]).join('、')); displayedService = state.round.service;
      }
      if (displayed !== state.phase) { label('#vehicle-name', names[state.phase]); app.querySelector('.badge-icon')!.innerHTML = sanitationIcons[currentVehicle(state)]; if (select) select.value = state.phase; displayed = state.phase; }
      if (dev) { label('#phase', names[state.phase]); label('#action', state.action); layout!.value = String(state.round.layout); palette!.value = String(state.round.palette); service!.value = state.round.service; cargo!.value = String(cargoPairs.findIndex(pair => pair.every(id => state.round.cargo.includes(id)))); }
    }
    narration.start();
    return withAutosave('sanitation', runFrameLoop('sanitation', animate), save, 700);
  });
  return { connect, save };
}
