import * as THREE from 'three';
import { rebound } from '../../runtime/motion.ts';
import type { Shapes } from '../../runtime/geometry.ts';
import { createExcavatorModel } from '../../runtime/excavator-model.ts';
import { createConstructionChassis } from '../../runtime/construction-models.ts';
import { createPalletCargo } from '../../runtime/pallet-cargo.ts';
import { hasBucketLoad, nearestChunk, ROAD_CHUNKS, smooth } from './domain/excavator.ts';
import { DAMAGE } from './domain/round.ts';
import type { RoadDamage } from './domain/round.ts';
import { createAsphaltChunk } from '../../runtime/rocks.ts';
import { cargoLocal, cargoLanding, HAUL_SCALE } from './domain/hauling.ts';
import type { Point, ExcavatorState } from './domain/excavator.ts';

export function createExcavatorVisual(shapes: Shapes) {
  const model = createExcavatorModel(shapes), { root, hitbox } = model;
  const chunks = ROAD_CHUNKS.map((position, i) => {
    const chunk = createAsphaltChunk(shapes, i);
    chunk.position.set(position.x, position.y, position.z);
    return chunk;
  });
  const halos = ROAD_CHUNKS.map(() => {
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.77, 32), new THREE.MeshBasicMaterial({ color: '#fff0a6', side: THREE.DoubleSide, transparent: true, opacity: 0.65 }));
    halo.rotation.x = -Math.PI / 2;
    return halo;
  });
  const loaded = ROAD_CHUNKS.map((_, i) => {
    const chunk = createAsphaltChunk(shapes, i), p = cargoLocal(i);
    chunk.position.set(p.x, p.y, p.z);
    return chunk;
  });
  const vec = (p: Point) => new THREE.Vector3(p.x, p.y, p.z);
  return {
    root, hitbox, chunks, halos, loaded,
    render(state: ExcavatorState, active: boolean, offset: number, time: number, canInteract = true, damage: RoadDamage = DAMAGE.staggered, reduced = false) {
      root.visible = active;
      root.position.x = offset;
      model.pose(state.bucket, state.action === 'unloading' ? -0.28 - smooth((state.elapsed - 0.65) / 0.2) * 0.8 : hasBucketLoad(state) ? -0.28 : 0);
      const ready = active && canInteract && state.action === 'ready';
      const suggested = nearestChunk(state, state.bucket, damage.chunks);
      halos.forEach((halo, i) => {
        halo.visible = active && canInteract && ['ready', 'dragging'].includes(state.action) && !state.delivered.includes(i);
        const target = damage.chunks[i]; halo.position.set(target.x, 0.12, target.z);
        halo.material.opacity = i === suggested ? 0.85 : 0.45;
        halo.scale.setScalar(1 + (i === suggested ? Math.sin(time * 4) * 0.05 : 0));
      });
      chunks.forEach((rock, i) => {
        rock.visible = active && !state.delivered.includes(i);
        rock.position.copy(vec(damage.chunks[i]));
        rock.rotation.y = damage.rotations[i];
        let scale = 1;
        if (i === state.carried && hasBucketLoad(state)) {
          rock.position.copy(vec(state.bucket)).add(new THREE.Vector3(0.2, -0.1, 0));
          if (state.action === 'unloading') {
            const fall = Math.max(0, Math.min(1, (state.elapsed - 0.7) / 0.2)) ** 2;
            rock.position.lerp(vec(cargoLanding(state.cleared)), fall);
            scale = 1 + (HAUL_SCALE - 1) * fall;
          }
        } else if (ready && i === suggested) scale = 1 + Math.sin(time * 4) * 0.04;
        rock.scale.set(damage.scales[i][0] * scale, scale, damage.scales[i][1] * scale);
      });
      loaded.forEach((rock, i) => {
        const slot = state.delivered.indexOf(i); rock.visible = slot >= 0;
        if (slot >= 0) {
          const p = cargoLocal(slot);
          const contact = !reduced && state.action === 'returning' && slot === state.cleared - 1 ? rebound(state.elapsed / 0.31) : 0;
          rock.position.set(p.x, p.y + 0.13 * contact, p.z);
          rock.rotation.z = 0.19 * contact;
          rock.rotation.y = damage.rotations[i]; rock.scale.set(damage.scales[i][0], 1, damage.scales[i][1]);
        }
      });
    },
  };
}

