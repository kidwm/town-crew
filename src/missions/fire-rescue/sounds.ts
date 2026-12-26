import { createAudio } from '../../runtime/audio.ts';
import { ambulanceDepartureSound, stretcherStopSound } from '../../runtime/stretcher.ts';
import { releaseAll } from '../../runtime/cleanup.ts';

const cues = {
  stow: { clip: 'hose-stow', rate: 1, trim: 0.72 }, open: 'rear-open',
  engine: { clip: 'firetruck', rate: 1, trim: 0.82 }, ambulance: 'ambulance', ladder: 'ladder', retract: 'ladder-stow',
  ambulanceDepart: ambulanceDepartureSound,
  convoy: { clip: 'fire-convoy', trim: 0.65, rate: 1 },
  hit: 'water-hit', roofHit: { clip: 'water-hit', rate: 1, trim: 0.82 },
  dock: { clip: 'basket-stop', rate: 1, trim: 0.82 }, rescueDock: { clip: 'basket-stop', rate: 1, trim: 0.7 },
  catDock: { clip: 'basket-stop', rate: 1, trim: 0.7 * 0.82 },
  secured: { clip: 'tow-hook', rate: 1, trim: 0.6 / 0.72 },
  catSecured: { clip: 'tow-hook', rate: 1, trim: 0.6 / 0.72 * 0.82 },
  descend: 'basket-down', catDescend: { clip: 'basket-down', rate: 1, trim: 0.82 },
  stretcherStop: { ...stretcherStopSound, trim: stretcherStopSound.trim * 0.84 },
  parked: { clip: 'fire-stop', rate: 1, trim: 0.84 }, ambulanceStop: 'ambulance-stop', connected: 'coupling',
  out: 'steam', roofOut: { clip: 'steam', rate: 1, trim: 0.82 },
  arrived: 'shoe-landing', kitten: 'kitten', patient: 'stretcher-pad', stretcher: 'stretcher', closed: 'rear-doors',
} as const;
export type FireCue = keyof typeof cues;

// One context owns the short cues and the low, continuous water sound.
export function createFireAudio(context?: AudioContext) {
  let noise: AudioBufferSourceNode | undefined, filter: BiquadFilterNode | undefined, water: GainNode | undefined;
  let noiseStarted = false;
  let muted = false, hidden = false, spraying = false;
  function sync() {
    if (context && water) water.gain.setTargetAtTime(spraying && !muted && !hidden ? 0.025 : 0, context.currentTime, 0.08);
  }
  function releaseWater() {
    const source = noise, lowpass = filter, gain = water, started = noiseStarted;
    noise = undefined; filter = undefined; water = undefined; noiseStarted = false;
    releaseAll([() => { if (started) source?.stop(); }, () => source?.disconnect(), () => lowpass?.disconnect(), () => gain?.disconnect()]);
  }
  const effects = createAudio(cues, context, ctx => {
    context = ctx;
    if (!noise) try {
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise = context.createBufferSource(); noise.buffer = buffer; noise.loop = true;
      filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 1600;
      water = context.createGain(); water.gain.value = 0;
      noise.connect(filter).connect(water).connect(context.destination); noise.start(); noiseStarted = true; sync();
    } catch (cause) {
      // Keep the owned context, but roll back partial nodes so the next gesture can rebuild them.
      try { releaseWater(); } catch (cleanup) { throw new AggregateError([cause, cleanup], 'Fire audio initialization failed'); }
      throw cause;
    }
  });
  return {
    ...effects,
    setMuted(value: boolean) { muted = value; effects.setMuted(value); sync(); },
    setHidden(value: boolean) { hidden = value; effects.setHidden(value); sync(); },
    setSpraying(value: boolean) { if (spraying !== value) { spraying = value; sync(); } },
    async dispose() {
      const errors: unknown[] = [];
      try { releaseWater(); }
      catch (error) { errors.push(error); }
      // A failed node release must not prevent the context from closing.
      try { await effects.dispose(); }
      catch (error) { errors.push(error); }
      if (errors.length) throw new AggregateError(errors, 'Fire audio cleanup failed');
    },
  };
}
