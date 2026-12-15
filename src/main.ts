import { Effect, Exit } from 'effect';
import { createStartupDiagnostics } from './runtime/mission-startup.ts';
import { loadMissionModule, missionFailureMessage } from './runtime/mission-lifecycle.ts';
import { createAudio } from './runtime/audio.ts';
import { mountMenu } from './app/menu.ts';
import { runMenuMusic } from './app/menu-music.ts';
import { musicPlayerHash } from './app/music-player.ts';
import type { MissionId } from './app/progress.ts';
import { createMissionEntryAudio } from './app/mission-entry-audio.ts';
import { clearProgress, isMuted, isMusicMuted } from './app/progress.ts';
import { registerPwa } from './app/pwa.ts';
import { createNavigation } from './app/navigation.ts';
import './style.css';
import './app/menu.css';

const offlineGame = registerPwa();
const app = document.querySelector<HTMLDivElement>('#app')!;
const params = new URLSearchParams(location.search);
const dev = import.meta.env.DEV && params.get('dev') === '1';
const navigation = createNavigation(import.meta.hot?.data.cleanup);
let fromMenu = false;
const events = new AbortController();
const entryAudio = createMissionEntryAudio(dev);
function route(): MissionId | undefined {
  if (location.hash === '#menu' || location.hash === musicPlayerHash) return;
  if (location.hash === '#rail-transfer') return 'rail-transfer';
  if (location.hash === '#farm-harvest') return 'farm-harvest';
  if (location.hash === '#sea-fishing') return 'sea-fishing';
  if (location.hash === '#house-build') return 'house-build';
  if (location.hash === '#road-repair') return 'road-repair';
  if (location.hash === '#traffic-rescue') return 'traffic-rescue';
  if (location.hash === '#police-patrol') return 'police-patrol';
  if (location.hash === '#fire-rescue') return 'fire-rescue';
  if (location.hash === '#port-cargo') return 'port-cargo';
  if (location.hash === '#mountain-clearance') return 'mountain-clearance';
  if (location.hash === '#sanitation') return 'sanitation';
  if (location.hash === '#passenger-transfer') return 'passenger-transfer';
  if (dev && params.get('mission') === 'rail-transfer') return 'rail-transfer';
  if (dev && params.get('mission') === 'farm-harvest') return 'farm-harvest';
  if (dev && params.get('mission') === 'sea-fishing') return 'sea-fishing';
  if (dev && params.get('mission') === 'sanitation') return 'sanitation';
  if (dev && params.get('mission') === 'passenger-transfer') return 'passenger-transfer';
  if (dev && params.get('mission') === 'mountain-clearance') return 'mountain-clearance';
  if (dev && params.get('mission') === 'port-cargo') return 'port-cargo';
  if (dev && params.get('mission') === 'police-patrol') return 'police-patrol';
  if (dev && params.get('mission') === 'traffic-rescue') return 'traffic-rescue';
  if (dev) return params.get('mission') === 'fire-rescue' ? 'fire-rescue' : params.get('mission') === 'house-build' ? 'house-build' : 'road-repair';
}
function home() { location.hash = 'menu'; }
let requestedMission: MissionId | undefined;
let menuScrollTop = 0;
function show() {
  const mission = route();
  const previous = requestedMission;
  requestedMission = mission;
  return navigation.show(isCurrent => Effect.gen(function* () {
    for (const key of Object.keys(app.dataset)) delete app.dataset[key];
    const takeAudioContext = yield* entryAudio.acquire(mission);
    document.body.dataset.dev = String(dev && !!mission);
    if (!mission) {
      fromMenu = true;
      app.dataset.screen = 'menu';
      yield* Effect.acquireRelease(Effect.sync(() => mountMenu(app, (id, scrollTop) => {
        menuScrollTop = scrollTop;
        if (!isMuted() && !isMusicMuted()) entryAudio.select(id);
        location.hash = id;
      }, previous, menuScrollTop, offlineGame)), dispose => Effect.sync(dispose));
      return yield* runMenuMusic(app);
    }
    const fresh = fromMenu; fromMenu = false;
    // The old scope has finished saving before a selection starts a new round.
    if (fresh) clearProgress(mission);
    app.dataset.screen = 'mission'; app.dataset.mission = mission;
    app.innerHTML = '<div class="loading" role="status">小小城市隊準備出發…</div>';
    const diagnostics = createStartupDiagnostics(mission, dev);
    const program = Effect.scoped(Effect.gen(function* () {
      if (mission === 'road-repair') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createScene }, { prepareRoadMission, RoadPersistenceLive }, { roadSounds }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/road-repair/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/road-repair/startup.ts'))),
            trace.stage('module.sounds', loadMissionModule(mission, 'sounds', () => import('./missions/road-repair/sounds.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareRoadMission({ app, dev, hot: import.meta.hot, home, fresh }, createScene, () => createAudio(roadSounds, takeAudioContext()), trace).pipe(
            Effect.provide(RoadPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'house-build') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createHouseScene }, { prepareHouseMission, HousePersistenceLive, houseSounds }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/house-build/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/house-build/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareHouseMission({ app, dev, home, fresh }, createHouseScene, () => createAudio(houseSounds, takeAudioContext()), trace).pipe(
            Effect.provide(HousePersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'traffic-rescue') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createTrafficScene }, { prepareTrafficMission, TrafficPersistenceLive, createTrafficAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/traffic-rescue/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/traffic-rescue/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareTrafficMission({ app, dev, home, fresh }, createTrafficScene, () => createTrafficAudio(takeAudioContext()), trace).pipe(
            Effect.provide(TrafficPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'police-patrol') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createPoliceScene }, { preparePoliceMission, PolicePersistenceLive, createPoliceAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/police-patrol/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/police-patrol/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* preparePoliceMission({ app, dev, home, fresh }, createPoliceScene, () => createPoliceAudio(takeAudioContext()), trace).pipe(
            Effect.provide(PolicePersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'port-cargo') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createPortScene }, { preparePortMission, PortPersistenceLive, createPortAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/port-cargo/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/port-cargo/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* preparePortMission({ app, dev, home, fresh }, createPortScene, () => createPortAudio(takeAudioContext()), trace).pipe(
            Effect.provide(PortPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'mountain-clearance') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createMountainScene }, { prepareMountainMission, MountainPersistenceLive, createMountainAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/mountain-clearance/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/mountain-clearance/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareMountainMission({ app, dev, home, fresh }, createMountainScene, () => createMountainAudio(takeAudioContext()), trace).pipe(
            Effect.provide(MountainPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'passenger-transfer') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createTransferScene }, { prepareTransferMission, TransferPersistenceLive, createTransferAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/passenger-transfer/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/passenger-transfer/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareTransferMission({ app, dev, home, fresh }, createTransferScene, () => createTransferAudio(takeAudioContext()), trace).pipe(
            Effect.provide(TransferPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'sanitation') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createSanitationScene }, { prepareSanitationMission, SanitationPersistenceLive, createSanitationAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/sanitation/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/sanitation/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareSanitationMission({ app, dev, home, fresh }, createSanitationScene, () => createSanitationAudio(takeAudioContext()), trace).pipe(
            Effect.provide(SanitationPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'rail-transfer') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createRailScene }, { prepareRailMission, RailPersistenceLive, createRailAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/rail-transfer/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/rail-transfer/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareRailMission({ app, dev, home, fresh }, createRailScene, () => createRailAudio(takeAudioContext()), trace).pipe(
            Effect.provide(RailPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'farm-harvest') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createFarmScene }, { prepareFarmMission, FarmPersistenceLive, createFarmAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/farm-harvest/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/farm-harvest/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareFarmMission({ app, dev, home, fresh }, createFarmScene, () => createFarmAudio(takeAudioContext()), trace).pipe(
            Effect.provide(FarmPersistenceLive),
          );
        }));
        yield* run;
      } else if (mission === 'sea-fishing') {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createFishingScene }, { prepareFishingMission, FishingPersistenceLive, createFishingAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/sea-fishing/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/sea-fishing/startup.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareFishingMission({ app, dev, home, fresh }, createFishingScene, () => createFishingAudio(takeAudioContext()), trace).pipe(
            Effect.provide(FishingPersistenceLive),
          );
        }));
        yield* run;
      } else {
        const trace = diagnostics;
        const run = yield* trace.startup(Effect.gen(function* () {
          const [{ createFireScene }, { prepareFireMission, FirePersistenceLive }, { createFireAudio }] = yield* Effect.all([
            trace.stage('module.scene', loadMissionModule(mission, 'scene', () => import('./missions/fire-rescue/scene.ts'))),
            trace.stage('module.session', loadMissionModule(mission, 'session', () => import('./missions/fire-rescue/startup.ts'))),
            trace.stage('module.sounds', loadMissionModule(mission, 'sounds', () => import('./missions/fire-rescue/sounds.ts'))),
          ], { concurrency: 'unbounded' });
          return yield* prepareFireMission({ app, dev, home, fresh }, createFireScene, () => createFireAudio(takeAudioContext()), trace).pipe(
            Effect.provide(FirePersistenceLive),
          );
        }));
        yield* run;
      }
    }));
    yield* program.pipe(Effect.onExit(exit => Effect.gen(function* () {
      if (Exit.isSuccess(exit)) return;
      const message = missionFailureMessage(exit.cause);
      if (message === undefined) return;
      yield* diagnostics.failure(exit.cause);
      // Cleanup failures must be logged, but an obsolete mission must not replace the UI.
      if (!isCurrent()) return;
      app.innerHTML = `<div class="loading" role="alert">${message}<p><button class="error-home">回到選關</button></p></div>`;
      app.querySelector('.error-home')?.addEventListener('click', home, { signal: events.signal });
    })), Effect.catchCause(() => Effect.void));
  }));
}
window.addEventListener('hashchange', event => {
  // The player is a view of the mounted menu and shares its unlocked audio context.
  if (event.newURL === location.href && (requestedMission !== undefined || route() !== undefined)) void show();
}, { signal: events.signal });
void show();
if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => {
    events.abort();
    import.meta.hot!.data.cleanup = Promise.all([navigation.dispose(), Effect.runPromise(entryAudio.dispose()), offlineGame?.dispose()]);
  });
}
