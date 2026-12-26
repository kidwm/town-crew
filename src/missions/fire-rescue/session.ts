import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { Effect } from 'effect';
import { firePersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import { patientOnStretcher, startsAmbulanceClose, startsAmbulanceDeparture, startsAmbulanceOpen, startsStretcherRoll } from '../../runtime/stretcher.ts';
import { createFire, stages, grab, drive, moveHandle, spray, accept, release, advance, progress, isDriving, isSpraying, isBasket, FIRES, STEAM_BELOW, SETTLE_SECONDS, HOSE_CONTACT_AT, LADDER_EXTEND_START, LADDER_RETRACT_START, ROOF_DOCK_AT } from './domain/fire.ts';
import type { FireState, Stage, Point, Goal } from './domain/fire.ts';
import type { FireScene } from './scene.ts';
import type { createFireAudio } from './sounds.ts';
import { mountFireUI, names, icons, goalNames } from './ui.ts';
import { createFireNarration } from './narration.ts';
import { fireInstructionId, fireLines } from './domain/narration.ts';

const fireMusic = (stage: Stage) => stages.indexOf(stage) >= stages.indexOf('stowing') ? 'ode-to-joy' : openingMusic['fire-rescue'];

export function fireSound(s: FireState, next: FireState) {
  if (isDriving(s) && s.action === 'entering') {
    const at = s.phase === 'dispatch' ? 0.45 : 0.35;
    if (s.elapsed < at && next.elapsed >= at && next.elapsed < at + 0.2) return s.phase === 'dispatch' ? 'engine' : 'ambulance';
  }
  if (s.phase === next.phase && (s.phase === 'ladder-arrival' || s.phase === 'stowing')) {
    const extending = s.phase === 'ladder-arrival';
    const start = extending ? LADDER_EXTEND_START : LADDER_RETRACT_START;
    if (s.elapsed < start && next.elapsed >= start) return extending ? 'ladder' : 'retract';
  }
  if (s.phase === 'stowing') {
    if (s.elapsed < 0.2 && next.elapsed >= 0.2) return 'stow';
    // Both trucks are rolling by now, after the hose and ladder have stowed.
    if (s.elapsed < 1.2 && next.elapsed >= 1.2) return 'convoy';
  }
  if (startsAmbulanceOpen(s, next, 'fire')) return 'open';
  if (next.fires.some((heat, i) => heat === 0 && s.fires[i] > 0)) {
    return s.phase === 'roof-fire' ? 'roofOut' : 'out';
  }
  // Short passes add up, but only the first visible steam gets a splash.
  if (s.wet !== null && s.fires[s.wet] >= STEAM_BELOW && next.fires[s.wet] < STEAM_BELOW) {
    return s.phase === 'roof-fire' ? 'roofHit' : 'hit';
  }
  if (s.action === 'dragging' && next.action === 'working' && isDriving(s)) {
    return s.phase === 'ambulance' ? 'ambulanceStop' : 'parked';
  }
  if (s.phase === 'hose' && s.action === 'working') {
    const start = HOSE_CONTACT_AT - 0.05;
    if (s.elapsed < start && next.elapsed >= start) return 'connected';
  }
  if (s.phase === 'roof-reach' && s.action === 'working') {
    const start = ROOF_DOCK_AT - 0.3;
    if (s.elapsed < start && next.elapsed >= start) return 'dock';
  }
  if (s.phase === 'rescue' && s.passenger !== null) {
    const cat = s.passenger === 'cat';
    // The brake's click lands 0.3 s later, as the basket reaches the window.
    if (s.action === 'working' && s.elapsed < 0.2 && next.elapsed >= 0.2) return cat ? 'catDock' : 'rescueDock';
    if (s.action === 'working' && next.action === 'returning') return cat ? 'catSecured' : 'secured';
    if (s.action === 'returning' && s.elapsed < 0.5 && next.elapsed >= 0.5) {
      return cat ? 'catDescend' : 'descend';
    }
  }
  if (s.phase === 'stretcher' && s.action === 'working') {
    // At 1.04× the basket brake clicks 0.29 s later, as the stretcher stops at 0.4 s.
    if (s.elapsed < 0.11 && next.elapsed >= 0.11) return 'stretcherStop';
  }
  if (!patientOnStretcher(s) && patientOnStretcher(next)) return 'patient';
  if (startsStretcherRoll(s, next)) return 'stretcher';
  if (startsAmbulanceClose(s, next)) return 'closed';
  if (startsAmbulanceDeparture(s, next)) return 'ambulanceDepart';
  if (next.rescued.some((done, i) => done && !s.rescued[i])) return s.passenger === 'cat' ? 'kitten' : 'arrived';
}

export function createFireSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = firePersistence) {
  const query = new URLSearchParams(location.search).get('stage');
  const stage: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'dispatch';
  const devKey = `town-crew:fire:dev:v1:${location.search}`;
  let state = createFire(stage);
  if (!fresh) state = persistence.load(dev, devKey) ?? state;
  function save() { persistence.save(dev, devKey, state); }
  mountFireUI(app, dev);
  const connect = (scene: FireScene, audio: ReturnType<typeof createFireAudio>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const hint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    let previous = performance.now(), time = 0, muted = persistence.isMuted();
    const voiceButton = app.querySelector<HTMLButtonElement>('.voice-replay')!;
    const unlockAudio = createAudioUnlocker('fire-rescue', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, fireMusic(state.phase), persistence, muted, unlockAudio, events.signal);
    music.preload('ode-to-joy');
    const narration = yield* Effect.acquireRelease(Effect.sync(() => createFireNarration(state, {
      muted, hidden: document.hidden, onStatus(status) { voiceButton.dataset.status = status; music.voiceStatus(status); },
    })), value => Effect.sync(() => value.dispose()));
    yield* Effect.addFinalizer(() => Effect.sync(() => audio.setSpraying(false)));
    yield* Effect.addFinalizer(() => Effect.sync(save));
    audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); };
    function update(next: FireState) {
      if (next === state) return;
      if (next.phase !== state.phase) {
        if (next.phase === 'stowing') music.restart(fireMusic(next.phase));
        if (next.phase === 'complete' && !dev) persistence.markCompleted();
      }
      const cue = fireSound(state, next);
      if (cue) audio.play(cue);
      state = next;
      narration.update(state);
    }
    function aim(x: number, y: number) {
      const wet = scene.waterTarget(x, y, state), point = scene.onPlane(x, y, true, 1.35);
      if (wet !== null) update(spray(state, { ...FIRES[wet], y: FIRES[wet].y + 0.35 }, wet));
      else if (point) update(spray(state, { x: Math.max(-5, Math.min(8, point.x)), y: Math.max(0.2, Math.min(7, point.y)), z: point.z }, null));
    }
    const pointer = bindPrimaryDrag<{ phase: Stage; vertical: boolean; plane: number; offset: Point; origin: { x: number; y: number }; screen: { x: number; y: number }; goal?: Goal; settle: number }>(scene.canvas, {
      start(event) {
        unlock();
        narration.unlock();
        if (state.action !== 'ready' || !scene.hit(event.clientX, event.clientY, state)) return;
        const vertical = isBasket(state) || isSpraying(state), plane = isBasket(state) ? 2.4 : isSpraying(state) ? 1.35 : isDriving(state) ? 1.5 : state.phase === 'hose' ? 0.95 : 0.7;
        const p = scene.onPlane(event.clientX, event.clientY, vertical, plane, state); if (!p) return;
        const anchor = isDriving(state) ? { ...p, x: state.truckX } : state.phase === 'hose' ? state.hose : isBasket(state) ? state.basket : state.stretcher;
        update(grab(state));
        if (isSpraying(state)) aim(event.clientX, event.clientY);
        const screen = { x: event.clientX, y: event.clientY };
        return { phase: state.phase, vertical, plane, origin: screen, screen, settle: 0, offset: { x: anchor.x - p.x, y: anchor.y - p.y, z: anchor.z - p.z } };
      },
      move(event, held) {
        if (state.phase !== held.phase || state.action !== 'dragging') return;
        held.screen = { x: event.clientX, y: event.clientY };
        if (isSpraying(state)) { aim(event.clientX, event.clientY); return; }
        const p = scene.onPlane(event.clientX, event.clientY, held.vertical, held.plane, state); if (!p) return;
        const next = { x: p.x + held.offset.x, y: p.y + held.offset.y, z: p.z + held.offset.z };
        update(isDriving(state) ? drive(state, next.x) : moveHandle(state, next));
        const target = scene.targets(state, held.screen, held.origin).find(t => t.accepted)?.id;
        if (target !== held.goal) { held.goal = target; held.settle = 0; }
      },
      end(held, cancelled) {
        const goal = scene.targets(state, held.screen, held.origin).find(t => t.accepted)?.id;
        update(release(state, cancelled, goal)); audio.setSpraying(false); save();
      },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createFire(); music.restart(fireMusic(state.phase)); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(button => button.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(button => button.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    const syncSound = () => { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); };
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    voiceButton.addEventListener('click', () => {
      unlock();
      // A direct request to hear the hint also enables the existing sound preference.
      muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound();
      narration.replay();
    }, options);
    const select = app.querySelector<HTMLSelectElement>('#stage');
    select?.addEventListener('change', () => { pointer.cancel(); state = createFire(select.value as Stage); music.restart(fireMusic(state.phase)); audio.stop(); narration.restart(state); save(); }, options);
    app.querySelector('.reset-stage')?.addEventListener('click', () => { pointer.cancel(); state = createFire(select!.value as Stage); music.restart(fireMusic(state.phase)); audio.stop(); narration.restart(state); save(); }, options);
    document.addEventListener('visibilitychange', () => { previous = performance.now(); narration.setHidden(document.hidden); if (document.hidden) save(); }, options);
    window.addEventListener('pagehide', () => { narration.setHidden(true); save(); }, options);
    window.addEventListener('pageshow', () => narration.setHidden(document.hidden), options);
    app.querySelector('.loading')!.remove();
    narration.start();
    const targets = app.querySelector<HTMLElement>('.fire-targets')!;
    let targetKey = '', displayed: Stage | undefined;
    function label(selector: string, text: string) { const node = app.querySelector(selector); if (node && node.textContent !== text) node.textContent = text; }
    function animate(now: number) {
      music.frame();
      const dt = document.hidden ? 0 : Math.min((now - previous) / 1000, 0.1); previous = now; time += dt;
      update(advance(state, dt));
      narration.update(state, dt);
      let held = pointer.context();
      if (held && (held.phase !== state.phase || state.action !== 'dragging')) { pointer.cancel(); held = undefined; }
      if (held && !isSpraying(state) && !isDriving(state)) {
        const goal = scene.targets(state, held.screen, held.origin).find(t => t.accepted)?.id;
        if (goal !== held.goal) { held.goal = goal; held.settle = 0; }
        held.settle = goal ? Math.min(SETTLE_SECONDS, held.settle + dt) : 0;
        if (goal && held.settle >= SETTLE_SECONDS) { update(accept(state, goal)); pointer.cancel(); held = undefined; }
      }
      audio.setSpraying(isSpraying(state) && state.action === 'dragging');
      scene.render(state, time); hint.update(scene.dragHint(state), time);
      const items = scene.targets(state, held?.screen, held?.origin), key = items.map(t => t.id).join(',');
      if (key !== targetKey) {
        targets.innerHTML = items.map(t => `<div class="fire-target" role="img" aria-label="目的地：${goalNames[t.id]}" data-goal="${t.id}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/></svg><span>${goalNames[t.id]}</span></div>`).join(''); targetKey = key;
      }
      items.forEach(t => {
        const node = targets.querySelector<HTMLElement>(`[data-goal="${t.id}"]`)!;
        node.style.left = `${t.x}px`; node.style.top = `${t.y}px`; node.dataset.ready = String(t.accepted);
        node.querySelector('circle')!.style.strokeDashoffset = String(1 - (t.accepted ? held?.settle ?? 0 : 0) / SETTLE_SECONDS);
      });
      const extinguished = state.fires.filter(n => n === 0).length, rescued = state.rescued.filter(Boolean).length;
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.extinguished = String(extinguished); app.dataset.rescued = String(rescued);
      app.dataset.resident = String(state.rescued[0]); app.dataset.cat = String(state.rescued[1]); app.dataset.passenger = state.passenger ?? '';
      const value = progress(state); app.querySelector<HTMLElement>('.progress span')!.style.transform = `scaleX(${value})`;
      app.querySelector('.progress')!.setAttribute('aria-valuenow', String(Math.round(value * 100)));
      let instruction: string = fireLines[fireInstructionId(state)];
      if (items.some(t => t.accepted)) instruction = '對準了，幫你接好！';
      if (state.phase === 'rescue' && state.action === 'returning') instruction = state.passenger ? fireLines['picked-up'] : fireLines['fire-out'];
      if (state.phase === 'rescue' && state.action === 'working') instruction = state.passenger === 'cat' ? '小貓跳進工作籃了' : '消防員陪居民一起下來';
      if (state.phase === 'rescue' && state.action === 'unloading') instruction = '回到地面，平安了！';
      label('.house-instruction', instruction);
      label('.house-detail', isSpraying(state) ? state.phase === 'ground-fire' ? `地面火點 · ${extinguished} / 3` : '屋簷最後一處火點' : state.phase === 'rescue' ? `平安回到地面 · ${rescued} / 2` : '');
      app.querySelector<HTMLElement>('.rescue-tally')!.hidden = stages.indexOf(state.phase) < 6;
      app.querySelectorAll<HTMLElement>('[data-rescue]').forEach((node, i) => { node.dataset.done = String(state.rescued[i]); node.querySelector('b')!.textContent = state.rescued[i] ? '✓' : '○'; });
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = state.phase !== 'complete';
      app.querySelector<HTMLElement>('.hospital-arrival')!.hidden = state.phase !== 'complete';
      scene.canvas.style.cursor = state.action === 'dragging' ? isSpraying(state) ? 'crosshair' : 'grabbing' : state.action === 'ready' && state.phase !== 'complete' ? 'grab' : 'default';
      if (displayed !== state.phase) {
        const index = stages.indexOf(state.phase), active = index < 3 ? 0 : index < 8 ? 1 : 2;
        label('#vehicle-name', names[state.phase]); app.querySelector('.badge-icon')!.innerHTML = Object.values(icons)[active];
        app.querySelectorAll<HTMLElement>('[data-step]').forEach((node, i) => { node.dataset.state = state.phase === 'complete' || i < active ? 'done' : i === active ? 'active' : 'upcoming'; });
        if (select) select.value = state.phase; displayed = state.phase;
      }
      if (dev) { label('#phase', names[state.phase]); label('#action', state.action); label('#extinguished', `${extinguished} / 4`); label('#rescued', `${rescued} / 2`); }
    }
    return withAutosave('fire-rescue', runFrameLoop('fire-rescue', animate), save, 800);
  });
  return { connect, save };
}
