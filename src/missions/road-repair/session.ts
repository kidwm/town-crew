import { acquireMusicControls } from '../../runtime/mission-music.ts';
import { openingMusic } from '../../runtime/music-catalog.ts';
import { Effect } from 'effect';
import { acquireVoiceControls } from '../../runtime/voice-controls.ts';
import { voicePlan } from './domain/narration.ts';
import voiceAssets from './voice-assets.json' with { type: 'json' };
import type { createAudio } from '../../runtime/audio.ts';
import { createAudioUnlocker } from '../../runtime/audio-unlock.ts';
import { runFrameLoop } from '../../runtime/frame-loop.ts';
import { withAutosave } from '../../runtime/autosave.ts';
import { bindPrimaryDrag } from '../../runtime/pointer.ts';
import { createDragHint } from '../../runtime/drag-hint.ts';
import type { roadSounds } from './sounds.ts';
import { roadPersistence } from './services.ts';
import type { createRoadPersistence } from './services.ts';
type ViteHotContext = NonNullable<ImportMeta['hot']>;
import type { RoadScene } from './scene.ts';
import { defaultTuning, input as truckInput, pose } from './domain/dump-truck.ts';
import type { Tuning } from './domain/dump-truck.ts';
import { HOME, CARRY_HEIGHT, grabBucket, hasBucketLoad, moveBucket, overTruck, releaseBucket, tapBucketTarget } from './domain/excavator.ts';
import type { Point } from './domain/excavator.ts';
import { advanceRoad, canFinishRoad, createRoad, stages, grabHauler, moveHauler, releaseHauler, grabRoller, moveRoller, releaseRoller, roadPose } from './domain/road.ts';
import type { EntryStage, RoadState, MissionPhase } from './domain/road.ts';
import { chooseRound, validRound, DEFAULT_ROUND, roadDamage } from './domain/round.ts';
import type { RoadRound } from './domain/round.ts';
import { mountUI, icons } from './ui.ts';

const roadMusic = (phase: MissionPhase) => phase === 'traffic' || phase === 'complete' ? 'alla-turca' : openingMusic['road-repair'];

export function roadSound(s: RoadState, next: RoadState, tuning: Tuning = defaultTuning) {
  if (s.excavator.action === 'entering' && next.excavator.action === 'entering' &&
      s.excavator.elapsed < 0.36 && next.excavator.elapsed >= 0.36 && next.excavator.elapsed < 0.56) return 'excavatorStop';
  if (next.excavator.action === 'scooping' && s.excavator.action !== 'scooping') {
    const piece = next.excavator.carried;
    const far = piece !== null && roadDamage(s.round).chunks[piece].z < 0;
    if (s.excavator.cleared === 0) return far ? 'farScoop' : 'scoop';
    if (s.excavator.cleared === 1) return far ? 'farSecondScoop' : 'secondScoop';
    return far ? 'farLastScoop' : 'lastScoop';
  }
  if (s.excavator.action === 'unloading') {
    // The first impact takes longer to reach its peak. A long frame can also
    // cross the 0.9 s landing and reset the bucket clock in the same update.
    const slot = s.excavator.cleared, at = slot === 0 ? 0.8 : 0.84;
    if (s.excavator.elapsed < at && (next.excavator.elapsed >= at || next.excavator.cleared > slot)) {
      return slot === 0 ? 'firstRubble' : slot === 1 ? 'rubble' : 'lastRubble';
    }
    // Leave the first impact clear of the 0.41 s hydraulic sound.
    if (slot === 0 && s.excavator.elapsed < 0.25 && next.excavator.elapsed >= 0.25 &&
        next.excavator.elapsed < 0.39) return 'firstLower';
  }
  if (s.hauler.action === 'dragging' && next.hauler.action === 'leaving') return 'haul';
  if (next.phase === 'dump-truck' && next.truck.phase === 'entering') {
    // The truck clock starts once the gate is clear. The brake peaks 0.26 s later, at the 1.15 s stop.
    if (s.truck.elapsed < 0.89 && next.truck.elapsed >= 0.89) return 'dumpStop';
    if (s.truck.elapsed < 0.1 && next.truck.elapsed >= 0.1 && next.truck.elapsed < 0.25) return 'leaves';
  }
  if (s.truck.phase === 'dragging' && next.truck.phase === 'dumping') return 'lift';
  if (s.truck.phase === 'dumping' && pose(s.truck, tuning).fill === 0 && pose(next.truck, tuning).fill > 0) return 'dump';
  if (s.truck.phase === 'dumping' && next.truck.phase === 'lowering') return 'pave';
  if (s.truck.phase === 'lowering' && next.truck.phase === 'complete') return 'seated';
  if (s.access === 'opening-exit' && next.access === 'leaving') {
    if (s.phase === 'excavator') return 'excavatorDepart';
    if (s.phase === 'dump-truck') return 'emptyHaul';
    if (s.phase === 'roller') return 'rollerDepart';
  }
  if (s.phase === 'roller' && next.roller.action === 'entering' &&
      s.roller.elapsed < 0.59 && next.roller.elapsed >= 0.59 && next.roller.elapsed < 0.79) return 'rollerStop';
  if (next.phase === 'traffic') {
    // One update can cross from the departing roller into the traffic sequence.
    const from = s.phase === 'traffic' ? s.elapsed : 0;
    if (from < 0.15 && next.elapsed >= 0.15 && next.elapsed < 0.35) return 'reopen';
    if (from < 3.35 && next.elapsed >= 3.35 && next.elapsed < 3.55) return 'leaves';
    if (from < 6.65 && next.elapsed >= 6.65 && next.elapsed < 6.85) return 'bird';
  }
  if (next.roller.passes > s.roller.passes) return next.roller.passes === 2 ? 'finish' : 'compact';
}

