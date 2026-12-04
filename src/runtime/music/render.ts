import { sampleRate, type RenderedNote } from './arrangement.ts';
import { renderPiano } from './piano.ts';
import type { createOrchestra } from './orchestra.ts';

type Orchestra = Awaited<ReturnType<typeof createOrchestra>>;
async function loadOrchestra() {
  const [{ createOrchestra }, response] = await Promise.all([import('./orchestra.ts'), fetch('/music/generaluser-ensemble.sf3')]);
  if (!response.ok) throw new Error('Orchestral sound bank unavailable');
  return createOrchestra(await response.arrayBuffer());
}

export function createPhraseRenderer(load = loadOrchestra) {
  let orchestra: Orchestra | undefined;
  return async (notes: RenderedNote[]) => {
    const end = Math.max(...notes.map(n => n.at + n.length));
    const samples = new Float32Array(Math.ceil((end + 1) * sampleRate));
    if (notes.some(n => n.instrument !== 'piano')) {
      orchestra ??= await load();
      orchestra(notes, samples);
    }
    const keys = new Map<string, Float32Array>();
    for (const note of notes) {
      if (note.instrument !== 'piano') continue;
      const key = [note.pitch, note.velocity, note.bass, Math.round(note.length * sampleRate), note.repeat, note.short].join('/');
      let keySamples = keys.get(key);
      if (!keySamples) {
        keySamples = renderPiano(note, sampleRate, note.repeat, note.short);
        keys.set(key, keySamples);
      }
      const start = Math.round(note.at * sampleRate);
      for (let i = 0; i < keySamples.length; i++) samples[start + i] += keySamples[i];
    }
    return samples;
  };
}
