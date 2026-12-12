import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convexOutline, type ScreenPoint } from '../../../runtime/crane-control.ts';
import { craneTargetReached, type CraneTarget, CRANE_TARGET_RADIUS, CRANE_TARGET_PADDING } from './crane-target.ts';

const away = { x: -100, y: 400 };
const assembly = convexOutline([{ x: 100, y: 200 }, { x: 300, y: 200 }, { x: 300, y: 300 }, { x: 100, y: 300 }, { x: 200, y: 250 }]);
const target = { assembly, raised: { x: 200, y: 100 } };

test('the final assembly accepts its base, visible part and nearby fingers or material anchors', () => {
  assert.equal(assembly.length, 4);
  for (const point of [{ x: 200, y: 300 }, { x: 250, y: 230 }, { x: 100 - CRANE_TARGET_PADDING, y: 250 }]) {
    assert.equal(atPoint(point, away, target, away), true);
    assert.equal(atPoint({ x: -80, y: 400 }, point, target, away), true);
  }
  assert.equal(atPoint({ x: 99 - CRANE_TARGET_PADDING, y: 250 }, away, target, away), false);
  assert.equal(atPoint({ x: 400, y: 400 }, away, target, away), false);
});
test('the elevated position still works, but taps and tiny movements cannot install overlapping loads', () => {
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const edge = { x: target.raised.x + x * CRANE_TARGET_RADIUS, y: target.raised.y + y * CRANE_TARGET_RADIUS };
    assert.equal(atPoint(edge, away, target, away), true);
    assert.equal(atPoint({ x: edge.x + x, y: edge.y + y }, away, target, away), false);
  }
  const inside = { x: 200, y: 250 };
  assert.equal(atPoint(inside, inside, target, inside), false);
  assert.equal(atPoint({ x: 217, y: 250 }, inside, target, inside), false);
  assert.equal(atPoint({ x: 218, y: 250 }, inside, target, inside), true);
  assert.equal(atPoint({ x: NaN, y: 250 }, inside, target, away), false);
});
test('a projected sloping edge accepts its corners without accepting the empty bounding-box corner', () => {
  const diamond = { assembly: convexOutline([{ x: 200, y: 200 }, { x: 400, y: 300 }, { x: 200, y: 400 }, { x: 0, y: 300 }]), raised: target.raised };
  assert.equal(atPoint({ x: 200, y: 400 }, away, diamond, away), true);
  assert.equal(atPoint({ x: 400, y: 400 }, away, diamond, away), false);
});

function atPoint(finger: ScreenPoint, anchor: ScreenPoint, target: CraneTarget, origin: ScreenPoint) {
  const stationary = { from: anchor, to: anchor };
  return craneTargetReached({ from: finger, to: finger }, stationary, stationary, target, origin);
}
test('a fast swipe across the assembly commits on the first hit, including an offset hook', () => {
  const pass = { from: { x: 0, y: 240 }, to: { x: 400, y: 240 } };
  const miss = { from: away, to: { x: 400, y: 400 } };
  assert.ok(craneTargetReached(pass, miss, miss, target, away));
  assert.ok(craneTargetReached(miss, pass, miss, target, away));
  assert.ok(craneTargetReached(miss, miss, pass, target, away));
  assert.equal(craneTargetReached(miss, miss, miss, target, away), false);
});
