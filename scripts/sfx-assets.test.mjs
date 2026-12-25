import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { samples } from '../src/runtime/audio.ts';
import { isMonoOpus, sha256 } from './opus.mjs';

test('published effects are mono Ogg Opus clips bound to their WAV masters, without extra files', async () => {
  const dir = new URL('../src/runtime/sfx/', import.meta.url);
  assert.deepEqual((await readdir(dir)).sort(), samples.map(id => id + '.ogg').sort());
  for (const id of samples) {
    const master = await readFile(new URL(`../sfx-masters/${id}.wav`, import.meta.url));
    const opus = await readFile(new URL(id + '.ogg', dir));
    assert.ok(isMonoOpus(opus, sha256(master)), id);
    // Opus stores the end time and pre-skip in 48 kHz samples, including for 24 kHz masters.
    const end = opus.lastIndexOf('OggS');
    assert.ok(end > 47 && (opus[end + 5] & 4), id);
    assert.equal(Number(opus.readBigUInt64LE(end + 6)) - opus.readUInt16LE(38), master.length - 44, id);
  }
});
