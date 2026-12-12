import { test, expect } from '@playwright/test';
import { utimes } from 'node:fs/promises';
import { fireControls } from './fire-controls.mjs';
import { withPausedClock } from './timing.mjs';
import * as THREE from 'three';
import { createMountain } from '../../src/missions/mountain-clearance/domain/mountain.ts';
import { loaderRoute, routeLength, PARK_SECONDS } from '../../src/missions/mountain-clearance/domain/loader.ts';

test('transfer development preserves partial doors and carried luggage through reload/HMR and resets configuration', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  await page.goto('/?dev=1&mission=passenger-transfer&stage=coach-door&layout=1&palette=2');
  const app = page.locator('#app'), { down, up, wait, cancel } = await fireControls(page);
  const hinted = async () => gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await wait('coach-door'); let h = await hinted(); await down(h.from); await page.mouse.move((h.from.x + h.to.x) / 2, (h.from.y + h.to.y) / 2); await cancel();
  const doors = await app.getAttribute('data-doors'); expect(JSON.parse(doors).coach).toBeGreaterThan(0.2);
  await page.reload(); await wait('coach-door'); await expect(app).toHaveAttribute('data-doors', doors);
  const world = await page.locator('.world').elementHandle(); await utimes(new URL('../../src/main.ts', import.meta.url), new Date(), new Date());
  await page.waitForFunction(element => !element.isConnected, world); await wait('coach-door'); await expect(app).toHaveAttribute('data-doors', doors);
  h = await hinted(); await down(h.from); await page.mouse.move(h.to.x, h.to.y); await wait('luggage'); await up();
  h = await hinted(); await down(h.from); await page.mouse.move(h.from.x + 25, h.from.y + 40); await up();
  const bag = await app.getAttribute('data-luggage');
  const carrying = await page.locator('.world').elementHandle(); await utimes(new URL('../../src/main.ts', import.meta.url), new Date(), new Date());
  await page.waitForFunction(element => !element.isConnected, carrying); await wait('luggage'); await expect(app).toHaveAttribute('data-luggage', bag); await expect(app).toHaveAttribute('data-layout', '1'); await expect(page.locator('canvas')).toHaveCount(1);
  await page.locator('#layout').selectOption('0'); await page.locator('#palette').selectOption('3'); await wait('luggage'); await expect(app).toHaveAttribute('data-layout', '0'); await expect(app).toHaveAttribute('data-palette', '3');
  await page.locator('#stage').selectOption('transfer-entrance'); await wait('transfer-entrance', 'auto');
  await expect(page.locator('.transfer-picker')).toBeHidden();
  await expect.poll(async () => Number(await app.getAttribute('data-elapsed'))).toBeGreaterThan(1);
  const elapsed = Number(await app.getAttribute('data-elapsed')); await page.reload(); await wait('transfer-entrance', 'auto');
  expect(Number(await app.getAttribute('data-elapsed'))).toBeGreaterThanOrEqual(elapsed - 0.7);
  await wait('choose'); await expect(app).toHaveAttribute('data-order', ''); await expect(page.locator('.transfer-picker')).toBeVisible();
  await expect(page.locator('.transfer-choice-ring:not([hidden])')).toHaveCount(2);
  await page.locator('#stage').selectOption('coach-entrance'); await wait('coach-entrance', 'auto');
  await expect(page.locator('.drag-hint')).toBeHidden(); await page.reload();
  await wait('coach-arrival'); await expect(app).toHaveAttribute('data-order', 'taxi,school'); await expect(app).toHaveAttribute('data-travel', '0');
});

