// Baut aus einer HoleDef die Physik-Körper (cannon-es) und die Grafik (three.js).
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { SURFACES, type Surface } from './surfaces';
import { buildTrackMeshes } from './track';
import type { BoxPiece, HoleDef, Piece, SurfaceId, ZonePiece } from './types';

/** Laufzeitdaten einer Zone (Eis, Sand, Booster) */
export interface Zone {
  effect: ZonePiece['effect'];
  surface?: Surface;
  center: THREE.Vector3;
  inv: THREE.Quaternion;
  /** Vorwärtsrichtung in Weltkoordinaten (für Booster) */
  dir: THREE.Vector3;
  halfW: number;
  halfD: number;
}

export const CUP_R = 0.27;
export const CUP_DEPTH = 0.3;
/** Kantenlänge des (quadratischen) Physik-Schachts unter dem runden Loch */
const SHAFT = CUP_R * 2 * 0.82;

export interface BuiltHole {
  group: THREE.Group;
  bodies: CANNON.Body[];
  spinners: { body: CANNON.Body; mesh: THREE.Object3D }[];
  surfaceOf: Map<CANNON.Body, Surface>;
  /** Körper, an denen der Ball federnd abprallt (Banden, Bumper, Mühlen) */
  bouncy: Set<CANNON.Body>;
  /** true, wenn das Loch wirklich im Boden ausgespart ist */
  realCup: boolean;
  zones: Zone[];
  /** Flächen, auf denen Gegenstände platziert werden dürfen */
  placeable: THREE.Object3D[];
}

const emptyBuilt = (): BuiltHole => ({
  group: new THREE.Group(),
  bodies: [],
  spinners: [],
  surfaceOf: new Map(),
  bouncy: new Set(),
  realCup: false,
  zones: [],
  placeable: [],
});

/** Zusätzliche Bauteile (z.B. platzierte Gegenstände) bauen */
export function buildPieces(pieces: Piece[], mats: SurfaceMaterials): BuiltHole {
  const out = emptyBuilt();
  const addBody = (body: CANNON.Body, surface: SurfaceId) => {
    body.material = mats[surface];
    out.bodies.push(body);
    out.surfaceOf.set(body, SURFACES[surface]);
  };
  for (const p of pieces) buildPiece(p, out, addBody);
  return out;
}

export type SurfaceMaterials = Record<SurfaceId, CANNON.Material>;

const matCache = new Map<number, THREE.MeshLambertMaterial>();
function lambert(color: number) {
  let m = matCache.get(color);
  if (!m) matCache.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
}

export function buildHole(def: HoleDef, mats: SurfaceMaterials): BuiltHole {
  const out = emptyBuilt();

  const addBody = (body: CANNON.Body, surface: SurfaceId) => {
    body.material = mats[surface];
    out.bodies.push(body);
    out.surfaceOf.set(body, SURFACES[surface]);
  };

  // Bodenplatte unter dem Loch finden und durch eine Platte mit Aussparung ersetzen
  const cupFloor = def.pieces.find((p): p is BoxPiece => p.type === 'box' && p.role === 'floor' && containsCup(p, def));
  for (const piece of def.pieces) {
    if (piece === cupFloor) {
      buildCupFloor(piece, def, out, addBody);
      out.realCup = true;
    } else buildPiece(piece, out, addBody);
  }
  if (!cupFloor) console.warn(`[${def.name}] Kein flacher Boden unter dem Loch gefunden: Loch wird nur aufgemalt.`);

  buildFlag(def, out, !!cupFloor);
  return out;
}

function containsCup(p: BoxPiece, def: HoleDef): boolean {
  if (p.quat && Math.abs(p.quat[3]) < 0.9999) return false; // nur ungedrehte Platten
  const [x, y, z] = p.pos;
  const [w, h, d] = p.size;
  const [cx, cy, cz] = def.cup;
  const m = CUP_R + 0.05;
  return Math.abs(y + h / 2 - cy) < 0.01 && cx > x - w / 2 + m && cx < x + w / 2 - m && cz > z - d / 2 + m && cz < z + d / 2 - m;
}

