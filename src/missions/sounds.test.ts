import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio, samples } from '../runtime/audio.ts';
import { oncePerDrag } from './drag-sound.ts';
import { roadSounds } from './road-repair/sounds.ts';
import { createFireAudio } from './fire-rescue/sounds.ts';
import * as road from './road-repair/domain/road.ts';
import { roadDamage } from './road-repair/domain/round.ts';
import { HAUL_DURATION } from './road-repair/domain/hauling.ts';
import { grabBucket, moveBucket, releaseBucket, tapBucketTarget, UNLOAD } from './road-repair/domain/excavator.ts';
import * as truck from './road-repair/domain/dump-truck.ts';
import { roadSound } from './road-repair/session.ts';
import * as house from './house-build/domain/house.ts';
import { houseSound, houseSounds } from './house-build/session.ts';
import { ROOF_TYPES } from './house-build/domain/round.ts';
import * as fire from './fire-rescue/domain/fire.ts';
import { fireSound } from './fire-rescue/session.ts';
import * as traffic from './traffic-rescue/domain/traffic.ts';
import { createTrafficAudio, trafficSound } from './traffic-rescue/session.ts';
import * as police from './police-patrol/domain/police.ts';
import { createPoliceAudio, policeSound } from './police-patrol/session.ts';
import * as port from './port-cargo/domain/port.ts';
import { createPortAudio, portSound } from './port-cargo/session.ts';
import * as mountain from './mountain-clearance/domain/mountain.ts';
import { createMountainAudio, mountainSound } from './mountain-clearance/session.ts';
import * as transit from './passenger-transfer/domain/transit.ts';
import { createTransferAudio, transferSound } from './passenger-transfer/session.ts';
import * as sanitation from './sanitation/domain/sanitation.ts';
import { createSanitationAudio, sanitationSound } from './sanitation/session.ts';
import * as rail from './rail-transfer/domain/rail.ts';
import { createRailAudio, railSound } from './rail-transfer/session.ts';
import * as farm from './farm-harvest/domain/farm.ts';
import { createFarmAudio, farmSound } from './farm-harvest/session.ts';
import { balePose, crop } from './farm-harvest/domain/site.ts';
import * as fishing from './sea-fishing/domain/fishing.ts';
import { crossings, kittenHeadLift } from './sea-fishing/domain/harbor.ts';
import { unloadStages } from './sea-fishing/domain/site.ts';
import { createFishingAudio, fishingSound } from './sea-fishing/session.ts';

test('every published clip is used and each mission requests shared recordings only once', async t => {
  const requested: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    requested.push(url.pathname.split('/').at(-1)!);
    return new Response(null, { status: 404 });
  });
  // Fire also sets up its continuous water source on unlock.
  const node = { connect() { return node; }, disconnect() {} };
  const context = {
    state: 'running', sampleRate: 1, currentTime: 0, destination: {},
    createBuffer: () => ({ getChannelData: () => new Float32Array(2) }),
    createBufferSource: () => ({ ...node, start() {}, stop() {} }),
    createBiquadFilter: () => ({ ...node, frequency: { value: 0 } }),
    createGain: () => ({ ...node, gain: { value: 0, setTargetAtTime() {} } }),
    async close() {},
  } as unknown as AudioContext;
  const used = new Set<string>();
  for (const [audio, count] of [
    [createAudio(roadSounds, context), 20], [createAudio(houseSounds, context), 22], [createFireAudio(context), 21],
    [createTrafficAudio(context), 31], [createPoliceAudio(context), 21], [createPortAudio(context), 25],
    [createMountainAudio(context), 24], [createTransferAudio(context), 19], [createSanitationAudio(context), 28],
    [createRailAudio(context), 17], [createFarmAudio(context), 28], [createFishingAudio(context), 32],
  ] as const) {
    requested.length = 0;
    await audio.unlock();
    assert.equal(requested.length, count, requested.join(', '));
    assert.equal(new Set(requested).size, requested.length);
    for (const file of requested) used.add(file);
    await audio.dispose();
  }
  assert.deepEqual([...used].sort(), samples.map(id => id + '.ogg').sort());
});

test('shared clips keep per-action gain, playback rate and ambience priority', async t => {
  t.mock.method(globalThis, 'fetch', async (url: URL) => new Response(url.pathname.split('/').at(-1)));
  const shots: [string, number, number][] = [];
  const ctx = {
    state: 'running', currentTime: 0, destination: {}, sampleRate: 1,
    // The fire engine also starts a continuous water buffer. Track only decoded clips.
    createBuffer: () => ({ getChannelData: () => new Float32Array(2) }),
    createBiquadFilter: () => ({ frequency: { value: 0 }, connect(node: GainNode) { return node; }, disconnect() {} }),
    async decodeAudioData(data: ArrayBuffer) { return { name: new TextDecoder().decode(data), duration: 1 }; },
    createBufferSource: () => ({
      buffer: { name: '' }, playbackRate: { value: 1 }, level: 0,
      connect(node: GainNode) { this.level = node.gain?.value; return node; },
      start() { if (this.buffer.name) shots.push([this.buffer.name, this.level, this.playbackRate.value]); },
      stop() {}, disconnect() {},
    }),
    createGain: () => ({ gain: { value: 0, setTargetAtTime() {} }, connect() {}, disconnect() {} }),
    async close() {},
  };
  const context = ctx as unknown as AudioContext;
  const station = createRailAudio(context), rescue = createTrafficAudio(context), site = createMountainAudio(context);
  const terminal = createTransferAudio(context), net = createFishingAudio(context);
  const checkpoint = createPoliceAudio(context), house = createAudio(houseSounds, context), quay = createPortAudio(context);
  const street = createAudio(roadSounds, context), engine = createFireAudio(context);
  const waste = createSanitationAudio(context), field = createFarmAudio(context);
  const outputs = [station, rescue, site, terminal, net, checkpoint, house, quay, street, engine, waste, field];
  await Promise.all(outputs.map(output => output.unlock()));
  await new Promise<void>(resolve => setImmediate(resolve));
  for (const status of ['loading', 'playing', 'idle'] as const) {
    for (const output of outputs) output.voiceStatus(status);
    checkpoint.play('towLeaves');
    house.play('bird');
    quay.play('quayLap');
    street.play('leaves');
    rescue.play('bird');
    site.play('breeze');
    terminal.play('farewellBird');
    waste.play('quietStreet');
    field.play('bird');
    station.play('leaves');
    net.play('speedboat');
    net.play('claws');
    net.play('sailboat');
    if (status !== 'idle') assert.deepEqual(shots, []);
  }
  // A second background cue cannot interrupt the first, even when they use different clips.
  assert.deepEqual(shots.splice(0), [
    'street-leaves', 'field-bird', 'quay-lap', 'street-leaves', 'field-bird',
    'pine-wind', 'field-bird', 'street-leaves', 'field-bird', 'street-leaves', 'skiff-wake',
  ].map(name => [name + '.ogg', 0.46 * 0.25, 1]));
  for (const output of outputs) output.stop();
  for (const train of rail.trains) station.play(train);
  rescue.play('connected');
  site.play('soil');
  terminal.play('schoolWait');
  terminal.play('coachWait');
  terminal.play('taxiWait');
  net.play('fill');
  ctx.currentTime = 1.15;
  rescue.play('farConnected');
  site.play('farSoil');
  net.play('fullNet');
  assert.deepEqual(shots.splice(0), [
    ['hsr.ogg', 0.46 * 0.85, 1], ['train.ogg', 0.46 * 0.85, 1], ['metro.ogg', 0.46 * 0.88, 1], ['tram.ogg', 0.46, 1],
    ['tow-hook.ogg', 0.46 * 0.72, 1], ['soil.ogg', 0.46, 1],
    ['sweeper-stop.ogg', 0.46 * (0.72 * 0.5), 1.04], ['bus-stop.ogg', 0.46 * (0.72 * 0.46), 0.95],
    ['taxi-stop.ogg', 0.46 * (0.72 * 0.55), 1], ['trawl-full.ogg', 0.46 * (0.72 * 0.76), 1.04],
    ['tow-hook.ogg', 0.46 * (0.72 * 0.84), 1], ['soil.ogg', 0.46 * 0.84, 1],
    ['trawl-full.ogg', 0.46 * 0.72, 1],
  ]);

  // Check the effective gain after the common soft-clip factor and each mission's trim.
  function check<C extends string>(output: { play(cue: C): void; stop(): void }, cue: NoInfer<C>,
    clip: string, gain: number, rate = 1) {
    output.stop();
    output.play(cue);
    assert.equal(shots.length, 1, cue);
    const [file, level, speed] = shots.pop()!;
    assert.equal(file, clip + '.ogg', cue);
    assert.ok(Math.abs(level - 0.46 * gain) < 1e-10, `${cue}: gain ${level / 0.46}, expected ${gain}`);
    assert.equal(speed, rate, cue);
  }
  for (const output of [street, house]) {
    check(output, 'seated', 'floor-seat', 0.72 * 0.72, 1.04);
    check(output, 'emptyHaul', 'school-start', 0.66, 0.97);
  }
  for (const output of [house, rescue, station]) output.stop();
  for (const status of ['loading', 'playing'] as const) {
    for (const output of [house, rescue, station]) output.voiceStatus(status);
    house.play('cat');
    house.play('dog');
    house.play('leaves');
    rescue.play('leaves');
    station.play('bird');
    assert.deepEqual(shots, []);
  }
  for (const output of [house, rescue, station]) output.voiceStatus('idle');
  check(house, 'footstep', 'shoe-landing', 0.28);
  check(house, 'cat', 'farm-cat', 0.25);
  check(house, 'dog', 'farm-dog', 0.3);
  check(house, 'leaves', 'street-leaves', 0.25);
  check(rescue, 'leaves', 'street-leaves', 0.25);
  check(station, 'bird', 'field-bird', 0.25);
  check(house, 'gravel', 'gravel', 0.72, 0.96);
  check(house, 'freightStop', 'dump-stop', 0.72 * 0.96, 0.97);
  check(quay, 'freightStop', 'dump-stop', 0.72 * 0.96, 0.97);
  check(rescue, 'lower', 'loader-lower', 0.72 * 0.93, 0.93);
  check(checkpoint, 'lower', 'loader-lower', 0.72 * 0.93, 0.93);
  check(rescue, 'bump', 'taxi-door', 0.72, 0.96);
  check(checkpoint, 'parked', 'recycle-stop', 0.72 * 0.94, 0.95);
  check(terminal, 'door', 'hsr-open', 0.72 * 0.92, 0.96);

  check(street, 'firstLower', 'hydraulic', 0.42);
  check(street, 'bird', 'field-bird', 0.25);
  check(street, 'farScoop', 'asphalt-pry', 0.88);
  check(street, 'farSecondScoop', 'asphalt-pry', 0.97 * 0.88, 0.96);
  check(street, 'farLastScoop', 'asphalt-pry', 0.9 * 0.88, 1.04);
  check(street, 'haul', 'loaded-haul', 0.85);
  check(street, 'firstRubble', 'asphalt-empty', 0.85);
  check(street, 'rubble', 'asphalt', 0.85);
  check(street, 'lastRubble', 'asphalt', 0.88 * 0.85, 0.95);
  check(engine, 'stow', 'hose-stow', 0.72 * 0.72);
  check(engine, 'rescueDock', 'basket-stop', 0.72 * 0.7);
  check(engine, 'catDock', 'basket-stop', 0.72 * (0.7 * 0.82));
  check(engine, 'engine', 'firetruck', 0.82);
  check(engine, 'dock', 'basket-stop', 0.72 * 0.82);
  check(engine, 'secured', 'tow-hook', 0.6);
  check(engine, 'catSecured', 'tow-hook', 0.6 * 0.82);
  check(engine, 'stretcherStop', 'basket-stop', 0.6768 * 0.84, 1.04);
  check(engine, 'parked', 'fire-stop', 0.72 * 0.84);
  check(engine, 'ambulanceDepart', 'sweeper-start', 0.65, 0.99);
  check(rescue, 'ambulanceDepart', 'sweeper-start', 0.65 * 0.85, 0.99);
  check(rescue, 'ambulance', 'ambulance', 0.85);
  check(rescue, 'stretcherStop', 'basket-stop', 0.6768, 1.04);
  check(rescue, 'wheelLiftDepart', 'roller-start', 0.72, 1.04);
  check(rescue, 'sweepEnd', 'debris', 0.72 * 0.76, 1.04);
  check(rescue, 'ambulanceStop', 'ambulance-stop', 0.72 * 0.85);
  check(rescue, 'open', 'rear-open', 0.72 * 0.85);
  check(rescue, 'closed', 'rear-doors', 0.72 * 0.85);
  check(rescue, 'longRamp', 'ramp-tyres', 0.72, 1.04);
  check(rescue, 'patrolStop', 'patrol-stop', 0.72 * 0.85);
  check(rescue, 'patrolDepart', 'patrol-start', 0.72 * 0.78);
  check(rescue, 'longPull', 'tow-winch', 1, 1.04);
  check(checkpoint, 'patrolStop', 'patrol-stop', 0.72 * 0.82);
  check(checkpoint, 'patrolDepart', 'patrol-start', 0.72 * 0.82);
  check(checkpoint, 'lead', 'motorbike', 0.8);
  check(checkpoint, 'hook', 'tow-hook', 0.5);
  check(checkpoint, 'reopen', 'barrier', 0.72 * 0.82);
  check(checkpoint, 'farBikeDepart', 'motorbike', 0.55 * 0.84);
  check(checkpoint, 'carOpen', 'latch', 0.65 * 0.85);
  check(checkpoint, 'carDoor', 'taxi-door', 0.72 * 0.85);
  check(checkpoint, 'taxiDepart', 'taxi-start', 0.72 * 0.85);
  check(checkpoint, 'freightDepart', 'freight-start', 0.65 * 0.85);
  check(quay, 'ship', 'deck-full', 0.92 * 0.84, 1.04);
  check(quay, 'fullShip', 'deck-full', 0.84);
  check(quay, 'fork', 'forklift', 0.84);
  check(quay, 'fruit', 'fruit-crate', 0.9);
  check(quay, 'toys', 'toy-crate', 0.9);
  check(quay, 'emptyFork', 'hydraulic', 0.5);
  check(quay, 'lowerFork', 'hydraulic', 0.38);
  check(quay, 'moored', 'ship-moor', 0.84);
  check(quay, 'farWithdraw', 'fork-out', 0.72 * 0.84);
  check(site, 'loaderWait', 'loader-stop', 0.72 * 0.6);
  check(site, 'loaderStop', 'loader-stop', 0.72 * 0.84);
  check(site, 'loaderDepart', 'school-start', 0.66, 0.97);
  check(site, 'scoopLift', 'hydraulic', 0.5);
  check(site, 'farScoopLift', 'hydraulic', 0.42);
  check(site, 'shuttleStop', 'bus-stop', 0.35);
  check(site, 'haul', 'loaded-haul', 0.85);
  check(site, 'sweep', 'brush', 0.72);
  check(site, 'sweep2', 'brush', 0.72 * 0.88);
  check(site, 'sweep3', 'brush', 0.72 * 0.76);
  check(site, 'sweep4', 'brush', 0.72 * 0.7);
  check(site, 'farPush', 'dozer', 0.72 * 0.84);
  check(site, 'farPushHeavy', 'dozer', 0.72 * 0.84, 0.96);
  check(site, 'farPushEnd', 'dozer', 0.72 * (0.84 * 0.84), 1.04);
  check(terminal, 'platformCase', 'case-settle', 0.55);
  check(terminal, 'platformStep', 'shoe-landing', 0.25);
  check(terminal, 'wheels', 'suitcase', 0.78);
  check(terminal, 'hatchOpen', 'hatch-open', 0.72 * 0.85);
  check(terminal, 'schoolStop', 'sweeper-stop', 0.72, 1.04);
  check(terminal, 'busDepart', 'bus-start', 0.85);
  check(terminal, 'schoolDepart', 'school-start', 0.85);
  check(terminal, 'coachDepart', 'bus-start', 0.96 * 0.85, 0.96);
  check(terminal, 'taxiDepart', 'taxi-start', 0.72 * 0.85);
  check(terminal, 'taxiClose', 'taxi-door', 0.72 * 0.82);
  check(waste, 'garbageStop', 'bus-stop', 0.65, 0.96);
  check(waste, 'foodDepart', 'mixer-start', 0.59, 1.01);
  check(waste, 'recycleDepart', 'excavator-start', 0.56, 1.04);
  check(waste, 'deploy', 'hydraulic', 0.8, 1.12);
  check(waste, 'spill', 'bin-spill', 0.72 * 0.84);
  check(waste, 'bird', 'field-bird', 0.25);
  check(waste, 'lower', 'hydraulic', 0.45);
  check(waste, 'farLower', 'hydraulic', 0.45 * 0.84);
  check(waste, 'secondCardboard', 'cardboard', 0.85);
  check(waste, 'secondPaper', 'newspaper', 0.85);
  check(waste, 'secondBottles', 'bottles', 0.85);
  check(waste, 'secondCans', 'cans', 0.85);
  check(waste, 'fullRoll', 'bin-roll', 0.72 * 0.65, 0.96);
  check(waste, 'farLock', 'bin-mount', 0.72 * 0.84);
  check(waste, 'farTip', 'bin-tip', 0.72 * 0.84);
  check(waste, 'farLid', 'bin-lid', 0.72 * 0.84);
  check(station, 'high-speed-stop', 'hsr-stop', 0.72 * 0.9);
  check(station, 'regional-stop', 'rail-brake', 0.72 * 0.9);
  check(station, 'high-speed-open', 'hsr-open', 0.72 * 0.9);
  check(station, 'regional-open', 'rail-open', 0.72 * 0.9);
  check(station, 'high-speed-close', 'hsr-close', 0.72 * 0.85);
  check(station, 'regional-close', 'train-door', 0.72 * 0.85);
  check(station, 'tram-close', 'tram-close', 0.72);
  check(station, 'tram-open', 'rail-open', 0.72 * 0.92, 1.08);
  check(station, 'maintenanceRun', 'tram', 0.25);
  check(field, 'tractorStop', 'loader-stop', 0.35);
  check(field, 'lastStalks', 'stalks', 0.576);
  check(field, 'farLastStalks', 'stalks', 0.4608);
  check(field, 'cat', 'farm-cat', 0.72);
  check(field, 'dog', 'farm-dog', 1);
  check(field, 'farCarry', 'school-start', 0.36, 0.97);
  check(field, 'placed', 'truck-seat', 0.77, 1.04);
  check(field, 'lastBale', 'truck-seat', 0.77, 1.04 * 0.95);
  check(field, 'farCombineTurn', 'combine-turn', 0.72 * 0.8);
  check(field, 'farTractorTurn', 'tractor-turn', 0.72 * 0.8);
  check(field, 'farTractorDepart', 'tractor-start', 0.6 * 0.8);
  check(field, 'flatbedDepart', 'grain-start', 0.52, 1.04);
  check(field, 'loaderDepart', 'school-start', 0.66, 0.97);
  check(field, 'lastRolled', 'straw', 0.9, 1.04);
  check(field, 'farLastRolled', 'straw', 0.9 * 0.8, 1.04);
  check(net, 'dockWake', 'trawl-wake', 0.5);
  check(net, 'drum', 'tow-winch', 1, 0.95);
  check(net, 'secondFish', 'second-fish', 0.84);
  check(net, 'lap', 'quay-lap', 0.25);
  check(net, 'claws', 'crab-crawl', 0.25);
  check(net, 'sailboat', 'shoal-ripple', 0.25);
  check(net, 'unfold', 'net-open', 1, 1.04);
  check(net, 'farUnfold', 'net-open', 0.8, 1.04);
  check(net, 'farDrain', 'wet-net', 0.8);
  check(net, 'farHaul', 'fish-haul', 0.72 * 0.8);
  await Promise.all(outputs.map(output => output.dispose()));
});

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

test('road hauler accelerates on departure, not on a cancelled drag', () => {
  const start = road.grabHauler(road.createRoad('haul-away'));
  const partial = road.moveHauler(start, (road.HAUL_START + road.HAUL_EXIT) / 2);
  assert.equal(roadSound(start, partial), undefined);
  assert.equal(roadSound(partial, road.releaseHauler(partial)), undefined);
  const leaving = road.moveHauler(partial, road.HAUL_EXIT);
  assert.equal(roadSound(partial, leaving), 'haul');
  assert.equal(roadSound(leaving, road.advanceRoad(road.resumeRoad(leaving), 0.1)), undefined);
});

test('an excavator brakes before parking at either work site, even across resume', () => {
  const entering = listen(road.createRoad(), road.advanceRoad, roadSound, 18);
  assert.deepEqual(entering.events, []);
  const braking = listen(road.resumeRoad(entering.state), road.advanceRoad, roadSound, 1);
  assert.deepEqual(braking.events, ['excavatorStop']);
  assert.equal(braking.state.excavator.action, 'entering');
  assert.equal(roadSound(entering.state, road.advanceRoad(entering.state, 0.3)), undefined);
  const parked = listen(road.resumeRoad(braking.state), road.advanceRoad, roadSound, 12);
  assert.deepEqual(parked.events, []);
  assert.equal(parked.state.access, 'closing-entry');
  assert.deepEqual(listen(road.resumeRoad(parked.state), road.advanceRoad, roadSound, 24).events, []);

  for (const order of ['soil-first', 'rocks-first'] as const) {
    const start = mountain.createMountain('excavator-arrival', undefined, order);
    const before = listen(start, mountain.advance, mountainSound, 33);
    assert.deepEqual(before.events, order === 'soil-first' ? ['breeze'] : []);
    const stop = listen(mountain.resumeMountain(before.state)!, mountain.advance, mountainSound, 1);
    assert.equal(stop.state.phase, 'excavator-arrival');
    assert.deepEqual(stop.events, ['excavatorStop']);
    const ready = listen(mountain.resumeMountain(stop.state)!, mountain.advance, mountainSound, 13);
    assert.equal(ready.state.phase, 'excavate');
    assert.deepEqual(ready.events, []);
  }
});

test('each asphalt sound starts before truck bed contact, once even across a skipped frame', () => {
  let state = road.advanceRoad(road.createRoad(), 5);
  for (const [i, piece] of [2, 0, 1].entries()) {
    const lifted = listen({ ...state, excavator: tapBucketTarget(state.excavator, undefined, piece) }, road.advanceRoad, roadSound, 20);
    assert.deepEqual(lifted.events, [['farScoop', 'farSecondScoop', 'lastScoop'][i]]);
    const held = moveBucket(grabBucket(lifted.state.excavator), UNLOAD);
    assert.equal(roadSound(lifted.state, { ...lifted.state, excavator: releaseBucket(held, true) }), undefined);
    const unload = { ...lifted.state, excavator: releaseBucket(held) };
    const aligned = { ...unload, excavator: { ...unload.excavator, elapsed: 0.249 } };
    assert.equal(roadSound(unload, aligned), undefined);
    const lower = { ...unload, excavator: { ...unload.excavator, elapsed: 0.25 } };
    assert.equal(roadSound(road.resumeRoad(aligned), lower), i === 0 ? 'firstLower' : undefined);
    const drop = listen(road.resumeRoad(lower), road.advanceRoad, roadSound, 10);
    assert.deepEqual(drop.events, []);
    assert.equal(roadSound(unload, drop.state), undefined);
    const at = i === 0 ? 0.8 : 0.84, cue = ['firstRubble', 'rubble', 'lastRubble'][i];
    const before = { ...drop.state, excavator: { ...drop.state.excavator, elapsed: at - 0.001 } };
    assert.equal(roadSound(drop.state, before), undefined);
    const impact = { ...before, excavator: { ...before.excavator, elapsed: at } };
    assert.equal(roadSound(road.resumeRoad(before), impact), cue);
    const landed = listen(road.resumeRoad(impact), road.advanceRoad, roadSound, 3);
    assert.deepEqual(landed.events, []);
    assert.equal(roadSound(before, landed.state), cue);
    assert.equal(roadSound(unload, landed.state), cue);
    assert.equal(landed.state.excavator.delivered.at(-1), piece);
    assert.equal(landed.state.excavator.cleared, i + 1);
    const settled = listen(road.resumeRoad(landed.state), road.advanceRoad, roadSound, 14);
    assert.deepEqual(settled.events, []);
    state = settled.state;
  }
  const departure = listen(road.resumeRoad(state), road.advanceRoad, roadSound, 50);
  assert.deepEqual(departure.events, ['excavatorDepart']);
  assert.equal(departure.state.phase, 'haul-away');
});

test('road pry depth follows the chosen piece through both layouts and all damage patterns', () => {
  for (const layout of [0, 1] as const) for (const [pattern, order, sounds] of [
    ['staggered', [1, 0, 2], ['scoop', 'farSecondScoop', 'farLastScoop']],
    ['clustered', [0, 1, 2], ['scoop', 'secondScoop', 'farLastScoop']],
    ['split', [2, 1, 0], ['scoop', 'secondScoop', 'lastScoop']],
  ] as const) {
    let state = road.advanceRoad(road.createRoad('excavator', { layout, pattern }), 5);
    const { chunks } = roadDamage(state.round);
    for (const [index, piece] of order.entries()) {
      const held = moveBucket(grabBucket(state.excavator), chunks[piece], chunks);
      assert.equal(roadSound(state, { ...state, excavator: releaseBucket(held, true, chunks) }), undefined);
      const aimed = tapBucketTarget(state.excavator, chunks, piece);
      const lifted = listen({ ...state, excavator: aimed }, road.advanceRoad, roadSound, 20);
      assert.deepEqual(lifted.events, [sounds[index]]);
      state = road.resumeRoad(lifted.state);
      const dropping = tapBucketTarget(state.excavator, chunks);
      state = road.advanceRoad({ ...state, excavator: dropping }, 2);
    }
  }
});

