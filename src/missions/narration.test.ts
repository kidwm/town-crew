import { voicePlan as farm } from './farm-harvest/domain/narration.ts';
import { voicePlan as fishing } from './sea-fishing/domain/narration.ts';
import { createFarm, manual as manualFarm, stages as farmStages } from './farm-harvest/domain/farm.ts';
import { createFishing, manual as manualFishing, stages as fishingStages } from './sea-fishing/domain/fishing.ts';
import { voicePlan as traffic } from './traffic-rescue/domain/narration.ts';
import { createTraffic, advance as advanceTraffic, stages as trafficStages } from './traffic-rescue/domain/traffic.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { VoicePlan } from '../runtime/voice-script.ts';
import { voicePlan as house } from './house-build/domain/narration.ts';
import { createHouse, stages as houseStages } from './house-build/domain/house.ts';
import { voicePlan as road } from './road-repair/domain/narration.ts';
import { createRoad, advanceRoad, stages as roadStages } from './road-repair/domain/road.ts';

import { voicePlan as port } from './port-cargo/domain/narration.ts';
import { createPort, missionStages } from './port-cargo/domain/port.ts';

import { voicePlan as mountain } from './mountain-clearance/domain/narration.ts';
import { advance as advanceMountain, createMountain, stages as mountainStages, type MountainState } from './mountain-clearance/domain/mountain.ts';

import { voicePlan as sanitation } from './sanitation/domain/narration.ts';
import { createSanitation, stages as sanitationStages, cargoPairs, phaseDuration, advance as advanceSanitation } from './sanitation/domain/sanitation.ts';
import { voicePlan as rail } from './rail-transfer/domain/narration.ts';
import { createRail, advance as advanceRail, duration as railDuration, stages as railStages, directions, grab as grabRail, drive as driveRail, release as releaseRail } from './rail-transfer/domain/rail.ts';
import { voicePlan as police } from './police-patrol/domain/narration.ts';
import { createPolice, advance as advancePolice, duration as policeDuration, grab as grabPolice, release as releasePolice, stages as policeStages } from './police-patrol/domain/police.ts';
import { voicePlan as transit } from './passenger-transfer/domain/narration.ts';
import { advance as advanceTransit, createTransit, currentVehicle, stages as transitStages, grab as grabTransit, drive as driveTransit } from './passenger-transfer/domain/transit.ts';

function coverage<S extends { phase: string }, Id extends string>(plan: VoicePlan<S, Id>, states: S[], phases: readonly string[], manual: (s: S) => boolean) {
  test(`${plan.mission}: every phase and configuration has an explicit narration policy`, () => {
    assert.deepEqual(Object.keys(plan.cues).sort(), [...new Set(phases)].sort());
    for (const s of states) {
      const id = plan.instruction(s);
      if (manual(s) || s.phase === 'complete') assert.ok(id, `${s.phase}: missing instruction`);
      if (id) { assert.ok(plan.cues[s.phase].includes(id), `${s.phase}/${id}: cue not hashed`); assert.ok(plan.lines[id]); }
      assert.equal(plan.feedback(s, structuredClone(s)), undefined, `${s.phase}: restored snapshots cannot synthesize success`);
    }
  });
}

coverage(farm, farmStages.map(phase => createFarm(phase)), farmStages, s => manualFarm(s.phase));
coverage(fishing, fishingStages.map(phase => createFishing(phase)), fishingStages, s => manualFishing(s.phase));
coverage(road, roadStages.map(p => advanceRoad(createRoad(p), 4)), roadStages.filter(p => p !== 'roller-return'), s => !['traffic', 'complete'].includes(s.phase));

