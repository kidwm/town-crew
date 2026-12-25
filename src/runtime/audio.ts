import { releaseAll } from './cleanup.ts';
import type { NarrationStatus } from './narration.ts';

const closingAndSecuring = [
  'rear-doors', 'bin-lid', 'ratchet', 'baler-gate', 'outrigger', 'taxi-door', 'luggage-hatch', 'auger',
] as const;

export const samples = [
  'scrape', 'gravel', 'pour', 'hook', 'wood', 'brake', 'door', 'latch',
  'bag', 'brush', 'steam', 'stalks', 'grain', 'splash', 'reel', 'bottles', 'cans', 'bobber',
  'kitten', 'farm-cat', 'farm-dog', 'harbor-cat',
  'hydraulic', 'winch', 'diesel', 'motorbike', 'train', 'wake', 'firetruck', 'ambulance',
  'roller', 'pin', 'ladder', 'cone', 'container', 'boulder', 'suitcase', 'compactor', 'straw', 'catch',
  'newspaper', 'cardboard', 'scraps', 'rail-brake', 'coupling', 'forklift', 'soil', 'stretcher', 'net-splash', 'trap-splash',
  ...closingAndSecuring,
  'asphalt', 'sand', 'bumper', 'case-settle', 'bin-mount', 'bale-grip', 'wet-net', 'crabs',
] as const;
export type Sample = typeof samples[number];

export interface AudioOutput {
  musicContext(): AudioContext | undefined;
  voiceStatus(status: NarrationStatus): void;
  setHidden(value: boolean): void;
}

const softerSamples = new Set<Sample>([
  'brush', 'brake', 'rail-brake', 'stalks', 'grain', ...closingAndSecuring,
  'bumper', 'bin-mount', 'crabs',
]);

type Shot = { clip: Sample; source: AudioBufferSourceNode; gain: GainNode };

// The mission's audio Layer owns both the context and the short effects.
// Loading may fill the cache, but only a current game event can start a sound.
export function createAudio<Cue extends string>(cues: Readonly<Record<Cue, Sample>>, context?: AudioContext,
  beforeResume?: (ctx: AudioContext) => void) {
  const clips = new Set<Sample>(Object.values(cues));
  const requests = new AbortController();
  const pending = new Set<Sample>(), buffers = new Map<Sample, AudioBuffer>();
  const last = new Map<Sample, number>(), active = new Set<Shot>();
  let muted = false, hidden = false, speaking = false;
  const level = (clip: Sample) => {
    const trim = softerSamples.has(clip) ? 0.72 : 1;
    return trim * (speaking ? 0.24 : 0.46);
  };

  async function load(ctx: AudioContext, clip: Sample) {
    pending.add(clip);
    try {
      const response = await fetch(new URL(`./sfx/${clip}.ogg`, import.meta.url), { signal: requests.signal });
      if (!response.ok || requests.signal.aborted) return;
      const bytes = await response.arrayBuffer();
      if (requests.signal.aborted) return;
      const buffer = await ctx.decodeAudioData(bytes);
      if (!requests.signal.aborted) buffers.set(clip, buffer);
    } catch { /* Optional. A later gesture can retry this clip independently. */ }
    finally { pending.delete(clip); }
  }
  function preload() {
    if (!context || muted || hidden || requests.signal.aborted) return;
    for (const clip of clips) if (!pending.has(clip) && !buffers.has(clip)) void load(context, clip);
  }
  function release(shot: Shot, stopSource: boolean) {
    if (!active.delete(shot)) return;
    const { source, gain } = shot;
    source.onended = null;
    releaseAll([() => { if (stopSource) source.stop(); }, () => source.disconnect(), () => gain.disconnect()]);
  }
  function stopAll() {
    last.clear();
    releaseAll(Array.from(active, shot => () => release(shot, true)));
  }
  function stop() {
    try { stopAll(); } catch { /* Broken optional nodes must not block a button or page transition. */ }
  }
  return {
    musicContext: () => context,
    unlock() {
      if (requests.signal.aborted) return Promise.resolve();
      context ??= new AudioContext();
      beforeResume?.(context);
      const resumed = context.state === 'suspended' ? context.resume() : Promise.resolve();
      preload();
      return resumed;
    },
    stop,
    setMuted(value: boolean) { muted = value; if (value) stop(); else preload(); },
    setHidden(value: boolean) { hidden = value; if (value) stop(); else preload(); },
    voiceStatus(status: NarrationStatus) {
      speaking = status === 'loading' || status === 'playing';
      for (const { clip, gain } of active) {
        try { gain.gain.setTargetAtTime(level(clip), context!.currentTime, 0.02); }
        catch { /* Keep narration independent of optional effects. */ }
      }
    },
    play(kind: Cue) {
      const ctx = context, clip = cues[kind], buffer = buffers.get(clip);
      if (!ctx || ctx.state !== 'running' || muted || hidden || !buffer || requests.signal.aborted) return;
      const now = ctx.currentTime;
      if (now - (last.get(clip) ?? -Infinity) < Math.max(0.2, buffer.duration * 0.8)) return;
      let shot: Shot | undefined, source: AudioBufferSourceNode | undefined;
      try {
        if (active.size >= 2) release(active.values().next().value!, true);
        source = ctx.createBufferSource();
        const gain = ctx.createGain();
        shot = { clip, source, gain };
        active.add(shot);
        source.buffer = buffer;
        gain.gain.value = level(clip);
        source.connect(gain).connect(ctx.destination);
        source.onended = () => {
          try { release(shot!, false); } catch { /* Already silent. */ }
        };
        source.start();
        last.set(clip, now);
      } catch {
        try { if (shot) release(shot, true); else source?.disconnect(); } catch { /* Partial setup. */ }
      }
    },
    async dispose() {
      requests.abort();
      buffers.clear();
      const errors: unknown[] = [];
      try { stopAll(); } catch (cause) { errors.push(cause); }
      try { if (context && context.state !== 'closed') await context.close(); }
      catch (cause) { errors.push(cause); }
      if (errors.length === 1) throw errors[0];
      if (errors.length) throw new AggregateError(errors, 'Mission sound cleanup failed');
    },
  };
}
