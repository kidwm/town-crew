import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Effect } from 'effect';
import { browser, Element, renderer } from '../../tests/helpers/lifecycle.ts';
import { createHouseScene } from './house-build/scene.ts';
import { createHouse, DELIVERY_STOP } from './house-build/domain/house.ts';
import { DEFAULT_ROUND } from './house-build/domain/round.ts';
import { createFireScene } from './fire-rescue/scene.ts';
import { createFire, ENGINE_STOP, STREET_STOP } from './fire-rescue/domain/fire.ts';
import { createTrafficScene } from './traffic-rescue/scene.ts';
import { createTraffic, driveEnd } from './traffic-rescue/domain/traffic.ts';
import { createMountainScene } from './mountain-clearance/scene.ts';
import { createMountain } from './mountain-clearance/domain/mountain.ts';
import { createPoliceScene } from './police-patrol/scene.ts';
import * as police from './police-patrol/domain/police.ts';
import { createTransferScene } from './passenger-transfer/scene.ts';
import * as transit from './passenger-transfer/domain/transit.ts';
import { createSanitationScene } from './sanitation/scene.ts';
import { createSanitation } from './sanitation/domain/sanitation.ts';
import { createRailScene } from './rail-transfer/scene.ts';
import * as rail from './rail-transfer/domain/rail.ts';
import { createGesture, gestureValue } from './rail-transfer/domain/gesture.ts';

interface Point { x: number; y: number }
type Stroke = { from: Point; to: Point };
function dragEnd(anchor: Point, h: Stroke) {
  return { x: anchor.x + h.to.x - h.from.x, y: anchor.y + h.to.y - h.from.y };
}