test('mountain loader retains a full bucket through HMR, resumes pouring and exposes either pile after stage reset', async ({ page }) => {
  test.setTimeout(process.env.CI ? 180_000 : 120_000);
  const { gesture } = await import('./gesture.mjs'); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.clock.install();
  await page.goto('/?dev=1&mission=mountain-clearance&stage=load-soil&pattern=spread&layout=1');
  const app = page.locator('#app'), { wait, down, up } = await fireControls(page);
  const hinted = async () => gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  const target = async selector => { const r = await page.locator(selector).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  await wait('load-soil'); await expect(page.locator('[data-goal^="soil-"]')).toHaveCount(2);
  let h = await hinted(); await down(h.from); const pile = await target('[data-goal="soil-1"]'); await page.mouse.move(pile.x, pile.y); await up();
  await expect(app).toHaveAttribute('data-loader-carrying', 'true'); await wait('load-soil');
  const world = await page.locator('.world').elementHandle(); await utimes(new URL('../../src/main.ts', import.meta.url), new Date(), new Date());
  await page.waitForFunction(element => !element.isConnected, world); await wait('load-soil');
  await expect(app).toHaveAttribute('data-loader-carrying', 'true'); await expect(app).toHaveAttribute('data-loader-selected', '1'); await expect(page.locator('canvas')).toHaveCount(1);
  await withPausedClock(page, async () => {
    h = await hinted(); await down(h.from); await page.mouse.move(h.to.x, h.to.y); await up();
    const route = loaderRoute({ ...createMountain('load-soil'), loaderSelected: 1, loaderCarrying: true });
    await page.clock.runFor(Math.ceil(routeLength(route) / 4.8 * 1000) + PARK_SECONDS * 1000 + 80);
    await expect(app).toHaveAttribute('data-loader-docked', 'true');
  });
  await page.reload(); await wait('load-soil'); await expect(app).toHaveAttribute('data-loader-docked', 'true');
  const parked = await page.locator('.world').elementHandle(); await utimes(new URL('../../src/main.ts', import.meta.url), new Date(), new Date());
  await page.waitForFunction(element => !element.isConnected, parked); await wait('load-soil'); await expect(app).toHaveAttribute('data-loader-docked', 'true');
  await withPausedClock(page, async () => {
    h = await hinted(); await down(h.from); await page.mouse.move(h.to.x, h.to.y); await up(); await page.clock.runFor(1280 + 1350);
    await expect(app).toHaveAttribute('data-motion', 'loader-tip'); await expect(app).toHaveAttribute('data-soil-loaded', '');
  }); await page.reload();
  await expect(app).toHaveAttribute('data-soil-loaded', '1'); await wait('load-soil');
  await page.getByRole('button', { name: '重設目前階段' }).click(); await wait('load-soil');
  await expect(app).toHaveAttribute('data-soil-loaded', ''); await expect(app).toHaveAttribute('data-loader-carrying', 'false'); await expect(page.locator('[data-goal^="soil-"]')).toHaveCount(2);
  await page.locator('#stage').selectOption('excavate'); await wait('excavate'); await expect(app).toHaveAttribute('data-soil-loaded', '');
  expect(errors).toEqual([]);
});

test('mountain development retains a carried boulder through reload and HMR and can reset all configurations', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs'); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?dev=1&mission=mountain-clearance&stage=excavate&pattern=cluster&layout=1');
  const app = page.locator('#app'), { wait, down, up } = await fireControls(page);
  await wait('excavate'); let h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); const r = await page.locator('.mountain-goal[data-goal="2"]').boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await expect(app).toHaveAttribute('data-carried', '2'); await up(); await wait('excavate');
  await page.reload(); await wait('excavate'); await expect(app).toHaveAttribute('data-carried', '2');
  const world = await page.locator('.world').elementHandle(); await utimes(new URL('../../src/main.ts', import.meta.url), new Date(), new Date());
  await page.waitForFunction(element => !element.isConnected, world); await wait('excavate');
  await expect(app).toHaveAttribute('data-carried', '2'); await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-pattern', 'cluster'); await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: '重設目前階段' }).click(); await wait('excavate'); await expect(app).toHaveAttribute('data-carried', ''); await expect(app).toHaveAttribute('data-delivered', '');
  await page.locator('#layout').selectOption('0'); await page.locator('#pattern').selectOption('spread'); await wait('excavate'); await expect(app).toHaveAttribute('data-layout', '0'); await expect(app).toHaveAttribute('data-pattern', 'spread');
  await page.locator('#stage').selectOption('haul'); await wait('haul'); await expect(app).toHaveAttribute('data-delivered', '0,1,2');
  h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction')); await down(h.from); await page.mouse.move((h.from.x + h.to.x) / 2, (h.from.y + h.to.y) / 2); await expect.poll(async () => JSON.parse(await app.getAttribute('data-work')).haul).toBeGreaterThan(0.05); await up();
  const work = await app.getAttribute('data-work'); await page.reload(); await wait('haul'); await expect(app).toHaveAttribute('data-work', work);
  expect(errors).toEqual([]);
});

test('port development retains the chosen fork load through reload, HMR and stage reset', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?dev=1&mission=port-cargo&stage=forklift&layout=1&palette=2');
  const app = page.locator('#app'), { wait, down, up, cancel } = await fireControls(page);
  await wait('forklift');
  const hinted = async () => gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  let h = await hinted(); await down(h.from); await page.mouse.move(h.to.x, h.to.y);
  await expect(app).toHaveAttribute('data-carrying', 'true'); await up(); await wait('forklift');
  h = await hinted(); await down(h.from); await page.mouse.move((h.from.x + h.to.x) / 2, (h.from.y + h.to.y) / 2);
  await expect.poll(async () => JSON.parse(await app.getAttribute('data-work')).fork).toBeGreaterThan(0.04);
  await cancel(); await wait('forklift'); const work = await app.getAttribute('data-work'), selected = await app.getAttribute('data-selected');
  await page.reload(); await wait('forklift'); await expect(app).toHaveAttribute('data-work', work); await expect(app).toHaveAttribute('data-selected', selected);
  const world = await page.locator('.world').elementHandle(), now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(element => !element.isConnected, world);
  await wait('forklift'); await expect(app).toHaveAttribute('data-work', work); await expect(app).toHaveAttribute('data-carrying', 'true');
  await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-palette', '2'); await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: '重設目前階段' }).click(); await wait('forklift');
  await expect(app).toHaveAttribute('data-carrying', 'false'); await expect(app).toHaveAttribute('data-loaded', '');
  await page.locator('#stage').selectOption('unload'); await wait('unload'); await expect(app).toHaveAttribute('data-unloaded', '');
  await page.locator('#layout').selectOption('0'); await expect(app).toHaveAttribute('data-layout', '0'); await expect(app).toHaveAttribute('data-palette', '2');
  await page.getByRole('button', { name: '回到選關', exact: true }).click(); await page.getByRole('button', { name: '碼頭搬貨', exact: true }).click(); await wait('boat');
  await expect(app).toHaveAttribute('data-loaded', ''); expect(errors).toEqual([]);
});

