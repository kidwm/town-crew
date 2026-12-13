import * as THREE from 'three';

/** Keep a single shadow map. The cool sky separates sunlit paint from shaded
 * sides, and a weak back light catches the bevels without washing out decals. */
export function addDaylight(scene: THREE.Scene, position: [number, number, number],
  bounds: { left: number; right: number; top: number; bottom: number; near?: number; far: number }) {
  const sky = new THREE.HemisphereLight('#fffcfa', '#afbed5', 1.92);
  const rim = new THREE.DirectionalLight('#bfebff', 0.6);
  rim.position.set(8, 4, -10);
  const sun = new THREE.DirectionalLight('#fff1db', 2.55);
  sun.position.set(...position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 1.8;
  sun.shadow.normalBias = 0.026;
  Object.assign(sun.shadow.camera, bounds);
  scene.add(sky, rim, sun);
  return sun;
}

/** The large, unbroken ground visible in portrait has a brighter working area.
 * Shade its existing top surface in world units to keep the colour fixed on resize. */
export function addGround(parent: THREE.Object3D, span: number, elevation: number, center: string,
  { depth = span, z = 0, edge = '#86bf93' } = {}) {
  const geometry = new THREE.PlaneGeometry(span, depth, 1, 48).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const tint = new THREE.Color(), near = new THREE.Color(center), far = new THREE.Color(edge);
  const colors: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const distance = Math.abs(z + positions.getZ(i));
    tint.lerpColors(near, far, THREE.MathUtils.smoothstep(distance, 3, 28));
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const surface = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }));
  surface.position.set(0, elevation, z);
  surface.receiveShadow = true;
  parent.add(surface);
}
