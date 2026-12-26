export const emptyBedSound = { clip: 'floor-seat', trim: 0.72, rate: 1.04 } as const;
// The empty truck and the two loaders share the same light departure.
export const emptyHaulSound = { clip: 'school-start', trim: 0.66, rate: 0.97 } as const;
export const loaderDepartureSound = emptyHaulSound;
export const freightStopSound = { clip: 'dump-stop', trim: 0.96, rate: 0.97 } as const;
