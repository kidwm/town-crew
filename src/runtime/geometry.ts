import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { releaseAll } from './cleanup.ts';

const roughness = { matte: 0.85, paint: 0.55, glass: 0.29, rubber: 0.94 };
type Finish = keyof typeof roughness;

export function createShapes() {
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const material = (color: string, finish: Finish = 'matte') => {
    const key = `${finish}:${color}`;
    if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: roughness[finish] }));
    return materials.get(key)!;
  };
  // Keep the faces of sheet metal flat even on thin lids, visors and flanges.
  const panel = (parent: THREE.Object3D, size: number[], xyz: number[], color: string, bevel = 0.038, finish: Finish = 'paint') => {
    const radius = Math.min(bevel, Math.min(...size) * 0.22);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 1, radius), material(color, finish));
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
  // Bake a rigid collection of solid-colour parts before attaching moving joints,
  // transparent panes, lights or hit targets. Preserve the parent as the animation pivot.
  const fuse = (parent: THREE.Group, finish: Finish = 'matte') => {
    const vertices: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
    const v = new THREE.Vector3(), normal = new THREE.Matrix3();
    for (const mesh of parent.children) {
      if (!(mesh instanceof THREE.Mesh) || mesh.children.length || !(mesh.material instanceof THREE.MeshStandardMaterial)
          || mesh.material.transparent || mesh.material.vertexColors || !mesh.visible) throw new Error('Expected static opaque parts');
      mesh.updateMatrix();
      normal.getNormalMatrix(mesh.matrix);
      const { position, normal: n } = mesh.geometry.attributes;
      const offset = vertices.length / 3, index = mesh.geometry.index;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix).toArray(vertices, vertices.length);
        v.fromBufferAttribute(n, i).applyNormalMatrix(normal).toArray(normals, normals.length);
        mesh.material.color.toArray(colors, colors.length);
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
  const box = (parent: THREE.Object3D, size: number[], xyz: number[], color: string) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material(color));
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
  return { material, box, panel, oval, fuse, cylinder, hitbox, wheel, disposeMaterials() {
    wheelGeometry.clear();
    const owned = Array.from(materials.values()); materials.clear();
    releaseAll(owned.map(value => () => value.dispose()));
  } };
}
export type Shapes = ReturnType<typeof createShapes>;
