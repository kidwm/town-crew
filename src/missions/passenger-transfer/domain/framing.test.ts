import test from 'node:test';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { framingHarness, framingSizes } from '../../../../tests/helpers/framing.ts';
import { createTransferScene } from '../scene.ts';
import { advance, createTransit, currentVehicle } from './transit.ts';

test('transfer frame keeps both waiting choices and full open doors in either visiting order', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createTransferScene(h.host, h.make);
    for (const size of framingSizes) {
      h.resize(size[0], size[1]);
      for (const layout of [0, 1] as const) for (const companion of ['school', 'coach'] as const) {
        const round = { layout, palette: 0, cast: 0, companion };
        for (const seconds of [0, 2, 4.5, 7, 9.3]) {
          scene.render(advance(createTransit('coach-departure', round), seconds), seconds); h.visible('transfer-steward');
        }
        scene.render(createTransit('choose', round), 0); h.visible('transfer-taxi'); h.visible(`transfer-${companion}`);
        const luggage = createTransit('luggage', round);
        scene.render(luggage, 0);
        h.visible('transfer-suitcase');
        const bag = h.bounds('transfer-suitcase');
        assert.ok((bag.max.x - bag.min.x) * size[0] / 2 >= 12, 'visible suitcase spans at least 12 CSS pixels');
        const { from } = scene.task(luggage, 'coach');
        assert.equal(scene.hit(from.x, from.y, luggage), 'coach');
        for (const phase of ['bus-door', 'transfer-door', 'coach-door'] as const) {
          const s = createTransit(phase, round), vehicle = currentVehicle(s); s.doors[vehicle] = 1;
          scene.render(s, 0); h.visible(`transfer-${vehicle}`);
        }
      }
    }
  })));
});