test('road leaves accompany the actual truck entry after hauling, skipping late frames and reloads', () => {
  for (const layout of [0, 1] as const) {
    const start = road.createRoad('haul-away', { layout, pattern: 'split' });
    const leaving = road.moveHauler(road.grabHauler(start), road.HAUL_EXIT);
    const entering = road.advanceRoad(leaving, HAUL_DURATION + 0.05);
    assert.equal(entering.phase, 'dump-truck');
    assert.equal(roadSound(leaving, entering), undefined);
    const rustle = road.advanceRoad(road.resumeRoad(entering), 0.08);
    assert.equal(roadSound(entering, rustle), 'leaves');
    assert.equal(roadSound(entering, road.advanceRoad(entering, 0.3)), undefined);
    assert.deepEqual(listen(road.resumeRoad(rustle), road.advanceRoad, roadSound, 30).events, ['dumpStop']);
  }
});

test('the road truck brakes once at 0.89 s of entry and skips the cue if already parked', () => {
  const entering = listen(road.createRoad('dump-truck'), road.advanceRoad, roadSound, 28);
  assert.equal(entering.state.truck.phase, 'entering');
  assert.deepEqual(entering.events, ['leaves']);
  const before = { ...entering.state, truck: { ...entering.state.truck, elapsed: 0.88 } };
  assert.equal(roadSound(entering.state, before), undefined);
  const braking = road.advanceRoad(road.resumeRoad(before), 0.01);
  assert.equal(roadSound(before, braking), 'dumpStop');
  assert.equal(roadSound(road.createRoad('dump-truck'), braking), 'dumpStop');
  const stop = listen(road.resumeRoad(braking), road.advanceRoad, roadSound, 7);
  assert.equal(stop.state.access, 'closing-entry');
  assert.deepEqual(stop.events, []);
  assert.equal(roadSound(before, stop.state), undefined);
  const ready = listen(road.resumeRoad(stop.state), road.advanceRoad, roadSound, 14);
  assert.equal(ready.state.access, 'working');
  assert.deepEqual(ready.events, []);
});

test('road hydraulics precede visible gravel flow even with a slower truck animation', () => {
  const tuning = { ...truck.defaultTuning, dumpDuration: 3 };
  const ready = road.advanceRoad(road.createRoad('dump-truck'), 5, tuning);
  const held = truck.input(ready.truck, { type: 'grab' }, tuning);
  const tipped = { ...ready, truck: truck.input(held, { type: 'drag', upwardPx: 100 }, tuning) };
  const drag = { ...ready, truck: held };
  assert.equal(roadSound(ready, drag, tuning), undefined);
  assert.equal(roadSound(drag, { ...drag, truck: truck.input(held, { type: 'cancel' }, tuning) }, tuning), undefined);
  assert.equal(roadSound(drag, tipped, tuning), 'lift');
  const lifting = road.advanceRoad(tipped, 0.7, tuning);
  const spilling = road.advanceRoad(lifting, 0.05, tuning);
  assert.equal(roadSound(tipped, lifting, tuning), undefined);
  assert.equal(roadSound(lifting, spilling, tuning), 'dump');
  assert.equal(roadSound(spilling, road.advanceRoad(spilling, 0.1, tuning), tuning), undefined);
});

test('empty truck beds settle before the empty truck drives away in both building missions', () => {
  const ready = road.advanceRoad(road.createRoad('dump-truck'), 5);
  const held = truck.input(ready.truck, { type: 'grab' }, truck.defaultTuning);
  const cancel = truck.input(held, { type: 'cancel' }, truck.defaultTuning);
  assert.deepEqual(listen({ ...ready, truck: cancel }, road.advanceRoad, roadSound, 12).events, []);
  const tipped = truck.input(held, { type: 'drag', upwardPx: 100 }, truck.defaultTuning);
  const filling = listen({ ...ready, truck: tipped }, road.advanceRoad, roadSound, 34);
  assert.deepEqual(filling.events, ['dump']);
  const returning = listen(road.resumeRoad(filling.state), road.advanceRoad, roadSound, 14);
  assert.equal(returning.state.truck.phase, 'lowering');
  assert.deepEqual(returning.events, ['pave']);
  const level = listen(road.resumeRoad(returning.state), road.advanceRoad, roadSound, 4);
  assert.deepEqual(level.events, ['seated']);
  assert.equal(level.state.access, 'opening-exit');
  const away = listen(road.resumeRoad(level.state), road.advanceRoad, roadSound, 12);
  assert.equal(away.state.access, 'leaving');
  assert.deepEqual(away.events, ['emptyHaul']);
  assert.deepEqual(listen(road.resumeRoad(away.state), road.advanceRoad, roadSound, 68).events, ['rollerStop']);

  const entering = listen(house.createHouse(), house.advance, houseSound, 12);
  assert.deepEqual(entering.events, []);
  const braking = listen(house.resumeHouse(entering.state)!, house.advance, houseSound, 1);
  assert.deepEqual(braking.events, ['dumpStop']);
  assert.equal(braking.state.action, 'entering');
  assert.equal(houseSound(entering.state, { ...entering.state, elapsed: 0.95 }), undefined);
  const parked = listen(house.resumeHouse(braking.state)!, house.advance, houseSound, 13);
  assert.deepEqual(parked.events, []);
  const drag = house.grab(house.resumeHouse(parked.state)!);
  assert.equal(houseSound(drag, house.release(drag, true)), undefined);
  assert.deepEqual(listen(house.release(house.dragGravel(drag, 20), true), house.advance, houseSound, 20).events, []);
  const gravel = listen(house.dragGravel(drag, 60), house.advance, houseSound, 52);
  assert.deepEqual(gravel.events, ['gravel']);
  const flat = listen(house.resumeHouse(gravel.state)!, house.advance, houseSound, 3);
  assert.deepEqual(flat.events, ['seated']);
  const quiet = listen(house.resumeHouse(flat.state)!, house.advance, houseSound, 6);
  assert.deepEqual(quiet.events, []);
  const leaving = listen(house.resumeHouse(quiet.state)!, house.advance, houseSound, 3);
  assert.deepEqual(leaving.events, ['emptyHaul']);
  const arrival = listen(house.resumeHouse(leaving.state)!, house.advance, houseSound, 33);
  assert.deepEqual(arrival.events, ['mix']);
  assert.equal(arrival.state.phase, 'concrete');
});

test('road barriers slide only at final reopening and stay quiet on reload', () => {
  const roadwork = road.createRoad('roller-return');
  const roller = road.moveRoller(road.grabRoller(roadwork.roller), road.ROLLER_LEFT);
  const gate = listen({ ...roadwork, roller }, road.advanceRoad, roadSound, 26);
  assert.equal(gate.state.access, 'opening-exit');
  assert.deepEqual(gate.events, []);
  const rolling = listen(road.resumeRoad(gate.state), road.advanceRoad, roadSound, 3);
  assert.equal(rolling.state.access, 'leaving');
  assert.deepEqual(rolling.events, ['rollerDepart']);
  const sliding = listen(road.resumeRoad(rolling.state), road.advanceRoad, roadSound, 22);
  assert.equal(sliding.state.phase, 'traffic');
  assert.deepEqual(sliding.events, []);
  const opened = listen(road.resumeRoad(sliding.state), road.advanceRoad, roadSound, 4);
  assert.equal(opened.state.phase, 'traffic');
  assert.deepEqual(opened.events, ['reopen']);
  assert.equal(roadSound(rolling.state, opened.state), 'reopen');
  assert.equal(roadSound(sliding.state, { ...opened.state, elapsed: 0.15 }), 'reopen');
  assert.equal(roadSound(rolling.state, { ...opened.state, elapsed: 0.34 }), 'reopen');
  assert.equal(roadSound(rolling.state, { ...opened.state, elapsed: 0.35 }), undefined);
  assert.equal(roadSound(sliding.state, { ...opened.state, elapsed: 0.74 }), undefined);
  assert.deepEqual(listen(road.resumeRoad(opened.state), road.advanceRoad, roadSound, 30).events, []);
  const coast = listen(mountain.createMountain('sweeper-exit'), mountain.advance, mountainSound, 3);
  assert.deepEqual(coast.events, []);
  const depart = listen(mountain.resumeMountain(coast.state)!, mountain.advance, mountainSound, 1);
  assert.deepEqual(depart.events, ['sweeperDepart']);
  assert.equal(mountainSound(coast.state, { ...coast.state, elapsed: 0.65 }), undefined);
  const pass = listen(mountain.resumeMountain(depart.state)!, mountain.advance, mountainSound, 44);
  assert.deepEqual(pass.events, ['reopen']);
  assert.deepEqual(listen(mountain.resumeMountain(pass.state)!, mountain.advance, mountainSound, 30).events, []);
});

test('mountain wind follows the car and the bird calls once as the shuttle stops in both work orders', () => {
  for (const order of ['rocks-first', 'soil-first'] as const) for (const layout of [0, 1] as const) {
    const start = mountain.createMountain('reopen', { layout, palette: 0, pattern: 'spread' }, order);
    const before = listen(start, mountain.advance, mountainSound, 127);
    assert.deepEqual(before.events, []);
    const wind = listen(mountain.resumeMountain(before.state)!, mountain.advance, mountainSound, 2);
    assert.deepEqual(wind.events, ['breeze']);
    const approach = listen(mountain.resumeMountain(wind.state)!, mountain.advance, mountainSound, 77);
    assert.deepEqual(approach.events, []);
    const slowing = listen(mountain.resumeMountain(approach.state)!, mountain.advance, mountainSound, 2);
    assert.deepEqual(slowing.events, ['shuttleStop']);
    const stop = listen(mountain.resumeMountain(slowing.state)!, mountain.advance, mountainSound, 13);
    assert.deepEqual(stop.events, ['bird']);
    assert.deepEqual(listen(mountain.resumeMountain(stop.state)!, mountain.advance, mountainSound, 110).events, []);
  }
});

test('a delayed mountain frame skips missed ambience once the shuttle leaves', () => {
  const start = mountain.createMountain('reopen');
  const at = (elapsed: number) => ({ ...start, elapsed });
  assert.equal(mountainSound(at(6.3), at(9.4)), undefined);
  assert.equal(mountainSound(at(6.3), at(10.35)), 'shuttleStop');
  assert.equal(mountainSound(at(10.34), at(10.5)), undefined);
  assert.equal(mountainSound(at(10.9), at(11)), 'bird');
  assert.equal(mountainSound(at(10.9), at(12)), undefined);
  assert.equal(mountainSound(at(6.3), at(11)), 'bird');
  assert.equal(mountainSound(at(6.3), at(12.1)), undefined);
});

test('the reopened road rustles before the truck and a bird calls during its pass, skipping missed windows', () => {
  const start = road.createRoad('traffic');
  const before = road.advanceRoad(start, 3.3);
  assert.equal(roadSound(start, before), undefined);
  const leaves = listen(road.resumeRoad(before), road.advanceRoad, roadSound, 2);
  assert.deepEqual(leaves.events, ['leaves']);
  assert.equal(roadSound(before, road.advanceRoad(before, 1.2)), undefined);
  const passing = listen(road.resumeRoad(leaves.state), road.advanceRoad, roadSound, 64);
  assert.deepEqual(passing.events, []);
  assert.equal(road.canFinishRoad(passing.state), true);
  const bird = listen(road.resumeRoad(passing.state), road.advanceRoad, roadSound, 2);
  assert.deepEqual(bird.events, ['bird']);
  assert.equal(roadSound(before, bird.state), 'bird');
  assert.equal(roadSound(passing.state, road.advanceRoad(passing.state, 0.3)), undefined);
  assert.deepEqual(listen(road.resumeRoad(bird.state), road.advanceRoad, roadSound, 55).events, []);
});

test('the roller brakes at 0.59 s and stays silent when it stops, even across a reload', () => {
  const s = road.createRoad('roller');
  const incoming = { ...s, access: 'entering' as const, roller: { ...s.roller, elapsed: 0.58 } };
  assert.equal(roadSound(s, incoming), undefined);
  const braking = road.advanceRoad(road.resumeRoad(incoming), 0.01);
  assert.equal(roadSound(incoming, braking), 'rollerStop');
  assert.equal(roadSound(incoming, road.advanceRoad(incoming, 0.5)), undefined);
  const parked = listen(road.resumeRoad(braking), road.advanceRoad, roadSound, 13);
  assert.deepEqual(parked.events, []);
  assert.equal(parked.state.roller.action, 'ready');
  assert.deepEqual(listen(road.resumeRoad(parked.state), road.advanceRoad, roadSound, 20).events, []);
});

test('the first roller pass and the final flattening each use a different sound once', () => {
  let s = road.advanceRoad(road.createRoad('roller'), 5);
  for (const end of [road.ROLLER_RIGHT, road.ROLLER_LEFT]) {
    const held = { ...s, roller: road.grabRoller(s.roller) };
    assert.equal(roadSound(s, held), undefined);
    const half = { ...held, roller: road.moveRoller(held.roller, (road.ROLLER_RIGHT + road.ROLLER_LEFT) / 2) };
    assert.equal(roadSound(held, half), undefined);
    const done = { ...half, roller: road.moveRoller(half.roller, end) };
    assert.equal(roadSound(half, done), end === road.ROLLER_RIGHT ? 'compact' : 'finish');
    s = road.advanceRoad(road.resumeRoad(done), 0.55);
    assert.equal(roadSound(done, s), undefined);
  }
});

test('the garden bird, family car brake, doors and first footstep follow the saved clock once per family', () => {
  for (const family of [0, 1, 2] as const) for (const layout of [0, 1] as const) {
    const start = house.createHouse('complete', { ...house.createHouse().round, family, layout });
    let state = start;
    for (const [at, cue] of [[5.6, 'bird'], [8.28, 'carStop'], [9.05, 'carOpen'], [10.1, 'footstep'], [11.215, 'carClose']] as const) {
      const before = { ...state, elapsed: at - 0.05 };
      assert.equal(houseSound(state, before), undefined);
      assert.equal(houseSound(before, { ...before, elapsed: at }), cue);
      const sound = listen(house.resumeHouse(before)!, house.advance, houseSound, 2);
      assert.deepEqual(sound.events, [cue]);
      state = house.resumeHouse(sound.state)!;
    }
    assert.deepEqual(listen(state, house.advance, houseSound, 90).events, ['leaves']);
  }
});

test('the family pet reacts once when turning at the house, with no call for an empty or missed visit', () => {
  for (const pet of ['none', 'cat', 'dog'] as const) {
    const start = house.createHouse('complete', { ...house.createHouse().round, pet });
    const path = { ...start, elapsed: 12.69 };
    const breeze = { ...start, elapsed: 12.7 };
    assert.equal(houseSound(house.resumeHouse(path)!, breeze), pet === 'none' ? 'leaves' : undefined);
    assert.equal(houseSound(path, { ...start, elapsed: 12.9 }), undefined);
    const walking = { ...start, elapsed: 14.61 };
    assert.equal(houseSound(house.resumeHouse(breeze)!, walking), undefined);
    const turning = { ...start, elapsed: 14.62 };
    assert.equal(houseSound(house.resumeHouse(walking)!, turning), pet === 'none' ? undefined : pet);
    assert.equal(houseSound(walking, { ...start, elapsed: 15 }), undefined);
    assert.deepEqual(listen(house.resumeHouse(turning)!, house.advance, houseSound, 20).events, []);
  }
});

test('a delayed arrival skips the bird near the garage and never brakes after parking', () => {
  const before = { ...house.createHouse('complete'), elapsed: 5.5 };
  const at = (elapsed: number) => houseSound(before, { ...before, elapsed });
  assert.equal(at(8.27), undefined);
  assert.equal(at(8.28), 'carStop');
  assert.equal(at(8.8), undefined);
  assert.equal(at(9.05), 'carOpen');
  assert.equal(at(10.1), 'footstep');
  assert.equal(at(10.4), undefined);
  assert.equal(at(11.215), 'carClose');
});

test('mixer drum rolls once during entry, not while waiting or restarting a pour', () => {
  const before = listen(house.createHouse('concrete'), house.advance, houseSound, 5);
  assert.deepEqual(before.events, []);
  const roll = listen(house.resumeHouse(before.state)!, house.advance, houseSound, 1);
  assert.deepEqual(roll.events, ['mix']);
  assert.equal(roll.state.elapsed, 0.3);
  assert.deepEqual(listen(house.resumeHouse(roll.state)!, house.advance, houseSound, 54).events, []);
});

test('concrete sounds at 15% of each pour, including across a pause', () => {
  const ready = listen(house.createHouse('concrete'), house.advance, houseSound, 26).state;
  const start = house.moveChute(house.grab(ready), house.POUR_TARGETS[1]);
  const early = listen(start, house.advance, houseSound, 3);
  assert.deepEqual(early.events, []);
  assert.ok(early.state.pours[1] < 0.15);
  const pouring = listen(early.state, house.advance, houseSound, 1);
  assert.deepEqual(pouring.events, ['pour']);
  assert.ok(pouring.state.pours[1] >= 0.15 && pouring.state.pours[1] < 0.2);
  const resume = house.grab(house.resumeHouse(house.release(pouring.state, true))!);
  const filled = listen(resume, house.advance, houseSound, 24);
  assert.equal(filled.state.pours[1], 1);
  assert.deepEqual(filled.events, []);
  const other = house.moveChute(filled.state, house.POUR_TARGETS[0]);
  assert.deepEqual(listen(other, house.advance, houseSound, 24).events, ['pour']);
});

test('only the last filled zone cuts off the stream, including a resumed partial pour', () => {
  for (const last of [0, 1, 2]) {
    const ready = listen(house.createHouse('concrete'), house.advance, houseSound, 26).state;
    const pours = house.POUR_TARGETS.map((_, i) => i === last ? 0.8 : 1);
    const held = house.moveChute(house.grab({ ...ready, pours }), house.POUR_TARGETS[last]);
    const paused = house.release(held, true);
    assert.equal(houseSound(held, paused), undefined);
    const partial = listen(house.grab(house.resumeHouse(paused)!), house.advance, houseSound, 4);
    assert.deepEqual(partial.events, []);
    const full = listen(partial.state, house.advance, houseSound, 1);
    assert.deepEqual(full.events, ['pourEnd']);
    assert.deepEqual(listen(house.resumeHouse(full.state)!, house.advance, houseSound, 16).events, []);
  }
});

test('the mixer leaves once after all three pours and the settling pause, even across resume', () => {
  const ready = listen(house.createHouse('concrete'), house.advance, houseSound, 26).state;
  let held = house.grab(ready);
  for (const target of house.POUR_TARGETS) {
    const filled = listen(house.moveChute(held, target), house.advance, houseSound, 24);
    assert.deepEqual(filled.events, filled.state.action === 'working' ? ['pour', 'pourEnd'] : ['pour']);
    held = filled.state;
  }
  assert.equal(held.action, 'working');
  const waiting = listen(house.resumeHouse(held)!, house.advance, houseSound, 15);
  assert.deepEqual(waiting.events, []);
  const leaving = listen(house.resumeHouse(waiting.state)!, house.advance, houseSound, 4);
  assert.equal(leaving.state.action, 'leaving');
  assert.deepEqual(leaving.events, ['mixerDepart']);
  assert.deepEqual(listen(house.resumeHouse(leaving.state)!, house.advance, houseSound, 40).events, ['bird']);
});

test('a house bird and rustling leaves distinguish the two flatbed approaches before the driving prompt', () => {
  for (const layout of [0, 1] as const) for (const phase of ['delivery-one', 'delivery-two'] as const) {
    const round = { ...house.createHouse().round, layout };
    const start = house.createHouse(phase, round);
    const before = listen(start, house.advance, houseSound, 3);
    assert.deepEqual(before.events, []);
    const sound = listen(house.resumeHouse(before.state)!, house.advance, houseSound, 1);
    assert.deepEqual(sound.events, [phase === 'delivery-one' ? 'bird' : 'leaves']);
    assert.equal(houseSound(before.state, { ...start, elapsed: 0.35 }), undefined);
    const ready = listen(house.resumeHouse(sound.state)!, house.advance, houseSound, 22);
    assert.equal(ready.state.action, 'ready');
    assert.deepEqual(ready.events, []);
  }
});

test('each house delivery brakes at the parking mark before the crane handoff', () => {
  for (const phase of ['delivery-one', 'delivery-two'] as const) for (const layout of [0, 1] as const) {
    const approach = listen(house.createHouse(phase, { ...house.createHouse().round, layout }), house.advance, houseSound, 26);
    assert.deepEqual(approach.events, [phase === 'delivery-one' ? 'bird' : 'leaves']);
    const partial = house.drive(house.grab(approach.state), -2);
    const paused = house.release(partial, true);
    assert.equal(houseSound(partial, paused), undefined);
    const held = house.grab(house.resumeHouse(paused)!);
    const park = house.drive(held, house.DELIVERY_STOP);
    assert.equal(park.truckX, house.DELIVERY_STOP);
    assert.equal(houseSound(held, park), 'freightStop');
    const before = listen(house.resumeHouse(park)!, house.advance, houseSound, 11);
    assert.deepEqual(before.events, []);
    const stopped = listen(house.resumeHouse(before.state)!, house.advance, houseSound, 2);
    assert.equal(house.isCrane(stopped.state), true);
    assert.deepEqual(stopped.events, []);
    assert.deepEqual(listen(house.resumeHouse(stopped.state)!, house.advance, houseSound, 12).events, []);
  }
});

test('house hook waits for actual contact, then the placed panel has its own sound', () => {
  const drag = house.grab(house.createHouse('crane-one'));
  assert.equal(houseSound(drag, house.release(drag, true, true)), undefined);
  const pickup = house.release(drag, false, true);
  assert.equal(houseSound(drag, pickup), undefined);
  const above = listen(pickup, house.advance, houseSound, 7);
  assert.deepEqual(above.events, []);
  const attached = listen(house.resumeHouse(above.state)!, house.advance, houseSound, 2);
  assert.deepEqual(attached.events, ['hook']);
  const lifted = listen(house.resumeHouse(attached.state)!, house.advance, houseSound, 31);
  assert.deepEqual(lifted.events, []);
  const install = house.release(house.grab(lifted.state), false, true);
  const aligned = listen(install, house.advance, houseSound, 6);
  assert.deepEqual(aligned.events, []);
  assert.deepEqual(listen(aligned.state, house.advance, houseSound, 74).events, ['lower', 'wall']);
});

test('all six house pieces settle once by part type across roof styles, even after a reload', () => {
  for (const roof of ROOF_TYPES) {
    const cues = ['wall', 'backWall', 'floor', 'wall', 'backWall', 'roof'];
    for (const [placed, cue] of cues.entries()) {
      const wall = cue === 'wall' || cue === 'backWall';
      const round = { ...house.createHouse().round, roof };
      const part = { ...house.createHouse(placed < 3 ? 'crane-one' : 'crane-two', round), placed };
      const pickup = house.release(house.grab(part), false, true);
      const before = listen(pickup, house.advance, houseSound, 7);
      assert.deepEqual(before.events, []);
      const attached = listen(house.resumeHouse(before.state)!, house.advance, houseSound, 2);
      assert.deepEqual(attached.events, [wall ? 'hook' : 'hookHeavy']);
      const lifted = listen(house.resumeHouse(attached.state)!, house.advance, houseSound, 30);
      assert.deepEqual(lifted.events, []);
      const held = house.grab(lifted.state);
      const install = house.release(held, false, true);
      const align = listen(install, house.advance, houseSound, 6);
      assert.deepEqual(align.events, []);
      const above = listen(house.resumeHouse(align.state)!, house.advance, houseSound, 15);
      assert.deepEqual(above.events, [cue === 'backWall' ? 'lowerBack' : wall ? 'lower' : 'lowerHeavy']);
      const at = cue === 'floor' ? 1.11 : 1.08;
      const beforeContact = { ...above.state, elapsed: at - 0.001 };
      const contact = { ...above.state, elapsed: at };
      assert.equal(houseSound(above.state, beforeContact), undefined);
      assert.equal(houseSound(house.resumeHouse(beforeContact)!, contact), cue);
      const seated = listen(house.resumeHouse(contact)!, house.advance, houseSound, 4);
      assert.deepEqual(seated.events, []);
      assert.equal(seated.state.placed, placed + 1);
      assert.equal(houseSound(install, seated.state), cue);
      assert.deepEqual(listen(house.resumeHouse(seated.state)!, house.advance, houseSound, 6).events, []);
    }
  }
});

test('outriggers retract only at final crane departure in the house and both port routes', () => {
  for (const phase of ['crane-one', 'crane-two'] as const) {
    const last = { ...house.createHouse(phase), placed: phase === 'crane-one' ? 2 : 5, attached: true };
    const install = house.release(house.grab(last), false, true);
    const leaving = listen(install, house.advance, houseSound, 33);
    assert.deepEqual(leaving.events, ['lowerHeavy', phase === 'crane-one' ? 'floor' : 'roof']);
    const first = phase === 'crane-one';
    const before = listen(house.resumeHouse(leaving.state)!, house.advance, houseSound, first ? 4 : 17);
    assert.deepEqual(before.events, first ? [] : ['retract']);
    const truck = listen(house.resumeHouse(before.state)!, house.advance, houseSound, 2);
    assert.deepEqual(truck.events, ['emptyTruck']);
    assert.deepEqual(listen(house.resumeHouse(truck.state)!, house.advance, houseSound, 32).events, []);
  }
  for (const direction of ['load', 'unload'] as const) {
    const round = { direction, layout: 0, palette: 0 } as const;
    const before = listen(port.createPort('crane-exit', round), port.advance, portSound, 12);
    assert.deepEqual(before.events, []);
    const folded = listen(port.resumePort(before.state)!, port.advance, portSound, 5);
    assert.deepEqual(folded.events, ['retract']);
    const rolling = listen(port.resumePort(folded.state)!, port.advance, portSound, 13);
    assert.deepEqual(rolling.events, []);
    const leaving = listen(port.resumePort(rolling.state)!, port.advance, portSound, 2);
    assert.deepEqual(leaving.events, ['craneDepart']);
    assert.deepEqual(listen(port.resumePort(leaving.state)!, port.advance, portSound, 60).events, direction === 'unload' ? ['quayLap'] : []);
  }
});