test('port loading direction preserves carried and suspended cargo and switches development stages safely', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?dev=1&mission=port-cargo&stage=forklift&direction=load&layout=0&palette=3');
  const app = page.locator('#app'), { wait, down, up, cancel } = await fireControls(page);
  await wait('forklift'); await expect(app).toHaveAttribute('data-direction', 'load');
  let h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); await page.mouse.move(h.to.x, h.to.y); await expect(app).toHaveAttribute('data-carrying', 'true'); await wait('forklift'); await up();
  const selected = await app.getAttribute('data-selected'); await page.reload(); await wait('forklift');
  await expect(app).toHaveAttribute('data-selected', selected); await expect(app).toHaveAttribute('data-carrying', 'true');
  const world = await page.locator('.world').elementHandle(), now = new Date(); await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(element => !element.isConnected, world); await wait('forklift');
  await expect(app).toHaveAttribute('data-carrying', 'true'); await expect(app).toHaveAttribute('data-direction', 'load'); await expect(page.locator('canvas')).toHaveCount(1);
  await page.locator('#stage').selectOption('load-ship'); await wait('load-ship');
  await expect(app).toHaveAttribute('data-unloaded', '0,1'); await expect(app).toHaveAttribute('data-loaded', '');
  h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); await page.mouse.move(h.to.x, h.to.y);
  await expect(app).toHaveAttribute('data-attached', 'true'); await wait('load-ship'); await up();
  h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); await page.mouse.move((h.from.x + h.to.x) / 2, (h.from.y + h.to.y) / 2); await page.waitForTimeout(600);
  await cancel(); await wait('load-ship'); const load = await app.getAttribute('data-load');
  await page.reload(); await wait('load-ship'); await expect(app).toHaveAttribute('data-load', load);
  await expect(app).toHaveAttribute('data-attached', 'true');
  const suspendedWorld = await page.locator('.world').elementHandle(); await utimes(new URL('../../src/main.ts', import.meta.url), new Date(), new Date());
  await page.waitForFunction(element => !element.isConnected, suspendedWorld); await wait('load-ship');
  await expect(app).toHaveAttribute('data-load', load); await expect(app).toHaveAttribute('data-attached', 'true');
  await page.getByRole('button', { name: '重設目前階段' }).click(); await wait('load-ship'); await expect(app).toHaveAttribute('data-selected', '');
  await page.locator('#direction').selectOption('unload'); await wait('boat');
  await expect(app).toHaveAttribute('data-direction', 'unload'); await expect(page.locator('#stage option[value="load-ship"]')).toHaveCount(0);
  await page.locator('#stage').selectOption('unload'); await wait('unload');
  await page.locator('#direction').selectOption('load'); await wait('boat');
  await expect(page.locator('#stage option[value="unload"]')).toHaveCount(0); await expect(app).toHaveAttribute('data-palette', '3');
  await page.locator('#stage').selectOption('ship-transport'); await wait('ship-transport'); await expect(app).toHaveAttribute('data-loaded', '0,1');
  expect(errors).toEqual([]);
});

test('mirrored road lets the child drag past nearer pieces and retains the chosen load through reload and HMR', async ({ page }) => {
  await page.goto('/?dev=1&stage=excavator&pattern=split&layout=1');
  const app = page.locator('#app');
  await expect(app).toHaveAttribute('data-action', 'ready');
  const rect = await page.locator('canvas').boundingBox();
  const aspect = rect.width / rect.height, height = Math.max(10.25, 16 / aspect);
  const camera = new THREE.OrthographicCamera(-height * aspect / 2, height * aspect / 2, height / 2 + 1.2, -height / 2 + 1.2, 0.1, 300);
  camera.position.set(24, 30.8, 64); camera.lookAt(0, 0.4, 0); camera.updateMatrixWorld(true);
  const far = new THREE.Vector3(-3.5, 0.11, 0.1).project(camera);
  const grip = await page.locator('.excavator-grip').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await page.mouse.down();
  await page.mouse.move(rect.x + (far.x + 1) * rect.width / 2, rect.y + (1 - far.y) * rect.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(app).toHaveAttribute('data-action', 'carrying');
  await expect(app).toHaveAttribute('data-carried', '2');
  await page.reload();
  await expect(app).toHaveAttribute('data-action', 'carrying');
  const world = await page.locator('.world').elementHandle(), now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(element => !element.isConnected, world);
  await expect(app).toHaveAttribute('data-action', 'carrying');
  await expect(app).toHaveAttribute('data-carried', '2');
  await expect(app).toHaveAttribute('data-pattern', 'split');
  await expect(app).toHaveAttribute('data-layout', '1');
  await expect(app).toHaveAttribute('data-loaded', '0');
  await page.locator('canvas').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  await expect(app).toHaveAttribute('data-delivered', '2');
  await expect(app).toHaveAttribute('data-action', 'ready');
});

test('fire success narration follows extinguishing and completed boarding without replaying restored events', async ({ page }) => {
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.__fireVoicePlays = [];
    window.Audio = function (...args) {
      const media = new NativeAudio(...args), play = media.play.bind(media);
      media.play = () => { window.__fireVoicePlays.push(media.src); return play(); };
      return media;
    };
  });
  await page.goto('/?dev=1&mission=fire-rescue&stage=roof-fire');
  const app = page.locator('#app'), replay = page.getByRole('button', { name: '再聽一次提示' });
  const { wait, down, up, dragGoal } = await fireControls(page);
  await wait('roof-fire'); await replay.click();
  await expect(replay).toHaveAttribute('data-status', 'playing');
  const { gesture } = await import('./gesture.mjs');
  const flame = await gesture(page, 'up'); await down(flame.from);
  await wait('rescue', 'returning');
  await expect(page.locator('.house-instruction')).toHaveText('火熄滅了！');
  await expect(replay).toHaveAttribute('data-status', 'playing'); await up();
  const count = id => page.evaluate(id => window.__fireVoicePlays.filter(src => src.includes(`/${id}.`)).length, id);
  expect(await count('fire-out')).toBe(1);
  await wait('rescue'); await dragGoal('cat');
  await wait('rescue', 'working'); expect(await count('picked-up')).toBe(0);
  await wait('rescue', 'returning');
  await expect(page.locator('.house-instruction')).toHaveText('接到了，我們慢慢下來。');
  await expect(replay).toHaveAttribute('data-status', 'playing'); await up();
  await wait('rescue'); expect(await count('picked-up')).toBe(1);
  await page.reload(); await wait('rescue'); await replay.click();
  await expect(replay).toHaveAttribute('data-status', 'playing');
  expect(await count('fire-out')).toBe(0); expect(await count('picked-up')).toBe(0);
  await expect(app).toHaveAttribute('data-cat', 'true');
});

