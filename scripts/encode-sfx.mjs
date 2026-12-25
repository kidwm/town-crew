// Offline authoring. Keep PCM masters out of the browser bundle.
import { readFile, writeFile } from 'node:fs/promises';
import { samples } from '../src/runtime/audio.ts';
import { encodeMonoOpus } from './opus.mjs';

const ids = process.argv.slice(2);
for (const id of ids) if (!samples.includes(id)) throw new Error('Unknown sound effect: ' + id);
for (const clip of ids.length ? ids : samples) {
  const wav = await readFile(new URL(`../sfx-masters/${clip}.wav`, import.meta.url));
  const opus = encodeMonoOpus(wav, 64);
  await writeFile(new URL(`../src/runtime/sfx/${clip}.ogg`, import.meta.url), opus);
  console.log(`${clip}: ${wav.length} → ${opus.length} bytes`);
}
