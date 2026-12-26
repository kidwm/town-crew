// Both ambulances finish sliding the stretcher into place at the same time.
export const STRETCHER_LOADED_AT = 1.2;
// The wheels in stretcher.ogg roll for a quarter second before the latch clicks.
const rollAt = STRETCHER_LOADED_AT - 0.25;

export const AMBULANCE_OPEN_SECONDS = { fire: 0.6, traffic: 0.7 } as const;
export const AMBULANCE_CLOSE_SECONDS = 0.6;
// The second rear door latches 0.2 s into the recording.
const closeAt = AMBULANCE_CLOSE_SECONDS - 0.2;

type BoardingFrame = { phase: string; action: string; elapsed: number };

// Both scenes replace the standing resident with the blanket and head at one second.
export function patientOnStretcher(s: BoardingFrame) {
  return s.phase === 'boarding' || (s.phase === 'stretcher' && s.action === 'working' && s.elapsed >= 1);
}

export function startsStretcherRoll(s: BoardingFrame, next: BoardingFrame) {
  return s.phase === 'boarding' && s.action === 'working' && s.elapsed < rollAt && next.elapsed >= rollAt;
}

export function startsAmbulanceOpen(s: BoardingFrame, next: BoardingFrame, rescue: keyof typeof AMBULANCE_OPEN_SECONDS) {
  // The second door reaches its check strap 0.15 s into rear-open.ogg.
  const start = AMBULANCE_OPEN_SECONDS[rescue] - 0.15;
  return s.phase === 'ambulance' && s.action === 'working' && s.elapsed < start && next.elapsed >= start;
}

export function startsAmbulanceClose(s: BoardingFrame, next: BoardingFrame) {
  return s.phase === 'departure' && s.elapsed < closeAt && next.elapsed >= closeAt;
}

export const stretcherStopSound = { clip: 'basket-stop', trim: 0.94, rate: 1.04 } as const;
export const ambulanceDepartureSound = { clip: 'sweeper-start', trim: 0.65, rate: 0.99 } as const;

export function startsAmbulanceDeparture(s: BoardingFrame, next: BoardingFrame) {
  // Both vehicles are moving by the time the rear-door recording has faded.
  const at = AMBULANCE_CLOSE_SECONDS + 0.45;
  return s.phase === 'departure' && s.elapsed < at && next.elapsed >= at;
}
