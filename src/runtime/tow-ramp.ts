// Truck-local dimensions of the hinged bed and its 1.25 m extension in tow-truck.ts.
export const rampAngle = (lowered: number) => lowered * 0.19;
export const rampEdgeX = (angle: number) => 0.85 - (4.7 + 1.25 / 2) * Math.cos(angle);
