import test from 'node:test';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { framingHarness, framingSizes } from '../../../../tests/helpers/framing.ts';
import { createScene } from '../scene.ts';
import { roadHalfWidth } from '../road-surface.ts';
import { createRoad, HAUL_EXIT, ROLLER_LEFT, ROLLER_RIGHT, marchPhrase, trafficEnd } from './road.ts';
import { defaultTuning } from './dump-truck.ts';
import { HOME, UNLOAD, CARRY_HEIGHT, reachable } from './excavator.ts';
import { DAMAGE_PATTERNS } from './round.ts';

test('fixed road frame retains both layouts, raised tools and manual travel endpoints', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createScene(h.host, h.make);
    for (const [width, height] of framingSizes) {
      h.resize(width, height);
      for (const layout of [0, 1] as const) for (const pattern of DAMAGE_PATTERNS) {
        const round = { layout, pattern }, s = createRoad('excavator', round); s.access = 'working'; s.excavator.action = 'ready';
        for (const point of [HOME, UNLOAD, ...[-2, 4.3].flatMap(x => [-3, 1.65].map(z => ({ x, y: CARRY_HEIGHT, z })))]) {
          s.excavator.bucket = reachable(point); scene.render(s, defaultTuning, 0); h.visible('excavator'); h.visible('cleanup-truck');
        }
        const haul = createRoad('haul-away', round); haul.hauler.x = HAUL_EXIT; scene.render(haul, defaultTuning, 0); h.visible('cleanup-truck');
        const dump = createRoad('dump-truck', round); dump.access = 'working'; dump.truck.phase = 'dumping'; dump.truck.elapsed = 0.5;
        scene.render(dump, defaultTuning, 0); h.visible('dump-truck');
        const roller = createRoad('roller', round); roller.access = 'working'; roller.roller.action = 'ready';
        for (const x of [ROLLER_LEFT, ROLLER_RIGHT]) { roller.roller.x = x; scene.render(roller, defaultTuning, 0); h.visible('road-roller'); }
      }
    }
  })));
});

test('both layouts send opposing traffic down the right-hand lanes and clear the truck on the second phrase', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createScene(h.host, h.make);
    for (const [width, height] of [...framingSizes, [740, 360], [320, 568], [2560, 720]]) {
      h.resize(width, height);
      for (const layout of [0, 1] as const) {
        const state = createRoad('traffic', { pattern: 'split', layout });
        const render = (elapsed: number) => scene.render({ ...state, elapsed }, defaultTuning, 0);
        render(0.85);
        const carEntry = h.bounds('passing-car');
        assert.ok(layout ? carEntry.min.x >= 1 - 1e-6 : carEntry.max.x <= -1 + 1e-6);
        render(2.4); h.visible('passing-car');
        const carLane = h.worldBounds('passing-car');
        assert.ok(layout ? carLane.max.z < 0 && carLane.min.z > -roadHalfWidth
          : carLane.min.z > 0 && carLane.max.z < roadHalfWidth);
        render(marchPhrase);
        const entry = h.bounds('road-delivery-truck');
        assert.ok(layout ? entry.max.x <= -1 + 1e-6 : entry.min.x >= 1 - 1e-6);
        render(1.5 * marchPhrase); h.visible('road-delivery-truck');
        const truckLane = h.worldBounds('road-delivery-truck');
        assert.ok(layout ? truckLane.min.z > 0 && truckLane.max.z < roadHalfWidth
          : truckLane.max.z < 0 && truckLane.min.z > -roadHalfWidth);
        render(trafficEnd - 0.03);
        const last = h.bounds('road-delivery-truck');
        assert.ok(layout ? last.min.x < 1 && last.max.x > 1 : last.max.x > -1 && last.min.x < -1);
        render(trafficEnd - 0.00001);
        const edge = h.bounds('road-delivery-truck');
        assert.ok(Math.abs((layout ? edge.min.x : -edge.max.x) - 1) < 0.001);
      }
    }
  })));
});