test('each fire splashes only at first steam, even after a short pass, cancellation and resume', () => {
  for (const [id, point] of fire.FIRES.entries()) {
    const held = fire.grab(fire.createFire(id === 3 ? 'roof-fire' : 'ground-fire'));
    const wet = fire.spray(held, point, id);
    assert.equal(fireSound(held, wet), undefined);
    const skim = fire.advance(wet, 0.05);
    assert.equal(fireSound(wet, skim), undefined);
    const paused = fire.release(skim, true);
    assert.equal(fireSound(skim, paused), undefined);
    const continued = fire.spray(fire.grab(fire.resumeFire(paused)!), point, id);
    const edge = fire.advance(continued, 0.04);
    assert.equal(fireSound(continued, edge), undefined);
    assert.equal(edge.fires[id], 0.95);
    const first = listen(edge, fire.advance, fireSound, 1);
    assert.deepEqual(first.events, [id === 3 ? 'roofHit' : 'hit']);
    const away = fire.spray(first.state, point, null);
    assert.equal(fireSound(first.state, away), undefined);
    const again = fire.spray(away, point, id);
    assert.deepEqual(listen(again, fire.advance, fireSound, 2).events, []);
    const resumed = fire.grab(fire.resumeFire(fire.release(again, true))!);
    const finish = listen(fire.spray(resumed, point, id), fire.advance, fireSound, 80);
    assert.deepEqual(finish.events, [id === 3 ? 'roofOut' : 'out']);
  }
});

test('the empty basket returns silently after extinguishing the roof fire, even across a reload', () => {
  const wet = fire.spray(fire.grab(fire.createFire('roof-fire')), fire.FIRES[3], 3);
  const returning = listen(wet, fire.advance, fireSound, 40);
  assert.deepEqual(returning.events, ['roofHit', 'roofOut']);
  assert.equal(returning.state.action, 'returning');
  assert.equal(returning.state.passenger, null);
  const empty = listen(fire.resumeFire(returning.state)!, fire.advance, fireSound, 30);
  assert.deepEqual(empty.events, []);
  assert.equal(empty.state.action, 'ready');
});

test('basket descent follows the passenger and the kitten only mews on safe landing in either order', () => {
  for (const order of [['cat', 'resident'], ['resident', 'cat']] as const) {
    let state = fire.createFire('rescue');
    for (const who of order) {
      const drag = fire.grab(state), onboard = fire.accept(drag, who);
      assert.equal(fireSound(drag, fire.release(drag, true, who)), undefined);
      assert.equal(fireSound(drag, onboard), undefined);
      const approach = listen(onboard, fire.advance, fireSound, 3);
      assert.deepEqual(approach.events, []);
      const stopped = listen(fire.resumeFire(approach.state)!, fire.advance, fireSound, 1);
      assert.equal(stopped.state.elapsed, 0.2);
      assert.deepEqual(stopped.events, [who === 'cat' ? 'catDock' : 'rescueDock']);
      const boarding = listen(fire.resumeFire(stopped.state)!, fire.advance, fireSound, 27);
      assert.deepEqual(boarding.events, [who === 'cat' ? 'catSecured' : 'secured']);
      const descending = listen(fire.resumeFire(boarding.state)!, fire.advance, fireSound, 3);
      assert.deepEqual(descending.events, [who === 'cat' ? 'catDescend' : 'descend']);
      const returning = listen(fire.resumeFire(descending.state)!, fire.advance, fireSound, 26);
      assert.deepEqual(returning.events, []);
      assert.equal(returning.state.action, 'unloading');
      const landing = listen(fire.resumeFire(returning.state)!, fire.advance, fireSound, 10);
      assert.deepEqual(landing.events, [who === 'cat' ? 'kitten' : 'arrived']);
      state = fire.resumeFire(landing.state)!;
    }
    const stowing = listen(state, fire.advance, fireSound, 42);
    assert.equal(stowing.state.phase, 'stowing');
    assert.deepEqual(stowing.events, ['stow', 'retract', 'convoy']);
    assert.deepEqual(listen(stowing.state, fire.advance, fireSound, 36).events, ['ambulance']);
  }
});

test('hose coupling starts 50 ms before contact, without replay on resume', () => {
  const held = fire.grab(fire.createFire('hose'));
  assert.equal(fireSound(held, fire.release(held, true, 'hydrant')), undefined);
  const approach = listen(fire.accept(held, 'hydrant'), fire.advance, fireSound, 7);
  assert.deepEqual(approach.events, []);
  const friction = { ...approach.state, elapsed: 0.4 };
  assert.equal(fireSound(fire.resumeFire(approach.state)!, friction), 'connected');
  const seated = listen(fire.resumeFire(friction)!, fire.advance, fireSound, 2);
  assert.deepEqual(seated.events, []);
  assert.deepEqual(seated.state.hose, fire.HYDRANT);
  const ready = listen(fire.resumeFire(seated.state)!, fire.advance, fireSound, 6);
  assert.equal(ready.state.phase, 'ground-fire');
  assert.deepEqual(ready.events, []);
});

