import * as THREE from 'three';
import type { Shapes } from './geometry.ts';
import { eyeOpening } from './motion.ts';

type Species = 'cat' | 'dog';
interface WalkPose {
  distance?: number;
  stride?: number;
}

const honey = '#d6a063', cream = '#fff0d3', cocoa = '#825338', toffee = '#bd814c';

function createHead(shapes: Shapes, species: Species) {
  const head = new THREE.Group(), eyes = new THREE.Group();
  const { oval, fuse } = shapes;
  const dog = species === 'dog';
  head.name = 'pet-head';
  if (dog) {
    oval(head, [0.237, 0.229, 0.227], [0, 0, 0], honey);
    oval(head, [0.139, 0.09, 0.129], [0, -0.076, 0.179], cream);
    oval(head, [0.057, 0.042, 0.044], [0, -0.038, 0.283], '#493531');
  } else {
    head.scale.setScalar(0.9);
    oval(head, [0.23, 0.23, 0.23], [0, 0, 0], '#e5b985');
    oval(head, [0.114, 0.073, 0.06], [0, -0.053, 0.204], '#fff0d6');
    oval(head, [0.035, 0.029, 0.027], [0, -0.023, 0.256], '#9c624f');
  }
  const ears = [-1, 1].map(side => {
    const ear = new THREE.Group();
    if (dog) {
      ear.position.set(side * 0.199, 0.122, -0.013);
      oval(ear, [0.082, 0.185, 0.126], [side * 0.041, -0.13, -0.019], cocoa);
      oval(ear, [0.088, 0.089, 0.124], [side * 0.022, -0.017, 0.008], cocoa);
      oval(eyes, [0.034, 0.043, 0.025], [side * 0.098, 0, 0.205], '#382b27');
      oval(eyes, [0.012, 0.012, 0.009], [side * 0.098 - 0.007, 0.014, 0.227], '#fff7e1');
    } else {
      ear.position.set(side * 0.14, 0.11, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.123, 0.29, 4), shapes.material('#d7a173'));
      tip.position.y = 0.1;
      ear.add(tip);
      oval(ear, [0.044, 0.079, 0.032], [0, 0.11, 0.051], '#efa38a');
      oval(eyes, [0.032, 0.041, 0.03], [side * 0.083, 0, 0.207], '#473c38');
    }
    fuse(ear).name = 'pet-ear';
    return ear;
  });
  fuse(head);
  fuse(eyes);
  eyes.position.y = dog ? 0.04 : 0.031;
  head.add(eyes, ...ears);
  function look(time: number, toward: number, pitch: number, earBounce = 0) {
    const glance = Math.sin(time * 2.05);
    head.rotation.set(pitch, toward + 0.14 * glance, (dog ? 0.155 : 0.15) * glance);
    eyes.scale.y = eyeOpening(time, dog ? 2 : 3);
    ears.forEach((ear, i) => {
      const twitch = Math.max(0, Math.sin(time * 2.45 - i * 0.44)) ** 8;
      ear.rotation.z = (i ? 1 : -1) * (dog ? 0.045 + 0.25 * twitch + earBounce : -0.1 - 0.31 * twitch);
    });
  }
  return { head, look };
}

function createLegs(shapes: Shapes, root: THREE.Group, species: Species) {
  const dog = species === 'dog';
  const hindZ = dog ? -0.234 : -0.22;
  const frontZ = dog ? 0.175 : 0.162;
  const stagger = dog ? 0.031 : 0.027;
  const legs = [-1, 1].flatMap(side => [true, false].map(rear => {
    const leg = new THREE.Group();
    root.add(leg);
    if (dog) {
      shapes.oval(leg, [0.075, 0.142, 0.082], [0, 0.155, 0], rear ? toffee : honey);
      if (rear) shapes.oval(leg, [0.097, 0.145, 0.123], [0, 0.218, 0.003], honey);
      shapes.oval(leg, [0.08, 0.062, 0.102], [0, 0.062, 0.021], cream);
    } else {
      shapes.oval(leg, [0.065, 0.134, 0.077], [0, 0.145, 0], rear ? '#cc8c52' : '#e6aa74');
      if (rear) shapes.oval(leg, [0.088, 0.127, 0.117], [0, 0.223, 0.01], '#db9e63');
      shapes.oval(leg, [0.071, 0.056, 0.091], [0, 0.056, 0.018], '#fff2d9');
    }
    shapes.fuse(leg).name = species + (rear ? '-hind-leg' : '-foreleg');
    const x = side * (dog ? 0.126 : 0.111);
    const z = rear ? hindZ : frontZ + side * stagger;
    return { leg, rear, x, z, sign: rear ? -side : side };
  }));

  // Diagonal pairs swing together. Only the advancing pair lifts.
  return (phase: number, stride: number, sitting = 0) => {
    const swing = Math.sin(phase) * (dog ? 0.147 : 0.139) * stride;
    const lift = Math.cos(phase) * stride * (dog ? 0.085 : 0.077);
    for (const { leg, rear, x, z, sign } of legs) {
      const reach = sign * swing;
      leg.position.set(x, Math.max(0, sign * lift), z + (rear ? 0.088 * sitting : 0) + reach);
      leg.rotation.x = -reach * 2.8;
      leg.scale.y = rear ? 1 - sitting * 0.32 : 1 + sitting * 0.17;
    }
  };
}

