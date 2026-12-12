import { expect, test } from '@playwright/test';
import { createFarm, steps } from '../../src/missions/farm-harvest/domain/farm.ts';
import { fireControls } from './fire-controls.mjs';
import { gesture } from './gesture.mjs';

for (const layout of [0, 1]) {
  test(`farm ${layout}: choose rows, cut rice, load grain, roll, clamp and deliver two bales`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const touch = !!info.project.use.hasTouch, errors = [];
    if (touch) {
      await page.setViewportSize({ width: 390, height: 844 });
    }
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((s) => {
      const key = 'town-crew:play:v1:farm-harvest';
      if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(s));
    }, createFarm('intro', { layout, pet: layout ? 'cat' : 'dog' }));
    await page.goto('/#farm-harvest');
    const { wait, down, move, cancel, up } = await fireControls(page, touch);
    const app = page.locator('#app'), music = page.locator('.music-toggle');
    const hinted = async () => gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
    const choice = { choose: layout ? 'far' : 'near', straw: layout ? 'near' : 'far', pick: layout ? 'far' : 'near' };
    for (const phase of steps) {
      await wait(phase);
      let { from, to } = await hinted();
      if (choice[phase]) {
        await expect(page.locator('.farm-goal:not([hidden])')).toHaveCount(2);
        const box = await page.locator(`.farm-goal[data-row="${choice[phase]}"]`).boundingBox();
        to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }
      if (phase === 'haul') {
        await down(from);
        await up();
        await wait(phase);
        await expect(music).toHaveAttribute('data-tune', 'happy-farmer');
      }
      if (['cut', 'gate', 'carry', 'haul'].includes(phase)) {
        await down(from);
        await move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
        await expect.poll(async () => Number(await app.getAttribute('data-travel'))).toBeGreaterThan(0.12);
        await cancel();
        await wait(phase);
        const saved = await app.getAttribute('data-travel');
        if (phase === 'haul') await expect(music).toHaveAttribute('data-tune', 'country-dance');
        await page.reload();
        await wait(phase);
        await expect(app).toHaveAttribute('data-travel', saved);
        ({ from, to } = await hinted());
      }
      await down(from);
      await move(to);
      await up();
    }
    await wait('complete');
    await expect(music).toHaveAttribute('data-tune', 'country-dance');
    await expect(page.locator('.mission-steps [data-state="done"]')).toHaveCount(5);
    await expect(page.locator('.finish-actions')).toBeVisible();
    await expect(page.locator('.farm-recap')).toHaveCount(0);
    await page.reload();
    await wait('complete');
    await page.locator('.finish-restart').click();
    await wait('choose');
    await expect(app).toHaveAttribute('data-layout', String(1 - layout));
    await expect(music).toHaveAttribute('data-tune', 'happy-farmer');
    await page.locator('.home').click();
    await expect(page.locator('.mission-card.farm-harvest .completed-mark')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
