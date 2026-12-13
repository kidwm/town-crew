import * as THREE from 'three';
import { addHead } from './resident.ts';
import type { Shapes } from './geometry.ts';

export function link(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  mesh.scale.y = a.distanceTo(b);
}
export function chassis(shapes: Shapes, color: string) {
  const { box, wheel } = shapes, root = new THREE.Group();
  const glass = new THREE.Group();
  shapes.panel(root, [5.5, 0.35, 1.9], [0, 0.78, 0], '#526c73');
  shapes.panel(root, [1.6, 1.65, 1.85], [1.85, 1.65, 0], color);
  shapes.panel(root, [1.73, 0.16, 2.02], [1.85, 2.53, 0], '#fff0d5');
  box(root, [0.067, 0.91, 1.73], [2.65, 1.95, 0], '#42606a');
  shapes.panel(glass, [0.055, 0.79, 1.61], [2.693, 1.95, 0], '#99ced6', 0.01, 'glass');
  for (const z of [-0.96, 0.96]) {
    box(root, [1.24, 0.91, 0.06], [1.86, 1.95, z * 0.98], '#42606a');
    shapes.panel(glass, [1.1, 0.8, 0.045], [1.86, 1.95, z * 1.014], '#8bbdcd', 0.008, 'glass');
    for (const x of [-1.9, 1.9]) shapes.fender(root, x, z * 1.14, 0.48, 0.41, '#49626d');
    box(root, [1.36, 0.39, 0.3], [-0.08, 0.65, z * 1.1], '#405b65');
    box(root, [1.28, 0.096, 0.31], [-0.08, 0.51, z * 1.12], '#b0c2bb');
    for (const x of [-0.53, 0.36]) box(root, [0.11, 0.37, 0.05], [x, 0.71, z * 1.25], '#829896');
    box(root, [1.6, 0.17, 0.045], [1.85, 1.25, z], '#fff0d5');
    box(root, [0.26, 0.07, 0.08], [1.3, 1.48, z], '#eee5cb');
    box(root, [0.24, 0.28, 0.17], [2.35, 1.95, z * 1.14], '#617a7e');
  }
  box(root, [0.14, 0.2, 2.0], [2.78, 0.96, 0], '#e7dec8');
  for (const z of [-0.63, 0.63]) box(root, [0.07, 0.22, 0.35], [2.7, 1.32, z], '#fff6c7');
  box(root, [0.06, 0.37, 0.75], [2.7, 1.22, 0], '#778e8b');
  shapes.fuse(root, 'paint');
  shapes.fuse(glass, 'glass');
  root.add(glass);
  shapes.contact(root, 5.5, 2.52);
  const lights = [-0.56, 0.56].map(z => shapes.panel(root, [0.47, 0.21, 0.48], [1.85, 2.73, z], '#dc8673'));
  const wheels = [-1.9, 1.9].flatMap(x => [-1.13, 1.13].map(z => wheel(root, x, z, 0.48)));
  const hit = shapes.hitbox(root, [5.8, 3, 2.7], [0, 1.35, 0]);
  return { root, hit, roll(distance: number) { wheels.forEach(w => { w.rotation.z = -distance / 0.48; }); }, beacon(time: number, on: boolean) {
    lights.forEach((light, i) => { light.material = shapes.material(on && Math.sin(time * 4 + i * Math.PI) > 0 ? '#ffe1a4' : '#d88d7b'); });
  } };
}
export function createAmbulance(shapes: Shapes) {
  const vehicle = chassis(shapes, '#f3ecd8'), { box } = shapes;
  vehicle.root.name = 'ambulance';
  // Open rear compartment: the stretcher enters through the doors, with no
  // solid box behind them. Side walls, roof and floor enclose the cabin.
  shapes.panel(vehicle.root, [3.55, 0.13, 1.98], [-0.72, 2.65, 0], '#f5eedc');
  box(vehicle.root, [3.55, 0.1, 1.98], [-0.72, 0.96, 0], '#afbfb3');
  box(vehicle.root, [0.12, 1.65, 1.98], [0.99, 1.81, 0], '#f5eedc');
  for (const z of [-0.94, 0.94]) box(vehicle.root, [3.55, 1.7, 0.1], [-0.72, 1.81, z], '#f5eedc');
  for (const z of [-1.01, 1.01]) {
    box(vehicle.root, [3.55, 0.35, 0.045], [-0.72, 1.32, z], '#85b4a3');
    box(vehicle.root, [0.85, 0.65, 0.05], [-1.4, 2.2, z], '#c0dcda');
    box(vehicle.root, [0.18, 0.6, 0.07], [0.2, 2.07, z], '#86b3a4');
    box(vehicle.root, [0.6, 0.18, 0.07], [0.2, 2.07, z], '#86b3a4');
  }
  const doors = [-1, 1].map(side => {
    const root = new THREE.Group(); root.position.set(-2.53, 1.12, side * 0.98); vehicle.root.add(root);
    box(root, [0.12, 1.55, 0.97], [0, 0.65, -side * 0.48], '#f3eddb');
    box(root, [0.14, 0.63, 0.69], [0, 0.97, -side * 0.5], '#b2d6d6');
    box(root, [0.15, 0.29, 0.96], [0, 0.16, -side * 0.48], '#85b4a3');
    return { root, side };
  });
  return { ...vehicle, open(amount: number) { doors.forEach(({ root, side }) => { root.rotation.y = -side * amount * 1.65; }); } };
}
export function createStretcher(shapes: Shapes) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  root.name = 'ambulance-stretcher';
  box(root, [1.85, 0.13, 0.82], [0, 0, 0], '#7b9691');
  shapes.panel(root, [1.75, 0.17, 0.74], [0, 0.14, 0], '#e4bb7c');
  shapes.panel(root, [0.4, 0.18, 0.67], [-0.65, 0.27, 0], '#fff1d8');
  for (const z of [-0.46, 0.46]) {
    box(root, [1.95, 0.055, 0.05], [0, 0.3, z], '#c7d8c9');
    for (const x of [-0.6, 0.6]) { box(root, [0.06, 0.52, 0.06], [x, -0.3, z], '#a3b9af'); cylinder(root, 0.11, 0.1, [x, -0.55, z], '#627a74').rotation.x = Math.PI / 2; }
  }
  const blanket = shapes.panel(root, [1.1, 0.2, 0.71], [0.13, 0.35, 0], '#8cb9ad');
  const edging = shapes.panel(blanket, [0.14, 0.21, 0.72], [-0.43, 0, 0], '#c9e1cb');
  edging.castShadow = false;
  const head = new THREE.Group(); root.add(head);
  head.position.set(-0.64, 0.48, 0); head.rotation.z = Math.PI / 2; head.rotation.x = -Math.PI / 2;
  addHead(shapes, head, 0, 0.22);
  const hit = shapes.hitbox(root, [2.3, 1.4, 1.35], [0, 0, 0]);
  return { root, hit, occupied(value: boolean) { blanket.visible = head.visible = value; } };
}
export function createPerson(shapes: Shapes, uniform = false) {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  const legs = [-0.11, 0.11].map(x => {
    const leg = box(root, [0.17, 0.39, 0.2], [x, 0.23, 0], '#627d7b');
    shapes.panel(leg, [0.19, 0.13, 0.27], [0, -0.16, 0.027], '#445966');
    return leg;
  });
  const cloth = uniform ? '#d3a968' : '#7faaa8';
  cylinder(root, 0.23, 0.55, [0, 0.72, 0], cloth, 12);
  const face = addHead(shapes, root, 1.15, 0.22, uniform ? 0 : 1);
  if (uniform) {
    cylinder(root, 0.235, 0.095, [0, 0.68, 0], '#f1e5ad', 12);
    shapes.oval(face.pivot, [0.267, 0.176, 0.267], [0, 0.153, 0], '#efd27d');
    cylinder(face.pivot, 0.3, 0.05, [0, 0.16, 0.025], '#efd27d', 14);
    box(face.pivot, [0.079, 0.092, 0.045], [0, 0.218, 0.249], '#fff0bb');
  }
  const [arm, otherArm] = [1, -1].map(side => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.27, 0.92, 0); root.add(pivot);
    shapes.oval(pivot, [0.088, 0.198, 0.094], [0, -0.119, 0], cloth);
    shapes.oval(pivot, [0.078, 0.094, 0.082], [0, -0.318, 0], '#edbc94');
    return pivot;
  });
  // Leg meshes are centred on the shin. Keep the hip end fixed as they swing.
  function step(angle: number) {
    legs.forEach((leg, i) => {
      const swing = i ? angle : -angle;
      leg.rotation.x = swing;
      leg.position.z = -0.195 * Math.sin(swing);
      leg.position.y = 0.23 + 0.195 * (1 - Math.cos(swing));
    });
  }
  return { root, arm, otherArm, legs, step, ...face };
}

/** The existing traffic officer, with the original uniform colours. */
export function createOfficer(shapes: Shapes) {
  const person = createPerson(shapes, true);
  person.root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.material === shapes.material('#d3a968')) o.material = shapes.material('#7195a4');
    else if (o.material === shapes.material('#efd27d')) o.material = shapes.material('#668b9d');
  });
  return person;
}