test('both ambulances start the paired door stops 0.15 s before fully open, after braking', () => {
  const engine = fire.grab(listen(fire.createFire('ambulance'), fire.advance, fireSound, 25).state);
  const parked = fire.drive(engine, fire.STREET_STOP);
  assert.equal(fireSound(engine, parked), 'ambulanceStop');
  const opening = listen(parked, fire.advance, fireSound, 8);
  assert.deepEqual(opening.events, []);
  const open = listen(fire.resumeFire(opening.state)!, fire.advance, fireSound, 2);
  assert.deepEqual(open.events, ['open']);
  assert.deepEqual(listen(fire.resumeFire(open.state)!, fire.advance, fireSound, 15).events, []);

  const ambulance = traffic.grab(listen(traffic.createTraffic('ambulance'), traffic.advance, trafficSound, 26).state);
  const stop = traffic.drive(ambulance, traffic.driveEnd(ambulance));
  assert.equal(trafficSound(ambulance, stop), 'ambulanceStop');
  const doors = listen(stop, traffic.advance, trafficSound, 10);
  assert.deepEqual(doors.events, []);
  const latch = listen(traffic.resumeTraffic(doors.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(latch.events, ['open']);
  assert.deepEqual(listen(traffic.resumeTraffic(latch.state)!, traffic.advance, trafficSound, 15).events, []);
});

test('both rescues cushion the resident once when they settle, before loading the stretcher', () => {
  const held = fire.grab(fire.createFire('stretcher'));
  assert.equal(fireSound(held, fire.release(held, true, 'patient')), undefined);
  const approaching = listen(fire.accept(held, 'patient'), fire.advance, fireSound, 2);
  assert.deepEqual(approaching.events, []);
  const braking = fire.advance(fire.resumeFire(approaching.state)!, 0.01);
  assert.equal(fireSound(approaching.state, braking), 'stretcherStop');
  const waiting = listen(fire.resumeFire(braking)!, fire.advance, fireSound, 17);
  assert.deepEqual(waiting.events, []);
  const settled = listen(fire.resumeFire(waiting.state)!, fire.advance, fireSound, 2);
  assert.deepEqual(settled.events, ['patient']);
  const ready = listen(fire.resumeFire(settled.state)!, fire.advance, fireSound, 10);
  assert.equal(ready.state.phase, 'boarding');
  assert.deepEqual(ready.events, []);

  const stretcher = traffic.grab(traffic.createTraffic('stretcher'));
  assert.equal(trafficSound(stretcher, traffic.release(stretcher, true, 'patient')), undefined);
  const stopped = traffic.accept(stretcher, 'patient');
  assert.equal(trafficSound(stretcher, stopped), 'stretcherStop');
  const moving = listen(traffic.resumeTraffic(stopped)!, traffic.advance, trafficSound, 19);
  assert.deepEqual(moving.events, []);
  const occupied = listen(traffic.resumeTraffic(moving.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(occupied.events, ['patient']);
  const boarding = listen(traffic.resumeTraffic(occupied.state)!, traffic.advance, trafficSound, 10);
  assert.equal(boarding.state.phase, 'boarding');
  assert.deepEqual(boarding.events, []);
});

test('both ambulances roll the stretcher in and shut the rear doors before accelerating', () => {
  const patient = fire.grab(fire.createFire('boarding'));
  assert.equal(fireSound(patient, fire.release(patient, true, 'ambulance')), undefined);
  const loading = listen(fire.accept(patient, 'ambulance'), fire.advance, fireSound, 18);
  assert.deepEqual(loading.events, []);
  const rolled = listen(fire.resumeFire(loading.state)!, fire.advance, fireSound, 2);
  assert.deepEqual(rolled.events, ['stretcher']);
  const done = listen(fire.resumeFire(rolled.state)!, fire.advance, fireSound, 10);
  assert.equal(done.state.phase, 'departure');
  assert.deepEqual(done.events, []);
  const closed = listen(fire.resumeFire(done.state)!, fire.advance, fireSound, 10);
  assert.deepEqual(closed.events, ['closed']);
  assert.deepEqual(listen(fire.resumeFire(closed.state)!, fire.advance, fireSound, 45).events, ['ambulanceDepart']);

  const held = traffic.grab(traffic.createTraffic('boarding'));
  assert.equal(trafficSound(held, traffic.release(held, true, 'ambulance')), undefined);
  const slide = listen(traffic.accept(held, 'ambulance'), traffic.advance, trafficSound, 18);
  assert.deepEqual(slide.events, []);
  const latch = listen(traffic.resumeTraffic(slide.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(latch.events, ['stretcher']);
  const departure = listen(traffic.resumeTraffic(latch.state)!, traffic.advance, trafficSound, 10);
  assert.equal(departure.state.phase, 'departure');
  assert.deepEqual(departure.events, []);
  const shut = listen(traffic.resumeTraffic(departure.state)!, traffic.advance, trafficSound, 10);
  assert.deepEqual(shut.events, ['closed']);
  assert.deepEqual(listen(traffic.resumeTraffic(shut.state)!, traffic.advance, trafficSound, 45).events, ['ambulanceDepart']);
});

test('the engine waits for the rear-door tail and never restarts when resuming a departure', () => {
  const fireDoor = listen(fire.createFire('departure'), fire.advance, fireSound, 20);
  assert.deepEqual(fireDoor.events, ['closed']);
  const fireMove = listen(fire.resumeFire(fireDoor.state)!, fire.advance, fireSound, 2);
  assert.deepEqual(fireMove.events, ['ambulanceDepart']);
  assert.deepEqual(listen(fire.resumeFire(fireMove.state)!, fire.advance, fireSound, 44).events, []);

  const trafficDoor = listen(traffic.createTraffic('departure'), traffic.advance, trafficSound, 20);
  assert.deepEqual(trafficDoor.events, ['closed']);
  const trafficMove = listen(traffic.resumeTraffic(trafficDoor.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(trafficMove.events, ['ambulanceDepart']);
  assert.deepEqual(listen(traffic.resumeTraffic(trafficMove.state)!, traffic.advance, trafficSound, 44).events, []);
});

test('ladder rails slide once on deployment and retraction, including across a reload', () => {
  for (const [phase, frames] of [['ladder-arrival', 27], ['stowing', 11]] as const) {
    const before = listen(fire.createFire(phase), fire.advance, fireSound, frames);
    assert.deepEqual(before.events, phase === 'stowing' ? ['stow'] : []);
    const slide = listen(fire.resumeFire(before.state)!, fire.advance, fireSound, 2);
    assert.deepEqual(slide.events, [phase === 'stowing' ? 'retract' : 'ladder']);
    const leaving = listen(fire.resumeFire(slide.state)!, fire.advance, fireSound, 28);
    assert.deepEqual(leaving.events, phase === 'stowing' ? ['convoy'] : []);
    assert.deepEqual(listen(fire.resumeFire(leaving.state)!, fire.advance, fireSound, 12).events, []);
  }
  const held = fire.grab(fire.createFire('roof-reach'));
  assert.equal(fireSound(held, fire.release(held, true, 'roof')), undefined);
  const approach = listen(fire.accept(held, 'roof'), fire.advance, fireSound, 8);
  assert.deepEqual(approach.events, []);
  const dock = listen(fire.resumeFire(approach.state)!, fire.advance, fireSound, 2);
  assert.deepEqual(dock.events, ['dock']);
  assert.deepEqual(listen(fire.resumeFire(dock.state)!, fire.advance, fireSound, 12).events, []);
});

test('rescue signals sound once during automatic entry, never on steering or after a reload', () => {
  for (const phase of ['dispatch', 'ambulance'] as const) {
    const early = listen(fire.createFire(phase), fire.advance, fireSound, phase === 'dispatch' ? 8 : 6);
    assert.deepEqual(early.events, []);
    assert.equal(fireSound(early.state, { ...early.state, elapsed: 0.8 }), undefined);
    const signal = listen(fire.resumeFire(early.state)!, fire.advance, fireSound, 2);
    assert.deepEqual(signal.events, [phase === 'dispatch' ? 'engine' : 'ambulance']);
    const ready = listen(fire.resumeFire(signal.state)!, fire.advance, fireSound, 30);
    assert.deepEqual(ready.events, []);
    const held = fire.grab(ready.state);
    const partial = fire.drive(held, fire.DRIVE_START + 1);
    assert.equal(fireSound(held, partial), undefined);
    const paused = fire.release(partial, true);
    assert.equal(fireSound(partial, paused), undefined);
    const resumed = fire.grab(fire.resumeFire(paused)!);
    const stop = fire.drive(resumed, phase === 'dispatch' ? fire.ENGINE_STOP : fire.STREET_STOP);
    assert.equal(fireSound(resumed, stop), phase === 'dispatch' ? 'parked' : 'ambulanceStop');
  }
  const ambulance = listen(traffic.createTraffic('ambulance'), traffic.advance, trafficSound, 12);
  assert.deepEqual(ambulance.events, ['ambulance']);
  assert.deepEqual(listen(traffic.resumeTraffic(ambulance.state)!, traffic.advance, trafficSound, 24).events, []);
  assert.deepEqual(listen(traffic.createTraffic('police'), traffic.advance, trafficSound, 36).events, []);
});

test('the bumper sounds once at contact, not during approach or rebound', () => {
  const before = listen(traffic.createTraffic('collision'), traffic.advance, trafficSound, 28);
  assert.deepEqual(before.events, []);
  const contact = listen(traffic.resumeTraffic(before.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(contact.events, ['bump']);
  assert.deepEqual(listen(traffic.resumeTraffic(contact.state)!, traffic.advance, trafficSound, 40).events, []);
});

test('the flatbed hooks, pulls and straps while the wheel lift clamps before raising', () => {
  for (const first of [0, 1] as const) {
    const held = traffic.grab(traffic.createTraffic('hook', [0, 1], ['flatbed', 'wheel-lift'], first));
    const loading = traffic.accept(held, 'car-1');
    assert.equal(trafficSound(held, loading), first === 0 ? 'connected' : undefined);
    const early = listen(loading, traffic.advance, trafficSound, 24);
    assert.deepEqual(early.events, []);
    const moved = listen(traffic.resumeTraffic(early.state)!, traffic.advance, trafficSound, 3);
    assert.deepEqual(moved.events, [first === 0 ? 'longPull' : 'clamp']);
    const raised = listen(traffic.resumeTraffic(moved.state)!, traffic.advance, trafficSound, 46);
    assert.deepEqual(raised.events, first === 0 ? ['longRamp'] : ['lift']);
    const loaded = listen(traffic.resumeTraffic(raised.state)!, traffic.advance, trafficSound, 20);
    assert.equal(loaded.state.phase, 'tow-exit');
    assert.deepEqual(loaded.events, first === 0 ? ['raise', 'strap'] : []);
    assert.deepEqual(listen(traffic.resumeTraffic(loaded.state)!, traffic.advance, trafficSound, 10).events, []);
  }
});

test('only the wheel lift starts its clamp 60 ms before the axle meets the yoke on either side', () => {
  for (const side of [0, 1] as const) for (const flatbed of [true, false]) {
    const pair: traffic.TowPair = flatbed ? ['flatbed', 'wheel-lift'] : ['wheel-lift', 'flatbed'];
    const held = traffic.grab(traffic.createTraffic('hook', [0, 1], pair, side));
    const goal = side === 0 ? 'car-0' : 'car-1';
    assert.equal(trafficSound(held, traffic.release(held, true, goal)), undefined);
    const start = traffic.accept(held, goal);
    const before = traffic.resumeTraffic({ ...start, elapsed: 1.239 })!;
    const clamp = { ...before, elapsed: 1.24 };
    assert.equal(trafficSound(start, before), undefined);
    assert.equal(trafficSound(before, clamp), pair[side] === 'wheel-lift' ? 'clamp' : undefined);
    assert.equal(trafficSound(traffic.resumeTraffic(clamp)!, { ...clamp, elapsed: 1.3 }), pair[side] === 'flatbed' ? 'pull' : undefined);
  }
});

test('flatbed hook volume follows camera depth while ramp timing follows the towing side', () => {
  for (const first of [0, 1] as const) for (const car of [0, 1] as const) {
    const tow = traffic.createTraffic('hook', [0, 1], first ? ['wheel-lift', 'flatbed'] : ['flatbed', 'wheel-lift'], first);
    const held = traffic.grab(tow), goal = car ? 'car-1' : 'car-0';
    assert.equal(trafficSound(held, traffic.release(held, true, goal)), undefined);
    const start = traffic.accept(held, goal);
    assert.equal(trafficSound(held, start), car === 0 ? 'farConnected' : 'connected');
    const before = listen(traffic.resumeTraffic(start)!, traffic.advance, trafficSound, first === car ? 51 : 57);
    assert.deepEqual(before.events, [first === car ? 'pull' : 'longPull']);
    const entry = listen(traffic.resumeTraffic(before.state)!, traffic.advance, trafficSound, 1);
    assert.deepEqual(entry.events, [first === car ? 'ramp' : 'longRamp']);
    const level = listen(traffic.resumeTraffic(entry.state)!, traffic.advance, trafficSound, first === car ? 26 : 20);
    assert.deepEqual(level.events, ['raise']);
    assert.deepEqual(listen(traffic.resumeTraffic(level.state)!, traffic.advance, trafficSound, 16).events, ['strap']);
  }
});

test('one shutter release coincides with the flash only after the second cone', () => {
  for (const first of ['cone-left', 'cone-right'] as const) {
    const cones = traffic.grab(traffic.createTraffic('cones'));
    const placed = traffic.accept(cones, first);
    assert.equal(trafficSound(cones, placed), 'cone');
    const one = listen(placed, traffic.advance, trafficSound, 17);
    assert.deepEqual(one.events, []);
    const held = traffic.grab(traffic.resumeTraffic(one.state)!);
    const other = first === 'cone-left' ? 'cone-right' : 'cone-left';
    assert.equal(trafficSound(held, traffic.release(held, true, other)), undefined);
    const two = traffic.accept(held, other);
    assert.equal(trafficSound(held, two), 'secondCone');
    const before = listen(two, traffic.advance, trafficSound, 5);
    assert.deepEqual(before.events, []);
    const flash = listen(traffic.resumeTraffic(before.state)!, traffic.advance, trafficSound, 1);
    assert.deepEqual(flash.events, ['photo']);
    assert.deepEqual(listen(traffic.resumeTraffic(flash.state)!, traffic.advance, trafficSound, 16).events, []);
  }
});

test('traffic distinguishes a cone, an attached tow hook and moving over new debris', () => {
  const cones = traffic.grab(traffic.createTraffic('cones')), tow = traffic.grab(traffic.createTraffic('hook', [0, 1], ['flatbed', 'wheel-lift'], 0));
  assert.equal(trafficSound(cones, traffic.release(cones, true, 'cone-right')), undefined);
  assert.equal(trafficSound(cones, traffic.accept(cones, 'cone-right')), 'cone');
  assert.equal(trafficSound(tow, traffic.release(tow, true, 'car-1')), undefined);
  assert.equal(trafficSound(tow, traffic.accept(tow, 'car-1')), 'connected');
  const sweep = traffic.grab(traffic.createTraffic('sweep')), cleaned = traffic.drive(sweep, 0);
  assert.equal(trafficSound(sweep, cleaned), 'sweepMiddle');
  assert.equal(trafficSound(cleaned, traffic.drive(cleaned, -1)), undefined);
});

test('patrol, motorcycle, van and tow truck stops follow the vehicle in both layouts', () => {
  for (const layout of [0, 1] as const) {
    const round = { ...police.createPolice().round, layout };
    for (const [stage, vehicle, sound] of [
      ['setup', 'police', 'patrolStop'], ['guard', 'bike0', 'bikeStop'], ['guard', 'bike1', 'bikeStop'],
      ['van', 'van', 'vanStop'], ['tow', 'tow', 'parked'],
    ] as const) {
      const held = police.grab(police.createPolice(stage, round), vehicle);
      const half = listen(police.drive(held, 0.5), police.advance, policeSound, 20);
      assert.deepEqual(half.events, []);
      const stopped = police.release(half.state, true);
      assert.equal(policeSound(half.state, stopped), undefined);
      const finish = police.drive(police.grab(police.resumePolice(stopped)!, vehicle), 1);
      let current = finish;
      for (let i = 0; i < 100 && current.phase === stage; i++) {
        const next = police.advance(current, 0.05);
        assert.equal(policeSound(current, next), next.phase === stage ? undefined : sound, vehicle);
        current = next;
      }
      assert.notEqual(current.phase, stage);
      assert.deepEqual(listen(police.resumePolice(current)!, police.advance, policeSound, 3).events, []);
    }
  }
});

test('the pickup taxi brakes, opens for the resident and latches on departure without replay on resume', () => {
  const clearing = listen(traffic.createTraffic('reopen'), traffic.advance, trafficSound, 19);
  assert.deepEqual(clearing.events, []);
  const patrol = listen(traffic.resumeTraffic(clearing.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(patrol.events, ['patrolDepart']);
  const passing = listen(traffic.resumeTraffic(patrol.state)!, traffic.advance, trafficSound, 170);
  assert.deepEqual(passing.events, ['leaves']);
  const waiting = listen(traffic.resumeTraffic(passing.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(waiting.events, ['bird']);
  assert.equal(trafficSound(passing.state, traffic.advance(passing.state, 2.5)), undefined);
  assert.equal(trafficSound(passing.state, traffic.advance(passing.state, 3)), 'taxiOpen');
  const approaching = listen(traffic.resumeTraffic(waiting.state)!, traffic.advance, trafficSound, 42);
  assert.deepEqual(approaching.events, []);
  const brake = listen(traffic.resumeTraffic(approaching.state)!, traffic.advance, trafficSound, 1);
  assert.deepEqual(brake.events, ['taxiStop']);
  const parked = listen(traffic.resumeTraffic(brake.state)!, traffic.advance, trafficSound, 13);
  assert.deepEqual(parked.events, []);
  const open = listen(traffic.resumeTraffic(parked.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(open.events, ['taxiOpen']);
  const boarding = listen(traffic.resumeTraffic(open.state)!, traffic.advance, trafficSound, 47);
  assert.deepEqual(boarding.events, []);
  assert.equal(trafficSound(boarding.state, { ...boarding.state, elapsed: 14.914 }), undefined);
  assert.equal(trafficSound(boarding.state, { ...boarding.state, elapsed: 14.915 }), 'taxiClose');
  const closed = listen(traffic.resumeTraffic(boarding.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(closed.events, ['taxiClose']);
  const pause = listen(traffic.resumeTraffic(closed.state)!, traffic.advance, trafficSound, 7);
  assert.deepEqual(pause.events, []);
  const leaving = listen(traffic.resumeTraffic(pause.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(leaving.events, ['taxiDepart']);
  const gone = listen(traffic.resumeTraffic(leaving.state)!, traffic.advance, trafficSound, 61);
  assert.deepEqual(gone.events, []);
  assert.equal(gone.state.phase, 'complete');
});

test('a delayed traffic frame skips the bird before braking and never brakes after parking', () => {
  const start = traffic.createTraffic('reopen');
  const beforeBird = traffic.advance(start, 9.5);
  const at = (t: number) => trafficSound(beforeBird, traffic.advance(start, t));
  assert.equal(at(11), undefined);
  assert.equal(at(11.75), undefined);
  assert.equal(at(11.76), 'taxiStop');
  assert.equal(at(11.96), undefined);
  assert.equal(at(12), undefined);
  assert.equal(at(12.5), 'taxiOpen');
});

test('traffic reopening skips stale cues and still finds the current taxi action in a delayed frame', () => {
  const start = traffic.createTraffic('reopen');
  for (const [from, to, cue] of [
    [0.95, 1.2, undefined], [0.95, 5.9, 'leaves'], [5.89, 6.1, undefined],
    [0.95, 9.65, 'bird'], [0.95, 11.5, undefined], [0.95, 11.8, 'taxiStop'],
    [0.95, 12.55, 'taxiOpen'], [0.95, 13, undefined], [12.4, 15, 'taxiClose'],
    [12.4, 15.5, 'taxiDepart'], [12.4, 16, undefined],
  ] as const) {
    const before = traffic.resumeTraffic(traffic.advance(start, from))!;
    const after = traffic.advance(before, to - from);
    assert.equal(trafficSound(before, after), cue, `${from} to ${to}`);
    assert.deepEqual(listen(traffic.resumeTraffic(after)!, traffic.advance, trafficSound, 1).events, []);
  }
});

test('debris sounds only at the first, middle and last patches, even after a reversal and reload', () => {
  let s = traffic.grab(traffic.createTraffic('sweep'));
  const events = traffic.DEBRIS.map((x, i) => {
    const next = traffic.drive(s, x - 0.85);
    assert.equal(next.cleaned, i + 1);
    const cue = trafficSound(s, next);
    s = next;
    if (i === 4) {
      const back = traffic.drive(next, -5);
      assert.equal(trafficSound(next, back), undefined);
      const resumed = traffic.grab(traffic.resumeTraffic(traffic.release(back, true))!);
      s = traffic.drive(resumed, x - 0.85);
      assert.equal(trafficSound(resumed, s), undefined);
    }
    return cue;
  });
  assert.deepEqual(events, ['sweep', undefined, undefined, undefined, 'sweepMiddle', undefined, undefined, undefined, 'sweepEnd']);
  const fast = traffic.grab(traffic.createTraffic('sweep'));
  assert.equal(trafficSound(fast, traffic.drive(fast, traffic.driveEnd(fast))), 'sweepEnd');
});

test('the traffic sweeper accelerates once after the last debris, not while dragging', () => {
  const held = traffic.grab(traffic.createTraffic('sweep'));
  const partial = traffic.drive(held, 0);
  assert.equal(trafficSound(partial, traffic.release(partial, true)), undefined);
  const end = traffic.drive(partial, traffic.driveEnd(partial));
  assert.equal(trafficSound(partial, end), 'sweepEnd');
  const coast = listen(end, traffic.advance, trafficSound, 10);
  assert.deepEqual(coast.events, []);
  const depart = listen(traffic.resumeTraffic(coast.state)!, traffic.advance, trafficSound, 2);
  assert.deepEqual(depart.events, ['sweeperDepart']);
  assert.deepEqual(listen(traffic.resumeTraffic(depart.state)!, traffic.advance, trafficSound, 29).events, []);
});

test('only a flatbed lowers its ramp on arrival, only a wheel lift plays the brake', () => {
  for (const first of [0, 1] as const) for (const flatbed of [true, false]) {
    const pair: traffic.TowPair = flatbed ? ['flatbed', 'wheel-lift'] : ['wheel-lift', 'flatbed'];
    const arrival = traffic.createTraffic('tow-arrival', [0, 1], pair, first);
    const before = listen(arrival, traffic.advance, trafficSound, 31);
    assert.deepEqual(before.events, []);
    const ramp = listen(traffic.resumeTraffic(before.state)!, traffic.advance, trafficSound, 2);
    assert.deepEqual(ramp.events, pair[first] === 'flatbed' ? ['lower'] : []);
    const parked = listen(traffic.resumeTraffic(ramp.state)!, traffic.advance, trafficSound, 8);
    assert.equal(parked.state.phase, 'hook');
    assert.deepEqual(parked.events, pair[first] === 'wheel-lift' ? ['parked'] : []);
    assert.deepEqual(listen(traffic.resumeTraffic(parked.state)!, traffic.advance, trafficSound, 10).events, []);
  }
});

test('traffic birds wait for the second truck and finish before either the ramp or the brake', () => {
  for (const first of [0, 1] as const) for (const flatbed of [true, false]) {
    const pair: traffic.TowPair = flatbed ? ['flatbed', 'wheel-lift'] : ['wheel-lift', 'flatbed'];
    const held = traffic.grab(traffic.createTraffic('tow-exit', [0, 1], pair, first));
    const leaving = traffic.drive(held, traffic.driveEnd(held));
    const arrival = listen(leaving, traffic.advance, trafficSound, 30);
    assert.equal(arrival.state.phase, 'tow-arrival');
    assert.deepEqual(arrival.events, []);
    const before = listen(arrival.state, traffic.advance, trafficSound, 8);
    assert.deepEqual(before.events, []);
    assert.equal(trafficSound(before.state, { ...before.state, elapsed: 0.65 }), undefined);
    const bird = listen(traffic.resumeTraffic(before.state)!, traffic.advance, trafficSound, 2);
    assert.deepEqual(bird.events, ['bird']);
    const parked = listen(traffic.resumeTraffic(bird.state)!, traffic.advance, trafficSound, 31);
    assert.equal(parked.state.phase, 'hook');
    assert.deepEqual(parked.events, [pair[1 - first] === 'flatbed' ? 'lower' : 'parked']);
  }
});

test('traffic distinguishes the small patrol car from the sweeper and both loaded tow trucks', () => {
  for (const phase of ['police', 'sweeper'] as const) {
    const ready = listen(traffic.createTraffic(phase), traffic.advance, trafficSound, 26);
    assert.deepEqual(ready.events, []);
    const held = traffic.grab(ready.state);
    assert.equal(trafficSound(held, traffic.drive(held, traffic.driveEnd(held))), phase === 'police' ? 'patrolStop' : 'sweeperStop');
  }
  for (const first of [0, 1] as const) for (const flatbed of [true, false]) {
    const pair: traffic.TowPair = flatbed ? ['flatbed', 'wheel-lift'] : ['wheel-lift', 'flatbed'];
    const held = traffic.grab(traffic.createTraffic('tow-exit', [0, 1], pair, first));
    const half = traffic.drive(held, (held.truckX + traffic.driveEnd(held)) / 2);
    assert.equal(trafficSound(held, half), undefined);
    const paused = traffic.release(half, true);
    assert.equal(trafficSound(half, paused), undefined);
    const resume = traffic.grab(traffic.resumeTraffic(paused)!);
    const departing = traffic.drive(resume, traffic.driveEnd(resume));
    assert.equal(trafficSound(resume, departing), pair[first] === 'flatbed' ? 'flatbedDepart' : 'wheelLiftDepart');
    assert.deepEqual(listen(traffic.resumeTraffic(departing)!, traffic.advance, trafficSound, 50).events, ['bird']);
  }
});

test('only the third inspected car opens and closes its door around the driver exit', () => {
  for (const layout of [0, 1] as const) {
    const round = { ...police.createPolice().round, layout };
    const start = police.createPolice('inspect', round, 'bike0', 2);
    const before = listen(start, police.advance, policeSound, 74);
    assert.deepEqual(before.events, []);
    assert.equal(policeSound(before.state, { ...before.state, elapsed: 3.73 }), undefined);
    assert.equal(policeSound(before.state, { ...before.state, elapsed: 3.74 }), 'carOpen');
    const open = listen(police.resumePolice(before.state)!, police.advance, policeSound, 2);
    assert.deepEqual(open.events, ['carOpen']);
    const exiting = listen(police.resumePolice(open.state)!, police.advance, policeSound, 14);
    assert.deepEqual(exiting.events, []);
    assert.equal(policeSound(exiting.state, { ...exiting.state, elapsed: 4.514 }), undefined);
    assert.equal(policeSound(exiting.state, { ...exiting.state, elapsed: 4.515 }), 'carDoor');
    const shut = listen(police.resumePolice(exiting.state)!, police.advance, policeSound, 2);
    assert.deepEqual(shut.events, ['carDoor']);
    assert.deepEqual(listen(police.resumePolice(shut.state)!, police.advance, policeSound, 65).events, ['towLeaves']);
  }
});

test('the arrival rustle follows the van after inspection and skips a missed entrance', () => {
  for (const layout of [0, 1] as const) {
    const start = police.createPolice('van-arrival', { ...police.createPolice().round, layout });
    const before = listen(start, police.advance, policeSound, 8);
    assert.deepEqual(before.events, []);
    assert.equal(policeSound(before.state, { ...before.state, elapsed: 0.45 }), 'towLeaves');
    assert.equal(policeSound(before.state, { ...before.state, elapsed: 0.65 }), undefined);
    const breeze = listen(police.resumePolice(before.state)!, police.advance, policeSound, 2);
    assert.deepEqual(breeze.events, ['towLeaves']);
    const ready = listen(police.resumePolice(breeze.state)!, police.advance, policeSound, 30);
    assert.equal(ready.state.phase, 'van');
    assert.deepEqual(ready.events, []);
  }
});

test('the police van latch starts at 2.25 s, once across boarding and the handoff', () => {
  for (const layout of [0, 1] as const) for (const bike of ['bike0', 'bike1'] as const) {
    const round = { ...police.createPolice().round, layout };
    const start = police.createPolice('boarding', round, bike);
    const before = police.resumePolice({ ...start, elapsed: 2.249 })!;
    assert.equal(policeSound(start, before), undefined);
    const close = { ...start, elapsed: 2.25 };
    assert.equal(policeSound(before, close), 'vanClose');
    const lead = police.createPolice('lead', round, bike);
    assert.equal(policeSound(before, lead), 'vanClose');
    assert.equal(policeSound(police.resumePolice(close)!, lead), undefined);
    assert.deepEqual(listen(before, police.advance, policeSound, 13).events, ['vanClose']);
    assert.deepEqual(listen(police.resumePolice(close)!, police.advance, policeSound, 13).events, []);
  }
});

test('the van pulls away only after completing the escort in either direction', () => {
  for (const layout of [0, 1] as const) {
    const round = { ...police.createPolice().round, layout };
    const held = police.grab(police.createPolice('transport', round), 'van');
    const half = listen(police.drive(held, 0.5), police.advance, policeSound, 20);
    assert.deepEqual(half.events, []);
    const stopped = police.release(half.state, true);
    assert.equal(policeSound(half.state, stopped), undefined);
    const finish = police.drive(police.grab(police.resumePolice(stopped)!, 'van'), 1);
    const away = listen(finish, police.advance, policeSound, 140);
    assert.deepEqual(away.events, ['vanDepart', 'towLeaves']);
    assert.deepEqual(listen(police.resumePolice(away.state)!, police.advance, policeSound, 10).events, []);
  }
});

test('checkpoint leaves rustle as the van clears the tow route, with no late replay', () => {
  for (const layout of [0, 1]) for (const traffic of ['taxi-first', 'freight-first'] as const) {
    const start = police.createPolice('tow-arrival', { layout, traffic, color: 0 });
    const before = listen(start, police.advance, policeSound, 35);
    assert.deepEqual(before.events, []);
    const handoff = listen(police.resumePolice(before.state)!, police.advance, policeSound, 1);
    assert.deepEqual(handoff.events, ['towLeaves']);
    assert.equal(policeSound(before.state, { ...start, elapsed: 2 }), undefined);
    const ready = listen(police.resumePolice(handoff.state)!, police.advance, policeSound, 34);
    assert.equal(ready.state.phase, 'tow');
    assert.deepEqual(ready.events, []);
  }
});

test('only cleared vehicles accelerate at the checkpoint, once each in either order', () => {
  for (const layout of [0, 1] as const) for (const traffic of ['taxi-first', 'freight-first'] as const) {
    const round = { ...police.createPolice().round, layout, traffic };
    const cues = traffic === 'taxi-first' ? ['taxiDepart', 'freightDepart'] : ['freightDepart', 'taxiDepart'];
    const start = police.createPolice('inspect', round);
    assert.deepEqual(listen(start, police.advance, policeSound, 200).events, cues);
    for (const [checked, cue] of cues.entries()) {
      const car = police.createPolice('inspect', round, 'bike0', checked);
      const before = listen(car, police.advance, policeSound, 57);
      assert.deepEqual(before.events, []);
      const moving = listen(police.resumePolice(before.state)!, police.advance, policeSound, 2);
      assert.deepEqual(moving.events, [cue]);
      assert.deepEqual(listen(police.resumePolice(moving.state)!, police.advance, policeSound, 32).events, []);
    }
  }
});

test('the police van opens once and towing follows the ramp', () => {
  const door = police.drive(police.grab(police.createPolice('door'), 'van'), 1);
  assert.deepEqual(listen(door, police.advance, policeSound, 35).events, ['door']);
  const waiting = listen(police.createPolice('tow-load'), police.advance, policeSound, 9);
  assert.deepEqual(waiting.events, []);
  const lowering = listen(police.resumePolice(waiting.state)!, police.advance, policeSound, 2);
  assert.deepEqual(lowering.events, ['lower']);
  const ready = listen(police.resumePolice(lowering.state)!, police.advance, policeSound, 14);
  assert.deepEqual(ready.events, []);
  assert.equal(policeSound(ready.state, { ...ready.state, elapsed: 1.299 }), undefined);
  assert.equal(policeSound(ready.state, { ...ready.state, elapsed: 1.3 }), 'hook');
  const hook = listen(police.resumePolice(ready.state)!, police.advance, policeSound, 2);
  assert.deepEqual(hook.events, ['hook']);
  const slack = listen(police.resumePolice(hook.state)!, police.advance, policeSound, 4);
  assert.deepEqual(slack.events, []);
  const pulling = listen(police.resumePolice(slack.state)!, police.advance, policeSound, 1);
  assert.deepEqual(pulling.events, ['pull']);
  assert.equal(policeSound(waiting.state, pulling.state), 'pull');
  assert.equal(policeSound(ready.state, { ...ready.state, elapsed: 2 }), undefined);
  const front = listen(police.resumePolice(pulling.state)!, police.advance, policeSound, 29);
  assert.deepEqual(front.events, []);
  assert.equal(police.recoveryPose(front.state).rearOnRamp, false);
  const rear = listen(police.resumePolice(front.state)!, police.advance, policeSound, 2);
  assert.equal(police.recoveryPose(rear.state).rearOnRamp, true);
  assert.deepEqual(rear.events, ['ramp']);
  const rising = listen(police.resumePolice(rear.state)!, police.advance, policeSound, 33);
  assert.deepEqual(rising.events, ['raise']);
  const raised = listen(police.resumePolice(rising.state)!, police.advance, policeSound, 13);
  assert.deepEqual(raised.events, []);
  assert.equal(police.recoveryPose(raised.state).secured, false);
  const secured = listen(police.resumePolice(raised.state)!, police.advance, policeSound, 2);
  assert.equal(police.recoveryPose(secured.state).secured, true);
  assert.deepEqual(secured.events, ['secured']);
  assert.deepEqual(listen(police.resumePolice(secured.state)!, police.advance, policeSound, 63).events, ['flatbedDepart', 'patrolDepart']);
  for (const bike of ['bike0', 'bike1'] as const) {
    const guard = police.createPolice('guard'), held = police.grab(guard, bike);
    assert.equal(policeSound(guard, held), undefined);
    assert.equal(policeSound(held, police.release(held, true)), undefined);
    const boarding = police.createPolice('boarding', guard.round, bike);
    const closing = listen(boarding, police.advance, policeSound, 46);
    assert.deepEqual(closing.events, ['vanClose']);
    const handoff = listen(police.resumePolice(closing.state)!, police.advance, policeSound, 11);
    assert.equal(handoff.state.phase, 'lead');
    assert.deepEqual(handoff.events, []);
    assert.equal(policeSound(handoff.state, { ...handoff.state, elapsed: 0.4 }), undefined);
    assert.equal(policeSound(handoff.state, { ...handoff.state, elapsed: 0.19 }), undefined);
    const moving = listen(police.resumePolice(handoff.state)!, police.advance, policeSound, 4);
    assert.deepEqual(moving.events, ['lead']);
    assert.deepEqual(listen(police.resumePolice(moving.state)!, police.advance, policeSound, 49).events, []);
  }
});

test('the remaining bike leaves before the barrier and street ambience in either layout', () => {
  for (const layout of [0, 1] as const) for (const bike of ['bike0', 'bike1'] as const) {
    const round = { ...police.createPolice().round, layout };
    const strapped = listen(police.createPolice('depart', round, bike), police.advance, policeSound, 10);
    assert.deepEqual(strapped.events, []);
    const flatbed = listen(police.resumePolice(strapped.state)!, police.advance, policeSound, 2);
    assert.deepEqual(flatbed.events, ['flatbedDepart']);
    const patrol = listen(police.resumePolice(flatbed.state)!, police.advance, policeSound, 35);
    assert.deepEqual(patrol.events, []);
    const leaving = listen(police.resumePolice(patrol.state)!, police.advance, policeSound, 2);
    assert.deepEqual(leaving.events, ['patrolDepart']);
    const waiting = listen(police.resumePolice(leaving.state)!, police.advance, policeSound, 38);
    assert.deepEqual(waiting.events, []);
    const lastBike = listen(police.resumePolice(waiting.state)!, police.advance, policeSound, 2);
    assert.deepEqual(lastBike.events, [bike === 'bike1' ? 'farBikeDepart' : 'bikeDepart']);
    const before = listen(police.resumePolice(lastBike.state)!, police.advance, policeSound, 34);
    assert.deepEqual(before.events, []);
    const clear = listen(police.resumePolice(before.state)!, police.advance, policeSound, 2);
    assert.deepEqual(clear.events, ['reopen']);
    const open = listen(police.resumePolice(clear.state)!, police.advance, policeSound, 38);
    assert.deepEqual(open.events, []);
    assert.equal(policeSound(open.state, { ...open.state, elapsed: 8.19 }), undefined);
    assert.equal(policeSound(open.state, { ...open.state, elapsed: 8.2 }), 'leaves');
    assert.equal(policeSound(open.state, { ...open.state, elapsed: 8.4 }), undefined);
    const wind = listen(police.resumePolice(open.state)!, police.advance, policeSound, 2);
    assert.deepEqual(wind.events, ['leaves']);
    assert.deepEqual(listen(police.resumePolice(wind.state)!, police.advance, policeSound, 48).events, []);
  }
});

test('the empty forklift drives away on both routes, after the outbound flatbed if present', () => {
  for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
    const start = port.createPort('forklift-exit', { layout, direction, palette: 0 });
    const before = listen(start, port.advance, portSound, 3);
    assert.deepEqual(before.events, []);
    const leaving = listen(port.resumePort(before.state)!, port.advance, portSound, 2);
    assert.deepEqual(leaving.events, direction === 'load' ? ['emptyTruck'] : []);
    const delay = direction === 'load' ? 17 : 2;
    const turn = listen(port.resumePort(leaving.state)!, port.advance, portSound, delay);
    assert.deepEqual(turn.events, []);
    const fork = listen(port.resumePort(turn.state)!, port.advance, portSound, 2);
    assert.deepEqual(fork.events, ['forkDepart']);
    const done = listen(port.resumePort(fork.state)!, port.advance, portSound, 66 - delay);
    assert.equal(done.state.phase, direction === 'load' ? 'crane-ready' : 'transport');
    assert.deepEqual(done.events, direction === 'load' ? ['quayLap'] : []);
  }
});

test('the quay lap follows only the first machine leaving both crates ashore on each route', () => {
  for (const layout of [0, 1] as const) for (const direction of ['load', 'unload'] as const) {
    const round = { direction, layout, palette: 0 };
    const loading = direction === 'load';
    const first = port.createPort(loading ? 'forklift-exit' : 'crane-exit', round);
    const before = listen(first, port.advance, portSound, loading ? 45 : 53);
    assert.deepEqual(before.events, loading ? ['emptyTruck', 'forkDepart'] : ['retract', 'craneDepart']);
    const lap = listen(port.resumePort(before.state)!, port.advance, portSound, 2);
    assert.deepEqual(lap.events, ['quayLap']);
    assert.equal(portSound(before.state, { ...first, elapsed: loading ? 2.5 : 2.9 }), undefined);
    const next = listen(port.resumePort(lap.state)!, port.advance, portSound, 55);
    assert.deepEqual(next.events, loading ? ['deploy'] : []);
    const second = port.createPort(loading ? 'crane-exit' : 'forklift-exit', round);
    assert.deepEqual(listen(second, port.advance, portSound, 82).events, loading ? ['retract', 'craneDepart'] : ['forkDepart']);
  }
});

test('the outbound crane deploys its supports once before the first ship lift', () => {
  for (const layout of [0, 1] as const) {
    const start = port.createPort('crane-ready', { layout, direction: 'load', palette: 0 });
    const before = listen(start, port.advance, portSound, 15);
    assert.deepEqual(before.events, []);
    const opening = listen(port.resumePort(before.state)!, port.advance, portSound, 2);
    assert.deepEqual(opening.events, ['deploy']);
    const ready = listen(port.resumePort(opening.state)!, port.advance, portSound, 24);
    assert.equal(ready.state.phase, 'load-ship');
    assert.deepEqual(ready.events, []);
  }
});

test('ship and flatbed arrivals reflect which one is carrying the two pallets', () => {
  for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
    const boat = port.grab(port.createPort('boat', { layout, palette: 0, direction }));
    const approach = listen(port.drive(boat, 0.5), port.advance, portSound, 33);
    assert.deepEqual(approach.events, []);
    const cancelled = port.release(approach.state, true);
    assert.equal(portSound(approach.state, cancelled), undefined);
    const docked = listen(port.drive(port.grab(cancelled), 1), port.advance, portSound, 45);
    assert.deepEqual(docked.events, [direction === 'load' ? 'emptyMoor' : 'moored']);
    const ready = listen(port.resumePort(docked.state)!, port.advance, portSound, 12);
    assert.deepEqual(ready.events, []);
    const truck = listen(port.drive(port.grab(ready.state), 0.5), port.advance, portSound, 33);
    assert.deepEqual(truck.events, []);
    const paused = port.release(truck.state, true);
    assert.equal(portSound(truck.state, paused), undefined);
    const resumed = port.grab(port.resumePort(paused)!);
    const parked = listen(port.drive(resumed, 1), port.advance, portSound, 45);
    assert.deepEqual(parked.events, [direction === 'load' ? 'freightStop' : 'parked']);
    assert.deepEqual(listen(port.resumePort(parked.state)!, port.advance, portSound, 12).events, []);
  }
});

test('a committed fork pickup sounds as the tines rise and does not repeat on resume', () => {
  for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
    const start = port.createPort('forklift', { direction, layout, palette: 0 });
    const held = port.grab({ ...start, selected: 1, forkTravel: 1 });
    const cancelled = port.release(held, true);
    assert.equal(portSound(held, cancelled), undefined);
    const again = port.grab(port.resumePort(cancelled)!);
    const picking = port.release(again);
    assert.equal(picking.action, 'picking');
    assert.equal(portSound(again, picking), direction === 'load' ? 'emptyFork' : 'fork');
    const rising = listen(port.resumePort(picking)!, port.advance, portSound, 12);
    assert.ok(port.forkHeight(rising.state) > port.forkHeight(picking));
    assert.deepEqual(rising.events, []);
    const lifted = listen(port.resumePort(rising.state)!, port.advance, portSound, 40);
    assert.equal(lifted.state.carrying, true);
    assert.deepEqual(lifted.events, direction === 'load' ? ['highFork'] : []);
  }
});

test('high forks sound as the pallet leaves the truck, not at the end of the turn', () => {
  const s = port.createPort('forklift', { direction: 'load', layout: 1, palette: 0 });
  const picking = port.resumePort({ ...s, selected: 1, action: 'picking', forkTravel: 1 })!;
  const before = listen(picking, port.advance, portSound, 21);
  assert.deepEqual(before.events, []);
  const lifted = listen(port.resumePort(before.state)!, port.advance, portSound, 2);
  assert.deepEqual(lifted.events, ['highFork']);
  assert.equal(lifted.state.action, 'picking');
  const ready = listen(port.resumePort(lifted.state)!, port.advance, portSound, 30);
  assert.equal(ready.state.carrying, true);
  assert.deepEqual(ready.events, []);
});

test('quay forks lower after horizontal insertion and finish before either crate lands', () => {
  for (const layout of [0, 1] as const) for (const selected of [0, 1] as const) {
    const fork = port.createPort('forklift', { direction: 'load', layout, palette: 0 });
    const held = port.grab({ ...fork, selected, carrying: true, forkTravel: 1 });
    assert.equal(portSound(held, port.release(held, true)), undefined);
    const start = port.release(held);
    const before = listen(start, port.advance, portSound, 9);
    assert.deepEqual(before.events, []);
    assert.equal(port.forkHeight(before.state), port.forkHeight(start));
    const lowering = port.advance(port.resumePort(before.state)!, 0.06);
    assert.ok(port.forkHeight(lowering) < port.forkHeight(start));
    assert.equal(portSound(before.state, lowering), 'lowerFork');
    const placed = listen(port.resumePort(lowering)!, port.advance, portSound, 12);
    assert.deepEqual(placed.events, [selected ? 'toys' : 'fruit']);
    assert.equal(portSound(before.state, placed.state), selected ? 'toys' : 'fruit');
  }
});

test('only the second truck slot delays fork withdrawal, in either crate order and layout', () => {
  for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
    const fork = port.createPort('forklift', { direction, layout, palette: 0 });
    for (const order of [[0, 1], [1, 0]] as const) for (const [slot, selected] of order.entries()) {
      const start = port.resumePort({ ...fork, selected, action: 'returning',
        [direction === 'load' ? 'unloaded' : 'loaded']: order.slice(0, slot + 1) })!;
      const at = direction === 'unload' && slot === 1 ? 0.54 : 0.35;
      const before = port.resumePort({ ...start, elapsed: at - 0.01 })!;
      assert.equal(portSound(start, before), undefined);
      const withdraw = port.advance(before, 0.01);
      assert.equal(portSound(before, withdraw), direction === 'load' ? 'farWithdraw' : 'withdraw');
      assert.deepEqual(listen(port.resumePort(withdraw)!, port.advance, portSound, 30).events, []);
    }
  }
});

test('both quay routes sound the crate that actually landed, in either order', () => {
  for (const direction of ['load', 'unload'] as const) for (const order of [[0, 1], [1, 0]] as const) {
    const fork = direction === 'load';
    let s = port.createPort(fork ? 'forklift' : 'unload', { direction, layout: 1, palette: 0 });
    for (const id of order) {
      const held = port.grab(s);
      const pickup = fork ? port.drive(held, 1, id) : port.moveLoad(held, port.craneSource(s, id), id);
      const raised = listen(pickup, port.advance, portSound, 180);
      assert.deepEqual(raised.events, fork ? ['emptyFork', 'highFork'] : ['shipPickup']);
      const carry = port.grab(raised.state);
      assert.equal(portSound(carry, port.release(carry, true)), undefined);
      const drop = fork ? port.drive(carry, 1) : port.moveLoad(carry, port.craneTarget(raised.state));
      const placed = listen(drop, port.advance, portSound, fork ? 220 : 85);
      const cue = id === 0 ? 'fruit' : 'toys';
      const expected = fork ? ['lowerFork', cue, 'farWithdraw'] : ['lower', cue];
      if (id === order[1]) expected.push(...(fork ? ['emptyTruck', 'forkDepart', 'quayLap', 'deploy'] : ['retract', 'craneDepart']));
      assert.deepEqual(placed.events, expected);
      s = port.resumePort(placed.state)!;
      assert.equal(s.unloaded.at(-1), id);
    }
  }
});

test('the second pallet sounds the loaded deck or truck regardless of crate order and layout', () => {
  for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
    const ship = direction === 'load';
    for (const order of [[1, 0], [0, 1]] as const) {
      let state = port.createPort(ship ? 'load-ship' : 'forklift', { direction, layout, palette: 0 });
      for (const [slot, id] of order.entries()) {
        const held = port.grab(state);
        const grab = ship ? port.moveLoad(held, port.craneSource(state, id), id) : port.drive(held, 1, id);
        const lifted = listen(grab, port.advance, portSound, 160);
        assert.deepEqual(lifted.events, [ship ? 'pickup' : 'fork']);
        const carry = port.grab(port.resumePort(lifted.state)!);
        assert.equal(portSound(carry, port.release(carry, true)), undefined);
        const drop = ship ? port.moveLoad(carry, port.craneTarget(carry)) : port.drive(carry, 1);
        const landed = listen(drop, port.advance, portSound, 180);
        const seat = ship ? ['ship', 'fullShip'][slot] : ['truck', 'fullTruck'][slot];
        const expected = ship ? ['shipLower', seat] : ['raise', seat, 'withdraw'];
        if (slot === 1) expected.push(...(ship ? ['retract', 'craneDepart'] : ['forkDepart']));
        assert.deepEqual(landed.events, expected);
        state = port.resumePort(landed.state)!;
        assert.equal(state.loaded.at(-1), id);
      }
    }
  }
});

test('loaded forks rise only when committed to the flatbed, once per pallet', () => {
  for (const selected of [0, 1] as const) {
    const fork = port.createPort('forklift', { direction: 'unload', layout: 0, palette: 0 });
    const held = port.grab({ ...fork, loaded: selected ? [0] : [], selected, carrying: true, forkTravel: 1 });
    assert.equal(portSound(held, port.release(held, true)), undefined);
    const loading = port.release(held);
    assert.equal(portSound(held, loading), 'raise');
    const lifting = listen(port.resumePort(loading)!, port.advance, portSound, 16);
    assert.deepEqual(lifting.events, []);
    assert.deepEqual(listen(port.resumePort(lifting.state)!, port.advance, portSound, 24).events, [selected ? 'fullTruck' : 'truck', 'withdraw']);
  }
});

test('the cargo winch waits for a long descent but starts immediately on a short drop', () => {
  for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
    const start = port.createPort(direction === 'load' ? 'load-ship' : 'unload', { direction, layout, palette: 0 });
    const pickup = port.moveLoad(port.grab(start), port.craneSource(start, 0), 0);
    const held = port.grab(listen(pickup, port.advance, portSound, 21).state);
    const cue = direction === 'load' ? 'shipLower' : 'lower';
    const target = port.craneTarget(held);
    for (const short of [false, true]) {
      const aligned = short ? port.moveLoad(held, target, null) : held;
      const lower = port.moveLoad(aligned, target);
      assert.equal(port.loweringDuration(lower), short ? 0.8 : 2);
      const before = listen(lower, port.advance, portSound, short ? 0 : 16);
      assert.deepEqual(before.events, []);
      const winch = port.advance(port.resumePort(before.state)!, short ? 0.01 : 0.05);
      assert.equal(portSound(before.state, winch), cue);
      const landed = listen(port.resumePort(winch)!, port.advance, portSound, 26);
      assert.deepEqual(landed.events, [direction === 'load' ? 'ship' : 'fruit']);
      assert.equal(portSound(before.state, landed.state), direction === 'load' ? 'ship' : 'fruit');
    }
  }
});

test('port hook, cargo placement and cancellation follow both crane directions', () => {
  for (const direction of ['load', 'unload'] as const) {
    const s = port.createPort(direction === 'load' ? 'load-ship' : 'unload', { direction, layout: 0, palette: 0 });
    const drag = port.grab(s);
    assert.equal(portSound(drag, port.release(drag, true)), undefined);
    const lift = port.moveLoad(drag, port.craneSource(s, 0), 0);
    const held = listen(lift, port.advance, portSound, 30);
    assert.deepEqual(held.events, [direction === 'load' ? 'pickup' : 'shipPickup']);
    const lower = port.moveLoad(port.grab(held.state), port.craneTarget(held.state));
    assert.deepEqual(listen(lower, port.advance, portSound, 60).events, direction === 'load' ? ['shipLower', 'ship'] : ['lower', 'fruit']);
    const fork = port.createPort('forklift', s.round);
    const pickup = listen(port.drive(port.grab(fork), 1, 0), port.advance, portSound, 180);
    assert.deepEqual(pickup.events, direction === 'load' ? ['emptyFork', 'highFork'] : ['fork']);
    const drop = port.drive(port.grab(pickup.state), 1);
    assert.deepEqual(listen(drop, port.advance, portSound, 220).events, direction === 'load' ? ['lowerFork', 'fruit', 'farWithdraw'] : ['raise', 'truck', 'withdraw']);
    const transport = port.createPort(direction === 'load' ? 'ship-transport' : 'transport', s.round);
    const moving = port.drive(port.grab(transport), 1);
    const half = listen(moving, port.advance, portSound, 30);
    assert.deepEqual(half.events, []);
    assert.equal(portSound(half.state, port.release(half.state, true)), undefined);
    const resumed = port.grab(port.resumePort(port.release(half.state, true))!);
    const handoff = listen(port.drive(resumed, 1), port.advance, portSound, 28);
    assert.equal(handoff.state.phase, 'departure');
    assert.deepEqual(handoff.events, [direction === 'load' ? 'sail' : 'emptyWake']);
    const coast = listen(port.resumePort(handoff.state)!, port.advance, portSound, 17);
    assert.deepEqual(coast.events, []);
    const leaving = listen(port.resumePort(coast.state)!, port.advance, portSound, 2);
    assert.deepEqual(leaving.events, direction === 'load' ? [] : ['freightDepart']);
    const shore = listen(port.resumePort(leaving.state)!, port.advance, portSound, 60);
    assert.deepEqual(shore.events, []);
    assert.equal(shore.state.phase, 'arrival');
    const farewell = listen(port.resumePort(shore.state)!, port.advance, portSound, 50);
    assert.deepEqual(farewell.events, ['gull']);
    assert.deepEqual(listen(port.resumePort(farewell.state)!, port.advance, portSound, 250).events, ['ferry', 'quayLap']);
  }
});

test('the ferry wake precedes one final shore lap on either quay route', () => {
  for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
    const arrival = port.createPort('arrival', { direction, layout, palette: 0 });
    const before = listen(arrival, port.advance, portSound, 156);
    assert.deepEqual(before.events, ['gull']);
    const crossing = listen(port.resumePort(before.state)!, port.advance, portSound, 1);
    assert.deepEqual(crossing.events, ['ferry']);
    const receding = listen(port.resumePort(crossing.state)!, port.advance, portSound, 70);
    assert.deepEqual(receding.events, []);
    const lap = listen(port.resumePort(receding.state)!, port.advance, portSound, 2);
    assert.deepEqual(lap.events, ['quayLap']);
    assert.equal(portSound(crossing.state, { ...arrival, elapsed: 11.6 }), undefined);
    const done = listen(port.resumePort(lap.state)!, port.advance, portSound, 65);
    assert.deepEqual(done.events, []);
    assert.equal(done.state.phase, 'complete');
  }
});

test('mountain machinery accelerates once on exit in either work order, after backing up or lowering', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) for (const [phase, frames, cue] of [
    ['dozer-exit', 17, 'dozerDepart'], ['excavator-exit', 6, 'excavatorDepart'], ['loader-exit', 6, 'loaderDepart'],
  ] as const) {
    const start = mountain.createMountain(phase, undefined, order);
    const before = listen(start, mountain.advance, mountainSound, frames);
    assert.deepEqual(before.events, []);
    const moving = listen(mountain.resumeMountain(before.state)!, mountain.advance, mountainSound, 2);
    assert.deepEqual(moving.events, [cue]);
    assert.deepEqual(listen(mountain.resumeMountain(moving.state)!, mountain.advance, mountainSound, 48).events, []);
  }
});

test('dozer tracks pivot once after reversing, even across a reload', () => {
  const s: mountain.MountainState = { ...mountain.createMountain('push'), action: 'auto', motion: 'push-return', pushes: [1, 0] };
  const back = listen(s, mountain.advance, mountainSound, 13);
  assert.deepEqual(back.events, []);
  const pivot = listen(mountain.resumeMountain(back.state)!, mountain.advance, mountainSound, 2);
  assert.deepEqual(pivot.events, ['turn']);
  assert.deepEqual(listen(mountain.resumeMountain(pivot.state)!, mountain.advance, mountainSound, 18).events, []);
});

test('only the back dozer lane softens all three pushes in either layout', () => {
  for (const layout of [0, 1] as const) {
    let s = mountain.createMountain('push', { ...mountain.DEFAULT_ROUND, layout });
    for (const far of [true, false]) {
      const drag = mountain.drive(mountain.grab(s), 0.5);
      const partial = listen(drag, mountain.advance, mountainSound, 26);
      assert.deepEqual(partial.events, [far ? 'farPush' : 'push']);
      const paused = mountain.release(partial.state, true);
      assert.equal(mountainSound(partial.state, paused), undefined);
      const move = mountain.drive(mountain.grab(mountain.resumeMountain(paused)!), 1);
      const done = listen(mountain.release(move), mountain.advance, mountainSound, 60);
      assert.deepEqual(done.events, far ? ['farPushHeavy', 'farPushEnd', 'turn'] : ['pushHeavy', 'pushEnd', 'dozerDepart']);
      assert.equal(mountainSound(drag, done.state), far ? 'farPushEnd' : 'pushEnd');
      s = done.state;
    }
  }
});

test('the excavator scoops only when taking a boulder into the bucket', () => {
  const dig = mountain.grab(mountain.createMountain('excavate'));
  const aim = mountain.moveBucket(dig, mountain.rocks(dig.round)[0]);
  assert.equal(mountainSound(dig, aim), undefined);
  assert.equal(mountainSound(aim, mountain.release(aim, true)), undefined);
  const before = listen(mountain.release(aim), mountain.advance, mountainSound, 2);
  assert.deepEqual(before.events, []);
  const contact = listen(mountain.resumeMountain(before.state)!, mountain.advance, mountainSound, 1);
  assert.deepEqual(contact.events, ['scoop']);
  assert.deepEqual(listen(mountain.resumeMountain(contact.state)!, mountain.advance, mountainSound, 32).events, []);
});

test('the top rock lands on the other two, even if the first pair landed on soil', () => {
  for (const order of ['rocks-first', 'soil-first'] as const) for (const [slot, carried] of [2, 0, 1].entries()) {
    const excavating = mountain.createMountain('excavate', undefined, order);
    const unloading: mountain.MountainState = { ...excavating, action: 'auto', motion: 'unload',
      delivered: [2, 0, 1].slice(0, slot), carried };
    const fall = listen(unloading, mountain.advance, mountainSound, 21);
    assert.deepEqual(fall.events, []);
    const impact = { ...fall.state, elapsed: 1.08 };
    const cue = slot === 2 ? 'stacked' : order === 'rocks-first' ? 'rock' : 'cushioned';
    assert.equal(mountainSound(mountain.resumeMountain(fall.state)!, impact), cue);
    const landed = mountain.advance(mountain.resumeMountain(impact)!, 0.1);
    assert.equal(landed.delivered.at(-1), carried);
    assert.equal(mountainSound(impact, landed), undefined);
    assert.equal(mountainSound(fall.state, landed), cue);
    assert.deepEqual(listen(mountain.resumeMountain(landed)!, mountain.advance, mountainSound, 38).events,
      slot === 2 ? ['excavatorDepart'] : []);
  }
});

test('loader scoop volume follows the selected pile in either layout, work order and pass', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) for (const layout of [0, 1] as const)
  for (const id of [0, 1] as const) for (const last of [false, true]) {
    const start = mountain.createMountain('load-soil', { ...mountain.DEFAULT_ROUND, layout }, order);
    if (last) start.soilLoaded = [id === 0 ? 1 : 0];
    const held = mountain.grab(start);
    const aimed = mountain.moveLoader(held, id, 1);
    assert.equal(mountainSound(aimed, mountain.release(aimed, true)), undefined);
    let s = mountain.release(aimed);
    for (let i = 0; i < 120 && s.motion !== 'loader-scoop'; i++) {
      const next = mountain.advance(s, 0.05);
      assert.equal(mountainSound(s, next), undefined);
      s = next;
    }
    assert.equal(s.motion, 'loader-scoop');
    const before = listen(s, mountain.advance, mountainSound, 6);
    assert.deepEqual(before.events, []);
    const dig = listen(mountain.resumeMountain(before.state)!, mountain.advance, mountainSound, 1);
    assert.deepEqual(dig.events, [id === 0 ? 'farSoil' : 'soil']);
    const filled = listen(mountain.resumeMountain(dig.state)!, mountain.advance, mountainSound, 12);
    assert.deepEqual(filled.events, []);
    assert.equal(mountainSound(filled.state, { ...filled.state, elapsed: 1.2 }), undefined);
    const lift = listen(mountain.resumeMountain(filled.state)!, mountain.advance, mountainSound, 1);
    assert.deepEqual(lift.events, last ? [] : [id === 0 ? 'farScoopLift' : 'scoopLift']);
    assert.deepEqual(listen(mountain.resumeMountain(lift.state)!, mountain.advance, mountainSound, 30).events, []);
  }
});

test('mountain wind marks only the second machine and clears both arrival brakes', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) for (const phase of ['loader-arrival', 'excavator-arrival'] as const) {
    const start = mountain.createMountain(phase, undefined, order);
    const loader = phase === 'loader-arrival', second = loader === (order === 'rocks-first');
    const before = { ...start, elapsed: 0.34 };
    assert.equal(mountainSound(start, before), undefined);
    const moving = mountain.advance(mountain.resumeMountain(before)!, 0.02);
    assert.equal(mountainSound(before, moving), second ? 'breeze' : undefined);
    assert.equal(mountainSound(before, { ...start, elapsed: 0.6 }), undefined);
    const approach = listen(mountain.resumeMountain(moving)!, mountain.advance, mountainSound, loader ? 22 : 25);
    assert.deepEqual(approach.events, []);
    const brake = listen(mountain.resumeMountain(approach.state)!, mountain.advance, mountainSound, 1);
    assert.deepEqual(brake.events, [loader ? 'loaderWait' : 'excavatorStop']);
    assert.equal(mountainSound(before, brake.state), loader ? 'loaderWait' : 'excavatorStop');
    assert.equal(mountainSound(before, { ...start, elapsed: 1.9 }), undefined);
    const ready = listen(mountain.resumeMountain(brake.state)!, mountain.advance, mountainSound, 16);
    assert.deepEqual(ready.events, []);
  }
});

test('both loader trips brake during alignment, skipping missed starts and resumed stops', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) for (const last of [false, true]) {
    const s: mountain.MountainState = { ...mountain.createMountain('load-soil', undefined, order),
      action: 'auto', motion: 'loader-park', soilLoaded: last ? [1] : [], loaderSelected: 0,
      loaderTravel: 1, loaderCarrying: true };
    const approach = listen(s, mountain.advance, mountainSound, 2);
    assert.deepEqual(approach.events, []);
    const braking = mountain.advance(mountain.resumeMountain(approach.state)!, 0.01);
    assert.equal(braking.loaderDocked, false);
    assert.equal(mountainSound(approach.state, braking), 'loaderStop');
    assert.equal(mountainSound(s, { ...s, elapsed: 0.3 }), 'loaderStop');
    assert.equal(mountainSound(s, { ...s, elapsed: 0.31 }), undefined);
    const stop = listen(mountain.resumeMountain(braking)!, mountain.advance, mountainSound, 10);
    assert.equal(stop.state.loaderDocked, true);
    assert.deepEqual(stop.events, []);
    assert.equal(mountainSound(approach.state, stop.state), undefined);
    assert.deepEqual(listen(mountain.resumeMountain(stop.state)!, mountain.advance, mountainSound, 10).events, []);
  }
});

test('only the first soil pour onto bare rocks ticks, the second always lands on soil', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) for (const last of [false, true]) {
    const s: mountain.MountainState = { ...mountain.createMountain('load-soil', undefined, order), action: 'auto',
      soilLoaded: last ? [1] : [], loaderSelected: 0, loaderCarrying: true, loaderDocked: true, loaderTravel: 1, motion: 'loader-tip' };
    const tip = listen(s, mountain.advance, mountainSound, 21);
    assert.deepEqual(tip.events, ['tip']);
    const flow = listen(mountain.resumeMountain(tip.state)!, mountain.advance, mountainSound, 3);
    assert.deepEqual(flow.events, [order === 'rocks-first' && !last ? 'cover' : 'pour']);
    assert.deepEqual(listen(mountain.resumeMountain(flow.state)!, mountain.advance, mountainSound, 36).events, []);
  }
});

test('an empty loader lowers on both runs but the pines rustle only on the first return', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) for (const last of [false, true]) {
    const s: mountain.MountainState = { ...mountain.createMountain('load-soil', undefined, order),
      action: 'auto', motion: 'loader-return', soilLoaded: last ? [1, 0] : [0], loaderSelected: 0 };
    const back = listen(s, mountain.advance, mountainSound, 20);
    assert.deepEqual(back.events, []);
    const lowering = listen(mountain.resumeMountain(back.state)!, mountain.advance, mountainSound, 1);
    assert.deepEqual(lowering.events, ['lower']);
    let returning = lowering.state;
    if (!last) {
      const moving = { ...s, elapsed: 2.54 };
      assert.equal(mountainSound(returning, moving), undefined);
      returning = { ...s, elapsed: 2.55 };
      assert.equal(mountainSound(mountain.resumeMountain(moving)!, returning), 'breeze');
      assert.equal(mountainSound(s, returning), 'breeze');
      assert.equal(mountainSound(moving, { ...s, elapsed: 2.8 }), undefined);
    }
    const done = listen(mountain.resumeMountain(returning)!, mountain.advance, mountainSound, last ? 10 : 36);
    assert.deepEqual(done.events, []);
    assert.equal(done.state.phase, last ? 'loader-exit' : 'load-soil');
  }
});

test('the empty mountain truck brakes at 1.63 s, ahead of parking and taking priority over late pines', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) {
    const truck = mountain.createMountain('truck-arrival', undefined, order);
    const entering = listen(truck, mountain.advance, mountainSound, 32);
    assert.deepEqual(entering.events, ['pines']);
    assert.equal(mountainSound(truck, entering.state), undefined);
    const braking = { ...truck, elapsed: 1.63 };
    assert.equal(mountainSound(mountain.resumeMountain(entering.state)!, braking), 'parked');
    assert.equal(mountainSound(truck, braking), 'parked');
    assert.equal(mountainSound(truck, { ...truck, elapsed: 1.85 }), undefined);
    const stopped = listen(mountain.resumeMountain(braking)!, mountain.advance, mountainSound, 13);
    assert.equal(stopped.state.phase, order === 'soil-first' ? 'loader-arrival' : 'excavator-arrival');
    assert.deepEqual(stopped.events, []);
    const next = listen(mountain.resumeMountain(stopped.state)!, mountain.advance, mountainSound, 50);
    assert.deepEqual(next.events, order === 'rocks-first' ? ['excavatorStop'] : ['loaderWait']);
  }
});

