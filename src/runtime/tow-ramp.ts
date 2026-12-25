// Truck-local dimensions of the hinged bed and its 1.25 m extension in tow-truck.ts.
export const rampAngle = (lowered: number) => lowered * 0.19;
export const rampEdgeX = (angle: number) => 0.85 - (4.7 + 1.25 / 2) * Math.cos(angle);

export const flatbedDepartureSound = { clip: 'flatbed-start', trim: 0.65, rate: 1 } as const;

// The lip of the ramp touches the pavement 0.4 seconds into the recording.
export function startsRampLowerSound(elapsed: number, next: number, contact: number) {
  const at = contact - 0.4;
  return elapsed < at && next >= at;
}

// Leave space after the rear tyres cross the ramp, before the straps tighten.
export function startsRampRaiseSound(elapsed: number, next: number, raiseStart: number) {
  const at = raiseStart + 0.2;
  return elapsed < at && next >= at;
}
