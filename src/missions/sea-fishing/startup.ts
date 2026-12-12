import { Context, Effect, Layer } from 'effect';
import { initializeScene, initializeSession } from '../../runtime/mission-lifecycle.ts';
import type { StartupDiagnostics } from '../../runtime/mission-startup.ts';
import type { createFishingScene } from './scene.ts';
import { createFishingSession } from './session.ts';
import { FishingAudio, fishingAudioLayer, FishingPersistence } from './services.ts';
import type { FishingAudioService } from './services.ts';
export { FishingPersistenceLive } from './services.ts';
export { createFishingAudio } from './session.ts';

/** Return the loop without running it; resources belong to the caller's mission scope. */
export function prepareFishingMission(
  options: {
    app: HTMLDivElement;
    dev: boolean;
    home: () => void;
    fresh: boolean;
  },
  scene: typeof createFishingScene,
  audio: () => FishingAudioService,
  diagnostics: StartupDiagnostics,
) {
  return Effect.gen(function* () {
    const persistence = yield* FishingPersistence;
    const session = yield* diagnostics.stage(
      'prepare',
      initializeSession(
        'sea-fishing',
        'prepare',
        Effect.sync(() => {
          const session = createFishingSession(options.app, options.dev, options.home, options.fresh, persistence);
          if (options.fresh) session.save();
          return session;
        }),
      ),
    );
    const world = yield* diagnostics.stage('scene', initializeScene('sea-fishing', scene(options.app.querySelector('.canvas-host')!)));
    const services = yield* diagnostics.stage('audio', Layer.build(fishingAudioLayer(audio)));
    return yield* diagnostics.stage(
      'connect',
      initializeSession('sea-fishing', 'connect', session.connect(world, Context.get(services, FishingAudio))),
    );
  });
}
