import { ambience, createAudio } from '../../runtime/audio.ts';

export const createFarmAudio = (context?: AudioContext) => createAudio({
  breeze: ambience('rice-breeze', 0.35), bird: ambience('field-bird', 0.25),
  stalks: 'stalks', farStalks: { clip: 'stalks', rate: 1, trim: 0.8 },
  pickup: 'baler-pickup', farPickup: { clip: 'baler-pickup', rate: 1, trim: 0.8 },
  firstGrain: 'grain-empty', grain: 'grain', lastGrain: { clip: 'grain', rate: 0.96, trim: 0.85 },
  rolled: 'straw', farRolled: { clip: 'straw', rate: 1, trim: 0.8 },
  grip: 'bale-grip', farGrip: { clip: 'bale-grip', rate: 1, trim: 0.8 },
  placed: 'bale-seat', lastBale: { clip: 'bale-seat', rate: 0.95, trim: 1 },
  parked: { clip: 'empty-flatbed-stop', rate: 1.04, trim: 0.9 }, flatbedStop: 'empty-flatbed-stop',
  haul: { clip: 'grain-start', trim: 0.65, rate: 1 },
  loaderDepart: { clip: 'loader-start', trim: 0.6, rate: 1 },
  tractorDepart: { clip: 'tractor-start', trim: 0.6, rate: 1 },
  combineDepart: { clip: 'diesel', trim: 0.6, rate: 1 },
  combineTurn: 'combine-turn', tractorTurn: 'tractor-turn', loaderStop: 'loader-stop', lift: 'bale-lift',
  header: 'header-down', raise: 'header-up', strap: 'bale-strap', gate: 'baler-gate', closeGate: 'baler-close',
  pipe: 'auger', stow: 'auger-stow', lower: 'loader-lower',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
