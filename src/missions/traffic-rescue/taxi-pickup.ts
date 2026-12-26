import * as THREE from 'three';
import { createTaxi } from '../../runtime/taxi.ts';
import type { Shapes } from '../../runtime/geometry.ts';
import type { createPerson } from '../../runtime/emergency-models.ts';
import { REOPEN_ACTIONS, REOPEN_END, TAXI_STOP_AT, TAXI_OPEN_AT, TAXI_CLOSED_AT, smooth } from './domain/traffic.ts';

const laneZ = -4.7, stopX = 0;
const closeAt = TAXI_CLOSED_AT - 0.55;
const waitingZ = -6.4, thresholdZ = -5.92;
const seatOffset = { x: 0.62, y: 0.48, z: -0.22 };
const lerp = THREE.MathUtils.lerp;
export function createTaxiPickup(shapes: Shapes, camera: THREE.OrthographicCamera) {
  const taxi = createTaxi(shapes);
  const bearing = Math.atan2(camera.position.x, camera.position.z);
  // Measure the closed car along the screen's horizontal axis, excluding its hitbox.
  taxi.root.rotation.y = Math.PI - bearing;
  taxi.pose(0, 0, 0);
  taxi.root.updateMatrixWorld(true);
  const silhouette = new THREE.Box3();
  taxi.root.traverseVisible(mesh => {
    if (mesh instanceof THREE.Mesh && mesh.material.visible && mesh.material.opacity > 0) silhouette.expandByObject(mesh, true);
  });
  taxi.root.rotation.y = Math.PI;
  return {
    root: taxi.root,
    render(t: number, resident: ReturnType<typeof createPerson>) {
      taxi.root.visible = t >= REOPEN_ACTIONS && t < REOPEN_END;
      const arrival = THREE.MathUtils.clamp((t - REOPEN_ACTIONS) / (TAXI_STOP_AT - REOPEN_ACTIONS), 0, 1);
      const departure = THREE.MathUtils.clamp((t - TAXI_CLOSED_AT) / (REOPEN_END - TAXI_CLOSED_AT), 0, 1);
      const laneOffset = laneZ * Math.sin(bearing);
      const startX = (camera.right + laneOffset - silhouette.min.x) / Math.cos(bearing);
      const exitX = (camera.left + laneOffset - silhouette.max.x) / Math.cos(bearing);
      const x = stopX + (startX - stopX) * (1 - arrival) ** 2 + (exitX - stopX) * departure ** 2;
      taxi.root.position.set(x, 0, laneZ);
      const open = smooth((t - TAXI_STOP_AT) / (TAXI_OPEN_AT - TAXI_STOP_AT)) * (1 - smooth((t - closeAt) / (TAXI_CLOSED_AT - closeAt)));
      taxi.pose(-x, t, open);

      // Approach from behind the open door, then step through it into the rear seat.
      const walk = smooth((t - TAXI_OPEN_AT) / 1.1), board = smooth((t - 13.6) / 0.85);
      const doorX = stopX - taxi.doorHandle.x * taxi.root.scale.x;
      const passengerX = lerp(3, doorX, walk), passengerZ = lerp(waitingZ, thresholdZ, walk);
      resident.root.visible = t < REOPEN_END;
      resident.root.position.set(lerp(passengerX, x + seatOffset.x, board), lerp(0.1, seatOffset.y, board),
        lerp(passengerZ, laneZ + seatOffset.z, board));
      const hail = smooth((t - 6.6) / 0.6) * (1 - smooth((t - 11.8) / 0.65));
      resident.root.rotation.y = lerp(hail * 0.9 - walk * 0.95, -Math.PI / 2, board);
      resident.arm.rotation.z = -0.2 + hail * (2.65 + 0.24 * Math.sin(t * 7));
      resident.root.scale.y = 1 - 0.24 * board;
      resident.legs.forEach((leg, i) => {
        leg.rotation.x = Math.sin(walk * 4 * Math.PI + i * Math.PI) * 0.46 - 0.95 * board;
      });
    },
  };
}
