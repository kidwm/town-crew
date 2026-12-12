import { crossesCircle, crossesOutline, screenDistance, type Stroke, type ScreenPoint } from '../../../runtime/crane-control.ts';

export const CRANE_TARGET_RADIUS = 36;
export const CRANE_TARGET_PADDING = 24;
export const CRANE_DRAG_DISTANCE = 18;
export interface CraneTarget { assembly: readonly ScreenPoint[]; raised: ScreenPoint }

export function craneTargetReached(finger: Stroke, hook: Stroke, material: Stroke, target: CraneTarget, origin: ScreenPoint) {
  if (!(screenDistance(finger.to, origin) >= CRANE_DRAG_DISTANCE)) return false;
  return [finger, hook, material].some(path =>
    crossesOutline(path, target.assembly, CRANE_TARGET_PADDING) || crossesCircle(path, target.raised, CRANE_TARGET_RADIUS));
}
