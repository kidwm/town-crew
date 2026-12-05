import { sampleRate, type Arrangement } from './arrangement.ts';
import type { RenderReply, RenderRequest } from './worker.ts';

export type PhraseAudio = ReturnType<typeof createPhraseAudio>;
export function createPhraseAudio(createWorker = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })) {
  type State = 'pending' | 'fallback' | AudioBuffer;
  const cache = new Map<Arrangement, State>();
  const jobs = new Map<number, { phrase: Arrangement; ctx: AudioContext }>();
  let worker: Worker | undefined, serial = 0;
  function shutdown() {
    const active = worker;
    worker = undefined;
    for (const { phrase } of jobs.values()) cache.set(phrase, 'fallback');
    jobs.clear();
    active?.terminate();
  }
  function launch() {
    const thread = createWorker();
    thread.onerror = event => {
      event.preventDefault();
      if (worker === thread) shutdown();
    };
    thread.onmessageerror = () => { if (worker === thread) shutdown(); };
    thread.onmessage = ({ data: { id, samples } }: MessageEvent<RenderReply>) => {
      const job = jobs.get(id);
      if (!job) return;
      jobs.delete(id);
      try {
        if (!samples) throw new Error('Unavailable phrase');
        const buffer = job.ctx.createBuffer(1, samples.length, sampleRate);
        buffer.copyToChannel(samples, 0);
        cache.set(job.phrase, buffer);
      } catch { cache.set(job.phrase, 'fallback'); }
    };
    return thread;
  }
  return {
    prepare(phrase: Arrangement, ctx: AudioContext) {
      if (!phrase.rendered.length) return;
      const state = cache.get(phrase);
      if (state) return state;
      const id = ++serial;
      try {
        worker ??= launch();
        jobs.set(id, { phrase, ctx });
        cache.set(phrase, 'pending');
        worker.postMessage({ id, notes: phrase.rendered } satisfies RenderRequest);
        return 'pending' as const;
      } catch {
        jobs.delete(id); cache.set(phrase, 'fallback');
        return 'fallback' as const;
      }
    },
    retry() { for (const [phrase, state] of cache) if (state === 'fallback') cache.delete(phrase); },
    release(phrases: Arrangement[]) {
      for (const phrase of phrases) cache.delete(phrase);
      for (const [id, job] of jobs) if (phrases.includes(job.phrase)) jobs.delete(id);
    },
    dispose() { try { shutdown(); } finally { cache.clear(); } },
  };
}