test('the mountain bird finishes before the sweeper brake and both clear the driving prompt', () => {
  const start = mountain.createMountain('sweeper-arrival');
  const approach = listen(start, mountain.advance, mountainSound, 6);
  assert.deepEqual(approach.events, []);
  const bird = listen(mountain.resumeMountain(approach.state)!, mountain.advance, mountainSound, 1);
  assert.deepEqual(bird.events, ['bird']);
  assert.equal(mountainSound(start, { ...start, elapsed: 0.5 }), undefined);
  const before = listen(mountain.resumeMountain(bird.state)!, mountain.advance, mountainSound, 22);
  assert.deepEqual(before.events, []);
  const braking = mountain.advance(mountain.resumeMountain(before.state)!, 0.02);
  assert.equal(mountainSound(before.state, braking), 'sweeperStop');
  assert.equal(mountainSound(start, braking), 'sweeperStop');
  assert.equal(mountainSound(start, { ...start, elapsed: 1.75 }), undefined);
  const ready = listen(mountain.resumeMountain(braking)!, mountain.advance, mountainSound, 30);
  assert.equal(ready.state.phase, 'sweep');
  assert.deepEqual(ready.events, []);
});

test('mountain brushes sound only for the first, ninth, sixteenth and last patch of grit', () => {
  for (const layout of [0, 1] as const) {
    const start = mountain.grab(mountain.createMountain('sweep', { ...mountain.DEFAULT_ROUND, layout }));
    let before = start;
    for (const [at, cue] of [[0.208419, 'sweep'], [0.336312, 'sweep2'], [0.524364, 'sweep3'], [0.652699, 'sweep4']] as const) {
      const approaching = { ...start, swept: at - 0.00001 };
      const cleared = { ...start, swept: at + 0.00001 };
      assert.equal(mountainSound(before, approaching), undefined);
      assert.equal(mountainSound(approaching, cleared), cue);
      before = cleared;
    }
    assert.equal(mountainSound(before, { ...start, swept: 1 }), undefined);
    assert.equal(mountainSound(start, { ...start, swept: 1 }), 'sweep4');
  }
});

test('mountain brush strokes follow new progress across a reload and skip intermediate thresholds', () => {
  const start = mountain.grab(mountain.createMountain('sweep'));
  const half = listen(mountain.drive(start, 0.54), mountain.advance, mountainSound, 55);
  assert.deepEqual(half.events, ['sweep', 'sweep2', 'sweep3']);
  const back = listen(mountain.drive(half.state, 0.15), mountain.advance, mountainSound, 12);
  assert.deepEqual(back.events, []);
  const resumed = mountain.grab(mountain.resumeMountain(mountain.release(back.state, true))!);
  const finish = listen(mountain.release(mountain.drive(resumed, 1)), mountain.advance, mountainSound, 55);
  assert.deepEqual(finish.events, ['sweep4', 'sweeperDepart']);
  assert.equal(mountainSound(start, half.state), 'sweep3');
});

test('loaded mountain trucks sound only when starting their automatic exit in either work order', () => {
  for (const order of ['soil-first', 'rocks-first'] as const) {
    const held = mountain.grab(mountain.createMountain('haul', undefined, order));
    const start = mountain.drive(held, 1);
    assert.equal(mountainSound(start, mountain.release(start, true)), undefined);
    const exit = listen(mountain.release(start), mountain.advance, mountainSound, 85);
    assert.equal(exit.state.phase, 'truck-exit');
    assert.deepEqual(exit.events, ['haul']);
  }
});

test('terminal choice and cancellation stay silent, taxi, bus door and loaded luggage are distinct', () => {
  const s = transit.createTransit('choose'), grab = transit.grab(s, 'taxi');
  assert.equal(transferSound(s, grab), undefined);
  assert.equal(transferSound(grab, transit.release(grab, true)), undefined);
  const taxi = transit.grab(transit.createTransit('transfer-door'), 'taxi');
  const bus = transit.grab(transit.createTransit('bus-door'), 'bus');
  const half = transit.drive(taxi, 0.5);
  assert.equal(transferSound(taxi, half), undefined);
  const cancelled = transit.release(half, true);
  assert.equal(transferSound(half, cancelled), undefined);
  const held = transit.grab(transit.resumeTransit(cancelled)!, 'taxi');
  const open = transit.drive(held, 1);
  assert.equal(transferSound(held, open), 'taxiOpen');
  assert.deepEqual(listen(transit.resumeTransit(open)!, transit.advance, transferSound, 4).events, []);
  assert.equal(transferSound(bus, transit.drive(bus, 1)), 'door');
  assert.deepEqual(listen(transit.createTransit('loading'), transit.advance, transferSound, 25).events, ['luggage']);
});

test('each transfer vehicle stops once after a committed approach in either dispatch order', () => {
  for (const companion of ['school', 'coach'] as const) {
    const round = { ...transit.createTransit().round, companion };
    for (const selected of ['taxi', companion] as const) for (const second of [false, true]) {
      const other = selected === 'taxi' ? companion : 'taxi';
      const s = transit.createTransit('choose', round);
      if (second) s.order = [other];
      const held = transit.grab(s, selected);
      const part = listen(transit.drive(held, 0.3), transit.advance, transferSound, 4);
      assert.deepEqual(part.events, []);
      const paused = transit.release(part.state, true);
      assert.equal(transferSound(part.state, paused), undefined);
      const drive = transit.drive(transit.grab(transit.resumeTransit(paused)!, selected), 1);
      const stop = listen(drive, transit.advance, transferSound, 110);
      assert.deepEqual(stop.events, [`${selected}Stop`]);
      assert.deepEqual(listen(transit.resumeTransit(stop.state)!, transit.advance, transferSound, 3).events, []);
    }
  }
});

