import { Schema } from 'effect';
import { between, createSnapshotDecoder, fraction, nonnegative } from '../../runtime/snapshot.ts';
import { type FishingState, resumeFishing, stages } from './domain/fishing.ts';
const side = Schema.Literals([0, 1]);
const current = Schema.Struct({
  version: Schema.Literal(1),
  phase: Schema.Literals(stages),
  round: Schema.Struct({ layout: side, pair: Schema.Literals([0, 1, 2]) }),
  firstFish: Schema.NullOr(side),
  school: Schema.NullOr(side),
  action: Schema.Literals(['ready', 'dragging', 'auto']),
  travel: fraction, aim: fraction, offset: between(-1, 1), contact: Schema.Boolean,
  elapsed: nonnegative, dwell: between(0, 0.4),
});
export const decodeFishingSnapshot = createSnapshotDecoder<FishingState>(current, resumeFishing);
