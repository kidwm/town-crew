import { readFileSync } from 'node:fs';
import { gesture } from './gesture.mjs';
import { test, expect } from '@playwright/test';

// Registered narrated missions must pass the offline asset gate before browser CI.
const fishing = JSON.parse(readFileSync(new URL('../../src/missions/sea-fishing/voice-assets.json', import.meta.url), 'utf8'));
const missions = ['road-repair', 'house-build', 'traffic-rescue', 'port-cargo', 'mountain-clearance', 'passenger-transfer', 'police-patrol', 'rail-transfer', 'sanitation', 'farm-harvest', 'sea-fishing'];
for (const mission of missions) test(`${mission}: narration replays, shares mute, and releases on navigation`, async ({ page }, info) => {
  if (info.project.use.hasTouch) await page.setViewportSize({ width: 390, height: 844 });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.__voiceMedia = [];
    window.Audio = function (...args) { const media = new NativeAudio(...args); window.__voiceMedia.push(media); return media; };
  });
  await page.goto(`/#${mission}`);
  if (mission === 'sea-fishing') await expect(page.locator('#app')).toHaveAttribute('data-phase', 'sail');
  const pending = mission === 'sea-fishing' && fishing.pending?.includes('sail');
  const replay = page.getByRole('button', { name: '再聽一次提示' });
  if (pending && fishing.clips.intro) {
    await replay.click();
    await expect(page.locator('.house-instruction')).toContainText('釣魚小艇');
  }
  await replay.click();
  await expect(replay).toHaveAttribute('data-status', pending ? 'unavailable' : 'playing');
  expect(await page.evaluate(() => window.__voiceMedia.length)).toBe(1);
  await page.getByRole('button', { name: '關閉音效', exact: true }).click();
  await expect(replay).toHaveAttribute('data-status', 'muted');
  expect(await page.evaluate(() => window.__voiceMedia.every(media => media.paused))).toBe(true);
  // Wait for the first operation; muting during an intro discards that announcement.
  await expect(page.locator('#app')).not.toHaveAttribute('data-phase', /^(intro|collision|entrance)$/);
  await replay.click();
  await expect(replay).toHaveAttribute('data-status', pending ? 'unavailable' : 'playing');
  if (mission === 'sea-fishing') {
    const { from, to } = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y);
    await page.mouse.up();
    await expect(page.locator('#app')).toHaveAttribute('data-phase', 'cast');
    await expect(replay).toHaveAttribute('data-status', 'playing');
    expect(await page.evaluate(() => window.__voiceMedia[0].src)).toContain(fishing.clips.parked.file);
  }
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await expect(page.locator('.mission-card')).toHaveCount(12);
  expect(await page.evaluate(() => window.__voiceMedia.every(media => media.paused && !media.getAttribute('src')))).toBe(true);
  expect(errors).toEqual([]);
});