test('only a coach opens the luggage hatch, whether it visits with the taxi or comes last', () => {
  for (const companion of ['school', 'coach'] as const) for (const phase of ['transfer-door', 'coach-door'] as const) {
    const round = { ...transit.createTransit().round, companion };
    const s = transit.createTransit(phase, round);
    if (phase === 'transfer-door') s.selected = companion;
    const vehicle = transit.currentVehicle(s);
    const half = transit.drive(transit.grab(s, vehicle), 0.5);
    assert.equal(transferSound(s, half), undefined);
    const paused = transit.release(half, true);
    assert.equal(transferSound(half, paused), undefined);
    const resumed = transit.grab(transit.resumeTransit(paused)!, vehicle);
    const open = transit.drive(resumed, 1);
    assert.equal(transferSound(resumed, open), vehicle === 'coach' ? 'hatchOpen' : 'schoolOpen');
    assert.equal(open.phase === 'luggage', vehicle === 'coach');
    assert.deepEqual(listen(transit.resumeTransit(open)!, transit.advance, transferSound, 4).events, []);
  }
});

test('automatic doors close once per vehicle, including swapped coach and school visits', () => {
  const swapped = { ...transit.createTransit().round, companion: 'coach' as const };
  const school = transit.drive(transit.grab({ ...transit.createTransit('transfer-door'), selected: 'school' }, 'school'), 1);
  for (const [start, cue, frames] of [
    [transit.createTransit('unloading'), 'fold', 105],
    [transit.createTransit('boarding'), 'taxiClose', 80],
    [school, 'schoolClose', 65],
    [transit.createTransit('coach-boarding', swapped), 'schoolClose', 65],
    [transit.createTransit('coach-boarding'), 'hatch', 73],
  ] as const) {
    const before = listen(start, transit.advance, transferSound, frames);
    assert.deepEqual(before.events, start.phase === 'unloading' ? ['platformStep', 'platformCase'] : []);
    if (cue === 'taxiClose') {
      assert.equal(transferSound(before.state, { ...before.state, elapsed: 4.014 }), undefined);
      assert.equal(transferSound(before.state, { ...before.state, elapsed: 4.015 }), cue);
    }
    const closing = listen(transit.resumeTransit(before.state)!, transit.advance, transferSound, 3);
    assert.deepEqual(closing.events, [cue]);
    assert.deepEqual(listen(transit.resumeTransit(closing.state)!, transit.advance, transferSound, 20).events, []);
  }
  assert.deepEqual(listen(transit.createTransit('loading', swapped), transit.advance, transferSound, 110).events, ['luggage', 'hatch']);
});

test('only the last traveller steps audibly onto the platform, before the case lands in both layouts', () => {
  for (const layout of [0, 1] as const) {
    const start = transit.createTransit('unloading', { ...transit.createTransit().round, layout });
    const walking = listen(start, transit.advance, transferSound, 84);
    assert.deepEqual(walking.events, []);
    const before = transit.resumeTransit(walking.state)!;
    assert.equal(transferSound(before, transit.advance(start, 4.24)), undefined);
    assert.equal(transferSound(before, transit.advance(start, 4.25)), 'platformStep');
    assert.equal(transferSound(before, transit.advance(start, 4.45)), undefined);
    assert.equal(transferSound(before, transit.advance(start, 5.1)), 'platformCase');
    const landed = transit.resumeTransit(transit.advance(start, 4.25))!;
    assert.deepEqual(listen(landed, transit.advance, transferSound, 16).events, []);
  }
});

test('the bus suitcase lands once on the platform just before the folding door', () => {
  const start = transit.createTransit('unloading');
  const walking = listen(start, transit.advance, transferSound, 101);
  assert.deepEqual(walking.events, ['platformStep']);
  const landed = listen(transit.resumeTransit(walking.state)!, transit.advance, transferSound, 2);
  assert.deepEqual(landed.events, ['platformCase']);
  assert.deepEqual(listen(transit.resumeTransit(landed.state)!, transit.advance, transferSound, 20).events, ['fold']);
  assert.equal(transferSound(walking.state, transit.advance(start, 5.3)), 'fold');
  assert.equal(transferSound(walking.state, transit.advance(start, 7)), undefined);
});

test('the suitcase lands once just before the load animation ends on either coach visit', () => {
  for (const companion of ['school', 'coach'] as const) {
    const start = transit.createTransit('loading', { layout: 0, palette: 0, cast: 0, companion });
    const before = transit.advance(start, 0.99);
    assert.equal(transferSound(start, before), undefined);
    const contact = transit.advance(transit.resumeTransit(before)!, 0.01);
    assert.equal(contact.phase, 'loading');
    assert.equal(transferSound(before, contact), 'luggage');
    const boarding = listen(transit.resumeTransit(contact)!, transit.advance, transferSound, 5);
    assert.equal(boarding.state.phase, companion === 'coach' ? 'boarding' : 'coach-boarding');
    assert.deepEqual(boarding.events, []);
    assert.equal(transferSound(before, transit.advance(before, 0.2)), undefined);
  }
});

test('suitcase wheels roll once per drag even when pulled back to the platform', () => {
  const sound = oncePerDrag(transferSound, 'wheels');
  const start = transit.createTransit('luggage');
  const held = transit.grab(start, 'coach');
  const away = { ...held.luggage, y: 0.6, x: held.luggage.x + 0.4 };
  const moved = transit.moveLuggage(held, away, false);
  const back = transit.moveLuggage(moved, held.luggage, false);
  assert.equal(sound(start, held), undefined);
  assert.equal(sound(held, moved), 'wheels');
  assert.equal(sound(moved, back), undefined);
  assert.equal(sound(back, transit.moveLuggage(back, away, false)), undefined);
  const paused = transit.release(back, true);
  assert.equal(sound(back, paused), undefined);
  const again = transit.grab(paused, 'coach');
  assert.equal(sound(paused, again), undefined);
  assert.equal(sound(again, transit.moveLuggage(again, away, false)), 'wheels');
  const restored = transit.grab(transit.resumeTransit(moved)!, 'coach');
  const fresh = oncePerDrag(transferSound, 'wheels');
  assert.equal(fresh(restored, transit.moveLuggage(restored, { ...away, x: away.x + 0.4 }, false)), undefined);
  assert.equal(fresh(restored, back), undefined);
  assert.equal(fresh(back, moved), 'wheels');
  assert.equal(fresh(transit.createTransit('loading'), { ...transit.createTransit('loading'), elapsed: 1 }), 'luggage');
});

test('suitcase wheels need 0.18 units of low horizontal travel away from the platform spot', () => {
  for (const companion of ['coach', 'school'] as const) for (const layout of [0, 1] as const) {
    const s = transit.createTransit('luggage', { layout, palette: 0, cast: 0, companion });
    const held = transit.grab(s, 'coach');
    assert.equal(transferSound(s, held), undefined);
    assert.equal(transferSound(held, transit.moveLuggage(held, s.luggage, false)), undefined);
    const drag = { ...s.luggage, y: 0.6, z: s.luggage.z - 0.18 };
    assert.equal(transferSound(held, transit.moveLuggage(held, { ...drag, y: 1.2 }, false)), undefined);
    assert.equal(transferSound(held, transit.moveLuggage(held, drag, true)), undefined);
    const slight = transit.moveLuggage(held, { ...drag, z: s.luggage.z - 0.17 }, false);
    assert.equal(transferSound(held, slight), undefined);
    assert.equal(transferSound(slight, transit.release(slight, true)), undefined);
    const moved = transit.moveLuggage(slight, drag, false);
    assert.equal(transferSound(slight, moved), 'wheels');
    const paused = transit.release(moved, true);
    assert.equal(transferSound(moved, paused), undefined);
    const again = transit.grab(transit.resumeTransit(paused)!, 'coach');
    assert.equal(transferSound(again, transit.moveLuggage(again, { ...drag, z: drag.z - 1 }, false)), undefined);
    const ready = transit.moveLuggage(again, transit.createTransit('loading', s.round).luggage, true);
    assert.equal(transferSound(again, ready), undefined);
    const loading = transit.release(ready, false);
    assert.equal(transferSound(ready, loading), undefined);
    assert.deepEqual(listen(loading, transit.advance, transferSound, 27).events, ['luggage']);
  }
});

test('the bus and final arrival use the actual vehicle even when a school bus visits last', () => {
  for (const companion of ['school', 'coach'] as const) {
    const round = { ...transit.createTransit().round, companion };
    for (const [phase, vehicle] of [
      ['bus-arrival', 'bus'], ['coach-arrival', companion === 'school' ? 'coach' : 'school'],
    ] as const) {
      const move = transit.drive(transit.grab(transit.createTransit(phase, round), vehicle), 1);
      const stop = listen(move, transit.advance, transferSound, 110);
      assert.deepEqual(stop.events, [`${vehicle}Stop`]);
      assert.deepEqual(listen(transit.resumeTransit(stop.state)!, transit.advance, transferSound, 3).events, []);
    }
  }
});

test('terminal holding bays brake once per vehicle, with a pause before the final instruction', () => {
  for (const layout of [0, 1] as const) for (const companion of ['school', 'coach'] as const) {
    const round = { layout, palette: 0, cast: 0, companion };
    const pair = transit.createTransit('transfer-entrance', round);
    const last = transit.createTransit('coach-entrance', round);
    const final = companion === 'school' ? 'coach' : 'school';
    assert.deepEqual(listen(pair, transit.advance, transferSound, 130).events, ['leaves', `${companion}Wait`, 'taxiWait']);
    assert.deepEqual(listen(last, transit.advance, transferSound, 70).events, [`${final}Wait`]);
    for (const [start, at, cue] of [
      [pair, companion === 'school' ? 2.89 : 2.88, `${companion}Wait`],
      [pair, 5.76, 'taxiWait'],
      [last, final === 'school' ? 2.79 : 2.78, `${final}Wait`],
    ] as const) {
      const before = transit.resumeTransit(transit.advance(start, at - 0.01))!;
      const braking = transit.advance(before, 0.02);
      assert.equal(transferSound(before, braking), cue);
      assert.deepEqual(listen(transit.resumeTransit(braking)!, transit.advance, transferSound, 12).events, []);
    }
  }
});

test('skipping into a terminal brake drops stale leaves and never replays a parked vehicle', () => {
  const pair = transit.createTransit('transfer-entrance');
  assert.equal(transferSound(pair, transit.advance(pair, 3)), 'schoolWait');
  assert.equal(transferSound(pair, transit.advance(pair, 3.4)), undefined);
  assert.equal(transferSound(pair, transit.advance(pair, 5.75)), undefined);
  assert.equal(transferSound(pair, transit.advance(pair, 5.76)), 'taxiWait');
  assert.equal(transferSound(pair, transit.advance(pair, 6)), undefined);
  const last = transit.createTransit('coach-entrance');
  assert.equal(transferSound(last, transit.advance(last, 3.35)), undefined);
});

test('terminal buses and taxis use their own engine only when committed to departure', () => {
  for (const companion of ['school', 'coach'] as const) {
    for (const [phase, vehicle] of [
      ['bus-exit', 'bus'], ['transfer-exit', 'taxi'], ['transfer-exit', companion],
      ['coach-exit', companion === 'school' ? 'coach' : 'school'],
    ] as const) {
      const s = transit.createTransit(phase, { layout: 0, palette: 0, cast: 0, companion });
      if (phase === 'transfer-exit') s.selected = vehicle;
      const move = transit.drive(transit.grab(s, vehicle), 1);
      assert.equal(transferSound(move, transit.release(move, true)), undefined);
      const partial = listen(move, transit.advance, transferSound, 3);
      assert.deepEqual(partial.events, []);
      const paused = transit.release(partial.state, true);
      const resumed = transit.drive(transit.grab(transit.resumeTransit(paused)!, vehicle), 1);
      const expected = [`${vehicle}Depart`];
      if (phase === 'bus-exit') expected.push('leaves');
      if (phase === 'coach-exit') expected.push('farewellLeaves');
      assert.deepEqual(listen(resumed, transit.advance, transferSound, 120).events, expected);
    }
  }
});

test('the steward waves over a rustle and a bird calls once on the walk back after either final vehicle', () => {
  for (const companion of ['school', 'coach'] as const) for (const layout of [0, 1] as const) {
    const start = transit.createTransit('coach-departure', { layout, palette: 0, cast: 0, companion });
    const before = listen(start, transit.advance, transferSound, 61);
    assert.equal(before.state.phase, 'celebrate');
    assert.deepEqual(before.events, []);
    const wave = listen(transit.resumeTransit(before.state)!, transit.advance, transferSound, 2);
    assert.deepEqual(wave.events, ['farewellLeaves']);
    const returning = transit.advance(transit.resumeTransit(wave.state)!, 4.79 - wave.state.elapsed);
    assert.equal(transferSound(wave.state, returning), undefined);
    assert.equal(transferSound(returning, { ...returning, elapsed: 5 }), undefined);
    const bird = transit.advance(returning, 0.01);
    assert.equal(transferSound(returning, bird), 'farewellBird');
    assert.deepEqual(listen(transit.resumeTransit(bird)!, transit.advance, transferSound, 60).events, []);
  }
});

test('each collection truck has its own stop and departure after a cancelled drag in both service orders', () => {
  for (const layout of [0, 1] as const) for (const service of ['recycle-first', 'food-first'] as const) {
    const round = { ...sanitation.defaultRound, layout, service };
    for (const [phase, cue, target] of [
      ['garbage-arrival', 'garbageStop', 'bags'], ['recycle-arrival', 'recycleStop', 'recycling'],
      ['food-arrival', 'foodStop', 'food-dock'], ['garbage-exit', 'garbageDepart', 'garbage-departure'],
      ['recycle-exit', 'recycleDepart', 'recycle-departure'], ['food-exit', 'foodDepart', 'food-departure'],
    ] as const) {
      const start = sanitation.grab(sanitation.createSanitation(phase, round));
      const partial = listen(sanitation.drive(start, 0.5), sanitation.advance, sanitationSound, 24);
      assert.deepEqual(partial.events, []);
      const paused = sanitation.release(partial.state, true);
      assert.equal(sanitationSound(partial.state, paused), undefined);
      const resumed = sanitation.grab(sanitation.resumeSanitation(paused)!);
      const done = listen(sanitation.drive(resumed, 1), sanitation.advance, sanitationSound, 23);
      assert.equal(done.state.phase, target);
      assert.deepEqual(done.events, [cue]);
      assert.deepEqual(listen(sanitation.resumeSanitation(done.state)!, sanitation.advance, sanitationSound, 58).events,
        target === 'garbage-departure' ? ['quietStreet'] : []);
    }
  }
});

test('only the second of the recycling and food trucks passes the audible street trees', () => {
  for (const service of ['recycle-first', 'food-first'] as const) {
    const round = { ...sanitation.defaultRound, service };
    for (const phase of ['recycle-entrance', 'food-entrance'] as const) {
      const second = service === 'recycle-first' ? phase === 'food-entrance' : phase === 'recycle-entrance';
      const start = sanitation.createSanitation(phase, round);
      const approach = listen(start, sanitation.advance, sanitationSound, 33);
      assert.deepEqual(approach.events, []);
      const before = sanitation.resumeSanitation(approach.state)!;
      assert.equal(sanitationSound(before, { ...before, elapsed: 1.69 }), undefined);
      assert.equal(sanitationSound(before, { ...before, elapsed: 1.7 }), second ? 'quietStreet' : undefined);
      assert.equal(sanitationSound(before, { ...before, elapsed: 1.85 }), undefined);
      const passing = listen(before, sanitation.advance, sanitationSound, 2);
      assert.deepEqual(passing.events, second ? ['quietStreet'] : []);
      assert.deepEqual(listen(sanitation.resumeSanitation(passing.state)!, sanitation.advance, sanitationSound, 24).events, []);
    }
  }
});

test('sanitation leaves rustle as the garbage truck drives away with no late replay', () => {
  for (const service of ['recycle-first', 'food-first'] as const) {
    const start = sanitation.createSanitation('garbage-departure', { ...sanitation.defaultRound, service });
    const before = listen(start, sanitation.advance, sanitationSound, 28);
    assert.deepEqual(before.events, []);
    assert.equal(sanitationSound(before.state, { ...before.state, elapsed: 1.65 }), undefined);
    const breeze = listen(sanitation.resumeSanitation(before.state)!, sanitation.advance, sanitationSound, 1);
    assert.deepEqual(breeze.events, ['quietStreet']);
    assert.deepEqual(listen(sanitation.resumeSanitation(breeze.state)!, sanitation.advance, sanitationSound, 30).events, []);
  }
});

test('rolling a full bin back across the starting spot stays silent until a new drag', () => {
  const sound = oncePerDrag(sanitationSound, 'fullRoll');
  const start = sanitation.createSanitation('bin-dock'), held = sanitation.grab(start, 'bin');
  const origin = held.positions.bin, away = { ...origin, z: origin.z - 0.5 };
  const moved = sanitation.moveItem(held, away, false);
  const back = sanitation.moveItem(moved, origin, false);
  assert.equal(sound(start, held), undefined);
  assert.equal(sound(held, moved), 'fullRoll');
  assert.equal(sound(moved, back), undefined);
  assert.equal(sound(back, sanitation.moveItem(back, away, false)), undefined);
  const cancelled = sanitation.release(back, true);
  assert.equal(sound(back, cancelled), undefined);
  const again = sanitation.grab(cancelled, 'bin');
  assert.equal(sound(cancelled, again), undefined);
  assert.equal(sound(again, sanitation.moveItem(again, away, false)), 'fullRoll');
  const restored = sanitation.grab(sanitation.resumeSanitation(moved)!, 'bin');
  const fresh = oncePerDrag(sanitationSound, 'fullRoll');
  assert.equal(fresh(restored, sanitation.moveItem(restored, { ...away, z: away.z - 1 }, false)), undefined);
  assert.equal(fresh(restored, back), undefined);
  assert.equal(fresh(back, moved), 'fullRoll');
});

test('only the full garbage bin rolls after 0.25 units on the ground, without replay after cancellation or resume', () => {
  for (const layout of [0, 1] as const) for (const item of ['bin', 'food'] as const) {
    const round = { ...sanitation.defaultRound, layout };
    const start = sanitation.createSanitation(item === 'bin' ? 'bin-dock' : 'food-dock', round);
    const held = sanitation.grab(start, item), origin = held.positions[item];
    const point = { ...origin, z: origin.z - 0.25 };
    assert.equal(sanitationSound(start, held), undefined);
    assert.equal(sanitationSound(held, sanitation.moveItem(held, point, true)), undefined);
    assert.equal(sanitationSound(held, sanitation.moveItem(held, { ...point, y: 1.2 }, false)), undefined);
    const slight = sanitation.moveItem(held, { ...origin, z: origin.z - 0.24 }, false);
    assert.equal(sanitationSound(held, slight), undefined);
    assert.equal(sanitationSound(slight, sanitation.release(slight, true)), undefined);
    const moved = sanitation.moveItem(slight, point, false);
    assert.equal(sanitationSound(slight, moved), item === 'bin' ? 'fullRoll' : undefined);
    const paused = sanitation.release(moved, true);
    assert.equal(sanitationSound(moved, paused), undefined);
    const again = sanitation.grab(sanitation.resumeSanitation(paused)!, item);
    assert.equal(sanitationSound(again, sanitation.moveItem(again, { ...point, x: point.x + 1 }, false)), undefined);
  }
});

function checkSanitationContact(start: sanitation.SanitationState, at: number, cue: string) {
  const before = sanitation.resumeSanitation(sanitation.advance(start, at - 0.001))!;
  assert.equal(sanitationSound(start, before), undefined);
  const contact = sanitation.advance(start, at);
  assert.equal(sanitationSound(before, contact), cue);
  const done = sanitation.advance(before, 1);
  assert.notEqual(done.phase, start.phase);
  assert.equal(sanitationSound(before, done), cue);
  assert.equal(sanitationSound(sanitation.resumeSanitation(contact)!, done), undefined);
}

test('only a committed food bin opens the hatch, before either rim locks at 0.50 s', () => {
  for (const service of ['recycle-first', 'food-first'] as const) {
    const round = { ...sanitation.defaultRound, service };
    for (const item of ['bin', 'food'] as const) {
      const held = sanitation.grab(sanitation.createSanitation(item === 'food' ? 'food-dock' : 'bin-dock', round), item);
      const ready = sanitation.moveItem(held, held.positions[item], true);
      assert.equal(sanitationSound(ready, sanitation.release(ready, true)), undefined);
      const docked = sanitation.release(ready);
      const opening = item === 'food' ? 'foodOpen' : undefined;
      assert.equal(sanitationSound(ready, docked), opening);
      assert.deepEqual(listen(ready, sanitation.advance, sanitationSound, 9).events, opening ? [opening] : []);
      checkSanitationContact(docked, 0.5, item === 'bin' ? 'farLock' : 'lock');
    }
  }
});

test('sanitation distinguishes bags, bin locks and tipping in both service orders', () => {
  for (const service of ['recycle-first', 'food-first'] as const) {
    const round = { ...sanitation.defaultRound, service };
    for (const item of ['bin', 'food'] as const) {
      const ready = sanitation.createSanitation(item === 'bin' ? 'bin-lift' : 'food-lift', round);
      const partial = sanitation.drive(sanitation.grab(ready, item), 0.5);
      assert.equal(sanitationSound(ready, partial), undefined);
      assert.equal(sanitationSound(partial, sanitation.release(partial, true)), undefined);
      const tip = sanitation.drive(partial, 1);
      assert.equal(sanitationSound(partial, tip), item === 'bin' ? 'farTip' : 'tip');
      const before = listen(sanitation.resumeSanitation(tip)!, sanitation.advance, sanitationSound, 10);
      assert.deepEqual(before.events, []);
      const stream = listen(sanitation.resumeSanitation(before.state)!, sanitation.advance, sanitationSound, 2);
      assert.deepEqual(stream.events, [item === 'bin' ? 'spill' : 'scraps']);
      const emptied = listen(sanitation.resumeSanitation(stream.state)!, sanitation.advance, sanitationSound, 23);
      assert.deepEqual(emptied.events, []);
      const closed = listen(sanitation.resumeSanitation(emptied.state)!, sanitation.advance, sanitationSound, 3);
      assert.deepEqual(closed.events, [item === 'bin' ? 'farLid' : 'lid']);
      const beforeLower = listen(sanitation.resumeSanitation(closed.state)!, sanitation.advance, sanitationSound, 5);
      assert.deepEqual(beforeLower.events, []);
      assert.equal(sanitationSound(beforeLower.state, { ...beforeLower.state, elapsed: 2.29 }), undefined);
      const stroke = listen(sanitation.resumeSanitation(beforeLower.state)!, sanitation.advance, sanitationSound, 1);
      assert.deepEqual(stroke.events, [item === 'bin' ? 'farLower' : 'lower']);
      const lowered = listen(sanitation.resumeSanitation(stroke.state)!, sanitation.advance, sanitationSound, 9);
      assert.deepEqual(lowered.events, []);
      const at = item === 'bin' ? 2.82 : 2.7;
      assert.equal(sanitationSound(lowered.state, { ...lowered.state, elapsed: at - 0.01 }), undefined);
      assert.equal(sanitationSound(lowered.state, { ...lowered.state, elapsed: at }), item === 'bin' ? 'roll' : 'foodReturn');
      const wheels = listen(sanitation.resumeSanitation(lowered.state)!, sanitation.advance, sanitationSound, 5);
      assert.deepEqual(wheels.events, [item === 'bin' ? 'roll' : 'foodReturn']);
      assert.deepEqual(listen(sanitation.resumeSanitation(wheels.state)!, sanitation.advance, sanitationSound, 20).events, []);
    }
    for (const [phase, expected] of [['bag-loading', 'bag'], ['bin-lock', 'farLock'], ['food-lock', 'lock']] as const) {
      assert.deepEqual(listen(sanitation.createSanitation(phase, round), sanitation.advance, sanitationSound, 76).events, [expected]);
    }
  }
});

test('the compactor waits for both bags and does not repeat on the return stroke', () => {
  for (const order of [['bag-0', 'bag-1'], ['bag-1', 'bag-0']] as const) {
    let s = sanitation.createSanitation('bags');
    for (const id of order) {
      const held = sanitation.grab(s, id);
      const ready = sanitation.moveItem(held, held.positions[id], true);
      assert.equal(sanitationSound(ready, sanitation.release(ready, true)), undefined);
      const loading = sanitation.release(ready), first = id === order[0];
      const cue = first ? 'bag' : 'secondBag';
      checkSanitationContact(loading, first ? 0.9 : 0.8, cue);
      const drop = listen(loading, sanitation.advance, sanitationSound, 26);
      assert.deepEqual(drop.events, [cue]);
      s = sanitation.resumeSanitation(drop.state)!;
    }
    assert.equal(s.phase, 'compact');
    const pushing = listen(s, sanitation.advance, sanitationSound, 7);
    assert.deepEqual(pushing.events, []);
    assert.equal(sanitationSound(pushing.state, { ...pushing.state, elapsed: 0.77 }), undefined);
    assert.equal(sanitationSound(pushing.state, { ...pushing.state, elapsed: 0.78 }), 'press');
    const pressed = listen(sanitation.resumeSanitation(pushing.state)!, sanitation.advance, sanitationSound, 2);
    assert.deepEqual(pressed.events, ['press']);
    assert.deepEqual(listen(sanitation.resumeSanitation(pressed.state)!, sanitation.advance, sanitationSound, 32).events, []);
  }
});

