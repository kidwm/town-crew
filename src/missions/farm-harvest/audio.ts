import { ambience, createAudio, type Sample } from '../../runtime/audio.ts';
import { loaderDepartureSound } from '../construction-sounds.ts';

const farRow = (clip: Sample) => ({ clip, rate: 1, trim: 0.8 });

export const createFarmAudio = (context?: AudioContext) => createAudio({
  breeze: ambience('rice-breeze', 0.35), bird: ambience('field-bird', 0.25),
  header: 'header-down', farHeader: farRow('header-down'),
  stalks: 'stalks', farStalks: farRow('stalks'),
  raise: 'header-up', farRaise: farRow('header-up'),
  pickup: 'baler-pickup', farPickup: farRow('baler-pickup'),
  gate: 'baler-gate', farGate: farRow('baler-gate'),
  rolled: 'straw', farRolled: farRow('straw'),
  lastRolled: { clip: 'straw', rate: 1.04, trim: 0.9 }, farLastRolled: { clip: 'straw', rate: 1.04, trim: 0.9 * 0.8 },
  closeGate: 'baler-close', farCloseGate: farRow('baler-close'),
  grip: 'bale-grip', farGrip: farRow('bale-grip'),
  firstGrain: 'grain-empty', grain: 'grain', lastGrain: { clip: 'grain', rate: 0.96, trim: 0.85 },
  placed: 'bale-seat', lastBale: { clip: 'bale-seat', rate: 0.95, trim: 1 },
  parked: { clip: 'empty-flatbed-stop', rate: 1.04, trim: 0.9 }, flatbedStop: 'empty-flatbed-stop',
  haul: { clip: 'grain-start', trim: 0.65, rate: 1 }, flatbedDepart: { clip: 'grain-start', trim: 0.52, rate: 1.04 },
  loaderDepart: loaderDepartureSound,
  tractorDepart: { clip: 'tractor-start', trim: 0.6, rate: 1 },
  farTractorDepart: { clip: 'tractor-start', trim: 0.6 * 0.8, rate: 1 },
  combineDepart: { clip: 'diesel', trim: 0.6, rate: 1 },
  combineTurn: 'combine-turn', farCombineTurn: farRow('combine-turn'),
  tractorTurn: 'tractor-turn', farTractorTurn: farRow('tractor-turn'),
  loaderStop: 'loader-stop', lift: 'bale-lift',
  strap: 'bale-strap', pipe: 'auger', stow: 'auger-stow', lower: 'loader-lower',
  cat: 'farm-cat', dog: 'farm-dog',
}, context);
