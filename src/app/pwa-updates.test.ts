import assert from 'node:assert/strict';
import test from 'node:test';
import { watchGameUpdates } from './pwa-updates.ts';

function fixture(firstVisit = false) {
  const events = new EventTarget(), visibility = Object.assign(new EventTarget(), { hidden: false });
  const sent: string[] = [], states: (string | undefined)[] = [];
  const candidate = Object.assign(new EventTarget(), {
    state: 'installing', postMessage(message: string) { sent.push(message); },
  });
  const workers = Object.assign(new EventTarget(), { controller: firstVisit ? null : new EventTarget() });
  let checks = 0, online = true, reloads = 0;
  const registration = Object.assign(new EventTarget(), {
    installing: null as typeof candidate | null, waiting: null as typeof candidate | null,
    update: async () => { checks++; },
  });
  const updates = watchGameUpdates(workers as unknown as ServiceWorkerContainer, events, visibility, () => online);
  const menu = new AbortController();
  updates.observe(status => states.push(status), menu.signal);
  return {
    updates, events, workers, registration, candidate, menu, sent, states,
    get checks() { return checks; }, get reloads() { return reloads; },
    watch() { updates.watch(registration as unknown as ServiceWorkerRegistration); },
    visible(show: boolean) { visibility.hidden = !show; visibility.dispatchEvent(new Event('visibilitychange')); },
    connect(value: boolean) { online = value; if (value) events.dispatchEvent(new Event('online')); },
    start() { registration.installing = candidate; registration.dispatchEvent(new Event('updatefound')); },
    installed() {
      registration.installing = null;
      registration.waiting = candidate;
      candidate.state = 'installed';
      candidate.dispatchEvent(new Event('statechange'));
    },
    apply() { updates.apply(() => { reloads++; }); },
    reply(data: string) { workers.dispatchEvent(Object.assign(new Event('message'), { source: candidate, data })); },
    control() {
      registration.waiting = null;
      workers.controller = candidate;
      workers.dispatchEvent(new Event('controllerchange'));
    },
  };
}

test('check at launch, foreground, reconnect and BFCache restore, coalescing concurrent checks', async () => {
  const game = fixture();
  game.watch(); game.visible(true); game.connect(true);
  assert.equal(game.checks, 1);
  await Promise.resolve();
  game.visible(false); game.connect(false); game.visible(true);
  assert.equal(game.checks, 1);
  game.connect(true);
  await Promise.resolve();
  game.visible(true);
  await Promise.resolve();
  game.events.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
  game.events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  assert.equal(game.checks, 4);
  await Promise.resolve();
  game.events.dispatchEvent(new Event('pagehide'));
  game.visible(true); game.connect(true); game.start(); game.installed();
  assert.equal(game.checks, 4);
  assert.deepEqual(game.states, [undefined]);
});

test('first install and initial claim do not prompt or reload', () => {
  const game = fixture(true);
  game.start(); game.watch(); game.installed(); game.control();
  assert.deepEqual(game.states, [undefined]);
  assert.equal(game.reloads, 0);
  game.updates.dispose();
});

test('a failed background check or install leaves the current game intact', async () => {
  const game = fixture();
  game.registration.update = async () => { throw new TypeError('network'); };
  game.watch();
  await Promise.resolve();
  game.start();
  game.registration.installing = null;
  game.candidate.state = 'redundant';
  game.candidate.dispatchEvent(new Event('statechange'));
  assert.deepEqual(game.states, [undefined]);
  game.updates.dispose();
});

test('an update found in a mission is offered upon returning and reloads once after control', () => {
  const game = fixture();
  game.watch(); game.menu.abort(); game.start(); game.installed();
  assert.deepEqual(game.states, [undefined]);
  const returned: (string | undefined)[] = [];
  game.updates.observe(status => returned.push(status), new AbortController().signal);
  assert.deepEqual(returned, ['available']);
  game.apply(); game.apply();
  assert.deepEqual(game.sent, ['SKIP_WAITING']);
  assert.equal(returned.at(-1), 'updating');
  assert.equal(game.reloads, 0);
  game.control(); game.control();
  assert.equal(game.reloads, 1);
  game.updates.dispose();
});

test('existing waiting version works offline, blocked and failed activation allow retry', () => {
  const game = fixture();
  game.connect(false); game.installed(); game.watch();
  assert.equal(game.checks, 0);
  assert.equal(game.states.at(-1), 'available');
  game.apply(); game.reply('game-update-blocked');
  assert.equal(game.states.at(-1), 'blocked');
  game.apply(); game.reply('game-update-failed');
  assert.equal(game.states.at(-1), 'error');
  assert.equal(game.reloads, 0);
  game.apply(); game.control();
  assert.equal(game.reloads, 1);
  game.updates.dispose();
});

test('activation timeout or disposal prevents late controller changes from reloading', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = fixture();
  game.installed(); game.watch(); game.apply();
  t.mock.timers.tick(15000);
  assert.equal(game.states.at(-1), 'error');
  game.apply(); game.updates.dispose(); game.control();
  assert.equal(game.reloads, 0);
});

test('putting the page in BFCache cancels an outstanding request to reload', () => {
  const game = fixture();
  game.installed(); game.watch(); game.apply();
  game.events.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
  game.control();
  game.events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  assert.equal(game.reloads, 0);
  assert.equal(game.states.at(-1), 'available');
  game.updates.dispose();
});

test('a controller change from another tab never refreshes a running mission', () => {
  const game = fixture();
  game.watch(); game.control();
  assert.equal(game.reloads, 0);
  assert.equal(game.states.at(-1), 'available');
  game.apply();
  assert.equal(game.reloads, 1);
  assert.equal(game.sent.length, 0);
  game.updates.dispose();
});
