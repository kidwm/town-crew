import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { releaseAll } from './cleanup.ts';

const roughness = { matte: 0.85, paint: 0.43, glass: 0.23, rubber: 0.94 };
type Finish = keyof typeof roughness;

// A soft sky reflection baked into the pane. Keep the bottom darker and offset
// the highlight towards one corner. No reflection pass or texture per window.
function shadeGlass(geometry: THREE.BufferGeometry, [w, h, d]: number[]) {
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const side = w > d ? p.getX(i) / w : p.getZ(i) / d;
    const t = 0.5 + 0.82 * p.getY(i) / h - 0.18 * side;
    colors.set([0.31 + 1.05 * t, 0.49 + 0.84 * t, 0.65 + 0.66 * t], 3 * i);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export function createShapes() {
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const material = (color: string, finish: Finish = 'matte') => {
    const key = `${finish}:${color}`;
    if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: roughness[finish], vertexColors: finish === 'glass' }));
    return materials.get(key)!;
  };
  // Keep the faces of sheet metal flat even on thin lids, visors and flanges.
  const panel = (parent: THREE.Object3D, size: number[], xyz: number[], color: string, bevel = 0.038, finish: Finish = 'paint') => {
    const radius = Math.min(bevel, Math.min(...size) * 0.22);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 1, radius), material(color, finish));
    if (finish === 'glass') shadeGlass(mesh.geometry, size);
    mesh.position.set(xyz[0], xyz[1], xyz[2]);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const oval = (parent: THREE.Object3D, radii: number[], xyz: number[], color: string) => {
    const small = Math.max(...radii) < 0.22;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, small ? 8 : 10, small ? 5 : 7), material(color));
    mesh.scale.set(radii[0], radii[1], radii[2]);
    mesh.position.set(xyz[0], xyz[1], xyz[2]);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  // Bake opaque parts and their vertex tints before attaching moving joints,
  // transparent panes, lights or hit targets. Preserve the parent as the animation pivot.
  const fuse = (parent: THREE.Group, finish: Finish = 'matte') => {
    const vertices: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
    const v = new THREE.Vector3(), normal = new THREE.Matrix3();
    for (const mesh of parent.children) {
      if (!(mesh instanceof THREE.Mesh) || mesh.children.length || !(mesh.material instanceof THREE.MeshStandardMaterial)
          || mesh.material.transparent || (mesh.material.vertexColors && mesh.geometry.attributes.color?.itemSize !== 3)
          || !mesh.visible) throw new Error('Expected static opaque parts');
      mesh.updateMatrix();
      normal.getNormalMatrix(mesh.matrix);
      const { position, normal: n, color } = mesh.geometry.attributes;
      const tint = mesh.material.color;
      const offset = vertices.length / 3, index = mesh.geometry.index;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix).toArray(vertices, vertices.length);
        v.fromBufferAttribute(n, i).applyNormalMatrix(normal).toArray(normals, normals.length);
        if (mesh.material.vertexColors && color) {
          colors.push(tint.r * color.getX(i), tint.g * color.getY(i), tint.b * color.getZ(i));
        } else tint.toArray(colors, colors.length);
      }
      for (let i = 0; i < (index?.count ?? position.count); i++) indices.push(offset + (index ? index.getX(i) : i));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const key = 'vertex:' + finish;
    if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: roughness[finish] }));
    const solid = new THREE.Mesh(geometry, materials.get(key)!);
    solid.castShadow = solid.receiveShadow = true;
    parent.clear().add(solid);
    return solid;
  };
  const box = (parent: THREE.Object3D, size: number[], xyz: number[], color: string, finish: Finish = 'matte') => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material(color, finish));
    if (finish === 'glass') shadeGlass(mesh.geometry, size);
    mesh.position.set(xyz[0], xyz[1], xyz[2]);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const cylinder = (parent: THREE.Object3D, radius: number, height: number, xyz: number[], color: string, segments = 16) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), material(color));
    mesh.position.set(xyz[0], xyz[1], xyz[2]);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const hitbox = (parent: THREE.Object3D, size: number[], xyz: number[]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    mesh.position.set(xyz[0], xyz[1], xyz[2]);
    parent.add(mesh);
    return mesh;
  };
  // One fading footprint per grounded chassis, never on a rolling wheel or a
  // lifting joint. The scene owns the shared buffer and material like the wheels.
  let footprint: THREE.Mesh | undefined;
  const contact = (parent: THREE.Object3D, length: number, width: number, x = 0) => {
    if (!footprint) {
      const disk = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
      const colors = new THREE.Float32BufferAttribute(new Float32Array(disk.attributes.position.count * 4), 4);
      for (let i = 0; i < colors.count; i++) colors.setXYZW(i, 1, 1, 1, i === 0 ? 0.48 : 0);
      disk.setAttribute('color', colors);
      footprint = new THREE.Mesh(disk, new THREE.MeshBasicMaterial({
        color: '#162e46', vertexColors: true, transparent: true, depthWrite: false,
      }));
      footprint.name = 'chassis-contact';
    }
    const shade = footprint.clone();
    shade.raycast = () => {};
    shade.position.set(x, 0.018, 0);
    shade.scale.set(length, 1, width);
    parent.add(shade);
  };
  // Moulded mudguard. Follow the tyre with a small gap and a flat crown.
  // The arch belongs to the chassis and never rotates with the wheel.
  const fender = (parent: THREE.Object3D, x: number, z: number, radius: number, depth: number, color: string) => {
    const r = radius + 0.047;
    const half = r + 0.039; // Allow adjacent guards on axles 1.1 units apart.
    const outline = new THREE.Shape();
    outline.moveTo(-half, 0.015);
    outline.lineTo(-half, r * 0.44);
    outline.lineTo(-r * 0.66, r + 0.077);
    outline.lineTo(r * 0.66, r + 0.077);
    outline.lineTo(half, r * 0.44);
    outline.lineTo(half, 0.015);
    for (let i = 0; i <= 10; i++) {
      const angle = Math.PI * i / 10;
      outline.lineTo(r * Math.cos(angle), r * Math.sin(angle));
    }
    outline.closePath();
    const guard = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false }), material(color, 'paint'));
    guard.position.set(x, radius, z - depth / 2);
    guard.castShadow = guard.receiveShadow = true;
    parent.add(guard);
    return guard;
  };
  // Wheel meshes of the same size share buffers within this scene. Each pivot
  // retains its own transform, including the free wheels on a towed car.
  const wheelGeometry = new Map<number, THREE.Mesh>();
  const wheel = (parent: THREE.Object3D, x: number, z: number, radius = 0.48) => {
    const group = new THREE.Group();
    group.name = `wheel-${x}-${z}`;
    group.position.set(x, radius, z);
    parent.add(group);
    const existing = wheelGeometry.get(radius);
    if (existing) {
      group.add(existing.clone());
      return group;
    }
    const profile = [[0.48, -0.157], [0.88, -0.157], [1, -0.106], [1, 0.106], [0.88, 0.157], [0.48, 0.157]];
    const tire = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r * radius, h)), 20);
    group.add(new THREE.Mesh(tire.rotateX(Math.PI / 2), material('#2e3c48', 'rubber')));
    cylinder(group, radius * 0.54, 0.326, [0, 0, 0], '#f3e8cd').rotation.x = Math.PI / 2;
    cylinder(group, radius * 0.44, 0.34, [0, 0, 0], '#849ba2').rotation.x = Math.PI / 2;
    cylinder(group, radius * 0.23, 0.366, [0, 0, 0], '#f6b45c', 12).rotation.x = Math.PI / 2;
    // The eccentric plug still shows wheel rotation at phone scale.
    cylinder(group, radius * 0.075, 0.35, [0, radius * 0.35, 0], '#344958', 6).rotation.x = Math.PI / 2;
    wheelGeometry.set(radius, fuse(group, 'rubber'));
    return group;
  };
  return { material, box, panel, oval, fuse, cylinder, hitbox, wheel, fender, contact, disposeMaterials() {
    footprint = undefined;
    wheelGeometry.clear();
    const owned = Array.from(materials.values()); materials.clear();
    releaseAll(owned.map(value => () => value.dispose()));
  } };
}
export type Shapes = ReturnType<typeof createShapes>;
