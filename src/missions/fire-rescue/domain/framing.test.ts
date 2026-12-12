import assert from 'node:assert/strict';
import test from 'node:test';
import { Effect } from 'effect';
import { framingHarness, framingSizes } from '../../../../tests/helpers/framing.ts';
import { createFireScene } from '../scene.ts';
import { driveWorldX, driveStateX } from '../drive-view.ts';
import { createFire, drive, grab, STREET_Z, DRIVE_START, ENGINE_STOP, STREET_STOP, RESCUES, ROOF_DOCK, resumeFire } from './fire.ts';

test('fire approach stays visible and inverse input preserves saved partial progress', async t => {
  const h = framingHarness(t);
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scene = yield* createFireScene(h.host, h.make);
    for (const size of framingSizes) {
      h.resize(size[0], size[1]);
      for (const phase of ['dispatch', 'ambulance'] as const) for (const amount of [0, 0.25, 0.5, 0.99, 1]) {
        const s = createFire(phase); s.action = 'ready'; s.truckX = DRIVE_START + ((phase === 'dispatch' ? ENGINE_STOP : STREET_STOP) - DRIVE_START) * amount;
        scene.render(s, 0); h.visible(phase === 'dispatch' ? 'fire-engine' : 'ambulance');
        assert.ok(Math.abs(driveStateX(s, driveWorldX(s)) - s.truckX) < 1e-9);
        assert.equal(resumeFire(s)!.truckX, s.truckX);
        const anchor = scene.screen({ x: driveWorldX(s), y: 1.5, z: phase === 'dispatch' ? 2.3 : STREET_Z });
        const planeX = (p: { x: number; y: number }) => scene.onPlane(p.x, p.y, false, 1.5, s)!.x;
        assert.ok(Math.abs(planeX(anchor) - s.truckX) < 1e-8);
        // The session uses the offset from the actual grip, now on the cab.
        const { from, to } = scene.dragHint(s)!;
        assert.ok(scene.hit(from.x, from.y, s));
        const stopped = drive(grab(s), s.truckX + planeX(to) - planeX(from));
        assert.equal(stopped.action, 'working');
        assert.equal(stopped.truckX, phase === 'dispatch' ? ENGINE_STOP : STREET_STOP);
      }
      const s = createFire('rescue');
      for (const basket of [s.basket, ROOF_DOCK, ...RESCUES.map(r => r.dock)]) { s.basket = { ...basket }; scene.render(s, 0); h.visible('aerial-fire-truck'); h.visible('fire-engine'); }
      scene.render(createFire('boarding'), 0); h.visible('ambulance'); h.visible('ambulance-stretcher');
    }
  })));
});
