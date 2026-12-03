// Offline authoring: encode approved masters without TTS, ASR or API keys.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { masterFile } from './voice-assets.mjs';
import { publishVoiceClip, requireEncoder } from './voice-encoding.mjs';
import { voiceRegistry } from './voice-registry.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const [mission = 'all', ...ids] = process.argv.slice(2);
const entries = voiceRegistry.filter(entry => mission === 'all' || entry.mission === mission);
if (!entries.length || (mission === 'all' && ids.length) || ids.some(id => !Object.hasOwn(entries[0].lines, id))) {
  throw new Error('Usage: npm run voice:encode -- <all|mission> [ids]');
}
requireEncoder();
for (const entry of entries) {
  const manifest = JSON.parse(await readFile(resolve(root, entry.manifestPath), 'utf8'));
  const chosen = ids.length ? ids : Object.keys(manifest.clips);
  for (const id of chosen) {
    const clip = manifest.clips[id];
    if (!clip || !Object.hasOwn(entry.lines, id)) throw new Error(`Missing approved line: ${entry.mission}/${id}`);
    const wav = await readFile(resolve(root, masterFile(entry.mission, id, clip.audioHash)));
    await publishVoiceClip(root, entry, id, clip, clip, wav);
  }
  console.log(`${entry.mission}: encoded ${chosen.length} verified masters`);
}