test('sweeper brushes deploy together late on approach and latch together when stowed in either service order', () => {
  for (const service of ['food-first', 'recycle-first'] as const) {
    const round = { ...sanitation.defaultRound, service };
    const entry = listen(sanitation.createSanitation('sweeper-entrance', round), sanitation.advance, sanitationSound, 48);
    assert.deepEqual(entry.events, ['rustle']);
    const spread = listen(sanitation.resumeSanitation(entry.state)!, sanitation.advance, sanitationSound, 2);
    assert.deepEqual(spread.events, ['deploy']);
    const parked = listen(sanitation.resumeSanitation(spread.state)!, sanitation.advance, sanitationSound, 10);
    assert.equal(parked.state.phase, 'sweep');
    assert.deepEqual(parked.events, []);
    const end = listen(sanitation.createSanitation('sweeper-departure', round), sanitation.advance, sanitationSound, 4);
    assert.deepEqual(end.events, []);
    const stow = listen(sanitation.resumeSanitation(end.state)!, sanitation.advance, sanitationSound, 1);
    assert.deepEqual(stow.events, ['stow']);
    assert.deepEqual(listen(sanitation.resumeSanitation(stow.state)!, sanitation.advance, sanitationSound, 55).events, ['sweeperDepart']);
  }
});

test('the sweeper accelerates after merging, then a single bird calls during celebration', () => {
  for (const layout of [0, 1] as const) {
    const round = { ...sanitation.defaultRound, layout };
    const merging = listen(sanitation.createSanitation('sweeper-departure', round), sanitation.advance, sanitationSound, 24);
    assert.deepEqual(merging.events, ['stow']);
    const moving = listen(sanitation.resumeSanitation(merging.state)!, sanitation.advance, sanitationSound, 1);
    assert.deepEqual(moving.events, ['sweeperDepart']);
    const quiet = listen(sanitation.resumeSanitation(moving.state)!, sanitation.advance, sanitationSound, 45);
    assert.equal(quiet.state.phase, 'celebrate');
    assert.deepEqual(quiet.events, []);
    assert.equal(sanitationSound(quiet.state, { ...quiet.state, elapsed: 0.74 }), undefined);
    assert.equal(sanitationSound(quiet.state, { ...quiet.state, elapsed: 0.75 }), 'bird');
    assert.equal(sanitationSound(quiet.state, { ...quiet.state, elapsed: 0.95 }), undefined);
    const bird = listen(sanitation.resumeSanitation(quiet.state)!, sanitation.advance, sanitationSound, 2);
    assert.deepEqual(bird.events, ['bird']);
    assert.deepEqual(listen(sanitation.resumeSanitation(bird.state)!, sanitation.advance, sanitationSound, 50).events, []);
  }
});

test('sweeping sounds when the brushes reach rows 1, 5, 9 and 13, once each despite backtracking and reload', () => {
  const first = sanitation.drive(sanitation.grab(sanitation.createSanitation('sweep')), 0.55);
  for (const [row, cue] of [[1, 'sweep'], [5, 'sweepLight'], [9, 'sweep'], [13, 'sweepEnd']] as const) {
    const contact = (0.2 + (row - 1) * 0.6) / 8.2;
    const before = { ...first, swept: contact - 0.001 };
    assert.equal(sanitationSound({ ...before, swept: contact - 0.01 }, before), undefined);
    assert.equal(sanitationSound(before, { ...first, swept: contact + 0.001 }), cue);
  }
  assert.equal(sanitationSound(first, { ...first, swept: 1 }), 'sweepEnd');
  const half = listen(first, sanitation.advance, sanitationSound, 25);
  assert.deepEqual(half.events, ['sweep', 'sweepLight']);
  assert.equal(sanitationSound(first, half.state), 'sweepLight');
  const retraced = listen(sanitation.drive(half.state, 0.15), sanitation.advance, sanitationSound, 20);
  assert.deepEqual(retraced.events, []);
  const saved = sanitation.release(retraced.state, true);
  const again = sanitation.drive(sanitation.grab(sanitation.resumeSanitation(saved)!), 1);
  assert.deepEqual(listen(again, sanitation.advance, sanitationSound, 45).events, ['sweep', 'sweepEnd', 'stow']);
});

test('bottles start at 0.75 s and other recyclables sound on landing, in either pickup order', () => {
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
        const second = { cardboard: 'secondCardboard', paper: 'secondPaper', bottles: 'secondBottles', cans: 'secondCans' };
        const cue = state.recycled.length === 0 ? item : second[item];
        checkSanitationContact(loading, item === 'bottles' ? 0.75 : 0.9, cue);
        assert.deepEqual(settled.events, [cue]);
        state = settled.state;
      }
      assert.equal(state.phase, 'recycle-stow');
      const swing = listen(sanitation.resumeSanitation(state)!, sanitation.advance, sanitationSound, 5);
      assert.deepEqual(swing.events, []);
      const latch = listen(sanitation.resumeSanitation(swing.state)!, sanitation.advance, sanitationSound, 2);
      assert.deepEqual(latch.events, ['sideboard']);
      assert.deepEqual(listen(sanitation.resumeSanitation(latch.state)!, sanitation.advance, sanitationSound, 12).events, []);
    }
  }
});

test('station leaves rustle on the second entrance but not the first across every pairing and resume', () => {
  for (const direction of rail.directions) {
    const round = { ...rail.createRail().round, direction };
    const first = listen(rail.createRail('entrance', round), rail.advance, railSound, 73);
    assert.deepEqual(first.events, []);
    const before = listen(rail.createRail('entrance', round, 2), rail.advance, railSound, 29);
    assert.deepEqual(before.events, []);
    const wind = listen(rail.resumeRail(before.state)!, rail.advance, railSound, 2);
    assert.deepEqual(wind.events, ['leaves']);
    const waiting = listen(rail.resumeRail(wind.state)!, rail.advance, railSound, 50);
    assert.equal(waiting.state.phase, 'choose');
    assert.deepEqual(waiting.events, []);
  }
});

test('rail selection, cancelled approach and partial sliding door never trigger arrival or closing', () => {
  const s = rail.createRail('choose'), held = rail.grab(s, rail.available(s)[0]);
  assert.equal(railSound(s, held), undefined);
  assert.equal(railSound(held, rail.release(held, true)), undefined);
  const parked = listen(rail.drive(held, 1), rail.advance, railSound, 28);
  assert.deepEqual(parked.events, ['high-speed-stop']);
  const half = rail.drive(rail.grab(parked.state, parked.state.selected!), 0.5);
  assert.equal(railSound(parked.state, half), undefined);
  const resumed = rail.resumeRail(half)!;
  const opened = rail.drive(rail.grab(resumed, resumed.selected!), 1);
  assert.equal(railSound(resumed, opened), 'high-speed-open');
  assert.deepEqual(listen(opened, rail.advance, railSound, 180).events, ['leaves', 'high-speed-close']);
});

test('rail passengers hear leaves once on the first arrival only, before the doors close', () => {
  for (const direction of rail.directions) for (const layout of [0, 1] as const) for (let visit = 0; visit < 4; visit++) {
    const riders = rail.createRail('passengers', { direction, layout, palette: 0, cast: 0 }, visit);
    const before = { ...riders, elapsed: 3.19 };
    assert.equal(railSound(riders, before), undefined);
    const breeze = rail.advance(rail.resumeRail(before)!, 0.02);
    assert.equal(railSound(before, breeze), visit === 0 ? 'leaves' : undefined);
    assert.equal(railSound(before, { ...riders, elapsed: 3.5 }), undefined);
    const later = listen(rail.resumeRail(breeze)!, rail.advance, railSound, 80);
    assert.deepEqual(later.events, [`${riders.selected}-close`]);
    assert.equal(railSound(before, { ...riders, phase: 'closing', elapsed: 0 }), `${riders.selected}-close`);
  }
});

test('each train stops and opens once across every pairing after partial approach and door reload', () => {
  for (const direction of rail.directions) for (let visit = 0; visit < 4; visit++) {
    const s = rail.createRail('approach', { ...rail.createRail().round, direction }, visit);
    const partial = listen(rail.drive(rail.grab(s, s.selected!), 0.5), rail.advance, railSound, 9);
    assert.deepEqual(partial.events, []);
    const paused = rail.release(partial.state, true);
    const drag = rail.grab(rail.resumeRail(paused)!, s.selected!);
    const stop = listen(rail.release(rail.drive(drag, 1)), rail.advance, railSound, 28);
    assert.equal(stop.state.phase, 'door');
    assert.deepEqual(stop.events, [`${s.selected}-stop`]);
    const door = rail.grab(rail.resumeRail(stop.state)!, s.selected!);
    const half = rail.drive(door, 0.5);
    assert.equal(railSound(door, half), undefined);
    const cancelled = rail.release(half, true);
    assert.equal(railSound(half, cancelled), undefined);
    const resumed = rail.grab(rail.resumeRail(cancelled)!, s.selected!);
    const opened = rail.drive(resumed, 1);
    assert.equal(railSound(resumed, opened), `${s.selected}-open`);
    assert.deepEqual(listen(rail.resumeRail(opened)!, rail.advance, railSound, 5).events, []);
  }
});

test('all four trains use their own closing sound once in either role, without replay on reload', () => {
  for (const direction of rail.directions) for (let visit = 0; visit < 4; visit++) {
    const riders = rail.createRail('passengers', { ...rail.createRail().round, direction }, visit);
    const before = { ...riders, elapsed: rail.duration(riders) - 0.02 };
    const closing = listen(before, rail.advance, railSound, 6);
    assert.equal(closing.state.phase, 'closing');
    assert.deepEqual(closing.events, [`${riders.selected}-close`]);
    const exit = listen(rail.resumeRail(closing.state)!, rail.advance, railSound, 14);
    assert.equal(exit.state.phase, 'exit');
    assert.deepEqual(exit.events, []);
  }
});

test('each train gets its own motor in every pairing, including the last, after a partial exit and reload', () => {
  for (const direction of rail.directions) for (const layout of [0, 1] as const) for (let visit = 0; visit < 4; visit++) {
    const s = rail.createRail('exit', { direction, layout, palette: 0, cast: 0 }, visit);
    const partial = listen(rail.drive(rail.grab(s, s.selected!), 0.5), rail.advance, railSound, 9);
    assert.deepEqual(partial.events, []);
    const cancelled = rail.release(partial.state, true);
    assert.equal(railSound(partial.state, cancelled), undefined);
    const drag = rail.grab(rail.resumeRail(cancelled)!, s.selected!);
    const exit = listen(rail.release(rail.drive(drag, 1)), rail.advance, railSound, 25);
    assert.deepEqual(exit.events, [s.selected]);
    assert.equal(exit.state.phase, 'departure');
    assert.deepEqual(listen(rail.resumeRail(exit.state)!, rail.advance, railSound, 83).events, visit === 3 ? ['maintenanceRun'] : []);
  }
});

test('the maintenance train sounds only after the last passenger train clears the platform in either order', () => {
  for (const direction of rail.directions) for (const layout of [0, 1] as const) {
    const round = { direction, layout, palette: 0, cast: 0 };
    for (const selected of rail.destinations(round)) {
      const order = [...rail.origins(round), ...rail.destinations(round).filter(t => t !== selected)];
      const last = { ...rail.createRail('departure', round, 3), order, selected };
      const leaving = rail.advance(last, rail.departureSeconds - 0.05);
      assert.equal(railSound(last, leaving), undefined);
      const clear = rail.advance(rail.resumeRail(leaving)!, 0.05);
      assert.equal(clear.phase, 'celebrate');
      assert.equal(railSound(leaving, clear), undefined);
      const run = rail.advance(rail.resumeRail(clear)!, 0.25);
      assert.equal(railSound(clear, run), 'maintenanceRun');
      assert.equal(railSound(leaving, run), 'maintenanceRun');
      assert.deepEqual(listen(rail.resumeRail(run)!, rail.advance, railSound, 185).events, ['maintenanceBrake', 'bird', 'freightBrake']);
      assert.equal(railSound(last, rail.advance(last, 6.3)), 'maintenanceBrake');
    }
  }
});

test('service train sounds and the bird skip expired windows even across a long finale frame', () => {
  for (const direction of rail.directions) for (const layout of [0, 1] as const) {
    const last = rail.createRail('departure', { direction, layout, palette: 0, cast: 0 }, 3);
    for (const [at, until, cue] of [
      [4.05, 4.25, 'maintenanceRun'], [6.25, 6.4, 'maintenanceBrake'],
      [8.7, 8.9, 'bird'], [10.9, 11.05, 'freightBrake'],
    ] as const) {
      const before = rail.advance(last, at - 0.01);
      assert.equal(railSound(last, before), undefined);
      const heard = rail.advance(rail.resumeRail(before)!, 0.02);
      assert.equal(railSound(before, heard), cue);
      assert.equal(railSound(last, rail.advance(last, until - 0.001)), cue);
      assert.equal(railSound(last, rail.advance(last, until)), undefined);
      assert.deepEqual(listen(rail.resumeRail(heard)!, rail.advance, railSound, 10).events, []);
    }
  }
});

test('the field bird calls once on grain truck entry and skips a late frame before parking', () => {
  for (const layout of [0, 1] as const) {
    const start = farm.createFarm('truck-in', { layout, pet: 'cat' });
    const before = farm.advance(start, 0.54);
    assert.equal(farmSound(start, before), undefined);
    const after = farm.advance(farm.resumeFarm(before)!, 0.02);
    assert.equal(farmSound(before, after), 'bird');
    assert.equal(farmSound(before, after, true), 'bird');
    assert.equal(farmSound(before, farm.advance(before, 0.4)), undefined);
    const park = listen(farm.resumeFarm(after)!, farm.advance, farmSound, 30);
    assert.equal(park.state.phase, 'park');
    assert.deepEqual(park.events, []);
  }
});

test('the grain truck brakes once after parking beside the combine', () => {
  const aimed = farm.drive(farm.grab(farm.createFarm('park')), 0.5);
  const partial = listen(aimed, farm.advance, farmSound, 10);
  assert.deepEqual(partial.events, []);
  const paused = farm.release(partial.state, true);
  assert.equal(farmSound(partial.state, paused), undefined);
  const resumed = farm.grab(farm.resumeFarm(paused)!);
  const parked = listen(farm.release(farm.drive(resumed, 1), false), farm.advance, farmSound, 25);
  assert.equal(parked.state.phase, 'pipe');
  assert.deepEqual(parked.events, ['parked']);
});

test('the farm flatbed and loader each brake before the next phase, never on handoff', () => {
  for (const layout of [0, 1] as const) {
    const flat = farm.createFarm('flat-in', { layout, pet: 'dog' });
    const entry = farm.advance(flat, 0.69);
    assert.equal(farmSound(flat, entry), undefined);
    const bird = farm.advance(farm.resumeFarm(entry)!, 0.02);
    assert.equal(farmSound(entry, bird), 'bird');
    for (const [phase, at, cue, following] of [
      ['flat-in', 1.66, 'flatbedStop', 'loader-in'], ['loader-in', 1.51, 'loaderStop', 'pick'],
    ] as const) {
      const start = farm.createFarm(phase, flat.round);
      const before = farm.advance(start, at - 0.01);
      assert.equal(farmSound(phase === 'flat-in' ? bird : start, before), undefined);
      const braking = farm.advance(farm.resumeFarm(before)!, 0.02);
      assert.equal(farmSound(before, braking), cue);
      assert.equal(farmSound(start, braking), cue);
      assert.equal(farmSound(start, farm.advance(start, at + 0.2)), undefined);
      const stopped = listen(farm.resumeFarm(braking)!, farm.advance, farmSound, 14);
      assert.equal(stopped.state.phase, following);
      assert.deepEqual(stopped.events, []);
      assert.equal(farmSound(before, stopped.state), undefined);
    }
  }
});

test('the grain truck starts only on its first movement, not on a new grab mid-haul', () => {
  const held = farm.grab(farm.createFarm('haul'));
  const aimed = farm.drive(held, 0.5);
  assert.equal(farmSound(held, aimed), undefined);
  assert.equal(farmSound(aimed, farm.release(aimed, true)), undefined);
  const moved = listen(aimed, farm.advance, farmSound, 12);
  assert.deepEqual(moved.events, ['haul']);
  const again = farm.grab(farm.resumeFarm(moved.state)!);
  assert.deepEqual(listen(farm.drive(again, 1), farm.advance, farmSound, 25).events, []);
});

test('the cutter rises and the baler shuts once per row, even across a reload', () => {
  for (const [phase, frames, cue] of [
    ['turn', 2, 'raise'], ['dock', 2, 'farRaise'], ['tractor-turn', 7, 'farCloseGate'], ['tractor-out', 3, 'closeGate'],
  ] as const) {
    const start = farm.createFarm(phase, undefined, { cutFirst: 'near', baleFirst: 'far' });
    const before = listen(start, farm.advance, farmSound, frames);
    assert.deepEqual(before.events, []);
    const heard = listen(farm.resumeFarm(before.state)!, farm.advance, farmSound, 1);
    assert.deepEqual(heard.events, [cue]);
    assert.deepEqual(listen(farm.resumeFarm(heard.state)!, farm.advance, farmSound, 10).events, []);
  }
});

test('field turns and departures follow the implement sound once in either row order', () => {
  for (const layout of [0, 1] as const) for (const cutFirst of farm.rows) for (const baleFirst of farm.rows) {
    for (const [phase, frames, first, second] of [
      ['turn', 16, cutFirst === 'far' ? 'farRaise' : 'raise', cutFirst === 'far' ? 'farCombineTurn' : 'combineTurn'],
      ['dock', 17, cutFirst === 'far' ? 'raise' : 'farRaise', cutFirst === 'far' ? 'combineTurn' : 'farCombineTurn'],
      ['combine-out', 21, 'stow', 'combineDepart'],
      ['tractor-turn', 19, baleFirst === 'far' ? 'farCloseGate' : 'closeGate', baleFirst === 'far' ? 'farTractorTurn' : 'tractorTurn'],
      ['tractor-out', 15, baleFirst === 'far' ? 'closeGate' : 'farCloseGate', baleFirst === 'far' ? 'tractorDepart' : 'farTractorDepart'],
    ] as const) {
      const start = farm.createFarm(phase, { layout, pet: 'dog' }, { cutFirst, baleFirst });
      const before = listen(start, farm.advance, farmSound, frames);
      assert.deepEqual(before.events, [first]);
      const moving = listen(farm.resumeFarm(before.state)!, farm.advance, farmSound, 1);
      assert.deepEqual(moving.events, [second]);
      assert.deepEqual(listen(farm.resumeFarm(moving.state)!, farm.advance, farmSound, 16).events, []);
    }
  }
});

test('only a light tractor brake precedes row selection and skips late or restored arrivals', () => {
  for (const layout of [0, 1] as const) {
    const start = farm.createFarm('tractor-in', { layout, pet: 'cat' });
    const before = listen(start, farm.advance, farmSound, 28);
    assert.deepEqual(before.events, []);
    const brake = farm.advance(farm.resumeFarm(before.state)!, 0.05);
    assert.equal(farmSound(before.state, brake), 'tractorStop');
    assert.equal(farmSound(before.state, brake, true), 'tractorStop');
    assert.equal(farmSound(before.state, farm.advance(start, 1.6)), undefined);
    const waiting = listen(farm.resumeFarm(brake)!, farm.advance, farmSound, 14);
    assert.deepEqual(waiting.events, []);
    assert.equal(waiting.state.phase, 'straw');
  }
});

test('reduced motion omits the frozen rice and hidden fry but keeps the actual task sounds', () => {
  const align = farm.createFarm('align');
  assert.deepEqual(listen(align, farm.advance, (s, next) => farmSound(s, next, true), 33).events, ['header']);
  const hoist = fishing.createFishing('hoist');
  assert.deepEqual(listen(hoist, fishing.advance, (s, next) => fishingSound(s, next, true), 43).events, ['trawlCatch']);
});

test('the cutter lowers once for either row, after raising on the turn', () => {
  for (const cutFirst of ['near', 'far'] as const) {
    for (const [phase, frames] of [['align', 20], ['turn', 42]] as const) {
      const before = listen(farm.createFarm(phase, undefined, { cutFirst }), farm.advance, farmSound, frames);
      const turning = cutFirst === 'far' ? ['farRaise', 'farCombineTurn'] : ['raise', 'combineTurn'];
      assert.deepEqual(before.events, phase === 'turn' ? turning : ['breeze']);
      const lowering = listen(farm.resumeFarm(before.state)!, farm.advance, farmSound, 2);
      const row = phase === 'align' ? cutFirst : farm.other(cutFirst);
      assert.deepEqual(lowering.events, [row === 'far' ? 'farHeader' : 'header']);
      assert.deepEqual(listen(farm.resumeFarm(lowering.state)!, farm.advance, farmSound, 20).events, []);
    }
  }
  assert.deepEqual(listen(farm.createFarm('dock'), farm.advance, farmSound, 67).events, ['farRaise', 'farCombineTurn']);
});

test('farm plays only on forward cutting progress, plus three spaced pours per unload', () => {
  const s = farm.drive(farm.grab(farm.createFarm('cut')), 0.5);
  const paused = listen(s, farm.advance, farmSound, 40);
  assert.deepEqual(paused.events, ['stalks', 'stalks', 'stalks']);
  assert.deepEqual(listen(paused.state, farm.advance, farmSound, 10).events, []);
  const first = listen(farm.createFarm('unload'), farm.advance, farmSound, 4);
  assert.deepEqual(first.events, ['firstGrain']);
  const middle = listen(farm.resumeFarm(first.state)!, farm.advance, farmSound, 42);
  assert.deepEqual(middle.events, ['grain']);
  const last = listen(farm.resumeFarm(middle.state)!, farm.advance, farmSound, 2);
  assert.deepEqual(last.events, ['lastGrain']);
  assert.deepEqual(listen(farm.resumeFarm(last.state)!, farm.advance, farmSound, 22).events, []);
});

test('cutting follows grain contact in both directions and stays quiet past the end of the row', () => {
  for (const layout of [0, 1] as const) for (const cutFirst of farm.rows) for (const phase of ['cut', 'back'] as const) {
    const start = farm.grab(farm.createFarm(phase, { layout, pet: 'dog' }, { cutFirst }));
    const row = phase === 'cut' ? cutFirst : farm.other(cutFirst);
    const cue = row === 'near' ? 'stalks' : 'farStalks';
    const last = row === 'near' ? 'lastStalks' : 'farLastStalks';
    let state = farm.drive(start, 0.5);
    const marks = [0.03, 0.32, 0.61, 0.9];
    for (let i = 0; i < 44; i++) {
      if (i === 22) {
        assert.deepEqual(marks, [0.9]);
        assert.equal(farmSound(start, state), cue);
        const paused = farm.release(state, true);
        assert.equal(farmSound(state, paused), undefined);
        state = farm.drive(farm.grab(farm.resumeFarm(paused)!), 1);
      }
      const next = farm.advance(state, 0.05);
      const crossed = marks.length && crop(next, row).grain >= marks[0];
      assert.equal(farmSound(state, next), crossed ? (marks[0] === 0.9 ? last : cue) : undefined);
      if (crossed && marks[0] === 0.9) assert.equal(farmSound(start, next), last);
      if (crossed) marks.shift();
      state = next;
    }
    assert.deepEqual(marks, []);
    assert.equal(farmSound(start, farm.advance(farm.drive(start, 0.8), 2)), undefined);
  }
});

test('the rear pickup reaches straw once per row, after the tractor wheels, even on resume', () => {
  for (const baleFirst of ['near', 'far'] as const) for (const phase of ['bale', 'again'] as const) {
    const tractor = farm.grab(farm.createFarm(phase, undefined, { baleFirst }));
    const before = listen(farm.drive(tractor, 0.5), farm.advance, farmSound, 5);
    assert.deepEqual(before.events, []);
    const paused = farm.release(before.state, true);
    assert.equal(farmSound(before.state, paused), undefined);
    const rolling = listen(farm.drive(farm.grab(farm.resumeFarm(paused)!), 0.5), farm.advance, farmSound, 3);
    const near = (phase === 'bale') === (baleFirst === 'near');
    assert.deepEqual(rolling.events, [near ? 'pickup' : 'farPickup']);
    const again = farm.grab(farm.resumeFarm(rolling.state)!);
    assert.deepEqual(listen(farm.drive(again, 1), farm.advance, farmSound, 40).events, []);
  }
});

test('the auger waits for 20% actual rotation, even after a quick grab, cancellation or reload', () => {
  for (const layout of [0, 1] as const) {
    const start = farm.createFarm('pipe', { layout, pet: 'cat' });
    const aimed = farm.drive(farm.grab(start), 1);
    assert.equal(farmSound(start, aimed), undefined);
    const auto = farm.release(aimed, false);
    assert.deepEqual(listen(auto, farm.advance, farmSound, 5).events, ['pipe']);
    const before = farm.advance(aimed, 0.18);
    assert.ok(before.travel > 0 && before.travel < 0.2);
    assert.equal(farmSound(aimed, before), undefined);
    const paused = farm.release(before, true);
    assert.equal(farmSound(before, paused), undefined);
    const again = farm.drive(farm.grab(farm.resumeFarm(paused)!), 0.2);
    const turn = farm.advance(again, 0.05);
    assert.equal(turn.travel, 0.2);
    assert.equal(farmSound(again, turn), 'pipe');
    const resumed = farm.grab(farm.resumeFarm(turn)!);
    const finish = farm.release(farm.drive(resumed, 1), false);
    assert.deepEqual(listen(finish, farm.advance, farmSound, 44).events, ['firstGrain', 'grain']);
  }
});

