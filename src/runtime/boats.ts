import * as THREE from 'three';
import type { Shapes } from './geometry.ts';

export const SHIP_COLORS = ['#77a9b2', '#89ac91', '#c8937f', '#859eaf'];
export function cargoBoatOutline() {
  const outline = new THREE.Shape(); outline.moveTo(-3.8, -1.6); outline.lineTo(2.6, -1.6);
  outline.lineTo(4.3, 0); outline.lineTo(2.6, 1.6); outline.lineTo(-3.8, 1.6); outline.closePath();
  return outline;
}
// Keep the five-point berth and hit regions stable. The physical bow has
// shoulders and a short rounded stem, with a softly clipped stern.
function coastalOutline() {
  const path = new THREE.Shape();
  path.moveTo(-3.8, -1.22);
  path.quadraticCurveTo(-3.8, -1.6, -3.39, -1.6);
  path.lineTo(2.1, -1.6);
  path.bezierCurveTo(3.04, -1.57, 4.3, -0.46, 4.3, 0);
  path.bezierCurveTo(4.3, 0.46, 3.04, 1.57, 2.1, 1.6);
  path.lineTo(-3.39, 1.6);
  path.quadraticCurveTo(-3.8, 1.6, -3.8, 1.22);
  path.closePath();
  return path;
}

export function createCoastalBoat(shapes: Shapes, cabin: 'aft' | 'bow' | 'none' = 'aft') {
  const root = new THREE.Group(); root.name = 'port-cargo-boat';
  const outline = coastalOutline();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.65, curveSegments: 5, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.14, bevelSegments: 1, steps: 1 }), shapes.material(SHIP_COLORS[0]));
  hull.rotation.x = -Math.PI / 2; hull.position.y = -0.18; hull.castShadow = hull.receiveShadow = true; root.add(hull);
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(outline), shapes.material('#e4d5b3')); deck.rotation.x = -Math.PI / 2; deck.position.y = 0.6; deck.receiveShadow = true; root.add(deck);
  const fittings = new THREE.Group(); root.add(fittings);
  const { box, cylinder } = shapes;
  for (const [y, depth, color] of [[-0.09, 0.166, '#345765'], [0.37, 0.08, '#ffedc4']] as const) {
    const stripe = new THREE.Mesh(new THREE.ExtrudeGeometry(outline,
      { depth, bevelThickness: 0.014, bevelSize: 0.159, bevelSegments: 1, curveSegments: 5 }), shapes.material(color));
    stripe.rotation.x = -Math.PI / 2; stripe.position.y = y; fittings.add(stripe);
  }
  // Follow the sheer line around the bow, leaving the loading deck clear.
  const rail = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.1, 0.708, -1.54), new THREE.Vector3(3.23, 0.708, -1.14),
    new THREE.Vector3(4.21, 0.708, 0), new THREE.Vector3(3.23, 0.708, 1.14), new THREE.Vector3(2.1, 0.708, 1.54),
  ]);
  fittings.add(new THREE.Mesh(new THREE.TubeGeometry(rail, 18, 0.092, 6), shapes.material('#f4e4c0')));
  for (const z of [-1.55, 1.55]) {
    box(fittings, [5.88, 0.072, 0.077], [-0.61, 1.099, z], '#b19e76');
    shapes.panel(fittings, [5.86, 0.22, 0.12], [-0.745, 0.72, z], '#f0e5c8');
    for (const x of [-3.5, -1.5, 0.5, 2.28]) shapes.cylinder(fittings, 0.065, 0.43, [x, 0.9, z], '#e5d8b9', 6);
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
    for (const side of [-1, 1]) {
      box(house, [0.083, 0.69, 0.064], [-1.839, 1.47, side * 0.317], '#fff1ce');
      box(house, [1.57, 0.102, 0.085], [-2.745, 1.089, side * 1.169], '#66888d');
      box(house, [1.79, 0.089, 0.08], [-2.711, 2.178, side * 1.096], '#f2d19a');
    }
    shapes.fuse(house, 'paint');
  }
  for (const x of [-3.2, 0, 2.4]) {
    const fender = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.085, 6, 12), shapes.material('#536c6b'));
    fender.position.set(x, 0.3, 1.73); fittings.add(fender);
    cylinder(fittings, 0.042, 0.584, [x, 0.819, 1.64], '#b59061', 7).rotation.x = -0.31;
  }
  for (const r of [0.132, 0.234, 0.333]) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(r, 0.047, 5, 14), shapes.material('#be8d50'));
    coil.rotation.x = Math.PI / 2;
    coil.position.set(cabin === 'bow' ? -3.16 : 3.21, 0.644, 0);
    fittings.add(coil);
  }
  shapes.fuse(fittings).name = 'deck-fittings';
  const hit = shapes.hitbox(root, [8.3, 2.5, 3.5], [0.2, 0.8, 0]);
  return { root, hit, hull, color(index: number) { hull.material = shapes.material(SHIP_COLORS[index]); } };
}

export function waterStroke(site: THREE.Group, length: number) {
  const stroke = new THREE.Mesh(new THREE.BoxGeometry(length, 0.008, 0.045), new THREE.MeshBasicMaterial({ color: '#e0eee2', transparent: true, opacity: 0, depthWrite: false }));
  site.add(stroke); return stroke;
}
