import { ambience } from '../../runtime/audio.ts';

export const roadSounds = {
  leaves: ambience('street-leaves', 0.25),
  excavatorStop: 'excavator-stop', excavatorDepart: { clip: 'excavator-start', trim: 0.65, rate: 1 },
  rollerDepart: { clip: 'roller-start', trim: 0.65, rate: 1 }, emptyHaul: { clip: 'empty-haul', trim: 0.65, rate: 1 },
  scoop: 'asphalt-pry', secondScoop: { clip: 'asphalt-pry', rate: 0.96, trim: 0.97 },
  lastScoop: { clip: 'asphalt-pry', rate: 1.04, trim: 0.9 },
  firstRubble: 'asphalt-empty', rubble: 'asphalt', lastRubble: { clip: 'asphalt', rate: 0.95, trim: 0.88 },
  haul: 'loaded-haul', dumpStop: 'dump-stop',
  lift: 'dump-lift', dump: 'gravel', pave: 'asphalt-spread', seated: 'bed-seat',
  rollerStop: 'roller-stop', compact: 'roller', finish: 'roller-finish', reopen: 'barrier',
} as const;
