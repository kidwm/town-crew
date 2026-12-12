import * as THREE from 'three';
import { HOOK_GRIP_HEIGHT, type ScreenPoint } from './crane-control.ts';

const clamp = THREE.MathUtils.clamp;

/** Project the offset grip onto a moving plane. Share downward travel between
 * boom reach and cable length. At the depth limit keep paying out cable along
 * the same camera ray, so the hook doesn't stall above the target. */
export function craneDragPoint(camera: THREE.OrthographicCamera, canvas: HTMLCanvasElement,
  grip: ScreenPoint, down: number, mirrored: boolean, height: number, maxDrop: number, minZ: number, maxZ: number) {
  const r = canvas.getBoundingClientRect();
  camera.updateMatrixWorld();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(grip.x / r.width * 2 - 1, 1 - grip.y / r.height * 2), camera);
  const { origin, direction } = ray.ray;
  const units = (camera.top - camera.bottom) / r.height;
  const drop = clamp(down * units * 0.6, 0, maxDrop);
  const y = height + HOOK_GRIP_HEIGHT;
  const z = clamp(origin.z + direction.z * (y - drop - origin.y) / direction.y, minZ, maxZ);
  const point = ray.ray.at((z - origin.z) / direction.z, new THREE.Vector3());
  return { x: mirrored ? -point.x : point.x, z, drop: clamp(y - point.y, 0, maxDrop) };
}

interface HookPosition { x: number; z: number }
interface FollowFrame {
  round: object;
  time: number;
  position: HookPosition;
  dragging: boolean;
  cableDrop?: number;
  alignment?: number;
}

/** Input can deliver several moves and a hit in one frame. Start alignment
 * at the last rendered position. After reload the saved action owns the pose. */
export function createCraneFollow(grip: THREE.Object3D) {
  let round: object | undefined, visible: HookPosition | undefined;
  let pressedAt = -Infinity, extension = 0, drop = 0;
  return (frame: FollowFrame) => {
    if (round !== frame.round) {
      round = frame.round;
      visible = undefined;
      pressedAt = -Infinity;
      drop = extension = 0;
    }
    if (frame.alignment === undefined) visible = frame.position;
    if (frame.dragging) {
      pressedAt = frame.time;
      // A new press during recovery should catch the cable at its current length.
      extension = frame.cableDrop ?? drop;
    }
    const progress = frame.alignment ?? (frame.time - pressedAt) / 0.22;
    const remaining = pressedAt === -Infinity ? 0 : 1 - THREE.MathUtils.smoothstep(progress, 0, 1);
    if (!remaining) pressedAt = -Infinity;
    drop = extension * remaining;
    grip.scale.setScalar(1 + 0.15 * remaining);
    return { from: visible ?? frame.position, drop };
  };
}
