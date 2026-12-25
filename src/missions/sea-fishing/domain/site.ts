import { after, boat, fraction, index, manual, smooth, type FishingState, type Stage } from './fishing.ts';

export const point = (x: number, y: number, z: number) => ({ x, y, z });
export type Point = ReturnType<typeof point>;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const segment = (x: number, start: number, end: number) => smooth((x - start) / (end - start));
export const blend = (a: Point, b: Point, t: number, arc = 0) =>
  point(mix(a.x, b.x, t), mix(a.y, b.y, t) + Math.sin(Math.PI * t) * arc, mix(a.z, b.z, t));
export const scales = [0.76, 0.88, 0.8, 1];
export const shore = 6.6;
export const dock = point(-1.4, 0, 4.42);
export const castOrigin = point(0, 0.32, -0.48);
export const fishPoint = (side: number) => point(side ? 3.45 : -3.45, 0.2, 2.28);
export const station = (side: number) => point(0.6, 0, side ? -0.1 : -4.9);
export const firstCrabInside = 0.84;
export const crabPoint = point(2.5, 0.12, 2.3);
export const towStart = -1.3, towLength = 6.1;
export const towMouth = -5.95;
export const schoolX = [-5.45, -2.4];
export const trawlCatch = (s: FishingState, group: number) =>
  smooth((towStart + towLength * fraction(s, 'tow') + towMouth - schoolX[group]) / 1.05);
export const basketOnShelf = 0.76;
export const catchInBasket = { land: 1, 'land-last': 1, tip: 0.84, empty: 0.87, hoist: 0.84 } as const;
// Play a single plop at the second trough, after the cast splash.
export const bobCycles = 2;
export const secondDip = 1.25 / bobCycles;
export const unloadStages = ['skiff-unload', 'net-unload', 'crab-unload', 'unload'] as const;
export const countLanded = (s: FishingState) => unloadStages.filter(p => after(s, p)).length;
export const shelf = (n: number) => point(-5.85 + n * 2.55, 0.9, 7.94);
export const aboard = (n: number) => point(n === 3 ? -0.55 : 1.45, 0.66 * scales[n] + 0.36, -0.26);
export const gear = (s: FishingState) => {
  const f = (p: Stage) => fraction(s, p);
  const out = f('lower') - f('lift');
  const net = point(0.85, 2.75 - 2.72 * out, 3.42);
  const cage = blend(point(1.2, 1.8, 1.42), point(crabPoint.x, 0.1, crabPoint.z + 2.7), f('pot'));
  cage.y += f('pull') * 2.75;
  const bag = blend(point(-3.4, 1.42, 0), point(-8.65, 0.2, 2.8), f('set') - f('haul'));
  return { net, cage, bag };
};
export function floatPose(s: FishingState) {
  const last = after(s, 'land');
  const side = last ? 1 - (s.firstFish ?? 0) : s.firstFish ?? 0;
  if (s.phase === 'cast') return point(s.offset * 3.45, mix(0.32, 0.2, s.travel), mix(-0.48, 2.28, s.travel));
  const to = fishPoint(side);
  const p = blend(castOrigin, to, fraction(s, last ? 'again' : 'cast'));
  p.y += fraction(s, last ? 'reel-last' : 'reel') * 3.1;
  return blend(p, castOrigin, fraction(s, last ? 'land-last' : 'land'));
}

// All four boats approach the same quay bow first, via the same half turn.
// A short merge after turning leaves room for both ends of the longest hull.
function approach(t: number) {
  const p = blend(point(4.8, 0, 1.7), dock, t);
  p.z = mix(1.7, dock.z, smooth(t));
  return { ...p, yaw: -Math.PI + 0.36 * Math.sin(t * Math.PI) };
}
function turn(t: number) {
  const angle = Math.PI * t;
  return { x: 4.8 + 2.2 * Math.sin(angle), y: 0, z: -0.5 - 2.2 * Math.cos(angle), yaw: -angle };
}
const entries = ['intro', 'net-in', 'crab-in', 'trawl-in'] as const;
const returns = ['skiff-home', 'net-home', 'crab-home', 'turn'] as const;
export function pose(s: FishingState, edge = 17) {
  const n = boat(s.phase), f = (p: Stage) => fraction(s, p);
  const start = n === 3 ? towStart : -6.45;
  const x = n ? mix(-edge, start, smooth(f(entries[n]))) : start;
  const branch = s.phase === 'choose' ? s.offset : s.school === null ? 0 : s.school ? 1 : -1;
  const work = n === 3 ? point(x + towLength * f('tow'), 0, -2.7) :
    n === 1 ? point(mix(x, 0.6, f('choose')), 0, -2.5 + 2.4 * branch) :
    point(mix(x, 0, f(n ? 'reef' : 'sail')), 0, -2.7);
  if (index(s.phase) < index(returns[n])) return { ...work, yaw: 0 };
  if (n === 3) return s.phase === 'turn' ? turn(smooth(f('turn'))) : approach(f('dock'));
  const home = smooth(f(returns[n]));
  if (home < 0.28) {
    const t = home / 0.28;
    return { x: mix(work.x, 4.8, t), y: 0, z: mix(work.z, -2.7, smooth(t)),
      yaw: Math.atan((work.z + 2.7) * 6 * t * (1 - t) / (4.8 - work.x)) };
  }
  if (home < 0.64) return turn((home - 0.28) / 0.36);
  if (home < 1) return approach((home - 0.64) / 0.36);
  const leaving = after(s, unloadStages[n]) ? smooth(f(s.phase)) : 0;
  return { ...dock, x: mix(dock.x, -edge, leaving), yaw: -Math.PI };
}
export function taskPoints(s: FishingState) {
  if (!manual(s.phase) || s.action === 'auto') return;
  const ship = pose(s), centre = point(ship.x, 0.68, ship.z);
  const { net, cage, bag } = gear(s);
  const local = (p: Point) => point(p.x + ship.x, p.y, p.z + ship.z);
  const gesture = (from: Point, ...goals: Point[]) => ({ from, goals });
  switch (s.phase) {
    case 'reef': case 'sail': return gesture(centre, point(0, 0.1, -2.7));
    case 'choose': return gesture(centre, station(0), station(1));
    case 'cast': return gesture(floatPose(s), fishPoint(0), fishPoint(1));
    case 'again': return gesture(floatPose(s), fishPoint(1 - s.firstFish!));
    case 'reel': case 'reel-last': {
      const p = floatPose(s);
      return gesture(p, point(p.x, 3.3, p.z));
    }
    case 'lower': case 'lift': return gesture(local(net), local({ ...net, y: s.phase === 'lift' ? 2.75 : 0.03 }));
    case 'pot': return gesture(local(cage), crabPoint);
    case 'pull': return gesture(local({ ...cage, y: cage.y + 0.94 }), local({ ...cage, y: 3.79 }));
    case 'set': return gesture(local(bag), local(point(-8.65, 0.2, 2.8)));
    case 'tow': return gesture(centre, point(4.8, 0.68, -2.7));
    case 'haul': return gesture(local(bag), local(point(-3.4, 1.42, 0)));
    case 'dock': return gesture(centre, dock);
  }
}
