import { APPROACH, SWEEP_END, sweepDebris } from './domain/site.ts';

// The brushes reach each pair of leaves 0.9 units ahead of the vehicle.
export const sweepContacts = sweepDebris.map(({ x }) => (x - 0.9 - APPROACH) / (SWEEP_END - APPROACH));