for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [740, 360]]) {
  test(`parking ${width}×${height}: actual grab, destination and handoff`, async t => {
    browser(t);
    const host = new Element(), stub = renderer();
    host.clientWidth = stub.canvas.clientWidth = width;
    host.clientHeight = stub.canvas.clientHeight = height;
    globalThis.ResizeObserver = class {
      private readonly resize: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) { this.resize = callback; }
      observe() { this.resize([], this); }
      unobserve() {}
      disconnect() {}
    };
    let world!: THREE.Scene, camera!: THREE.Camera;
    Object.assign(stub.fake, {
      render(scene: THREE.Scene, view: THREE.Camera) {
        world = scene; camera = view;
        scene.updateMatrixWorld(); camera.updateMatrixWorld();
      },
    });
    const args = [host as unknown as HTMLElement, stub.make] as const;
    const marker = (name: string) => world.getObjectByName(name) as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    const sizes = new Map<string, number>();
    function check(name: string, { from, to }: Stroke) {
      const bay = marker(name);
      assert.ok(bay.visible && !bay.material.uniforms.aligned.value, name);
      const corners = bay.material.uniforms.corners.value as THREE.Vector2[];
      const points = corners.map(p => {
        const v = bay.localToWorld(new THREE.Vector3(p.x, p.y, 0)).project(camera);
        return new THREE.Vector2((1 + v.x) * width / 2, (1 - v.y) * height / 2);
      });
      for (const p of [...points, from]) assert.ok(p.x > 0 && p.x < width && p.y > 0 && p.y < height, name + JSON.stringify(p));
      const sides = points.map((p, i) => points[(i + 1) % 4].clone().sub(p).cross(new THREE.Vector2(to.x, to.y).sub(p)));
      assert.ok(sides.every(d => d > 0) || sides.every(d => d < 0), name + ' arrow outside bay');
      assert.ok(Math.hypot(to.x - from.x, to.y - from.y) >= 10, name + ' stroke');
      sizes.set(name, Math.round(new THREE.Box2().setFromPoints(points).getSize(new THREE.Vector2()).x));
    }
    function green(name: string) {
      assert.ok(marker(name).visible && marker(name).material.uniforms.aligned.value, name);
    }
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const house = yield* createHouseScene(...args);
      const fire = yield* createFireScene(...args);
      const traffic = yield* createTrafficScene(...args);
      const mountain = yield* createMountainScene(...args);
      const patrol = yield* createPoliceScene(...args);
      const terminal = yield* createTransferScene(...args);
      const collection = yield* createSanitationScene(...args);
      const station = yield* createRailScene(...args);
      for (const phase of ['dispatch', 'ambulance'] as const) {
        const s = { ...createFire(phase), action: 'ready' as const };
        fire.render(s, 0);
        const h = fire.dragHint(s)!;
        check('fire-parking', h);
        assert.ok(fire.hit(h.from.x, h.from.y, s));
        const end = phase === 'dispatch' ? ENGINE_STOP : STREET_STOP;
        const x = (p: Point) => fire.onPlane(p.x, p.y, false, 1.5, s)!.x;
        assert.ok(s.truckX + x(h.to) - x(h.from) > end - 0.2);
        fire.render({ ...s, truckX: end, action: 'working' }, 1);
        green('fire-parking');
      }
      for (const phase of ['police', 'ambulance', 'sweeper'] as const) {
        const s = { ...createTraffic(phase), action: 'ready' as const };
        traffic.render(s, 0);
        const h = traffic.dragHint(s)!;
        check(phase + '-parking', h);
        assert.ok(traffic.hit(h.from.x, h.from.y, s));
        const x = (p: Point) => traffic.onPlane(p.x, p.y, 1, s)!.x;
        assert.ok(s.truckX + x(h.to) - x(h.from) >= driveEnd(s) - 0.03);
        traffic.render({ ...s, action: 'working', truckX: driveEnd(s) }, 1);
        green(phase + '-parking');
      }
      traffic.render(createTraffic('sweep'), 2);
      assert.equal(marker('sweeper-parking').visible, false);
      for (const layout of [0, 1] as const) {
        for (const phase of ['delivery-one', 'delivery-two'] as const) {
          const s = { ...createHouse(phase, { ...DEFAULT_ROUND, layout }), action: 'ready' as const };
          house.render(s, 0);
          const h = house.dragHint(s)!;
          check('delivery-parking', h);
          assert.ok(house.hit(h.from.x, h.from.y, s));
          const x = (p: Point) => house.onPlane(p.x, p.y, 1.5)!.x;
          assert.ok(s.truckX + x(h.to) - x(h.from) >= DELIVERY_STOP - 0.15);
          house.render({ ...s, action: 'working', truckX: DELIVERY_STOP }, 1);
          green('delivery-parking');
          house.render({ ...s, action: 'working', truckX: DELIVERY_STOP }, 1.5);
          assert.equal(marker('delivery-parking').visible, false);
        }
        for (const id of [0, 1] as const) {
          const s = { ...createMountain('load-soil', { layout, pattern: 'spread', palette: 0 }), loaderSelected: id, loaderCarrying: true };
          mountain.render(s, 0);
          const h = mountain.hint(s)!;
          check('loader-parking', h);
          assert.ok(mountain.hit(h.from.x, h.from.y, s));
          assert.equal(mountain.loaderTarget(s, dragEnd(mountain.task(s).from, h), h.to).desired, 1);
          assert.equal(mountain.goals(s).length, 0);
          mountain.render({ ...s, action: 'dragging', loaderTravel: 1, dwell: 0.1 }, 1);
          green('loader-parking');
          const parked = { ...s, loaderDocked: true };
          mountain.render(parked, 2);
          assert.equal(marker('loader-parking').visible, false);
          assert.equal(mountain.goals(parked)[0].id, 'raise');
        }
        for (const [phase, vehicle, name] of [['setup', 'police', 'patrol'], ['guard', 'bike0', 'guard'], ['guard', 'bike1', 'guard'], ['van', 'van', 'van'], ['tow', 'tow', 'tow']] as const) {
          const s = police.createPolice(phase, { layout, traffic: 'taxi-first', color: 0 });
          patrol.render(s, 0, vehicle);
          const h = patrol.hint(s, vehicle)!;
          check(name + '-parking', h);
          assert.equal(patrol.hit(h.from.x, h.from.y, s), vehicle);
          const held = police.grab(s, vehicle);
          const aim = patrol.target(held, vehicle, dragEnd(patrol.task(s, vehicle).from, h));
          assert.equal(aim, 1, name);
          let moving = police.drive(held, aim);
          for (let i = 0; i < 40 && !moving.elapsed; i++) moving = police.advance(moving, 0.1);
          patrol.render(moving, 1);
          green(name + '-parking');
          patrol.render(police.release(moving, true), 1.1);
          assert.equal(marker(name + '-parking').material.uniforms.aligned.value, false);
        }
        const round = { layout, palette: 0, cast: 0 };
        for (const phase of ['garbage-arrival', 'recycle-arrival', 'food-arrival'] as const) {
          for (const travel of [0, 0.99]) {
            const s = { ...createSanitation(phase, round), travel, aim: travel };
            collection.render(s, 0);
            const h = collection.hint(s)!;
            check('collection-parking', h);
            assert.equal(collection.hit(h.from, s), 'vehicle');
            assert.ok(collection.target(s, dragEnd(collection.task(s).from, h)) >= 0.995);
          }
        }
        for (const companion of ['school', 'coach'] as const) {
          for (const phase of ['bus-arrival', 'choose', 'coach-arrival'] as const) {
            const s = transit.createTransit(phase, { ...round, companion });
            for (const v of transit.available(s)) {
              terminal.render(s, 0, v);
              const h = terminal.hint(s, v)!;
              const name = v === 'taxi' ? 'taxi-parking' : 'bus-parking';
              check(name, h);
              assert.equal(terminal.hit(h.from.x, h.from.y, s), v);
              if (phase === 'choose') {
                for (const choice of ['taxi', companion] as const) {
                  const { button } = terminal.choice(s, choice);
                  assert.ok(button.x >= 60 && button.x <= width - 60 && button.y >= 26 && button.y <= height - 26);
                  for (const p of [h.from, h.to]) {
                    assert.ok(Math.abs(button.x - p.x) > 60 || Math.abs(button.y - p.y) > 26, choice + ' button blocks ' + v);
                  }
                }
              }
              const held = transit.grab(s, v);
              terminal.render(held, 0.1);
              assert.ok(marker(name).visible);
              assert.equal(marker(v === 'taxi' ? 'bus-parking' : 'taxi-parking').visible, false);
              assert.equal(terminal.target(held, v, dragEnd(terminal.task(s, v).from, h)), 1);
              terminal.render(transit.release(held, true), 0.2);
              if (phase === 'choose') assert.ok(marker('bus-parking').visible && marker('taxi-parking').visible);
            }
          }
        }
        for (const direction of ['city', 'outbound'] as const) {
          const s = rail.createRail('choose', { ...round, direction });
          for (const train of rail.available(s)) {
            station.render(s, 0);
            const task = station.task(s, train), name = 'rail-parking-' + train;
            check(name, task);
            assert.equal(station.hit(task.from.x, task.from.y, s), train);
            const aim = gestureValue(createGesture(task, task.from), task.to, false)!;
            assert.equal(aim, 1);
            let moving = rail.drive(rail.grab(s, train), aim);
            station.render(moving, 0.1);
            for (const other of rail.trains) assert.equal(marker('rail-parking-' + other).visible, train === other);
            assert.equal(marker(name).material.uniforms.aligned.value, false);
            for (let i = 0; i < 8; i++) moving = rail.advance(moving, 0.1);
            station.render(moving, 1);
            green(name);
            station.render(rail.release(moving, true), 1.1);
            assert.equal(marker(name).material.uniforms.aligned.value, false);
          }
        }
      }
    })));
    t.diagnostic(JSON.stringify(Object.fromEntries(sizes)));
  });
}
