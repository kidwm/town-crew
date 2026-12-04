import type { ScoreNote } from '../midi-score.ts';
import { registers } from './piano-registers.ts';

const tau = 2 * Math.PI;
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(x, high));
const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;

function addMode(out: Float32Array, rate: number, frequency: number, gain: number, loss: number,
  phase: number, rise: number, held: number, release: number) {
  const angle = tau * frequency / rate;
  const radius = Math.exp(-loss / rate);
  const feedback = 2 * radius * Math.cos(angle);
  const energyLoss = radius * radius;
  let previous = gain * Math.sin(phase - angle) / radius;
  let current = gain * Math.sin(phase);
  const growth = Math.exp(-1 / (rate * rise));
  let growing = 1, damper = 1;
  const feltLoss = Math.exp(-1 / (rate * release));
  const last = Math.min(out.length, held + Math.ceil(10 * release * rate));
  for (let i = 0; i < last; i++) {
    if (i >= held) damper *= feltLoss;
    out[i] += current * (1 - growing) * damper;
    const next = feedback * current - energyLoss * previous;
    previous = current;
    current = next;
    growing *= growth;
  }
}

function hammerTap(out: Float32Array, rate: number, pitch: number, velocity: number, repeat: number) {
  let seed = (pitch * 44383 + Math.round(velocity * 127) * 3469 + repeat * 19213) >>> 0;
  const pole = 1 - Math.exp(-tau * (640 + velocity * 1500) / rate);
  const rolloff = 1 - Math.exp(-tau * 150 / rate);
  let first = 0, second = 0, low = 0;
  for (let i = 0; i < Math.min(out.length, 0.06 * rate); i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    first += pole * (seed / 2147483648 - 1 - first);
    second += pole * (first - second);
    low += rolloff * (second - low);
    out[i] += (second - low) * (1 - Math.exp(-t / 0.0017)) * Math.exp(-t / 0.008) * velocity * 0.56;
  }
}

// The two envelopes are interpolated independently so a fast-decaying overtone
// doesn't get the decay time of its longer, quieter tail when crossing registers.
function renderKey(note: ScoreNote, rate: number, repeat: number) {
  const base = 440 * 2 ** ((note.pitch - 69) / 12);
  const register = clamp((note.pitch - 42) / 36, 0, 1);
  const key = clamp(note.pitch, 42, 78);
  const lower = Math.min(72, Math.floor(key / 6) * 6), upper = lower + 6;
  const blend = (key - lower) / 6;
  const velocity = clamp(note.velocity, 0, 1);
  const held = Math.round(Math.max(note.length, 0.025) * rate);
  const release = 0.039 + 0.015 * (1 - register);
  const out = new Float32Array(held + Math.ceil(10 * release * rate));
  const stiffness = 0.00010 * 2 ** ((note.pitch - 60) / 14);
  const contact = (0.0019 + (1 - register) * 0.0016) * (1.3 - 0.6 * velocity);
  const detune = 0.95 + 0.35 * register;

  for (let n = 1; n <= 20; n++) {
    const mode = n * base * Math.sqrt((1 + n * n * stiffness) / (1 + stiffness));
    if (mode > Math.min(rate * 0.44, 13500)) break;
    const index = Math.min(n, 14) - 1;
    const [dbA, fastA, slowA, shareA] = registers[lower][index];
    const [dbB, fastB, slowB, shareB] = registers[upper][index];
    const extra = Math.max(0, n - 14);
    const touchColor = (velocity - 0.64) * 4.7 * Math.log2(n);
    const strikeVariation = repeat ? 0.8 * Math.sin(n * 1.73 + repeat * 2.41) * (1 - 1 / n) : 0;
    const level = 10 ** ((mix(dbA, dbB, blend) + touchColor + strikeVariation - extra * 3) / 20);
    const fast = Math.exp(mix(Math.log(fastA), Math.log(fastB), blend)) + extra;
    const slow = 0.83 * Math.exp(mix(Math.log(slowA), Math.log(slowB), blend)) + 0.7 * extra;
    // Transfer a little of the initial excitation to the long-lived body mode.
    // This compensates for the later unison cancellations in the mixed signal.
    const measuredShare = mix(shareA, shareB, blend);
    const share = measuredShare + 0.055 * (1 - measuredShare);
    const phase = 0.92 * Math.sin(2.29 * n + note.pitch * 0.13) + 0.35 * Math.sin(n * 0.57);
    const rise = contact + (0.005 + 0.007 * (1 - register)) / Math.sqrt(n);
    const keyRelease = release / (1 + 0.17 * Math.log2(n));
    addMode(out, rate, mode, level * (1 - share), fast, phase, rise, held, keyRelease);
    // Two slightly detuned neighbours add beating to the sustained centre mode.
    const spread = note.pitch < 40 ? 0 : 0.25;
    addMode(out, rate, mode, level * share * (1 - spread), slow, phase, rise * 1.4, held, keyRelease);
    if (spread) {
      addMode(out, rate, mode * 2 ** (-detune / 1200), level * share * 0.14, slow, phase - 0.15, rise, held, keyRelease);
      addMode(out, rate, mode * 2 ** (detune * 1.13 / 1200), level * share * 0.11, slow, phase + 0.20, rise, held, keyRelease);
    }
  }
  hammerTap(out, rate, note.pitch, velocity, repeat);
  const gain = 0.7 * velocity ** 1.35 * (note.bass ? 0.71 : 1);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}

export function renderPiano(note: ScoreNote, rate: number, repeat: number, short: boolean) {
  if (!short) return renderKey(note, rate, repeat);
  const lift = Math.max(0.025, note.length - Math.min(0.018, note.length * 0.11));
  const sound = renderKey({ ...note, length: lift }, rate, repeat);
  const releaseSample = Math.round(lift * rate);
  const releaseStep = Math.exp(-1 / (0.023 * rate));
  const attackStep = Math.exp(-1 / (0.009 * rate));
  let damper = 1;
  let attack = 0.36;
  for (let i = 0; i < sound.length; i++) {
    if (i >= releaseSample) damper *= releaseStep;
    sound[i] *= damper * (1 + attack);
    attack *= attackStep;
  }
  return sound;
}
