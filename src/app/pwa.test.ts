import assert from 'node:assert/strict';
import test from 'node:test';
import { Effect, Exit, Fiber } from 'effect';
import { TestClock } from 'effect/testing';
import { PwaRegistrationError, prepareOfflineGame, registerWithRetry, startPwaRegistration } from './pwa.ts';

for (const succeeds of [true, false]) test(`PWA ${succeeds ? 'recovers on third attempt' : 'stops after three failures'} with 1s/2s backoff`, async () => {
  let attempts = 0; const original = new TypeError('fetch failed');
  await Effect.runPromise(Effect.gen(function* () {
    const fiber = yield* Effect.forkChild(registerWithRetry(async () => { attempts++; if (!succeeds || attempts < 3) throw original; }));
    yield* TestClock.adjust(0); assert.equal(attempts, 1);
    yield* TestClock.adjust(999); assert.equal(attempts, 1);
    yield* TestClock.adjust(1); assert.equal(attempts, 2);
    yield* TestClock.adjust(1999); assert.equal(attempts, 2);
    yield* TestClock.adjust(1); assert.equal(attempts, 3);
    const exit = yield* Fiber.await(fiber);
    assert.equal(Exit.isSuccess(exit), succeeds);
    if (Exit.isFailure(exit)) {
      const reason = exit.cause.reasons.find(r => r._tag === 'Fail');
      assert.ok(reason?.error instanceof PwaRegistrationError); assert.equal(reason.error.cause, original);
    }
    yield* TestClock.adjust(30000); assert.equal(attempts, 3);
  }).pipe(Effect.provide(TestClock.layer())));
});

for (const name of ['SecurityError', 'SyntaxError']) test(`PWA ${name} is not retried`, async () => {
  let attempts = 0; const original = new DOMException('registration denied', name);
  const exit = await Effect.runPromiseExit(registerWithRetry(async () => { attempts++; throw original; }));
  assert.ok(Exit.isFailure(exit)); assert.equal(attempts, 1);
});

test('PWA cancellation during backoff prevents later attempts', async () => {
  let attempts = 0;
  await Effect.runPromise(Effect.gen(function* () {
    const fiber = yield* Effect.forkChild(registerWithRetry(async () => { attempts++; throw new TypeError('network'); }));
    yield* TestClock.adjust(500); assert.equal(attempts, 1);
    yield* Fiber.interrupt(fiber); yield* TestClock.adjust(10000); assert.equal(attempts, 1);
  }).pipe(Effect.provide(TestClock.layer())));
});

test('PWA pagehide removes pending load listener; completed documents register immediately', async () => {
  const events = new EventTarget(); let attempts = 0;
  const stop = startPwaRegistration(async () => { attempts++; }, events, () => false);
  events.dispatchEvent(new Event('pagehide')); await stop.dispose(); events.dispatchEvent(new Event('load'));
  assert.equal(attempts, 0);
  const immediate = startPwaRegistration(async () => { attempts++; }, events, () => true);
  assert.equal(attempts, 1); await immediate.dispose();
});

test('PWA late rejection after disposal is observed without warning or retry', async () => {
  const events = new EventTarget(); let reject!: (error: Error) => void, attempts = 0, warnings = 0;
  const pending = new Promise<void>((_, fail) => { reject = fail; });
  const stop = startPwaRegistration(() => { attempts++; return pending; }, events, () => true, () => { warnings++; });
  await stop.dispose(); reject(new TypeError('late network')); await pending.catch(() => {});
  assert.equal(attempts, 1); assert.equal(warnings, 0);
});

test('PWA reports a terminal failure once and a broken diagnostic sink stays optional', async () => {
  const events = new EventTarget(); let warnings = 0, reported!: () => void;
  const ready = new Promise<void>(resolve => { reported = resolve; });
  const stop = startPwaRegistration(async () => { throw new DOMException('denied', 'SecurityError'); }, events, () => true,
    () => { warnings++; reported(); throw new Error('logger broken'); });
  await ready; await stop.dispose(); assert.equal(warnings, 1);
});

