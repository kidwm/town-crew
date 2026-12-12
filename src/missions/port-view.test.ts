import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Effect } from 'effect';
import { browser, Element, renderer } from '../../tests/helpers/lifecycle.ts';
import { advance, createPort, drive, grab, missionStages, release, resumePort } from './port-cargo/domain/port.ts';
import { createPortScene } from './port-cargo/scene.ts';

for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [740, 360]]) {
  test(`port ${width}×${height}: guides follow the stops, including mirrored and resumed drags`, async t => {
    browser(t);
    const host = new Element(), stub = renderer();
    const motion = { matches: false };
    t.mock.method(globalThis, 'matchMedia', () => motion as MediaQueryList);
    host.clientWidth = stub.canvas.clientWidth = width;
    host.clientHeight = stub.canvas.clientHeight = height;
    // Exercise the scene's real responsive projection, not the camera defaults.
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
        assert.ok(view instanceof THREE.OrthographicCamera);
        assert.ok(Math.abs((view.right - view.left) / (view.top - view.bottom) - width / height) < 1e-6);
        scene.updateMatrixWorld(); camera.updateMatrixWorld();
      },
    });
    const screen = (p: THREE.Vector3) => {
      p.project(camera);
      return new THREE.Vector2((1 + p.x) * width / 2, (1 - p.y) * height / 2);
    };
    function bounds(name: string) {
      const rect = new THREE.Box2();
      world.getObjectByName(name)!.traverseVisible(node => {
        if (!(node instanceof THREE.Mesh) || node.material.opacity === 0) return;
        const pos = node.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          rect.expandByPoint(screen(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld)));
        }
      });
      return rect;
    }
    const sizes = new Map<string, string>();
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const scene = yield* createPortScene(host as unknown as HTMLElement, stub.make);
      for (const direction of ['load', 'unload'] as const) for (const layout of [0, 1] as const) {
        const round = { direction, layout, palette: 0 };
        const make = (phase: 'boat' | 'truck') => createPort(phase, round);
        scene.render(make('boat'), 0);
        const marker = (name: string) => world.getObjectByName(name) as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
        const berth = marker('port-berth'), parking = marker('port-parking');
        for (const phase of missionStages(direction)) {
          scene.render(createPort(phase, round), 0);
          assert.equal(berth.visible, phase === 'boat');
          assert.equal(parking.visible, phase === 'truck');
        }
        for (const phase of ['boat', 'truck'] as const) {
          const guide = phase === 'boat' ? berth : parking;
          const uniforms = guide.material.uniforms;
          const polygon = (uniforms.corners.value as THREE.Vector2[]).map(p =>
            screen(guide.localToWorld(new THREE.Vector3(p.x, p.y, 0))));
          assert.equal(polygon.length, phase === 'boat' ? 5 : 4);
          for (const p of polygon) assert.ok(p.x > 5 && p.x < width - 5 && p.y > 5 && p.y < height - 5);
          for (const progress of [0, 0.5, 0.99, 1]) {
            const state = { ...make(phase), [phase]: progress };
            scene.render(state, 0);
            assert.equal(guide.visible, true);
            assert.equal(uniforms.aligned.value, false);
            const { from, to } = scene.hint(state)!;
            assert.equal(scene.hit(from.x, from.y, state), 'vehicle');
            // The projected destination is inside every edge of the convex outline.
            const sides = polygon.map((p, i) => polygon[(i + 1) % polygon.length].clone().sub(p).cross(new THREE.Vector2(to.x, to.y).sub(p)));
            assert.ok(sides.every(d => d > 0) || sides.every(d => d < 0));
            const task = scene.task(state)!;
            const dx = to.x - from.x, dy = to.y - from.y;
            assert.ok(progress === 1 || Math.hypot(dx, dy) >= 10);
            assert.equal(scene.driveTarget(state, { x: task.from.x + dx, y: task.from.y + dy }).value, 1);
            const rect = bounds(phase === 'boat' ? 'port-cargo-boat' : 'flatbed-transporter');
            assert.ok(rect.min.x >= 0 && rect.min.y >= 0 && rect.max.x <= width && rect.max.y <= height);
            const size = rect.getSize(new THREE.Vector2());
            sizes.set(phase + layout, Math.round(size.x) + '×' + Math.round(size.y));
          }
          const initial = make(phase);
          for (const reduced of [false, true]) {
            motion.matches = reduced;
            scene.render(initial, 0);
            const peak = uniforms.pulse.value;
            scene.render(initial, 1.2);
            assert.equal(uniforms.pulse.value === peak, reduced);
            scene.render(initial, 2.4);
            assert.equal(uniforms.pulse.value, peak);
          }
          let moving = drive(grab(initial), 1);
          scene.render(moving, 0);
          assert.equal(uniforms.aligned.value, false, 'the finger alone cannot align the vehicle');
          assert.equal(scene.hint(moving), undefined);
          for (let i = 0; i < 29; i++) moving = advance(moving, 0.1);
          scene.render(moving, 2.9);
          assert.equal(uniforms.aligned.value, true);
          for (const interrupted of [release(moving, true), resumePort(moving)!]) {
            scene.render(interrupted, 3);
            assert.equal(guide.visible, true);
            assert.equal(uniforms.aligned.value, false);
          }
          const next = release(moving);
          scene.render(moving, 3);
          scene.render(next, 3);
          scene.render(next, 3.2);
          assert.ok(guide.visible && uniforms.aligned.value && uniforms.fade.value > 0 && uniforms.fade.value < 1);
          scene.render(next, 3.5);
          assert.equal(guide.visible, false);
        }
      }
    })));
    t.diagnostic(JSON.stringify(Object.fromEntries(sizes)));
  });
}