test('fire rescue reload, HMR and stage reset preserve the selected passenger progress', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?dev=1&mission=fire-rescue&stage=rescue');
  const app = page.locator('#app'), { wait, dragGoal, up } = await fireControls(page);
  await wait('rescue'); await dragGoal('cat');
  await expect(app).toHaveAttribute('data-cat', 'true'); await up();
  await page.reload(); await wait('rescue');
  await expect(app).toHaveAttribute('data-cat', 'true'); await expect(app).toHaveAttribute('data-resident', 'false');
  const world = await page.locator('.world').elementHandle(), now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(element => !element.isConnected, world);
  await wait('rescue'); await expect(app).toHaveAttribute('data-cat', 'true');
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: '重設目前階段' }).click();
  await expect(app).toHaveAttribute('data-rescued', '0');
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await page.getByRole('button', { name: '消防隊救火', exact: true }).click();
  await wait('dispatch'); await expect(app).toHaveAttribute('data-extinguished', '0');
  expect(errors).toEqual([]);
});

test('development entry, reload, HMR and stage reset retain useful progress', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  await page.goto('/?dev=1&stage=roller-return');
  const app = page.locator('#app');
  await expect(app).toHaveAttribute('data-passes', '1');
  await expect(app).toHaveAttribute('data-action', 'ready');
  await page.locator('#threshold').fill('90');
  await expect(page.locator('#threshold-value')).toHaveText('90 px');
  await page.reload();
  await expect(app).toHaveAttribute('data-passes', '1');
  await expect(page.locator('#threshold')).toHaveValue('90');

  const world = await page.locator('.world').elementHandle();
  // Trigger Vite's file watcher without rewriting source or racing local edits.
  const now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(element => !element.isConnected, world);
  await expect(app).toHaveAttribute('data-passes', '1');
  await expect(page.locator('#threshold')).toHaveValue('90');
  await expect(page.locator('canvas')).toHaveCount(1);

  await page.locator('#stage').selectOption('dump-truck');
  await expect(app).toHaveAttribute('data-phase', 'dump-truck');
  await expect(app).toHaveAttribute('data-action', 'ready');
  // Freeze the short gate animation while the native click is dispatched.
  await withPausedClock(page, async () => {
    await page.getByRole('button', { name: '重設目前階段' }).click();
    await page.clock.runFor(32);
    await expect(app).toHaveAttribute('data-action', 'opening-entry');
  });
  await expect(app).toHaveAttribute('data-action', 'ready');
  expect(errors).toEqual([]);
});

test('road cleanup development entry preserves cargo and a partial drive across reload and HMR', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  await page.goto('/?dev=1&stage=haul-away&pattern=clustered&layout=1');
  const app = page.locator('#app'), { wait, down, move, cancel } = await fireControls(page);
  await wait('haul-away'); await expect(app).toHaveAttribute('data-loaded', '3');
  const hint = await gesture(page, 'right');
  await down(hint.from); await move({ x: (hint.from.x + hint.to.x) / 2, y: (hint.from.y + hint.to.y) / 2 });
  await cancel(); await page.mouse.up(); await wait('haul-away');
  const x = await app.getAttribute('data-haul-x');
  expect(Number(x)).toBeLessThan(1.8); expect(Number(x)).toBeGreaterThan(-3.8);
  await page.reload(); await wait('haul-away'); await expect(app).toHaveAttribute('data-haul-x', x);
  const world = await page.locator('.world').elementHandle(), now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(element => !element.isConnected, world);
  await wait('haul-away'); await expect(app).toHaveAttribute('data-haul-x', x); await expect(app).toHaveAttribute('data-loaded', '3');
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: '重設目前階段' }).click();
  await wait('haul-away'); await expect(app).toHaveAttribute('data-haul-x', '1.8');
  await page.locator('#stage').selectOption('excavator'); await wait('excavator');
  await expect(app).toHaveAttribute('data-loaded', '0');
  await expect(app).toHaveAttribute('data-pattern', 'clustered');
  await expect(app).toHaveAttribute('data-layout', '1');
  await page.locator('#road-pattern').selectOption('split');
  await expect(app).toHaveAttribute('data-pattern', 'split');
  await expect(app).toHaveAttribute('data-layout', '1');
  await page.locator('#road-layout').selectOption('0');
  await expect(app).toHaveAttribute('data-layout', '0');
});

