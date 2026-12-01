import assert from 'node:assert/strict';
import test from 'node:test';
import { voiceRegistry } from './voice-registry.mjs';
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
