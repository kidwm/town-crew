import { test, expect } from '@playwright/test';
import * as THREE from 'three';
import { gesture } from './gesture.mjs';
import { withPausedClock } from './timing.mjs';

const parts = [{ lift: 2.9, height: 2 }, { lift: 2.9, height: 2 }, { lift: 3, height: 0.22 }, { lift: 5.2, height: 2 }, { lift: 5.2, height: 2 }, { lift: 5.3, height: 1.2 }];
test('build a varied two-storey home with hook pickup, reload and a fresh round', async ({ page }, info) => {
  // The software-rendered CI trace reached decoration at the four-minute
  // suite limit. Leave time for reload, the completion badge and replay too.
  if (process.env.CI) test.setTimeout(360_000);
  const touch = info.project.name === 'tablet-touch', errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(sample => { Math.random = () => sample; }, touch ? 0.9 : 0);
  await page.clock.install();
  await page.goto('/');
  await expect(page.getByRole('button', { name: '修馬路', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('menu.png') });
  await page.getByRole('button', { name: '蓋房子', exact: true }).click();
  const cdp = await page.context().newCDPSession(page);
  const app = page.locator('#app');
  const wait = (phase, action = 'ready') => page.locator(`#app[data-phase="${phase}"][data-action="${action}"]`).waitFor();
  async function project(x, y, z) {
    const rect = await page.locator('canvas').boundingBox();
    const aspect = rect.width / rect.height, height = Math.max(14, 21 / aspect);
    const camera = new THREE.OrthographicCamera(-height * aspect / 2, height * aspect / 2, height / 2 + 1.68, -height / 2 + 1.68, 0.1, 300);
    camera.position.set(32, 34.6, 70.5); camera.lookAt(0, 1.8, 0.5); camera.updateMatrixWorld(true);
    const sign = await app.getAttribute('data-layout') === '1' ? -1 : 1;
    const point = new THREE.Vector3(sign * x, y, z).project(camera);
    return { x: rect.x + (point.x + 1) * rect.width / 2, y: rect.y + (1 - point.y) * rect.height / 2 };
  }
  const down = async p => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }) : (await page.mouse.move(p.x, p.y), page.mouse.down());
  const move = async p => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }) : page.mouse.move(p.x, p.y, { steps: 6 });
  const up = async () => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up();
  const cancel = async () => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); else { await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await page.mouse.up(); } };
  await wait('gravel');
  const tipping = await gesture(page, 'up'), bed = tipping.from;
  await page.screenshot({ path: info.outputPath('gravel-gesture.png') });
  await down(bed); await move({ ...bed, y: bed.y - 25 });
  await expect(page.locator('.drag-hint')).toBeHidden();
  await cancel(); await wait('gravel');
  await expect(app).toHaveAttribute('data-placed', '0');
  await gesture(page, 'up');
  await down(bed); await move(tipping.to); await up(); await wait('concrete');
  await page.screenshot({ path: info.outputPath('concrete.png') });
  await down(await project(-0.8, 1.1, 1.8));
  await move(await project(0.4, 1.1, -0.4));
  await expect(app).toHaveAttribute('data-pours', '1'); await cancel(); await wait('concrete');
  await page.reload(); await wait('concrete');
  await expect(app).toHaveAttribute('data-pours', '1');
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('button', { name: '修馬路', exact: true }).click();
  await expect(app).toHaveAttribute('data-phase', 'excavator');
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await page.getByRole('button', { name: '蓋房子', exact: true }).click(); await wait('gravel');
  await expect(app).toHaveAttribute('data-pours', '0');
  await expect(app).toHaveAttribute('data-placed', '0');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  await expect(page.locator('canvas')).toHaveCount(1);
  const freshTip = await gesture(page, 'up');
  await down(freshTip.from); await move(freshTip.to); await up(); await wait('concrete');
  await down(await project(-0.8, 1.1, 1.8));
  await move(await project(0.4, 1.1, -0.4)); await expect(app).toHaveAttribute('data-pours', '1');
  await move(await project(2, 1.1, -0.4)); await expect(app).toHaveAttribute('data-pours', '2');
  await move(await project(3.6, 1.1, -0.4)); await expect(app).toHaveAttribute('data-pours', '3'); await up();
  const expectedColor = await app.getAttribute('data-color'), initialRoof = await app.getAttribute('data-roof'), initialLayout = await app.getAttribute('data-layout');
  const direction = initialLayout === '0' ? 'right' : 'left';
  for (let batch = 0; batch < 2; batch++) {
    const delivery = batch === 0 ? 'delivery-one' : 'delivery-two', crane = batch === 0 ? 'crane-one' : 'crane-two';
    await wait(delivery);
    const driving = await gesture(page, direction);
    if (batch === 0) await page.screenshot({ path: info.outputPath('flatbed-gesture.png') });
    await down(driving.from);
    await move({ x: (driving.from.x + driving.to.x) / 2, y: (driving.from.y + driving.to.y) / 2 });
    await expect(page.locator('.drag-hint')).toBeHidden();
    await up(); await wait(delivery);
    const remaining = await gesture(page, direction);
    await down(remaining.from); await move(remaining.to); await up(); await wait(crane);
    for (let i = batch * 3; i < batch * 3 + 3; i++) {
      if (i === 5) {
        await wait(crane);
        await expect(app).toHaveAttribute('data-placed', '5');
        await expect(page.locator('.roof-picker, .start-roof')).toHaveCount(0);
        await expect(app).toHaveAttribute('data-color', expectedColor);
        await page.screenshot({ path: info.outputPath('roof-hook-pickup.png') });
        await page.reload(); await wait(crane);
        await expect(app).toHaveAttribute('data-placed', '5');
        await expect(app).toHaveAttribute('data-roof', initialRoof);
        await expect(app).toHaveAttribute('data-layout', initialLayout);
      }
      await wait(crane);
      await expect(app).toHaveAttribute('data-attached', 'false');
      const pickup = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
      await down(pickup.from); await move(pickup.to);
      await expect(app).toHaveAttribute('data-attached', 'true'); await wait(crane); await up();
      const part = i === 5 && initialRoof === 'flat' ? { ...parts[i], height: 0.4 } : parts[i];
      // Grab visible faces, slab, hook and roof, instead of only the invisible
      // centre of the L-shaped walls. Each grip has a different drag offset.
      const grip = i === 0 || i === 3 ? [-4.2, part.lift + 1, 1.2]
        : i === 1 ? [-1.1, part.lift + 1, 0.2]
        : i === 2 ? [-2.4, part.lift + 0.22, 0.2]
        : i === 4 ? [-3.1, part.lift + part.height + 0.2, -0.4]
        : [-2.3, part.lift + part.height / 2 + 0.1, 0.2];
      let source = await project(...grip);
      const indicator = page.getByRole('img', { name: '吊車放置位置' });
      await expect(indicator).toBeVisible();
      const circle = await indicator.boundingBox();
      const target = { x: circle.x + circle.width / 2, y: circle.y + circle.height / 2 };
      if (i === 0) {
        await down(source); await move({ x: source.x + (target.x < source.x ? 90 : -90), y: source.y + 40 });
        await expect(indicator).toHaveAttribute('data-ready', 'false');
        await up(); await wait(crane);
        await expect(app).toHaveAttribute('data-placed', '0');
        source = (await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'))).from;
        await withPausedClock(page, async () => {
          await down(source); await move({ x: source.x, y: source.y + 12 }); await page.clock.runFor(120); await cancel();
        });
        await wait(crane);
        await expect(app).toHaveAttribute('data-placed', '0');
        source = (await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'))).from;
      }
      await down(source);
      // Aim at the actual assembly base, including an imprecise edge grip.
      await move(i === 1 ? { ...target, y: target.y + circle.height / 2 - 8 } : target);
      // Keep holding for most lifts. Releasing early at a valid site also works.
      if (i === 1) await up();
      await expect(app).toHaveAttribute('data-placed', String(i + 1));
      if (i !== 1) await up();
      if (i === 0) await page.screenshot({ path: info.outputPath('crane-base-installed.png') });
      if (i === 2) await page.screenshot({ path: info.outputPath('first-floor.png') });
    }
  }
  // The final lift and crane departure lead to the welcome without another tap.
  await wait('complete');
  await expect(app).toHaveAttribute('data-color', expectedColor);
  await expect(page.locator('.roof-picker, .start-roof')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '按門鈴，歡迎入住' })).toHaveCount(0);
  await expect(page.getByRole('progressbar', { includeHidden: true })).toHaveAttribute('aria-valuenow', '100');
  await page.screenshot({ path: info.outputPath('complete.png') });
  await page.reload(); await wait('complete'); await expect(app).toHaveAttribute('data-color', expectedColor);
  await page.locator('.finish-home').click();
  await expect(page.locator('.house-build .completed-mark')).toBeVisible();
  await expect(page.locator('.mission-card.house-build')).toHaveAccessibleDescription(/已完成，再玩一次/);
  await page.getByRole('button', { name: '蓋房子', exact: true }).click(); await wait('gravel');
  await expect(app).toHaveAttribute('data-placed', '0'); await expect(app).toHaveAttribute('data-pours', '0');
  await expect(app).not.toHaveAttribute('data-roof', initialRoof);
  await expect(app).not.toHaveAttribute('data-layout', initialLayout);
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: '重新開始蓋房子任務' }).click(); await wait('gravel');
  expect(errors).toEqual([]);
});

