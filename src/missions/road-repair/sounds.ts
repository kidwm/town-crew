import { ambience } from '../../runtime/audio.ts';
import { emptyBedSound, emptyHaulSound } from '../construction-sounds.ts';

export const roadSounds = {
  leaves: ambience('street-leaves', 0.25), bird: ambience('field-bird', 0.25),
  excavatorStop: 'excavator-stop', excavatorDepart: { clip: 'excavator-start', trim: 0.65, rate: 1 },
  rollerDepart: { clip: 'roller-start', trim: 0.65, rate: 1 }, emptyHaul: emptyHaulSound,
  scoop: 'asphalt-pry', secondScoop: { clip: 'asphalt-pry', rate: 0.96, trim: 0.97 },
  lastScoop: { clip: 'asphalt-pry', rate: 1.04, trim: 0.9 },
  farScoop: { clip: 'asphalt-pry', rate: 1, trim: 0.88 },
  farSecondScoop: { clip: 'asphalt-pry', rate: 0.96, trim: 0.97 * 0.88 },
  farLastScoop: { clip: 'asphalt-pry', rate: 1.04, trim: 0.9 * 0.88 },
  firstLower: { clip: 'hydraulic', rate: 1, trim: 0.42 },
  firstRubble: { clip: 'asphalt-empty', rate: 1, trim: 0.85 },
  rubble: { clip: 'asphalt', rate: 1, trim: 0.85 },
  lastRubble: { clip: 'asphalt', rate: 0.95, trim: 0.88 * 0.85 },
  haul: { clip: 'loaded-haul', trim: 0.85, rate: 1 }, dumpStop: 'dump-stop',
  lift: 'dump-lift', dump: 'gravel', pave: 'asphalt-spread', seated: emptyBedSound,
  rollerStop: 'roller-stop', compact: 'roller', finish: 'roller-finish', reopen: 'barrier',
} as const;