test('house development stages, reload and HMR preserve the round and second floor', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?dev=1&mission=house-build&stage=crane-two&roof=flat&layout=1&palette=2&family=2&pet=dog');
  const app = page.locator('#app');
  await expect(app).toHaveAttribute('data-phase', 'crane-two');
  await expect(app).toHaveAttribute('data-action', 'ready');
  await expect(app).toHaveAttribute('data-placed', '3');
  await expect(app).toHaveAttribute('data-roof', 'flat'); await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-pet', 'dog');
  const { down, up, cancel } = await fireControls(page);
  let h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); await page.mouse.move(h.to.x, h.to.y);
  await expect(app).toHaveAttribute('data-attached', 'true'); await expect(app).toHaveAttribute('data-action', 'ready'); await up();
  h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); await page.mouse.move(h.from.x + 65, h.from.y + 30); await cancel();
  const load = await app.getAttribute('data-load');
  await page.reload();
  await expect(app).toHaveAttribute('data-placed', '3');
  await expect(app).toHaveAttribute('data-roof', 'flat'); await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-pet', 'dog');
  await expect(app).toHaveAttribute('data-load', load); await expect(app).toHaveAttribute('data-attached', 'true');
  const world = await page.locator('.world').elementHandle();
  const now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(element => !element.isConnected, world);
  await expect(app).toHaveAttribute('data-placed', '3');
  await expect(app).toHaveAttribute('data-roof', 'flat'); await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-pet', 'dog');
  await expect(app).toHaveAttribute('data-action', 'ready');
  await expect(app).toHaveAttribute('data-load', load); await expect(app).toHaveAttribute('data-attached', 'true');
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.locator('#stage').selectOption('concrete');
  await expect(app).toHaveAttribute('data-roof', 'flat'); await expect(app).toHaveAttribute('data-layout', '1');
  await expect(app).toHaveAttribute('data-pours', '0');
  await expect(app).toHaveAttribute('data-placed', '0');
  await expect(app).toHaveAttribute('data-action', 'ready');
  await page.getByRole('button', { name: '重設目前階段' }).click();
  await expect(app).toHaveAttribute('data-action', 'entering');
  await expect(app).toHaveAttribute('data-action', 'ready');
  await page.locator('#house-roof').selectOption('shed'); await expect(app).toHaveAttribute('data-roof', 'shed');
  await expect(app).toHaveAttribute('data-layout', '1');
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await page.getByRole('button', { name: '修馬路', exact: true }).click();
  await expect(app).toHaveAttribute('data-phase', 'excavator');
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await page.getByRole('button', { name: '蓋房子', exact: true }).click();
  await expect(app).toHaveAttribute('data-phase', 'gravel');
  await expect(app).toHaveAttribute('data-placed', '0');
  await expect(app).toHaveAttribute('data-pours', '0');
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('traffic development reload and HMR retain partial cleaning and colours with a single canvas', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?dev=1&mission=traffic-rescue&stage=sweep');
  const app = page.locator('#app'), { wait, down, move, cancel } = await fireControls(page);
  await wait('sweep'); const colors = await app.getAttribute('data-colors'), towTypes = await app.getAttribute('data-tow-types');
  const h = await gesture(page, 'right'); await down(h.from); await move({ x: (h.from.x + h.to.x) / 2, y: (h.from.y + h.to.y) / 2 }); await cancel();
  const cleaned = await app.getAttribute('data-cleaned'); expect(Number(cleaned)).toBeGreaterThan(0);
  await page.reload(); await wait('sweep'); await expect(app).toHaveAttribute('data-cleaned', cleaned); await expect(app).toHaveAttribute('data-colors', colors);
  const world = await page.locator('.world').elementHandle(), now = new Date(); await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await page.waitForFunction(e => !e.isConnected, world); await wait('sweep'); await expect(app).toHaveAttribute('data-cleaned', cleaned); await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: '重設目前階段' }).click(); await expect(app).toHaveAttribute('data-cleaned', '0');
  await page.locator('#stage').selectOption('hook'); await wait('hook'); await expect(app).toHaveAttribute('data-towed', '0');
  await expect(app).toHaveAttribute('data-tow-types', towTypes);
  await page.getByRole('button', { name: '回到選關', exact: true }).click(); await page.getByRole('button', { name: '交通救援隊', exact: true }).click(); await wait('police');
  await expect(app).toHaveAttribute('data-towed', '0'); expect(errors).toEqual([]);
});

test('house arrival HMR keeps the parked car and ongoing walk at the same instant', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.clock.install(); await page.clock.pauseAt(Date.now() + 1000);
  await page.goto('/?dev=1&mission=house-build&stage=decorate&layout=1&family=2&pet=cat');
  const app = page.locator('#app');
  async function mounted() {
    await expect(page.locator('canvas')).toHaveCount(1); await expect(page.locator('.loading')).toHaveCount(0);
    await page.clock.runFor(32);
  }
  await mounted(); await page.clock.runFor(7200);
  await expect(app).toHaveAttribute('data-arrival', 'walking');
  const before = Number(await app.getAttribute('data-arrival-time'));
  const world = await page.locator('.world').elementHandle(), now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
  await expect.poll(() => page.evaluate(element => !element.isConnected, world)).toBe(true);
  await mounted();
  await expect(app).toHaveAttribute('data-arrival', 'walking');
  expect(Math.abs(Number(await app.getAttribute('data-arrival-time')) - before)).toBeLessThan(0.05);
  await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-pet', 'cat');
  await page.clock.runFor(3000); await expect(app).toHaveAttribute('data-phase', 'complete');
  expect(errors).toEqual([]);
});

test('traffic reload during wheel lifting keeps the same car, rig and animation position', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  const key = 'town-crew:traffic:dev:v1:?dev=1&mission=traffic-rescue&stage=hook';
  // Current-format free choice on the left wheel-lift rig; no migration is needed.
  await page.addInitScript(key => {
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify({
      version: 3, firstTow: 0, phase: 'hook', action: 'ready', elapsed: 0, selected: null,
      colors: [0, 2], cones: [true, true], towed: [false, false], towTypes: ['wheel-lift', 'flatbed'],
      cleaned: 0, truckX: -10, handle: { x: -4.3, y: 0.7, z: 4.2 },
    }));
  }, key); await page.clock.install();
  await page.goto('/?dev=1&mission=traffic-rescue&stage=hook');
  const app = page.locator('#app'), { down, up, wait } = await fireControls(page);
  await wait('hook'); await expect(app).toHaveAttribute('data-tow-type', 'wheel-lift');
  await expect(app).toHaveAttribute('data-selected', 'null');
  await withPausedClock(page, async () => {
    const h = await gesture(page, 'up'), r = await page.locator('.traffic-target[data-goal="car-1"]').boundingBox();
    await down(h.from); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.clock.runFor(4300); await up();
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const before = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), key);
    expect(before.phase).toBe('hook'); expect(before.action).toBe('working');
    expect(before.elapsed).toBeGreaterThan(3.6); expect(before.elapsed).toBeLessThan(4.5);
    await page.reload(); await page.clock.runFor(32); await wait('hook', 'working');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const after = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), key);
    expect(before.selected).toBe(1); expect(after.selected).toBe(before.selected); expect(after.towTypes).toEqual(before.towTypes); expect(after.firstTow).toBe(before.firstTow);
    expect(Math.abs(after.elapsed - before.elapsed)).toBeLessThan(0.1);
    await expect(page.locator('canvas')).toHaveCount(1);
  });
  await wait('tow-exit'); await expect(app).toHaveAttribute('data-tow-side', 'left');
});

