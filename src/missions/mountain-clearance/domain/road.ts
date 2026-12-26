import { smooth } from './site.ts';
import type { Round } from './mountain.ts';

// The tan loading apron behind the road is outside both traffic lanes.
export function roadSection(x: number) {
  const bend = smooth((Math.abs(x) - 6.5) / 6.5);
  const far = -2.7 - 1.8 * bend, near = 6.8 - 3.2 * bend;
  return { x, far, near, center: (far + near) / 2 };
}

// Site mirroring reverses world X but leaves Z unchanged. The driver's right
// is the guardrail side when going right, the mountain side when going left.
const laneZ = (x: number, layout: Round['layout']) => {
  const { far, center, near } = roadSection(x);
  return (center + (layout === 0 ? near : far)) / 2;
};
export function mountainLane(x: number, layout: Round['layout'], halfLength: number) {
  // Aim along the chord under the body so the shuttle's ends clear each bend.
  const heading = Math.atan2(laneZ(x - halfLength, layout) - laneZ(x + halfLength, layout), 2 * halfLength);
  return { z: laneZ(x, layout), heading };
}

// Local positions before the whole site is mirrored. Keep the waiting car
// behind its own barrier and withdraw that barrier towards the closest verge.
const mountainGate = { x: -7.95, z: -0.55, openZ: -7.15, coneX: -8.5, coneZ: 0.9 };
const guardrailGate = { x: -7.3, z: 5.4, openZ: 9, coneX: -7.8, coneZ: 6.35 };
const exitGate = { ...mountainGate, x: 9.2, coneX: 9.95 };
export const traffic = [
  { waitX: -8.85, gates: [guardrailGate, exitGate] },
  { waitX: -9.6, gates: [mountainGate, exitGate] },
] as const;

// Sample the two bends once. Straight extensions only need their endpoints.
const bendXs = Array.from({ length: 53 }, (_, i) => 6.5 + i / 8);
export const roadSections = [-40, ...bendXs.map(x => -x).reverse(), ...bendXs, 40].map(roadSection);

/** Space the dashes by distance along the centre line, symmetrically from x = 0. */
export function roadMarkings() {
  const marks = [{ x: 0, z: roadSection(0).center, heading: 0 }];
  let distance = 0, next = 2.1, a = roadSection(0);
  for (const b of roadSections) {
    if (b.x < 0) continue;
    const length = Math.hypot(b.x - a.x, b.center - a.center);
    while (next <= distance + length) {
      const x = a.x + (b.x - a.x) * ((next - distance) / length);
      const heading = Math.atan2(roadSection(x - 0.5).center - roadSection(x + 0.5).center, 1);
      const z = roadSection(x).center;
      marks.push({ x, z, heading }, { x: -x, z, heading: -heading });
      next += 2.1;
    }
    distance += length;
    a = b;
  }
  return marks;
}
