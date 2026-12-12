// The phase is the single source of truth for crop, grain and bale ownership.
// Zero denotes a manual step. Only the current step needs a partial fraction.
export const times = {
  intro: 1.1,
  choose: 0,
  align: 1.45,
  cut: 0,
  turn: 2.65,
  back: 0,
  dock: 3.4,
  'truck-in': 1.9,
  park: 0,
  pipe: 0,
  unload: 3.3,
  'combine-out': 2.4,
  haul: 0,
  'truck-out': 1.9,
  'tractor-in': 2,
  straw: 0,
  approach: 1.65,
  bale: 0,
  gate: 0,
  roll: 1.45,
  'tractor-turn': 3.3,
  again: 0,
  'gate-last': 0,
  'roll-last': 1.45,
  'tractor-out': 2.3,
  'flat-in': 2.2,
  'loader-in': 2,
  pick: 0,
  clamp: 2.2,
  carry: 0,
  place: 1.8,
  retreat: 1.7,
  last: 0,
  'clamp-last': 2.2,
  'carry-last': 0,
  'place-last': 1.8,
  secure: 1.45,
  'loader-out': 2.6,
  dispatch: 0,
  depart: 2.4,
  complete: 0,
} as const;
export type Stage = keyof typeof times;
export const stages = Object.keys(times) as Stage[];
export const index = (phase: Stage) => stages.indexOf(phase);
export const manual = (phase: Stage) => times[phase] === 0 && phase !== 'complete';
export const steps = stages.filter(manual);
export type Row = 'near' | 'far';
export const rows = ['near', 'far'] as const;
export const other = (row: Row) => row === 'near' ? 'far' : 'near';
export interface Round {
  layout: 0 | 1;
  pet: 'cat' | 'dog';
}
export interface Order {
  cutFirst: Row | null;
  baleFirst: Row | null;
  loadFirst: Row | null;
}
export interface FarmState extends Order {
  version: 1;
  round: Round;
  phase: Stage;
  action: 'ready' | 'dragging' | 'auto';
  elapsed: number;
  travel: number;
  aim: number;
  candidate: Row | null;
  contact: boolean;
  dwell: number;
}
export function validRound(value: unknown): value is Round {
  const r = value as Round;
  return !!r && (r.layout === 0 || r.layout === 1) && (r.pet === 'cat' || r.pet === 'dog');
}
export function chooseRound(prev?: Round, random = Math.random): Round {
  return { layout: prev ? (prev.layout === 1 ? 0 : 1) : random() < 0.5 ? 0 : 1, pet: random() < 0.5 ? 'cat' : 'dog' };
}
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const after = (s: FarmState, phase: Stage) => index(s.phase) > index(phase);
export function fraction(s: FarmState, phase: Stage) {
  if (s.phase !== phase) return Number(after(s, phase));
  return times[phase] ? clamp(s.elapsed / times[phase]) : s.travel;
}
export const secondTune = (s: FarmState) => fraction(s, 'haul') > 0;
export const progress = (s: FarmState) => steps.reduce((v, p) => v + fraction(s, p), 0) / steps.length;
export const choices = (p: Stage) => p === 'choose' || p === 'straw' || p === 'pick';
export const targetOnly = (p: Stage) => choices(p) || p === 'last';
export const lifting = (p: Stage) => p === 'gate' || p === 'gate-last';
export function createFarm(phase: Stage = 'intro', round: Round = { layout: 0, pet: 'dog' }, order: Partial<Order> = {}): FarmState {
  return {
    version: 1,
    phase,
    round,
    action: times[phase] ? 'auto' : 'ready',
    elapsed: 0,
    aim: 0,
    travel: 0,
    dwell: 0,
    candidate: null,
    contact: false,
    cutFirst: index(phase) > index('choose') ? order.cutFirst ?? 'near' : null,
    baleFirst: index(phase) > index('straw') ? order.baleFirst ?? 'near' : null,
    loadFirst: index(phase) > index('pick') ? order.loadFirst ?? 'near' : null,
  };
}
function next(s: FarmState): FarmState {
  return createFarm(stages[index(s.phase) + 1], s.round, {
    cutFirst: s.phase === 'choose' ? s.candidate : s.cutFirst,
    baleFirst: s.phase === 'straw' ? s.candidate : s.baleFirst,
    loadFirst: s.phase === 'pick' ? s.candidate : s.loadFirst,
  });
}
export function grab(s: FarmState): FarmState {
  return manual(s.phase) && s.action === 'ready' ? { ...s, action: 'dragging' } : s;
}
export function drive(s: FarmState, value: number, row: Row | null = null): FarmState {
  if (s.action !== 'dragging' || !Number.isFinite(value)) return s;
  if (targetOnly(s.phase)) {
    const candidate = s.phase === 'last' && row === s.loadFirst ? null : row;
    return { ...s, candidate, dwell: s.candidate === candidate ? s.dwell : 0 };
  }
  const aim = Math.max(s.travel, clamp(value));
  return { ...s, aim, contact: value >= 1, dwell: value >= 1 ? s.dwell : 0 };
}
function commit(s: FarmState): FarmState {
  if (targetOnly(s.phase) || s.travel === 1) return next(s);
  return { ...s, action: 'auto', contact: false, dwell: 0 };
}
const atGoal = (s: FarmState) => targetOnly(s.phase) ? !!s.candidate : s.contact;
export function release(s: FarmState, cancelled: boolean): FarmState {
  if (s.action !== 'dragging') return s;
  if (!cancelled && atGoal(s)) return commit(s);
  return { ...s, action: 'ready', candidate: null, contact: false, dwell: 0, aim: s.travel };
}
export function advance(s: FarmState, dt: number): FarmState {
  if (s.action === 'ready' || dt <= 0 || !Number.isFinite(dt)) return s;
  const duration = times[s.phase];
  if (duration) return s.elapsed + dt >= duration ? next(s) : { ...s, elapsed: s.elapsed + dt };
  const dwell = atGoal(s) ? s.dwell + dt : 0;
  const seconds = lifting(s.phase)
    ? 0.5
    : ['cut', 'back', 'bale', 'again'].includes(s.phase)
    ? 2.1
    : s.phase.startsWith('carry')
    ? 2.25
    : 0.95;
  const travel = Math.min(s.aim, s.travel + dt / seconds);
  if (s.action === 'auto') return travel === 1 ? next(s) : { ...s, travel };
  const moved = { ...s, travel, dwell };
  return dwell >= 0.4 || (lifting(s.phase) && travel === 1 && s.contact) ? commit(moved) : moved;
}

