import { SWEEP_END, SWEEP_START } from './domain/site.ts';

// Keep the original drawing order for the three rows of loose stones.
export const residueXs = Array.from({ length: 24 }, (_, i) => -2.8 + (i % 8) * 0.8 + Math.sin(i * 3) * 0.1);
export const brushEdgeX = (swept: number) => SWEEP_START + (SWEEP_END - SWEEP_START) * swept + 0.9;
