import assert from 'node:assert/strict';
import test from 'node:test';
import * as road from './road-repair/domain/road.ts';
import * as truck from './road-repair/domain/dump-truck.ts';
import { roadSound } from './road-repair/session.ts';
import * as house from './house-build/domain/house.ts';
import { houseSound } from './house-build/session.ts';
import * as fire from './fire-rescue/domain/fire.ts';
import { fireSound } from './fire-rescue/session.ts';
import * as traffic from './traffic-rescue/domain/traffic.ts';
import { trafficSound } from './traffic-rescue/session.ts';
import * as police from './police-patrol/domain/police.ts';
import { policeSound } from './police-patrol/session.ts';
import * as port from './port-cargo/domain/port.ts';
import { portSound } from './port-cargo/session.ts';
import * as mountain from './mountain-clearance/domain/mountain.ts';
import { mountainSound } from './mountain-clearance/session.ts';
import * as transit from './passenger-transfer/domain/transit.ts';
import { transferSound } from './passenger-transfer/session.ts';
import * as sanitation from './sanitation/domain/sanitation.ts';
import { sanitationSound } from './sanitation/session.ts';
import * as rail from './rail-transfer/domain/rail.ts';
import { railSound } from './rail-transfer/session.ts';
import * as farm from './farm-harvest/domain/farm.ts';
import { farmSound } from './farm-harvest/session.ts';
import * as fishing from './sea-fishing/domain/fishing.ts';
import { kittenHeadLift } from './sea-fishing/domain/harbor.ts';
import { unloadStages } from './sea-fishing/domain/site.ts';
import { fishingSound } from './sea-fishing/session.ts';

function listen<S>(state: S, advance: (s: S, dt: number) => S, sound: (s: S, n: S) => string | undefined, frames: number) {
  const events: string[] = [];
  for (let i = 0; i < frames; i++) {
    const next = advance(state, 0.05);
    const cue = sound(state, next);
    if (cue) events.push(cue);
    assert.equal(sound(next, next), undefined);
    state = next;
  }
  return { state, events };
}

test('road gravel waits for visible flow even with a slower truck animation', () => {
  const tuning = { ...truck.defaultTuning, dumpDuration: 3 };
  const ready = road.advanceRoad(road.createRoad('dump-truck'), 5, tuning);
  const held = truck.input(ready.truck, { type: 'grab' }, tuning);
  const tipped = { ...ready, truck: truck.input(held, { type: 'drag', upwardPx: 100 }, tuning) };
  assert.equal(roadSound(ready, tipped, tuning), undefined);
  const lifting = road.advanceRoad(tipped, 0.7, tuning);
  const spilling = road.advanceRoad(lifting, 0.05, tuning);
  assert.equal(roadSound(tipped, lifting, tuning), undefined);
  assert.equal(roadSound(lifting, spilling, tuning), 'dump');
  assert.equal(roadSound(spilling, road.advanceRoad(spilling, 0.1, tuning), tuning), undefined);
});

test('road roller reports a completed pass only once', () => {
  const s = road.createRoad('roller-return');
  const held = { ...s, roller: road.grabRoller(s.roller) };
  assert.equal(roadSound(s, held), undefined);
  const done = { ...held, roller: road.moveRoller(held.roller, road.ROLLER_LEFT) };
  assert.equal(roadSound(held, done), 'compact');
  assert.equal(roadSound(done, done), undefined);
});

test('concrete sounds once midway through each pour, including across a pause', () => {
  const ready = listen(house.createHouse('concrete'), house.advance, houseSound, 26).state;
  const start = house.moveChute(house.grab(ready), house.POUR_TARGETS[1]);
  const pouring = listen(start, house.advance, houseSound, 13);
  assert.deepEqual(pouring.events, ['pour']);
  assert.ok(pouring.state.pours[1] < 1);
  const resume = house.grab(house.release(pouring.state, true));
  const filled = listen(resume, house.advance, houseSound, 15);
  assert.equal(filled.state.pours[1], 1);
  assert.deepEqual(filled.events, []);
  const other = house.moveChute(filled.state, house.POUR_TARGETS[0]);
  assert.deepEqual(listen(other, house.advance, houseSound, 24).events, ['pour']);
});

test('house hook waits for actual contact, then the placed panel has its own sound', () => {
  const drag = house.grab(house.createHouse('crane-one'));
  assert.equal(houseSound(drag, house.release(drag, true, true)), undefined);
  const pickup = house.release(drag, false, true);
  assert.equal(houseSound(drag, pickup), undefined);
  const lifted = listen(pickup, house.advance, houseSound, 40);
  assert.deepEqual(lifted.events, ['hook']);
  const install = house.release(house.grab(lifted.state), false, true);
  assert.deepEqual(listen(install, house.advance, houseSound, 80).events, ['placed']);
});