export function resumeFarm(value: unknown): FarmState | undefined {
  const s = value as FarmState;
  if (!s || s.version !== 1 || !stages.includes(s.phase) || !validRound(s.round)) return;
  const { phase, action, travel, elapsed, dwell, aim, candidate } = s;
  if (
    ![travel, elapsed, dwell, aim].every(Number.isFinite) || travel < 0 || travel > aim || aim > 1 ||
    dwell < 0 || dwell >= 0.4 || elapsed < 0 || !['ready', 'dragging', 'auto'].includes(action)
  ) return;
  if (typeof s.contact !== 'boolean' || (s.contact && (action !== 'dragging' || aim !== 1))) return;
  const canonical = createFarm(phase, s.round, s);
  for (const key of ['cutFirst', 'baleFirst', 'loadFirst'] as const) {
    if (s[key] !== canonical[key] || (s[key] !== null && !rows.includes(s[key]))) return;
  }
  if (!manual(phase)) {
    if (
      action !== canonical.action || (times[phase] ? elapsed >= times[phase] : elapsed !== 0) || aim || travel || dwell ||
      candidate !== null
    ) return;
  } else {
    if (
      elapsed || (action !== 'dragging' && (candidate !== null || dwell)) ||
      (action === 'ready' && aim !== travel) || (dwell > 0 && !atGoal(s))
    ) return;
    if (targetOnly(phase)) {
      if (
        s.contact || aim || travel || action === 'auto' || (candidate !== null && !rows.includes(candidate)) ||
        (phase === 'last' && candidate === s.loadFirst)
      ) return;
    } else if (candidate !== null || (action === 'auto' && (aim !== 1 || travel === 1))) return;
  }
  return release({ ...s, round: { ...s.round } }, true);
}
