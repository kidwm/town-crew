import { audioButtonsMarkup } from '../../app/audio-buttons.ts';
import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { acquireVoiceControls, voiceButtonMarkup } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import { Effect } from 'effect';
import { housePersistence } from './services.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import { CRANE_ATTACH_SECONDS } from '../../runtime/crane-control.ts';
import { ambience, type createAudio } from '../../runtime/audio.ts';
import { emptyBedSound, emptyHaulSound, freightStopSound } from '../construction-sounds.ts';
import { taxiDoorLatchLead } from '../vehicle-sounds.ts';
import { icons as roadIcons } from '../road-repair/ui.ts';
import { BED_LEVEL_AT, ALIGN_SECONDS, RETRACT_START, createHouse, grab, release, dragGravel, moveChute, drive, moveLoad, advance, progress, stages, PARTS, isCrane, isDelivery } from './domain/house.ts';
import { CRANE_TARGET_RADIUS } from './domain/crane-target.ts';
import { chooseRound, validRound, DEFAULT_ROUND, ROOF_TYPES, ROOF_NAMES, HOUSE_PALETTES } from './domain/round.ts';
import { ARRIVAL, YARD_SECONDS, SHOW_END, PET_TURN_SECONDS, arrivalTime, arrivalStep, garageBuild, familyHome } from './domain/arrival.ts';
import { housePlan } from './round-card.ts';
import { nearOutline, type ScreenPoint } from '../../runtime/crane-control.ts';
import type { HouseState, Stage, Point } from './domain/house.ts';
import type { HouseScene } from './scene.ts';

export const houseSounds = {
  bird: ambience('field-bird', 0.25), leaves: ambience('street-leaves', 0.25),
  cat: ambience('farm-cat', 0.25), dog: ambience('farm-dog', 0.3),
  footstep: { clip: 'shoe-landing', rate: 1, trim: 0.28 / 0.72 },
  carStop: { clip: 'taxi-stop', rate: 1, trim: 0.75 },
  carOpen: { clip: 'taxi-open', rate: 1, trim: 0.65 }, carClose: { clip: 'taxi-door', rate: 1, trim: 0.65 },
  gravel: { clip: 'gravel', rate: 0.96, trim: 0.72 }, seated: emptyBedSound, mix: 'mixer-drum', pour: 'pour',
  emptyHaul: emptyHaulSound, pourEnd: 'pour-end',
  mixerDepart: { clip: 'mixer-start', rate: 1, trim: 0.65 },
  emptyTruck: { clip: 'diesel', rate: 1, trim: 0.7 },
  dumpStop: 'dump-stop', freightStop: freightStopSound, hook: 'sling-lift',
  hookHeavy: { clip: 'sling-lift', rate: 0.95, trim: 1 },
  lower: 'winch', lowerBack: { clip: 'winch', rate: 1, trim: 0.84 }, lowerHeavy: 'cargo-winch',
  wall: 'wall-seat', backWall: { clip: 'wall-seat', rate: 1, trim: 0.84 },
  floor: 'floor-seat', roof: { clip: 'wall-seat', rate: 1.04, trim: 0.9 }, retract: 'outrigger',
} as const;

