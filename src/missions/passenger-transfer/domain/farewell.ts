import { dock, lerp, smooth } from './terminal.ts';
import type { Round } from './terminal.ts';

// The opening eight bars of K. 265 have two quarter notes per bar at 104 BPM.
export const FAREWELL = { departure: 2, actions: 4.5, end: 16 * 60 / 104 } as const;
export const stewardHome = (round: Round) => ({ x: dock(round).x + 5.4, y: 0.16, z: 4.7, yaw: -Math.PI / 2 });

function turn(from: number, to: number, fraction: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * smooth(fraction);
}

/** Pose from mission time alone, including after resuming partway through the send-off. */
export function farewellPose(round: Round, seconds: number) {
  const home = stewardHome(round), x = dock(round).x;
  // Stand beside the open end of the shelter so its canopy and post leave the uniform visible.
  const curb = { x: x + 2.4, z: 2.35 }, shelter = { x: x + 4.05, z: 5.8 };
  const waveYaw = 2.65, wave = 2.42 + 0.44 * Math.sin((seconds - FAREWELL.departure) * 8);
  if (seconds < FAREWELL.departure) {
    const t = smooth(seconds / FAREWELL.departure);
    const heading = Math.atan2(curb.x - home.x, curb.z - home.z);
    const yaw = turn(turn(home.yaw, heading, seconds / 0.35), waveYaw, (seconds - 1.35) / 0.65);
    return { x: lerp(home.x, curb.x, t), z: lerp(home.z, curb.z, t), yaw,
      stride: Math.sin(t * 6 * Math.PI), arm: lerp(-0.2, wave, smooth((seconds - 1.55) / 0.45)) };
  }
  if (seconds < FAREWELL.actions) return { ...curb, yaw: waveYaw, stride: 0, arm: wave };
  const elapsed = seconds - FAREWELL.actions, duration = FAREWELL.end - FAREWELL.actions;
  const t = smooth((elapsed - 0.35) / (duration - 0.85));
  const heading = Math.atan2(shelter.x - curb.x, shelter.z - curb.z);
  const yaw = turn(turn(waveYaw, heading, elapsed / 0.7), home.yaw, (elapsed - duration + 0.65) / 0.65);
  return { x: lerp(curb.x, shelter.x, t), z: lerp(curb.z, shelter.z, t), yaw,
    stride: Math.sin(t * 8 * Math.PI), arm: lerp(wave, -0.2, smooth(elapsed / 0.55)) };
}
