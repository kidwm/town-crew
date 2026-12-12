import { Context, Effect, Layer } from 'effect';
import * as progress from '../../app/progress.ts';
import type { ProgressStore } from '../../app/progress.ts';
import { createDevelopmentStore, loadDevelopment, saveDevelopment } from '../../app/development.ts';
import type { DevelopmentStore } from '../../app/development.ts';
import { createMissionPersistence } from '../../app/mission-persistence.ts';
import { sessionStorageBoundary } from '../../runtime/storage.ts';
import type { StorageBoundary } from '../../runtime/storage.ts';
import { closeMissionAudio } from '../../runtime/mission-lifecycle.ts';
import { decodeFishingSnapshot } from './persistence.ts';
import { chooseRound, validRound } from './domain/fishing.ts';
import type { Round } from './domain/fishing.ts';
import type { createFishingAudio } from './session.ts';

export function createFishingPersistence(
  store: ProgressStore = progress,
  storage: StorageBoundary = sessionStorageBoundary,
  development: DevelopmentStore = createDevelopmentStore(storage),
) {
  let previousRound: Round | undefined;
  const roundKey = 'town-crew:fishing:last-round:v1';
  function rememberRound(round: Round) {
    previousRound = { ...round };
    storage.writeJson(roundKey, previousRound);
  }
  return {
    ...createMissionPersistence('sea-fishing', decodeFishingSnapshot, store, development),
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
export const fishingPersistence = createFishingPersistence(progress, sessionStorageBoundary, { loadDevelopment, saveDevelopment });
export class FishingPersistence
  extends Context.Service<FishingPersistence, ReturnType<typeof createFishingPersistence>>()('town-crew/FishingPersistence') {}
export const FishingPersistenceLive = Layer.succeed(FishingPersistence, fishingPersistence);
export type FishingAudioService = ReturnType<typeof createFishingAudio>;
export class FishingAudio extends Context.Service<FishingAudio, FishingAudioService>()('town-crew/FishingAudio') {}
export const fishingAudioLayer = (make: () => FishingAudioService) =>
  Layer.effect(FishingAudio, Effect.acquireRelease(Effect.sync(make), (audio) => closeMissionAudio('sea-fishing', audio)));
