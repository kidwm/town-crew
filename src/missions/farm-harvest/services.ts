import { Context, Effect, Layer } from 'effect';
import * as progress from '../../app/progress.ts';
import type { ProgressStore } from '../../app/progress.ts';
import { createDevelopmentStore, loadDevelopment, saveDevelopment } from '../../app/development.ts';
import type { DevelopmentStore } from '../../app/development.ts';
import { createMissionPersistence } from '../../app/mission-persistence.ts';
import { sessionStorageBoundary } from '../../runtime/storage.ts';
import type { StorageBoundary } from '../../runtime/storage.ts';
import { closeMissionAudio } from '../../runtime/mission-lifecycle.ts';
import { decodeFarmSnapshot } from './persistence.ts';
import { chooseRound, validRound } from './domain/farm.ts';
import type { Round } from './domain/farm.ts';
import type { createFarmAudio } from './session.ts';

export function createFarmPersistence(
  store: ProgressStore = progress,
  storage: StorageBoundary = sessionStorageBoundary,
  development: DevelopmentStore = createDevelopmentStore(storage),
) {
  let previousRound: Round | undefined;
  const roundKey = 'town-crew:farm:last-round:v1';
  function rememberRound(round: Round) {
    previousRound = { ...round };
    storage.writeJson(roundKey, previousRound);
  }
  return {
    ...createMissionPersistence('farm-harvest', decodeFarmSnapshot, store, development),
    rememberRound,
    newRound(previous?: Round) {
      if (!previousRound) {
        const saved = storage.readJson(roundKey);
        if (validRound(saved)) previousRound = saved;
      }
      const round = chooseRound(previous ?? previousRound);
      rememberRound(round);
      return round;
    },
  };
}
// Reused across visits/HMR; the audio Layer below is built within each mission scope.
export const farmPersistence = createFarmPersistence(progress, sessionStorageBoundary, { loadDevelopment, saveDevelopment });
export class FarmPersistence
  extends Context.Service<FarmPersistence, ReturnType<typeof createFarmPersistence>>()('town-crew/FarmPersistence') {}
export const FarmPersistenceLive = Layer.succeed(FarmPersistence, farmPersistence);
export type FarmAudioService = ReturnType<typeof createFarmAudio>;
export class FarmAudio extends Context.Service<FarmAudio, FarmAudioService>()('town-crew/FarmAudio') {}
export const farmAudioLayer = (make: () => FarmAudioService) =>
  Layer.effect(FarmAudio, Effect.acquireRelease(Effect.sync(make), (audio) => closeMissionAudio('farm-harvest', audio)));
