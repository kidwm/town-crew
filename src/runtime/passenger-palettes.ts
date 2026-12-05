export const PASSENGER_PALETTES = [
  { bus: '#86b3a4', coach: '#a0acc5', case: '#cd997d' },
  { bus: '#87acbd', coach: '#d3a28f', case: '#96b7a3' },
  { bus: '#b1b88d', coach: '#8bb4b3', case: '#b0a2c4' },
  { bus: '#b6a5bc', coach: '#d0b981', case: '#87adbd' },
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