function buildPiece(piece: Piece, out: BuiltHole, addBody: (b: CANNON.Body, s: SurfaceId) => void) {
  if (piece.type === 'track') {
    buildTrack(piece, out, addBody);
    return;
  }
  if (piece.type === 'zone') {
    buildZone(piece, out);
    return;
  }
  if (piece.type === 'box') {
    const [w, h, d] = piece.size;
    const surface = piece.surface ?? (piece.role === 'floor' ? 'grass' : 'wall');
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)) });
    body.position.set(...piece.pos);
    if (piece.quat) body.quaternion.set(...piece.quat);
    addBody(body, surface);
    if (piece.role === 'wall') out.bouncy.add(body);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(piece.color ?? SURFACES[surface].color));
    mesh.position.set(...piece.pos);
    if (piece.quat) mesh.quaternion.set(...piece.quat);
    mesh.receiveShadow = true;
    mesh.castShadow = piece.role === 'wall';
    out.group.add(mesh);
    if (piece.role === 'floor') out.placeable.push(mesh);
  } else if (piece.type === 'bumper') {
    const surface = piece.surface ?? 'bumper';
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Cylinder(piece.radius, piece.radius, piece.height, 16) });
    body.position.set(piece.pos[0], piece.pos[1] + piece.height / 2, piece.pos[2]);
    addBody(body, surface);
    out.bouncy.add(body);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(piece.radius, piece.radius, piece.height, 24),
      lambert(piece.color ?? SURFACES[surface].color),
    );
    mesh.position.set(body.position.x, body.position.y, body.position.z);
    mesh.castShadow = true;
    out.group.add(mesh);
  } else if (piece.type === 'spinner') {
    const body = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 });
    body.addShape(new CANNON.Box(new CANNON.Vec3(piece.length / 2, 0.15, 0.08)));
    body.position.set(piece.pos[0], piece.pos[1] + 0.15, piece.pos[2]);
    body.angularVelocity.set(0, piece.speed, 0);
    addBody(body, 'wall');
    out.bouncy.add(body);
    const mat = lambert(piece.color ?? 0x7a5cff);
    const mesh = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(piece.length, 0.3, 0.16), mat);
    bar.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 16), mat);
    mesh.add(bar, hub);
    out.group.add(mesh);
    out.spinners.push({ body, mesh });
  }
}

/** Bodenplatte mit echtem Loch: Physik aus 4 Teilen um einen Schacht, Grafik mit runder Aussparung */
function buildCupFloor(p: BoxPiece, def: HoleDef, out: BuiltHole, addBody: (b: CANNON.Body, s: SurfaceId) => void) {
  const surface = p.surface ?? 'grass';
  const [x, y, z] = p.pos;
  const [w, h, d] = p.size;
  const [cx, cy, cz] = def.cup;
  const x1 = x - w / 2, x2 = x + w / 2, z1 = z - d / 2, z2 = z + d / 2;
  const hx1 = cx - SHAFT / 2, hx2 = cx + SHAFT / 2, hz1 = cz - SHAFT / 2, hz2 = cz + SHAFT / 2;

  const rects: [number, number, number, number][] = [
    [x1, z1, hx1, z2], // links
    [hx2, z1, x2, z2], // rechts
    [hx1, z1, hx2, hz1], // vorne
    [hx1, hz2, hx2, z2], // hinten
  ];
  for (const [ax, az, bx, bz] of rects) {
    const rw = bx - ax, rd = bz - az;
    if (rw <= 0.001 || rd <= 0.001) continue;
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(rw / 2, h / 2, rd / 2)) });
    body.position.set((ax + bx) / 2, y, (az + bz) / 2);
    addBody(body, surface);
  }
  // Boden des Lochs
  const bottom = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(SHAFT, 0.05, SHAFT)) });
  bottom.position.set(cx, cy - CUP_DEPTH - 0.05, cz);
  addBody(bottom, 'sand');

  // Grafik: Rechteck mit rundem Loch, nach unten extrudiert
  const shape = new THREE.Shape();
  shape.moveTo(x1, -z1);
  shape.lineTo(x2, -z1);
  shape.lineTo(x2, -z2);
  shape.lineTo(x1, -z2);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(cx, -cz, CUP_R, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 40 });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, lambert(p.color ?? SURFACES[surface].color));
  mesh.position.y = y + h / 2 - h; // Oberkante = Bodenhöhe
  mesh.receiveShadow = true;
  out.group.add(mesh);
  out.placeable.push(mesh);

  // Becher innen
  const liner = new THREE.Mesh(
    new THREE.CylinderGeometry(CUP_R - 0.003, CUP_R - 0.003, CUP_DEPTH, 32, 1, true),
    new THREE.MeshLambertMaterial({ color: 0x2a2a2a, side: THREE.BackSide }),
  );
  liner.position.set(cx, cy - CUP_DEPTH / 2, cz);
  const base = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 32), new THREE.MeshLambertMaterial({ color: 0x111111 }));
  base.rotation.x = -Math.PI / 2;
  base.position.set(cx, cy - CUP_DEPTH + 0.002, cz);
  const rim = new THREE.Mesh(new THREE.RingGeometry(CUP_R - 0.004, CUP_R + 0.025, 40), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(cx, cy + 0.002, cz);
  out.group.add(liner, base, rim);
}

