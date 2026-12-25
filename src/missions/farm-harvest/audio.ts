import { createAudio } from '../../runtime/audio.ts';

export const createFarmAudio = (context?: AudioContext) => createAudio({
  stalks: 'stalks', pickup: 'baler-pickup', grain: 'grain', rolled: 'straw', grip: 'bale-grip', placed: 'wood', parked: 'brake', haul: 'diesel',
  strap: 'ratchet', gate: 'baler-gate', pipe: 'auger',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
