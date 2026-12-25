import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { after, boat, fraction, pairs, smooth, type FishingState, type Stage } from './domain/fishing.ts';
import {
  aboard, basketOnShelf, catchInBasket, blend, bobCycles, crabPoint, firstCrabInside, fishPoint, floatPose, gear,
  mix, point, schoolX, segment, shelf, station, trawlCatch, unloadStages, type Point,
} from './domain/site.ts';
import { basket, buoy, crab, fish, fisher, group, liftGear, line, put, trawl, type vessel } from './vehicles.ts';

type Fleet = ReturnType<typeof vessel>[];
export function catches(site: THREE.Group, shapes: Shapes, boats: Fleet) {
  const worker = fisher(site, shapes);
  worker.root.scale.setScalar(1.26);
  const baskets = boats.map(() => basket(site, shapes));
  const display = baskets.map((b, n) => Array.from({ length: n === 0 || n === 2 ? 2 : 4 }, (_, i) => {
    const item = group(b);
    item.position.set(i % 2 ? 0.45 : -0.45, 0.18, n === 2 || !n ? 0 : i < 2 ? -0.29 : 0.29);
    item.rotation.y = (i % 2 ? 1 : -1) * (n === 0 ? 0.82 : 0.28);
    item.scale.setScalar(n === 0 ? 0.76 : n === 2 ? 0.55 : 0.6);
    const claws = n === 2 ? crab(item, shapes).claws : [];
    return { item, claws, types: n === 2 ? [] : (n === 3 ? [0] : [0, 1, 2]).map(k => fish(item, shapes, k).root) };
  }));
  const rod = group(boats[0].root, 'rod');
  const handle = line(rod, shapes, 0.084, '#914529');
  const shaft = line(rod, shapes, 0.048);
  const thread = line(rod, shapes, 0.021, '#fffce2');
  const float = buoy(rod, shapes);
  const pool = Array.from({ length: 3 }, (_, i) => fish(site, shapes, i));
  const ripples = [0, 1].map(i => {
    const at = fishPoint(i);
    const ripple = new THREE.Mesh(new THREE.RingGeometry(1, 1.045, 28, 1, 0.35, Math.PI * 1.56),
      new THREE.MeshBasicMaterial({ color: '#f2ffec', transparent: true, depthWrite: false }));
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(at.x, 0.04, at.z);
    site.add(ripple);
    return ripple;
  });
  const net = liftGear(boats[1].root, shapes, false);
  const cage = liftGear(boats[2].root, shapes, true);
  const crabs = [crab(site, shapes), crab(site, shapes)];
  const groups = [0, 1].map(k => Array.from({ length: 4 }, () => fish(site, shapes, k)));
  const trawled = Array.from({ length: 4 }, () => fish(site, shapes, 0));
  const trawlnet = trawl(boats[3].root, shapes);
  const fry = fish(site, shapes, 2);
  const drops = Array.from({ length: 16 }, () => shapes.cylinder(site, 0.035, 0.18, [0, 0, 0], '#edffff', 5));

  const rings = [0, 1].map(i => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 32, 1, i * Math.PI, 5.43),
      new THREE.MeshBasicMaterial({ color: '#e7fff5', transparent: true, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.name = 'lift-ripple';
    site.add(ring);
    return ring;
  });

  return function animate(s: FishingState, time: number, reduced: boolean) {
    const n = boat(s.phase), ship = boats[n].root, f = (p: Stage) => fraction(s, p);
    const t = reduced ? 0 : time;
    const local = (p: Point) => point(ship.position.x + p.x, ship.position.y + p.y, ship.position.z + p.z);
    const onboard = (p: Point) => new THREE.Vector3(p.x, p.y, p.z).applyQuaternion(ship.quaternion).add(ship.position);
    const unload = f(unloadStages[n]);
    const walk = segment(unload, 0.27, 0.7);
    const returning = f((['skiff-home', 'net-home', 'crab-home', 'dock'] as const)[n]);
    const leave = n === 3 ? segment(unload, basketOnShelf, 1) :
      f((['skiff-out', 'net-out', 'crab-out'] as const)[n]);
    const destination = shelf(n);
    const hand = point(-1.4, 1.85, 6.9);
    // Wait beyond the last basket, then step up to receive the next load.
    const receive = segment(returning, 0.3, 1);
    const x = mix(mix(mix(4.12, hand.x, receive), destination.x, walk), 4.12, smooth(leave));
    put(worker.root, point(x, 0.47, 7.24 - 0.28 * walk * (1 - leave)));
    worker.root.rotation.y = unload > 0 && unload < 0.3 ? Math.PI : 0;
    worker.look(t, 4, -0.31, s.phase === 'complete');
    worker.arm.rotation.z = s.phase === 'complete' ? 2.38 + 0.37 * Math.sin(4 * t) : Math.sin(walk * Math.PI) * 1.2;
    worker.step(Math.sin((walk + receive + leave) * Math.PI * 6) * 0.32);
    const home = onboard(aboard(n));
    const carried = point(worker.root.position.x, hand.y, mix(hand.z, destination.z, walk));
    baskets.forEach((b, k) => {
      b.visible = k <= n;
      if (!b.visible) return;
      if (k < n || unload >= basketOnShelf) put(b, shelf(k));
      else if (unload < 0.27) put(b, blend(home, hand, segment(unload, 0, 0.27), 0.48));
      else put(b, blend(carried, destination, segment(unload, 0.62, basketOnShelf)));
      b.rotation.y = k === n ? ship.rotation.y * (1 - segment(unload, 0, 0.27)) : 0;
      display[k].forEach(({ item, claws, types }, i) => {
        if (claws.length) {
          const answer = s.phase === 'complete' && !reduced
            ? segment(s.elapsed, 13.8, 14.5) - segment(s.elapsed, 17, 17.8) : 0;
          item.position.y = 0.18 + answer * 0.21;
          claws.forEach((arm, j) => {
            arm.rotation.x = -answer * (1.04 + 0.57 * Math.sin(7 * s.elapsed + j + i));
          });
        }
        item.visible = k < n || after(s, (['land-last', 'tip', 'empty', 'hoist'] as const)[k]) ||
          (k === 0 && i === 0 && after(s, 'land'));
        const kind = k === 0 ? pairs[s.round.pair][(s.firstFish ?? 0) ^ i] : k === 1 ? s.school : 0;
        types.forEach((obj, j) => { obj.visible = j === kind; });
      });
    });
    const { net: square, cage: pot, bag } = gear(s);
    const landing = (i: number) => point(home.x + (i % 2 ? 0.45 : -0.45), home.y + 0.18, home.z);
    const wiggle = (i: number) => 0.12 * Math.sin(t * 2.3 + i * 2);
    pool.forEach(p => { p.root.visible = false; });
    ripples.forEach(ring => { ring.visible = false; });
    if (!n) {
      const last = after(s, 'land');
      const land = f(last ? 'land-last' : 'land');
      const bite = f(last ? 'bite-last' : 'bite');
      const reel = f(last ? 'reel-last' : 'reel');
      const side = last ? 1 - s.firstFish! : s.firstFish;
      const casting = f(last ? 'again' : 'cast');
      const folded = smooth(f('land-last'));
      const bob = floatPose(s);
      const tip = blend(point(bob.x * 0.52, 2.6 + reel * 1.25 - 0.5 * bite, 2.45), point(0.8, 1.35, 0.9), folded);
      const anchor = point(-0.52, 1.21, -0.08);
      const mid = blend(anchor, tip, 0.48, 0.33 + 0.28 * bite);
      const end = blend(point(bob.x, bob.y - Math.sin(bite * Math.PI * 2 * bobCycles) * 0.28, bob.z + 2.7), point(0.8, 0.92, 0.9), folded);
      put(float, end);
      handle(anchor, mid); shaft(mid, tip); thread(tip, end);
      pairs[s.round.pair].forEach((kind, i) => {
        const { root, tail } = pool[kind];
        root.visible = !(last && s.firstFish === i) && !after(s, 'land-last');
        const selected = side === i && casting === 1;
        const ring = ripples[i];
        ring.visible = root.visible && (!selected || reel < 0.25);
        const swell = reduced ? 0.5 : (t * 0.54 + 0.4 * i + (selected ? bite : 0)) % 1;
        ring.scale.setScalar(1.1 + 0.67 * swell);
        ring.rotation.z = 1.4 * i - 0.45 + swell * 0.2;
        ring.material.opacity = Math.sin(Math.PI * swell) * (selected ? 0.75 : 0.43);
        const start = fishPoint(i);
        start.x += (1 - (selected ? bite : 0)) * (wiggle(i) + (i ? 0.47 : -0.47));
        start.y = 0.14;
        tail.rotation.y = wiggle(i) * 3;
        root.rotation.y = i ? Math.PI : 0;
        root.scale.setScalar(1.03 - (selected ? 0.27 * land : 0));
        const hooked = blend(start, point(i ? 3.45 : -3.45, 0.16 + reel * 2.74, 2.28), bite);
        put(root, selected ? blend(hooked, landing(Number(last)), land, 0.9) : start);
      });
    }

    const tip = f('tip'), empty = f('empty'), drop = n === 1 ? tip : empty;
    const open = smooth(f('unfold')) * (1 - segment(tip, 0.74, 1));
    const folded = point(0.4, 1.26, 0.78);
    const netCentre = blend(blend(folded, square, open), point(1.35, 2.58, 0.08), segment(tip, 0, 0.41) - segment(tip, 0.74, 1));
    const cageCentre = blend(blend(pot, point(1.45, 2.2, 0.16), segment(empty, 0, 0.43)), folded, segment(empty, 0.74, 1));
    const tilt = Math.sin(drop * Math.PI) * 1.24;
    if (n === 1) net(netCentre, 0.31 + 0.69 * open, tilt);
    if (n === 2) cage(cageCentre, 1 - 0.68 * segment(empty, 0.7, 1), tilt);
    groups.forEach((school, j) => school.forEach(({ root, tail }, i) => {
      const chosen = s.school === j;
      root.visible = n === 1 && tip < 1 && (chosen || f('unfold') < 1);
      if (!root.visible) return;
      const u = i % 2 ? 0.72 : -0.72, v = i < 2 ? -0.43 : 0.43;
      // Start beside the matching bow. Only the chosen school swims round to the open net.
      const approach = smooth(f('unfold'));
      const start = point(mix(6.68, chosen ? 3.47 : 18, approach) + u + wiggle(i),
        chosen ? 0.12 : mix(0.12, -1.9, approach), station(j).z + mix(0.32, 3.42, approach) + v);
      const target = local(point(netCentre.x + u, Math.max(0.15, netCentre.y - 0.03), netCentre.z + v));
      put(root, blend(blend(start, target, f('gather')), landing(i), segment(tip, 0.4, catchInBasket.tip), 0.47));
      root.rotation.y = chosen || s.school === null ? Math.PI : 0;
      root.scale.setScalar(0.86 - 0.26 * segment(tip, 0.38, 0.82));
      tail.rotation.y = wiggle(i) * 3;
    }));
    crabs.forEach(({root, claws}, i) => {
      root.visible = n === 2 && empty < 1;
      if (!root.visible) return;
      const sign = i ? 1 : -1;
      const start = point(crabPoint.x + sign * 1.68, 0.23, crabPoint.z + wiggle(i));
      const inside = local(point(cageCentre.x + sign * 0.52, cageCentre.y + 0.15, cageCentre.z));
      const delay = i * 0.16;
      const crawl = segment(f('crawl'), delay, firstCrabInside + delay);
      put(root, blend(blend(start, inside, crawl), landing(i), segment(empty, 0.39, catchInBasket.empty), 0.42));
      claws.forEach((claw, j) => { claw.rotation.x = Math.sin(t * 6 + j) * 0.54; });
      root.scale.setScalar(0.99 - 0.44 * f('crawl'));
    });
    const hoist = f('hoist'), deployment = f('set') - f('haul');
    const full = (trawlCatch(s, 0) + trawlCatch(s, 1)) / 2;
    const opening = 0.4 + 0.6 * deployment;
    const lifting = blend(bag, point(-1.16, 2.47, 0.08), segment(hoist, 0, 0.45) - segment(hoist, 0.76, 1));
    if (n === 3) {
      trawlnet(lifting, opening, full * (1 - hoist));
      boats[n].drum.rotation.z = (deployment + hoist) * Math.PI * 5;
    }
    trawled.forEach(({ root, tail }, i) => {
      root.visible = n === 3 && hoist < 1;
      if (!root.visible) return;
      const j = i >> 1, caught = trawlCatch(s, j);
      const start = point(schoolX[j] + wiggle(i), 0.14, 0.1 + (i % 2 ? -0.57 : 0.57));
      const inside = local(point(lifting.x + (0.67 + j * 1.04) * opening, lifting.y + 0.08, lifting.z + (i % 2 ? -0.28 : 0.28)));
      put(root, blend(blend(start, inside, caught), landing(i), segment(hoist, 0.4, catchInBasket.hoist), 0.37));
      root.scale.setScalar(0.92 - 0.36 * caught);
      tail.rotation.y = wiggle(i) * 3;
    });
    fry.root.visible = n === 3 && hoist > 0 && hoist < 0.85 && !reduced;
    if (fry.root.visible) {
      put(fry.root, local(blend(bag, point(-8.8, -1.1, 5.7), hoist / 0.85, 0.74)));
      fry.root.scale.setScalar(0.49);
      fry.root.rotation.y = Math.PI;
      fry.tail.rotation.y = wiggle(0) * 4;
    }
    const spray = n === 1 ? f('lift') : n === 2 ? f('pull') : n === 3 ? f('haul') : 0;
    const centre = local(n === 1 ? square : n === 2 ? pot : bag);
    const draining = !reduced && spray > 0.04 && spray < 1;
    const width = n === 1 ? 1.56 : n === 2 ? 1.09 : 0.63;
    drops.forEach((d, i) => {
      d.visible = draining && centre.y > 0.18;
      if (!d.visible) return;
      // Each bead falls from a different part of the wet rim. It accelerates
      // downwards even if the child briefly holds the load still.
      const u = (i * 0.381 + t * 2.17) % 1;
      const x = width * (i % 8 - 3.5) / 3.5;
      d.position.set(centre.x + x, 0.065 + (centre.y - 0.065) * (1 - u * u), centre.z + (i % 2 ? 1 : -1) * width * 0.68);
      d.scale.set(1.45, 0.55 + 1.14 * u, 1.45);
    });
    rings.forEach((ring, i) => {
      ring.visible = draining;
      if (!draining) return;
      const age = (t * 1.14 + 0.5 * i) % 1;
      const span = width * (0.83 + age * 0.98);
      ring.position.set(centre.x, 0.034, centre.z);
      ring.scale.set(span, span * 0.76, 1);
      ring.material.opacity = 0.82 * Math.sin(age * Math.PI) * Math.sin(spray * Math.PI);
    });
  };
}
