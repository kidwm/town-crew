import { readFile, readdir } from 'node:fs/promises';
import { samples } from '../../src/runtime/audio.ts';
import { musicTitles, openingMusic } from '../../src/runtime/music-catalog.ts';
import { test, expect } from '@playwright/test';
import { gesture } from './gesture.mjs';
import { cloudflarePreview } from './cloudflare-preview.mjs';

async function waitForOfflineReady(page) {
  await expect(page.locator('.offline-status')).toHaveAttribute('data-state', 'ready', { timeout: 45_000 });
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
}

test('a downloaded update waits for a menu click, then reloads once even offline', async ({ page, context }) => {
  const preview = await cloudflarePreview();
  const update = page.getByRole('button', { name: '立即更新', exact: true });
  try {
    await page.goto(preview.url);
    await waitForOfflineReady(page);
    await expect(update).toHaveCount(0);
    await page.getByRole('button', { name: '修馬路', exact: true }).click();
    await expect(page.locator('canvas')).toBeVisible();
    preview.publishUpdate();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistration())?.waiting?.state)).toBe('installed');
    await expect(page.locator('canvas')).toBeVisible();
    await expect(update).toHaveCount(0);
    await page.getByRole('button', { name: '回到選關', exact: true }).click();
    await expect(update).toBeVisible();
    const other = await context.newPage();
    await other.goto(preview.url);
    await expect(other.getByRole('button', { name: '立即更新' })).toBeVisible();
    await update.click();
    await expect(page.locator('.offline-status')).toContainText('請關閉其他遊戲分頁');
    await other.close();
    await preview.close();
    let loads = 0;
    page.on('load', () => { loads++; });
    await Promise.all([
      page.waitForEvent('load'),
      page.getByRole('button', { name: '重試更新' }).click(),
    ]);
    await waitForOfflineReady(page);
    await expect(update).toHaveCount(0);
    expect(loads).toBe(1);
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting)).toBeNull();
  } finally {
    await preview.close();
  }
});

test('music links open a paused player and round-trip through menu history', async ({ page }) => {
  const player = page.getByRole('dialog', { name: '關卡配樂' });
  const close = player.getByRole('button', { name: '關閉播放器' });
  await page.goto('/#music');
  await expect(player).toHaveCSS('touch-action', 'manipulation');
  await expect(player.locator('.record-rows')).toHaveCSS('touch-action', 'manipulation');
  await expect(player.getByRole('button', { name: '播放', exact: true })).toBeVisible();
  await page.reload();
  await expect(player).toBeVisible();
  await close.click();
  await expect(page).toHaveURL(/#menu$/);
  await page.getByRole('button', { name: '聽配樂' }).click();
  await expect(page).toHaveURL(/#music$/);
  await expect(player.getByText('播放中', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(player).toBeHidden();
  await page.goForward();
  await expect(player.getByRole('button', { name: '播放', exact: true })).toBeVisible();
  await close.press('Escape');
  await expect(page).toHaveURL(/#menu$/);
  await expect(player).toBeHidden();
});

test('install manifest and all home-screen icons are valid', async ({ page, browserName }) => {
  await page.goto('/');
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const response = await fetch(link.href);
    if (!response.ok) throw new Error('Manifest could not be loaded');
    return response.json();
  });
  expect(manifest.name).toBe('小小城市隊 · Town Crew');
  expect(manifest.display).toBe('standalone');
  expect(new URL(manifest.start_url, page.url()).hash).toBe('#menu');
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ sizes: '192x192', purpose: 'any' }),
    expect.objectContaining({ sizes: '512x512', purpose: 'any' }),
    expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
  ]));
  for (const icon of manifest.icons) {
    const dimensions = await page.evaluate(async src => {
      const img = new Image(); img.src = src; await img.decode();
      return `${img.naturalWidth}x${img.naturalHeight}`;
    }, icon.src);
    expect(dimensions).toBe(icon.sizes);
  }
  const appleSize = await page.evaluate(async () => {
    const img = new Image(); img.src = document.querySelector('link[rel="apple-touch-icon"]').href;
    await img.decode(); return [img.naturalWidth, img.naturalHeight];
  });
  expect(appleSize).toEqual([180, 180]);
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const { errors } = await cdp.send('Page.getAppManifest');
    expect(errors).toEqual([]);
    await cdp.detach();
  }
});

