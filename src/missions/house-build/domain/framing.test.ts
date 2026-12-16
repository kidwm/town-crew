import test from 'node:test';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { framingHarness, framingSizes } from '../../../../tests/helpers/framing.ts';
import { createHouseScene } from '../scene.ts';
import { ARRIVAL, SHOW_END, YARD_SECONDS } from './arrival.ts';
import { createHouse, leavingDuration, HOUSE, LOAD_HOME, DELIVERY_START, DELIVERY_STOP } from './house.ts';
import { DEFAULT_ROUND, ROOF_TYPES } from './round.ts';

test('house frame retains mirrored delivery, all roof lifts, empty hook and completed home', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createHouseScene(h.host, h.make);
    for (const size of framingSizes) {
      h.resize(size[0], size[1]);
      for (const layout of [0, 1] as const) for (const roof of ROOF_TYPES) {
        const round = { ...DEFAULT_ROUND, layout, roof };
        const gravel = createHouse('gravel', round);
        for (const action of ['ready', 'working'] as const) {
          scene.render({ ...gravel, action }, 0);
          h.visible('house-gravel-truck');
        }
        const delivery = createHouse('delivery-one', round); delivery.action = 'ready';
        for (const x of [DELIVERY_START, DELIVERY_STOP]) { delivery.truckX = x; scene.render(delivery, 0); h.visible('flatbed-transporter'); }
        for (let placed = 0; placed < 6; placed++) {
          const s = createHouse(placed < 3 ? 'crane-one' : 'crane-two', round); s.placed = placed;
          scene.render(s, 0); h.visible('mobile-crane');
          s.attached = true;
          for (const load of [LOAD_HOME, HOUSE, { x: -4.5, z: -2.5 }, { x: 4.8, z: -2.5 }]) {
            s.load = { ...load }; scene.render(s, 0); h.visible('mobile-crane'); h.visible(`house-part-${placed}`);
          }
        }
        const offscreen = (model: string) => {
          const { min, max } = h.bounds(model);
          assert.ok(min.x > 1 || max.x < -1, `${model} still visible at ${size}, layout ${layout}`);
        };
        for (const [phase, vehicle] of [['gravel', 'house-gravel-truck'], ['concrete', 'concrete-mixer'],
          ['delivery-one', 'flatbed-transporter'], ['delivery-two', 'flatbed-transporter']] as const) {
          scene.render(createHouse(phase, round), 0); offscreen(vehicle);
        }
        for (const [phase, vehicle] of [['gravel', 'house-gravel-truck'], ['concrete', 'concrete-mixer'],
          ['crane-one', 'flatbed-transporter'], ['crane-two', 'flatbed-transporter']] as const) {
          const s = createHouse(phase, round);
          scene.render({ ...s, action: 'leaving', elapsed: leavingDuration(s) - 0.1, placed: phase === 'crane-two' ? 6 : phase === 'crane-one' ? 3 : 0 }, 0);
          offscreen(vehicle);
          if (phase === 'crane-two') offscreen('mobile-crane');
        }
        const complete = createHouse('complete', round);
        for (const elapsed of [1.2, 2.2, 2.51, 3.7, 4.6, YARD_SECONDS, YARD_SECONDS + ARRIVAL.parked, 9.45, 12.2, SHOW_END]) {
          scene.render({ ...complete, elapsed }, 0);
          h.visible('house-part-5'); h.visible('house-garage');
          if (elapsed >= 3.7) { h.visible('house-driveway'); h.visible('house-paver-0'); }
          if (elapsed >= 4.6) { h.visible('house-paver-11'); h.visible('house-planter-0'); h.visible('house-planter-1'); }
          if (elapsed >= YARD_SECONDS) h.visible('house-mailbox');
          if (elapsed === YARD_SECONDS) offscreen('house-family-car');
          if (elapsed >= YARD_SECONDS + ARRIVAL.parked) { h.visible('house-family-car'); h.visible('house-resident-0'); }
        }
      }
    }
  })));
});