export function createRoadSession(app: HTMLDivElement, dev: boolean, hot?: ViteHotContext, onHome: () => void = () => {}, fresh = false, persistence: ReturnType<typeof createRoadPersistence> = roadPersistence) {
  const bootStartedAt = performance.now();
  const params = new URLSearchParams(location.search);
  document.body.dataset.dev = String(dev);
  mountUI(app, dev);
  const queryStage = dev && !fresh ? params.get('stage') : null;
  // Preserve existing truck experiment bookmarks; a plain URL starts the whole road mission.
  const entry: EntryStage = stages.includes(queryStage as EntryStage) ? queryStage as EntryStage : queryStage === 'ready' || queryStage === 'dumping' ? 'dump-truck' : 'excavator';
  let state = createRoad(entry);
  let restoredRound = false;
  let tuning = { ...defaultTuning };
  let targetStage: EntryStage = entry;
  const snapshotKey = `town-crew:road:v2:${location.search}`;
  if (!fresh) {
    const restored = persistence.load(dev, snapshotKey, hot);
    if (restored) { ({ state, tuning, targetStage } = restored); restoredRound = true; }
  }
  if (!restoredRound) {
    const configured = { pattern: params.get('pattern') ?? DEFAULT_ROUND.pattern, layout: Number(params.get('layout') ?? 0) };
    state = createRoad(entry, dev ? validRound(configured) ? configured : DEFAULT_ROUND : persistence.newRound());
    if (queryStage === 'ready' || queryStage === 'dumping') { state.truck.phase = queryStage; state.access = 'working'; }
  }
  if (!dev) persistence.rememberRound(state.round);
  function save() {
    persistence.save(dev, { key: dev ? snapshotKey : 'play', state, tuning, targetStage }, hot);
  }
  function ready() {
    if (state.access !== 'working') return false;
    return state.phase === 'excavator' ? ['ready', 'carrying'].includes(state.excavator.action) : state.phase === 'haul-away' ? state.hauler.action === 'ready' : state.phase === 'dump-truck' ? state.truck.phase === 'ready' : state.phase === 'roller' && state.roller.action === 'ready';
  }
  function action() {
    if (state.phase !== 'traffic' && state.phase !== 'complete' && state.access !== 'working') return state.access;
    return state.phase === 'excavator' ? state.excavator.action : state.phase === 'haul-away' ? state.hauler.action : state.phase === 'dump-truck' ? state.truck.phase : state.phase === 'roller' ? state.roller.action : state.phase;
  }
  const connect = (scene: RoadScene, audio: ReturnType<typeof createAudio<keyof typeof roadSounds>>) => Effect.gen(function* () {
    const events = yield* Effect.acquireRelease(Effect.sync(() => new AbortController()), value => Effect.sync(() => value.abort()));
    const options = { signal: events.signal };
    const canvas = scene.canvas;
    const dragHint = yield* Effect.acquireRelease(Effect.sync(() => createDragHint(app.querySelector<HTMLElement>('.world')!)), value => Effect.sync(() => value.dispose()));
    const gestureCaption = app.querySelector<HTMLElement>('.gesture-caption')!;
    const bucketGrip = app.querySelector<HTMLElement>('.excavator-grip')!;
    const dropTarget = app.querySelector<HTMLElement>('.excavator-drop')!;
    let bucketSelected = false, lastBucketInput = -Infinity;
    let muted = persistence.isMuted(), firstReady = false;
    const unlockAudio = createAudioUnlocker('road-repair', audio, events.signal, dev);
    const music = yield* acquireMusicControls(app, audio, roadMusic(state.phase), persistence, muted, unlockAudio, events.signal);
    music.preload('alla-turca');
    const narration = yield* acquireVoiceControls(app, voicePlan, { ...state, bucketSelected }, voiceAssets, { muted, restored: restoredRound, signal: events.signal, onStatus: music.voiceStatus });
    yield* Effect.addFinalizer(() => Effect.sync(save));
    audio.setMuted(muted);
    let previousTime = performance.now(), visualTime = 0;
    const progress = app.querySelector<HTMLElement>('.progress')!;
    const fillBar = app.querySelector<HTMLElement>('.progress span')!;
    const success = app.querySelector<HTMLElement>('.success')!;
    const phaseNames = { excavator: '挖土機 · 清除舊路面', 'haul-away': '清運車 · 載走舊路面', 'dump-truck': '運料車 · 補好道路', roller: '壓路機 · 壓平路面', traffic: '開放通車', complete: '道路修好了！' };
    const actions: Record<string, string> = { 'opening-entry': '移開入口路障', 'closing-entry': '封閉施工區', 'opening-exit': '開放工程車離場', leaving: '工程車離場', entering: '進場', ready: '等待操作', dragging: '跟手拖曳', carrying: '等待搬運', 'carrying-drag': '搬到車斗', scooping: '挖起舊路面', unloading: '裝入清運車', returning: '挖斗復位', resetting: '車斗復位', dumping: '填補路基', lowering: '鋪上路面材料', settling: '第一趟完成', flattening: '整平路面', complete: '完成', traffic: '移開路障／通車' };
    const stageSelect = app.querySelector<HTMLSelectElement>('#stage');
    if (stageSelect) stageSelect.value = targetStage;
    const threshold = app.querySelector<HTMLInputElement>('#threshold');
    const tilt = app.querySelector<HTMLInputElement>('#tilt');
    const duration = app.querySelector<HTMLInputElement>('#duration');
    function setState(next: RoadState) {
      if (next.phase === 'traffic' && state.phase !== 'traffic') music.restart(roadMusic(next.phase));
      narration.update({ ...next, bucketSelected });
      const cue = roadSound(state, next, tuning);
      if (cue) audio.play(cue);
      if (next.excavator.cleared > state.excavator.cleared) bucketSelected = false;
      if (state.excavator.action === 'scooping' && next.excavator.action === 'carrying-drag') {
        // The automatic lift changes height. Re-anchor at the held finger so
        // the next movement continues smoothly instead of snapping backwards.
        const context = pointer.context();
        if (context?.phase === 'excavator') {
          context.height = CARRY_HEIGHT;
          const point = scene.onPlane(context.lastX, context.lastY, context.height);
          if (point) context.offset = { x: next.excavator.bucket.x - point.x, y: 0, z: next.excavator.bucket.z - point.z };
          if (scene.excavationTargetHit(context.lastX, context.lastY, next)) {
            next = { ...next, excavator: moveBucket(next.excavator, scene.excavationAim(context.lastX, context.lastY, next, next.excavator.bucket), roadDamage(next.round).chunks) };
          }
        }
      }
      const justOpened = canFinishRoad(next) && !canFinishRoad(state);
      state = next;
      if (justOpened) {
        if (!dev) persistence.markCompleted();
        save();
      }
    }
    const unlock = () => { unlockAudio(); music.retry(); narration.unlock(); };
    const pointer = bindPrimaryDrag<{ phase: MissionPhase; startX: number; startY: number; lastX: number; lastY: number; height: number; offset: Point; moved: boolean; destination: boolean; chunk: number | undefined }>(canvas, {
      start(event) {
        unlock();
        if (!ready()) return;
        const destination = state.phase === 'excavator' && bucketSelected && scene.excavationTargetHit(event.clientX, event.clientY, state);
        if (!destination && !scene.hit(event.clientX, event.clientY, state)) return;
        const height = state.phase === 'haul-away' ? 1.1 : state.phase === 'roller' ? 1.2 : hasBucketLoad(state.excavator) ? CARRY_HEIGHT : HOME.y;
        const point = scene.onPlane(event.clientX, event.clientY, height);
        if (!point) return;
        const context = {
          phase: state.phase, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY, height, moved: false, destination, chunk: destination && !hasBucketLoad(state.excavator) ? scene.excavationChunkHit(event.clientX, event.clientY, state) : undefined,
          offset: state.phase === 'excavator'
            ? { x: state.excavator.bucket.x - point.x, y: 0, z: state.excavator.bucket.z - point.z }
            : { x: (state.phase === 'haul-away' ? state.hauler.x : state.roller.x) - point.x, y: 0, z: 0 },
        };
        if (state.phase === 'excavator') {
          lastBucketInput = visualTime;
          if (!destination) { bucketSelected = false; setState({ ...state, excavator: grabBucket(state.excavator) }); }
        }
        if (state.phase === 'haul-away') setState(grabHauler(state));
        if (state.phase === 'dump-truck') setState({ ...state, truck: truckInput(state.truck, { type: 'grab' }, tuning) });
        if (state.phase === 'roller') setState({ ...state, roller: grabRoller(state.roller) });
        return context;
      },
      move(event, context) {
        if (context.phase !== state.phase) return;
        context.lastX = event.clientX; context.lastY = event.clientY;
        context.moved ||= Math.hypot(event.clientX - context.startX, event.clientY - context.startY) > 8;
        if (state.phase === 'excavator') {
          lastBucketInput = visualTime;
          if (context.destination || !context.moved) return;
        }
        if (state.phase === 'dump-truck') {
          setState({ ...state, truck: truckInput(state.truck, { type: 'drag', upwardPx: context.startY - event.clientY }, tuning) });
        } else {
          const point = scene.onPlane(event.clientX, event.clientY, context.height);
          if (!point) return;
          if (state.phase === 'excavator') setState({ ...state, excavator: moveBucket(state.excavator, scene.excavationAim(event.clientX, event.clientY, state, { x: point.x + context.offset.x, y: context.height, z: point.z + context.offset.z }), roadDamage(state.round).chunks) });
          if (state.phase === 'haul-away') setState(moveHauler(state, point.x + context.offset.x));
          if (state.phase === 'roller') setState({ ...state, roller: moveRoller(state.roller, point.x + context.offset.x) });
        }
      },
      end(context, cancelled) {
        if (context.phase !== state.phase) return;
        if (state.phase === 'excavator') {
          lastBucketInput = visualTime;
          if (context.destination) {
            if (!cancelled && !context.moved) setState({ ...state, excavator: tapBucketTarget(state.excavator, roadDamage(state.round).chunks, context.chunk) });
            else bucketSelected = false;
            return;
          }
          bucketSelected = !cancelled && !context.moved;
          setState({ ...state, excavator: releaseBucket(state.excavator, cancelled || !context.moved, roadDamage(state.round).chunks) });
          return;
        }
        setState(releaseHauler({ ...state, truck: truckInput(state.truck, { type: cancelled ? 'cancel' : 'release' }, tuning), roller: releaseRoller(state.roller) }));
      },
    }, events.signal);
    const cancelPointer = pointer.cancel;
    yield* Effect.addFinalizer(() => Effect.sync(cancelPointer));
    canvas.addEventListener('keydown', event => {
      if (state.phase !== 'excavator') return;
      if (event.key === 'Escape') { cancelPointer(); bucketSelected = false; return; }
      if (!['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      if (event.repeat || pointer.context() || !ready()) return;
      unlock(); lastBucketInput = visualTime;
      if (bucketSelected) setState({ ...state, excavator: tapBucketTarget(state.excavator, roadDamage(state.round).chunks) });
      else bucketSelected = true;
    }, options);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); previousTime = performance.now(); }, options);
    window.addEventListener('pagehide', save, options);
    app.querySelectorAll('.restart, .finish-restart').forEach(button => button.addEventListener('click', () => { unlock(); cancelPointer(); bucketSelected = false; lastBucketInput = -Infinity; state = createRoad('excavator', dev ? chooseRound(state.round) : persistence.newRound(state.round)); syncRound(); music.restart(roadMusic(state.phase)); audio.stop(); narration.restart({ ...state, bucketSelected }); save(); }, options));
    app.querySelectorAll('.home, .finish-home').forEach(button => button.addEventListener('click', () => { cancelPointer(); save(); onHome(); }, options));
    const soundButton = app.querySelector<HTMLButtonElement>('.sound')!;

    soundButton.setAttribute('aria-pressed', String(muted));
    soundButton.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效');
    soundButton.addEventListener('click', () => {
      unlock(); muted = !muted; audio.setMuted(muted); persistence.setMuted(muted); music.setMasterMuted(muted); narration.setMuted(muted);

      soundButton.setAttribute('aria-pressed', String(muted));
      soundButton.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效');
    }, options);
    app.querySelector<HTMLButtonElement>('.voice-replay')!.addEventListener('click', () => {
      unlock(); muted = false; audio.setMuted(false); persistence.setMuted(false); music.setMasterMuted(false); narration.setMuted(false);
      soundButton.setAttribute('aria-pressed', 'false'); soundButton.setAttribute('aria-label', '關閉音效');
      narration.replay();
    }, options);
    function jump(stage: EntryStage) { cancelPointer(); bucketSelected = false; lastBucketInput = -Infinity; state = createRoad(stage, state.round); music.restart(roadMusic(state.phase)); audio.stop(); narration.restart({ ...state, bucketSelected }); save(); }
    stageSelect?.addEventListener('change', () => { targetStage = stageSelect.value as EntryStage; jump(targetStage); }, options);
    app.querySelector('.reset-stage')?.addEventListener('click', () => jump(targetStage), options);
    const patternSelect = app.querySelector<HTMLSelectElement>('#road-pattern');
    const layoutSelect = app.querySelector<HTMLSelectElement>('#road-layout');
    function syncRound() {
      if (patternSelect) patternSelect.value = state.round.pattern;
      if (layoutSelect) layoutSelect.value = String(state.round.layout);
    }
    for (const select of [patternSelect, layoutSelect]) select?.addEventListener('change', () => {
      const round = { pattern: patternSelect!.value, layout: Number(layoutSelect!.value) };
      if (!validRound(round)) return;
      cancelPointer(); bucketSelected = false; lastBucketInput = -Infinity; state = createRoad(targetStage, round); music.restart(roadMusic(state.phase)); audio.stop(); narration.restart({ ...state, bucketSelected }); save();
    }, options);
    syncRound();
    function label(selector: string, text: string) { const element = app.querySelector(selector); if (element && element.textContent !== text) element.textContent = text; }
    function syncTuning() {
      if (!threshold || !tilt || !duration) return;
      threshold.value = String(tuning.dragThreshold); tilt.value = String(Math.round(tuning.dumpTilt * 180 / Math.PI)); duration.value = String(tuning.dumpDuration);
      label('#threshold-value', `${tuning.dragThreshold} px`); label('#tilt-value', `${Math.round(tuning.dumpTilt * 180 / Math.PI)}°`); label('#duration-value', `${tuning.dumpDuration.toFixed(2)} s`);
    }
    for (const slider of [threshold, tilt, duration]) slider?.addEventListener('input', () => {
      tuning = { ...tuning, dragThreshold: Number(threshold!.value), dumpTilt: Number(tilt!.value) * Math.PI / 180, dumpDuration: Number(duration!.value) };
      syncTuning(); save();
    }, options);
    app.querySelector('.reset-tuning')?.addEventListener('click', () => { tuning = { ...defaultTuning }; syncTuning(); save(); }, options);
    syncTuning();
    app.querySelector('.loading')?.remove();
    let displayedPhase: MissionPhase | undefined;
    function animate(now: number) {
      const elapsed = document.hidden ? 0 : Math.max(0, (now - previousTime) / 1000);
      const delta = Math.min(elapsed, 0.1);
      previousTime = now; visualTime += delta;
      setState(advanceRoad(state, state.phase === 'traffic' ? elapsed : delta, tuning));
      music.frame(state.phase === 'traffic' ? state.elapsed : undefined);
      if (pointer.context() && pointer.context()!.phase !== state.phase) cancelPointer();
      scene.render(state, tuning, visualTime);
      const excavating = state.phase === 'excavator' && state.access === 'working';
      const loaded = hasBucketLoad(state.excavator);
      const canDrop = state.excavator.action === 'carrying-drag' && overTruck(state.excavator.target);
      const hideHint = state.phase === 'excavator' && (!!pointer.context() || visualTime - lastBucketInput < 3);
      dragHint.update(hideHint ? undefined : scene.dragHint(state, tuning), visualTime);
      bucketGrip.hidden = !excavating || !ready();
      dropTarget.hidden = !excavating || !['carrying', 'carrying-drag'].includes(state.excavator.action);
      if (excavating) {
        const { from, to, gripSize, width, height } = scene.excavationControls(state);
        bucketGrip.style.left = `${from.x}px`; bucketGrip.style.top = `${from.y}px`;
        bucketGrip.style.width = bucketGrip.style.height = `${gripSize}px`;
        bucketGrip.dataset.selected = String(bucketSelected);
        dropTarget.style.left = `${to.x}px`; dropTarget.style.top = `${to.y}px`;
        dropTarget.style.width = `${width}px`; dropTarget.style.height = `${height}px`;
        dropTarget.dataset.ready = String(canDrop);
        dropTarget.firstElementChild!.textContent = canDrop ? '✓' : '↓';
      }
      canvas.tabIndex = state.phase === 'excavator' ? 0 : -1;
      app.querySelector<HTMLElement>('#excavator-keyboard-help')!.hidden = state.phase !== 'excavator';
      if (state.phase === 'excavator') canvas.setAttribute('aria-describedby', 'excavator-keyboard-help');
      else canvas.removeAttribute('aria-describedby');
      const spokenInstruction = narration.text();
      gestureCaption.hidden = !spokenInstruction;
      label('.gesture-instruction', spokenInstruction ?? '');
      app.dataset.pattern = state.round.pattern; app.dataset.layout = String(state.round.layout);
      app.dataset.delivered = state.excavator.delivered.join(','); app.dataset.carried = String(state.excavator.carried ?? '');
      app.dataset.phase = state.phase; app.dataset.action = action();
      app.dataset.cleared = String(state.excavator.cleared); app.dataset.passes = String(state.roller.passes);
      app.dataset.haulX = String(state.hauler.x); app.dataset.loaded = String(state.hauler.action === 'complete' ? 0 : state.excavator.cleared);
      app.dataset.bucketLoaded = String(loaded); app.dataset.bucketSelected = String(bucketSelected);
      const progressValue = roadPose(state, tuning).progress;
      fillBar.style.transform = `scaleX(${progressValue})`;
      progress.setAttribute('aria-valuenow', String(Math.round(progressValue * 100)));
      success.hidden = state.phase !== 'complete';
      app.querySelector<HTMLElement>('.finish-actions')!.hidden = !canFinishRoad(state);
      canvas.style.cursor = ['dragging', 'carrying-drag'].includes(action()) ? 'grabbing' : ready() ? 'grab' : 'default';
      if (stageSelect) {
        targetStage = state.phase === 'roller' && state.roller.passes > 0 ? 'roller-return' : state.phase;
        stageSelect.value = targetStage;
      }
      if (displayedPhase !== state.phase) {
        label('#vehicle-name', phaseNames[state.phase]);
        app.querySelector('.badge-icon')!.innerHTML = icons[state.phase as keyof typeof icons] ?? '<span aria-hidden="true">✓</span>';
        const current = ['excavator', 'haul-away', 'dump-truck', 'roller'].indexOf(state.phase);
        app.querySelectorAll<HTMLElement>('[data-step]').forEach((element, i) => { element.dataset.state = current < 0 || i < current ? 'done' : i === current ? 'active' : 'upcoming'; });
        displayedPhase = state.phase;
      }
      if (dev) {
        label('#phase', phaseNames[state.phase]); label('#action', actions[action()] ?? action());
        label('#rocks', `${state.excavator.cleared} / 3`); label('#passes', `${state.roller.passes} / 2`);
        label('#angle', state.phase === 'dump-truck' ? `${Math.round(pose(state.truck, tuning).tilt * 180 / Math.PI)}°` : '—');
        if (!firstReady && ready()) { label('#boot-time', `${Math.round(performance.now() - bootStartedAt)} ms`); firstReady = true; }
      }
    }
    // The caller waits on this outside the initialization error boundary.
    narration.start();
    return withAutosave('road-repair', runFrameLoop('road-repair', animate), save, 800);
  });
  return { connect, save };
}