test('Cloudflare HTML redirects remain safe for offline navigation and reopening', async ({ page, context, browserName }) => {
  const preview = await cloudflarePreview();
  try {
    // Seed a legacy cache before registration, together with unrelated data.
    await page.goto(`${preview.url}/icons/town-crew.svg`);
    await page.evaluate(async () => {
      const legacy = await caches.open('town-crew:precache:legacy-test');
      await legacy.put('/legacy', new Response('legacy'));
      const unrelated = await caches.open('unrelated-app-test');
      await unrelated.put('/unrelated', new Response('keep'));
    });
    const redirect = await context.request.get(`${preview.url}/index.html`, { maxRedirects: 0 });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers().location).toBe('/');
    const previousRedirects = preview.redirects;
    await page.goto(preview.url);
    await waitForOfflineReady(page);
    expect(preview.redirects).toBeGreaterThan(previousRedirects);
    const names = await page.evaluate(() => caches.keys());
    expect(names).not.toContain('town-crew:precache:legacy-test');
    expect(names).toContain('unrelated-app-test');
    // A followed redirect must never be returned as a navigation response.
    const reload = await page.reload();
    expect(reload.fromServiceWorker()).toBe(true);
    await expect(page.locator('.mission-card')).toHaveCount(12);
    // Playwright 1.63 WebKit's offline flag kills SW responses before dispatch:
    // https://github.com/microsoft/playwright/issues/42775
    // Stop the actual origin to verify cache-only navigation without that flag.
    if (browserName === 'webkit') await preview.close();
    else await context.setOffline(true);
    const offlineReload = await page.reload();
    expect(offlineReload.fromServiceWorker()).toBe(true);
    await expect(page.locator('.mission-card')).toHaveCount(12);
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(`${preview.url}/?source=home#menu`);
    await expect(reopened.locator('.mission-card')).toHaveCount(12);
    await reopened.close();
  } finally {
    await context.setOffline(false);
    await preview.close();
  }
});

test('a missing clip prevents readiness and can be retried without reloading', async ({ page }) => {
  let unavailable = true, requests = 0;
  const preview = await cloudflarePreview({ unavailable: path => {
    if (!path.startsWith('/voice/sea-fishing/')) return false;
    requests++;
    return unavailable;
  } });
  try {
    await page.goto(preview.url);
    const retry = page.getByRole('button', { name: '重試離線下載' });
    await expect(retry).toBeVisible({ timeout: 45_000 });
    expect(requests).toBeGreaterThan(0);
    await expect(page.locator('.mission-card')).toHaveCount(12);
    unavailable = false;
    await retry.click();
    await waitForOfflineReady(page);
    const before = requests;
    // Evict one clip after installation. A controlling worker alone cannot prove readiness.
    const clip = await page.evaluate(async () => {
      const name = (await caches.keys()).find(name => name.startsWith('town-crew-precache-'));
      const cache = await caches.open(name);
      const file = (await cache.keys()).find(file => file.url.includes('/voice/sea-fishing/'));
      if (!file || !await cache.delete(file)) throw new Error('No cached recording');
      return new URL(file.url).pathname;
    });
    await page.reload();
    await waitForOfflineReady(page);
    expect(requests).toBe(before + 1);
    await preview.close();
    // Safari can request just the start of an audio file.
    expect(await page.evaluate(async url => {
      const response = await fetch(url, { headers: { Range: 'bytes=0-3' } });
      return [response.status, await response.text()];
    }, clip)).toEqual([206, 'OggS']);
  } finally {
    await preview.close();
  }
});

