import { SWEEP_END, SWEEP_START, SWEEP_Z, smooth } from './domain/site.ts';
import type { Round } from './domain/mountain.ts';

// Keep the original drawing order for the three rows of loose stones.
export const residueXs = Array.from({ length: 24 }, (_, i) => -2.8 + (i % 8) * 0.8 + Math.sin(i * 3) * 0.1);
export const brushEdgeX = (swept: number) => SWEEP_START + (SWEEP_END - SWEEP_START) * swept + 0.9;

// With a car waiting in the foreground, arrive through the open lane and
// deploy the brushes on the way in. Straighten before the first patch of grit.
const alignedX = -3.8;
export function sweeperPose(x: number, layout: Round['layout']) {
  if (layout === 1 || x >= alignedX) return { x, y: 1.2, z: SWEEP_Z, heading: 0, stow: 0 };
  const approach = (at: number) => -1.5 + (SWEEP_Z + 1.5) * smooth((at + 10) / (alignedX + 10));
  const heading = Math.atan2(approach(x - 0.01) - approach(x + 0.01), 0.02);
  return { x, y: 1.2, z: approach(x), heading, stow: 1 - smooth((x - SWEEP_START) / (alignedX - SWEEP_START)) };
}