test('road keyboard selection and carrying choose the corresponding action without changing saved state', () => {
  const s = advanceRoad(createRoad(), 4);
  assert.equal(road.instruction(s), 'dig');
  assert.equal(road.instruction({ ...s, bucketSelected: true }), 'tap-dig');
  assert.equal(road.interacting({ ...s, bucketSelected: true }), true, 'keyboard/tap selection also interrupts an old announcement');
  const carry = { ...s, excavator: { ...s.excavator, action: 'carrying' as const, carried: 0 } };
  assert.equal(road.instruction(carry), 'drop');
  assert.equal(road.instruction({ ...carry, bucketSelected: true }), 'tap-drop');
  const dumping = { ...carry, excavator: { ...carry.excavator, action: 'unloading' as const, elapsed: 0.89 } };
  assert.equal(road.feedback(dumping, advanceRoad(dumping, 0.1)), 'loaded');
  assert.equal('bucketSelected' in s, false);
});

coverage(house, houseStages.map(p => ({ ...createHouse(p), action: 'ready' as const })), houseStages, s => !['roof-color', 'decorate', 'complete'].includes(s.phase));

test('house crane prompts distinguish pickup and placement; pickup alone is not installation', () => {
  const state = { ...createHouse('crane-one'), action: 'ready' as const };
  assert.equal(house.instruction({ ...state, attached: false }), 'pickup');
  assert.equal(house.instruction({ ...state, attached: true }), 'place');
  assert.equal(house.feedback(state, { ...state, attached: true }), undefined);
  assert.equal(house.feedback(state, { ...state, placed: state.placed + 1 }), 'placed');
});

coverage(traffic, trafficStages.flatMap(p => [0, 1].map(first => ({ ...createTraffic(p, [0, 2], first ? ['wheel-lift', 'flatbed'] : ['flatbed', 'wheel-lift'], first as 0 | 1), action: 'ready' as const }))), trafficStages, s => !['collision', 'tow-arrival', 'departure', 'reopen', 'complete'].includes(s.phase));

test('traffic success waits for actual loading completion, and hook labels follow tow assignment', () => {
  const flat = createTraffic('hook', [0, 1], ['flatbed', 'wheel-lift'], 0);
  const wheel = { ...flat, firstTow: 1 as const };
  assert.equal(traffic.instruction(flat), 'hook'); assert.equal(traffic.instruction(wheel), 'lift');
  const working = { ...flat, action: 'working' as const, selected: 0 as const, elapsed: 4.45 };
  assert.equal(traffic.feedback(flat, working), undefined);
  assert.equal(traffic.feedback(working, advanceTraffic(working, 0.1)), 'loaded');
});

coverage(port, (['load', 'unload'] as const).flatMap(direction => ([0, 1] as const).flatMap(layout => missionStages(direction).map(p => createPort(p, { layout, palette: 0, direction })))), [...new Set([...missionStages('load'), ...missionStages('unload')])], s => s.action === 'ready');

test('port cues distinguish both cargo directions, attached hooks and carrying forklifts', () => {
  for (const layout of [0, 1] as const) for (const direction of ['load', 'unload'] as const) {
    const s = createPort(direction === 'load' ? 'load-ship' : 'unload', { layout, direction, palette: 0 });
    assert.equal(port.instruction(s), direction === 'load' ? 'crane-quay' : 'crane-ship');
    assert.equal(port.instruction({ ...s, craneAttached: true }), direction === 'load' ? 'place-ship' : 'place-quay');
    const fork = createPort('forklift', s.round);
    assert.equal(port.instruction(fork), direction === 'load' ? 'fork-truck' : 'fork-quay');
    assert.equal(port.instruction({ ...fork, carrying: true }), direction === 'load' ? 'deliver-quay' : 'deliver-truck');
    assert.equal(port.feedback(fork, { ...fork, carrying: true }), undefined, 'pickup is not delivery');
    assert.equal(port.feedback(fork, { ...fork, loaded: [...fork.loaded, 0] }), 'loaded');
  }
});

coverage(mountain, (['rocks-first', 'soil-first'] as const).flatMap(order => ([0, 1] as const).flatMap(layout => mountainStages.map(p => createMountain(p, { layout, pattern: 'spread', palette: 0 }, order)))), mountainStages, s => s.action === 'ready');

