import { sampleRate, type RenderedNote } from './arrangement.ts';
import { renderMallet } from './mallets.ts';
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
    const sampled = notes.filter(n => n.instrument === 'strings' || n.instrument === 'horn');
    if (sampled.length) {
      orchestra ??= await load();
      orchestra(sampled, samples);
    }
    const keys = new Map<string, Float32Array>();
    for (const note of notes) {
      if (note.instrument === 'strings' || note.instrument === 'horn') continue;
      const key = [note.instrument, note.pitch, note.velocity, note.bass, Math.round(note.length * sampleRate), note.repeat, note.short].join('/');
      let keySamples = keys.get(key);
      if (!keySamples) {
        keySamples = note.instrument === 'piano'
          ? renderPiano(note, sampleRate, note.repeat, note.short)
          : renderMallet(note, note.instrument);
        keys.set(key, keySamples);
      }
      const start = Math.round(note.at * sampleRate);
      for (let i = 0; i < keySamples.length; i++) samples[start + i] += keySamples[i];
    }
    return samples;
  };
}
