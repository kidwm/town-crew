import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { releaseVoiceLines, voiceRegistry } from './voice-registry.mjs';
import { clearPublishedCue } from './voice-encoding.mjs';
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

test('completed missions including the farm cannot defer missing narration', async () => {
  for (const entry of voiceRegistry.filter(entry => entry.mission !== 'sea-fishing')) {
    const manifest = JSON.parse(await readFile(new URL(`../${entry.manifestPath}`, import.meta.url), 'utf8'));
    assert.equal(Object.hasOwn(manifest, 'pending'), false, entry.mission);
    assert.deepEqual(Object.keys(manifest.clips).sort(), Object.keys(entry.lines).sort(), entry.mission);
    const missing = { pending: Object.keys(entry.lines), clips: {} };
    assert.equal(releaseVoiceLines(entry, missing), entry.lines, entry.mission);
  }
});

test('release checks validate each fishing clip as it arrives', async () => {
  const sea = { mission: 'sea-fishing', lines: { parked: '停好了！', haul: '拖回船尾' } };
  const manifest = { version: 2, pending: ['haul'], clips: {} };
  const lines = releaseVoiceLines(sea, manifest);
  assert.deepEqual(lines, { parked: '停好了！' });
  assert.match((await checkVoiceAssets('.', manifest, lines)).join(), /missing: parked/);
  assert.match((await checkVoiceAssets('.', manifest, sea.lines)).join(), /missing: haul, parked/);
  manifest.clips.haul = { file: 'invalid.ogg' };
  const recorded = releaseVoiceLines(sea, manifest);
  assert.deepEqual(recorded, sea.lines);
  assert.match((await checkVoiceAssets('.', manifest, recorded, () => '', sea.mission)).join(), /haul: invalid Ogg/);
  assert.equal(releaseVoiceLines(sea, { clips: {} }), sea.lines);
});

test('fishing only defers the 19 original missing lines until each recording is published', async () => {
  const sea = voiceRegistry.find(entry => entry.mission === 'sea-fishing');
  const manifest = JSON.parse(await readFile(new URL(`../${sea.manifestPath}`, import.meta.url), 'utf8'));
  const allowed = new Set([
    'intro', 'sail', 'cast', 'reel', 'again', 'choose', 'lower', 'lift', 'reef', 'pot',
    'pull', 'set', 'tow', 'haul', 'dock', 'fish', 'net', 'crab', 'complete',
  ]);
  for (const id of manifest.pending ?? []) {
    assert.ok(allowed.delete(id) && Object.hasOwn(sea.lines, id));
    assert.ok(!Object.hasOwn(manifest.clips, id));
  }
  const entry = { ...sea, lines: { parked: '停好了！', tow: '拖網', extra: '新台詞' } };
  const partial = { pending: ['parked', 'tow', 'extra'], clips: {} };
  assert.deepEqual(releaseVoiceLines(entry, partial), { parked: '停好了！', extra: '新台詞' });
  partial.clips.tow = { file: 'invalid.ogg' };
  assert.deepEqual(releaseVoiceLines(entry, partial), entry.lines);
  const publishing = { pending: ['sail', 'tow'], clips: { tow: {} } };
  clearPublishedCue(sea.mission, publishing, 'sail');
  assert.deepEqual(publishing.pending, ['sail', 'tow']);
  clearPublishedCue(sea.mission, publishing, 'tow');
  assert.deepEqual(publishing.pending, ['sail']);
  publishing.clips.sail = {};
  clearPublishedCue(sea.mission, publishing, 'sail');
  assert.equal(Object.hasOwn(publishing, 'pending'), false);
  assert.equal(releaseVoiceLines(entry, publishing), entry.lines);
});
