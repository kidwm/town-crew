import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const sha256 = value => createHash('sha256').update(value).digest('hex');

// Both authoring pipelines accept 24 kHz mono masters. Playback never needs FFmpeg.
export function encodeMonoOpus(wav, kbps) {
  const hash = sha256(wav);
  const encoded = spawnSync('ffmpeg', [
    '-v', 'error', '-nostdin', '-i', 'pipe:0', '-map', '0:a:0', '-map_metadata', '-1',
    '-ac', '1', '-ar', '24000', '-c:a', 'libopus', '-b:a', kbps + 'k', '-vbr', 'on', '-application', 'audio',
    '-frame_duration', '20', '-flags:a', '+bitexact', '-fflags', '+bitexact',
    '-metadata:s:a:0', `MASTER_SHA256=${hash}`, '-f', 'ogg', 'pipe:1',
  ], { input: wav, maxBuffer: 8 * 1024 * 1024 });
  if (encoded.status !== 0) throw new Error(encoded.error?.message ?? encoded.stderr.toString());
  if (!isMonoOpus(encoded.stdout, hash)) throw new Error('Encoder produced invalid Ogg Opus');
  return encoded.stdout;
}

// The encoder writes OpusHead and OpusTags on separate Ogg pages. Read the
// length-delimited comments so an unrelated hash in the audio cannot match.
export function isMonoOpus(bytes, masterHash) {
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