test('phone selection scrolls and malformed progress cannot skip construction', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?dev=1&mission=house-build&stage=complete');
  await expect(page.locator('#app')).toHaveAttribute('data-screen', 'menu');
  await page.evaluate(() => sessionStorage.setItem('town-crew:play:v1:house-build', JSON.stringify({ version: 1, phase: 'complete' })));
  await page.goto('/#house-build');
  await expect(page.locator('#app')).toHaveAttribute('data-phase', 'gravel');
  await expect(page.locator('.dev-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '回到選關', exact: true })).toBeVisible();
});

for (const [index, roof] of ['gable', 'shed', 'flat'].entries()) test(`${roof}: hook pickup works on either site and resumes without a colour dialog`, async ({ page }, info) => {
  const { createHouse, partFor } = await import('../../src/missions/house-build/domain/house.ts');
  const { DEFAULT_ROUND } = await import('../../src/missions/house-build/domain/round.ts');
  const touch = info.project.name === 'tablet-touch', layout = touch ? 1 : 0;
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  const round = { ...DEFAULT_ROUND, roof, layout, palette: index + 1, family: index, pet: ['none', 'cat', 'dog'][index] };
  const fixture = { ...createHouse('crane-two', round), placed: 4 };
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(state => {
    if (!sessionStorage.getItem('house-fixture')) {
      sessionStorage.setItem('town-crew:play:v1:house-build', JSON.stringify(state)); sessionStorage.setItem('house-fixture', 'true');
    }
  }, fixture);
  await page.goto('/#house-build');
  const app = page.locator('#app'), cdp = await page.context().newCDPSession(page);
  const ready = () => expect(app).toHaveAttribute('data-action', 'ready');
  await ready();
  const rect = await page.locator('canvas').boundingBox(), aspect = rect.width / rect.height, height = Math.max(14, 21 / aspect);
  const camera = new THREE.OrthographicCamera(-height * aspect / 2, height * aspect / 2, height / 2 + 1.68, -height / 2 + 1.68, 0.1, 300);
  camera.position.set(32, 34.6, 70.5); camera.lookAt(0, 1.8, 0.5); camera.updateMatrixWorld(true);
  const project = (x, y, z) => {
    const p = new THREE.Vector3(x * (layout ? -1 : 1), y, z).project(camera);
    return { x: rect.x + (p.x + 1) * rect.width / 2, y: rect.y + (1 - p.y) * rect.height / 2 };
  };
  const down = async p => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }) : (await page.mouse.move(p.x, p.y), page.mouse.down());
  const move = async p => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }) : page.mouse.move(p.x, p.y, { steps: 6 });
  const up = async () => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up();
  async function install(i) {
    const pickup = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
    await down(pickup.from); await move(pickup.to);
    await expect(app).toHaveAttribute('data-attached', 'true'); await ready(); await up();
    const definition = partFor(round, i);
    const source = i === 4 ? project(-3.1, definition.lift + definition.height + 0.2, -0.4)
      : project(-3.1, definition.lift + definition.height / 2, -0.4);
    const target = project(2, definition.base + 0.03, -0.4);
    const circle = await page.getByRole('img', { name: '吊車放置位置' }).boundingBox();
    expect(Math.hypot(circle.x + circle.width / 2 - target.x, circle.y + circle.height / 2 - target.y)).toBeLessThan(1);
    await down(source); await expect(app).toHaveAttribute('data-action', 'dragging');
    await move(target); await expect(app).toHaveAttribute('data-placed', String(i + 1)); await up();
  }
  await install(4); await ready();
  await expect(app).toHaveAttribute('data-phase', 'crane-two');
  await expect(page.locator('.roof-picker, .start-roof')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath(`${roof}-hook-pickup.png`) });
  await page.reload(); await ready();
  await expect(app).toHaveAttribute('data-placed', '5');
  await expect(app).toHaveAttribute('data-roof', roof); await expect(app).toHaveAttribute('data-layout', String(layout));
  await install(5);
  await expect(app).toHaveAttribute('data-phase', 'complete', { timeout: 30000 });
  await expect(page.getByRole('progressbar', { includeHidden: true })).toHaveAttribute('aria-valuenow', '100');
  await expect(app).toHaveAttribute('data-pet', round.pet);
  await page.screenshot({ path: info.outputPath(`${roof}-complete.png`) });
  await page.reload(); await expect(app).toHaveAttribute('data-phase', 'complete');
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('town-crew:play:v1:house-build')));
  expect(saved.round).toEqual(round); expect(saved.color).toBe(fixture.color);
  await page.locator('.finish-restart').click(); await ready();
  await expect(app).not.toHaveAttribute('data-roof', roof); await expect(app).not.toHaveAttribute('data-layout', String(layout));
  await expect(app).toHaveAttribute('data-placed', '0');
  expect(errors).toEqual([]);
});

