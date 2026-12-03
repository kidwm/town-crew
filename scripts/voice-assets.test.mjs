import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkVoiceAssets, masterFile, opusFile, sha256 } from './voice-assets.mjs';

for (const mission of ['fire-rescue', 'road-repair']) test(`${mission}: offline CI verifies master, published Opus, provenance and independent review`, async t => {
  const root = await mkdtemp(join(tmpdir(), 'voice-assets-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const manifest = JSON.parse(await readFile(new URL(`../src/missions/${mission}/voice-assets.json`, import.meta.url), 'utf8'));
  const original = manifest.clips.intro;
  const source = original.sourceHash, text = original.review.transcript;
  const clip = { ...original, textHash: sha256(text) };
  const wavPath = masterFile(mission, 'intro', clip.audioHash);
  const wav = await readFile(new URL(`../${wavPath}`, import.meta.url));
  const ogg = await readFile(new URL(`../public/${clip.file}`, import.meta.url));
  const master = join(root, wavPath), delivery = join(root, 'public', clip.file);
  for (const path of [master, delivery]) await mkdir(dirname(path), { recursive: true });
  await writeFile(master, wav);
  await writeFile(delivery, ogg);

  const check = (record = clip, line = text, config = source) =>
    checkVoiceAssets(root, { version: 2, clips: { intro: record } }, { intro: line }, () => config, mission);
  assert.deepEqual(await check(), []);
  assert.match((await check(clip, text + '回家。')).join(), /台詞已變更/);
  assert.match((await check(clip, text, 'changed')).join(), /配音設定/);
  assert.match((await checkVoiceAssets(root, { version: 2, clips: {} }, { intro: text }, () => source, mission)).join(), /Missing/);
  assert.match((await check({ ...clip, file: 'voice/another-mission/foo.ogg' })).join(), /invalid Ogg path/);
  assert.match((await check({ ...clip, review: { ...clip.review, referenceTextSupplied: true } })).join(), /轉錄核對/);
  assert.match((await check({ ...clip, review: { ...clip.review, audioHash: clip.opusHash } })).join(), /轉錄核對/);

  const changed = Buffer.from(wav); changed[100] ^= 1;
  await writeFile(master, changed);
  assert.match((await check()).join(), /WAV 母檔雜湊/);
  await rm(master);
  assert.match((await check()).join(), /找不到 WAV 母檔/);
  await writeFile(master, wav);
  const damaged = Buffer.from(ogg); damaged[damaged.length - 1] ^= 1;
  await writeFile(delivery, damaged);
  assert.match((await check()).join(), /Ogg 發布檔雜湊/);
  await rm(delivery);
  assert.match((await check()).join(), /找不到 Ogg 發布檔/);

  // A valid Ogg from another line still fails even with its own correct hash and filename.
  const other = Object.values(manifest.clips).find(c => c.audioHash !== clip.audioHash);
  const wrongFile = opusFile(mission, 'intro', other.opusHash);
  await writeFile(join(root, 'public', wrongFile), await readFile(new URL(`../public/${other.file}`, import.meta.url)));
  assert.match((await check({ ...clip, opusHash: other.opusHash, file: wrongFile })).join(), /MASTER_SHA256/);
  const disguised = opusFile(mission, 'intro', clip.audioHash);
  await writeFile(join(root, 'public', disguised), wav);
  assert.match((await check({ ...clip, opusHash: clip.audioHash, file: disguised })).join(), /invalid Ogg Opus/);
});
