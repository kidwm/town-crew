import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { voiceRegistry } from './voice-registry.mjs';
import { checkVoiceAssets } from './voice-assets.mjs';
import { mountMenu } from '../src/app/menu.ts';

test('every playable menu mission must register its narration manifest in offline CI', () => {
  const app = { innerHTML: '', querySelectorAll: () => [] };
  const dispose = mountMenu(app, () => {});
  const ids = [...app.innerHTML.matchAll(/data-mission="([^"]+)"/g)].map(m => m[1]).sort();
  assert.ok(ids.length > 0);
  assert.deepEqual(voiceRegistry.map(e => e.mission).sort(), ids);
  for (const entry of voiceRegistry) {
    for (const id of Object.keys(entry.lines)) {
      const source = entry.source(id);
      assert.equal(source.text, entry.lines[id]);
      assert.ok(source.cues.length, `${entry.mission}/${id} has no registered cue`);
    }
  }
  dispose();
});

test('every mission must publish its complete script', async () => {
  for (const entry of voiceRegistry) {
    const manifest = JSON.parse(await readFile(new URL(`../${entry.manifestPath}`, import.meta.url), 'utf8'));
    assert.equal(Object.hasOwn(manifest, 'pending'), false, entry.mission);
    assert.deepEqual(Object.keys(manifest.clips).sort(), Object.keys(entry.lines).sort(), entry.mission);
  }
});

test('pending cannot hide a missing or invalid recording', async () => {
  const lines = { haul: '把鼓鼓的網袋拖回船尾。' };
  const manifest = { version: 2, pending: ['haul'], clips: {} };
  const check = () => checkVoiceAssets('.', manifest, lines, () => '', 'sea-fishing');
  const errors = await check();
  assert.match(errors.join(), /pending/);
  assert.match(errors.join(), /missing: haul/);
  manifest.clips.haul = { file: 'invalid.ogg' };
  assert.match((await check()).join(), /haul: invalid Ogg/);
});

test('a batch transcript must point to its own WAV in the original audio order', async () => {
  const sea = voiceRegistry.find(entry => entry.mission === 'sea-fishing');
  const { clips } = JSON.parse(await readFile(new URL(`../${sea.manifestPath}`, import.meta.url), 'utf8'));
  const { pot, haul } = clips;
  const batch = { position: 1, audioHashes: [pot.audioHash, haul.audioHash], responseHash: 'a'.repeat(64) };
  const clip = { ...pot, review: { ...pot.review, batch } };
  const check = () => checkVoiceAssets(fileURLToPath(new URL('../', import.meta.url)),
    { version: 2, clips: { pot: clip } }, { pot: sea.lines.pot }, () => pot.sourceHash, sea.mission);
  assert.deepEqual(await check(), []);
  batch.position = 2;
  assert.match((await check()).join(), /批次轉錄/);
});
