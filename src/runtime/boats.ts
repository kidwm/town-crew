import * as THREE from 'three';
import type { Shapes } from './geometry.ts';

export const SHIP_COLORS = ['#77a9b2', '#89ac91', '#c8937f', '#859eaf'];
export function cargoBoatOutline() {
  const outline = new THREE.Shape(); outline.moveTo(-3.8, -1.6); outline.lineTo(2.6, -1.6);
  outline.lineTo(4.3, 0); outline.lineTo(2.6, 1.6); outline.lineTo(-3.8, 1.6); outline.closePath();
  return outline;
}
export function createCoastalBoat(shapes: Shapes, cabin: 'aft' | 'bow' | 'none' = 'aft') {
  const root = new THREE.Group(); root.name = 'port-cargo-boat';
  const outline = cargoBoatOutline();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.65, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.14, bevelSegments: 1, steps: 1 }), shapes.material(SHIP_COLORS[0]));
  hull.rotation.x = -Math.PI / 2; hull.position.y = -0.18; hull.castShadow = hull.receiveShadow = true; root.add(hull);
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(outline), shapes.material('#e4d5b3')); deck.rotation.x = -Math.PI / 2; deck.position.y = 0.6; deck.receiveShadow = true; root.add(deck);
  for (const z of [-1.55, 1.55]) {
    shapes.panel(root, [6.3, 0.22, 0.12], [-0.55, 0.72, z], '#f0e5c8');
    for (const x of [-3.5, -1.5, 0.5, 2.5]) shapes.cylinder(root, 0.065, 0.43, [x, 0.9, z], '#e5d8b9', 6);
  }
  const house = new THREE.Group();
  if (cabin !== 'none') {
    root.add(house);
    if (cabin === 'bow') { house.scale.x = -1; house.position.x = -1.15; }
    shapes.box(house, [1.75, 1.35, 2.3], [-2.75, 1.28, 0], '#f1e3c3');
    shapes.panel(house, [2.11, 0.173, 2.59], [-2.69, 2.06, 0], '#cc8261');
    shapes.box(house, [2.03, 0.066, 2.51], [-2.7, 1.946, 0], '#986448');
    for (const z of [-1.17, 1.17]) shapes.box(house, [1.25, 0.64, 0.035], [-2.75, 1.48, z], '#a7cecf', 'glass');
    shapes.box(house, [0.035, 0.64, 1.65], [-1.86, 1.48, 0], '#a7cecf', 'glass');
    shapes.cylinder(house, 0.15, 1.3, [-3.1, 2.5, 0], '#748b83', 8);
    shapes.box(house, [0.58, 0.32, 0.04], [-2.79, 3.05, 0], '#e6bc66');
    for (const z of [-1.18, 1.18]) shapes.box(house, [0.075, 0.65, 0.056], [-2.71, 1.48, z], '#fff1ce');
    shapes.fuse(house, 'paint');
  }
  for (const x of [-3.2, 0, 2.4]) {
    const fender = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.085, 6, 12), shapes.material('#536c6b'));
    fender.position.set(x, 0.3, 1.73); root.add(fender);
  }
  const hit = shapes.hitbox(root, [8.3, 2.5, 3.5], [0.2, 0.8, 0]);
  return { root, hit, hull, color(index: number) { hull.material = shapes.material(SHIP_COLORS[index]); } };
}

export function waterStroke(site: THREE.Group, length: number) {
  const stroke = new THREE.Mesh(new THREE.BoxGeometry(length, 0.008, 0.045), new THREE.MeshBasicMaterial({ color: '#e0eee2', transparent: true, opacity: 0, depthWrite: false }));
  site.add(stroke); return stroke;
}