export function houseSound(s: HouseState, next: HouseState) {
  if (s.phase === 'complete') {
    const bird = YARD_SECONDS + 0.6, open = YARD_SECONDS + ARRIVAL.doors;
    // End the short brake sound as the car parks, before the doors swing open.
    const brake = YARD_SECONDS + (ARRIVAL.parked - 0.52);
    if (s.elapsed < bird && next.elapsed >= bird && next.elapsed < brake - 1) return 'bird';
    if (s.elapsed < brake && next.elapsed >= brake && next.elapsed < YARD_SECONDS + ARRIVAL.parked) return 'carStop';
    if (s.elapsed < open && next.elapsed >= open && next.elapsed < open + ARRIVAL.doorSeconds) return 'carOpen';
    const step = YARD_SECONDS + ARRIVAL.exit + ARRIVAL.exitSeconds;
    if (s.elapsed < step && next.elapsed >= step && next.elapsed < step + 0.2) return 'footstep';
    const close = YARD_SECONDS + ARRIVAL.shut + ARRIVAL.doorSeconds - taxiDoorLatchLead;
    if (s.elapsed < close && next.elapsed >= close && next.elapsed < close + 0.2) return 'carClose';
    if (s.round.pet === 'none' && s.elapsed < 12.7 && next.elapsed >= 12.7 && next.elapsed < 12.9) return 'leaves';
    const turn = SHOW_END - PET_TURN_SECONDS;
    if (s.round.pet !== 'none' && s.elapsed < turn && next.elapsed >= turn && next.elapsed < turn + 0.2) return s.round.pet;
    return;
  }
  // Leave room for the driving instruction when each flatbed is ready at 1.2 s.
  if (isDelivery(s) && s.action === 'entering' && s.elapsed < 0.2 && next.elapsed >= 0.2 && next.elapsed < 0.35) {
    return s.phase === 'delivery-one' ? 'bird' : 'leaves';
  }
  if (s.action === 'pickup' || s.action === 'placing') {
    const { kind } = PARTS[s.placed], heavy = kind === 'floor' || kind === 'roof';
    // The panel touches down at 1.15 s. On a long frame prefer contact over the winch.
    const seat = kind === 'floor' ? 1.11 : 1.08;
    if (s.action === 'placing' && s.elapsed < seat && (next.elapsed >= seat || next.placed > s.placed)) {
      if (kind === 'back') return 'backWall';
      return kind === 'front' ? 'wall' : kind;
    }
    const pickup = s.action === 'pickup', at = pickup ? CRANE_ATTACH_SECONDS : ALIGN_SECONDS;
    if (s.elapsed < at && next.elapsed >= at) {
      if (pickup) return heavy ? 'hookHeavy' : 'hook';
      if (kind === 'back') return 'lowerBack';
      return heavy ? 'lowerHeavy' : 'lower';
    }
  }
  if (isCrane(s) && s.action === 'leaving') {
    const final = s.phase === 'crane-two';
    if (final && s.elapsed < RETRACT_START && next.elapsed >= RETRACT_START) return 'retract';
    // Let the floor settle on the first delivery and the outriggers fold on the second.
    const depart = final ? RETRACT_START + 0.8 : 0.65;
    if (s.elapsed < depart && next.elapsed >= depart) return 'emptyTruck';
  }
  if (s.phase === 'concrete' && s.action === 'entering' && s.elapsed < 0.3 && next.elapsed >= 0.3) return 'mix';
  if (s.phase === 'concrete' && s.action === 'dragging' && next.action === 'working') return 'pourEnd';
  if (s.phase === 'concrete' && s.action === 'working' && next.action === 'leaving') return 'mixerDepart';
  if (s.phase === 'gravel' && s.action === 'entering' && next.action === 'entering' &&
      s.elapsed < 0.65 && next.elapsed >= 0.65 && next.elapsed < 0.85) return 'dumpStop';
  if (s.phase === 'gravel' && s.action === 'leaving') {
    if (s.elapsed < BED_LEVEL_AT && next.elapsed >= BED_LEVEL_AT) return 'seated';
    const depart = BED_LEVEL_AT + 0.45;
    if (s.elapsed < depart && next.elapsed >= depart) return 'emptyHaul';
  }
  if (s.gravel === 0 && next.gravel > 0) return 'gravel';
  if (next.pours.some((amount, i) => amount >= 0.15 && s.pours[i] < 0.15)) return 'pour';
  // Brake at the parking mark, 0.6 s before the delivery feedback.
  if (isDelivery(s) && s.action === 'dragging' && next.action === 'working') return 'freightStop';
}
const icons = {
  gravel: roadIcons['dump-truck'],
  concrete: '<svg viewBox="0 0 48 40" aria-hidden="true"><path d="M3 17h12v15H3Z" fill="#d99b78"/><path d="M5 19h7v7H5Z" fill="#c7e4dd"/><path d="M2 29h44v4H2Z" fill="#66827d"/><ellipse cx="30" cy="20" rx="13" ry="10" fill="#e8c38a"/><path d="M22 12l7 17m3-18 7 15" stroke="#fff0c8" stroke-width="5"/><circle cx="9" cy="33" r="5" fill="#526c66"/><circle cx="34" cy="33" r="5" fill="#526c66"/></svg>',
  flatbed: '<svg viewBox="0 0 48 40" aria-hidden="true"><path d="M3 15h12v16H3Z" fill="#7aab93"/><path d="M5 17h7v7H5Z" fill="#c7e4dd"/><path d="M2 29h44v4H2Z" fill="#a78564"/><path d="M18 18h26v10H18Z" fill="#dfc999"/><path d="M22 18v10m17-10v10" stroke="#9a9f83" stroke-width="3"/><circle cx="9" cy="33" r="5" fill="#526c66"/><circle cx="36" cy="33" r="5" fill="#526c66"/></svg>',
  crane: '<svg viewBox="0 0 48 40" aria-hidden="true"><path d="M3 22h37v11H3Z" fill="#e0af54"/><path d="M5 12h12v14H5Z" fill="#ecc874"/><path d="M21 24L28 4l15 5" fill="none" stroke="#d3a04e" stroke-width="4"/><path d="M43 9v12q-6 6-6 0" fill="none" stroke="#607970" stroke-width="2"/><circle cx="10" cy="33" r="5" fill="#526c66"/><circle cx="33" cy="33" r="5" fill="#526c66"/></svg>',
};
const names: Record<Stage, string> = { gravel: '砂石車 · 鋪好基底', concrete: '水泥車 · 澆灌地基', 'delivery-one': '平板車 · 第一批材料', 'crane-one': '吊車 · 蓋好一樓', 'delivery-two': '平板車 · 第二批材料', 'crane-two': '吊車 · 蓋好二樓', 'roof-color': '吊車 · 準備屋頂', complete: '兩層小樓蓋好了！' };
const instructions: Record<Stage, string> = { gravel: '按住車斗前端，往上拉', concrete: '把出料口拖到任一光圈，三區都填滿', 'delivery-one': '按住車子，往右拖到停車位', 'crane-one': '把材料拖到房子上，吊車幫你放好', 'delivery-two': '按住車子，往右拖到停車位', 'crane-two': '把材料拖到房子上，吊車幫你放好', 'roof-color': '吊車正在吊起屋頂', complete: '歡迎搬進新家！' };
function iconFor(phase: Stage) { return phase === 'gravel' ? icons.gravel : phase === 'concrete' ? icons.concrete : phase.startsWith('delivery') ? icons.flatbed : icons.crane; }

