import * as THREE from 'three';
import { createParkingBay, createParkingMarker } from '../../runtime/parking.ts';
import { ROAD_Z, SHIP_Z, stageIndex, type PortState } from './domain/port.ts';
import { cargoBoatOutline } from './vehicles.ts';

export function createPortParking(site: THREE.Group) {
  const hull = cargoBoatOutline().getPoints().slice(0, -1);
  // Lift the guide just enough to see its near edge over the raised quay.
  const berth = createParkingMarker(site, 'port-berth', hull.map(p => new THREE.Vector2(p.x * 1.16, p.y * 1.2)), new THREE.Vector3(0, -0.04, SHIP_Z));
  const bay = createParkingBay(site, 'port-parking', 6.6, 2.76, -0.55, 0.075, ROAD_Z);
  return (s: PortState, time: number) => {
    const state = s.action === 'dragging' ? s.elapsed > 0 ? 'aligned' : 'dragging' : 'ready';
    berth.update(time, s.phase === 'boat' ? state : s.phase === 'truck' ? 'parked' : undefined);
    bay.update(time, s.phase === 'truck' ? state : stageIndex(s) === 2 ? 'parked' : undefined);
  };
}
