import type { HouseState, Point } from './house.ts';

// Coordinates are local to the site: the existing site transform mirrors the
// garage, car, passengers and walking paths together.
export const GARAGE = { x: -5.65, z: 0.15, width: 4, depth: 3.9, floor: 0.12, height: 2.35 };
export const FAMILY_CAR_SCALE = 0.82;
export const ARRIVAL = { parked: 3.8, doors: 4.05, doorSeconds: 0.4, exit: 4.45, exitSeconds: 0.65, walk: 5.25, shut: 5.9, duration: 10 };
export const YARD_SECONDS = 5;
export const SHOW_END = YARD_SECONDS + ARRIVAL.duration;
export const PET_TURN_SECONDS = 0.38;
export const PAVERS = 12;
export const familyHome = (s: HouseState) => s.phase === 'complete' && s.elapsed >= SHOW_END;
export const FAMILIES = [[1, 1, 0.65], [1, 0.65, 0.5], [1, 1, 0.65, 0.5]] as const;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const arrivalTime = (s: HouseState) => s.phase === 'complete' && s.elapsed >= YARD_SECONDS ? s.elapsed - YARD_SECONDS : -1;
export const arrivalStep = (t: number) => t < 0 ? 'waiting' : t < ARRIVAL.parked ? 'driving' : t < ARRIVAL.exit ? 'parked' : t < ARRIVAL.walk + 0.3 ? 'unloading' : t < ARRIVAL.duration ? 'walking' : 'home';
export const arrivalDoors = (t: number) => ease((t - ARRIVAL.doors) / ARRIVAL.doorSeconds) * (1 - ease((t - ARRIVAL.shut) / ARRIVAL.doorSeconds));

export function arrivalCar(t: number, startX = -14) {
  const radius = 1.9, turnX = GARAGE.x - radius, turnZ = 5.1 - radius, parkZ = 0.25;
  const approach = turnX - startX, arc = radius * Math.PI / 2, final = turnZ - parkZ;
  const distance = (approach + arc + final) * ease(t / ARRIVAL.parked);
  const pose = (x: number, z: number, yaw: number) => ({ x, z, yaw, distance, y: -0.085 + (GARAGE.floor + 0.085) * ease((3.8 - z) / 1.75) });
  if (distance <= approach) return pose(startX + distance, 5.1, 0);
  if (distance < approach + arc) {
    const angle = (distance - approach) / radius;
    return pose(turnX + radius * Math.sin(angle), turnZ + radius * Math.cos(angle), angle);
  }
  return pose(GARAGE.x, turnZ - (distance - approach - arc), Math.PI / 2);
}

function along(points: Point[], fraction: number) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z));
  let remaining = clamp(fraction) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const a = points[i], b = points[i + 1], u = clamp(remaining / lengths[i]);
      return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    remaining -= lengths[i];
  }
  return { ...points[0], yaw: 0 };
}

export function arrivingResident(t: number, index: number, car = arrivalCar(t)) {
  const side = index % 2 ? -1 : 1, row = index < 2 ? 0.08 : -0.78;
  const localZ = side * 0.33, c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  const seat = { x: car.x + (row * c + localZ * s) * FAMILY_CAR_SCALE, z: car.z + (-row * s + localZ * c) * FAMILY_CAR_SCALE };
  const out = { x: GARAGE.x + side * 1.22, z: 0.25 - row * FAMILY_CAR_SCALE };
  const end = { x: 1.1 + index * 0.65, z: 2.55 };
  const delay = index * 0.08;
  const exit = ease((t - ARRIVAL.exit - delay) / ARRIVAL.exitSeconds);
  const walk = clamp((t - ARRIVAL.walk - delay) / (4.45 - delay));
  if (t < ARRIVAL.walk + delay) return {
    x: seat.x + (out.x - seat.x) * exit, z: seat.z + (out.z - seat.z) * exit,
    y: car.y, yaw: exit > 0 ? side * Math.PI / 2 : car.yaw + Math.PI / 2,
    walking: exit > 0 && exit < 1, seated: exit === 0, home: false,
  };
  const p = along([out, { x: out.x, z: 2.75 }, { x: GARAGE.x + 2.6, z: 2.75 }, end], ease(walk));
  return { ...p, y: GARAGE.floor * (1 - ease(walk)), yaw: walk >= 1 ? 0 : p.yaw, walking: walk > 0 && walk < 1, seated: false, home: walk >= 1 };
}

export function arrivingPet(t: number) {
  const passenger = arrivingResident(t - 0.15, 2);
  // Follow the child's route through the open garage entrance, then settle
  // beside the family. The pet stays in the car until the doors open.
  const settle = ease((t - 9.35) / 0.65);
  return { ...passenger, x: passenger.x + (3.7 - passenger.x) * settle, z: passenger.z + (2.65 - passenger.z) * settle, home: t >= ARRIVAL.duration };
}

// A beat for the finished house, then build from the garage towards the front door.
// Read every part from the same clock so a reload can land between paving stones.
export function garageBuild(s: HouseState) {
  const t = s.phase === 'complete' ? s.elapsed : 0;
  const build = (start: number, duration: number) => ease((t - start) / duration);
  return {
    gravel: build(1, 0.35), slab: build(1.35, 0.35),
    walls: [build(1.7, 0.6), build(1.9, 0.6)], roof: build(2.5, 0.5),
    driveway: build(3, 0.32), path: clamp((t - 3.25) / 0.75),
    planters: [build(4, 0.28), build(4.16, 0.28)],
    blooms: [build(4.28, 0.28), build(4.44, 0.28)], mailbox: build(4.72, 0.28),
  };
}
// Each tile rises over three stagger intervals.
export const paverProgress = (path: number, i: number) => ease((path * (PAVERS + 2) - i) / 3);
