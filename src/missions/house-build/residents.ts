import * as THREE from 'three';
import { motionPreference } from '../../runtime/motion.ts';
import type { Shapes } from '../../runtime/geometry.ts';
import { createCat, createDog } from '../../runtime/pets.ts';
import { createCar } from '../../runtime/car.ts';
import { createResident } from '../../runtime/resident.ts';
import { smooth, type HouseState } from './domain/house.ts';
import { HOUSE_PALETTES } from './domain/round.ts';
import { ARRIVAL, FAMILIES, FAMILY_CAR_SCALE, PET_TURN_SECONDS, arrivalCar, arrivalDoors, arrivalTime, arrivingResident, arrivingPet } from './domain/arrival.ts';

/** Keep the original house residents; vary the family and add shared pets. */
export function createResidents(shapes: Shapes, parent: THREE.Group) {
  const reduced = motionPreference();
  const car = createCar(shapes, false, { openingDoors: true });
  car.root.name = 'house-family-car'; car.root.scale.setScalar(FAMILY_CAR_SCALE); parent.add(car.root);
  const residents = [0, 1, 2, 3].map(i => {
    const resident = createResident(shapes, i); resident.root.name = `house-resident-${i}`; parent.add(resident.root); return resident;
  });
  const cat = createCat(shapes), dog = createDog(shapes);
  cat.root.name = 'house-cat'; cat.root.scale.setScalar(0.71); dog.root.scale.setScalar(0.82);
  for (const pet of [cat, dog]) { pet.root.position.set(3.7, 0, 2.65); parent.add(pet.root); }
  return { update(s: HouseState, time: number, startX?: number) {
    const idle = reduced.matches ? 0 : time;
    const family = FAMILIES[s.round.family], t = arrivalTime(s), pose = arrivalCar(t, startX);
    car.root.visible = t >= 0; car.root.position.set(pose.x, pose.y, pose.z); car.root.rotation.y = pose.yaw;
    car.pose(HOUSE_PALETTES[s.round.palette].door, pose.distance / FAMILY_CAR_SCALE, time, false, false);
    car.openDoors(arrivalDoors(t)); car.headlights(t >= 0 && t < ARRIVAL.parked);
    residents.forEach(({ root, arm, otherArm, legs, look }, i) => {
      const p = arrivingResident(t, i, pose);
      root.visible = t >= 0 && i < family.length;
      root.scale.setScalar(family[i] ?? 1);
      root.position.set(p.x, p.y + (p.walking ? Math.abs(Math.sin(t * 9 + i)) * 0.035 : 0), p.z);
      root.rotation.y = p.yaw;
      look(idle, i, p.home ? 0.26 : 0, p.home);
      root.rotation.z = p.home && idle ? Math.sin(idle * 2.3 + i) * 0.044 : 0;
      // Wave outwards so the first two adults never cover each other's face.
      const wave = p.home ? 2.49 + Math.sin(idle * 5.2 + i * 1.5) * 0.35 : 0.08;
      arm.rotation.z = i === 0 ? 0.08 : wave;
      otherArm.rotation.z = i === 0 ? -wave : -0.08;
      arm.rotation.x = p.walking ? -Math.sin(t * 9 + i) * 0.42 : 0;
      otherArm.rotation.x = -arm.rotation.x;
      legs.forEach((leg, n) => { leg.rotation.x = p.seated ? -0.8 : p.walking ? Math.sin(t * 9 + i + n * Math.PI) * 0.5 : 0; });
    });
    const visible = t >= ARRIVAL.exit + 0.15;
    cat.root.visible = visible && s.round.pet === 'cat';
    dog.root.visible = visible && s.round.pet === 'dog';
    if (visible && s.round.pet !== 'none') {
      const pet = s.round.pet === 'cat' ? cat : dog;
      const p = arrivingPet(t);
      // Keep the pet on the near side of the walk as it passes the family.
      // Both the gait and the turns follow the arrival clock, including on resume.
      const settle = smooth((t - (ARRIVAL.duration - PET_TURN_SECONDS)) / PET_TURN_SECONDS);
      const leaving = smooth((t - ARRIVAL.exit - 0.31) / 0.2);
      const corner = smooth((t - ARRIVAL.walk - 1.43) / 0.32);
      const lane = (0.33 + 0.13 * corner) * (1 - settle);
      pet.root.position.set(p.x, 0.035 + (p.y - 0.035) * (1 - corner), p.z + lane);
      const heading = 1 - smooth((t - ARRIVAL.walk) / 0.4) + corner;
      pet.root.rotation.y = heading * Math.PI / 2 * (1 - settle) + pet.restYaw * settle;
      const distance = p.x + Math.min(2.75, p.z) + 0.2 * corner;
      const stride = reduced.matches ? 0 : leaving * (1 - settle);
      pet.react(idle, 0.45 * settle, p.home, { distance, stride });
    }
  } };
}