test('police development reload, HMR and stage resets retain configuration and partial motorcycle travel', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?dev=1&mission=police-patrol&stage=guard&layout=1&traffic=freight-first');
  const app = page.locator('#app'), { down, move, cancel, wait } = await fireControls(page);
  await wait('guard'); await expect(app).toHaveAttribute('data-layout', '1');
  const h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); await move(h.to);
  await expect.poll(async () => JSON.parse(await app.getAttribute('data-work')).guard).toBeGreaterThan(0.1);
  const selected = await app.getAttribute('data-selected');
  await cancel(); const work = await app.getAttribute('data-work'); await page.reload(); await wait('guard'); await expect(app).toHaveAttribute('data-work', work);
  await expect(app).toHaveAttribute('data-hint-vehicle', selected);
  await expect(page.locator('.police-choices [data-bike]:visible')).toHaveCount(1);
  const world = await page.locator('.world').elementHandle(), now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now); await page.waitForFunction(element => !element.isConnected, world);
  await wait('guard'); await expect(app).toHaveAttribute('data-work', work); await expect(app).toHaveAttribute('data-layout', '1'); await expect(page.locator('canvas')).toHaveCount(1);
  await expect(app).toHaveAttribute('data-hint-vehicle', selected);
  await expect(page.locator('.police-choices [data-bike]:visible')).toHaveCount(1);
  await page.getByRole('button', { name: '重設目前階段' }).click(); await expect.poll(async () => JSON.parse(await app.getAttribute('data-work')).guard).toBe(0);
  await expect(app).toHaveAttribute('data-traffic', 'freight-first');
  await page.locator('#stage').selectOption('tow'); await wait('tow');
  const tow = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(tow.from); await move({ x: (tow.from.x + tow.to.x) / 2, y: (tow.from.y + tow.to.y) / 2 });
  await expect.poll(async () => JSON.parse(await app.getAttribute('data-work')).recover).toBeGreaterThan(0.01); await cancel();
  const recovery = await app.getAttribute('data-work'), towWorld = await page.locator('.world').elementHandle();
  const changed = new Date(); await utimes(new URL('../../src/main.ts', import.meta.url), changed, changed); await page.waitForFunction(element => !element.isConnected, towWorld);
  await wait('tow'); await expect(app).toHaveAttribute('data-work', recovery);
  await page.reload(); await wait('tow'); await expect(app).toHaveAttribute('data-work', recovery);
  await page.locator('#stage').selectOption('inspect'); await page.locator('#inspection').selectOption('1');
  await expect(app).toHaveAttribute('data-checked', '1'); await expect(app).toHaveAttribute('data-inspection', 'taxi');
  await page.locator('#stage').selectOption('door'); await wait('door'); await expect(app).toHaveAttribute('data-layout', '1');
  await page.locator('#layout').selectOption('0'); await wait('door'); await expect(app).toHaveAttribute('data-layout', '0');
  await page.getByRole('button', { name: '回到選關', exact: true }).click(); await page.getByRole('button', { name: '小小警察隊', exact: true }).click(); await wait('setup');
  await expect(app).toHaveAttribute('data-selected', ''); await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: '回到選關', exact: true }).click(); await page.getByRole('button', { name: '消防隊救火', exact: true }).click();
  await wait('dispatch'); await expect(app).toHaveAttribute('data-mission', 'fire-rescue'); expect(errors).toEqual([]);
});

test('sanitation development retains both partial bin lifts through reload/HMR and keeps stage configuration', async ({ page }, info) => {
  const { gesture } = await import('./gesture.mjs');
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?dev=1&mission=sanitation&stage=bin-lift&layout=1&palette=2&service=food-first&cargo=5');
  const app = page.locator('#app'), { down, move, cancel, up, wait } = await fireControls(page);
  await wait('bin-lift'); await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-service', 'food-first'); await expect(app).toHaveAttribute('data-cargo', 'cans,paper');
  let h = await gesture(page, 'up'); await down(h.from); await move({ x: h.from.x, y: h.from.y + (h.to.y - h.from.y) * 0.4 }); await cancel();
  await expect.poll(async () => Number(await app.getAttribute('data-travel'))).toBeGreaterThan(0.3);
  const value = await app.getAttribute('data-travel'); expect(Number(value)).toBeGreaterThan(0.3);
  await page.reload(); await wait('bin-lift'); await expect(app).toHaveAttribute('data-travel', value);
  const world = await page.locator('.world').elementHandle(), now = new Date();
  await utimes(new URL('../../src/main.ts', import.meta.url), now, now); await page.waitForFunction(element => !element.isConnected, world);
  await wait('bin-lift'); await expect(app).toHaveAttribute('data-travel', value); await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: '重設目前階段' }).click(); await expect(app).toHaveAttribute('data-travel', '0');
  await page.locator('#stage').selectOption('food-lift'); await wait('food-lift'); await expect(app).toHaveAttribute('data-layout', '1'); await expect(app).toHaveAttribute('data-palette', '2');
  h = await gesture(page, 'up'); await down(h.from); await move({ x: h.from.x, y: h.from.y + (h.to.y - h.from.y) * 0.5 }); await up();
  await expect.poll(async () => Number(await app.getAttribute('data-travel'))).toBeGreaterThan(0.4);
  const food = await app.getAttribute('data-travel'); await page.reload(); await wait('food-lift'); await expect(app).toHaveAttribute('data-travel', food);
  await page.locator('#layout').selectOption('0'); await wait('food-lift'); await expect(app).toHaveAttribute('data-travel', '0'); await expect(app).toHaveAttribute('data-layout', '0');
  await page.locator('#stage').selectOption('recycling'); await wait('recycling'); await expect(page.locator('.sanitation-source:not([hidden])')).toHaveCount(2);
  const pairs = [['cardboard', 'bottles'], ['cardboard', 'cans'], ['cardboard', 'paper'], ['bottles', 'cans'], ['bottles', 'paper'], ['cans', 'paper']];
  for (let i = 0; i < pairs.length; i++) {
    await page.locator('#cargo').selectOption(String(i)); await wait('recycling'); await expect(app).toHaveAttribute('data-cargo', pairs[i].join(','));
    for (const item of pairs[i]) await expect(page.locator(`.sanitation-source[data-item="${item}"]`)).toBeVisible();
  }
  await page.locator('#service').selectOption('recycle-first'); await wait('recycling'); await expect(page.locator('#stage')).toHaveValue('recycling');
  await page.locator('#service').selectOption('food-first'); await wait('recycling'); await expect(page.locator('#stage')).toHaveValue('recycling');
  await page.reload(); await wait('recycling'); await expect(app).toHaveAttribute('data-cargo', 'cans,paper'); await expect(app).toHaveAttribute('data-service', 'food-first');
  await page.screenshot({ path: info.outputPath('cans-and-paper.png') });
  for (const item of ['cans', 'paper']) {
    h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction')); await down(h.from); await move(h.to); await wait('recycle-loading', 'auto'); await up(); await wait(item === 'cans' ? 'recycling' : 'recycle-exit');
  }
  await page.screenshot({ path: info.outputPath('cans-paper-loaded.png') });
  await page.getByRole('button', { name: '回到選關', exact: true }).click(); await page.getByRole('button', { name: '垃圾車清潔隊', exact: true }).click(); await wait('garbage-arrival');
  await expect(app).toHaveAttribute('data-bags', ''); await expect(page.locator('canvas')).toHaveCount(1); expect(errors).toEqual([]);
});

