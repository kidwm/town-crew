import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkVoiceAssets, sha256 } from './voice-assets.mjs';
import { releaseVoiceLines, voiceRegistry } from './voice-registry.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
const strict = process.argv.includes('--strict');
const started = performance.now();
try {
  const errors = [], published = new Set(); let count = 0;
  for (const entry of voiceRegistry) {
    const manifest = JSON.parse(await readFile(new URL(`../${entry.manifestPath}`, import.meta.url), 'utf8'));
    for (const clip of Object.values(manifest.clips)) published.add(clip.file);
    count += Object.keys(manifest.clips).length;
    const lines = strict ? entry.lines : releaseVoiceLines(entry, manifest);
    const pending = Object.keys(entry.lines).filter(id => !Object.hasOwn(lines, id));
    if (pending.length) console.warn(`${entry.mission} 待補錄 ${pending.length} 句（暫不阻擋建置）：${pending.join(', ')}`);
    errors.push(...(await checkVoiceAssets(root, manifest, lines, id => sha256(JSON.stringify(entry.source(id))), entry.mission)).map(error => `${entry.mission}: ${error}`));
  }
  for (const name of await readdir(new URL('../public/voice/', import.meta.url), { recursive: true, withFileTypes: true })) {
    if (!name.isFile()) continue;
    const path = relative(resolve(root, 'public'), resolve(name.parentPath, name.name)).split(sep).join('/');
    if (!published.has(path)) errors.push(`Unregistered public voice asset: ${path}`);
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log(`Voice assets: ${voiceRegistry.length} 關、${count} 台詞／設定／WAV 母檔／Ogg Opus 發布檔／轉錄紀錄核對通過 (${Math.round(performance.now() - started)} ms, offline)`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
