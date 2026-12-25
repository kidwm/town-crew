// Truck-local dimensions of the hinged bed and its 1.25 m extension in tow-truck.ts.
export const rampAngle = (lowered: number) => lowered * 0.19;
export const rampEdgeX = (angle: number) => 0.85 - (4.7 + 1.25 / 2) * Math.cos(angle);

// Leave space after the rear tyres cross the ramp, before the straps tighten.
export function startsRampRaiseSound(elapsed: number, next: number, raiseStart: number) {
  const at = raiseStart + 0.2;
  return elapsed < at && next >= at;
}
