// Modelle des Chaos-Hafens (nur Grafik): Kräne mit pendelndem Container, Containerstapel, Kutter und Bojen.
import * as THREE from 'three';
import { mulberry, box, cyl, join, part, tube, type Geo } from '../scenery/geo';
import { GROUND_Y } from './build';
import type { Piece } from './types';

const WATER = GROUND_Y + 0.06;
const STEEL = 0xe8a33a, STEEL_DARK = 0xb87420, CONCRETE = 0x9aa0a4, ROPE = 0x2c3238;
const BOXES = [0xc2503f, 0x2f6f8f, 0x3f8a5b, 0xd08a2e, 0x6b5a8e, 0xd9d4c7];

let paint: THREE.Material | null = null;
function solid(...parts: (Geo | Geo[])[]) {
  paint ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const m = new THREE.Mesh(join(...parts), paint);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Container mit Rippen, Unterkante auf y */
function container(color: number, x: number, y: number, z: number, ry = 0): Geo[] {
  const dark = new THREE.Color(color).multiplyScalar(0.8).getHex();
  const out = [part(box(5.2, 2.1, 2.1), color, color), part(box(5.3, 0.12, 2.2, 0, -0.02, 0), dark), part(box(5.3, 0.12, 2.2, 0, 2.02, 0), dark)];
  for (let i = 0; i < 9; i++) out.push(part(box(0.14, 1.8, 2.2, -2.3 + i * 0.575, 0.15, 0), dark));
  return out.map((g) => g.rotateY(ry).translate(x, y, z));
}

/** Fachwerk zwischen zwei Punkten: vier Gurte und Streben */
function lattice(a: THREE.Vector3, b: THREE.Vector3, w: number, n: number): Geo[] {
  const dir = b.clone().sub(a).normalize();
  const side = new THREE.Vector3(0, 1, 0).cross(dir);
  if (side.lengthSq() < 0.01) side.set(1, 0, 0);
  side.normalize();
  const up = dir.clone().cross(side);
  const at = (k: number, s: number, u: number): [number, number, number] => a.clone().lerp(b, k).addScaledVector(side, (s * w) / 2).addScaledVector(up, (u * w) / 2).toArray();
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const out: Geo[] = [];
  corners.forEach(([s, u], c) => {
    out.push(part(tube([at(0, s, u), at(1, s, u)], 0.09, 0.09, 4), STEEL));
    const [s2, u2] = corners[(c + 1) % 4];
    for (let i = 0; i < n; i++) out.push(part(tube([at(i / n, i % 2 ? s : s2, i % 2 ? u : u2), at((i + 1) / n, i % 2 ? s2 : s, i % 2 ? u2 : u)], 0.05, 0.05, 4), STEEL_DARK));
  });
  return out;
}

/** Drehkran auf Betonsockel. Der Ausleger zeigt nach -z und schwenkt langsam, daran pendelt ein Container */
function crane(x: number, z: number, yaw: number, height: number, reach: number, color: number, phase: number): THREE.Object3D {
  const g = new THREE.Group();
  g.position.set(x, WATER, z);
  g.rotation.y = yaw;
  const base = solid(part(box(4.4, 0.9, 4.4, 0, -0.3, 0), CONCRETE), part(box(3.6, 0.3, 3.6, 0, 0.6, 0), 0x80878c), lattice(new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(0, height, 0), 1.7, 7));
  const top = new THREE.Group();
  top.position.y = height;
  const mast = new THREE.Vector3(0, 3.4, 0.4);
  top.add(
    solid(
      part(cyl(1.4, 1.4, 0.4, 0, -0.1, 0, 20), 0x4a535a),
      part(box(2.4, 2, 2.6, 0, 0.3, 0.6), 0xf1ede2),
      part(box(2.5, 0.25, 2.7, 0, 2.3, 0.6), STEEL_DARK),
      part(box(1.5, 0.9, 0.1, 0, 1, -0.72), 0x6fb4cf),
      part(box(2.2, 1.2, 1.4, 0, 0.3, 3.6), CONCRETE),
      part(box(1, 0.4, 2, 0, 0.4, 2.4), STEEL),
      lattice(new THREE.Vector3(0, 0.9, -0.8), new THREE.Vector3(0, 2.4, -reach), 0.9, 9),
      part(tube([[0, 2.5, 0.4], mast.toArray()], 0.14, 0.12, 6), STEEL_DARK),
      ...[-reach, -reach * 0.55].map((d) => part(tube([mast.toArray(), [0, 0.9 + (1.5 * -d) / reach + 0.3, d]], 0.035, 0.035, 4), ROPE)),
    ),
  );
  const load = new THREE.Group();
  load.position.set(0, 2.1, -reach + 0.4);
  const drop = height * 0.5;
  load.add(
    solid(
      ...[-1, 1].flatMap((s) => [-1, 1].map((t) => part(tube([[0, -drop + 2, 0], [s * 2.3, -drop, t * 0.9]], 0.03, 0.03, 4), ROPE))),
      part(tube([[0, 0, 0], [0, -drop + 2, 0]], 0.05, 0.05, 4), ROPE),
      part(box(0.5, 0.5, 0.4, 0, -drop + 1.7, 0), STEEL),
      container(color, 0, -drop - 2.1, 0),
    ),
  );
  top.add(load);
  g.add(base, top);
  g.userData.update = (t: number) => {
    top.rotation.y = Math.sin(t * 0.13 + phase) * 0.35;
    load.rotation.set(Math.sin(t * 0.9 + phase) * 0.03, Math.sin(t * 0.21 + phase) * 0.5, Math.cos(t * 0.75 + phase) * 0.035);
  };
  return g;
}

/** Plattform auf Pfählen mit gestapelten Containern */
function stack(x: number, z: number, yaw: number, seed: number): THREE.Object3D {
  const rnd = mulberry(seed);
  const parts: Geo[] = [part(box(13, 0.35, 6, 0, 0.35, 0), CONCRETE)];
  for (const px of [-5.6, 0, 5.6]) for (const pz of [-2.4, 2.4]) parts.push(part(cyl(0.25, 0.25, 1, px, -0.5, pz, 10), 0x6c7378));
  for (const px of [-3, 3])
    for (const pz of [-1.3, 1.3]) {
      const n = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) parts.push(...container(BOXES[Math.floor(rnd() * BOXES.length)], px + (rnd() - 0.5) * 0.3, 0.75 + i * 2.18, pz, (rnd() - 0.5) * 0.05));
    }
  const m = solid(parts);
  m.position.set(x, WATER, z);
  m.rotation.y = yaw;
  return m;
}

