import { createAudio } from '../../runtime/audio.ts';

export const createFarmAudio = (context?: AudioContext) => createAudio({
  stalks: 'stalks', pickup: 'baler-pickup', firstGrain: 'grain-empty', grain: 'grain',
  rolled: 'straw', grip: 'bale-grip', placed: 'bale-seat', parked: 'brake', haul: 'diesel',
  header: 'header-down', strap: 'bale-strap', gate: 'baler-gate', pipe: 'auger',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
