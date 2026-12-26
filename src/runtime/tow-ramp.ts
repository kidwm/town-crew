// Truck-local dimensions of the hinged bed and its 1.25 m extension in tow-truck.ts.
export const rampAngle = (lowered: number) => lowered * 0.19;
export const rampEdgeX = (angle: number) => 0.85 - (4.7 + 1.25 / 2) * Math.cos(angle);

export const flatbedDepartureSound = { clip: 'flatbed-start', trim: 0.65, rate: 1 } as const;

// Slowing the loader's 0.373 s impact to 93% keeps contact at 0.4 s on both ramps.
export const rampLowerSound = { clip: 'loader-lower', trim: 0.93, rate: 0.93 } as const;

export function startsRampLowerSound(elapsed: number, next: number, contact: number) {
  const at = contact - 0.4;
  return elapsed < at && next >= at;
}

// Leave space after the rear tyres cross the ramp, before the straps tighten.
export function startsRampRaiseSound(elapsed: number, next: number, raiseStart: number) {
  const at = raiseStart + 0.2;
  return elapsed < at && next >= at;
}