test('each baler gate sounds only when fully lifted', () => {
  for (const [phase, baleFirst, expected] of [
    ['gate', 'near', ['gate', 'rolled']], ['gate-last', 'near', ['farGate', 'farLastRolled']],
    ['gate', 'far', ['farGate', 'farRolled']], ['gate-last', 'far', ['gate', 'lastRolled']],
  ] as const) {
    const start = farm.createFarm(phase, undefined, { cutFirst: farm.other(baleFirst), baleFirst });
    const aimed = farm.drive(farm.grab(start), 0.45);
    assert.equal(farmSound(aimed, farm.release(aimed, true)), undefined);
    const moved = listen(aimed, farm.advance, farmSound, 8);
    assert.deepEqual(moved.events, []);
    const again = farm.grab(farm.resumeFarm(farm.release(moved.state, true))!);
    const finish = farm.release(farm.drive(again, 1), false);
    assert.deepEqual(listen(finish, farm.advance, farmSound, 36).events, expected);
  }
});

test('the auger stows after grain stops and both empty clamps lower once during withdrawal', () => {
  for (const [phase, frames, cue, departure] of [
    ['combine-out', 6, 'stow', ['combineDepart']], ['retreat', 8, 'lower', []], ['loader-out', 8, 'lower', ['loaderDepart']],
  ] as const) {
    const before = listen(farm.createFarm(phase), farm.advance, farmSound, frames);
    assert.deepEqual(before.events, []);
    const start = listen(farm.resumeFarm(before.state)!, farm.advance, farmSound, 1);
    assert.deepEqual(start.events, [cue]);
    const away = listen(farm.resumeFarm(start.state)!, farm.advance, farmSound, 55);
    assert.deepEqual(away.events, departure);
  }
});

test('the farm loader departs only after the empty clamp lowers and the final turn finishes', () => {
  for (const layout of [0, 1] as const) for (const loadFirst of ['near', 'far'] as const) {
    const start = farm.createFarm('loader-out', { layout, pet: 'dog' }, { loadFirst });
    const turn = listen(start, farm.advance, farmSound, 28);
    assert.deepEqual(turn.events, ['lower']);
    const away = listen(farm.resumeFarm(turn.state)!, farm.advance, farmSound, 1);
    assert.deepEqual(away.events, ['loaderDepart']);
    assert.deepEqual(listen(farm.resumeFarm(away.state)!, farm.advance, farmSound, 25).events, []);
  }
});

test('the gripper follows the loading row regardless of which bale was rolled first', () => {
  for (const baleFirst of ['near', 'far'] as const) for (const loadFirst of ['near', 'far'] as const) {
    for (const phase of ['clamp', 'clamp-last'] as const) {
      const start = farm.createFarm(phase, undefined, { baleFirst, loadFirst });
      const closing = farm.advance(start, 1.53);
      assert.equal(farmSound(start, closing), undefined);
      const rustle = farm.advance(farm.resumeFarm(closing)!, 0.02);
      const far = phase === 'clamp' ? loadFirst === 'far' : loadFirst === 'near';
      assert.equal(farmSound(closing, rustle), far ? 'farGrip' : 'grip');
      assert.deepEqual(listen(farm.resumeFarm(rustle)!, farm.advance, farmSound, 14).events, []);
    }
  }
});

test('only the far carry sounds at the first turn, then each arm lifts before bale contact', () => {
  for (const layout of [0, 1] as const) for (const loadFirst of farm.rows) for (const phase of ['carry', 'carry-last'] as const) {
    const start = farm.grab(farm.createFarm(phase, { layout, pet: 'dog' }, { loadFirst }));
    const before = farm.advance(farm.drive(start, 0.5), 0.17);
    assert.equal(farmSound(start, before), undefined);
    const cancelled = farm.release(before, true);
    assert.equal(farmSound(before, cancelled), undefined);
    const again = farm.drive(farm.grab(farm.resumeFarm(cancelled)!), 0.5);
    const turning = farm.advance(again, 0.02);
    const row = phase === 'carry' ? loadFirst : farm.other(loadFirst);
    assert.equal(farmSound(again, turning), row === 'far' ? 'farCarry' : undefined);
    const partial = listen(turning, farm.advance, farmSound, 21);
    assert.deepEqual(partial.events, []);
    const paused = farm.release(partial.state, true);
    assert.equal(farmSound(partial.state, paused), undefined);
    const resumed = farm.grab(farm.resumeFarm(paused)!);
    const lifting = listen(farm.release(farm.drive(resumed, 1), false), farm.advance, farmSound, 25);
    assert.equal(lifting.state.phase, phase === 'carry' ? 'place' : 'place-last');
    assert.deepEqual(lifting.events, ['lift']);
    assert.deepEqual(listen(farm.resumeFarm(lifting.state)!, farm.advance, farmSound, 30).events, [phase === 'carry' ? 'placed' : 'lastBale']);
  }
});

test('both bales land before the jaws open and only the final load needs straps', () => {
  for (const loadFirst of ['near', 'far'] as const) for (const phase of ['place', 'place-last'] as const) {
    const row = phase === 'place' ? loadFirst : farm.other(loadFirst);
    const before = listen(farm.createFarm(phase, undefined, { loadFirst }), farm.advance, farmSound, 28);
    assert.equal(balePose(before.state, row, 16).owner, 'loader');
    assert.deepEqual(before.events, []);
    const contact = listen(farm.resumeFarm(before.state)!, farm.advance, farmSound, 1);
    assert.equal(balePose(contact.state, row, 16).owner, 'flat');
    assert.deepEqual(contact.events, [phase === 'place' ? 'placed' : 'lastBale']);
    const after = listen(farm.resumeFarm(contact.state)!, farm.advance, farmSound, 30);
    assert.deepEqual(after.events, phase === 'place' ? ['lower'] : ['strap']);
  }
});

test('one ratchet run ends as the second strap pulls tight after the last bale is placed', () => {
  const start = farm.createFarm('secure');
  const before = farm.advance(start, 0.92);
  assert.equal(farmSound(start, before), undefined);
  const tightened = farm.advance(farm.resumeFarm(before)!, 0.02);
  assert.equal(farmSound(before, tightened), 'strap');
  assert.deepEqual(listen(farm.resumeFarm(tightened)!, farm.advance, farmSound, 14).events, []);
});

test('each bale rustles once at first ground contact using its actual row in either baling order', () => {
  for (const baleFirst of ['near', 'far'] as const) {
    for (const phase of ['roll', 'roll-last'] as const) {
      const start = farm.createFarm(phase, undefined, { baleFirst });
      const drop = listen(start, farm.advance, farmSound, 17);
      assert.deepEqual(drop.events, []);
      const contact = listen(farm.resumeFarm(drop.state)!, farm.advance, farmSound, 1);
      const far = phase === 'roll' ? baleFirst === 'far' : baleFirst === 'near';
      const cue = phase === 'roll' ? far ? 'farRolled' : 'rolled' : far ? 'farLastRolled' : 'lastRolled';
      assert.deepEqual(contact.events, [cue]);
      const after = listen(farm.resumeFarm(contact.state)!, farm.advance, farmSound, 30);
      const close = far ? 'farCloseGate' : 'closeGate';
      assert.deepEqual(after.events, phase === 'roll' ? [close] : [close, far ? 'farTractorDepart' : 'tractorDepart']);
    }
  }
});

test('the loaded farm flatbed moves once before the visible pet calls, with no replay on reload', () => {
  for (const layout of [0, 1] as const) for (const pet of ['cat', 'dog'] as const) {
    const dispatch = farm.createFarm('dispatch', { layout, pet });
    const held = farm.grab(dispatch), partial = farm.drive(held, 0.5);
    assert.equal(farmSound(held, partial), undefined);
    assert.equal(farmSound(partial, farm.release(partial, true)), undefined);
    const paused = listen(partial, farm.advance, farmSound, 12);
    assert.deepEqual(paused.events, ['flatbedDepart']);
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
  const at = fishing.showStart + kittenHeadLift.start;
  const before = fishing.advance(end, at - 0.02);
  assert.equal(fishingSound(end, before), undefined);
  const lift = fishing.advance(fishing.resumeFishing(before)!, 0.05);
  assert.equal(fishingSound(before, lift), 'cat');
  assert.equal(fishingSound(before, lift, true), undefined);
  assert.equal(fishingSound(before, fishing.advance(end, at + 0.199)), 'cat');
  const late = fishing.advance(end, at + 0.2);
  assert.ok(late.elapsed < fishing.showStart + kittenHeadLift.end);
  assert.equal(fishingSound(before, late), undefined);
  assert.equal(fishingSound(late, fishing.advance(fishing.resumeFishing(late)!, 0.05)), undefined);
  assert.equal(fishingSound(before, fishing.advance(before, 1)), undefined);
  assert.deepEqual(listen(fishing.resumeFishing(lift)!, fishing.advance, fishingSound, 360).events, ['returning']);
});

test('the two crabs share one soft reaction on the completion clock, only while their claws rise', () => {
  const end = fishing.createFishing('complete');
  const before = fishing.advance(end, 14.29);
  assert.equal(fishingSound(end, before), undefined);
  const raised = fishing.advance(fishing.resumeFishing(before)!, 0.02);
  assert.equal(fishingSound(before, raised), 'claws');
  assert.equal(fishingSound(before, raised, true), undefined);
  assert.equal(fishingSound(before, fishing.advance(end, 14.5)), undefined);
  assert.deepEqual(listen(fishing.resumeFishing(raised)!, fishing.advance, fishingSound, 65).events, ['cat']);
});

test('the shore lap follows the first child looking at the catch, without late or static playback', () => {
  for (const layout of [0, 1] as const) for (const pair of [0, 1, 2] as const) {
    const end = fishing.createFishing('complete', { layout, pair });
    const shore = fishing.showStart + 8.5;
    const before = fishing.advance(end, shore - 0.01);
    assert.equal(fishingSound(end, before), undefined);
    const after = fishing.advance(fishing.resumeFishing(before)!, 0.02);
    assert.equal(fishingSound(before, after), 'lap');
    assert.equal(fishingSound(before, after, true), undefined);
    assert.equal(fishingSound(before, fishing.advance(end, shore + 0.2)), undefined);
    assert.deepEqual(listen(fishing.resumeFishing(after)!, fishing.advance, fishingSound, 68).events, []);
  }
});

test('both leisure boats sound at the harbor center on the show clock in either layout', () => {
  for (const layout of [0, 1] as const) for (const pair of [0, 1, 2] as const) {
    const round = { layout, pair };
    const end = fishing.createFishing('complete', round);
    const firstCenter = fishing.showStart + (pair === 1 ? 0.56 : 0.52) * fishing.phrase;
    const approaching = fishing.advance(end, firstCenter - 0.025);
    const passed = fishing.advance(fishing.resumeFishing(approaching)!, 0.05);
    assert.ok(crossings(round, approaching.elapsed, 25)[0].x < 0);
    assert.ok(crossings(round, passed.elapsed, 25)[0].x > 0);
    assert.equal(fishingSound(end, approaching), undefined);
    assert.equal(fishingSound(approaching, passed), pair === 1 ? 'sailboat' : 'speedboat');
    assert.equal(fishingSound(approaching, passed, true), undefined);
    assert.equal(fishingSound(approaching, fishing.advance(approaching, 0.3)), undefined);
    assert.deepEqual(listen(fishing.resumeFishing(passed)!, fishing.advance, fishingSound, 210).events, ['lap', 'claws', 'cat']);
    const center = fishing.showStart + (pair === 2 ? 2.065 : 1.975) * fishing.phrase;
    const before = fishing.advance(end, center - 0.025);
    const after = fishing.advance(fishing.resumeFishing(before)!, 0.05);
    assert.ok(crossings(round, before.elapsed, 25)[1].x > 0);
    assert.ok(crossings(round, after.elapsed, 25)[1].x < 0);
    assert.equal(fishingSound(end, before), undefined);
    assert.equal(fishingSound(before, after), pair === 2 ? 'sailboat' : 'returning');
    assert.equal(fishingSound(before, after, true), undefined);
    assert.equal(fishingSound(before, fishing.advance(before, 1)), undefined);
    assert.deepEqual(listen(fishing.resumeFishing(after)!, fishing.advance, fishingSound, 210).events, []);
  }
});

test('fishing trawler wake waits for movement after turning and yields to the mooring on return', () => {
  for (const layout of [0, 1] as const) {
    const turn = fishing.createFishing('turn', { layout, pair: 0 });
    const dock = fishing.advance(turn, fishing.times.turn);
    assert.equal(fishingSound(turn, dock), undefined);
    const drag = fishing.drive(fishing.grab(dock), 0.4);
    assert.equal(fishingSound(dock, drag), undefined);
    assert.equal(fishingSound(drag, fishing.release(drag, true)), undefined);
    const partial = listen(drag, fishing.advance, fishingSound, 10);
    assert.deepEqual(partial.events, ['dockWake']);
    const resumed = fishing.grab(fishing.resumeFishing(fishing.release(partial.state, true))!);
    const unloading = listen(fishing.release(fishing.drive(resumed, 1), false), fishing.advance, fishingSound, 20);
    assert.deepEqual(unloading.events, ['trawlMoor']);
    assert.equal(unloading.state.phase, 'unload');
    assert.equal(fishingSound(drag, unloading.state), undefined);
  }
});

test('each fishing boat gets one wake on the way in, with no repeated cue for steering', () => {
  const held = fishing.grab(fishing.createFishing('sail'));
  const aimed = fishing.drive(held, 0.5);
  assert.equal(fishingSound(held, aimed), undefined);
  const moved = listen(aimed, fishing.advance, fishingSound, 12);
  assert.deepEqual(moved.events, ['skiff']);
  const again = fishing.grab(fishing.resumeFishing(moved.state)!);
  assert.deepEqual(listen(fishing.drive(again, 1), fishing.advance, fishingSound, 36).events, []);
  for (const layout of [0, 1] as const) for (const [phase, cue, at] of [
    ['net-in', 'sail', 0.55], ['crab-in', 'crabWake', 0.65], ['trawl-in', 'trawlWake', 0.65],
  ] as const) {
    const start = fishing.createFishing(phase, { layout, pair: 0 });
    const before = fishing.advance(start, at - 0.01);
    assert.equal(fishingSound(start, before), undefined);
    const entry = fishing.advance(fishing.resumeFishing(before)!, 0.02);
    assert.equal(fishingSound(before, entry), cue);
    assert.deepEqual(listen(fishing.resumeFishing(entry)!, fishing.advance, fishingSound, 40).events, []);
  }
});

test('the lift net boat leaves a single quay lap before the crab boat enters', () => {
  for (const layout of [0, 1] as const) for (const school of [0, 1] as const) {
    const docked = fishing.createFishing('net-unload', { layout, pair: 0 }, { school });
    const leaving = listen(docked, fishing.advance, fishingSound, 56);
    assert.deepEqual(leaving.events, ['netMoor', 'basket']);
    assert.equal(leaving.state.phase, 'net-out');
    const lap = listen(fishing.resumeFishing(leaving.state)!, fishing.advance, fishingSound, 3);
    assert.deepEqual(lap.events, ['lap']);
    assert.deepEqual(listen(fishing.resumeFishing(lap.state)!, fishing.advance, fishingSound, 44).events, ['crabWake']);
  }
});

test('a distant gull follows the crab basket and finishes before the trawler enters', () => {
  for (const layout of [0, 1] as const) {
    const before = listen(fishing.createFishing('crab-out', { layout, pair: 0 }), fishing.advance, fishingSound, 8);
    assert.deepEqual(before.events, []);
    const gull = listen(fishing.resumeFishing(before.state)!, fishing.advance, fishingSound, 2);
    assert.deepEqual(gull.events, ['gull']);
    const next = listen(fishing.resumeFishing(gull.state)!, fishing.advance, fishingSound, 44);
    assert.deepEqual(next.events, ['trawlWake']);
  }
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

test('completed fishing gestures distinguish wet net, crab pot and trawl drum from the reel', () => {
  for (const [phase, sound] of [
    ['reel', 'reel'], ['reel-last', 'reel'], ['lift', 'farDrain'], ['pull', 'pot'], ['haul', 'drum'],
  ] as const) {
    const moving = fishing.drive(fishing.grab(fishing.createFishing(phase)), 1);
    assert.equal(fishingSound(moving, fishing.release(moving, true)), undefined);
    const partial = listen(fishing.release(moving, false), fishing.advance, fishingSound, 11);
    assert.deepEqual(partial.events, []);
    const aboard = listen(fishing.resumeFishing(partial.state)!, fishing.advance, fishingSound, 4);
    assert.deepEqual(aboard.events, [sound], phase);
    assert.deepEqual(listen(fishing.resumeFishing(aboard.state)!, fishing.advance, fishingSound, 10).events, []);
  }
});

test('single fish, full nets and crabs land once per catch before the nets fold away', () => {
  for (const [phase, frames, cue] of [
    ['land', 21, 'landed'], ['land-last', 21, 'secondFish'], ['tip', 30, 'farHaul'], ['empty', 31, 'crabs'], ['hoist', 35, 'trawlCatch'],
  ] as const) {
    const falling = listen(fishing.createFishing(phase, undefined, { firstFish: 1 }), fishing.advance, fishingSound, frames);
    assert.deepEqual(falling.events, phase === 'hoist' ? ['fry'] : [], phase);
    const contact = listen(fishing.resumeFishing(falling.state)!, fishing.advance, fishingSound, 1);
    assert.deepEqual(contact.events, [cue], phase);
    assert.deepEqual(listen(fishing.resumeFishing(contact.state)!, fishing.advance, fishingSound, 25).events, [], phase);
  }
});

test('the skiff and crab boat each have one water cue on return, leaving the net boat quiet', () => {
  for (const [phase, frames, cue, moor] of [
    ['skiff-home', 31, 'lap', 'skiffMoor'], ['net-home', 45, undefined, 'netMoor'], ['crab-home', 35, 'shallows', 'crabMoor'],
  ] as const) {
    const before = listen(fishing.createFishing(phase), fishing.advance, fishingSound, frames);
    assert.deepEqual(before.events, []);
    const water = listen(fishing.resumeFishing(before.state)!, fishing.advance, fishingSound, 2);
    assert.deepEqual(water.events, cue ? [cue] : []);
    assert.deepEqual(listen(fishing.resumeFishing(water.state)!, fishing.advance, fishingSound, 21).events, [moor]);
  }
});

test('the square net unfolds at the chosen distance over either school before reaching the water', () => {
  for (const layout of [0, 1] as const) for (const school of [0, 1] as const) {
    const s = fishing.createFishing('unfold', { layout, pair: 0 }, { school });
    const before = fishing.advance(s, 0.53);
    assert.equal(fishingSound(s, before), undefined);
    const open = fishing.advance(fishing.resumeFishing(before)!, 0.02);
    assert.equal(fishingSound(before, open), school === 0 ? 'farUnfold' : 'unfold');
    const ready = listen(fishing.resumeFishing(open)!, fishing.advance, fishingSound, 12);
    assert.equal(ready.state.phase, 'lower');
    assert.deepEqual(ready.events, []);
    assert.equal(fishingSound(before, ready.state), undefined);
  }
});

test('wet net and catch follow the chosen school until the boat returns to the quay', () => {
  for (const layout of [0, 1] as const) for (const school of [0, 1] as const) {
    const lift = fishing.createFishing('lift', { layout, pair: 0 }, { school });
    const hauled = fishing.release(fishing.drive(fishing.grab(lift), 1), false);
    const tip = fishing.advance(fishing.resumeFishing(hauled)!, 0.65);
    assert.equal(fishingSound(hauled, tip), school === 0 ? 'farDrain' : 'drain');
    const before = fishing.advance(tip, 1.5);
    assert.equal(fishingSound(tip, before), undefined);
    const landed = fishing.advance(fishing.resumeFishing(before)!, 0.02);
    assert.equal(fishingSound(before, landed), school === 0 ? 'farHaul' : 'haul');
    assert.deepEqual(listen(fishing.resumeFishing(landed)!, fishing.advance, fishingSound, 105).events,
      ['netMoor', 'basket']);
  }
});

test('the square net splash and the following fish use the same distance after resume', () => {
  for (const layout of [0, 1] as const) for (const school of [0, 1] as const) {
    const lower = fishing.createFishing('lower', { layout, pair: 0 }, { school });
    const moving = fishing.drive(fishing.grab(lower), 1);
    assert.equal(fishingSound(moving, fishing.release(moving, true)), undefined);
    const partial = listen(fishing.release(moving, false), fishing.advance, fishingSound, 11);
    assert.deepEqual(partial.events, []);
    const dropped = listen(fishing.resumeFishing(partial.state)!, fishing.advance, fishingSound, 4);
    assert.deepEqual(dropped.events, [school === 0 ? 'farNet' : 'net']);
    const gathered = listen(fishing.resumeFishing(dropped.state)!, fishing.advance, fishingSound, 24);
    assert.deepEqual(gathered.events, [school === 0 ? 'farSchool' : 'school']);
  }
});

test('trap and trawl splash only when the gear reaches the water', () => {
  for (const [phase, cue] of [['pot', 'trap'], ['set', 'trawl']] as const) {
    const moving = fishing.drive(fishing.grab(fishing.createFishing(phase)), 1);
    assert.equal(fishingSound(moving, fishing.release(moving, true)), undefined);
    const partial = listen(fishing.release(moving, false), fishing.advance, fishingSound, 11);
    assert.deepEqual(partial.events, []);
    const dropped = listen(fishing.resumeFishing(partial.state)!, fishing.advance, fishingSound, 4);
    assert.deepEqual(dropped.events, [cue]);
    assert.deepEqual(listen(fishing.resumeFishing(dropped.state)!, fishing.advance, fishingSound, 15).events, []);
  }
});

test('the school and the first crab sound once between the splash and the lift instruction', () => {
  for (const layout of [0, 1] as const) for (const school of [0, 1] as const) {
    for (const [phase, at, cue, following] of [
      ['gather', 0.7475, school === 0 ? 'farSchool' : 'school', 'lift'], ['crawl', 1.266, 'crawl', 'pull'],
    ] as const) {
      const start = fishing.createFishing(phase, { layout, pair: 0 }, { school });
      const before = fishing.advance(start, at - 0.001);
      assert.equal(fishingSound(start, before), undefined);
      const caught = fishing.advance(fishing.resumeFishing(before)!, 0.002);
      assert.equal(fishingSound(before, caught), cue);
      assert.equal(fishingSound(before, caught, true), cue);
      const ready = listen(fishing.resumeFishing(caught)!, fishing.advance, fishingSound, 12);
      assert.equal(ready.state.phase, following);
      assert.deepEqual(ready.events, []);
      assert.equal(fishingSound(before, ready.state), undefined);
    }
  }
});

test('the trawl swells once per school, with no repeat after reversing, cancelling or reloading', () => {
  for (const layout of [0, 1] as const) {
    const s = fishing.createFishing('tow', { layout, pair: 0 });
    const continuous = fishing.release(fishing.drive(fishing.grab(s), 1), false);
    assert.deepEqual(listen(continuous, fishing.advance, fishingSound, 48).events, ['fill', 'fullNet']);
    const drag = fishing.drive(fishing.grab(s), 0.5);
    assert.equal(fishingSound(s, drag), undefined);
    const approach = listen(drag, fishing.advance, fishingSound, 17);
    assert.deepEqual(approach.events, []);
    const first = listen(approach.state, fishing.advance, fishingSound, 1);
    assert.deepEqual(first.events, ['fill']);
    const back = fishing.drive(first.state, 0);
    assert.equal(fishingSound(first.state, back), undefined);
    const paused = fishing.release(back, true);
    assert.equal(fishingSound(back, paused), undefined);
    const resume = fishing.drive(fishing.grab(fishing.resumeFishing(paused)!), 1);
    const next = listen(resume, fishing.advance, fishingSound, 22);
    assert.deepEqual(next.events, []);
    const second = listen(next.state, fishing.advance, fishingSound, 1);
    assert.deepEqual(second.events, ['fullNet']);
    assert.deepEqual(listen(fishing.resumeFishing(second.state)!, fishing.advance, fishingSound, 12).events, []);
    assert.equal(fishingSound(s, fishing.createFishing('haul', s.round)), 'fullNet');
  }
});

test('fishing plays no splash on a cancelled cast and lands all four baskets at shelf contact', () => {
  const cast = fishing.drive(fishing.grab(fishing.createFishing('cast')), 1, -1);
  assert.equal(fishingSound(cast, fishing.release(cast, true)), undefined);
  assert.equal(fishingSound(cast, fishing.release(cast, false)), 'splash');
  const expected = {
    'skiff-unload': ['skiffMoor', 'skiffBasket'], 'net-unload': ['netMoor', 'basket'],
    'crab-unload': ['crabMoor', 'crabBasket'], unload: ['trawlMoor', 'basket'],
  };
  for (const phase of unloadStages) for (const layout of [0, 1] as const) {
    const [mooring, basket] = expected[phase];
    const ropes = listen(fishing.createFishing(phase, { layout, pair: 0 }), fishing.advance, fishingSound, 1);
    assert.deepEqual(ropes.events, [mooring]);
    const carrying = listen(fishing.resumeFishing(ropes.state)!, fishing.advance, fishingSound, 35);
    assert.deepEqual(carrying.events, []);
    const landing = listen(fishing.resumeFishing(carrying.state)!, fishing.advance, fishingSound, 1);
    assert.deepEqual(landing.events, [basket]);
    assert.equal(landing.state.phase, phase);
    const resumed = fishing.resumeFishing(landing.state)!;
    assert.deepEqual(listen(resumed, fishing.advance, fishingSound, 18).events, []);
  }
});