const houseMusic = (state: HouseState) => state.phase === 'complete' ? 'canon-in-d' : openingMusic['house-build'];

export function createHouseSession(app: HTMLDivElement, dev: boolean, onHome: () => void, fresh = false, persistence = housePersistence) {
  const params = new URLSearchParams(location.search), query = params.get('stage');
  const stage: Stage = dev && !fresh && stages.includes(query as Stage) ? query as Stage : 'gravel';
  const devKey = `town-crew:house:dev:v1:${location.search}`;
  const restored = fresh ? undefined : persistence.load(dev, devKey);
  const configured = { ...DEFAULT_ROUND, roof: params.get('roof') ?? DEFAULT_ROUND.roof, layout: Number(params.get('layout') ?? 0), palette: Number(params.get('palette') ?? 0), family: Number(params.get('family') ?? 0), pet: params.get('pet') ?? 'none' };
  let state = restored ?? createHouse(stage, dev ? validRound(configured) ? configured : DEFAULT_ROUND : persistence.newRound());
  if (!dev) persistence.rememberRound(state.round);
  function save() { persistence.save(dev, devKey, state); }
  app.innerHTML = `<main class="world house-world" aria-label="小小城市隊蓋房子任務"><div class="canvas-host"></div><svg class="crane-footprint" aria-hidden="true" hidden><polygon/></svg><div class="crane-target" role="img" aria-label="吊車放置位置" data-ready="false" hidden></div><header class="masthead"><span class="brand-symbol" aria-hidden="true">▰</span><div><strong>小小城市隊</strong><span>TOWN CREW</span></div></header><div class="controls"><button class="home" aria-label="回到選關">⌂</button>${audioButtonsMarkup}<button class="restart" aria-label="重新開始蓋房子任務">↻</button></div><div class="house-plan" role="img" aria-label="這次要蓋的兩層小樓"></div><div class="house-caption voice-caption">${voiceButtonMarkup}<div class="voice-copy"><span class="house-instruction"></span><span class="house-detail"></span></div></div><div class="mission-badge"><span class="badge-icon">${icons.gravel}</span><div><span class="eyebrow">一起蓋兩層小樓</span><strong id="vehicle-name"></strong></div></div><div class="mission-steps house-steps" aria-label="蓋房子四種工程車">${Object.entries(icons).map(([id, icon]) => `<span data-step="${id}">${icon}</span>`).join('')}</div><div class="progress" role="progressbar" aria-label="蓋房子進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div><div class="finish-actions" hidden><button class="finish-restart">↻ 再玩一次</button><button class="finish-home">⌂ 回到選關</button></div><div class="loading" role="status">工程車準備出發…</div></main>${dev ? `<aside class="dev-panel"><div class="dev-heading">開發工具 · 蓋房子</div><h1>一起，蓋兩層小樓。</h1><p class="dev-intro">鋪基底 → 澆灌 → 兩次送貨 → 六次吊裝</p><label class="field">直達階段<select id="stage">${stages.filter(id => id !== 'roof-color').map(id => `<option value="${id}">${names[id]}</option>`).join('')}</select></label><button class="reset-stage">重設目前階段</button><label class="field">屋型<select id="house-roof">${ROOF_TYPES.map(roof => `<option value="${roof}">${ROOF_NAMES[roof]}</option>`).join('')}</select></label><label class="field">工地配置<select id="house-layout"><option value="0">房子在右，材料在左</option><option value="1">房子在左，材料在右</option></select></label><label class="field">房屋配色<select id="house-palette">${HOUSE_PALETTES.map((_, i) => `<option value="${i}">${['奶油', '青草', '天空', '珊瑚'][i]}</option>`).join('')}</select></label><label class="field">入住家庭<select id="house-family"><option value="0">兩位大人、一位小孩</option><option value="1">一位大人、兩位小孩</option><option value="2">兩位大人、兩位小孩</option></select></label><label class="field">寵物<select id="house-pet"><option value="none">沒有寵物</option><option value="cat">小貓</option><option value="dog">小狗</option></select></label><dl class="telemetry"><div><dt>目前階段</dt><dd id="phase"></dd></div><div><dt>動作</dt><dd id="action"></dd></div><div><dt>吊裝完成</dt><dd id="placed"></dd></div></dl><p class="dev-note">重載和 HMR 保留進度；拖曳取消後可接著玩。</p></aside>` : ''}`;
  const connect = (scene: HouseScene, audio: ReturnType<typeof createAudio<keyof typeof houseSounds>>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const dragHint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    let previous = performance.now(), time = 0, muted = persistence.isMuted();
    const unlockAudio = createAudioUnlocker('house-build', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, houseMusic(state), persistence, muted, unlockAudio, events.signal);
    music.preload('canon-in-d');
    const narration = yield* acquireVoiceControls(app, voicePlan, state, voiceAssets, { muted, restored: !!restored, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save));
    audio.setMuted(muted);
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    function update(next: HouseState) {
      const tune = houseMusic(next);
      if (tune !== houseMusic(state)) music.restart(tune);
      narration.update(next);
      const cue = houseSound(state, next);
      if (cue) audio.play(cue);
      const checkpoint = next.phase !== state.phase || next.placed !== state.placed
        || next.attached !== state.attached
        || (familyHome(next) && !familyHome(state));
      const completed = next.phase === 'complete' && state.phase !== 'complete';
      if (completed && !dev) persistence.markCompleted();
      state = next;
      if (checkpoint) save();
    }
    const pointer = bindPrimaryDrag<{ phase: Stage; y: number; plane: number; offset: Point; screen: ScreenPoint; origin: ScreenPoint; hook?: ScreenPoint; drop?: number }>(scene.canvas, {
      start(event) {
        unlock();
        const hit = scene.hit(event.clientX, event.clientY, state);
        if (state.action !== 'ready' || !hit) return;
        const plane = state.phase === 'concrete' ? 1.1 : 1.5;
        const p = isCrane(state) ? state.load : scene.onPlane(event.clientX, event.clientY, plane); if (!p) return;
        const anchor = isCrane(state) ? state.load : state.phase === 'concrete' ? state.chute : { x: state.truckX, z: 5.1 };
        update(grab(state));
        const screen = { x: event.clientX, y: event.clientY };
        return { phase: state.phase, y: event.clientY, plane, screen, origin: screen, hook: isCrane(state) ? scene.hookScreen() : undefined, offset: { x: anchor.x - p.x, z: anchor.z - p.z } };
      },
      move(event, context) {
        if (state.phase !== context.phase || state.action !== 'dragging') return;
        const previous = context.screen;
        context.screen = { x: event.clientX, y: event.clientY };
        if (context.hook) {
          if (scene.craneReached(state, context.origin, previous, context.screen, context.hook)) {
            update(release(state, false, true));
            pointer.cancel();
            return;
          }
          const down = context.screen.y - context.origin.y;
          const grip = { x: context.hook.x + context.screen.x - context.origin.x, y: context.hook.y + down };
          const aim = scene.craneAim(state, grip, down);
          context.drop = aim.drop;
          update(moveLoad(state, aim));
          return;
        }
        if (state.phase === 'gravel') { update(dragGravel(state, context.y - event.clientY)); return; }
        const p = scene.onPlane(event.clientX, event.clientY, context.plane); if (!p) return;
        const target = { x: p.x + context.offset.x, z: p.z + context.offset.z };
        update(state.phase === 'concrete' ? moveChute(state, scene.concreteAim(event.clientX, event.clientY, state, target)) : drive(state, target.x));
      },
      end(context, cancelled) {
        const highPickup = !cancelled && state.action === 'dragging' && !state.attached && !!context.hook
          && scene.craneReached(state, context.origin, context.screen, context.screen, context.hook, true);
        update(release(state, cancelled, highPickup)); save();
      },
    }, events.signal);
    yield* Effect.addFinalizer(() => Effect.sync(pointer.cancel));
    const restart = () => { unlock(); pointer.cancel(); state = createHouse('gravel', dev ? chooseRound(state.round) : persistence.newRound(state.round)); music.restart(houseMusic(state)); audio.stop(); narration.restart(state); save(); };
    app.querySelectorAll('.restart, .finish-restart').forEach(button => button.addEventListener('click', restart, options));
    app.querySelectorAll('.home, .finish-home').forEach(button => button.addEventListener('click', () => { pointer.cancel(); save(); onHome(); }, options));
    const sound = app.querySelector<HTMLButtonElement>('.sound')!;
    const syncSound = () => { sound.setAttribute('aria-pressed', String(muted)); sound.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效'); };
    syncSound(); sound.addEventListener('click', () => { unlock(); muted = !muted; persistence.setMuted(muted); audio.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted); syncSound(); }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; persistence.setMuted(false); audio.setMuted(false); music.setMasterMuted(false); narration.setMuted(false); syncSound(); narration.replay();
    }, options);
    const select = app.querySelector<HTMLSelectElement>('#stage');
    const fields = ['roof', 'layout', 'palette', 'family', 'pet'] as const;
    const resetStage = () => {
      pointer.cancel();
      const round = Object.fromEntries(fields.map(key => {
        const value = app.querySelector<HTMLSelectElement>(`#house-${key}`)!.value;
        return [key, ['layout', 'palette', 'family'].includes(key) ? Number(value) : value];
      }));
      const next = createHouse(select!.value as Stage, validRound(round) ? round : state.round);
      state = { ...next, color: next.round.palette === state.round.palette ? state.color : next.color }; music.restart(houseMusic(state)); audio.stop(); narration.restart(state); save();
    };
    select?.addEventListener('change', resetStage, options);
    app.querySelector('.reset-stage')?.addEventListener('click', resetStage, options);
    fields.forEach(key => app.querySelector(`#house-${key}`)?.addEventListener('change', resetStage, options));
    document.addEventListener('visibilitychange', () => { previous = performance.now(); if (document.hidden) save(); }, options);
    window.addEventListener('pagehide', save, options);
    app.querySelector('.loading')!.remove();
    function label(selector: string, text: string) { const node = app.querySelector(selector); if (node && node.textContent !== text) node.textContent = text; }
    const craneTarget = app.querySelector<HTMLElement>('.crane-target')!;
    const footprint = app.querySelector<SVGSVGElement>('.crane-footprint')!;
    let displayed: Stage | undefined, planKey = '';
    const plan = app.querySelector<HTMLElement>('.house-plan')!;
    function animate(now: number) {
      music.frame();
      const dt = document.hidden ? 0 : Math.min((now - previous) / 1000, 0.1); previous = now; time += dt;
      update(advance(state, dt));
      if (pointer.context() && (pointer.context()!.phase !== state.phase || state.action !== 'dragging')) pointer.cancel();
      scene.render(state, time, pointer.context()?.drop);
      dragHint.update(scene.dragHint(state), time);
      const flash = (state.action === 'pickup' || state.action === 'placing') && state.elapsed < 0.32;
      const drop = isCrane(state) && (flash || state.action === 'ready' || state.action === 'dragging')
        ? scene.craneDropTarget(state) : undefined;
      craneTarget.hidden = !drop;
      footprint.toggleAttribute('hidden', !drop);
      if (drop) {
        craneTarget.style.left = `${drop.x}px`; craneTarget.style.top = `${drop.y}px`;
        craneTarget.style.width = craneTarget.style.height = `${CRANE_TARGET_RADIUS * 2}px`;
        const near = state.action === 'dragging' && nearOutline(scene.hookScreen(), drop.assembly, 34);
        craneTarget.dataset.ready = footprint.dataset.ready = String(flash || near);
        craneTarget.dataset.pickup = String(drop.pickup);
        footprint.querySelector('polygon')!.setAttribute('points', drop.footprint.map(p => `${p.x},${p.y}`).join(' '));
        craneTarget.setAttribute('aria-label', drop.pickup ? '吊車取貨位置' : '吊車放置位置');
      }
      label('.house-instruction', narration.text() ?? (state.phase === 'crane-one' && state.action === 'leaving'
        ? '一樓蓋好了！準備二樓的材料'
        : state.phase === 'crane-two' && state.action === 'leaving'
        ? '房子蓋好了！工程車收工囉'
        : state.action === 'placing' ? '吊車正在幫忙放好'
        : state.action === 'pickup' ? '掛好材料，吊車幫你抬高'
        : state.action === 'unhooking' ? '放好材料，收回吊鉤'
        : isCrane(state) && !state.attached ? '把吊鉤拖到車上的材料'
        : isCrane(state) && state.attached ? '拖吊鉤或材料到房子上，吊車幫你放好' : isDelivery(state) ? `按住車子，往${state.round.layout === 0 ? '右' : '左'}拖到停車位` : instructions[state.phase]));
      app.dataset.phase = state.phase; app.dataset.action = state.action; app.dataset.placed = String(state.placed);
      app.dataset.attached = String(state.attached); app.dataset.load = JSON.stringify(state.load);
      app.dataset.pours = String(state.pours.filter(v => v === 1).length); app.dataset.color = String(state.color);
      app.dataset.layout = String(state.round.layout); app.dataset.roof = state.round.roof;
      app.dataset.palette = String(state.round.palette); app.dataset.family = String(state.round.family); app.dataset.pet = state.round.pet;
      app.dataset.pourValues = JSON.stringify(state.pours);
      app.dataset.showTime = state.phase === 'complete' ? String(state.elapsed) : '';
      app.dataset.arrival = arrivalStep(arrivalTime(state));
      app.dataset.arrivalTime = String(arrivalTime(state));
      app.dataset.garage = JSON.stringify(garageBuild(state));
      const nextPlanKey = `${state.round.roof}/${state.round.palette}/${state.color}/${state.round.layout}`;
      if (planKey !== nextPlanKey) { plan.innerHTML = housePlan(state); plan.setAttribute('aria-label', `這次蓋${ROOF_NAMES[state.round.roof]}兩層小樓`); planKey = nextPlanKey; }
      const value = progress(state);
      app.querySelector<HTMLElement>('.progress span')!.style.transform = `scaleX(${value})`;
      app.querySelector('.progress')!.setAttribute('aria-valuenow', String(Math.round(value * 100)));
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = state.phase !== 'complete';
      scene.canvas.style.cursor = state.action === 'dragging' ? 'grabbing' : state.action === 'ready' && !['roof-color', 'complete'].includes(state.phase) ? 'grab' : 'default';
      label('.house-detail', state.phase === 'roof-color' ? '屋頂 · 6 / 6' : isCrane(state) && state.action !== 'leaving' ? `${PARTS[state.placed]?.name ?? ''} · ${state.placed + 1} / 6` : state.phase === 'concrete' ? `${state.pours.filter(v => v === 1).length} / 3` : state.phase === 'crane-one' && state.action === 'leaving' ? '一樓完成了！二樓的材料正在路上' : '');
      if (displayed !== state.phase) {
        label('#vehicle-name', names[state.phase]);
        app.querySelector('.badge-icon')!.innerHTML = iconFor(state.phase);
        const active = state.phase === 'gravel' ? 0 : state.phase === 'concrete' ? 1 : isDelivery(state) ? 2 : 3;
        app.querySelectorAll<HTMLElement>('[data-step]').forEach((el, i) => { el.dataset.state = state.phase === 'complete' || i < active ? 'done' : i === active ? 'active' : 'upcoming'; });
        if (select) select.value = state.phase;
        displayed = state.phase;
      }
      if (dev) { fields.forEach(key => { app.querySelector<HTMLSelectElement>(`#house-${key}`)!.value = String(state.round[key]); }); label('#phase', names[state.phase]); label('#action', state.action); label('#placed', `${state.placed} / 6`); }
    }
    narration.start();
    return withAutosave('house-build', runFrameLoop('house-build', animate), save, 800);
  });
  return { connect, save };
}
