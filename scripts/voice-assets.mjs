import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fireLines, fireVoiceSource } from '../src/missions/fire-rescue/domain/narration.ts';

export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const spokenWords = value => value.normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');
export const voiceSourceHash = id => sha256(JSON.stringify(fireVoiceSource(id)));
export const manifestPath = 'src/missions/fire-rescue/voice-assets.json';
const isHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function hashPrefix(hash) {
  if (!isHash(hash)) throw new Error('Invalid SHA-256 digest');
  return hash.slice(0, 12);
}
export const masterFile = (mission, id, hash) => `voice-masters/${mission}/${id}.${hashPrefix(hash)}.wav`;
export const opusFile = (mission, id, hash) => `voice/${mission}/${id}.${hashPrefix(hash)}.ogg`;

export function masterErrors(clip, bytes, text, sourceHash) {
  const errors = [];
  if (clip.textHash !== sha256(text)) errors.push('台詞已變更，請重錄並核對');
  if (clip.sourceHash !== sourceHash) errors.push('配音設定或提示對應已變更，請重新核對');
  if (!bytes) errors.push('找不到 WAV 母檔');
  else {
    if (bytes.length < 1000 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') errors.push('invalid WAV');
    if (sha256(bytes) !== clip.audioHash) errors.push('WAV 母檔雜湊不符');
  }
  const review = clip.review;
  if (!review || review.method !== 'independent-asr' || review.referenceTextSupplied !== false || !review.model || !review.reviewedAt
    || review.audioHash !== clip.audioHash || review.sourceHash !== clip.sourceHash
    || spokenWords(review.transcript ?? '') !== spokenWords(text)) errors.push('缺少與目前台詞、設定及母檔綁定的轉錄核對');
  return errors;
}

// The encoder writes OpusHead and OpusTags on separate Ogg pages. Read the
// length-delimited comments so an unrelated hash in the audio cannot match.
export function isVoiceOpus(bytes, masterHash) {
  if (bytes.toString('ascii', 0, 6) !== 'OggS\x00\x02' || bytes[26] !== 1 || bytes[27] !== 19
    || bytes.toString('ascii', 28, 36) !== 'OpusHead' || bytes[36] !== 1 || bytes[37] !== 1) return false;
  const secondPage = 47;
  if (bytes.toString('ascii', secondPage, secondPage + 4) !== 'OggS') return false;
  const lacing = bytes.subarray(secondPage + 27, secondPage + 27 + bytes[secondPage + 26]);
  const start = secondPage + 27 + lacing.length;
  const tags = bytes.subarray(start, start + lacing.reduce((sum, size) => sum + size, 0));
  if (tags.length < 16 || tags.toString('ascii', 0, 8) !== 'OpusTags') return false;
  let offset = 12 + tags.readUInt32LE(8);
  if (offset + 4 > tags.length) return false;
  const count = tags.readUInt32LE(offset);
  offset += 4;
  for (let index = 0; index < count && offset + 4 <= tags.length; index++) {
    const end = offset + 4 + tags.readUInt32LE(offset);
    if (end > tags.length) return false;
    if (tags.toString('utf8', offset + 4, end) === `MASTER_SHA256=${masterHash}`) return true;
    offset = end;
  }
  return false;
}

export async function checkVoiceAssets(root, manifest, lines = fireLines, sourceHash = voiceSourceHash, mission = 'fire-rescue') {
  const errors = [];
  if (manifest.version !== 2) errors.push('Unsupported voice manifest version');
  const ids = Object.keys(lines).sort();
  const actual = Object.keys(manifest.clips ?? {}).sort();
  if (JSON.stringify(actual) !== JSON.stringify(ids)) errors.push(`Missing or unexpected voice IDs (missing: ${ids.filter(id => !actual.includes(id)).join(', ') || 'none'}; unexpected: ${actual.filter(id => !ids.includes(id)).join(', ') || 'none'})`);
  for (const id of ids) {
    const clip = manifest.clips?.[id];
    if (!clip) continue;
    const master = isHash(clip.audioHash) ? await readFile(resolve(root, masterFile(mission, id, clip.audioHash))).catch(() => null) : null;
    for (const message of masterErrors(clip, master, lines[id], sourceHash(id))) errors.push(`${id}: ${message}`);
    if (!isHash(clip.opusHash) || clip.file !== opusFile(mission, id, clip.opusHash)) {
      errors.push(`${id}: invalid Ogg path or filename hash`);
      continue;
    }
    const opus = await readFile(resolve(root, 'public', clip.file)).catch(() => null);
    if (!opus) errors.push(`${id}: 找不到 Ogg 發布檔`);
    else {
      if (sha256(opus) !== clip.opusHash) errors.push(`${id}: Ogg 發布檔雜湊不符`);
      if (!isVoiceOpus(opus, clip.audioHash)) errors.push(`${id}: invalid Ogg Opus or mismatched MASTER_SHA256`);
    }
  }
  return errors;
}
