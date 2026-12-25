import { createAudio } from '../../runtime/audio.ts';

export const createFarmAudio = (context?: AudioContext) => createAudio({
  stalks: 'stalks', pickup: 'baler-pickup', firstGrain: 'grain-empty', grain: 'grain',
  rolled: 'straw', grip: 'bale-grip', placed: 'bale-seat', parked: 'brake', haul: 'diesel',
  header: 'header-down', raise: 'header-up', strap: 'bale-strap', gate: 'baler-gate', closeGate: 'baler-close',
  pipe: 'auger', stow: 'auger-stow', lower: 'loader-lower',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
