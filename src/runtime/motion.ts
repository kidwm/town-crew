// Sample the user's preference from the existing scene render, without a
// separate timer, listener or animation state in the mission snapshot.
export function motionPreference() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };
}

// A brief close, hold and slower reopen. Each character has its own cadence.
export function eyeOpening(time: number, offset: number) {
  if (time === 0) return 1;
  const cycle = 3.4 + (offset * 0.31) % 1.5;
  const phase = (time + offset * 1.37 + 1.9) % cycle;
  const open = Math.min(1, Math.max(0, (Math.abs(phase - 0.098) - 0.018) / (phase < 0.098 ? 0.08 : 0.115)));
  return 0.09 + 0.91 * open * open * (3 - 2 * open);
}

// A short, diminishing rebound after first contact. Both endpoints are at rest.
export function rebound(progress: number) {
  if (progress <= 0 || progress >= 1) return 0;
  const t = progress < 0.64 ? progress / 0.64 : (progress - 0.64) / 0.36;
  return (progress < 0.64 ? 1 : 0.21) * 4 * t * (1 - t);
}

// Stagger each grain along the dump cycle. The last grain settles before
// the bed returns, even when resuming midway through unloading.
export function gravelFlight(fill: number, index: number, cycles: number) {
  const elapsed = fill * cycles - (index * 0.618 % 1);
  const phase = elapsed - Math.floor(elapsed);
  const fall = Math.min(1, phase / 0.72);
  return {
    visible: elapsed >= 0 && elapsed < cycles - 1,
    distance: fall * (0.53 + 0.47 * (index % 5) / 4) + Math.max(0, phase - 0.72) * 0.38,
    height: 1 - fall * fall,
    bounce: rebound((phase - 0.72) / 0.28),
    spin: phase * 5 + index,
  };
}

export function swell(time: number) {
  return 0.078 * Math.sin(time * 2.36) + 0.031 * Math.sin(time * 3.94);
}
