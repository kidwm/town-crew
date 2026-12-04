import type { ScoreNote } from '../midi-score.ts';
import { sampleRate } from './arrangement.ts';
import { modeTimesMs, registers } from './mallet-registers.ts';

type Mallet = keyof typeof registers;
const strikeTimesMs = [4, 14, 28, 53, 85, 110];
const strikeBands = [[350, 1500], [1500, 4200], [4200, 12500]];

function envelope(times: number[], levels: number[], frames: number, emit: (i: number, gain: number) => void) {
  let frame = 0, gain = 0;
  for (let i = 0; i < times.length && frame < frames; i++) {
    const boundary = Math.round(times[i] * sampleRate / 1000);
    const target = 10 ** (levels[i] / 20);
    const span = boundary - frame;
    const growth = gain ? (target / gain) ** (1 / span) : 1;
    const step = gain ? 0 : target / span;
    while (frame < boundary && frame < frames) {
      emit(frame++, gain);
      gain = gain * growth + step;
    }
    gain = target;
  }
  const last = levels.length - 1;
  const tailDb = Math.min(-2, levels[last] - levels[last - 1]);
  const decay = 10 ** (tailDb / (20 * (times[last] - times[last - 1]) * sampleRate / 1000));
  while (frame < frames) {
    emit(frame++, gain);
    gain *= decay;
  }
}

function addStrike(output: Float32Array, pitch: number, levels: number[][], strength: number) {
  for (const [index, [low, high]] of strikeBands.entries()) {
    const frequency = Math.sqrt(low * high);
    const angle = 2 * Math.PI * frequency / sampleRate;
    const alpha = Math.sin(angle) * (high - low) / (2 * frequency);
    const b = alpha / (1 + alpha);
    const a1 = -2 * Math.cos(angle) / (1 + alpha), a2 = (1 - alpha) / (1 + alpha);
    const scale = strength * Math.sqrt(3 / b);
    let seed = (15173 + pitch * 6151 + index * 9659) >>> 0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    envelope(strikeTimesMs, [...levels[index], -90], Math.round(0.11 * sampleRate), (frame, gain) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const x = seed / 2147483648 - 1;
      const y = b * (x - x2) - a1 * y1 - a2 * y2;
      output[frame] += gain * y * scale;
      x2 = x1; x1 = x;
      y2 = y1; y1 = y;
    });
  }
}

function lowpass(output: Float32Array, hz: number, q: number) {
  const angle = 2 * Math.PI * hz / sampleRate;
  const cosine = Math.cos(angle), alpha = Math.sin(angle) / (2 * q);
  const b = (1 - cosine) / (2 * (1 + alpha));
  const a1 = -2 * cosine / (1 + alpha), a2 = (1 - alpha) / (1 + alpha);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < output.length; i++) {
    const x = output[i];
    const y = b * (x + 2 * x1 + x2) - a1 * y1 - a2 * y2;
    output[i] = y;
    x2 = x1; x1 = x;
    y2 = y1; y1 = y;
  }
}

export function renderMallet(note: ScoreNote, instrument: Mallet) {
  const { pitch, velocity, length } = note;
  const register = registers[instrument].find(row => pitch <= row.through)!;
  const fundamental = 440 * 2 ** ((pitch - 69) / 12);
  const held = Math.round(length * sampleRate);
  const output = new Float32Array(Math.ceil((length + 1) * sampleRate));
  const wood = instrument === 'wood';
  const touch = velocity * 127 / 93;
  // The quieter marimba loses more upper partials, especially at the top of its range.
  const softTouch = wood ? Math.min(1, touch) : 1;
  for (const [index, [ratio, ...levels]] of register.modes.entries()) {
    const angle = 2 * Math.PI * ratio * fundamental / sampleRate;
    if (angle > Math.PI * 0.9) continue;
    const feedback = 2 * Math.cos(angle);
    const phase = 0.61 + index * 2.39996;
    const brightness = softTouch ** Math.min(3.8, Math.max(0, Math.log2(ratio)) * 1.6);
    let previous = Math.sin(phase - angle), current = Math.sin(phase);
    envelope(modeTimesMs, levels, output.length, (frame, gain) => {
      output[frame] += current * gain * brightness;
      const next = feedback * current - previous;
      previous = current;
      current = next;
    });
  }
  addStrike(output, pitch, register.strikeBands, softTouch ** 3);
  if (wood) {
    lowpass(output, 5750, 0.5412);
    lowpass(output, 5750, 1.3066);
  } else {
    lowpass(output, 7600, Math.SQRT1_2);
  }
  // Match the two audition gains, and the softer MIDI touches in the other scores.
  const highKeys = Math.max(0, Math.min(16, pitch - 70)) / 16;
  const exponent = wood ? 1.4 + 1.55 * highKeys ** 2 : 1.67;
  let gain = (wood ? 1.03070 : 1.04478) * touch ** exponent;
  const release = Math.exp(-register.releaseLoss / sampleRate);
  for (let i = 0; i < output.length; i++) {
    if (i >= held) gain *= release;
    output[i] *= gain * Math.min(1, (output.length - i) / 384);
  }
  return output;
}
