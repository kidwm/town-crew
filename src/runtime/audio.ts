import { releaseAll } from './cleanup.ts';
import type { NarrationStatus } from './narration.ts';

const closingAndSecuring = [
  'rear-doors', 'bin-lid', 'ratchet', 'baler-gate', 'outrigger', 'taxi-door', 'luggage-hatch', 'auger',
] as const;

const finishingSounds = [
  'bed-seat', 'mooring', 'wheel-clamp', 'hose-stow', 'barrier', 'train-door', 'shutter',
] as const;

const vehicleDoors = [
  'hsr-open', 'hsr-close', 'metro-open', 'metro-close', 'tram-open', 'tram-close', 'school-open', 'school-close',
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
  'baler-pickup', ...finishingSounds,
  'dozer', 'rock-scoop', 'mixer-drum', 'sideboard', 'ramp-tyres', 'net-open', 'taxi-stop', 'shoe-landing',
  'hsr', 'metro', 'tram', 'leaves', 'debris', 'crab-pot', 'fish-basket', 'bale-seat',
  'bike-stop', 'rear-open', 'basket-secure', 'hatch-open', 'taxi-start', 'bin-spill', 'trawl-drum', 'roller-finish',
  'floor-seat', 'roof-seat', 'truck-seat', 'bin-roll', 'rail-open', 'tram-stop', 'trawl-set', 'fish-haul',
  'ladder-stow', 'stretcher-pad', 'tow-hook', 'tow-winch', 'wheel-raise', 'van-close', 'bus-fold', 'taxi-open',
  'asphalt-spread', 'rock-on-soil', 'grain-empty', 'brush-deploy', 'hsr-stop', 'metro-stop', 'skiff-wake', 'ship-wake',
  'dump-lift', 'loader-lower', 'bin-tip', 'header-down', 'sling-lift', 'cargo-winch', 'bale-strap', 'bus-open',
  'ambulance-stop', 'van-stop', 'bus-stop', 'loader-stop', 'loaded-haul', 'flatbed-start', 'wheel-lift-start', 'bus-start',
  'ship-moor', 'fork-high', 'fork-out', 'trawl-catch', 'crab-basket', 'auger-stow', 'brush-stow', 'ramp-raise',
  ...vehicleDoors,
  'asphalt-empty', 'foundation-gravel', 'soil-on-rocks', 'dozer-turn', 'bag-on-bag', 'food-hatch', 'header-up', 'baler-close',
  'school-swim', 'crab-crawl', 'trawl-fill', 'crab-wake', 'trawl-wake', 'fruit-crate', 'toy-crate', 'fork-raise',
  'fire-stop', 'water-hit', 'basket-stop', 'basket-down', 'stretcher-stop', 'ambulance-start', 'ramp-down', 'van-start',
  'excavator-stop', 'asphalt-pry', 'roller-stop', 'empty-haul', 'pour-end', 'wall-seat', 'cargo-hook', 'fork-exit',
  'garbage-start', 'recycle-start', 'food-start', 'food-open', 'grain-start', 'combine-turn', 'tractor-turn', 'bale-lift',
  'school-stop', 'school-start', 'coach-stop', 'coach-start', 'sweeper-stop', 'sweeper-start', 'fire-convoy', 'mixer-start',
  'skiff-moor', 'crab-moor', 'trawl-moor', 'skiff-basket', 'empty-moor', 'freight-stop', 'empty-wake', 'freight-start',
  'dump-stop', 'garbage-stop', 'recycle-stop', 'food-stop', 'excavator-start', 'roller-start', 'dozer-start', 'loader-start',
  'asphalt-full', 'rock-stack', 'deck-full', 'flatbed-full', 'grain-full', 'bale-full', 'second-fish', 'trawl-full',
  'patrol-stop', 'patrol-start', 'tow-stop', 'wheel-lift-stop', 'empty-dump-stop', 'empty-flatbed-stop', 'crane-start', 'tractor-start',
  'rice-breeze', 'field-bird', 'pine-wind', 'valley-bird', 'quay-lap', 'distant-gull', 'shoal-ripple', 'street-leaves',
] as const;
export type Sample = typeof samples[number];

export interface AudioOutput {
  musicContext(): AudioContext | undefined;
  voiceStatus(status: NarrationStatus): void;
  setHidden(value: boolean): void;
}

