export const CRANE_GRAB_RADIUS = 72;
export const HOOK_GRIP_HEIGHT = 0.45;
export const CRANE_PICKUP_RADIUS = 0.65;
export const CRANE_ATTACH_SECONDS = 0.4;
export const CRANE_RELEASE_SECONDS = 0.5;
export interface ScreenPoint { x: number; y: number }
export interface Stroke { from: ScreenPoint; to: ScreenPoint }
export const screenDistance = (a: ScreenPoint, b: ScreenPoint) => Math.hypot(a.x - b.x, a.y - b.y);

export function segmentDistance(p: ScreenPoint, a: ScreenPoint, b: ScreenPoint) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
export function nearCraneHook(pointer: ScreenPoint, hook: ScreenPoint, tip: ScreenPoint) {
  return screenDistance(pointer, hook) <= CRANE_GRAB_RADIUS || segmentDistance(pointer, hook, tip) <= 36;
}
// Keep the hint clear of the whole block. A short resumed drag still needs
// room for the initial movement threshold, even if the hook overlaps the goal.
export function craneHint(center: ScreenPoint, to: ScreenPoint, pixelsPerUnit: number, label: string) {
  const radius = Math.max(16, pixelsPerUnit * 0.63 + 5);
  const from = screenDistance(center, to) >= 24 ? center : { x: center.x + (to.x < center.x ? 30 : -30), y: center.y };
  const direction = to.x < from.x ? 'left' : 'right';
  return { from, to, direction, label, crane: { center, radius } } as const;
}

export function nearCranePickup(hook: { x: number; z: number }, cargo: { x: number; z: number }) {
  return Math.hypot(hook.x - cargo.x, hook.z - cargo.z) <= CRANE_PICKUP_RADIUS;
}

// Each stroke covers the entire interval between two pointer samples. Preserve
// the offset from the initial grip when testing the hook and suspended cargo.
export function strokeAt(from: ScreenPoint, to: ScreenPoint, origin: ScreenPoint, anchor: ScreenPoint): Stroke {
  const shift = (p: ScreenPoint) => ({ x: p.x + anchor.x - origin.x, y: p.y + anchor.y - origin.y });
  return { from: shift(from), to: shift(to) };
}
export function crossesCircle({ from, to }: Stroke, center: ScreenPoint, radius: number) {
  const start = screenDistance(from, center), end = screenDistance(to, center);
  // A large grip may already overlap the target at touch-down.
  return start <= radius ? end <= start : segmentDistance(center, from, to) <= radius;
}
const finite = (p: ScreenPoint) => Number.isFinite(p.x) && Number.isFinite(p.y);
const cross = (a: ScreenPoint, b: ScreenPoint, c: ScreenPoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

// The projected final part includes its base, visible faces and empty wall
// corners. Children can aim at any of these instead of an elevated waypoint.
export function convexOutline(points: readonly ScreenPoint[]): ScreenPoint[] {
  const sorted = points.filter(finite).sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly ScreenPoint[]) => {
    const result: ScreenPoint[] = [];
    for (const p of list) {
      while (result.length >= 2 && cross(result.at(-2)!, result.at(-1)!, p) <= 0) result.pop();
      result.push(p);
    }
    return result.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

export function nearOutline(point: ScreenPoint, outline: readonly ScreenPoint[], padding: number) {
  if (outline.length < 3 || !finite(point)) return false;
  return outline.every((a, i) => cross(a, outline[(i + 1) % outline.length], point) >= 0)
    || outline.some((a, i) => segmentDistance(point, a, outline[(i + 1) % outline.length]) <= padding);
}
export function crossesOutline({ from, to }: Stroke, outline: readonly ScreenPoint[], padding: number) {
  if (nearOutline(to, outline, padding)) return true;
  if (nearOutline(from, outline, padding)) return false;
  return outline.some((a, i) => {
    const b = outline[(i + 1) % outline.length];
    return segmentDistance(a, from, to) <= padding ||
      (cross(from, to, a) * cross(from, to, b) < 0 && cross(a, b, from) * cross(a, b, to) < 0);
  });
}