test('menu reloads and all previously unopened missions load offline', async ({ page, context, browserName }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const preview = browserName === 'webkit' ? await cloudflarePreview() : undefined;
  try {
    await page.goto(preview?.url ?? '/');
    await expect(page.locator('.mission-card')).toHaveCount(12);
    await waitForOfflineReady(page);
    const missions = await page.locator('.mission-card').evaluateAll(cards => cards.map(card => card.dataset.mission));
    expect(new Set(missions).size).toBe(12);
    const expected = Object.keys(musicTitles).map(tune => `/music/${tune}.mid`);
    expected.push('/music/generaluser-ensemble.sf3');
    // The effects and narration share a codec. Neither set of masters should ship.
    const assets = await readdir(new URL('../../dist/assets/', import.meta.url));
    const effects = samples.map(clip => {
      const matches = assets.filter(file => file.startsWith(clip + '-') && file.endsWith('.ogg'));
      expect(matches).toHaveLength(1);
      return '/assets/' + matches[0];
    });
    expected.push(...effects);
    for (const mission of missions) {
      const manifest = JSON.parse(await readFile(new URL(`../../src/missions/${mission}/voice-assets.json`, import.meta.url), 'utf8'));
      for (const clip of Object.values(manifest.clips)) expected.push('/' + clip.file);
    }
    const cached = await page.evaluate(async () => {
      const paths = new Set();
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          const path = new URL(request.url).pathname;
          if (path.startsWith('/voice/') || path.startsWith('/music/') || path.endsWith('.ogg') || path.endsWith('.wav')) paths.add(path);
        }
      }
      return [...paths].sort();
    });
    expect(cached).toEqual(expected.sort());
    if (preview) await preview.close();
    else await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.mission-card')).toHaveCount(12);
    await waitForOfflineReady(page);
    // Exercise the same Web Audio decoder as the game, including the tiny bobber cue.
    expect(await page.evaluate(async files => {
      const decoder = new OfflineAudioContext(1, 1, 24000);
      return Promise.all(files.map(async url => {
        const response = await fetch(url);
        const clip = await decoder.decodeAudioData(await response.arrayBuffer());
        return response.ok && clip.numberOfChannels === 1 && clip.duration > 0.1 && clip.duration < 1;
      }));
    }, effects)).toEqual(effects.map(() => true));
    await page.locator('.menu-intro h1').click();
    await expect(page.getByRole('button', { name: '背景音樂' })).toHaveAttribute('data-tune', openingMusic.menu);
    await expect(page.locator('.music-toggle')).toHaveAttribute('data-renderer', 'worker');
    await page.getByRole('button', { name: '聽配樂' }).click();
    const player = page.getByRole('dialog', { name: '關卡配樂' });
    await expect(player.locator('.record-row')).toHaveCount(Object.keys(musicTitles).length);
    await player.getByRole('button', { name: /^大黃蜂的飛行/ }).click();
    await expect(page.locator('.music-toggle')).toHaveAttribute('data-tune', 'flight-of-the-bumblebee');
    await player.getByRole('button', { name: '暫停' }).click();
    await expect(player.getByText('已暫停')).toBeVisible();
    await player.getByRole('button', { name: '關閉播放器' }).click();
    await expect(page.locator('.music-toggle')).toHaveAttribute('data-tune', openingMusic.menu);
    for (const mission of missions) {
      await page.locator(`.mission-card[data-mission="${mission}"]`).click();
      await expect(page.locator('#app')).toHaveAttribute('data-mission', mission);
      await expect(page.locator('canvas')).toBeVisible();
      await expect(page.locator('.loading')).toBeHidden();
      // The selection gesture must start the theme before any in-mission input.
      await expect(page.getByRole('button', { name: '背景音樂' })).toHaveAttribute('data-tune', openingMusic[mission]);
      await expect(page.locator('.music-toggle')).toHaveAttribute('data-renderer', 'worker');
      // All registered recordings must be precached, including unopened missions.
      const replay = page.getByRole('button', { name: '再聽一次提示' });
      if (mission === 'sea-fishing') await expect(page.locator('#app')).toHaveAttribute('data-phase', 'sail');
      await replay.click();
      await expect(replay).toHaveAttribute('data-status', 'playing');
      if (mission === 'sea-fishing') {
        await expect(page.locator('.house-instruction')).toContainText('釣魚小艇');
        const { from, to } = await gesture(page, await page.locator('.drag-hint').getAttribute('data-direction'));
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y);
        await page.mouse.up();
        await expect(page.locator('#app')).toHaveAttribute('data-phase', 'cast');
        await expect(page.locator('.house-instruction')).toHaveText('停好了！');
        await expect(replay).toHaveAttribute('data-status', 'playing');
      }
      await page.reload();
      await expect(page.locator('canvas')).toBeVisible();
      await expect(page.locator('.loading')).toBeHidden();
      await page.getByRole('button', { name: '回到選關', exact: true }).click();
      await expect(page.locator('.mission-card')).toHaveCount(12);
    }
    expect(errors).toEqual([]);
  } finally {
    await context.setOffline(false);
    await preview?.close();
  }
});

