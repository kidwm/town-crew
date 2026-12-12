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

test('only the original unrecorded farm cues may be deferred, never a published clip', async () => {
  const allowed = new Set([
    'again', 'both', 'carry', 'complete', 'dispatch', 'filled', 'harvested', 'haul',
    'last', 'lifted', 'loaded', 'pick', 'placed', 'rolled', 'straw',
  ]);
  const farm = voiceRegistry.find(entry => entry.mission === 'farm-harvest');
  const manifest = JSON.parse(await readFile(new URL(`../${farm.manifestPath}`, import.meta.url), 'utf8'));
  for (const id of manifest.pending ?? []) {
    assert.ok(allowed.delete(id) && Object.hasOwn(farm.lines, id), `unexpected pending cue: ${id}`);
    assert.ok(!Object.hasOwn(manifest.clips, id), `remove published cue from pending: ${id}`);
  }
});

test('release checks keep other missions strict and validate each farm clip as it arrives', async () => {
  const farm = { mission: 'farm-harvest', lines: { intro: '開始', haul: '出發' } };
  const manifest = { version: 2, pending: ['haul'], clips: {} };
  const lines = releaseVoiceLines(farm, manifest);
  assert.deepEqual(lines, { intro: '開始' });
  assert.match((await checkVoiceAssets('.', manifest, lines)).join(), /missing: intro/);
  assert.match((await checkVoiceAssets('.', manifest, farm.lines)).join(), /missing: haul, intro/);
  for (const entry of voiceRegistry.filter(entry => entry.mission !== farm.mission && entry.mission !== 'sea-fishing')) {
    assert.equal(releaseVoiceLines({ ...entry, lines: farm.lines }, manifest), farm.lines);
  }
  manifest.clips.haul = { file: 'invalid.ogg' };
  const recorded = releaseVoiceLines(farm, manifest);
  assert.deepEqual(recorded, farm.lines);
  assert.match((await checkVoiceAssets('.', manifest, recorded, () => '', farm.mission)).join(), /haul: invalid Ogg/);
  assert.equal(releaseVoiceLines(farm, { clips: {} }), farm.lines);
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