test('fire has one hiss per extinguished point and the kitten only mews on safe landing in either order', () => {
  const wet = fire.spray(fire.grab(fire.createFire('roof-fire')), fire.FIRES[3], 3);
  assert.deepEqual(listen(wet, fire.advance, fireSound, 80).events, ['out']);
  for (const order of [['cat', 'resident'], ['resident', 'cat']] as const) {
    let state = fire.createFire('rescue');
    for (const who of order) {
      const drag = fire.grab(state), onboard = fire.accept(drag, who);
      assert.equal(fireSound(drag, fire.release(drag, true, who)), undefined);
      assert.equal(fireSound(drag, onboard), undefined);
      const returning = listen(onboard, fire.advance, fireSound, 60);
      assert.deepEqual(returning.events, ['secured']);
      assert.equal(returning.state.action, 'unloading');
      const landing = listen(fire.resumeFire(returning.state)!, fire.advance, fireSound, 18);
      assert.deepEqual(landing.events, [who === 'cat' ? 'kitten' : 'arrived']);
      state = fire.resumeFire(landing.state)!;
    }
    assert.deepEqual(listen(state, fire.advance, fireSound, 60).events, []);
  }
});

test('traffic distinguishes a cone, an attached tow hook and moving over new debris', () => {
  const cones = traffic.grab(traffic.createTraffic('cones')), tow = traffic.grab(traffic.createTraffic('hook'));
  assert.equal(trafficSound(cones, traffic.accept(cones, 'cone-right')), 'cone');
  assert.equal(trafficSound(tow, traffic.release(tow, true, 'car-1')), undefined);
  assert.equal(trafficSound(tow, traffic.accept(tow, 'car-1')), 'connected');
  const sweep = traffic.grab(traffic.createTraffic('sweep')), cleaned = traffic.drive(sweep, 0);
  assert.equal(trafficSound(sweep, cleaned), 'sweep');
  assert.equal(trafficSound(cleaned, traffic.drive(cleaned, -1)), undefined);
});

test('police inspection changes stay quiet, door and towing respond to completed work', () => {
  assert.deepEqual(listen(police.createPolice('inspect'), police.advance, policeSound, 200).events, []);
  const door = police.drive(police.grab(police.createPolice('door'), 'van'), 1);
  assert.deepEqual(listen(door, police.advance, policeSound, 35).events, ['door']);
  assert.deepEqual(listen(police.createPolice('tow-load'), police.advance, policeSound, 200).events, ['secured']);
});

test('port hook, cargo placement and cancellation follow both crane directions', () => {
  for (const direction of ['load', 'unload'] as const) {
    const s = port.createPort(direction === 'load' ? 'load-ship' : 'unload', { direction, layout: 0, palette: 0 });
    const drag = port.grab(s);
    assert.equal(portSound(drag, port.release(drag, true)), undefined);
    const lift = port.moveLoad(drag, port.craneSource(s, 0), 0);
    const held = listen(lift, port.advance, portSound, 30);
    assert.deepEqual(held.events, ['pickup']);
    const lower = port.moveLoad(port.grab(held.state), port.craneTarget(held.state));
    assert.deepEqual(listen(lower, port.advance, portSound, 60).events, ['placed']);
  }
});

test('mountain soil flows once during tipping, with no duplicate at the end of the motion', () => {
  const s: mountain.MountainState = { ...mountain.createMountain('load-soil'), action: 'auto',
    loaderSelected: 0, loaderCarrying: true, loaderDocked: true, loaderTravel: 1, motion: 'loader-tip' };
  const start = listen(s, mountain.advance, mountainSound, 24);
  assert.deepEqual(start.events, ['pour']);
  const resumed = mountain.resumeMountain(start.state);
  assert.ok(resumed);
  assert.deepEqual(listen(resumed, mountain.advance, mountainSound, 36).events, []);
});

test('terminal choice and cancellation stay silent, taxi, bus door and loaded luggage are distinct', () => {
  const s = transit.createTransit('choose'), grab = transit.grab(s, 'taxi');
  assert.equal(transferSound(s, grab), undefined);
  assert.equal(transferSound(grab, transit.release(grab, true)), undefined);
  const taxi = transit.grab(transit.createTransit('transfer-door'), 'taxi');
  const bus = transit.grab(transit.createTransit('bus-door'), 'bus');
  assert.equal(transferSound(taxi, transit.drive(taxi, 1)), 'latch');
  assert.equal(transferSound(bus, transit.drive(bus, 1)), 'door');
  assert.deepEqual(listen(transit.createTransit('loading'), transit.advance, transferSound, 25).events, ['luggage']);
});

test('sanitation distinguishes bags, bin locks and tipping in both service orders', () => {
  for (const service of ['recycle-first', 'food-first'] as const) {
    const round = { ...sanitation.defaultRound, service };
    for (const [phase, expected] of [['bag-loading', 'bag'], ['bin-lock', 'lock'], ['food-lock', 'lock'],
      ['bin-tip', 'bag'], ['food-tip', 'scraps']] as const) {
      assert.deepEqual(listen(sanitation.createSanitation(phase, round), sanitation.advance, sanitationSound, 76).events, [expected]);
    }
  }
});

