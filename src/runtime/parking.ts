import * as THREE from 'three';

// A ready marker can be one of several choices. Only the moving vehicle can
// finish. Direct drives can also snap from ready to working between frames.
type ParkingState = 'ready' | 'dragging' | 'aligned' | 'working' | 'parked' | undefined;

// House, fire and traffic enter a short working phase as soon as they snap.
export function directParking(active: boolean, action: string): ParkingState {
  if (!active || action === 'entering') return;
  if (action === 'working') return 'working';
  return action === 'dragging' ? 'dragging' : 'ready';
}

// One surface per stop. The opaque hull, wheels and quay still occlude the light.
// Corners run counterclockwise in the surface's local (x, -z) coordinates.
export function createParkingMarker(site: THREE.Object3D, name: string, corners: THREE.Vector2[], position: THREE.Vector3) {
  const bounds = new THREE.Box2().setFromPoints(corners).expandByScalar(0.55);
  const size = bounds.getSize(new THREE.Vector2()), centre = bounds.getCenter(new THREE.Vector2());
  const geometry = new THREE.PlaneGeometry(size.x, size.y).translate(centre.x, centre.y, 0);
  const uniforms = {
    corners: { value: corners }, pulse: { value: 0 }, aligned: { value: false }, fade: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms, defines: { CORNERS: corners.length },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 point;
      uniform vec2 corners[CORNERS];
      uniform bool aligned;
      uniform float pulse, fade;
      void main() {
        // Signed distance to the closest side of the convex stop. Fit whole
        // dashes to each side, so the bow and all four corners stay legible.
        float edge = -100., dash = 0.;
        for (int i = 0; i < CORNERS; i++) {
          vec2 a = corners[i], side = corners[(i+1) % CORNERS] - a;
          float len = length(side);
          vec2 along = side / len;
          float d = dot(point - a, vec2(along.y, -along.x));
          if (d > edge) {
            edge = d;
            float count = max(1., floor(len / .78 + .5));
            dash = abs(fract(dot(point - a, along) * count / len + .5) - .5);
          }
        }
        float pixel = max(fwidth(edge), .0001);
        float width = max(.07, pixel * 1.1);
        float ink = 1. - smoothstep(width - pixel * .5, width + pixel * .5, abs(edge));
        if (!aligned) ink *= 1. - smoothstep(.28, .37, dash);
        float halo = 1. - smoothstep(0., .48, abs(edge));
        float fill = 1. - smoothstep(-pixel, pixel, edge);
        vec3 light = aligned ? vec3(.10, 1., .52) : vec3(1., .70, .05);
        vec3 rim = aligned ? vec3(.015, .48, .22) : vec3(1., .36, .01);
        vec3 color = mix(light, rim, halo * halo * .82);
        color = mix(color, vec3(.8, 1., .88), max(0., pulse - 1.));
        float opacity = fill * (.52 + .16 * pulse) + halo * (.58 + .32 * pulse);
        gl_FragColor = vec4(mix(color, vec3(1., 1., .83), ink), fade * mix(min(opacity, .96), 1., ink));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.copy(position);
  mesh.visible = false;
  site.add(mesh);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let previous: ParkingState, finished = -Infinity;
  function update(time: number, state: ParkingState) {
    const parked = state === 'parked' || state === 'working';
    if (!parked) finished = -Infinity;
    else if (previous === 'dragging' || previous === 'aligned' || (previous === 'ready' && state === 'working')) finished = time;
    previous = state;
    const age = time - finished;
    mesh.visible = state !== undefined && (!parked || age < 0.42);
    if (!mesh.visible) return;
    const aligned = parked || state === 'aligned';
    const pulse = reduced?.matches ? 0.65 : 0.5 + 0.5 * Math.cos(2 * Math.PI * time / 2.4);
    uniforms.aligned.value = aligned;
    uniforms.pulse.value = !aligned ? pulse : parked && !reduced?.matches ? 1.45 : 1;
    uniforms.fade.value = parked ? 1 - THREE.MathUtils.smoothstep(age, 0.08, 0.42) : 1;
  }
  return { mesh, update };
}

export function createParkingBay(site: THREE.Object3D, name: string, length: number, depth: number, x: number, y: number, z: number) {
  const a = length / 2, b = depth / 2;
  return createParkingMarker(site, name, [
    new THREE.Vector2(-a, -b), new THREE.Vector2(a, -b), new THREE.Vector2(a, b), new THREE.Vector2(-a, b),
  ], new THREE.Vector3(x, y, z));
}

interface Point { x: number; y: number }

// Keep the destination fixed on short resumes. Extend only the demonstrated
// stroke back along the vehicle, never the hitbox or the required travel.
export function parkingGrip(from: Point, to: Point, minimum = 20): Point {
  const dx = from.x - to.x, dy = from.y - to.y, length = Math.hypot(dx, dy);
  if (length >= minimum || length < 1e-6) return from;
  return { x: to.x + dx * minimum / length, y: to.y + dy * minimum / length };
}
