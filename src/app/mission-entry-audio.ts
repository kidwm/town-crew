import { Effect } from 'effect';
import { createAudio } from '../runtime/audio.ts';
import { createAudioUnlocker } from '../runtime/audio-unlock.ts';
import { closeMissionAudio } from '../runtime/mission-lifecycle.ts';
import type { MissionId } from './progress.ts';

interface Selection {
  mission: MissionId;
  audio?: ReturnType<typeof createAudio>;
  gesture: AbortController;
  unlock(): void;
}

/** The card click owns an unlocked context until the destination's audio layer takes it. */
export function createMissionEntryAudio(diagnostics: boolean) {
  let pending: Selection | undefined;
  function takePending() {
    const selected = pending;
    pending = undefined;
    return selected;
  }
  function release(selected?: Selection) {
    selected?.gesture.abort();
    if (!selected?.audio) return Effect.void;
    const audio = selected.audio;
    selected.audio = undefined;
    return closeMissionAudio(selected.mission, audio);
  }
  return {
    select(mission: MissionId) {
      if (!pending) {
        const audio = createAudio({});
        const gesture = new AbortController();
        pending = { mission, audio, gesture, unlock: createAudioUnlocker(mission, audio, gesture.signal, diagnostics) };
      }
      pending.mission = mission;
      pending.unlock();
    },
    acquire(mission?: MissionId) {
      return Effect.gen(function* () {
        const selected = yield* Effect.acquireRelease(Effect.sync(takePending), release);
        if (selected && selected.mission !== mission) yield* release(selected);
        return () => {
          const context = selected?.audio?.musicContext();
          if (selected) selected.audio = undefined;
          return context;
        };
      });
    },
    dispose: () => release(takePending()),
  };
}