test('the illustrated menu fits its controls and keeps each mission a single target', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('.mission-card');
  await expect(cards).toHaveCount(12);
  for (const [width, height, visible] of [[1280, 720, 12], [390, 844, 8], [320, 568, 6], [844, 390, 8]]) {
    await page.setViewportSize({ width, height });
    const menu = page.locator('.town-menu');
    expect(await menu.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await expect(page.getByRole('button', { name: '背景音樂' })).toBeInViewport({ ratio: 1 });
    const full = await cards.evaluateAll(buttons => buttons.filter(button => {
      const rect = button.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight;
    }).length);
    expect(full, `${width} × ${height}`).toBeGreaterThanOrEqual(visible);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.locator('.town-menu').evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test('returning from the last mission restores its position and keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const fishing = page.getByRole('button', { name: '海上捕魚', exact: true });
  await fishing.scrollIntoViewIfNeeded();
  const offset = () => page.locator('.town-menu').evaluate(el => el.scrollTop);
  const before = await offset();
  expect(before).toBeGreaterThan(0);
  await fishing.locator('.card-art').click();
  await page.getByRole('button', { name: '回到選關', exact: true }).click();
  await expect(fishing).toBeFocused();
  await expect(fishing).toBeInViewport({ ratio: 1 });
  expect(await offset()).toBe(before);
  await fishing.press('Enter');
  await expect(page.locator('canvas')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goBack();
  await expect(fishing).toBeInViewport({ ratio: 1 });
});

test('game UI suppresses double-tap zoom and selection while allowing scrolling and repeated taps', async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  // A short viewport keeps the port on the third row below the fold.
  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto('/');
  for (const selector of ['#app', '.town-menu', '.menu-intro h1', '.menu-audio .sound', '.mission-card']) {
    await expect(page.locator(selector).first()).toHaveCSS('touch-action', 'manipulation');
  }
  for (const selector of ['.menu-intro h1', '.card-title', '.menu-intro p']) {
    await expect(page.locator(selector).first()).toHaveCSS('user-select', 'none');
  }
  await page.locator('.menu-intro h1').dblclick();
  expect(await page.evaluate(() => getSelection().toString())).toBe('');
  // The selection guard must not blanket-disable normal form editing.
  expect(await page.evaluate(() => {
    const input = document.createElement('input');
    input.value = 'Town Crew'; document.querySelector('#app').append(input);
    input.focus(); input.setSelectionRange(0, 4);
    const result = [getComputedStyle(input).userSelect, input.selectionStart, input.selectionEnd];
    input.remove(); return result;
  })).toEqual(['text', 0, 4]);
  const port = page.getByRole('button', { name: '碼頭搬貨', exact: true });
  await port.scrollIntoViewIfNeeded();
  expect(await page.locator('.town-menu').evaluate(menu => menu.scrollTop)).toBeGreaterThan(0);
  if (touch) await port.tap(); else await port.click();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('.house-instruction')).toHaveCSS('user-select', 'none');
  await expect(page.locator('.controls .home')).toHaveCSS('user-select', 'none');
  await expect(page.locator('canvas')).toHaveCSS('touch-action', 'none');
  for (const selector of ['.world', '.controls .home', '.voice-replay']) {
    await expect(page.locator(selector)).toHaveCSS('touch-action', 'manipulation');
  }
  if (touch) {
    const sound = page.locator('.controls .sound');
    const scale = () => page.evaluate(() => visualViewport.scale);
    const initial = await scale();
    await sound.tap();
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await sound.tap();
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    expect(await scale()).toBe(initial);
    const canvas = page.locator('canvas');
    await canvas.tap();
    await canvas.tap();
    expect(await scale()).toBe(initial);
  }
});