test('mountain loader cues follow pickup, docking and delivery', () => {
  const m = createMountain('load-soil');
  assert.equal(mountain.instruction(m), 'scoop');
  assert.equal(mountain.instruction({ ...m, loaderCarrying: true }), 'park');
  assert.equal(mountain.instruction({ ...m, loaderCarrying: true, loaderDocked: true }), 'lift');
  assert.equal(mountain.feedback(m, { ...m, loaderCarrying: true }), undefined);
  assert.equal(mountain.feedback(m, { ...m, soilLoaded: [0] }), 'loaded');
});

test('mountain success cues play once when pushing, lifting, unloading and sweeping finish', () => {
  const rock = createMountain('excavate');
  const cases: [MountainState, string][] = [
    [{ ...createMountain('push'), action: 'auto', motion: 'drive-finish', pushes: [0.97, 0] }, 'pushed'],
    [{ ...rock, action: 'auto', motion: 'lift', carried: 0, elapsed: 1.35 }, 'picked'],
    [{ ...rock, action: 'auto', motion: 'unload', carried: 0, elapsed: 1.1 }, 'loaded'],
    [{ ...createMountain('sweep'), action: 'auto', motion: 'drive-finish', swept: 0.99 }, 'clean'],
  ];
  for (const [state, cue] of cases) {
    const pending = advanceMountain(state, 0.01);
    assert.equal(mountain.feedback(state, pending), undefined, cue);
    const completed = advanceMountain(pending, 0.1);
    assert.equal(mountain.feedback(pending, completed), cue);
    assert.equal(mountain.feedback(completed, advanceMountain(completed, 0.1)), undefined, cue);
  }
});

coverage(transit, (['school', 'coach'] as const).flatMap(companion => ([0, 1] as const).flatMap(layout => transitStages.map(p => createTransit(p, { layout, palette: 0, cast: 0, companion })))), transitStages, s => s.action === 'ready');

test('transfer arrival instructions name the assigned vehicle', () => {
  for (const companion of ['school', 'coach'] as const) for (const phase of ['transfer-arrival', 'coach-arrival'] as const) {
    const s = createTransit(phase, { layout: 1, palette: 0, cast: 0, companion });
    assert.equal(transit.instruction(s), currentVehicle(s));
  }
});

test('transfer door feedback waits for the completed gesture', () => {
  const t = createTransit('bus-door'), dragging = grabTransit(t, 'bus');
  assert.equal(transit.feedback(dragging, driveTransit(dragging, 0.5)), undefined);
  assert.equal(transit.feedback(dragging, driveTransit(dragging, 1)), 'opened');
});

test('transfer luggage feedback waits for the suitcase to finish loading', () => {
  const loading = createTransit('loading');
  const moving = advanceTransit(loading, 0.5);
  assert.equal(transit.feedback(loading, moving), undefined);
  const stowed = advanceTransit(moving, 0.7);
  assert.equal(transit.feedback(moving, stowed), 'loaded');
  assert.equal(transit.feedback(stowed, advanceTransit(stowed, 0.1)), undefined);
});

coverage(police, [0, 1].flatMap(layout => policeStages.map(p => createPolice(p, { layout, color: 0, traffic: 'taxi-first' }))), policeStages, s => s.action === 'ready');

test('police narration follows the chosen motorcycle and waits for loading to finish', () => {
  const guard = createPolice('guard');
  assert.equal(police.instruction(guard), 'guard');
  const selected = grabPolice(guard, 'bike1');
  assert.equal(police.instruction(selected), 'continue');
  const cancelled = releasePolice(selected, true);
  assert.equal(police.instruction(cancelled), 'guard');
  assert.equal(police.feedback(selected, cancelled), undefined);

  const loading = createPolice('tow-load');
  const before = { ...loading, elapsed: policeDuration(loading) - 0.15 };
  const moving = advancePolice(before, 0.1);
  assert.equal(police.feedback(before, moving), undefined);
  const departed = advancePolice(moving, 0.1);
  assert.equal(departed.phase, 'depart');
  assert.equal(police.feedback(moving, departed), 'loaded');
  assert.equal(police.feedback(departed, advancePolice(departed, 0.1)), undefined);
});

