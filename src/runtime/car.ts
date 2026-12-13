import * as THREE from 'three';
import type { Shapes } from './geometry.ts';

export function createCar(shapes: Shapes, police = false, options: { openingDoors?: boolean } = {}) {
  const root = new THREE.Group(), { box, wheel } = shapes;
  const doors: { root: THREE.Group; side: number; rear: boolean }[] = [];
  const panels = options.openingDoors ? [
    shapes.panel(root, [0.96, 0.5, 1.45], [1.12, 0.65, 0], '#d88973'),
    shapes.panel(root, [0.57, 0.5, 1.45], [-1.315, 0.65, 0], '#d88973'),
    box(root, [1.7, 0.16, 1.45], [-0.2, 0.48, 0], '#d88973'),
    shapes.panel(root, [1.75, 0.1, 1.4], [-0.2, 1.57, 0], '#d88973'),
  ] : [shapes.panel(root, [3.2, 0.5, 1.45], [0, 0.65, 0], '#d88973', 0.092), shapes.panel(root, [1.6, 0.64, 1.35], [-0.2, 1.2, 0], '#d88973', 0.125)];
  const glass = options.openingDoors ? new THREE.MeshStandardMaterial({ color: '#b9dedd', transparent: true, opacity: 0.32, depthWrite: false, roughness: 0.23, vertexColors: true }) : undefined;
  for (const x of [0.64, -1.03]) {
    const window = box(root, [0.06, 0.46, 1.19], [x, 1.26, 0], '#b9dedd', 'glass');
    if (glass) { window.material = glass; window.castShadow = false; }
  }
  for (const z of [-0.69, 0.69]) {
    if (options.openingDoors) {
      for (const [hinge, width] of [[0.64, 0.77], [-0.15, 0.86]]) {
        const door = new THREE.Group(); door.position.set(hinge, 0, z); root.add(door); doors.push({ root: door, side: Math.sign(z), rear: hinge < 0 });
        panels.push(box(door, [width, 0.43, 0.07], [-width / 2, 0.78, 0], '#d88973'));
        const window = box(door, [width - 0.05, 0.39, 0.035], [-width / 2, 1.26, 0], '#b9dedd', 'glass');
        window.material = glass!; window.castShadow = false;
        box(door, [0.18, 0.05, 0.08], [-width + 0.15, 0.88, Math.sign(z) * 0.04], '#f1e6c9');
        box(door, [width, 0.055, 0.06], [-width / 2, 1.49, 0], '#f1e6c9');
      }
    } else {
      box(root, [1.43, 0.47, 0.04], [-0.2, 1.24, z], '#506f79');
      shapes.panel(root, [1.32, 0.37, 0.037], [-0.2, 1.24, z * 1.019], '#a6cfd5', 0.008, 'glass');
      box(root, [0.23, 0.05, 0.06], [-0.35, 0.87, z * 1.08], '#f1e6c9');
    }
    box(root, [0.07, 0.48, 0.05], [-0.15, 1.23, z], '#f1e6c9');
    if (police) { box(root, [2.6, 0.22, 0.035], [0, 0.7, z * 1.08], '#67899a'); box(root, [0.32, 0.32, 0.045], [-0.3, 0.83, z * 1.09], '#e4bc68'); }
  }
  shapes.panel(root, [0.07, 0.16, 1.3], [-1.62, 0.48, 0], '#dedcca');
  const bumper = shapes.panel(root, [0.085, 0.17, 1.36], [1.62, 0.48, 0], '#dedcca');
  const lights = [-1, 1].flatMap(end => [-0.51, 0.51].map(z => box(root, [0.06, 0.19, 0.28], [end * 1.63, 0.75, z], '#f3d895')));
  for (const x of [-1.05, 1.05]) for (const side of [-1, 1]) {
    const arch = new THREE.Mesh(new THREE.RingGeometry(0.362, 0.428, 12, 1, 0, Math.PI), shapes.material('#4d676e'));
    arch.position.set(x, 0.33, side * 0.74);
    arch.rotation.y = side > 0 ? 0 : Math.PI;
    root.add(arch);
  }
  const wheels = [-1.05, 1.05].flatMap(x => [-0.82, 0.82].map(z => wheel(root, x, z, 0.33)));
  const beacons = police ? [-0.35, 0.35].map((z, i) => shapes.panel(root, [0.4, 0.17, 0.43], [-0.1, 1.65, z], i ? '#81a9bb' : '#d98c7c')) : [];
  // A bent bumper and a folded hood corner give a gentle visual cue on the two rescued cars.
  const dent = new THREE.Group(); dent.name = 'bent-hood'; root.add(dent);
  const crease = box(dent, [0.75, 0.047, 0.086], [1.23, 0.906, 0.1], '#976855');
  crease.rotation.y = 0.44;
  box(dent, [0.13, 0.3, 0.48], [1.638, 0.72, 0.32], '#75898b').rotation.x = -0.25;
  shapes.fuse(dent, 'paint');
  const hood = shapes.panel(dent, [0.72, 0.087, 0.83], [1.24, 0.947, 0.22], '#d88973', 0.013);
  hood.rotation.set(-0.11, -0.05, 0.28);
  panels.push(hood);
  dent.visible = false;
  const hit = shapes.hitbox(root, [3.6, 1.9, 2.05], [0, 0.8, 0]);
  return { root, hit,
    openDoors(amount: number, side?: number, rearOnly = false) { doors.forEach(door => { door.root.rotation.y = door.side * Math.max(0, Math.min(1, side !== undefined && door.side !== side || rearOnly && !door.rear ? 0 : amount)) * 1.15; }); },
    headlights(on: boolean) { lights.slice(2).forEach(light => { light.material = shapes.material(on ? '#fff8d6' : '#d7c5a1'); }); },
    pose(color: string, distance: number, time: number, hazard: boolean, damaged: boolean, frontGrounded = true) {
    panels.forEach(panel => { panel.material = shapes.material(police ? '#eee8d5' : color, 'paint'); });
    wheels.forEach((w, i) => { w.rotation.z = !frontGrounded && i >= 2 ? 0 : -distance / 0.33; });
    lights.forEach(light => { light.material = shapes.material(hazard && Math.sin(time * 5) > 0 ? '#ffe09b' : '#d7c5a1'); });
    beacons.forEach((light, i) => { light.material = shapes.material(Math.sin(time * 4 + i * Math.PI) > 0 ? '#f8c6a0' : i ? '#81a9bb' : '#d98c7c'); });
    dent.visible = damaged;
    bumper.rotation.x = damaged ? 0.19 : 0;
    bumper.rotation.y = damaged ? 0.058 : 0;
  } };
}