const softerSamples = new Set<Sample>([
  'brush', 'brake', 'rail-brake', 'stalks', 'grain', ...closingAndSecuring,
  'bumper', 'bin-mount', 'crabs', ...finishingSounds,
  'dozer', 'mixer-drum', 'sideboard', 'ramp-tyres', 'taxi-stop', 'shoe-landing',
  'leaves', 'debris', 'fish-basket', 'bale-seat',
  'bike-stop', 'rear-open', 'basket-secure', 'hatch-open', 'taxi-start', 'bin-spill',
  'floor-seat', 'roof-seat', 'truck-seat', 'bin-roll', 'rail-open', 'tram-stop', 'fish-haul',
  'ladder-stow', 'stretcher-pad', 'tow-hook', 'van-close', 'bus-fold', 'taxi-open',
  'asphalt-spread', 'grain-empty', 'brush-deploy', 'hsr-stop', 'metro-stop', 'skiff-wake',
  'loader-lower', 'bin-tip', 'header-down', 'sling-lift', 'bale-strap', 'bus-open',
  'ambulance-stop', 'van-stop', 'bus-stop', 'loader-stop',
  'fork-out', 'trawl-catch', 'crab-basket', 'auger-stow', 'brush-stow', 'ramp-raise',
  ...vehicleDoors,
  'dozer-turn', 'bag-on-bag', 'food-hatch', 'header-up', 'baler-close',
  'school-swim', 'crab-crawl', 'trawl-fill', 'crab-wake', 'fork-raise',
  'fire-stop', 'water-hit', 'basket-stop', 'basket-down', 'stretcher-stop', 'ramp-down',
  'excavator-stop', 'roller-stop', 'pour-end', 'wall-seat', 'cargo-hook',
  'food-open', 'combine-turn', 'tractor-turn', 'bale-lift',
  'school-stop', 'coach-stop', 'sweeper-stop',
  'skiff-moor', 'crab-moor', 'trawl-moor', 'skiff-basket', 'empty-moor', 'freight-stop', 'empty-wake',
  'dump-stop', 'garbage-stop', 'recycle-stop', 'food-stop',
  'flatbed-full', 'grain-full', 'bale-full', 'trawl-full',
  'patrol-stop', 'patrol-start', 'tow-stop', 'wheel-lift-stop', 'empty-dump-stop', 'empty-flatbed-stop',
]);

// Ambience belongs to the event, not the recording. A wake can also be a foreground cue.
export function ambience(clip: Sample, trim = 0.3) {
  return { clip, trim, rate: 1, ambient: true } as const;
}

type CueSample = Sample | { clip: Sample; trim: number; rate: number; ambient?: boolean };
const clipOf = (cue: CueSample) => typeof cue === 'string' ? cue : cue.clip;
type Shot = { ambient: boolean; trim: number; source: AudioBufferSourceNode; gain: GainNode };

// The mission's audio Layer owns both the context and the short effects.
// Loading may fill the cache, but only a current game event can start a sound.
export function createAudio<Cue extends string>(cues: Readonly<Record<Cue, CueSample>>, context?: AudioContext,
  beforeResume?: (ctx: AudioContext) => void) {
  const clips = new Set(Object.values<CueSample>(cues).map(clipOf));
  const requests = new AbortController();
  const pending = new Set<Sample>(), buffers = new Map<Sample, AudioBuffer>();
  const nextAllowed = new Map<Sample, number>(), active = new Set<Shot>();
  let muted = false, hidden = false, speaking = false;
  const level = (trim: number) => trim * (speaking ? 0.24 : 0.46);

  function fadeAmbience() {
    for (const shot of active) {
      if (!shot.ambient) continue;
      try { shot.gain.gain.setTargetAtTime(0, context!.currentTime, 0.02); }
      catch { /* Natural playback still ends and releases the shot. */ }
    }
  }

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
    nextAllowed.clear();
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
      if (speaking) fadeAmbience();
      for (const { ambient, trim, gain } of active) {
        if (ambient) continue;
        try { gain.gain.setTargetAtTime(level(trim), context!.currentTime, 0.02); }
        catch { /* Keep narration independent of optional effects. */ }
      }
    },
    play(kind: Cue) {
      const ctx = context, cue = cues[kind], clip = clipOf(cue), buffer = buffers.get(clip);
      if (!ctx || ctx.state !== 'running' || muted || hidden || !buffer || requests.signal.aborted) return;
      const ambient = typeof cue !== 'string' && !!cue.ambient;
      if (ambient && (speaking || active.size > 0)) return;
      const now = ctx.currentTime;
      if (now < (nextAllowed.get(clip) ?? -Infinity)) return;
      const rate = typeof cue === 'string' ? 1 : cue.rate;
      let shot: Shot | undefined, source: AudioBufferSourceNode | undefined;
      try {
        if (!ambient) fadeAmbience();
        if (active.size >= 2) release(active.values().next().value!, true);
        source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const trim = (!ambient && softerSamples.has(clip) ? 0.72 : 1) * (typeof cue === 'string' ? 1 : cue.trim);
        shot = { ambient, trim, source, gain };
        active.add(shot);
        source.buffer = buffer;
        if (rate !== 1) source.playbackRate.value = rate;
        gain.gain.value = level(trim);
        source.connect(gain).connect(ctx.destination);
        source.onended = () => {
          try { release(shot!, false); } catch { /* Already silent. */ }
        };
        source.start();
        nextAllowed.set(clip, now + Math.max(0.2, buffer.duration * 0.8 / rate));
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
