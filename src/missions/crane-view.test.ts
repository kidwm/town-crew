import assert from 'node:assert/strict';
import test from 'node:test';
import { Effect } from 'effect';
import { framingHarness } from '../../tests/helpers/framing.ts';
import { screenDistance, type ScreenPoint } from '../runtime/crane-control.ts';
import * as house from './house-build/domain/house.ts';
import { DEFAULT_ROUND } from './house-build/domain/round.ts';
import { createHouseScene } from './house-build/scene.ts';
import * as port from './port-cargo/domain/port.ts';
import { createPortScene } from './port-cargo/scene.ts';

const sizes = [[1280, 720], [390, 844], [320, 568], [740, 360]];
const between = (a: ScreenPoint, b: ScreenPoint, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

test('house crane can reach every stack and building directly from either side of the hook', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createHouseScene(h.host, h.make);
    for (const [width, height] of sizes) for (const layout of [0, 1] as const) {
      h.resize(width, height);
      for (const phase of ['crane-one', 'crane-two'] as const) {
        let s = house.createHouse(phase, { ...DEFAULT_ROUND, layout });
        for (let step = 0; step < 6; step++) {
          scene.render(s, 0);
          const hook = scene.hookScreen(), target = scene.craneDropTarget(s);
          assert.equal(target.pickup, step % 2 === 0);
          for (const dx of [-62, 0, 62]) {
            const start = { x: hook.x + dx, y: hook.y - (dx ? 16 : 0) };
            assert.equal(scene.hit(start.x, start.y, s), 'hook');
            assert.ok(!scene.craneReached(s, start, start, start, hook));
            assert.ok(scene.craneReached(s, start, start, target, hook));
            assert.ok(scene.craneReached(s, start, start, between(start, target, 1.6), hook));
          }
          s = house.release(house.grab(s), false, true);
          for (let n = 0; n < 25 && s.action !== 'ready'; n++) s = house.advance(s, 0.1);
        }
        assert.equal(s.placed, phase === 'crane-one' ? 3 : 6);
      }
    }
  })));
});

test('port crane picks either box first and delivers both with quick and gradual drags', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createPortScene(h.host, h.make);
    for (const [width, height] of sizes) for (const layout of [0, 1] as const) for (const direction of ['load', 'unload'] as const) {
      h.resize(width, height);
      const initial = port.createPort(direction === 'load' ? 'load-ship' : 'unload', { direction, layout, palette: 0 });
      scene.render(initial, 0);
      const [left, right] = scene.sources(initial).sort((a, b) => a.x - b.x);
      const start = scene.task(initial)!.from, middle = between(left, right, 0.5);
      const dragging = port.grab(initial);
      const choice = scene.loadTarget(dragging, middle, middle, start, start);
      assert.equal(choice.id, null);
      assert.notEqual(choice.preview, undefined, `between boxes at ${width} ${direction} ${layout}`);
      const undecided = port.moveLoad(dragging, choice, choice.id);
      assert.equal(port.release(undecided, true).craneAttached, false);
      for (const box of [left, right]) {
        const slide = scene.loadTarget(undecided, box, box, middle, start);
        assert.equal(slide.id, box.id);
      }
      for (const first of [0, 1] as const) for (const dx of [0, -62, 62]) for (const steps of [1, 12, 30]) {
        let s = initial;
        for (const id of [first, 1 - first]) for (const attached of [false, true]) {
          scene.render(s, 0);
          const hook = scene.task(s)!.from, goal = attached ? scene.hint(s)!.to : scene.sources(s).find(p => p.id === id)!;
          const origin = { x: Math.round(hook.x) + dx, y: Math.round(hook.y) };
          assert.equal(scene.hit(origin.x, origin.y, s), 'hook');
          s = port.grab(s);
          let previous = origin;
          for (let n = 1; n <= steps && s.action === 'dragging'; n++) {
            const sample = between(origin, goal, n / steps);
            const p = { x: Math.round(sample.x), y: Math.round(sample.y) };
            if (screenDistance(p, origin) < 10) continue;
            const aim = scene.loadTarget(s, p, { x: p.x + hook.x - origin.x, y: p.y + hook.y - origin.y }, previous, origin);
            s = port.moveLoad(s, aim, aim.id);
            previous = p;
          }
          const context = JSON.stringify({ width, layout, direction, first, dx, steps, id, attached });
          assert.equal(s.action, attached ? 'lowering' : 'hoisting', context);
          assert.equal(s.selected, id, context);
          for (let n = 0; n < 30 && s.action !== 'ready'; n++) s = port.advance(s, 0.1);
        }
        assert.deepEqual(direction === 'load' ? s.loaded : s.unloaded, [first, 1 - first]);
      }
    }
  })));
});

function closeTo(actual: ScreenPoint, expected: ScreenPoint) {
  assert.ok(screenDistance(actual, expected) < 0.5, JSON.stringify({ actual, expected }));
}