test('each recyclable has its own cue only after the cargo settles, in either pickup order', () => {
  for (const pair of sanitation.cargoPairs) {
    for (const order of [pair, [...pair].reverse()]) {
      let state = sanitation.createSanitation('recycling', { ...sanitation.defaultRound, cargo: pair });
      for (const item of order) {
        const held = sanitation.grab(state, item);
        const ready = sanitation.moveItem(held, held.positions[item], true);
        assert.equal(sanitationSound(ready, sanitation.release(ready, true)), undefined);
        const loading = sanitation.release(ready);
        assert.equal(sanitationSound(ready, loading), undefined);
        const settled = listen(loading, sanitation.advance, sanitationSound, 25);
        assert.deepEqual(settled.events, [item]);
        state = settled.state;
      }
    }
  }
});

test('rail selection, cancelled approach and partial sliding door never trigger arrival or closing', () => {
  const s = rail.createRail('choose'), held = rail.grab(s, rail.available(s)[0]);
  assert.equal(railSound(s, held), undefined);
  assert.equal(railSound(held, rail.release(held, true)), undefined);
  const parked = listen(rail.drive(held, 1), rail.advance, railSound, 28);
  assert.deepEqual(parked.events, ['parked']);
  const half = rail.drive(rail.grab(parked.state, parked.state.selected!), 0.5);
  assert.equal(railSound(parked.state, half), undefined);
  const resumed = rail.resumeRail(half)!;
  const opened = rail.drive(rail.grab(resumed, resumed.selected!), 1);
  assert.equal(railSound(resumed, opened), 'latch');
  assert.deepEqual(listen(opened, rail.advance, railSound, 180).events, ['door']);
});

test('farm plays only on forward cutting progress, plus three spaced pours per unload', () => {
  const s = farm.drive(farm.grab(farm.createFarm('cut')), 0.5);
  const paused = listen(s, farm.advance, farmSound, 40);
  assert.deepEqual(paused.events, ['stalks', 'stalks']);
  assert.deepEqual(listen(paused.state, farm.advance, farmSound, 10).events, []);
  assert.deepEqual(listen(farm.createFarm('unload'), farm.advance, farmSound, 70).events, ['grain', 'grain', 'grain']);
});

test('only the visible farm pet calls as the flatbed sets off, never on a cancelled drag or after reload', () => {
  for (const pet of ['cat', 'dog'] as const) {
    const dispatch = farm.createFarm('dispatch', { layout: 1, pet });
    const partial = farm.drive(farm.grab(dispatch), 0.5);
    const paused = listen(partial, farm.advance, farmSound, 12);
    assert.deepEqual(paused.events, []);
    const cancelled = farm.release(paused.state, true);
    assert.equal(farmSound(paused.state, cancelled), undefined);
    const hauling = farm.drive(farm.grab(farm.resumeFarm(cancelled)!), 1);
    const departed = listen(farm.release(hauling, false), farm.advance, farmSound, 18);
    assert.equal(departed.state.phase, 'depart');
    assert.deepEqual(departed.events, [pet]);
    const finish = listen(farm.resumeFarm(departed.state)!, farm.advance, farmSound, 60);
    assert.deepEqual(finish.events, []);
    assert.equal(finish.state.phase, 'complete');
  }
});

test('harbor cat calls on the first head lift only, skipping static, missed and restored poses', () => {
  const end = fishing.createFishing('complete');
  const before = fishing.advance(end, fishing.showStart + kittenHeadLift.start - 0.02);
  assert.equal(fishingSound(end, before), undefined);
  const lift = fishing.advance(fishing.resumeFishing(before)!, 0.05);
  assert.equal(fishingSound(before, lift), 'cat');
  assert.equal(fishingSound(before, lift, true), undefined);
  assert.equal(fishingSound(before, fishing.advance(before, 1)), undefined);
  assert.deepEqual(listen(fishing.resumeFishing(lift)!, fishing.advance, fishingSound, 360).events, []);
});

test('the bobber sounds once on the second dip for either fish, including across a reload', () => {
  for (const phase of ['bite', 'bite-last'] as const) {
    const first = listen(fishing.createFishing(phase), fishing.advance, fishingSound, 10);
    assert.deepEqual(first.events, []);
    const dip = listen(fishing.resumeFishing(first.state)!, fishing.advance, fishingSound, 1);
    assert.deepEqual(dip.events, ['bite']);
    const ready = listen(fishing.resumeFishing(dip.state)!, fishing.advance, fishingSound, 9);
    assert.deepEqual(ready.events, []);
    assert.equal(ready.state.phase, phase === 'bite' ? 'reel' : 'reel-last');
  }
});

test('fishing plays no splash on a cancelled cast and lands all four baskets at shelf contact', () => {
  const cast = fishing.drive(fishing.grab(fishing.createFishing('cast')), 1, -1);
  assert.equal(fishingSound(cast, fishing.release(cast, true)), undefined);
  assert.equal(fishingSound(cast, fishing.release(cast, false)), 'splash');
  for (const phase of unloadStages) {
    const landing = listen(fishing.createFishing(phase), fishing.advance, fishingSound, 37);
    assert.deepEqual(landing.events, ['basket']);
    assert.equal(landing.state.phase, phase);
    const resumed = fishing.resumeFishing(landing.state)!;
    assert.deepEqual(listen(resumed, fishing.advance, fishingSound, 18).events, []);
  }
});