function buildFlag(def: HoleDef, out: BuiltHole, realCup: boolean) {
  const [cx, cy, cz] = def.cup;
  if (!realCup) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 32), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(cx, cy + 0.003, cz);
    out.group.add(disc);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 8), lambert(0xffffff));
  pole.position.set(cx, cy + 0.85 - CUP_DEPTH, cz);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.45, 0.28),
    new THREE.MeshLambertMaterial({ color: 0xff3355, side: THREE.DoubleSide }),
  );
  flag.position.set(cx + 0.23, cy + 1.25, cz);
  out.group.add(pole, flag);
}

function buildTrack(piece: Extract<Piece, { type: 'track' }>, out: BuiltHole, addBody: (b: CANNON.Body, s: SurfaceId) => void) {
  const meshes = buildTrackMeshes(piece);
  for (const f of meshes.floors) {
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Trimesh(f.positions, f.indices) });
    addBody(body, f.surface);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(f.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(f.colors, 3));
    geo.setIndex(f.indices);
    geo.computeVertexNormals();
    const color = f.surface === 'grass' ? 0xffffff : SURFACES[f.surface].color;
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, vertexColors: f.surface === 'grass', side: THREE.DoubleSide }));
    mesh.receiveShadow = true;
    out.group.add(mesh);
    out.placeable.push(mesh);
  }
  for (const w of meshes.walls) {
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Trimesh(w.physPositions, w.physIndices) });
    addBody(body, 'wall');
    out.bouncy.add(body);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(w.visPositions, 3));
    geo.setIndex(w.visIndices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: SURFACES.wall.color, side: THREE.DoubleSide }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.group.add(mesh);
  }
}

function buildZone(z: ZonePiece, out: BuiltHole) {
  const normal = new THREE.Vector3(...z.normal).normalize();
  const q = new THREE.Quaternion()
    .setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), z.yaw));
  const center = new THREE.Vector3(...z.pos);
  out.zones.push({
    effect: z.effect,
    surface: z.surface ? SURFACES[z.surface] : undefined,
    center,
    inv: q.clone().invert(),
    dir: new THREE.Vector3(0, 0, -1).applyQuaternion(q),
    halfW: z.size[0] / 2,
    halfD: z.size[1] / 2,
  });
  const group = new THREE.Group();
  group.position.copy(center).addScaledVector(normal, 0.015);
  group.quaternion.copy(q);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(z.size[0], z.size[1]).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: z.color, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  plate.receiveShadow = true;
  group.add(plate);
  if (z.effect === 'boost') {
    // Pfeile in Schubrichtung
    const arrow = new THREE.Shape();
    arrow.moveTo(0, 0.45);
    arrow.lineTo(0.45, -0.05);
    arrow.lineTo(0.2, -0.05);
    arrow.lineTo(0.2, -0.4);
    arrow.lineTo(-0.2, -0.4);
    arrow.lineTo(-0.2, -0.05);
    arrow.lineTo(-0.45, -0.05);
    arrow.closePath();
    for (const off of [-0.6, 0.5]) {
      const m = new THREE.Mesh(
        new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -4 }),
      );
      m.position.set(0, 0.005, off);
      group.add(m);
    }
  }
  out.group.add(group);
}
