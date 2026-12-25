import { createAudio } from '../../runtime/audio.ts';

export const createFarmAudio = (context?: AudioContext) => createAudio({
  stalks: 'stalks', grain: 'grain', rolled: 'straw', grip: 'hook', placed: 'wood', parked: 'brake', haul: 'diesel',
  strap: 'ratchet', gate: 'baler-gate', pipe: 'auger',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
