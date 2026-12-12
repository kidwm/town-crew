import { Schema } from 'effect';
import { between, createSnapshotDecoder, fraction, nonnegative } from '../../runtime/snapshot.ts';
import { type FarmState, resumeFarm, rows, stages } from './domain/farm.ts';

const row = Schema.NullOr(Schema.Literals(rows));
const current = Schema.Struct({
  version: Schema.Literal(1),
  phase: Schema.Literals(stages),
  round: Schema.Struct({ layout: Schema.Literals([0, 1]), pet: Schema.Literals(['cat', 'dog']) }),
  cutFirst: row,
  baleFirst: row,
  loadFirst: row,
  candidate: row,
  contact: Schema.Boolean,
  action: Schema.Literals(['ready', 'dragging', 'auto']),
  travel: fraction,
  aim: fraction,
  elapsed: nonnegative,
  dwell: between(0, 0.4),
});
export const decodeFarmSnapshot = createSnapshotDecoder<FarmState>(current, resumeFarm);