test('sanitation sweeper automatically enters and merges out of the tighter bay view', async ({ page }, info) => {
  const { gesture } = await import('./gesture.mjs');
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  const { down, move, up, wait } = await fireControls(page);
  for (const layout of [0, 1]) {
    await page.goto(`/?dev=1&mission=sanitation&stage=sweeper-entrance&layout=${layout}&cargo=5&service=food-first`);
    await wait('sweep'); await page.screenshot({ path: info.outputPath(`sweeper-arrived-${layout}.png`) });
    const h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
    await down(h.from); await move(h.to); await wait('sweeper-departure', 'auto'); await up();
    await expect.poll(async () => Number(await page.locator('#app').getAttribute('data-elapsed'))).toBeGreaterThan(0.65);
    await page.screenshot({ path: info.outputPath(`sweeper-merge-${layout}.png`) }); await wait('complete');
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  }
  expect(errors).toEqual([]);
});

for (const [phase, next, inspection] of [['bikes-arrival', 'guard', 0], ['van-arrival', 'van', 0], ['inspect', 'van', 2]]) {
  test(`police ${phase} retains its clock across HMR and reload before unlocking input`, async ({ page }) => {
    const query = `?dev=1&mission=police-patrol&stage=${phase}&layout=1&inspection=${inspection}`, key = `town-crew:police:dev:v1:${query}`;
    await page.clock.install(); await page.clock.pauseAt(Date.now() + 1000);
    await page.goto(`/${query}`);
    const app = page.locator('#app');
    async function mounted() {
      await expect(page.locator('canvas')).toHaveCount(1); await expect(page.locator('.loading')).toHaveCount(0);
      await page.clock.runFor(32);
    }
    async function snapshot() {
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      return page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), key);
    }
    await mounted(); await page.clock.runFor(phase === 'inspect' ? 2200 : 650);
    await expect(app).toHaveAttribute('data-phase', phase); await expect(page.locator('.drag-hint')).toBeHidden();
    if (phase === 'inspect') await expect(page.locator('.police-check')).toBeHidden();
    const before = await snapshot(), world = await page.locator('.world').elementHandle(), now = new Date();
    await utimes(new URL('../../src/main.ts', import.meta.url), now, now);
    await expect.poll(() => page.evaluate(element => !element.isConnected, world)).toBe(true);
    await mounted(); const hot = await snapshot();
    expect(hot.phase).toBe(phase); expect(Math.abs(hot.elapsed - before.elapsed)).toBeLessThan(0.05); expect(hot.work).toEqual(before.work);
    await page.reload(); await mounted(); const restored = await snapshot();
    expect(restored.phase).toBe(phase); expect(Math.abs(restored.elapsed - hot.elapsed)).toBeLessThan(0.05);
    if (phase === 'inspect') {
      await expect(page.locator('.police-check')).toBeHidden();
      await page.clock.runFor(900); await expect(page.locator('.police-check')).toBeVisible();
    }
    await page.clock.runFor(phase === 'inspect' ? 6000 : 2000); await expect(app).toHaveAttribute('data-phase', next);
    await expect(app).toHaveAttribute('data-action', 'ready'); await expect(page.locator('.drag-hint')).toBeVisible();
    expect(JSON.parse(await app.getAttribute('data-work'))).toEqual(before.work);
  });
}

