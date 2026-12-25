/// <reference lib="webworker" />
import { clientsClaim, setCacheNameDetails } from 'workbox-core';
import { cleanupOutdatedCaches, PrecacheController, PrecacheRoute } from 'workbox-precaching';
import { RangeRequestsPlugin } from 'workbox-range-requests';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

setCacheNameDetails({ prefix: 'town-crew' });
const game = new PrecacheController({ plugins: [new RangeRequestsPlugin()] });
game.addToCacheList(self.__WB_MANIFEST);
const entries = game.getURLsToCacheKeys();

async function missingFiles() {
  const cache = await caches.open(game.strategy.cacheName);
  const stored = new Set((await cache.keys()).map(request => request.url));
  return [...entries].filter(([, key]) => !stored.has(key));
}

// Use the same Workbox strategy for initial install and later repairs. It copies
// Cloudflare's redirected /index.html response for Safari and verifies integrity
// before refilling a missing revision. Limit simultaneous downloads on tablets.
async function prepareGame(event: ExtendableEvent) {
  const missing = await missingFiles();
  if (!missing.length) return;
  for (let i = 0; i < missing.length; i += 6) {
    await Promise.all(missing.slice(i, i + 6).map(async ([url, cacheKey]) => {
      const integrity = game.getIntegrityForCacheKey(cacheKey);
      const request = new Request(url, { integrity, cache: url === cacheKey ? 'default' : 'reload' });
      await Promise.all(game.strategy.handleAll({ event, request, url: new URL(url), params: { cacheKey, integrity } }));
    }));
  }
  if ((await missingFiles()).length) throw new Error('Offline game cache is incomplete');
}

self.addEventListener('install', event => event.waitUntil(prepareGame(event)));
self.addEventListener('activate', game.activate);
cleanupOutdatedCaches();
self.importScripts('/sw-cleanup.js');
// Keep the usual waiting phase unless a player explicitly accepts the update.
clientsClaim();
registerRoute(new PrecacheRoute(game));
registerRoute(new NavigationRoute(game.createHandlerBoundToURL('index.html'), {
  allowlist: [/^\/(?:index\.html)?(?:\?.*)?$/],
}));

let checking: Promise<void> | undefined;
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING' && event.source && 'id' in event.source) {
    const sender = event.source;
    event.waitUntil((async () => {
      // Activation removes old revision keys. Another tab can still need its lazy chunks.
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (clients.some(client => client.id !== sender.id && /^\/(?:index\.html)?$/.test(new URL(client.url).pathname))) {
        sender.postMessage('game-update-blocked');
        return;
      }
      await prepareGame(event);
      await self.skipWaiting();
    })().catch(() => sender.postMessage('game-update-failed')));
    return;
  }
  const port = event.ports[0];
  if (event.data !== 'prepare-game' || !port) return;
  checking ??= prepareGame(event).finally(() => { checking = undefined; });
  event.waitUntil(checking.then(() => port.postMessage(true), () => port.postMessage(false)));
});