export function createCat(shapes: Shapes) {
  const root = new THREE.Group(), body = new THREE.Group(), tail = new THREE.Group();
  const { head, look } = createHead(shapes, 'cat');
  const restYaw = -0.54;
  root.name = 'family-cat';
  root.rotation.y = restYaw;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(), new THREE.Vector3(0.105, 0.096, -0.14), new THREE.Vector3(0.157, 0.316, -0.195),
    new THREE.Vector3(0.185, 0.45, -0.16), new THREE.Vector3(0.189, 0.455, -0.066),
  ]);
  tail.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.052, 9), shapes.material('#c8874d')));
  shapes.oval(tail, [0.055, 0.055, 0.055], curve.points.at(-1)!.toArray(), '#fff0d4');
  shapes.fuse(tail);
  shapes.oval(body, [0.188, 0.177, 0.317], [0, 0, 0], '#db9e63');
  shapes.oval(body, [0.158, 0.162, 0.158], [0, 0.019, 0.177], '#ffedcc');
  for (const z of [-0.125, -0.006]) shapes.oval(body, [0.168, 0.117, 0.037], [0, 0.057, z], '#c8874d');
  shapes.fuse(body);
  root.add(head, tail, body);
  const step = createLegs(shapes, root, 'cat');

  // The hip folds to the floor as the chest rises on boarding the basket.
  function react(time: number, toward: number, happy: boolean, pose: WalkPose & { sitting?: number } = {}) {
    const { sitting = 0, distance = 0, stride = 0 } = pose;
    const phase = distance * 2 * Math.PI / 1.05;
    const bob = 0.022 * stride * Math.sin(phase) ** 2;
    body.position.set(0, 0.291 - 0.015 * sitting + bob, -0.02 - 0.021 * sitting);
    body.rotation.x = -0.8 * sitting;
    head.position.set(0, 0.454 + 0.064 * sitting + bob, 0.256 - 0.093 * sitting);
    look(time, toward, -0.14 + 0.086 * Math.sin(time * 3.1) - (0.08 + 0.15 * sitting));
    tail.position.set(0, 0.325 - 0.154 * sitting + bob, -0.287 + 0.066 * sitting);
    const wag = Math.sin(time * 3) * (happy ? 0.49 : 0.17);
    tail.rotation.set(0.45 * sitting, Math.sin(time * 2.5) * 0.41, wag * (1 - 0.85 * sitting));
    step(phase, stride, sitting);
  }
  react(0, 0, false);
  return { root, tail, restYaw, react };
}

export function createDog(shapes: Shapes) {
  const root = new THREE.Group(), body = new THREE.Group(), tail = new THREE.Group();
  const { head, look } = createHead(shapes, 'dog');
  const restYaw = -0.62;
  root.name = 'family-dog';
  root.rotation.y = restYaw;
  shapes.oval(body, [0.211, 0.202, 0.348], [0, -0.012, -0.025], honey);
  shapes.oval(body, [0.168, 0.162, 0.139], [0, 0.004, 0.196], cream);
  shapes.cylinder(body, 0.185, 0.076, [0, 0.105, 0.176], '#278581', 24).rotation.x = 0.55;
  shapes.oval(body, [0.044, 0.051, 0.015], [0, 0.003, 0.343], '#ffb839');
  shapes.fuse(body).name = 'dog-body';
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(), new THREE.Vector3(0.03, 0.094, -0.15),
    new THREE.Vector3(0.045, 0.19, -0.236), new THREE.Vector3(0.04, 0.288, -0.273),
  ]);
  tail.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.062, 10), shapes.material(toffee)));
  shapes.oval(tail, [0.063, 0.084, 0.066], [0.04, 0.295, -0.278], cream);
  shapes.fuse(tail);
  root.add(body, head, tail);
  const step = createLegs(shapes, root, 'dog');

  function react(time: number, toward: number, happy: boolean, { distance = 0, stride = 0 }: WalkPose = {}) {
    const phase = distance * 2 * Math.PI / 1.15;
    const bob = 0.028 * stride * Math.sin(phase) ** 2;
    body.position.set(0, 0.31 + bob, 0);
    tail.position.set(0, 0.354 + bob, -0.316);
    const wag = Math.sin(time * 6.4);
    tail.rotation.set(0, wag * 0.49, wag * (happy ? 0.34 : 0.19));
    head.position.set(0, 0.556 + bob, 0.256);
    const pitch = -0.235 + 0.165 * stride + 0.059 * Math.sin(time * 3.1);
    look(time, toward, pitch, stride * 0.145 * Math.sin(2 * phase));
    step(phase, stride);
  }
  react(0, 0, false);
  return { root, tail, restYaw, react };
}
