import { choosing, clamp, drive, type FishingState, type Stage } from './fishing.ts';

export interface Screen { x: number; y: number }
export interface Task { from: Screen; goals: Screen[]; size: number; origin: Screen }
export interface Held extends Task { start: Screen; travel: number; offset: number; phase: Stage }
export const distance = (a: Screen, b: Screen) => Math.hypot(a.x - b.x, a.y - b.y);

export function drag(s: FishingState, held: Held, at: Screen) {
  if (s.phase !== held.phase || s.action !== 'dragging') return s;
  const { start, from, goals, origin } = held;
  const dx = at.x - start.x, dy = at.y - start.y;
  const moved = Math.hypot(dx, dy);
  if (moved < 4) return { ...drive(s, held.travel, held.offset), contact: false, dwell: 0 };
  const point = { x: from.x + dx, y: from.y + dy };
  const reach = (g: Screen) => Math.min(distance(at, g), distance(point, g));
  if (choosing(s.phase)) {
    const [a, b] = goals;
    const goal = reach(a) <= reach(b) ? a : b;
    const vx = (b.x - a.x) / 2, vy = (b.y - a.y) / 2;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    // Children can keep dragging to the fish just beyond the bow of the highlighted berth.
    const pastBow = s.phase === 'choose' && [at, point].some(p =>
      (p.x - goal.x) * (goal.x - origin.x) > 0 && Math.abs(p.y - goal.y) <= distance(a, b) * 0.42);
    if (pastBow || reach(goal) <= Math.min(distance(a, b) * 0.44, Math.max(23, held.size * 0.78))) {
      return drive(s, 1, goal === a ? -1 : 1);
    }
    const offset = ((point.x - mx) * vx + (point.y - my) * vy) / (vx * vx + vy * vy);
    const along = s.phase === 'choose' ? (point.x - origin.x) / (mx - origin.x) : (point.y - origin.y) / (my - origin.y);
    return drive(s, Math.min(0.999, clamp(along)), offset);
  }
  const g = goals[0], vx = g.x - from.x, vy = g.y - from.y;
  const length = Math.hypot(vx, vy) || 1;
  const along = (dx * vx + dy * vy) / length;
  const across = Math.abs(dx * vy - dy * vx) / length;
  const targeted = ['again', 'pot', 'dock', 'reef', 'sail'].includes(s.phase);
  const aligned = !targeted || across <= Math.max(32, held.size * 0.54);
  const close = reach(g) <= Math.max(14, Math.min(34, held.size * 0.4));
  const reached = (along > 0 && close) || (aligned && along >= length * 0.84);
  return drive(s, reached ? 1 : Math.min(0.999, held.travel + (1 - held.travel) * clamp(along / length)));
}
