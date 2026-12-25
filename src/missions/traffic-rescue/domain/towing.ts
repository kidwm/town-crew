import { rampAngle, rampEdgeX } from '../../../runtime/tow-ramp.ts';
import { driveWorldX } from './drive-view.ts';
import { CARS, TOW_ARRIVAL_SECONDS, TOW_LANE, mix, smooth, towDirection, towType } from './traffic.ts';
import type { TrafficState } from './traffic.ts';

export const PULL_START = 1.3, RAISE_START = 3.6;
export const LIFT_AXLE_X = -3.85;
export const LIFT_HEIGHT = 0.62;
export const CAR_AXLE = 1.05;
export const CAR_WHEEL = 0.33;

/** Both trucks back into the apron, then drive outward along their own route. */
export function towingPose(s: TrafficState) {
  const direction = towDirection(s), working = s.action === 'working', t = s.elapsed;
  const loading = s.phase === 'hook' && working, departing = s.phase === 'tow-exit';
  const arrival = smooth(t / TOW_ARRIVAL_SECONDS);
  const x = s.phase === 'tow-arrival' ? direction * (8 + 18 * (1 - arrival))
    : departing ? driveWorldX(s) + (working ? direction * 24 * smooth(t / 1.5) : 0) : direction * 8;
  const raised = departing ? 1 : loading ? smooth((t - RAISE_START) / 0.9) : 0;
  const lowered = s.phase === 'tow-arrival' ? arrival : s.phase === 'hook' ? 1 - raised : 0;
  return { x, z: TOW_LANE, direction, yaw: direction < 0 ? Math.PI : 0, raised, lowered, loading, departing, type: towType(s) };
}

export function towedCarPose(s: TrafficState, i: number) {
  const rig = towingPose(s), startYaw = i === 0 ? -0.12 : Math.PI - 0.12;
  if (s.selected !== i || !(rig.loading || rig.departing)) return { position: { ...CARS[i] }, yaw: startYaw, pitch: 0 };
  const t = s.elapsed, amount = rig.departing ? 1 : smooth((t - PULL_START) / (RAISE_START - PULL_START));
  const pitch = rig.type === 'flatbed' ? rampAngle(rig.lowered) * amount : Math.asin(LIFT_HEIGHT * rig.raised / (2 * CAR_AXLE));
  // Rotate around the trailing axle's ground contact: its tyres never float.
  const localX = rig.type === 'flatbed' ? -1.15 : LIFT_AXLE_X - CAR_AXLE * Math.cos(pitch) + CAR_WHEEL * Math.sin(pitch);
  const y = rig.type === 'flatbed' ? 1.06 - 2 * Math.sin(rampAngle(rig.lowered))
    : CAR_WHEEL + CAR_AXLE * Math.sin(pitch) - CAR_WHEEL * Math.cos(pitch);
  const end = { x: rig.x + rig.direction * localX, y, z: rig.z }, edge = { ...CARS[i], z: rig.z };
  const position = rig.departing ? end : t < PULL_START ? mix(CARS[i], edge, smooth(t / 0.8)) : mix(edge, end, amount);
  const yaw = rig.departing ? rig.yaw : startYaw + (rig.yaw - startYaw) * smooth((t - 0.8) / 0.5);
  return { position, yaw, pitch };
}

// The car's starting distance depends on both the tow direction and the child's choice.
export function rearOnRamp(s: TrafficState) {
  if (s.selected === null || s.phase !== 'hook' || s.elapsed < PULL_START || towType(s) !== 'flatbed') return false;
  const rig = towingPose(s), car = towedCarPose(s, s.selected);
  const centre = (car.position.x - rig.x) * rig.direction;
  const rear = centre - CAR_AXLE * Math.cos(car.pitch) - CAR_WHEEL * Math.sin(car.pitch);
  return rear >= rampEdgeX(rampAngle(rig.lowered));
}
