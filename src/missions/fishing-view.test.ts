import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Effect } from 'effect';
import { browser, Element, renderer } from '../../tests/helpers/lifecycle.ts';
import { createFishingScene } from './sea-fishing/scene.ts';
import { advance, boat, createFishing, grab, release, showEnd, showStart, steps, times } from './sea-fishing/domain/fishing.ts';
import { drag, distance } from './sea-fishing/domain/gesture.ts';

const fleet = ['skiff', 'lift-boat', 'crabber', 'trawler'];
for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [740, 360]]) {
  test(`fishing projection ${width}×${height}: real vehicle envelopes, target reach, handoff and outer edges`, async (t) => {
    browser(t);
    const media = { matches: false };
    globalThis.matchMedia = () => media as MediaQueryList;
    const host = new Element(), stub = renderer();
    host.clientWidth = width;
    host.clientHeight = height;
    let world: THREE.Scene, view: THREE.Camera;
    Object.assign(stub.fake, {
      render(scene: THREE.Scene, camera: THREE.Camera) {
        world = scene;
        view = camera;
        scene.updateMatrixWorld();
      },
    });
    function bounds(name: string) {
      const node = world.getObjectByName(name)!;
      const rect = new THREE.Box2();
      node.traverseVisible((mesh) => {
        if (!(mesh instanceof THREE.Mesh) || mesh.material.opacity === 0) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const b = mesh.geometry.boundingBox;
        for (const x of [b.min.x, b.max.x]) {
          for (const y of [b.min.y, b.max.y]) {
            for (const z of [b.min.z, b.max.z]) {
              const p = new THREE.Vector3(x, y, z).applyMatrix4(mesh.matrixWorld).project(view);
              rect.expandByPoint(new THREE.Vector2((p.x + 1) * width / 2, (1 - p.y) * height / 2));
            }
          }
        }
      });
      return rect;
    }
    const sizes = new Map<string, string>();
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const scene = yield* createFishingScene(host as unknown as HTMLElement, stub.make);
      for (const layout of [0, 1] as const) {
        for (const school of [0, 1] as const) {
          const round = { layout, pair: 1 as const };
          for (const phase of steps) {
            const n = boat(phase), name = fleet[n];
            const initial = createFishing(phase, round, { firstFish: layout, school });
            scene.render(initial, 1);
            const hull = bounds('hull-' + n).getSize(new THREE.Vector2());
            sizes.set(name, Math.round(hull.x) + '×' + Math.round(hull.y));
            assert.ok(hull.x >= width * 0.18 && hull.x >= 82, name);
            for (const travel of [0, 0.5, 0.99, 1]) {
              const s = { ...initial, travel, aim: travel };
              scene.render(s, 1);
              const box = bounds(name);
              assert.ok(box.min.x > 0 && box.max.x < width && box.min.y > 0 && box.max.y < height,
                phase + ' ' + JSON.stringify(box));
              const task = scene.task(s)!;
              assert.ok(scene.hit(s, task.from, task));
              for (const goal of task.goals) {
                for (const p of [task.from, goal]) {
                  assert.ok(p.x >= 14 && p.x <= width - 14 && p.y >= 14 && p.y <= height - 14, phase);
                }
                assert.ok(distance(task.from, goal) >= 17, phase);
                const held = { ...task, phase, travel, offset: 0, start: task.from };
                const tap = drag(grab(s), held, task.from);
                assert.equal(release(tap, false).phase, phase);
                const moved = drag(grab(s), held, goal);
                assert.ok(moved.contact, phase);
                if (phase === 'choose' && travel === 0) {
                  const atSchool = { x: goal.x + (goal.x - task.from.x) * 0.86, y: goal.y };
                  const chosen = release(drag(grab(s), held, atSchool), false);
                  assert.equal(chosen.school, task.goals.indexOf(goal));
                }
                assert.notEqual(advance(release(moved, false), 3).phase, phase);
              }
            }
          }
          for (const phase of ['skiff-home','net-home','crab-home','turn'] as const) {
            const s = createFishing(phase, round, { school });
            for (let k = 0; k <= 20; k++) {
              scene.render({ ...s, elapsed: k / 20 * times[phase] }, 1);
              const box = bounds(fleet[boat(phase)]);
              assert.ok(box.min.x > 0 && box.max.x < width && box.min.y > 0 && box.max.y < height,
                phase + ' ' + k + ' ' + JSON.stringify(box));
            }
          }
          for (const phase of ['net-in', 'crab-in', 'trawl-in', 'skiff-out', 'net-out', 'crab-out'] as const) {
            const s = createFishing(phase, round);
            scene.render({ ...s, elapsed: phase.endsWith('out') ? times[phase] : 0 }, 1);
            const box = bounds(fleet[boat(phase)]);
            assert.ok(layout ? box.min.x > width : box.max.x < 0, phase);
          }
        }
        const craft = ['speedboat', 'yacht', 'sailboat'];
        for (const pair of [0, 1, 2] as const) {
          const delivered = createFishing('complete', { layout, pair });
          scene.render(delivered, 0);
          for (const name of ['visitor-0', 'visitor-1', 'visitor-2', 'visitor-3', 'family-cat']) {
            const box = bounds(name);
            assert.ok(box.max.x < 0 || box.min.x > width, name + ' must start offscreen');
          }
          const previous = new Map<string, THREE.Box2>();
          const seen = new Set<string>();
          for (let elapsed = showStart; elapsed < showEnd + 0.2; elapsed += 0.2) {
            scene.render(advance(delivered, elapsed), 0);
            assert.equal(scene.task(delivered), undefined);
            for (const name of craft) {
              const box = bounds(name);
              if (box.isEmpty()) {
                const last = previous.get(name);
                if (last) assert.ok(last.max.x < 0 || last.min.x > width, name + ' must leave fully');
                previous.delete(name);
                continue;
              }
              if (!previous.has(name)) assert.ok(box.max.x < 0 || box.min.x > width, name + ' must enter fully');
              previous.set(name, box);
              assert.ok(box.min.y > 0 && box.max.y < bounds('trawler').min.y, name + ' needs a clear channel');
              if (box.min.x > 0 && box.max.x < width) seen.add(name);
            }
          }
          assert.equal(seen.size, 2);
          const cast = ['visitor-0', 'visitor-1', 'visitor-2', 'visitor-3', 'family-cat'];
          const final = cast.map(bounds);
          for (const box of final) {
            assert.ok(box.min.x > 0 && box.max.x < width && box.min.y > 0 && box.max.y < height);
          }
          media.matches = true;
          scene.render(delivered, 0);
          assert.deepEqual(cast.map(bounds), final);
          scene.render(advance(delivered, 7), 7);
          assert.ok(craft.every(name => bounds(name).isEmpty()));
          assert.deepEqual(cast.map(bounds), final);
          media.matches = false;
          scene.render(createFishing('intro'), 0);
          assert.equal(world.getObjectByName('harbor-finale')!.visible, false);
        }
      }
    })));
    t.diagnostic(JSON.stringify(Object.fromEntries(sizes)));
  });
}