for (const [phase, next, placed] of [
  ['gravel', 'concrete', 0], ['concrete', 'delivery-one', 0], ['crane-one', 'delivery-two', 3], ['crane-two', 'complete', 6],
]) test(`${phase} goes straight to ${next} with an empty yard`, async ({ page }, info) => {
  const { createHouse, leavingDuration } = await import('../../src/missions/house-build/domain/house.ts');
  const { DEFAULT_ROUND } = await import('../../src/missions/house-build/domain/round.ts');
  const touch = info.project.name === 'tablet-touch';
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  const round = { ...DEFAULT_ROUND, layout: touch ? 1 : 0, roof: touch ? 'shed' : 'gable' };
  const fixture = { ...createHouse(phase, round), placed, gravel: 1, pours: phase === 'gravel' ? [0, 0, 0] : [1, 1, 1], action: 'leaving' };
  fixture.elapsed = leavingDuration(fixture) - 0.25;
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.clock.install(); await page.clock.pauseAt(Date.now() + 1000);
  await page.addInitScript(state => {
    if (sessionStorage.getItem('handoff-fixture')) return;
    sessionStorage.setItem('town-crew:play:v1:house-build', JSON.stringify(state)); sessionStorage.setItem('handoff-fixture', '1');
  }, fixture);
  async function mounted() {
    await expect(page.locator('canvas')).toHaveCount(1); await expect(page.locator('.loading')).toHaveCount(0);
    await page.clock.runFor(32);
  }
  const app = page.locator('#app');
  const emptyYard = async () => expect(Object.values(JSON.parse(await app.getAttribute('data-garage'))).flat().every(n => n === 0)).toBe(true);
  await page.goto('/#house-build'); await mounted();
  await page.clock.runFor(150);
  await expect(app).toHaveAttribute('data-action', 'leaving');
  await expect(page.locator('.finish-actions')).toBeHidden();
  await emptyYard();
  await page.clock.runFor(400);
  await expect(app).toHaveAttribute('data-phase', next);
  await expect(app).toHaveAttribute('data-action', next === 'complete' ? 'ready' : 'entering');
  await expect(app).toHaveAttribute('data-arrival', 'waiting');
  await expect(page.locator('.drag-hint')).toBeHidden();
  await expect(page.getByRole('img', { name: '吊車放置位置' })).toBeHidden();
  await emptyYard();
  await page.screenshot({ path: info.outputPath(`${next}-begins.png`) });
  if (next === 'complete') {
    await expect(page.getByRole('progressbar', { includeHidden: true })).toHaveAttribute('aria-valuenow', '100');
    await expect(page.locator('.finish-actions')).toBeVisible();
    await page.locator('.finish-home').click();
    await expect(page.locator('.house-build .completed-mark')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the optional garage, garden and family arrival resume on one clock after completion', async ({ page }, info) => {
  const { YARD_SECONDS } = await import('../../src/missions/house-build/domain/arrival.ts');
  const { createHouse } = await import('../../src/missions/house-build/domain/house.ts');
  const { DEFAULT_ROUND } = await import('../../src/missions/house-build/domain/round.ts');
  const touch = info.project.name === 'tablet-touch';
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  const round = { ...DEFAULT_ROUND, layout: touch ? 1 : 0, roof: touch ? 'shed' : 'gable', palette: touch ? 2 : 0, family: 2, pet: 'dog' };
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.clock.install(); await page.clock.pauseAt(Date.now() + 1000);
  await page.addInitScript(state => {
    if (sessionStorage.getItem('arrival-fixture')) return;
    sessionStorage.setItem('town-crew:play:v1:house-build', JSON.stringify(state)); sessionStorage.setItem('arrival-fixture', '1');
  }, { ...createHouse('crane-two', round), placed: 6, action: 'leaving' });
  async function mounted() {
    await expect(page.locator('canvas')).toHaveCount(1); await expect(page.locator('.loading')).toHaveCount(0);
    await page.clock.runFor(32);
  }
  await page.goto('/#house-build'); await mounted();
  const app = page.locator('#app');
  const music = page.locator('.music-toggle');
  async function expectTune(tune) {
    await expect.poll(async () => {
      await page.clock.runFor(16);
      return music.getAttribute('data-tune');
    }).toBe(tune);
  }
  await page.getByRole('button', { name: '再聽一次提示' }).click({ force: true });
  await expectTune('traumerei');
  await expect(app).toHaveAttribute('data-arrival', 'waiting');
  await page.clock.runFor(3400);
  await expectTune('canon-in-d');
  await expect(app).toHaveAttribute('data-phase', 'complete');
  await expect(page.locator('.finish-actions')).toBeVisible();
  await expect(app).toHaveAttribute('data-arrival', 'waiting');
  const garage = async () => JSON.parse(await app.getAttribute('data-garage'));
  async function yardAt(seconds) {
    const elapsed = Number(await app.getAttribute('data-show-time'));
    await page.clock.runFor(Math.ceil(Math.max(0, seconds - elapsed) * 1000));
  }
  await yardAt(2.1);
  const walls = (await garage()).walls;
  expect(walls[0]).toBeGreaterThan(walls[1]); expect(walls[0]).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('garage-walls.png') });
  await page.reload(); await mounted();
  expect(Math.abs((await garage()).walls[0] - walls[0])).toBeLessThan(0.16);
  await yardAt(3.6);
  expect((await garage()).roof).toBe(1);
  expect((await garage()).path).toBeGreaterThan(0); expect((await garage()).path).toBeLessThan(1);
  expect((await garage()).mailbox).toBe(0);
  await page.screenshot({ path: info.outputPath('garden-path.png') });
  await yardAt(4.65);
  expect((await garage()).blooms[0]).toBe(1); expect((await garage()).mailbox).toBeLessThan(1);
  await yardAt(5.1);
  expect((await garage()).mailbox).toBe(1);
  await expect(app).toHaveAttribute('data-arrival', 'driving');
  await page.getByRole('button', { name: '再聽一次提示' }).click({ force: true });
  await expectTune('canon-in-d');
  async function at(seconds, name) {
    const elapsed = Number(await app.getAttribute('data-arrival-time'));
    await page.clock.runFor(Math.ceil(Math.max(0, seconds - elapsed) * 1000));
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  }
  await at(2.5, 'arrival-turn');
  await expect(music).toHaveAttribute('data-tune', 'canon-in-d');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  const before = await page.evaluate(() => JSON.parse(sessionStorage.getItem('town-crew:play:v1:house-build')));
  await page.reload(); await mounted();
  expect(Math.abs(Number(await app.getAttribute('data-arrival-time')) + YARD_SECONDS - before.elapsed)).toBeLessThan(0.05);
  await expect(app).toHaveAttribute('data-layout', String(round.layout));
  await page.getByRole('button', { name: '再聽一次提示' }).click({ force: true });
  await expectTune('canon-in-d');
  await at(4.4, 'parked-open-doors'); await expect(app).toHaveAttribute('data-arrival', 'parked');
  await expect(music).toHaveAttribute('data-tune', 'canon-in-d');
  await at(5.1, 'family-unloading'); await expect(app).toHaveAttribute('data-arrival', 'unloading');
  await expect(music).toHaveAttribute('data-tune', 'canon-in-d');
  await at(7.2, 'walking-to-door'); await expect(page.locator('.finish-actions')).toBeVisible();
  await at(10.1, 'garage-complete');
  await expect(app).toHaveAttribute('data-arrival', 'home');
  await expect(page.getByRole('progressbar', { includeHidden: true })).toHaveAttribute('aria-valuenow', '100');
  await page.reload(); await mounted(); await expect(app).toHaveAttribute('data-arrival', 'home');
  await page.locator('.finish-restart').click(); await page.clock.runFor(32);
  await expect(app).toHaveAttribute('data-arrival', 'waiting'); await expect(app).toHaveAttribute('data-placed', '0');
  expect(errors).toEqual([]);
});
