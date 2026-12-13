export const PASSENGER_PALETTES = [
  { bus: '#86b3a4', coach: '#a0acc5', case: '#cf6246' },
  { bus: '#87acbd', coach: '#d3a28f', case: '#328b74' },
  { bus: '#b1b88d', coach: '#8bb4b3', case: '#9464b5' },
  { bus: '#b6a5bc', coach: '#d0b981', case: '#387eae' },
] as const;

export function validPassengerPalette(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < PASSENGER_PALETTES.length;
}

export function choosePassengerPalette(previous: number | undefined, random: () => number): number {
  const count = PASSENGER_PALETTES.length;
  const choices = previous === undefined ? count : count - 1;
  const pick = Math.max(0, Math.min(choices - 1, Math.floor(random() * choices)));
  return previous === undefined ? pick : (previous + 1 + pick) % count;
}
