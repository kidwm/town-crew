// Both ambulances finish sliding the stretcher into place at the same time.
export const STRETCHER_LOADED_AT = 1.2;
// The wheels in stretcher.ogg roll for a quarter second before the latch clicks.
const rollAt = STRETCHER_LOADED_AT - 0.25;

type BoardingFrame = { phase: string; action: string; elapsed: number };

export function startsStretcherRoll(s: BoardingFrame, next: BoardingFrame) {
  return s.phase === 'boarding' && s.action === 'working' && s.elapsed < rollAt && next.elapsed >= rollAt;
}
