import * as THREE from 'three';
import type { Shapes } from '../../runtime/geometry.ts';
import { familyHome } from './domain/arrival.ts';
import { PARTS, ROOF_COLORS } from './domain/house.ts';
import type { HouseState } from './domain/house.ts';
import { HOUSE_PALETTES, ROOF_TYPES } from './domain/round.ts';

/** The original six house pieces, with coordinated roof/window and palette variants. */
export function createHouseParts(shapes: Shapes, parent: THREE.Group) {
  const { box, cylinder, material } = shapes;
  const windows: THREE.Mesh[] = [], windowGroups: THREE.Group[] = [], crossbars: THREE.Mesh[] = [];
  const tinted: { mesh: THREE.Mesh; role: keyof typeof HOUSE_PALETTES[0] }[] = [];
  const roofs: { group: THREE.Group; kind: string }[] = [], roofMeshes: THREE.Mesh[] = [];
  const seams: THREE.Mesh[] = [];
  function roofDetail(group: THREE.Group, kind: string) {
    const trim = new THREE.Group();
    if (kind === 'flat') {
      box(trim, [2.58, 0.09, 1.7], [0, 0.244, 0], '#688986');
      for (const x of [-0.62, 0.62]) box(trim, [1.1, 0.08, 1.49], [x, 0.312, 0], '#8dbec3', 'glass');
      for (const z of [-1.87, 1.87]) box(trim, [4.7, 0.045, 0.2], [0, 0.405, z], '#ffebbd');
    } else {
      // Lay the seams along the pitch. The roof piece still lifts as one part.
      const ribs = new THREE.Group();
      const gable = kind === 'gable';
      const pitch = gable ? Math.atan2(1.2, 2.35) : Math.atan2(0.85, 4.7);
      const width = gable ? 2.7 : 4.84;
      for (const dir of gable ? [-1, 1] : [-1]) {
        const angle = -dir * pitch;
        const x = gable ? dir * 1.18 : 0, y = gable ? 0.59 : 0.73;
        for (const z of [-2.025, 2.025]) {
          box(trim, [width, 0.13, 0.074], [x, y, z], '#ffe5bd').rotation.z = angle;
        }
        for (let j = 1; j < (gable ? 4 : 6); j++) {
          const u = width * (j / (gable ? 4 : 6) - 0.5);
          box(ribs, [0.08, 0.053, 3.999], [x + u * Math.cos(angle), y + 0.062 + u * Math.sin(angle), 0], '#a45941').rotation.z = angle;
        }
      }
      if (gable) {
        box(ribs, [0.16, 0.108, 4.04], [0, 1.218, 0], '#b5674e');
        for (const z of [-1.969, 1.969]) {
          cylinder(trim, 0.313, 0.067, [0, 0.463, z], '#ffebc9', 16).rotation.x = Math.PI / 2;
          cylinder(trim, 0.216, 0.091, [0, 0.463, z], '#76999d', 16).rotation.x = Math.PI / 2;
        }
      }
      const seam = shapes.fuse(ribs);
      seam.name = 'roof-seams-' + kind;
      seams.push(seam);
      group.add(ribs);
    }
    shapes.fuse(trim).name = 'roof-trim-' + kind;
    group.add(trim);
  }
  const ghostMaterial = new THREE.MeshBasicMaterial({ color: '#fff2bd', transparent: true, opacity: 0.23, depthWrite: false });
  function part(index: number, ghost = false) {
    const root = new THREE.Group(); root.name = `house-part-${index}${ghost ? '-ghost' : ''}`;
    const definition = PARTS[index];
    const paint = (parent: THREE.Object3D, size: number[], xyz: number[], role: keyof typeof HOUSE_PALETTES[0]) => {
      const mesh = box(parent, size, xyz, HOUSE_PALETTES[0][role]);
      if (!ghost) tinted.push({ mesh, role });
      return mesh;
    };
    function window(x: number, z: number, yaw: number, side = false) {
      const group = new THREE.Group(); group.position.set(x, 1.15, z); group.rotation.y = yaw; root.add(group);
      const width = side ? 0.85 : 0.98;
      paint(group, [width, 1.06, 0.12], [0, 0, 0.1], 'trim');
      const glass = box(group, [width - 0.21, 0.86, 0.14], [0, 0, 0.15], '#91b9ba', 'glass');
      if (!ghost) {
        windows.push(glass);
        const reveal = new THREE.Group(); group.add(reveal);
        for (const dir of [-1, 1]) box(reveal, [0.087, 1.06, 0.21], [dir * (width / 2 - 0.047), 0, 0.16], '#ffebc6');
        box(reveal, [width + 0.16, 0.092, 0.33], [0, 0.52, 0.19], '#fae6bf');
        box(reveal, [width, 0.056, 0.107], [0, 0.451, 0.221], '#b28d66');
        shapes.fuse(reveal);
        paint(group, [width + 0.11, 0.09, 0.32], [0, -0.51, 0.17], 'trim');
      }
      if (!side) paint(group, [0.045, 0.88, 0.17], [0, 0, 0.2], 'trim');
      const bar = paint(group, [width - 0.19, 0.05, 0.17], [0, 0, 0.2], 'trim');
      crossbars.push(bar); windowGroups.push(group);
    }
    const front = definition.kind === 'front';
    if (definition.kind === 'front' || definition.kind === 'back') {
      const z = front ? 1.6 : -1.6, x = front ? -2 : 2, wall = index >= 3 ? 'upper' : 'lower';
      paint(root, [4.2, 2, 0.18], [0, 1, z], wall);
      paint(root, [0.18, 2, 3.2], [x, 1, 0], wall);
      paint(root, [4.3, 0.1, 0.25], [0, 1.96, z], 'trim');
      paint(root, [0.25, 0.1, 3.25], [x, 1.96, 0], 'trim');
      for (const wx of [-1.1, 1.1]) {
        if (index === 0 && wx < 0) {
          paint(root, [0.95, 1.66, 0.11], [wx, 0.84, z + 0.1], 'trim');
          paint(root, [0.75, 1.5, 0.13], [wx, 0.77, z + 0.17], 'door');
          if (!ghost) {
            for (const side of [-1, 1]) paint(root, [0.09, 1.69, 0.19], [wx + side * 0.43, 0.85, z + 0.19], 'trim');
            paint(root, [1.12, 0.11, 0.42], [wx, 1.7, z + 0.24], 'trim');
          }
          cylinder(root, 0.045, 0.06, [wx + 0.24, 0.84, z + 0.26], '#fbe4a5', 10).rotation.x = Math.PI / 2;
        } else window(wx, z, front ? 0 : Math.PI);
      }
      for (const wz of [-0.85, 0.85]) window(x, wz, front ? -Math.PI / 2 : Math.PI / 2, true);
    } else if (definition.kind === 'floor') {
      box(root, [4.4, 0.22, 3.6], [0, 0.11, 0], '#d3d4bd');
      box(root, [4.45, 0.08, 3.65], [0, 0.21, 0], '#f9eccd');
    } else {
      if (!ghost) paint(root, [4.65, 0.1, 3.89], [0, -0.014, 0], 'trim');
      for (const kind of ROOF_TYPES) {
        const group = new THREE.Group(); group.name = `roof-${kind}`; root.add(group); roofs.push({ group, kind });
        if (kind === 'flat') {
          box(group, [4.7, 0.2, 3.9], [0, 0.1, 0], ROOF_COLORS[0]);
          for (const z of [-1.87, 1.87]) box(group, [4.7, 0.2, 0.16], [0, 0.3, z], ROOF_COLORS[0]);
          for (const x of [-2.27, 2.27]) box(group, [0.16, 0.2, 3.6], [x, 0.3, 0], ROOF_COLORS[0]);
        } else {
          const outline = new THREE.Shape(); outline.moveTo(-2.35, 0);
          if (kind === 'gable') outline.lineTo(0, 1.2);
          else { outline.lineTo(-2.35, 0.3); outline.lineTo(2.35, 1.15); }
          outline.lineTo(2.35, 0); outline.closePath();
          const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 3.9, bevelEnabled: false }), material(ROOF_COLORS[0]));
          roof.position.z = -1.95; roof.castShadow = roof.receiveShadow = true; group.add(roof);
          if (kind === 'gable') {
            for (const x of [-1, 1]) box(group, [2.7, 0.09, 4.05], [x * 1.18, 0.59, 0], ROOF_COLORS[0]).rotation.z = -x * 0.472;
          } else box(group, [4.85, 0.09, 4.05], [0, 0.73, 0], ROOF_COLORS[0]).rotation.z = Math.atan2(0.85, 4.7);
        }
        if (!ghost) {
          roofMeshes.push(shapes.fuse(group));
          roofDetail(group, kind);
        }
      }
    }
    if (ghost) root.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.material = ghostMaterial; object.castShadow = object.receiveShadow = false;
      }
    });
    parent.add(root); return root;
  }
  const parts = PARTS.map((_, i) => part(i)), ghosts = PARTS.map((_, i) => part(i, true));
  let appearance = '';
  return { parts, ghosts, update(s: HouseState) {
    const key = `${s.round.roof}/${s.round.palette}/${s.color}/${familyHome(s)}`;
    if (appearance === key) return;
    appearance = key;
    tinted.forEach(({ mesh, role }) => { mesh.material = material(HOUSE_PALETTES[s.round.palette][role]); });
    roofs.forEach(({ group, kind }) => { group.visible = s.round.roof === kind; });
    const roofColor = ROOF_COLORS[s.color];
    roofMeshes.forEach(mesh => { mesh.material = material(roofColor); });
    const seamColor = '#' + new THREE.Color(roofColor).multiplyScalar(0.56).getHexString();
    seams.forEach(mesh => { mesh.material = material(seamColor); });
    windows.forEach(mesh => { mesh.material = material(familyHome(s) ? '#ffe4a0' : '#91b9ba', 'glass'); });
    windowGroups.forEach(group => { group.scale.set(s.round.roof === 'shed' ? 1.2 : 1, s.round.roof === 'gable' ? 1 : 0.82, 1); });
    crossbars.forEach(mesh => { mesh.visible = s.round.roof === 'flat'; });
  } };
}