export function createRollerVisual(shapes: Shapes) {
  const { box, cylinder } = shapes;
  const root = new THREE.Group();
  root.name = 'road-roller';
  shapes.contact(root, 3.4, 2.26);
  shapes.panel(root, [2.8, 0.36, 1.65], [-0.25, 0.9, 0], '#cd9a43');
  shapes.panel(root, [1.35, 0.95, 1.45], [-1.05, 1.5, 0], '#e9b755');
  const tires = [-1.02, 1.02].map(z => shapes.wheel(root, -1.05, z, 0.62));
  box(root, [0.65, 0.22, 0.9], [0.03, 1.2, 0], '#485d60');
  box(root, [0.16, 0.75, 0.9], [-0.23, 1.62, 0], '#485d60');
  for (const z of [-0.7, 0.7]) box(root, [0.09, 1.72, 0.09], [-0.6, 1.98, z], '#6b7561');
  shapes.panel(root, [1.6, 0.18, 1.8], [-0.25, 2.86, 0], '#f1c975');
  box(root, [1.42, 0.075, 1.58], [-0.25, 2.74, 0], '#a8783e');
  cylinder(root, 0.059, 0.67, [0.36, 1.54, 0], '#425c64').rotation.z = 0.26;
  const steering = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.039, 6, 14), shapes.material('#334a55'));
  steering.position.set(0.27, 1.84, 0); steering.rotation.set(Math.PI / 2, 0.26, 0); root.add(steering);
  for (const z of [-0.738, 0.738]) {
    for (const x of [-1.45, -1.27, -1.09]) box(root, [0.075, 0.32, 0.04], [x, 1.68, z], '#9b743a');
  }
  const drum = new THREE.Group();
  drum.position.set(1.25, 0.7, 0);
  cylinder(drum, 0.7, 1.9, [0, 0, 0], '#a8baba', 24).rotation.x = Math.PI / 2;
  for (const z of [-0.98, 0.98]) {
    cylinder(drum, 0.59, 0.065, [0, 0, z], '#647f89', 24).rotation.x = Math.PI / 2;
    cylinder(drum, 0.49, 0.062, [0, 0, z * 1.016], '#98afb3', 20).rotation.x = Math.PI / 2;
    cylinder(drum, 0.08, 0.06, [0, 0.388, z * 1.04], '#f7ecd2', 10).rotation.x = Math.PI / 2;
    shapes.panel(root, [1.24, 0.28, 0.13], [0.69, 0.8, z * 1.12], '#e5a641').rotation.z = -0.15;
    cylinder(root, 0.259, 0.17, [1.25, 0.7, z * 1.12], '#e5a641').rotation.x = Math.PI / 2;
    cylinder(root, 0.139, 0.06, [1.25, 0.7, z * 1.22], '#526874', 12).rotation.x = Math.PI / 2;
  }
  shapes.fuse(drum);
  root.add(drum);
  const hitbox = shapes.hitbox(root, [4.4, 3.0, 2.6], [0.15, 1.35, 0]);
  return { root, hitbox, drumOffset: drum.position.x, render(x: number) {
    root.position.x = x;
    for (const tire of tires) tire.rotation.z = -(x + 9) / 0.62;
    drum.rotation.z = -(x + 9) / 0.7;
  } };
}

export function createCarVisual(shapes: Shapes) {
  const { box } = shapes;
  const root = new THREE.Group();
  root.name = 'passing-car';
  shapes.panel(root, [2.9, 0.62, 1.48], [0, 0.8, 0], '#dc8166');
  shapes.panel(root, [1.65, 0.75, 1.38], [-0.15, 1.41, 0], '#ee9b7b', 0.125);
  for (const z of [-0.7, 0.7]) {
    box(root, [0.65, 0.47, 0.035], [-0.55, 1.45, z], '#bde5e3');
    box(root, [0.59, 0.47, 0.035], [0.18, 1.45, z], '#bde5e3');
  }
  box(root, [0.035, 0.47, 1.13], [0.69, 1.45, 0], '#bde5e3');
  for (const z of [-0.51, 0.51]) box(root, [0.04, 0.22, 0.29], [1.47, 0.88, z], '#fff0b2');
  const wheels = [-0.95, 0.95].flatMap(x => [-0.84, 0.84].map(z => shapes.wheel(root, x, z, 0.36)));
  return { root, render(x: number) { root.position.x = x; for (const wheel of wheels) wheel.rotation.z = -(x + 10) / 0.36; } };
}

export function createDeliveryTruck(shapes: Shapes) {
  const truck = createConstructionChassis(shapes, '#559b91');
  const { root } = truck;
  const scale = 0.8;
  root.name = 'road-delivery-truck';
  root.scale.setScalar(scale);
  shapes.box(root, [2.92, 0.17, 1.87], [0.32, 1.03, 0], '#d4a67a');
  for (const z of [-0.95, 0.95]) shapes.box(root, [2.92, 0.2, 0.09], [0.32, 1.2, z], '#76aaa0');
  shapes.box(root, [0.13, 0.18, 2.45], [1.83, 0.78, 0], '#516e71');
  for (const [id, x] of [[0, -0.39], [1, 1.03]]) {
    const pallet = createPalletCargo(shapes, id);
    pallet.root.position.set(x, 1.115, 0);
    root.add(pallet.root);
  }
  return { root, render(x: number) {
    root.position.x = x;
    truck.roll(x / scale);
  } };
}