coverage(rail, directions.flatMap(direction => ([0, 1] as const).flatMap(layout => [0, 1, 2, 3].flatMap(visit => railStages.map(p => createRail(p, { direction, layout, cast: 0, palette: 0 }, visit))))), railStages, s => ['choose', 'approach', 'door', 'exit'].includes(s.phase));

test('train arrival instructions name the selected train', () => {
  for (const direction of directions) for (let visit = 0; visit < 4; visit++) {
    const s = createRail('approach', { direction, layout: 0, cast: 0, palette: 0 }, visit);
    assert.equal(rail.instruction(s), s.selected);
  }
});

test('rail door cancellation is silent and opening fully announces success once', () => {
  const r = createRail('door'), held = grabRail(r, r.selected!);
  const partial = driveRail(held, 0.4);
  assert.equal(rail.feedback(partial, releaseRail(partial, true)), undefined);
  const opened = driveRail(held, 1);
  assert.equal(rail.feedback(held, opened), 'opened');
  assert.equal(rail.feedback(opened, opened), undefined);
});

test('rail seating feedback waits for destination boarding to finish', () => {
  const round = { direction: 'hsr-tram', layout: 0, palette: 0, cast: 0 } as const;
  for (const visit of [0, 1, 2, 3]) {
    const passengers = createRail('passengers', round, visit);
    const before = { ...passengers, elapsed: railDuration(passengers) - 0.15 };
    const moving = advanceRail(before, 0.1);
    assert.equal(rail.feedback(before, moving), undefined);
    const closing = advanceRail(moving, 0.1);
    assert.equal(closing.phase, 'closing');
    assert.equal(rail.feedback(moving, closing), visit < 2 ? undefined : 'boarded');
    assert.equal(rail.feedback(closing, advanceRail(closing, 0.1)), undefined);
  }
});

coverage(sanitation, (['recycle-first', 'food-first'] as const).flatMap(service => ([0, 1] as const).flatMap(layout => cargoPairs.flatMap(cargo => sanitationStages.map(p => createSanitation(p, { layout, palette: 0, cast: 0, cargo, service }))))), sanitationStages, s => s.action === 'ready');

test('sanitation waits for the collection clock and completed bin emptying, in either service order', () => {
  for (const service of ['food-first', 'recycle-first'] as const) {
    const s = { ...createSanitation('bag-loading', { layout: 0, palette: 0, cast: 0, service }), elapsed: 0.85 };
    assert.equal(sanitation.feedback(s, advanceSanitation(s, 0.01)), undefined);
    assert.equal(sanitation.feedback(s, advanceSanitation(s, 0.1)), 'loaded');
    const bin = { ...createSanitation('bin-tip', s.round), elapsed: 3.55 };
    assert.equal(sanitation.feedback(bin, advanceSanitation(bin, 0.1)), 'loaded');
    assert.equal(sanitation.instruction(createSanitation('bin-lift', s.round)), 'lift');
    assert.equal(sanitation.instruction(createSanitation('food-lift', s.round)), 'food-lift');
  }
});

test('sanitation announces a hooked bin only after it locks into place', () => {
  for (const phase of ['bin-lock', 'food-lock'] as const) {
    const start = createSanitation(phase);
    const pending = advanceSanitation(start, phaseDuration(phase) - 0.01);
    assert.equal(sanitation.feedback(start, pending), undefined);
    const hooked = advanceSanitation(pending, 0.02);
    assert.equal(sanitation.feedback(pending, hooked), 'hooked');
    assert.equal(sanitation.feedback(hooked, advanceSanitation(hooked, 0.1)), undefined);
  }
});
