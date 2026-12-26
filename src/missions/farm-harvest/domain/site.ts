import { after, clamp, type FarmState, fraction, index, other, type Row, smooth, type Stage } from './farm.ts';

export const depth = (row: Row) => row === 'near' ? -0.2 : -4.6;
export const road = 6, mid = -2.4, cutStart = -7.6, cutEnd = 5.5, tractorStart = -4, tractorEnd = 7.65;
export const pipeLength = 2.65, dockZ = 2.45;
export const radius = 0.725, deck = 1.23, slots = [-0.5, 1.2];
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const segment = (n: number, a: number, b: number) => smooth((n - a) / (b - a));
const pi = Math.PI;

export function vehicle(p: Stage) {
  if (index(p) < index('truck-in')) return 0;
  if (index(p) < index('tractor-in')) return 1;
  if (index(p) < index('flat-in')) return 2;
  if (index(p) < index('dispatch')) return 3;
  return 4;
}

// The contact edges are shared by the model and the field. A trailer picks up
// behind its tractor. Straw reaches the ground only past the combine's tail.
export const pipeStowed = 0.31;
export const headerRaised = { turn: 0.2, dock: 0.15 } as const;
export const balerClosed = 0.2;
export const fieldTurnStart = 0.24;
export const dockTurnStart = 0.2;
export const combineExitStart = 0.32;
export const tractorExitStart = 0.21;
export const loaderTurnedOut = 0.55;
export const carryTurnStart = 0.08;
export const headerLowering = { align: 0.7, turn: 0.8 } as const;
export const header = 2.4, pickup = -2.12, tow = 3.1;
export function crop(s: FarmState, row: Row) {
  const first = row === s.cutFirst, out = row === s.baleFirst;
  const pass = fraction(s, first ? 'cut' : 'back');
  const follow = fraction(s, out ? 'bale' : 'again');
  const cx = mix(cutStart, cutEnd, pass);
  const tx = mix(tractorStart, tractorEnd, follow);
  return {
    direction: first ? 1 : -1,
    sweep: out ? 1 : -1,
    cut: cx + header,
    tail: cx - 1.55 + 1.8 * segment(fraction(s, first ? 'turn' : 'dock'), 0, 0.19),
    picked: tx + pickup,
    grain: clamp((cx + header + 4.5) / 9),
    roll: clamp((tx + pickup + 4.5) / 9),
  };
}

export function fieldPose(s: FarmState, tractor: boolean, edge: number) {
  const start = tractor ? tractorStart : cutStart, end = tractor ? tractorEnd : cutEnd;
  const row = (tractor ? s.baleFirst : s.cutFirst) ?? 'near';
  const f = (p: Stage) => fraction(s, p);
  const t = f(tractor ? 'tractor-turn' : 'turn'), a = f(tractor ? 'approach' : 'align');
  const pass = f(tractor ? 'bale' : 'cut'), back = f(tractor ? 'again' : 'back');
  const side = row === 'near' ? 1 : -1, turn = segment(t, fieldTurnStart, 0.8);
  const angle = turn * pi, swing = side * Math.sin(angle);
  const entry = tractor ? smooth(f('tractor-in')) : 1;
  const stageX = tractor ? -6.95 : -8.05;
  const bend = Math.sin(a * pi * 2);
  let x = mix(-edge, stageX, entry) + (start - stageX) * smooth(a) + (end - start) * (pass - back);
  let z = mix(mid, depth(row), smooth(a));
  let yaw = side * angle - side * (tractor ? 0.53 : 0.18) * Math.sin(pi * a);
  if (t > 0) {
    // Lead the implement clear before turning, then straighten the hitch.
    const base = tractor ? 7.79 : 7.75;
    x += (base - end) * segment(t, 0, fieldTurnStart) + Math.abs(swing) * (tractor ? 1.39 : 0.79) +
      (-start - base) * segment(t, tractor ? 0.53 : 0.8, 1);
    z = mid + side * 2.2 * Math.cos(angle);
  }
  let hinge = tractor ? side * (0.43 * bend - 0.78 * Math.sin(angle)) : 0;
  const exit = f(tractor ? 'tractor-out' : 'dock');
  let distance = (stageX + edge) * entry + (start - stageX) * smooth(a) + (end - start) * (pass + back) + 9 * t;
  if (tractor) {
    const move = (edge - end) * segment(exit, tractorExitStart, 1);
    x -= move;
    distance += move;
  } else if (exit > 0) {
    const lead = segment(exit, 0, dockTurnStart), arc = segment(exit, dockTurnStart, 0.66);
    const finish = segment(exit, 0.66, 1), leave = (edge + 0.55) * segment(f('combine-out'), combineExitStart, 1);
    x = -end - (7.15 - end) * lead - 1.62 * Math.sin(pi * arc) + 7.7 * finish + leave;
    z = mix(depth(other(row)), dockZ, (1 - Math.cos(pi * arc)) / 2);
    yaw = side * pi + arc * pi;
    hinge = 0;
    distance += 1.65 * lead + 6.3 * arc + 7.7 * finish + leave;
  }
  return { x, z, yaw, hinge, distance };
}

