import { expect, test } from '@playwright/test';
import { createFishing, showStart, steps } from '../../src/missions/sea-fishing/domain/fishing.ts';
import { fireControls } from './fire-controls.mjs';
import { gesture } from './gesture.mjs';

for (const layout of [0, 1]) {
  test(`sea fishing ${layout}: reel twice, lift a school, pull the pot, tow and deliver four baskets`, async ({ page }, info) => {
    test.setTimeout(210_000);
    const touch = !!info.project.use.hasTouch, errors = [];
    if (touch) await page.setViewportSize({ width: 390, height: 844 });
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(s => {
      const key = 'town-crew:play:v1:sea-fishing';
      if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(s));
    }, createFishing('intro', { layout, pair: 1 }));
    await page.goto('/#sea-fishing');
    const { wait, down, move, cancel, up } = await fireControls(page, touch);
    const app = page.locator('#app'), music = page.locator('.music-toggle');
    const hint = async () => gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
    for (const phase of steps) {
      await wait(phase);
      let { from, to } = await hint();
      if (phase === 'cast') {
        await expect(page.locator('.fishing-goal:not([hidden])')).toHaveCount(2);
        const box = await page.locator(`.fishing-goal[data-goal="${layout}"]`).boundingBox();
        to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }
      if (['lift', 'pull', 'tow', 'dock'].includes(phase)) {
        await down(from);
        await move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
        await expect.poll(async () => Number(await app.getAttribute('data-travel'))).toBeGreaterThan(0.12);
        await cancel();
        await wait(phase);
        const saved = await app.getAttribute('data-travel');
        await page.reload();
        await wait(phase);
        await expect(app).toHaveAttribute('data-travel', saved);
        // Reload may suspend playback until the next input.
        await page.locator('.voice-replay').click();
        await expect(music).toHaveAttribute('data-tune', phase === 'dock' ? 'barcarolle' : 'die-forelle');
        ({ from, to } = await hint());
      }
      await down(from);
      await move(to);
      if (phase === 'pot') await wait('pull'); // dwell, then hand off without releasing first
      await up();
    }
    await wait('complete');
    await expect(page.locator('.mission-steps [data-state="done"]')).toHaveCount(4);
    await expect(page.locator('.progress')).toHaveAttribute('aria-valuenow', '100');
    const watchTime = () => page.evaluate(() =>
      JSON.parse(sessionStorage.getItem('town-crew:play:v1:sea-fishing')).elapsed);
    await expect.poll(watchTime, { timeout: 10000 }).toBeGreaterThan(showStart + 1);
    const before = await watchTime();
    await page.reload();
    await wait('complete');
    await expect(page.locator('.finish-restart')).toBeVisible();
    await expect.poll(watchTime).toBeGreaterThanOrEqual(before);
    await page.locator('.voice-replay').click();
    await expect(music).toHaveAttribute('data-tune', 'barcarolle');
    await page.locator('.finish-restart').click();
    await wait('sail');
    await expect(app).toHaveAttribute('data-layout', String(1 - layout));
    await expect(app).not.toHaveAttribute('data-pair', '1');
    await expect(music).toHaveAttribute('data-tune', 'die-forelle');
    await page.locator('.home').click();
    await expect(page.locator('.mission-card.sea-fishing .completed-mark')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
