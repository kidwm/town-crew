import { clamp, departureSeconds, figaroDownbeats, type Round } from './rail.ts';
import { bay } from './station.ts';

export type ServiceTrain = 'maintenance' | 'freight';
export const hornEntrance = figaroDownbeats[0], freightEntrance = figaroDownbeats[1], freightStop = figaroDownbeats[3];

/** x is the inward end of the train. Each track terminates at a buffer 2.65 m from centre. */
export function serviceArrival(kind: ServiceTrain, round: Round, seconds: number, halfWidth: number) {
  const maintenance = kind === 'maintenance';
  const track = bay(round, maintenance ? 'metro' : 'regional');
  const start = maintenance ? departureSeconds : freightEntrance;
  const end = maintenance ? freightEntrance : freightStop;
  const t = clamp((seconds - start) / (end - start));
  // Cruise into view, then brake over the final quarter of the approach.
  const braking = Math.max(0, t - 0.75);
  const progress = (t - 2 * braking * braking) / 0.875;
  const entry = halfWidth + 0.25, distance = (entry - 3.2) * progress;
  return { visible: seconds >= start, stopped: seconds >= end, x: track.side * (entry - distance),
    z: track.z, facing: -track.side, distance };
}
