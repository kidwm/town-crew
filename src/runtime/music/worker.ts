import { createPhraseRenderer } from './render.ts';
import type { RenderedNote } from './arrangement.ts';

export interface RenderRequest { id: number; notes: RenderedNote[] }
export interface RenderReply { id: number; samples?: Float32Array<ArrayBuffer> }
const render = createPhraseRenderer();
let queue = Promise.resolve();
self.onmessage = ({ data: { id, notes } }: MessageEvent<RenderRequest>) => {
  queue = queue.then(async () => {
    try {
      const samples = await render(notes);
      self.postMessage({ id, samples } satisfies RenderReply, { transfer: [samples.buffer] });
    } catch {
      self.postMessage({ id } satisfies RenderReply);
    }
  });
};