test('house follows the press past the old high pickup, then aligns from the last visible hook and panel', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createHouseScene(h.host, h.make);
    for (const [width, height] of sizes) for (const layout of [0, 1] as const) {
      h.resize(width, height);
      let s = house.createHouse('crane-one', { ...DEFAULT_ROUND, layout });
      for (const attached of [false, true]) {
        scene.render(s, 0);
        const start = scene.hookScreen(), target = scene.craneDropTarget(s);
        const size = () => { const b = h.bounds('crane-hook'); return b.max.y - b.min.y; };
        const normal = size();
        s = house.grab(s);
        scene.render(s, 0.01);
        assert.ok(size() > normal);
        closeTo(scene.hookScreen(), start);
        if (!attached) {
          assert.equal(scene.craneReached(s, start, start, target.raised, start), false);
          assert.equal(scene.craneReached(s, start, target.raised, target.raised, start, true), true);
        }
        let previous = start, drop = 0;
        const end = attached ? 2 : 15;
        for (let n = 1; n <= end; n++) {
          const point = between(start, target, n / 20);
          assert.equal(scene.craneReached(s, start, previous, point, start), false);
          const aim = scene.craneAim(s, point, point.y - start.y);
          s = house.moveLoad(s, aim);
          scene.render(s, n / 30, aim.drop);
          closeTo(scene.hookScreen(), point);
          h.visible('mobile-crane');
          previous = point; drop = aim.drop;
        }
        assert.ok(drop > 0);
        assert.equal(scene.craneReached(s, start, previous, target, start), true);
        // A second sample and the hit can both arrive before another paint.
        s = house.moveLoad(s, { x: s.load.x + 0.3, z: s.load.z });
        s = house.release(s, false, true);
        scene.render(s, 0.6);
        closeTo(scene.hookScreen(), previous);
        const duration = attached ? 0.35 : 0.4;
        scene.render({ ...s, elapsed: duration / 2 }, 0.6 + duration / 2);
        const midway = scene.hookScreen();
        scene.render({ ...s, elapsed: duration }, 0.6 + duration);
        closeTo(midway, between(previous, scene.hookScreen(), 0.5));
        assert.ok(Math.abs(size() - normal) < 0.00001);
        for (let n = 0; n < 25 && s.action !== 'ready'; n++) s = house.advance(s, 0.1);
      }
      assert.equal(s.placed, 1);
    }
  })));
});

test('port responds before the hit threshold, moves the suspended pallet with the hook and eases out on a miss', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createPortScene(h.host, h.make);
    for (const [width, height] of sizes) for (const layout of [0, 1] as const) for (const direction of ['unload', 'load'] as const) {
      h.resize(width, height);
      let s = port.createPort(direction === 'load' ? 'load-ship' : 'unload', { direction, layout, palette: 0 });
      for (const attached of [false, true]) {
        scene.render(s, 0);
        const start = scene.task(s)!.from, goal = scene.hint(s)!.to;
        const bounds = () => h.bounds('port-pallet-0').min.y * height / 2;
        const initial = bounds();
        const origin = { ...start, x: start.x + 12 };
        const grip = { ...start, y: start.y + 5 }, pointer = { ...origin, y: origin.y + 5 };
        s = port.grab(s);
        const aim = scene.loadTarget(s, pointer, grip, origin, origin);
        assert.equal(aim.id, null);
        s = port.moveLoad(s, aim, aim.id);
        scene.render(s, 0.04, aim.drop);
        closeTo(scene.task(s)!.from, grip);
        assert.ok(Math.abs(bounds() - initial + (attached ? 5 : 0)) < 0.5);
        h.visible('mobile-crane');
        if (!attached) {
          const hit = scene.loadTarget(s, goal, { x: goal.x - 12, y: goal.y }, pointer, origin);
          s = port.moveLoad(s, { x: s.load.x + 0.3, z: s.load.z }, null);
          s = port.moveLoad(s, hit, hit.id);
          assert.equal(s.action, 'hoisting');
          scene.render(s, 0.05);
          closeTo(scene.task(s)!.from, grip);
          for (let n = 0; n < 12 && s.action !== 'ready'; n++) s = port.advance(s, 0.1);
        } else {
          s = port.release(s, true);
          scene.render(s, 0.04);
          closeTo(scene.task(s)!.from, grip);
          scene.render(s, 0.3);
          const settled = scene.task(s)!.from;
          assert.ok(settled.y < grip.y);
          const resumed = port.resumePort(s)!;
          scene.render(resumed, 0.31);
          closeTo(scene.task(resumed)!.from, settled);
          assert.ok(resumed.craneAttached);
          const next = port.grab(resumed);
          const landing = scene.hint(resumed)!.to;
          const hit = scene.loadTarget(next, landing, landing, settled, settled);
          const lowering = port.moveLoad(next, hit, hit.id);
          assert.equal(lowering.action, 'lowering');
          scene.render(lowering, 0.32);
          closeTo(scene.task(lowering)!.from, settled);
          const atStart = bounds();
          scene.render({ ...lowering, elapsed: 0.2 }, 0.52);
          const halfway = bounds();
          scene.render({ ...lowering, elapsed: 0.4 }, 0.72);
          // At the alignment endpoint the pallet is over the landing spot, still raised.
          assert.ok(Math.abs(halfway - atStart) > 0.1);
          h.visible('mobile-crane');
          h.visible('port-pallet-0');
        }
      }
    }
  })));
});