export function truckX(s: FarmState, flat: boolean, edge: number) {
  const entry = smooth(fraction(s, flat ? 'flat-in' : 'truck-in'));
  return mix(edge, flat ? 0 : 5.75, entry) - (flat ? 0 : 5.75 * fraction(s, 'park')) -
    5.5 * fraction(s, flat ? 'dispatch' : 'haul') - (edge - 5.5) * fraction(s, flat ? 'depart' : 'truck-out');
}

export const rollX = (s: FarmState, row: Row) => row === s.baleFirst ? 2.65 : -2.65;
const low = radius + 0.32;
// The final retreat is shorter within its phase because the loader then drives off.
function loaderRetreat(s: FarmState) {
  const last = after(s, 'retreat'), away = fraction(s, last ? 'loader-out' : 'retreat');
  const turnAt = last ? 0.38 : 0.6;
  const withdraw = segment(away, 0, turnAt);
  return { last, withdraw, leave: segment(away, turnAt, 1), lower: segment(withdraw, 0.38, 1),
    turnOut: last ? segment(away, turnAt, loaderTurnedOut) : 0 };
}
export const emptyClampLowering = (s: FarmState) => loaderRetreat(s).lower > 0;

export function loaderPose(s: FarmState, edge: number) {
  const { last, withdraw, leave, lower, turnOut } = loaderRetreat(s);
  const row = last ? other(s.loadFirst!) : s.loadFirst ?? 'near';
  const f = (p: Stage) => fraction(s, p);
  const go = f(last ? 'clamp-last' : 'clamp'), carry = f(last ? 'carry-last' : 'carry');
  const put = f(last ? 'place-last' : 'place');
  const bx = rollX(s, row), bz = depth(row), slot = slots[Number(last)];
  const closing = segment(go, 0.62, 0.81), lift = segment(go, baleGripped, 1);
  const high = segment(put, 0, 0.38), down = segment(put, 0.56, baleOnDeck), open = segment(put, baleOnDeck, 1);
  const turn = segment(f('loader-in'), 0.72, 1);
  // Pose is specified at the clamp centre. Invert the shared lift linkage
  // so a held bale cannot drift out of the gripper or sink through the deck.
  const height = mix(radius, low, lift) + (deck + radius + 0.32 - low) * high - down * 0.32 - deck * lower;
  const angle = Math.asin((height - 1.55 - 0.283) / 2.4);
  const reach = 2.4 * Math.cos(angle); // -0.85 boom pivot plus 0.85 tool offset
  const x = mix(-edge, 0, segment(f('loader-in'), 0, 0.8)) + bx * segment(go, 0, 0.45) +
    (slot - bx) * segment(carry, 0.14, 0.85) - (slot + (last ? edge : 0)) * leave;
  const home = -1.15;
  const z = mix(mix(mid, home, turn), bz - 0.62, segment(go, 0, 0.44)) + 0.62 * segment(go, 0.44, 0.62) +
    (3.9 - bz) * carry + (road - 3.9) * segment(put, 0.26, 0.61) - (road - home) * withdraw;
  const steer = 0.4 * Math.sign(slot - bx) * Math.sin(pi * segment(carry, carryTurnStart, 0.88));
  const reverse = -Math.sign(bx) * 0.62 * Math.sin(pi * segment(go, 0, 0.43));
  const yaw = -pi / 2 * (turn + turnOut) + reverse + steer;
  const distance = (edge + 3) * f('loader-in') + (last ? 21 : 0) + 4 * go + (3.9 - bz) * carry + 2.1 * put - 7 * withdraw +
    edge * leave;
  return {
    x,
    z,
    yaw,
    height,
    reach,
    lift: (angle + 0.48) / 1.28,
    grip: closing - open,
    fold: open * (1 - segment(withdraw, 0.35, 0.57)),
    distance,
  };
}

export const baleContact = 0.59;
export const baleGripped = 0.8;
export const baleOnDeck = 0.78;
export function balePose(s: FarmState, row: Row, edge: number) {
  const first = row === s.baleFirst, slot = Number(row !== s.loadFirst);
  const roll = fraction(s, first ? 'roll' : 'roll-last');
  const release = slot ? 'place-last' : 'place';
  if (fraction(s, release) >= baleOnDeck) {
    return { x: truckX(s, true, edge) + slots[slot], z: road, y: deck + radius, spin: 0, owner: 'flat' };
  }
  if (fraction(s, slot ? 'clamp-last' : 'clamp') >= baleGripped) {
    const loader = loaderPose(s, edge);
    return { x: loader.x, z: loader.z, y: loader.height, spin: 0, yaw: loader.yaw + pi / 2, owner: 'loader' };
  }
  const sign = first ? 1 : -1, distance = 1.9 * segment(roll, 0, 0.89);
  return {
    x: sign * (tractorEnd - tow - distance),
    z: depth(row),
    y: radius + 0.46 * (1 - segment(roll, 0.1, baleContact)) + Math.sin(segment(roll, baleContact, 0.89) * pi) * 0.1,
    spin: sign * (distance - 1.9) / radius,
    owner: roll === 1 ? 'field' : 'rolling',
  };
}
