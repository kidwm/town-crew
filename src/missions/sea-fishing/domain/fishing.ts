// Cargo ownership follows the stage, so a restore cannot put one catch in two baskets.
export const times = {
  intro: 1, sail: 0, cast: 0, bite: 0.85, reel: 0, land: 1.1,
  again: 0, 'bite-last': 0.85, 'reel-last': 0, 'land-last': 1.1,
  'skiff-home': 2.6, 'skiff-unload': 2.4, 'skiff-out': 1.65,
  'net-in': 1.55, choose: 0, unfold: 1.1, lower: 0, gather: 1.15, lift: 0, tip: 1.8,
  'net-home': 2.6, 'net-unload': 2.4, 'net-out': 1.65,
  'crab-in': 1.55, reef: 0, pot: 0, crawl: 1.65, pull: 0, empty: 1.8,
  'crab-home': 2.6, 'crab-unload': 2.4, 'crab-out': 1.65,
  'trawl-in': 2.1, set: 0, tow: 0, haul: 0, hoist: 2.1, turn: 2.7,
  dock: 0, unload: 2.4, complete: 0,
} as const;
export type Stage = keyof typeof times;
export const stages = Object.keys(times) as Stage[];
export const index = (p: Stage) => stages.indexOf(p);
export const manual = (p: Stage) => times[p] === 0 && p !== 'complete';
export const steps = stages.filter(manual);
export const choosing = (p: Stage) => p === 'cast' || p === 'choose';
export const parking = (p: Stage) => ['sail', 'choose', 'reef', 'dock'].includes(p);
export const boat = (p: Stage) => index(p) < index('net-in') ? 0 : index(p) < index('crab-in') ? 1 :
  index(p) < index('trawl-in') ? 2 : 3;
export type Side = 0 | 1;
export const pairs = [[0, 1], [0, 2], [1, 2]] as const;
export interface Round { layout: Side; pair: 0 | 1 | 2 }
export interface Order { firstFish: Side | null; school: Side | null }
export interface FishingState extends Order {
  version: 1;
  round: Round;
  phase: Stage;
  action: 'ready' | 'dragging' | 'auto';
  elapsed: number;
  travel: number;
  aim: number;
  // Signed lateral position on the two branching approaches. Kept even on cancellation.
  offset: number;
  contact: boolean;
  dwell: number;
}
const side = (n: unknown): n is Side => n === 0 || n === 1;
export function validRound(value: unknown): value is Round {
  const r = value as Round;
  return !!r && side(r.layout) && (side(r.pair) || r.pair === 2);
}
export function chooseRound(previous?: Round, random = Math.random): Round {
  const options = ([0, 1, 2] as const).filter(n => n !== previous?.pair);
  return { layout: previous ? previous.layout ? 0 : 1 : random() < 0.5 ? 0 : 1,
    pair: options[Math.floor(random() * options.length)] };
}
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
export const after = (s: FishingState, phase: Stage) => index(s.phase) > index(phase);
export const fraction = (s: FishingState, phase: Stage) => s.phase !== phase ? Number(after(s, phase)) :
  times[phase] ? clamp(s.elapsed / times[phase]) : s.travel;
export const progress = (s: FishingState) =>
  (steps.reduce((a, p) => a + fraction(s, p), 0) + fraction(s, 'unload')) / (steps.length + 1);
