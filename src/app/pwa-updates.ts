export type UpdateStatus = 'available' | 'updating' | 'blocked' | 'error';

// The registration outlives a menu. Only a click in the current menu authorizes a reload.
export function watchGameUpdates(workers: ServiceWorkerContainer, events: EventTarget = window,
  visibility: EventTarget & { hidden: boolean } = document, online = () => navigator.onLine,
) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const changes = new EventTarget();
  let registration: ServiceWorkerRegistration | undefined;
  let candidate: ServiceWorker | null = null;
  let current = workers.controller;
  let status: UpdateStatus | undefined;
  let checking = false;
  let requested: ServiceWorker | undefined;
  let reload: (() => void) | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  function publish(next?: UpdateStatus) {
    if (status === next || signal.aborted) return;
    status = next;
    changes.dispatchEvent(new Event('change'));
  }
  function finish() {
    clearTimeout(timeout);
    requested = reload = undefined;
  }
  function sync() {
    if (signal.aborted || !registration) return;
    const next = registration.installing ?? registration.waiting;
    if (candidate !== next) {
      candidate?.removeEventListener('statechange', sync);
      candidate = next;
      candidate?.addEventListener('statechange', sync);
    }
    // The very first clients.claim() is part of installation, never an update.
    current ??= workers.controller;
    if (requested) {
      if (workers.controller === requested) {
        const refresh = reload;
        finish();
        publish('available');
        refresh?.();
      } else if (requested.state === 'redundant') {
        finish();
        publish('error');
      }
      return;
    }
    if (current && workers.controller && workers.controller !== current) publish('available');
    else if (current && registration.waiting?.state === 'installed') publish(status ?? 'available');
    else publish();
  }
  async function check() {
    sync();
    if (!registration || signal.aborted || checking || requested || !online() ||
      !workers.controller || registration.installing || registration.waiting) return;
    checking = true;
    try { await registration.update(); }
    catch { /* A failed check must not change offline readiness. */ }
    finally { checking = false; sync(); }
  }
  function watch(next: ServiceWorkerRegistration) {
    if (signal.aborted || registration === next) return;
    registration?.removeEventListener('updatefound', sync);
    registration = next;
    registration.addEventListener('updatefound', sync);
    void check();
  }
  function failed(reason: 'blocked' | 'error') {
    finish();
    publish(reason);
  }
  function apply(refresh: () => void) {
    if (signal.aborted || requested || !status) return;
    if (current && workers.controller && current !== workers.controller) return refresh();
    const waiting = registration?.waiting;
    if (waiting?.state !== 'installed') return sync();
    requested = waiting;
    reload = refresh;
    publish('updating');
    timeout = setTimeout(() => failed('error'), 15_000);
    try { waiting.postMessage('SKIP_WAITING'); }
    catch { failed('error'); }
  }
  workers.addEventListener('controllerchange', sync, { signal });
  workers.addEventListener('message', event => {
    if (!requested || event.source !== requested) return;
    if (event.data === 'game-update-blocked') failed('blocked');
    if (event.data === 'game-update-failed') failed('error');
  }, { signal });
  visibility.addEventListener('visibilitychange', () => { if (!visibility.hidden) void check(); }, { signal });
  events.addEventListener('online', check, { signal });
  events.addEventListener('pageshow', event => { if ((event as PageTransitionEvent).persisted) void check(); }, { signal });
  events.addEventListener('pagehide', event => {
    if (!(event as PageTransitionEvent).persisted) dispose();
    else if (requested) failed('error');
  }, { signal });
  function dispose() {
    lifetime.abort();
    finish();
    registration?.removeEventListener('updatefound', sync);
    candidate?.removeEventListener('statechange', sync);
  }
  return {
    watch, apply, dispose,
    observe(listener: (value?: UpdateStatus) => void, menu: AbortSignal) {
      changes.addEventListener('change', () => listener(status), { signal: menu });
      listener(status);
    },
  };
}
