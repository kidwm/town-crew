import { clamp, phrase, showStart, type Round } from './fishing.ts';
import { mix, segment } from './site.ts';

// Follow the round draw. The three pairs cannot repeat on consecutive plays.
// The faster craft crosses first, leaving a longer second pass for waving.
const traffic = [
  ['speedboat', 'yacht'],
  ['sailboat', 'yacht'],
  ['speedboat', 'sailboat'],
] as const;
export type Craft = typeof traffic[number][number];

const secondStart = 1.13;
function crossingWindow(kind: Craft, index: number) {
  if (index === 1) return { start: secondStart, end: kind === 'sailboat' ? 3 : 2.82 };
  return kind === 'speedboat' ? { start: 0.12, end: 0.92 } : { start: 0, end: 1.12 };
}

export function crossingCenter(round: Round, elapsed: number) {
  const index = elapsed < showStart + secondStart * phrase ? 0 : 1;
  const kind = traffic[round.pair][index], { start, end } = crossingWindow(kind, index);
  return { kind, center: showStart + (start + end) * phrase / 2 };
}

export function crossings(round: Round, elapsed: number, edge: number) {
  const t = (elapsed - showStart) / phrase;
  return traffic[round.pair].map((kind, i) => {
    const { start, end } = crossingWindow(kind, i);
    const direction = i ? -1 : 1;
    return {
      kind, direction, z: i ? -2.98 : -3.86,
      x: direction * edge * (2 * clamp((t - start) / (end - start)) - 1),
      visible: t >= start && t < end,
    };
  });
}

export const visitors = [
  { child: true, side: -1, x: -4.57, z: 9.83, shirt: '#f0a327' },
  { child: false, side: -1, x: -8.64, z: 9.41, shirt: '#2e9b94' },
  { child: true, side: 1, x: 0.53, z: 9.83, shirt: '#ea735e' },
  { child: false, side: 1, x: 3.67, z: 9.44, shirt: '#9080ce' },
] as const;

export function visit(i: number, t: number, edge: number) {
  const { child, side, x, z } = visitors[i];
  const start = (child ? 0 : 1.35) + (side > 0 ? 0.7 : 0);
  const u = clamp((t - start) / 6.6);
  // Ease only the last part of the walk. The adults wait behind the children.
  const walk = u < 0.8 ? u / 0.9 : 1 - (1 - u) ** 2 / 0.36;
  const origin = child ? edge : edge + 1.15;
  const distance = (origin - Math.abs(x)) * walk;
  const wave = segment(t, 1.79 * phrase + i * 0.22, 2.02 * phrase + i * 0.22)
    - segment(t, 2.53 * phrase, 2.81 * phrase);
  const examine = segment(t, 8.24 + i, 9.26 + i) - segment(t, 12.55 + i, 13.6 + i);
  const look = segment(walk, 0.86, 1);
  const toward = side * (child ? 0.76 : 1.1);
  return {
    x: side * (origin - distance), z: mix(9.48, z, look),
    y: 0.33 + 0.14 * segment(origin - distance, 11.4, 11.1),
    yaw: mix(-side * Math.PI / 2, -side * Math.PI + toward * (1 - wave), look),
    distance, stride: segment(walk, 0, 0.09) * (1 - segment(walk, 0.92, 1)),
    wave, examine: child ? examine : 0,
  };
}

// Seconds from the harbor show's start. Only the first sniff has an audible reaction.
export const kittenHeadLift = { start: 14.98, end: 15.65 } as const;

export function kitten(t: number, edge: number) {
  // Approach from the village path, behind the adults, then turn up to the first basket.
  const walk = segment(t, 6.4, 11.6);
  const turn = segment(t, 10.5, 12.65);
  const sitting = segment(t, 12.65, 13.3);
  const sniff = segment(t, 13.85, 14.4) - segment(t, kittenHeadLift.start, kittenHeadLift.end);
  return {
    x: mix(-edge, -7.67, walk) + 0.14 * sniff,
    z: mix(10.66, 8.05, turn),
    y: 0.33 + 0.14 * segment(turn, 0.16, 0.29),
    yaw: Math.PI / 2 + Math.PI / 2 * (segment(t, 10.32, 11.49) - segment(t, 12.1, 12.82)),
    distance: walk * (edge - 7.67) + 2.61 * turn,
    stride: segment(t, 6.4, 7) - segment(t, 12.12, 12.66), sitting, sniff,
  };
}
