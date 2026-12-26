import assert from 'node:assert/strict';
import test from 'node:test';
import { browser, Element } from '../../tests/helpers/lifecycle.ts';
import { bindPrimaryDrag } from './pointer.ts';

test('canvas taps suppress native gestures even on a miss and still reach the pointer handlers', t => {
  const { document } = browser(t);
  const canvas = new Element(), events = new AbortController();
  const released: number[] = [];
  bindPrimaryDrag(canvas as unknown as HTMLCanvasElement, {
    start: event => event.pointerId === 1 ? undefined : event.pointerId,
    move() {},
    end(id, cancelled) { assert.equal(cancelled, false); released.push(id); },
  }, events.signal);

  const touch = () => new Event('touchstart', { cancelable: true });
  for (const pointerId of [1, 2, 3]) {
    const pointer = { pointerId, isPrimary: true, button: 0, pointerType: 'touch' };
    canvas.dispatchEvent(Object.assign(new Event('pointerdown', { cancelable: true }), pointer));
    const start = touch();
    canvas.dispatchEvent(start);
    assert.equal(start.defaultPrevented, true);
    canvas.dispatchEvent(Object.assign(new Event('pointerup'), pointer));
  }
  assert.deepEqual(released, [2, 3]);
  assert.equal(document.dispatchEvent(touch()), true);
  events.abort();
  assert.equal(canvas.dispatchEvent(touch()), true);
});
