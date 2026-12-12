import { spawnSync } from 'node:child_process';
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { isVoiceOpus, masterErrors, masterFile, opusFile, sha256 } from './voice-assets.mjs';

export function requireEncoder() {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  if (result.status !== 0 || !/\blibopus\b/.test(result.stdout)) throw new Error('Voice authoring requires ffmpeg with the libopus encoder on PATH.');
}

async function replaceFile(path, bytes) {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + '.tmp';
  try {
    await writeFile(temp, bytes);
    await rename(temp, path);
  } finally { await rm(temp, { force: true }); }
}

export function clearPublishedCue(mission, manifest, id) {
  if (!manifest.pending || !['farm-harvest', 'sea-fishing'].includes(mission) || !Object.hasOwn(manifest.clips, id)) return;
  manifest.pending = manifest.pending.filter(pendingId => pendingId !== id);
  if (!manifest.pending.length) delete manifest.pending;
}

export async function publishVoiceClip(root, entry, id, previous, clip, wav) {
  const errors = masterErrors(clip, wav, entry.lines[id], sha256(JSON.stringify(entry.source(id))));
  if (errors.length) throw new Error(errors.join(', '));
  const encoded = spawnSync('ffmpeg', [
    '-v', 'error', '-nostdin', '-i', 'pipe:0', '-map', '0:a:0', '-map_metadata', '-1',
    '-ac', '1', '-ar', '24000', '-c:a', 'libopus', '-b:a', '32k', '-vbr', 'on', '-application', 'audio',
    '-frame_duration', '20', '-flags:a', '+bitexact', '-fflags', '+bitexact',
    '-metadata:s:a:0', `MASTER_SHA256=${clip.audioHash}`, '-f', 'ogg', 'pipe:1',
  ], { input: wav, maxBuffer: 8 * 1024 * 1024 });
  if (encoded.status !== 0) throw new Error(encoded.error?.message ?? encoded.stderr.toString());
  if (!isVoiceOpus(encoded.stdout, clip.audioHash)) throw new Error('Encoder produced invalid Ogg Opus');
  const opusHash = sha256(encoded.stdout);
  const file = opusFile(entry.mission, id, opusHash);
  const path = resolve(root, entry.manifestPath);
  // Serialize the read/modify/write across authoring processes. Publish the manifest last.
  const lock = await open(path + '.lock', 'wx');
  try {
    let manifest;
    try { manifest = JSON.parse(await readFile(path, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; manifest = { version: 2, clips: {} }; }
    if (manifest.version !== 2 || JSON.stringify(manifest.clips[id]) !== JSON.stringify(previous)) throw new Error('Voice manifest changed; reload before retrying.');
    await replaceFile(resolve(root, masterFile(entry.mission, id, clip.audioHash)), wav);
    await replaceFile(resolve(root, 'public', file), encoded.stdout);
    manifest.clips[id] = { ...clip, file, opusHash };
    clearPublishedCue(entry.mission, manifest, id);
    await replaceFile(path, JSON.stringify(manifest, null, 2) + '\n');
    if (previous?.opusHash && previous.file !== file && previous.file === opusFile(entry.mission, id, previous.opusHash)) {
      await rm(resolve(root, 'public', previous.file), { force: true });
    }
    return manifest.clips[id];
  } finally {
    await lock.close();
    await rm(path + '.lock');
  }
}
