import { clamp, drive, type FarmState, lifting, type Row, targetOnly } from './farm.ts';
export type Point = { x: number; y: number };
export interface Target extends Point {
  row?: Row;
}
export interface Task {
  from: Point;
  goals: Target[];
  size: number;
}
export interface Held extends Task {
  start: Point;
  travel: number;
  phase: FarmState['phase'];
}

export function drag(s: FarmState, held: Held, at: Point) {
  if (s.phase !== held.phase || s.action !== 'dragging') return s;
  const { from, goals, start, travel } = held;
  const dx = at.x - start.x, dy = at.y - start.y;
  const moved = Math.hypot(dx, dy);
  const distance = (g: Point) => Math.hypot(at.x - g.x, at.y - g.y);
  if (targetOnly(s.phase)) {
    const accepted = Math.max(25, Math.min(56, held.size * 0.78));
    const nearest = goals.reduce((a, b) => distance(a) < distance(b) ? a : b);
    return drive(s, 0, moved >= 6 && distance(nearest) <= accepted ? nearest.row : null);
  }
  const goal = goals[0], vx = goal.x - from.x, vy = goal.y - from.y;
  const length = Math.hypot(vx, vy);
  if (moved < 4) return drive(s, 0);
  const along = (dx * vx + dy * vy) / (length || 1);
  const near = Math.max(14, Math.min(36, held.size * 0.42));
  const onTarget = !lifting(s.phase) && distance(goal) <= near && moved >= Math.min(8, length / 2);
  const crosses = Math.abs(dx * vy - dy * vx) / (length || 1);
  const precise = s.phase === 'park' || s.phase === 'pipe' || s.phase.startsWith('carry');
  const aligned = !precise || crosses <= Math.max(32, held.size * 0.6);
  const enough = along >= Math.max(3, length - Math.min(near, 0.14 * length));
  const value = (aligned && enough) || onTarget ? 1 : Math.min(0.9999, travel + (1 - travel) * clamp(along / Math.max(1, length)));
  return drive(s, value);
}
