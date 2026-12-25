import { createAudio } from '../../runtime/audio.ts';

export const createFarmAudio = (context?: AudioContext) => createAudio({
  stalks: 'stalks', grain: 'grain', rolled: 'bag', grip: 'hook', placed: 'wood', parked: 'brake', haul: 'diesel',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