export const secondTune = (s: FishingState) => after(s, 'hoist');
// The first phrase includes the turn, the shortest approach and unloading.
// Taking longer to dock shifts the show intact, without spending it at sea.
const approachSeconds = 1.1;
export const phrase = 60 / 7;
const deliveredAt = times.turn + approachSeconds + times.unload;
export const showStart = phrase - deliveredAt;
export const showEnd = 4 * phrase - deliveredAt;
export const canReplay = (s: FishingState) => s.phase === 'complete' && s.elapsed >= showStart;
export function homecomingTime(s: FishingState) {
  switch (s.phase) {
    case 'turn': return s.elapsed;
    case 'dock': return times.turn + s.travel * approachSeconds;
    case 'unload': return times.turn + approachSeconds + s.elapsed;
    case 'complete': return s.elapsed < showEnd ? deliveredAt + s.elapsed : undefined;
  }
}
export function createFishing(phase: Stage = 'intro', round: Round = { layout: 0, pair: 0 }, order: Partial<Order> = {}): FishingState {
  return {
    version: 1, phase, round, action: times[phase] ? 'auto' : 'ready',
    elapsed: 0, travel: 0, aim: 0, offset: 0, contact: false, dwell: 0,
    firstFish: index(phase) > index('cast') ? order.firstFish ?? 0 : null,
    school: index(phase) > index('choose') ? order.school ?? 0 : null,
  };
}
function next(s: FishingState) {
  const selected = s.offset < 0 ? 0 : 1;
  return createFishing(stages[index(s.phase) + 1], s.round, {
    firstFish: s.phase === 'cast' ? selected : s.firstFish,
    school: s.phase === 'choose' ? selected : s.school,
  });
}
export function grab(s: FishingState): FishingState {
  return manual(s.phase) && s.action === 'ready' ? { ...s, action: 'dragging' } : s;
}
export function drive(s: FishingState, value: number, lateral = 0): FishingState {
  if (s.action !== 'dragging' || !Number.isFinite(value + lateral)) return s;
  const branch = choosing(s.phase);
  const offset = branch ? Math.max(-1, Math.min(1, lateral)) : 0;
  const contact = value >= 1 && (!branch || Math.abs(offset) === 1);
  const aim = branch ? clamp(value) : Math.max(s.travel, clamp(value));
  return { ...s, aim, offset, contact, travel: branch ? aim : s.travel,
    dwell: contact && offset === s.offset ? s.dwell : 0 };
}
function commit(s: FishingState): FishingState {
  return s.travel === 1 ? next(s) : { ...s, action: 'auto', contact: false, dwell: 0 };
}
export function release(s: FishingState, cancelled: boolean): FishingState {
  if (s.action !== 'dragging') return s;
  if (!cancelled && s.contact) return commit(s);
  return { ...s, action: 'ready', contact: false, dwell: 0, aim: s.travel };
}
export function advance(s: FishingState, dt: number): FishingState {
  if (dt <= 0 || !Number.isFinite(dt)) return s;
  if (s.phase === 'complete') {
    return s.elapsed === showEnd ? s : { ...s, elapsed: Math.min(showEnd, s.elapsed + dt) };
  }
  if (s.action === 'ready') return s;
  const duration = times[s.phase];
  if (duration) return s.elapsed + dt >= duration ? next(s) : { ...s, elapsed: s.elapsed + dt };
  const seconds = s.phase === 'tow' ? 2.3 : parking(s.phase) ? approachSeconds : 0.65;
  const travel = Math.min(s.aim, s.travel + dt / seconds);
  if (s.action === 'auto') return travel === 1 ? next(s) : { ...s, travel };
  const dwell = s.contact ? s.dwell + dt : 0;
  return dwell >= 0.4 ? commit({ ...s, travel }) : { ...s, travel, dwell };
}
export function resumeFishing(value: unknown): FishingState | undefined {
  const s = value as FishingState;
  if (!s || s.version !== 1 || !stages.includes(s.phase) || !validRound(s.round)) return;
  const { phase, action, travel, aim, offset, contact, dwell, elapsed } = s;
  if (![travel, aim, offset, dwell, elapsed].every(Number.isFinite) || travel < 0 || travel > aim || aim > 1 ||
    Math.abs(offset) > 1 || dwell < 0 || dwell >= 0.4 || elapsed < 0 || typeof contact !== 'boolean' ||
    !['ready', 'dragging', 'auto'].includes(action)) return;
  const canonical = createFishing(phase, s.round, s);
  for (const key of ['firstFish', 'school'] as const) {
    if (canonical[key] !== s[key] || (s[key] !== null && !side(s[key]))) return;
  }
  if (!manual(phase)) {
    if (action !== canonical.action || aim || offset || contact || dwell ||
      (phase === 'complete' ? elapsed > showEnd : elapsed >= times[phase])) return;
  } else {
    if (elapsed || (contact && (action !== 'dragging' || aim !== 1)) || (dwell && !contact) ||
      (action === 'ready' && aim !== travel) || (action === 'auto' && (aim !== 1 || travel === 1))) return;
    if (choosing(phase) ? aim !== travel || (contact && Math.abs(offset) !== 1) : offset !== 0) return;
  }
  return release({ ...s, round: { ...s.round } }, true);
}