/** Kleines Frachtschiff, Bug zeigt nach -z */
function ship(x: number, z: number, yaw: number): THREE.Object3D {
  const hull = new THREE.Shape();
  hull.moveTo(-2.5, 8);
  hull.lineTo(2.5, 8);
  hull.lineTo(2.7, -4);
  hull.quadraticCurveTo(2.2, -8, 0, -10);
  hull.quadraticCurveTo(-2.2, -8, -2.7, -4);
  hull.closePath();
  const deck = (h: number, y: number, k: number, color: number, top = color) =>
    part(new THREE.ExtrudeGeometry(hull, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).scale(k, 1, k).translate(0, y + h, 0), color, top);
  const m = solid(
    deck(0.5, -0.35, 0.96, 0x8e3b34),
    deck(1.5, 0.15, 1, 0x24425c),
    deck(0.18, 1.65, 1.03, 0xeae5d8),
    part(box(4, 2.2, 3, 0, 1.8, 5.6), 0xf1ede2),
    part(box(3.4, 1.4, 2.2, 0, 4, 5.5), 0xf1ede2),
    part(box(3.5, 0.6, 2.3, 0, 4.4, 5.45), 0x3d6d86),
    part(box(3.8, 0.18, 2.6, 0, 5.4, 5.5), 0xc2503f),
    part(cyl(0.45, 0.5, 1.6, 0, 5.5, 6.2, 14), 0xe8a33a),
    part(cyl(0.47, 0.47, 0.4, 0, 6.7, 6.2, 14), 0x24425c),
    part(cyl(0.07, 0.09, 4.5, 0, 1.8, -6.6, 8), 0xeae5d8),
    container(BOXES[1], 0, 1.85, 1.6, Math.PI / 2),
    container(BOXES[3], 0, 1.85, -3.2, Math.PI / 2),
    container(BOXES[0], 0, 4.03, 1.5, Math.PI / 2),
  );
  const g = new THREE.Group();
  g.add(m);
  g.position.set(x, WATER, z);
  g.rotation.y = yaw;
  g.userData.update = (t: number) => {
    m.position.y = Math.sin(t * 0.7) * 0.07;
    m.rotation.set(Math.sin(t * 0.5) * 0.012, 0, Math.sin(t * 0.63) * 0.025);
  };
  return g;
}

function buoy(x: number, z: number, color: number, phase: number): THREE.Object3D {
  const m = solid(part(cyl(0.55, 0.45, 0.5, 0, -0.2, 0, 16), color), part(cyl(0.08, 0.3, 1.1, 0, 0.3, 0, 10), 0xf1ede2), part(new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.5, 0), color));
  m.position.set(x, WATER, z);
  m.userData.update = (t: number) => {
    m.position.y = WATER + Math.sin(t * 1.1 + phase) * 0.06;
    m.rotation.set(Math.sin(t * 0.9 + phase) * 0.12, 0, Math.cos(t * 0.8 + phase) * 0.12);
  };
  return m;
}

export const harborModels = (): Piece[] =>
  [
    crane(12, -14, 0.9, 10, 9, BOXES[0], 0),
    crane(31.5, -38, -0.5, 12, 9, BOXES[1], 2),
    crane(-7.5, -34, -1.9, 9, 8, BOXES[4], 4),
    stack(15, -46, 0.25, 11),
    stack(47.5, -31, Math.PI / 2, 5),
    ship(26, -52, 0.35),
    buoy(-7, -14, 0xc2503f, 0),
    buoy(33.5, -17, 0x3f8a5b, 1),
    buoy(34.5, -51, 0xc2503f, 2),
    buoy(46, -52, 0x3f8a5b, 3),
    buoy(5, -52, 0xc2503f, 4),
  ].map((visual) => ({ type: 'deco', visual }));
