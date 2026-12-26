import assert from 'node:assert/strict';
import test from 'node:test';
import { Effect } from 'effect';
import { framingHarness, framingSizes } from '../../../../tests/helpers/framing.ts';
import { createMountainScene } from '../scene.ts';
import { advance, createMountain, grab, moveLoader, release, resumeMountain, CARRY_HEIGHT, SWEEP_START, SWEEP_END } from './mountain.ts';
import { dragHintCycleLength } from '../../../runtime/drag-hint.ts';
import { roadSection } from './road.ts';

test('the car and shuttle keep to the driver’s right after mirroring and resuming the reopening', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createMountainScene(h.host, h.make);
    for (const [width, height] of framingSizes) for (const layout of [0, 1] as const) {
      h.resize(width, height);
      const round = { layout, pattern: 'spread' as const, palette: 0 };
      const start = createMountain('sweep', round);
      scene.render(start, 0);
      h.visible('mountain-car', 0);
      const { from, to } = scene.task(start);
      assert.ok(scene.hit(from.x, from.y, start));
      assert.equal(scene.driveTarget(start, to), 1);
      const waiting = h.worldBounds('mountain-car');
      const open = createMountain('reopen', round);
      scene.render(open, 0);
      assert.deepEqual(h.worldBounds('mountain-car'), waiting);
      for (const [name, time] of [['mountain-car', 3], ['transfer-bus', 11]] as const) {
        scene.render(resumeMountain({ ...open, elapsed: time })!, time);
        h.visible(name);
        const bounds = h.worldBounds(name), center = roadSection(0).center;
        assert.ok(layout === 0 ? bounds.min.z > center : bounds.max.z < center);
      }
      for (const [name, time] of [['mountain-car', 6], ['transfer-bus', 15.99]] as const) {
        scene.render({ ...open, elapsed: time }, time);
        const bounds = h.bounds(name);
        assert.ok(layout === 0 ? bounds.min.x > 1 : bounds.max.x < -1);
      }
    }
  })));
});

test('the side-on loader follows either projected drag, allows retargeting, and resumes at the same grip', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createMountainScene(h.host, h.make);
    for (const [width, height] of framingSizes) for (const layout of [0, 1] as const) {
      h.resize(width, height);
      const start = createMountain('load-soil', { layout, pattern: 'spread', palette: 0 });
      scene.render(start, 0);
      const bounds = h.bounds('mountain-skid-loader'), bucket = h.bounds('loader-bucket');
      const { from } = scene.task(start);
      assert.ok(scene.hit(from.x, from.y, start));
      const goals = scene.goals(start);
      assert.equal(goals.length, 2);
      const direction = layout === 0 ? -1 : 1;
      assert.ok(direction * (bucket.max.x + bucket.min.x - bounds.max.x - bounds.min.x) > 0);
      for (const id of [0, 1] as const) {
        const to = goals[id].point, other = goals[1 - id].point;
        const hint = scene.hint(start, dragHintCycleLength({}) * id)!;
        assert.deepEqual(hint.to, to);
        assert.equal(hint.direction, layout === 0 ? 'left' : 'right');
        assert.ok(direction * (to.x - from.x) > 40);
        const halfway = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        const target = scene.loaderTarget(start, halfway, halfway);
        assert.equal(target.id, id);
        assert.ok(target.desired > 0 && target.desired < 1);
        const moving = advance(moveLoader(grab(start), target.id, target.desired), 0.08);
        assert.ok(moving.loaderTravel > 0 && moving.dwell === 0);
        assert.equal(scene.goals(moving).length, 2);
        const moved = scene.task(moving).from;
        assert.ok(direction * (moved.x - from.x) > 1);
        const resumed = resumeMountain(release(moving, true))!;
        assert.deepEqual(scene.task(resumed).from, moved);
        assert.deepEqual(scene.loaderTarget(resumed, other, other, resumed.loaderTravel), { id: 1 - id, desired: 1 });
        const off = { x: to.x, y: to.y - height / 2 };
        assert.ok(scene.loaderTarget(moving, off, off).desired < 1);
      }
    }
  })));
});

test('mountain retains raised tools and whole vehicles through mirrored cleanup handoffs', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createMountainScene(h.host, h.make);
    for (const size of framingSizes) {
      h.resize(size[0], size[1]);
      for (const layout of [0, 1] as const) for (const pattern of ['spread', 'cluster'] as const) {
        const round = { layout, pattern, palette: 0 };
        for (const phase of ['haul', 'sweep'] as const) for (let n = 0; n <= 10; n++) {
          const s = createMountain(phase, round); s[phase === 'haul' ? 'haul' : 'swept'] = n / 10;
          scene.render(s, 0); h.visible(phase === 'haul' ? 'dump-truck' : 'street-sweeper'); assert.ok(resumeMountain(s));
        }
        const digging = createMountain('excavate', round);
        for (const x of [-2.5, 3.4]) for (const z of [-5, -0.4]) { digging.bucket = { x, y: CARRY_HEIGHT, z }; scene.render(digging, 0); h.visible('excavator'); h.visible('dump-truck'); }
        for (const id of [0, 1] as const) for (const carrying of [false, true]) for (let n = 0; n <= 10; n++) {
          const s = createMountain('load-soil', round); s.loaderSelected = id; s.loaderCarrying = carrying; s.loaderTravel = n / 10;
          scene.render(s, 0); h.visible('mountain-skid-loader'); h.visible('dump-truck');
          s.soilLoaded = [id === 0 ? 1 : 0];
          scene.render(s, 0); h.visible('mountain-skid-loader');
          if (carrying) {
            s.loaderDocked = true;
            scene.render(s, 0); h.visible('mountain-skid-loader'); h.visible('loader-bucket');
          }
        }
      }
    }
    // Brush coverage still spans every debris row after the manual route shrinks.
    for (let i = 0; i < 24; i++) { const x = -2.8 + i % 8 * 0.8 + Math.sin(i * 3) * 0.1; assert.ok(x > SWEEP_START + 0.9 && x < SWEEP_END + 0.9); }
  })));
});
