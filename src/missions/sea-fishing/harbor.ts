import type * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { createCat } from '../../runtime/pets.ts';
import { createResident } from '../../runtime/resident.ts';
import { showEnd, showStart, type FishingState } from './domain/fishing.ts';
import { crossings, kitten, visit, visitors } from './domain/harbor.ts';
import { leisureCraft } from './leisure.ts';
import { group } from './vehicles.ts';

export function harbor(site: THREE.Group, shapes: Shapes) {
  const root = group(site, 'harbor-finale');
  const craft = {
    yacht: leisureCraft(root, shapes, 'yacht'),
    speedboat: leisureCraft(root, shapes, 'speedboat'),
    sailboat: leisureCraft(root, shapes, 'sailboat'),
  };
  const fleet = Object.values(craft);
  const families = visitors.map(({ child, shirt }, i) => {
    const person = createResident(shapes, i, shirt);
    person.root.name = 'visitor-' + i;
    person.root.scale.setScalar(child ? 1.14 : 1.54);
    shapes.contact(person.root, 0.88, 0.72);
    root.add(person.root);
    return person;
  });
  const cat = createCat(shapes);
  const nose = cat.root.getObjectByName('pet-head')!;
  cat.root.scale.setScalar(1.37);
  shapes.contact(cat.root, 0.84, 1.02);
  root.add(cat.root);

  return (s: FishingState, time: number, reduced: boolean, halfWidth: number) => {
    root.visible = s.phase === 'complete';
    if (!root.visible) return;
    const t = (reduced ? showEnd : s.elapsed) - showStart;
    const idle = reduced ? 0 : time;
    // The full wake clears the viewport before the craft is retired.
    for (const vessel of fleet) vessel.root.visible = false;
    if (!reduced && s.elapsed < showEnd) {
      for (const route of crossings(s.round, s.elapsed, halfWidth + 8)) {
        if (!route.visible) continue;
        const vessel = craft[route.kind];
        vessel.root.visible = true;
        vessel.sail(route.x, route.z, route.direction, t);
      }
    }

    families.forEach(({ root, arm, otherArm, look, legs, pivot }, i) => {
      const p = visit(i, t, halfWidth + 1);
      const step = Math.sin(p.distance * 6.2) * p.stride;
      root.position.set(p.x, p.y + Math.abs(step) * 0.044, p.z);
      root.rotation.set(p.examine * 0.18, p.yaw, 0, 'YXZ');
      look(idle, 5 + i, 0.11, !p.stride);
      pivot.rotation.x += p.examine * 0.48;
      legs[0].rotation.x = 0.52 * step;
      legs[1].rotation.x = -0.52 * step;
      arm.rotation.x = -0.42 * step - (i === 2 ? 1.32 : 0.28) * p.examine;
      otherArm.rotation.x = 0.42 * step;
      otherArm.rotation.z = -p.wave * (2.45 + Math.sin(5.4 * t + i) * 0.38);
    });

    const p = kitten(t, halfWidth + 1);
    cat.root.position.set(p.x, p.y, p.z);
    cat.root.rotation.y = p.yaw;
    cat.react(idle, 0.24 * p.sitting, true, p);
    // After the first sniff, keep the little visitor curious while the player stays.
    const sniff = p.sniff || (s.elapsed === showEnd && !reduced ? Math.max(0, Math.sin(idle * 0.79)) ** 8 : 0);
    nose.position.z += 0.13 * sniff;
    nose.rotation.x += (0.37 + 0.075 * Math.sin(idle * 12)) * sniff;
  };
}
