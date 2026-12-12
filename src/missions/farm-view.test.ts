import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Effect } from 'effect';
import { browser, Element, renderer } from '../../tests/helpers/lifecycle.ts';
import { createFarmScene } from './farm-harvest/scene.ts';
import { createFarm, grab, release, rows, type Stage, steps, times } from './farm-harvest/domain/farm.ts';
import { drag } from './farm-harvest/domain/gesture.ts';
import { road } from './farm-harvest/domain/site.ts';

const vehicles = ['rice-combine', 'dump-truck', 'tractor-with-round-baler', 'farm-bale-loader', 'flatbed-transporter'];
const transitions = [
  ['truck-in', 'dump-truck', 0],
  ['combine-out', 'rice-combine', 1],
  ['truck-out', 'dump-truck', 1],
  ['tractor-in', 'tractor-with-round-baler', 0],
  ['tractor-out', 'tractor-with-round-baler', 1],
  ['flat-in', 'flatbed-transporter', 0],
  ['loader-in', 'farm-bale-loader', 0],
  ['loader-out', 'farm-bale-loader', 1],
  ['depart', 'flatbed-transporter', 1],
] as const;

for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [740, 360]]) {
  test(`farm projection ${width}×${height}: real vehicle envelopes, target reach, handoff and outer edges`, async (t) => {
    browser(t);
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
      const scene = yield* createFarmScene(host as unknown as HTMLElement, stub.make);
      for (const layout of [0, 1] as const) {
        for (const row of rows) {
          const round = { layout, pet: layout ? 'dog' as const : 'cat' as const };
          const make = (phase: Stage) => createFarm(phase, round, { cutFirst: row, baleFirst: row, loadFirst: row });
          scene.render(make('truck-in'), 1);
          const bay = world!.getObjectByName('grain-parking-bay')!;
          assert.equal(bay.visible, false);
          scene.render(make('park'), 1);
          const marker = bay as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
          const corners = marker.material.uniforms.corners.value as THREE.Vector2[];
          const paint = new THREE.Box3().setFromPoints(corners.map(p => bay.localToWorld(new THREE.Vector3(p.x, p.y, 0))));
          const surface = new THREE.Box3().setFromObject(bay);
          assert.ok(paint.min.y >= 0 && paint.max.y < 0.02, 'paint sits on the road surface');
          assert.ok(paint.min.z > road - 1.9 && paint.max.z < road + 1.9, 'both lines are inside the road edges');
          const centre = bay.getWorldPosition(new THREE.Vector3()).project(view!);
          for (const travel of [0, 0.5, 0.99, 1]) {
            const parked = { ...make('park'), travel, aim: travel };
            scene.render(parked, 1);
            const task = scene.task(parked)!;
            assert.ok(bay.visible && surface.equals(new THREE.Box3().setFromObject(bay)), 'the bay stays fixed while dragging');
            assert.equal(task.goals[0].x, (1 + centre.x) * width / 2);
            assert.equal(task.goals[0].y, (1 - centre.y) * height / 2);
            const held = { ...task, phase: parked.phase, start: task.from, travel };
            assert.ok(drag(grab(parked), held, task.goals[0]).contact, 'a short resumed drag still reaches the same bay');
          }
          scene.render(make('pipe'), 1);
          assert.equal(bay.visible, false);
          const footprint = new THREE.Box3().setFromObject(world!.getObjectByName('dump-truck')!);
          assert.ok(footprint.min.x >= paint.min.x && footprint.max.x <= paint.max.x);
          assert.ok(footprint.min.z >= paint.min.z && footprint.max.z <= paint.max.z);
          for (const phase of steps) {
            const s = make(phase);
            scene.render(s, 1);
            const task = scene.task(s)!;
            assert.ok(scene.hit(s, task.from, task));
            if (phase.startsWith('carry')) sizes.set(phase + '-ring', Math.round(Math.max(30, task.size)) + 'px');
            for (const goal of task.goals) {
              const h = { ...task, phase, start: task.from, travel: 0 };
              const released = release(drag(grab(s), h, goal), false);
              assert.equal(released.action, 'auto', phase);
              for (const p of [task.from, goal]) assert.ok(p.x > 12 && p.x < width - 12 && p.y > 12 && p.y < height - 12, phase);
            }
            for (const name of vehicles) {
              if (!world!.getObjectByName(name)!.visible) continue;
              const b = bounds(name);
              assert.ok(
                b.min.x >= 0 && b.max.x <= width && b.min.y >= 0 && b.max.y <= height,
                JSON.stringify({ layout, row, phase, name, b }),
              );
            }
            const measurements: Partial<Record<Stage, string[]>> = {
              choose: ['rice-combine', 'header'],
              pipe: ['auger-tip', 'grain-bed'],
              gate: ['baler-gate'],
              pick: ['near-bale', 'far-bale'],
              carry: ['bale-grab'],
              dispatch: ['flatbed-transporter'],
            };
            for (const name of measurements[phase] ?? []) {
              const size = bounds(name).getSize(new THREE.Vector2());
              sizes.set(name, Math.round(size.x) + '×' + Math.round(size.y));
            }
          }
          for (const [phase, name, end] of transitions) {
            scene.render({ ...make(phase), elapsed: times[phase] * end }, 1);
            const b = bounds(name);
            assert.ok(b.min.x > width || b.max.x < 0, JSON.stringify({ phase, name, b }));
          }
          for (const phase of ['turn', 'dock', 'tractor-turn', 'place', 'place-last', 'clamp', 'clamp-last'] as const) {
            for (let i = 0; i <= 12; i++) {
              scene.render({ ...make(phase), elapsed: times[phase] * i / 12 }, 1);
              const name = phase === 'turn' || phase === 'dock'
                ? 'rice-combine'
                : phase === 'tractor-turn'
                ? 'tractor-with-round-baler'
                : 'farm-bale-loader';
              const b = bounds(name);
              if (phase === 'place-last' && i === 5) {
                const grip = bounds('bale-grab');
                sizes.set('lifted-tool-top', Math.round(grip.min.y) + 'px');
              }
              assert.ok(
                b.min.x >= 0 && b.max.x <= width && b.min.y >= 0 && b.max.y <= height,
                JSON.stringify({ layout, row, phase, i, name, b }),
              );
            }
          }
        }
      }
    })));
    t.diagnostic(JSON.stringify(Object.fromEntries(sizes)));
  });
}
