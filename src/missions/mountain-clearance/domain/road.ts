import { smooth } from './site.ts';

// The tan loading apron behind the road is outside both traffic lanes.
export function roadSection(x: number) {
  const bend = smooth((Math.abs(x) - 6.5) / 6.5);
  const far = -2.7 - 1.8 * bend, near = 6.8 - 3.2 * bend;
  return { x, far, near, center: (far + near) / 2 };
}

// Both vehicles use the mountain-side lane. Look along its tangent, not the divider.
const laneZ = (x: number) => {
  const { far, center } = roadSection(x);
  return (far + center) / 2;
};
export function mountainLane(x: number) {
  return { z: laneZ(x), heading: Math.atan2(laneZ(x - 0.01) - laneZ(x + 0.01), 0.02) };
}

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
