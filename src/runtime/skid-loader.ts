import * as THREE from 'three';
import type { Shapes } from './geometry.ts';
import { link } from './emergency-models.ts';

/** Common skid steer with hydraulic arms. The farm mounts its own grab on the level tool frame. */
export function createLoader(shapes: Shapes, tool: 'bucket' | 'grab' = 'bucket') {
  const root = new THREE.Group(), { box, cylinder } = shapes;
  root.name = tool === 'bucket' ? 'mountain-skid-loader' : 'farm-bale-loader';
  shapes.contact(root, 2.48, 2.1, -0.09);
  shapes.panel(root, [2.35, 0.52, 1.45], [-0.12, 0.72, 0], '#cd913e');
  shapes.panel(root, [0.55, 1.08, 1.42], [-1, 1.25, 0], '#e4a54c');
  box(root, [0.08, 0.72, 1.12], [-1.3, 1.25, 0], '#475452');
  for (const z of [-0.4, 0, 0.4]) box(root, [0.1, 0.38, 0.08], [-1.35, 1.2, z], '#687269');
  shapes.panel(root, [1.24, 1.22, 1.17], [-0.18, 1.52, 0], '#425757');
  shapes.panel(root, [1.44, 0.14, 1.37], [-0.18, 2.2, 0], '#edbd6a');
  box(root, [0.045, 0.85, 0.96], [0.46, 1.58, 0], '#acd3d2', 'glass');
  for (const z of [-0.6, 0.6]) {
    box(root, [1.03, 0.86, 0.035], [-0.18, 1.59, z], '#a6c8c4', 'glass');
    for (const x of [-0.59, -0.27, 0.05, 0.36]) box(root, [0.04, 0.92, 0.045], [x, 1.6, z * 1.02], '#425757');
    box(root, [1.12, 0.04, 0.045], [-0.15, 1.59, z * 1.02], '#425757');
    box(root, [0.55, 0.1, 0.19], [0.55, 0.9, z], '#777e6c');
  }
  const wheels = [-0.78, 0.72].flatMap(x => [-0.87, 0.87].map(z => {
    const wheel = shapes.wheel(root, x, z, 0.49);
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const tread = box(wheel, [0.15, 0.08, 0.38], [Math.sin(angle) * 0.48, Math.cos(angle) * 0.48, 0], '#39423e'); tread.rotation.z = -angle;
    }
    return wheel;
  }));
  const boom = new THREE.Group(); boom.position.set(-0.85, 1.55, 0); root.add(boom);
  for (const z of [-0.74, 0.74]) {
    shapes.panel(boom, [2.4, 0.2, 0.16], [1.2, 0, z], '#e4a54c');
    cylinder(boom, 0.13, 0.2, [0, 0, z], '#f2cd82', 12).rotation.x = Math.PI / 2;
  }
  const bucket = new THREE.Group(); bucket.name = 'loader-bucket'; bucket.position.x = 2.4; boom.add(bucket);
  if (tool === 'bucket') {
    box(bucket, [1.15, 0.09, 1.82], [0.38, 0, 0], '#cf9b52');
    box(bucket, [0.14, 0.66, 1.82], [-0.14, 0.3, 0], '#e2ae5c');
    const cheek = new THREE.Shape(); cheek.moveTo(-0.2, -0.03); cheek.lineTo(0.98, -0.03); cheek.lineTo(0.98, 0.1); cheek.lineTo(-0.2, 0.65); cheek.closePath();
    const geometry = new THREE.ExtrudeGeometry(cheek, { depth: 0.1, bevelEnabled: false });
    for (const z of [-0.91, 0.81]) { const side = new THREE.Mesh(geometry, shapes.material('#e5b567')); side.position.z = z; side.castShadow = side.receiveShadow = true; bucket.add(side); }
    box(bucket, [0.13, 0.1, 1.92], [0.94, 0.02, 0], '#e2dfbd');
  } else bucket.name = 'bale-grab';
  const lip = new THREE.Object3D(); lip.position.set(0.98, 0.08, 0); bucket.add(lip);
  const load = tool === 'bucket' ? new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), shapes.material('#bb9870')) : undefined;
  if (load) { load.position.set(0.3, 0.23, 0); bucket.add(load); }
  const pistons = [-0.74, 0.74].map(z => ({ z, mesh: cylinder(root, 0.065, 1, [0, 0, z], '#dae0cb', 10) }));
  const hit = shapes.hitbox(root, [4.05, 3.25, 2.2], [0.4, 1.5, 0]);
  return { root, bucket, lip, hit, pose(lift: number, tilt: number, fill: number, travel: number) {
    const angle = -0.48 + 1.28 * lift; boom.rotation.z = angle; bucket.rotation.z = tilt - angle;
    if (load) { load.visible = fill > 0.001; load.scale.set(0.9, 0.48 * fill, 1.02); }
    pistons.forEach(({ z, mesh }) => link(mesh, new THREE.Vector3(-0.45, 0.95, z), new THREE.Vector3(-0.85 + Math.cos(angle) * 1.7, 1.55 + Math.sin(angle) * 1.7, z)));
    wheels.forEach(w => { w.rotation.z = -travel / 0.49; });
  } };
}
