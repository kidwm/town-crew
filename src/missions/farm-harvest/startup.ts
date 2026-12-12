import { Context, Effect, Layer } from 'effect';
import { initializeScene, initializeSession } from '../../runtime/mission-lifecycle.ts';
import type { StartupDiagnostics } from '../../runtime/mission-startup.ts';
import type { createFarmScene } from './scene.ts';
import { createFarmSession } from './session.ts';
import { FarmAudio, farmAudioLayer, FarmPersistence } from './services.ts';
import type { FarmAudioService } from './services.ts';
export { FarmPersistenceLive } from './services.ts';
export { createFarmAudio } from './session.ts';

/** Return the loop without running it; resources belong to the caller's mission scope. */
export function prepareFarmMission(
  options: {
    app: HTMLDivElement;
    dev: boolean;
    home: () => void;
    fresh: boolean;
  },
  scene: typeof createFarmScene,
  audio: () => FarmAudioService,
  diagnostics: StartupDiagnostics,
) {
  return Effect.gen(function* () {
    const persistence = yield* FarmPersistence;
    const session = yield* diagnostics.stage(
      'prepare',
      initializeSession(
        'farm-harvest',
        'prepare',
        Effect.sync(() => {
          const session = createFarmSession(options.app, options.dev, options.home, options.fresh, persistence);
          if (options.fresh) session.save();
          return session;
        }),
      ),
    );
    const world = yield* diagnostics.stage('scene', initializeScene('farm-harvest', scene(options.app.querySelector('.canvas-host')!)));
    const services = yield* diagnostics.stage('audio', Layer.build(farmAudioLayer(audio)));
    return yield* diagnostics.stage(
      'connect',
      initializeSession('farm-harvest', 'connect', session.connect(world, Context.get(services, FarmAudio))),
    );
  });
}