for (const layout of [0, 1]) test(`police choice hints alternate complete demonstrations and stop for input or reduced motion, layout ${layout}`, async ({ page }) => {
  await page.clock.install(); await page.clock.pauseAt(Date.now() + 1000);
  await page.goto(`/?dev=1&mission=police-patrol&stage=guard&layout=${layout}`);
  await expect(page.locator('.loading')).toHaveCount(0); await page.clock.runFor(32);
  const app = page.locator('#app'), first = layout ? 'bike1' : 'bike0', second = layout ? 'bike0' : 'bike1';
  const shown = page.locator('.police-choices [data-bike]:visible');
  const goal = page.locator('.police-target');
  await expect(goal).toHaveCount(0);
  await expect(shown).toHaveCount(2); await expect(app).toHaveAttribute('data-hint-vehicle', first);
  await page.clock.runFor((layout ? 3650 : 2400) - 100);
  await expect(app).toHaveAttribute('data-hint-vehicle', first);
  await page.clock.runFor(150); await expect(app).toHaveAttribute('data-hint-vehicle', second);
  await expect(goal).toHaveCount(0);
  await page.clock.runFor((layout ? 2400 : 3650) - 150);
  await expect(app).toHaveAttribute('data-hint-vehicle', second);
  await page.clock.runFor(150); await expect(app).toHaveAttribute('data-hint-vehicle', first);
  await expect(app).toHaveAttribute('data-selected', '');
  await page.clock.runFor(800);
  const tap = await page.locator(`.police-choices [data-bike="${first}"]`).evaluate(node => {
    const rect = node.ownerSVGElement.getBoundingClientRect();
    return { x: rect.x + Number(node.dataset.gripX), y: rect.y + Number(node.dataset.gripY) };
  });
  // Both events happen between animation frames; the same bike must still restart at its grip.
  await page.mouse.click(tap.x, tap.y); await page.clock.runFor(16);
  const handAtStart = await page.evaluate(() => {
    const p = document.querySelector('.drag-hint-line').getPointAtLength(0);
    const transform = document.querySelector('.drag-hint-hand').getAttribute('transform').match(/-?\d*\.?\d+/g).map(Number);
    return Math.hypot(transform[0] - p.x, transform[1] - p.y);
  });
  expect(handAtStart).toBeLessThan(1);
  const p = await page.locator(`.police-choices [data-bike="${second}"]`).evaluate(node => {
    const rect = node.ownerSVGElement.getBoundingClientRect();
    return { x: rect.x + Number(node.dataset.gripX), y: rect.y + Number(node.dataset.gripY) };
  });
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.clock.runFor(32);
  await expect(app).toHaveAttribute('data-selected', second); await expect(page.locator('.drag-hint')).toBeHidden();
  await expect(shown).toHaveCount(1);
  await page.clock.runFor(6000); await expect(app).toHaveAttribute('data-selected', second);
  await page.mouse.up(); await page.clock.runFor(32);
  await expect(app).toHaveAttribute('data-selected', ''); await expect(shown).toHaveCount(2);
  await expect(app).toHaveAttribute('data-hint-vehicle', second);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.clock.runFor(32);
  await expect(page.locator('.drag-hint')).toBeHidden(); await expect(page.locator('.police-choice-arrow:visible')).toHaveCount(2);
  await page.clock.runFor(12000); await expect(app).toHaveAttribute('data-hint-vehicle', ''); await expect(shown).toHaveCount(2);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.clock.runFor(32);
  await expect(page.locator('.drag-hint')).toBeVisible(); await expect(app).toHaveAttribute('data-hint-vehicle', second);
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await expect(page.locator('.police-choices')).toHaveCount(0); await expect(page.locator('canvas')).toHaveCount(0);
});


test('rail development retains partial doors across reload/HMR and resets either flow and layout', async ({ page }) => {
  const { gesture } = await import('./gesture.mjs');
  await page.goto('/?dev=1&mission=rail-transfer&stage=door&direction=outbound&layout=1&visit=2');
  const app = page.locator('#app'), { down, move, cancel, wait } = await fireControls(page);
  await wait('door'); const h = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
  await down(h.from); await move({ x: h.from.x + (h.to.x - h.from.x) * 0.45, y: h.from.y }); await cancel();
  const partial = await app.getAttribute('data-door'); expect(Number(partial)).toBeGreaterThan(0.2);
  await page.reload(); await wait('door'); await expect(app).toHaveAttribute('data-door', partial);
  const world = await page.locator('.world').elementHandle(); await utimes(new URL('../../src/main.ts', import.meta.url), new Date(), new Date());
  await page.waitForFunction(element => !element.isConnected, world); await wait('door'); await expect(app).toHaveAttribute('data-door', partial); await expect(page.locator('canvas')).toHaveCount(1);
  await page.locator('#direction').selectOption('city'); await page.locator('#layout').selectOption('0'); await wait('door');
  await expect(app).toHaveAttribute('data-direction', 'city'); await expect(app).toHaveAttribute('data-layout', '0');
  await page.locator('#stage').selectOption('entrance'); await wait('entrance'); await page.reload(); await wait('choose');
  await expect(page.locator('.rail-choice-ring:not([hidden])')).toHaveCount(2);
});

test('farm stage reset preserves the selected work order, layout and pet', async ({page}) => {
  await page.goto('/?dev=1&mission=farm-harvest&stage=carry&cutFirst=far&baleFirst=near&loadFirst=far&layout=1&pet=cat');
  const app = page.locator('#app');
  await expect(app).toHaveAttribute('data-phase','carry');
  await page.locator('#stage').selectOption('dispatch');
  await expect(app).toHaveAttribute('data-phase','dispatch');
  await page.locator('.reset-stage').click();
  await page.reload();
  await expect(app).toHaveAttribute('data-phase','dispatch');
  for (const [name,value] of Object.entries({cutFirst:'far',baleFirst:'near',loadFirst:'far',layout:'1',pet:'cat'})) {
    await expect(page.locator('#'+name)).toHaveValue(value);
  }
  await expect(page.locator('.farm-goal:not([hidden])')).toHaveCount(1);
});

test('fishing preserves the first fish, school, pair and layout across stage reset and reload', async ({page}) => {
  await page.goto('/?dev=1&mission=sea-fishing&stage=pull&firstFish=0&school=1&pair=1&layout=1');
  const app = page.locator('#app');
  await expect(app).toHaveAttribute('data-phase', 'pull');
  await page.locator('#stage').selectOption('haul');
  await expect(app).toHaveAttribute('data-phase', 'haul');
  await page.locator('.reset-stage').click();
  await page.reload();
  await expect(app).toHaveAttribute('data-phase', 'haul');
  for (const [name, value] of Object.entries({ firstFish:'0', school:'1', pair:'1', layout:'1' })) {
    await expect(page.locator('#' + name)).toHaveValue(value);
  }
  await expect(page.locator('.fishing-goal:not([hidden])')).toHaveCount(1);
});