function workerFixture() {
  const checks: MessagePort[] = [];
  const worker = Object.assign(new EventTarget(), {
    state: 'installing',
    postMessage(message: string, ports: MessagePort[]) {
      assert.equal(message, 'prepare-game');
      checks.push(ports[0]);
    },
  });
  const workers = Object.assign(new EventTarget(), {
    controller: null as typeof worker | null,
    register: async () => ({ installing: worker }),
  });
  return { worker, workers, checks, prepare: (signal: AbortSignal) =>
    prepareOfflineGame(workers as unknown as ServiceWorkerContainer, '/', signal) };
}

test('PWA waits for activation, control and confirmation from the game worker', async () => {
  const { worker, workers, checks, prepare } = workerFixture();
  const pending = prepare(new AbortController().signal);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(checks.length, 0);
  worker.state = 'activated';
  worker.dispatchEvent(new Event('statechange'));
  assert.equal(checks.length, 0);
  workers.controller = worker;
  workers.dispatchEvent(new Event('controllerchange'));
  assert.equal(checks.length, 1);
  checks[0].postMessage(true);
  await pending;
});

test('PWA detects a failed install after register has resolved', async () => {
  const { worker, prepare } = workerFixture();
  const pending = prepare(new AbortController().signal);
  await new Promise<void>(resolve => setImmediate(resolve));
  worker.state = 'redundant';
  worker.dispatchEvent(new Event('statechange'));
  await assert.rejects(pending, TypeError);
});

for (const complete of [true, false]) test(`PWA offline launch checks the active cache (complete: ${complete})`, async () => {
  const { worker, workers, checks, prepare } = workerFixture();
  workers.register = async () => { throw new TypeError('offline'); };
  workers.controller = worker;
  worker.state = 'activated';
  const pending = prepare(new AbortController().signal);
  await new Promise<void>(resolve => setImmediate(resolve));
  checks[0].postMessage(complete);
  if (complete) await pending;
  else await assert.rejects(pending, TypeError);
});

test('an offline launch can still discover a waiting version on the existing registration', async () => {
  const { worker, workers, checks } = workerFixture();
  worker.state = 'activated';
  workers.controller = worker;
  workers.register = async () => { throw new TypeError('offline'); };
  const registration = { waiting: new EventTarget() };
  const offline = Object.assign(workers, { getRegistration: async () => registration });
  let observed: ServiceWorkerRegistration | undefined;
  const pending = prepareOfflineGame(offline as unknown as ServiceWorkerContainer, '/',
    new AbortController().signal, value => { observed = value; });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(observed, registration);
  checks[0].postMessage(true);
  await pending;
});

test('PWA pagehide cancels installation observation and subsequent retries', async () => {
  const { worker, workers, checks, prepare } = workerFixture();
  const events = new EventTarget(), states: string[] = [];
  const task = startPwaRegistration(prepare, events, () => true);
  task.observe(state => states.push(state), new AbortController().signal);
  await new Promise<void>(resolve => setImmediate(resolve));
  events.dispatchEvent(new Event('pagehide'));
  await task.dispose();
  workers.controller = worker;
  worker.state = 'activated';
  workers.dispatchEvent(new Event('controllerchange'));
  events.dispatchEvent(new Event('online'));
  task.retry();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(checks.length, 0);
  assert.deepEqual(states, ['preparing']);
});

test('PWA reconnect and manual retry share one job, removed menus stop observing', async () => {
  const events = new EventTarget(), menu = new AbortController(), states: string[] = [];
  let attempts = 0;
  const task = startPwaRegistration(async () => {
    if (++attempts === 1) throw new Error('storage unavailable');
  }, events, () => true, () => {});
  task.observe(status => states.push(status), menu.signal);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(states, ['preparing', 'failed']);
  menu.abort();
  const returned: string[] = [];
  task.observe(status => returned.push(status), new AbortController().signal);
  events.dispatchEvent(new Event('online'));
  task.retry();
  await new Promise<void>(resolve => setImmediate(resolve));
  events.dispatchEvent(new Event('online'));
  assert.deepEqual(states, ['preparing', 'failed']);
  assert.deepEqual(returned, ['failed', 'preparing', 'ready']);
  assert.equal(attempts, 2);
  await task.dispose();
});
