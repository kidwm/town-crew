import { createAudio } from '../../runtime/audio.ts';

export const createFarmAudio = (context?: AudioContext) => createAudio({
  stalks: 'stalks', pickup: 'baler-pickup', firstGrain: 'grain-empty', grain: 'grain',
  rolled: 'straw', grip: 'bale-grip', placed: 'bale-seat', parked: 'brake', haul: 'diesel',
  header: { clip: 'hydraulic', rate: 1, trim: 0.65 },
  strap: 'ratchet', gate: 'baler-gate', pipe: 'auger',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
