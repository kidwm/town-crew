import { Data, Effect, Fiber, Schedule } from 'effect';
import { watchGameUpdates } from './pwa-updates.ts';

export class PwaRegistrationError extends Data.TaggedError('PwaRegistrationError')<{
  readonly cause: unknown;
}> {}

/** At most three attempts; only TypeError and NetworkError qualify for retry. */
export const registerWithRetry = (register: (signal: AbortSignal) => Promise<unknown>) => Effect.tryPromise({
  try: register, catch: cause => new PwaRegistrationError({ cause }),
}).pipe(Effect.retry({
  times: 2, schedule: Schedule.exponential('1 second'),
  // Browsers can also use TypeError for permanent fetch/configuration failures; keep a hard cap.
  while: error => error.cause instanceof TypeError || error.cause instanceof DOMException && error.cause.name === 'NetworkError',
}), Effect.asVoid);

type OfflineStatus = 'preparing' | 'ready' | 'failed';
export type OfflineGame = NonNullable<ReturnType<typeof registerPwa>>;

export function startPwaRegistration(register: (signal: AbortSignal) => Promise<unknown>,
  events: EventTarget = window, loaded = () => document.readyState === 'complete',
  report: (error: PwaRegistrationError) => void = error => console.warn('小小城市隊離線快取暫時無法啟用。', error),
) {
  const ready = Effect.callback<void>(resume => {
    if (loaded()) { resume(Effect.void); return; }
    const onLoad = () => resume(Effect.void);
    events.addEventListener('load', onLoad, { once: true });
    return Effect.sync(() => events.removeEventListener('load', onLoad));
  });
  const changes = new EventTarget();
  let status: OfflineStatus = 'preparing', closed = false;
  function publish(next: OfflineStatus) {
    status = next;
    changes.dispatchEvent(new Event('change'));
  }
  const prepare = ready.pipe(Effect.andThen(registerWithRetry(register)), Effect.match({
    onSuccess: () => publish('ready'),
    onFailure: error => {
      publish('failed');
      try { report(error); } catch { /* Optional diagnostics must not create an unhandled rejection. */ }
    },
  }));
  let fiber = Effect.runFork(prepare);
  function retry() {
    if (closed || status !== 'failed') return;
    publish('preparing');
    fiber = Effect.runFork(prepare);
  }
  function dispose() {
    closed = true;
    events.removeEventListener('pagehide', onHide);
    events.removeEventListener('online', retry);
    return Effect.runPromise(Fiber.interrupt(fiber));
  }
  function onHide() { void dispose(); }
  events.addEventListener('pagehide', onHide, { once: true });
  events.addEventListener('online', retry);
  return {
    dispose, retry,
    observe(listener: (status: OfflineStatus) => void, signal: AbortSignal) {
      changes.addEventListener('change', () => listener(status), { signal });
      listener(status);
    },
  };
}

// Registration resolves before the install event finishes. Only the worker
// controlling this page knows which revisions are needed by the running game.
export async function prepareOfflineGame(workers: ServiceWorkerContainer, base: string, signal: AbortSignal,
  watch?: (registration: ServiceWorkerRegistration) => void) {
  const registration = await workers.register(base + 'sw.js', { scope: base, updateViaCache: 'none' })
    .catch(async error => {
      if (!workers.controller) throw error;
      // An offline launch can still check the installed build.
      if (watch) return workers.getRegistration(base).catch(() => undefined);
    });
  signal.throwIfAborted();
  if (registration) watch?.(registration);
  const worker = workers.controller ?? registration?.active ?? registration?.installing ?? registration?.waiting;
  if (!worker) throw new TypeError('No game worker available');
  return verifyWorker(workers, worker, signal);
}

function verifyWorker(workers: ServiceWorkerContainer, worker: ServiceWorker, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(() => finish(new TypeError('Offline check timed out')), 120_000);
    function finish(error?: unknown) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      workers.removeEventListener('controllerchange', check);
      worker.removeEventListener('statechange', check);
      port1.close();
      port2.close();
      if (error) reject(error);
      else resolve();
    }
    function cancel() { finish(signal.reason); }
    function check() {
      if (worker.state === 'redundant') return finish(new TypeError('Game worker installation failed'));
      if (worker.state !== 'activated' || workers.controller !== worker) return;
      worker.removeEventListener('statechange', check);
      workers.removeEventListener('controllerchange', check);
      port1.onmessage = ({ data }) => finish(data === true ? undefined : new TypeError('Offline cache incomplete'));
      try { workers.controller.postMessage('prepare-game', [port2]); }
      catch (error) { finish(error); }
    }
    signal.addEventListener('abort', cancel, { once: true });
    workers.addEventListener('controllerchange', check);
    worker.addEventListener('statechange', check);
    check();
  });
}

export function registerPwa() {
  // Development stays on Vite's network paths so HMR is never cached.
  if (!import.meta.env?.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) return;
  let workers: ServiceWorkerContainer;
  try { workers = navigator.serviceWorker; }
  catch { return; } // Storage permissions can block even reading the container.
  const updates = watchGameUpdates(workers);
  const offline = startPwaRegistration(signal => prepareOfflineGame(workers, import.meta.env.BASE_URL, signal, updates.watch));
  return { ...offline, updates, dispose() { updates.dispose(); return offline.dispose(); } };
}
