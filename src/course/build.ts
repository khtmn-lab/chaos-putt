// Baut aus einer HoleDef die Physik-Körper (cannon-es) und die Grafik (three.js).
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { SURFACES, type Surface } from './surfaces';
import { smoothstep } from 'three/src/math/MathUtils.js';
import { buildTrackMeshes, hasWall, K, pipeLimit, profile, wallHeight, type TrackSample } from './track';
import type { BoxPiece, HoleDef, MoundPiece, MoverPiece, Piece, SurfaceId, TrackPiece, ZonePiece } from './types';
import { bumperModel, fuse, spinnerArm, spinnerBase } from './models';
import { MAP } from './theme';
import { lit } from '../gfx/glow';
import type { Punch } from '../glove';
import { design } from './designs';
import { buildWalls, HALF_T, WALL_DROP, type WallLine } from './joints';
import { WALL_T } from './builder';
import { decorate, flagMaterial, flushDecor, floorMaterial, railsAlong, wallMaterials } from './trim';

/** Höhe des Geländes rund um die Bahnen (nur Grafik, der Ball fällt bei y < -1 ins Aus) */
export const GROUND_Y = -1.5;

/** Bewegtes Hindernis zur Laufzeit */
export interface Mover {
  body: CANNON.Body;
  mesh: THREE.Object3D;
  piece: MoverPiece;
  anchor: THREE.Vector3;
  q0: THREE.Quaternion;
}

/** Strecke zur Laufzeit (für Untergründe, die einen ganzen Abschnitt bedecken) */
export interface BuiltTrack {
  piece: TrackPiece;
  samples: TrackSample[];
  floorBodies: Set<CANNON.Body>;
}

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
  strength?: number;
  gain: number;
  height: [number, number];
  tag?: string;
  /** Rohr: Weg des Balls bis zum Ausgang */
  path?: THREE.Vector3[];
  punch?: Punch;
}

export const CUP_R = 0.2;
export const CUP_DEPTH = 0.3;
/** Kantenlänge des (quadratischen) Physik-Schachts unter dem runden Loch */
const SHAFT = CUP_R * 2 * 0.82;

export interface BuiltHole {
  group: THREE.Group;
  bodies: CANNON.Body[];
  surfaceOf: Map<CANNON.Body, Surface>;
  /** Körper, an denen der Ball federnd abprallt (Banden, Bumper, Mühlen) */
  bouncy: Set<CANNON.Body>;
  /** true, wenn das Loch wirklich im Boden ausgespart ist */
  realCup: boolean;
  zones: Zone[];
  /** Flächen, auf denen Gegenstände platziert werden dürfen (userData.track = Index in tracks) */
  placeable: THREE.Object3D[];
  movers: Mover[];
  tracks: BuiltTrack[];
}

const emptyBuilt = (): BuiltHole => ({
  group: new THREE.Group(),
  bodies: [],
  surfaceOf: new Map(),
  bouncy: new Set(),
  realCup: false,
  zones: [],
  placeable: [],
  movers: [],
  tracks: [],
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

/** Banden der Bahn, die gerade gebaut wird. Sie werden am Ende gemeinsam gezeichnet, siehe joints.ts */
let wallLines: WallLine[] | null = null;

export function buildHole(def: HoleDef, mats: SurfaceMaterials): BuiltHole {
  const out = emptyBuilt();
  wallLines = [];

  const addBody = (body: CANNON.Body, surface: SurfaceId) => {
    body.material = mats[surface];
    out.bodies.push(body);
    out.surfaceOf.set(body, SURFACES[surface]);
  };

  // Bodenplatte unter dem Loch finden und durch eine Platte mit Aussparung ersetzen
  const cupFloor = def.pieces.find((p): p is BoxPiece => p.type === 'box' && p.role === 'floor' && containsCup(p, def));
  for (const piece of [...def.pieces, ...(def.fixtures?.() ?? [])]) {
    if (piece === cupFloor) {
      buildCupFloor(piece, def, out, addBody);
      out.realCup = true;
    } else buildPiece(piece, out, addBody);
    // Erdsockel unter Bodenplatten, damit die Bahn nicht in der Luft schwebt
    if (piece.type === 'box' && piece.role === 'floor') buildEarth(piece, out);
  }
  if (!cupFloor) console.warn(`[${def.name}] Kein flacher Boden unter dem Loch gefunden: Loch wird nur aufgemalt.`);

  out.group.add(buildWalls(wallLines));
  wallLines = null;
  out.group.add(flushDecor());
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
    if (piece.visual === null) return;

    if (piece.role === 'wall' && !piece.color && surface === 'wall') {
      if (wallLines && w === WALL_T) {
        wallLines.push(boxLine(piece));
        return;
      }
      const geo = new THREE.BoxGeometry(w, h, d);
      const along = d >= w ? 2 : 0, gp = geo.attributes.position;
      const pp = new Float32Array(gp.count * 3);
      for (let i = 0; i < gp.count; i++) pp.set([gp.getComponent(i, along) + 50, gp.getY(i) + h / 2 + 0.001, 0], i * 3);
      geo.setAttribute('pp', new THREE.BufferAttribute(pp, 3));
      const [sm, tm] = wallMaterials();
      const mesh = new THREE.Mesh(geo, [sm, sm, tm, sm, sm, sm]);
      mesh.position.set(...piece.pos);
      if (piece.quat) mesh.quaternion.set(...piece.quat);
      mesh.castShadow = mesh.receiveShadow = true;
      out.group.add(mesh);
      const dir = new THREE.Vector3(along === 0 ? 1 : 0, 0, along === 2 ? 1 : 0).applyQuaternion(mesh.quaternion);
      const len = Math.max(w, d), up = new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion);
      const base = mesh.position.clone().addScaledVector(up, -h / 2);
      const inward = dir.clone().cross(up);
      const path = Array.from({ length: Math.ceil(len / 0.35) + 1 }, (_, i) => i / Math.ceil(len / 0.35)).map((f) => ({ p: base.clone().addScaledVector(dir, (f - 0.5) * len), up, out: inward, dist: 50 + (f - 0.5) * len }));
      out.group.add(railsAlong(path, h));
      decorate(path, h);
      return;
    }
    const side = piece.role === 'floor' && surface === 'grass' && !piece.color ? floorMaterial(false) : lambert(piece.color ?? SURFACES[surface].color);
    // unter dem Belag ist Erde wie an der Strecke
    const edge = piece.role === 'floor' ? lambert(MAP.earthTop) : side;
    // Banden wie auf der langen Bahn: Seiten orange, Oberkante creme
    const topMat = piece.role === 'wall' && !piece.color && surface === 'wall' ? lambert(MAP.wallTop) : side;
    // Bodenplatten ragen 2 mm ineinander, damit zwischen ihnen kein dunkler Strich entsteht
    const lap = piece.role === 'floor' ? 0.004 : 0;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w + lap, h, d + lap), [edge, edge, topMat, edge, edge, edge]);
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
    if (piece.visual === null) return;
    const model = bumperModel();
    model.position.set(...piece.pos);
    model.scale.set(piece.radius * 2, piece.height * 2, piece.radius * 2);
    out.group.add(model);
  } else if (piece.type === 'spinner') {
    // Klassische Mühle = Mover, der sich dreht
    const base = spinnerBase();
    base.position.set(...piece.pos);
    out.group.add(base);
    const visual = spinnerArm(piece.length);
    buildMover(
      { type: 'mover', motion: 'spin', pos: piece.pos, size: [piece.length, 0.3, 0.16], offset: [0, 0.15, 0], amp: 0, freq: piece.speed / (Math.PI * 2), visual },
      out,
      addBody,
    );
  } else if (piece.type === 'mover') {
    buildMover(piece, out, addBody);
  } else if (piece.type === 'mound') {
    buildMound(piece, out, addBody);
  } else if (piece.type === 'deco') {
    out.group.add(piece.visual);
  }
}

/** Bande aus builder.ts als Linie von Ecke zu Ecke (der Körper ragt an beiden Enden um die halbe Dicke darüber hinaus) */
function boxLine({ pos, size: [, h, d], quat }: BoxPiece): WallLine {
  const q = quat ? new THREE.Quaternion(...quat) : new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const right = new THREE.Vector3().crossVectors(dir, up);
  const top = new THREE.Vector3(...pos).addScaledVector(up, h / 2);
  const reach = d / 2 - HALF_T;
  // Zwischenpunkte halten die Rundhölzer und den Schmuck gleichmäßig
  const n = Math.max(1, Math.ceil((reach * 2) / 0.35));
  const points = Array.from({ length: n + 1 }, (_, i) => ({ top: top.clone().addScaledVector(dir, ((i / n) * 2 - 1) * reach), up, right, from: -HALF_T, to: HALF_T }));
  return { points, height: h, out: 0 };
}

/** Welliges Grün: hohe Stellen heller, tiefe dunkler, damit man das Gefälle lesen kann */
function buildMound(piece: MoundPiece, out: BuiltHole, addBody: (b: CANNON.Body, s: SurfaceId) => void) {
  for (const shape of chunkTrimesh(piece.positions, piece.indices, piece.row * 6)) addBody(new CANNON.Body({ mass: 0, shape }), 'grass');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(piece.positions, 3));
  geo.setAttribute('pp', new THREE.Float32BufferAttribute(piece.pattern, 3));
  const base = new THREE.Color(MAP.fairway);
  const c = new THREE.Color();
  geo.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      piece.heights.flatMap((h) => c.copy(base).multiplyScalar(THREE.MathUtils.clamp(1 + h * 2, 0.5, 1.7)).toArray()),
      3,
    ),
  );
  geo.setIndex(piece.indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, floorMaterial(true));
  mesh.receiveShadow = true;
  out.group.add(mesh);
  out.placeable.push(mesh);
}

function buildMover(piece: MoverPiece, out: BuiltHole, addBody: (b: CANNON.Body, s: SurfaceId) => void) {
  const [w, h, d] = piece.size;
  const body = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 });
  body.addShape(piece.shape === 'sphere' ? new CANNON.Sphere(w) : new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)));
  addBody(body, piece.surface ?? 'wall');
  out.bouncy.add(body);
  let mesh = piece.visual;
  if (!mesh) {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(piece.color ?? SURFACES.wall.color));
    mesh.castShadow = true;
  }
  out.group.add(mesh);
  const q0 = piece.quat ? new THREE.Quaternion(...piece.quat) : new THREE.Quaternion();
  const m: Mover = { body, mesh, piece, anchor: new THREE.Vector3(...piece.pos), q0 };
  out.movers.push(m);
  updateMovers([m], 0);
}

/** Flipperhebel: Dauer von Ausschlag, Halten und Zurückziehen in Sekunden */
const FLIP = { hit: 0.25, hold: 0.15, back: 0.9 };

/** Winkel und Drehtempo eines Flipperhebels. turns = Takte seit Beginn, period = Länge eines Takts */
function flipAt(turns: number, amp: number, period: number) {
  let s = (turns - Math.floor(turns)) * period;
  if (s < FLIP.hit) return { angle: amp * ((2 * s) / FLIP.hit - 1), speed: (2 * amp) / FLIP.hit };
  if ((s -= FLIP.hit) < FLIP.hold) return { angle: amp, speed: 0 };
  if ((s -= FLIP.hold) < FLIP.back) return { angle: amp * (1 - (2 * s) / FLIP.back), speed: (-2 * amp) / FLIP.back };
  return { angle: -amp, speed: 0 };
}

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _axis = new THREE.Vector3();

/** Bewegte Hindernisse auf den Stand zur Zeit t (Sekunden) setzen, inkl. Geschwindigkeit für saubere Stöße */
export function updateMovers(movers: Mover[], t: number) {
  for (const m of movers) {
    const p = m.piece;
    const om = Math.PI * 2 * p.freq;
    const ph = p.phase ?? 0;
    const off = _v.set(...p.offset);
    const vel = new THREE.Vector3();
    _w.set(0, 0, 0);
    if (p.motion === 'spin') {
      _axis.set(0, 1, 0).applyQuaternion(m.q0);
      _q.copy(m.q0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (om * t + ph) % (Math.PI * 2)));
      _w.copy(_axis).multiplyScalar(om);
    } else if (p.motion === 'swing') {
      _axis.set(0, 0, 1).applyQuaternion(m.q0);
      const th = p.amp * Math.sin(om * t + ph);
      _q.copy(m.q0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), th));
      _w.copy(_axis).multiplyScalar(p.amp * om * Math.cos(om * t + ph));
    } else if (p.motion === 'flip') {
      _axis.set(0, 1, 0).applyQuaternion(m.q0);
      const { angle, speed } = flipAt(t * p.freq + ph / (Math.PI * 2), p.amp, 1 / p.freq);
      _q.copy(m.q0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle));
      _w.copy(_axis).multiplyScalar(speed);
    } else {
      _q.copy(m.q0);
      off.x += p.amp * Math.sin(om * t + ph);
      vel.set(1, 0, 0).applyQuaternion(m.q0).multiplyScalar(p.amp * om * Math.cos(om * t + ph));
    }
    off.applyQuaternion(_q);
    if (p.motion !== 'slide') vel.crossVectors(_w, off);
    const pos = off.add(m.anchor);
    m.body.position.set(pos.x, pos.y, pos.z);
    m.body.quaternion.set(_q.x, _q.y, _q.z, _q.w);
    m.body.velocity.set(vel.x, vel.y, vel.z);
    m.body.angularVelocity.set(_w.x, _w.y, _w.z);
    m.mesh.position.copy(pos);
    m.mesh.quaternion.copy(_q);
  }
}

/** Erdsockel unter einer Bodenplatte bis hinunter zum Gelände */
function buildEarth(p: BoxPiece, out: BuiltHole) {
  const tmp = new THREE.Mesh(new THREE.BoxGeometry(...p.size));
  tmp.position.set(...p.pos);
  if (p.quat) tmp.quaternion.set(...p.quat);
  tmp.updateMatrixWorld();
  const bb = new THREE.Box3().setFromObject(tmp);
  const top = bb.min.y + 0.02;
  if (top <= GROUND_Y) return;
  const inset = 0.01;
  const w = bb.max.x - bb.min.x - inset * 2;
  const d = bb.max.z - bb.min.z - inset * 2;
  const h = top - GROUND_Y;
  const geo = new THREE.BoxGeometry(w, h, d);
  earthColors(geo, GROUND_Y, top);
  const mesh = new THREE.Mesh(geo, earthMat());
  mesh.position.set((bb.min.x + bb.max.x) / 2, GROUND_Y + h / 2, (bb.min.z + bb.max.z) / 2);
  mesh.receiveShadow = true;
  out.group.add(mesh);
}

let _earthMat: THREE.MeshLambertMaterial | null = null;
function earthMat() {
  return (_earthMat ??= lit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}

/** Erde: oben hell, unten dunkel */
function earthColors(geo: THREE.BufferGeometry, y0: number, y1: number) {
  geo.computeBoundingBox();
  const pos = geo.attributes.position;
  const top = new THREE.Color(MAP.earthTop);
  const bottom = new THREE.Color(MAP.earthBottom);
  const c = new THREE.Color();
  const colors: number[] = [];
  const offset = geo.boundingBox ? (geo.boundingBox.min.y + geo.boundingBox.max.y) / 2 : 0;
  for (let i = 0; i < pos.count; i++) {
    // BoxGeometry ist um 0 zentriert, Skirts liegen schon in Weltkoordinaten
    const y = pos.getY(i) - offset + (y0 + y1) / 2;
    const a = THREE.MathUtils.clamp((y - y0) / Math.max(0.01, y1 - y0), 0, 1);
    c.copy(bottom).lerp(top, a);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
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
  const mesh = new THREE.Mesh(geo, [surface === 'grass' && !p.color ? floorMaterial(false) : lambert(p.color ?? SURFACES[surface].color), lambert(MAP.earthTop)]);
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

/** Fahne der großen Finalrunde */
const GOLD = 0xf2c14e;
const goldCloth = new THREE.MeshLambertMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.35, side: THREE.DoubleSide });

/** Fahne mit Stange, Ursprung = Fuß der Stange */
export function flagModel(poleH: number, final = false): THREE.Group {
  // Fahnenstange mit Streifen, goldener Knauf, wehende Fahne
  const flagGroup = new THREE.Group();
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, poleH / stripes, 10), lambert(final ? GOLD : design().pole[i % 2]));
    seg.position.set(0, (i + 0.5) * (poleH / stripes), 0);
    seg.castShadow = true;
    flagGroup.add(seg);
  }
  const knob = fuse(design().hero(0.075));
  knob.position.set(0, poleH + 0.05, 0);
  flagGroup.add(knob);
  const W = 0.5, H = 0.32;
  const clothGeo = new THREE.PlaneGeometry(W, H, 14, 6).translate(W / 2, 0, 0);
  const base = clothGeo.attributes.position.array.slice() as Float32Array;
  const cloth = new THREE.Mesh(clothGeo, final ? goldCloth : flagMaterial());
  cloth.position.set(0.015, poleH - H / 2 - 0.02, 0);
  cloth.castShadow = true;
  flagGroup.add(cloth);
  // wehen: Welle läuft von der Stange nach außen
  /** Treffer: Richtung des Stoßes, Stärke 0..1; t0 = null, bis das nächste Bild die Zeit einträgt */
  let hit: { x: number; z: number; s: number; t0: number | null } | null = null;
  flagGroup.userData.shake = (x: number, z: number, s: number) => (hit = { x, z, s, t0: null });
  flagGroup.userData.update = (t: number) => {
    let flap = 0;
    if (hit) {
      hit.t0 ??= t;
      const age = t - hit.t0;
      // Stange zittert schnell und kurz, das Tuch schwingt länger nach
      const bend = Math.exp(-age * 3.2) * Math.sin(age * 34) * 0.1 * hit.s;
      flagGroup.rotation.set(hit.z * bend, 0, -hit.x * bend);
      flap = Math.exp(-age * 1.5) * hit.s;
      if (age > 3.5 || age < 0) {
        hit = null;
        flagGroup.rotation.set(0, 0, 0);
      }
    }
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      const k = x / W;
      pos.setZ(i, Math.sin(x * 9 - t * 6) * 0.06 * k + Math.sin(x * 14 - t * 19) * 0.07 * flap * k + Math.sin(y * 7 + t * 3) * 0.015 * k);
      pos.setY(i, y - k * k * 0.04);
    }
    pos.needsUpdate = true;
    clothGeo.computeVertexNormals();
  };
  return flagGroup;
}

function buildFlag(def: HoleDef, out: BuiltHole, realCup: boolean) {
  const [cx, cy, cz] = def.cup;
  if (!realCup) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 32), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(cx, cy + 0.003, cz);
    out.group.add(disc);
  }
  // Drehpunkt unten im Loch, damit die Stange bei einem Treffer wackeln kann
  const flag = flagModel(1.7, def.final);
  flag.position.set(cx, cy - CUP_DEPTH, cz);
  out.group.add(flag);
}

/** Zur Halfpipe hin läuft die Bande schmal aus, dort übernimmt der hochgezogene Rand */
const wallThickness = (t: TrackPiece, s: TrackSample) => WALL_T * (1 - 0.8 * smoothstep(s.pipe, 0, pipeLimit(s, wallHeight(t))));

function buildTrack(piece: TrackPiece, out: BuiltHole, addBody: (b: CANNON.Body, s: SurfaceId) => void) {
  const meshes = buildTrackMeshes(piece);
  const track: BuiltTrack = { piece, samples: meshes.samples, floorBodies: new Set() };
  const trackIndex = out.tracks.push(track) - 1;
  for (const f of meshes.floors) {
    // Physik in kleine Stücke teilen: große Dreiecksnetze machen jeden Physik-Schritt teuer
    for (const chunk of chunkTrimesh(f.positions, f.indices, 8 * (K - 1) * 2)) {
      const body = new CANNON.Body({ mass: 0, shape: chunk });
      addBody(body, f.surface);
      track.floorBodies.add(body);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(f.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(f.colors, 3));
    geo.setIndex(f.indices);
    geo.computeVertexNormals();
    geo.setAttribute('pp', new THREE.Float32BufferAttribute(f.pp, 3));
    const color = f.surface === 'grass' ? 0xffffff : SURFACES[f.surface].color;
    const mesh = new THREE.Mesh(geo, f.surface === 'grass' && !f.color ? floorMaterial(true) : new THREE.MeshLambertMaterial({ color, vertexColors: f.surface === 'grass', side: THREE.DoubleSide }));
    mesh.receiveShadow = true;
    mesh.userData.track = trackIndex;
    out.group.add(mesh);
    out.placeable.push(mesh);
  }
  buildSkirts(piece, meshes.samples, out);
  for (const w of meshes.walls) {
    for (const chunk of chunkTrimesh(w.physPositions, w.physIndices, 24)) {
      const body = new CANNON.Body({ mass: 0, shape: chunk });
      addBody(body, 'wall');
      out.bouncy.add(body);
    }
    const height = wallHeight(piece);
    const points = meshes.samples.slice(w.from, w.to + 1).map((t) => {
      const inner = -w.side * HALF_T, outer = inner + w.side * wallThickness(piece, t);
      const top = t.center.clone().addScaledVector(t.right, w.side * (t.width / 2 + HALF_T)).addScaledVector(t.up, height);
      return { top, up: t.up, right: t.right, from: Math.min(inner, outer), to: Math.max(inner, outer) };
    });
    wallLines?.push({ points, height, out: w.side });
  }
}

/** Dreiecksnetz in Stücke mit höchstens per Dreiecken teilen (Dreiecke liegen der Reihe nach entlang der Strecke) */
function chunkTrimesh(positions: number[], indices: number[], per: number): CANNON.Trimesh[] {
  const out: CANNON.Trimesh[] = [];
  const tris = indices.length / 3;
  for (let t0 = 0; t0 < tris; t0 += per) {
    const map = new Map<number, number>();
    const pos: number[] = [];
    const idx: number[] = [];
    for (let t = t0; t < Math.min(tris, t0 + per); t++)
      for (let k = 0; k < 3; k++) {
        const v = indices[t * 3 + k];
        let n = map.get(v);
        if (n === undefined) {
          n = pos.length / 3;
          map.set(v, n);
          pos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
        }
        idx.push(n);
      }
    out.push(new CANNON.Trimesh(pos, idx));
  }
  return out;
}

/** Erdwände an den Seiten und Enden der Strecke bis hinunter zum Gelände */
function buildSkirts(t: TrackPiece, samples: TrackSample[], out: BuiltHole) {
  const positions: number[] = [];
  const indices: number[] = [];
  let bridge = false;
  const add = (v: THREE.Vector3) => {
    positions.push(v.x, v.y, v.z, v.x, bridge ? v.y - BRIDGE_T : GROUND_Y, v.z);
  };
  const strip = (pts: THREE.Vector3[]) => {
    const base = positions.length / 3;
    for (const p of pts) add(p);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  };
  // Zusammenhängende Stücke ohne Lücken; Brücken bekommen nur einen flachen Unterbau auf Pfosten
  const kindOf = (s: TrackSample) => (t.segments[s.seg]?.gap ? 'gap' : t.segments[s.seg]?.bridge ? 'bridge' : 'solid');
  for (let from = 0, i = 1; i <= samples.length; i++) {
    if (i < samples.length && kindOf(samples[i]) === kindOf(samples[from])) continue;
    const kind = kindOf(samples[from]);
    const run = samples.slice(from, Math.min(i + 1, samples.length));
    from = i;
    if (kind === 'gap' || run.length < 2) continue;
    bridge = kind === 'bridge';
    skirtRun(run);
    if (bridge) buildBridge(t, run, samples, out);
  }
  function skirtRun(run: TrackSample[]) {
    /** Rand der Bahn an einer Stelle, unter einer Bande etwas weiter außen und dahinter versteckt */
    const rim = (s: TrackSample, side: number, wall: boolean) => {
      const edge = profile(s, side < 0 ? 0 : K - 1);
      if (!wall) return edge.addScaledVector(s.up, -0.002);
      return s.center.clone().addScaledVector(s.right, side * (s.width / 2 + wallThickness(t, s) - 0.01)).addScaledVector(s.up, 0.02 - WALL_DROP);
    };
    const walled = run.map((s, i) => {
      // die letzte Reihe gehört schon zum nächsten Abschnitt, zählt hier aber noch zu diesem
      const seg = i === run.length - 1 && i ? run[i - 1].seg : s.seg;
      return hasWall(t, s, seg);
    });
    for (const side of [-1, 1])
      strip(
        run.flatMap((s, i) => {
          const wall = walled[i];
          // wo die Bande anfängt oder aufhört, springt der Sockel an derselben Stelle zurück
          const before = i > 0 && walled[i - 1] !== wall ? [rim(s, side, !wall)] : [];
          return [...before, rim(s, side, wall)];
        }),
      );
    // Enden, bis unter die Banden
    for (const i of [0, run.length - 1]) {
      const s = run[i];
      const pts = Array.from({ length: K }, (_, j) => profile(s, j).addScaledVector(s.up, -0.02));
      if (walled[i]) {
        // unter der Bande tiefer, sonst flimmert ihr Ende
        const foot = (side: number) => s.center.clone().addScaledVector(s.right, (side * s.width) / 2).addScaledVector(s.up, 0.02 - WALL_DROP);
        pts.unshift(rim(s, -1, true), foot(-1));
        pts.push(foot(1), rim(s, 1, true));
      }
      strip(pts);
    }
  }
  if (!positions.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  let maxY = -Infinity;
  for (let i = 1; i < positions.length; i += 3) maxY = Math.max(maxY, positions[i]);
  earthColorsWorld(geo, GROUND_Y, Math.max(maxY, GROUND_Y + 0.5));
  const mesh = new THREE.Mesh(geo, earthMat());
  mesh.receiveShadow = true;
  out.group.add(mesh);
}

const BRIDGE_T = 0.35;

/** Unterseite und Pfosten einer Brücke. Pfosten lassen tiefer liegende Bahnen frei. */
function buildBridge(t: TrackPiece, run: TrackSample[], all: TrackSample[], out: BuiltHole) {
  const positions: number[] = [];
  const indices: number[] = [];
  run.forEach((s, i) => {
    for (const side of [-1, 1]) {
      const v = s.center.clone().addScaledVector(s.right, side * (s.width / 2 + (hasWall(t, s) ? wallThickness(t, s) - 0.01 : 0)));
      positions.push(v.x, v.y - BRIDGE_T + 0.02, v.z);
    }
    if (i) indices.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const wood = new THREE.MeshLambertMaterial({ color: MAP.wallTop, side: THREE.DoubleSide });
  out.group.add(new THREE.Mesh(geo, wood));
  let last = -Infinity;
  for (const s of run) {
    if (s.dist - last < 3) continue;
    last = s.dist;
    for (const side of [-1, 1]) {
      const v = s.center.clone().addScaledVector(s.right, side * (s.width / 2 - (hasWall(t, s) ? 0 : 0.15)));
      const top = v.y - BRIDGE_T;
      const blocked = all.some((o) => o.center.y < v.y - 0.8 && Math.hypot(o.center.x - v.x, o.center.z - v.z) < o.width / 2 + 0.35);
      if (blocked || top - GROUND_Y < 0.3) continue;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, top - GROUND_Y, 10), wood);
      post.position.set(v.x, (top + GROUND_Y) / 2, v.z);
      post.castShadow = true;
      out.group.add(post);
    }
  }
}

function earthColorsWorld(geo: THREE.BufferGeometry, y0: number, y1: number) {
  const pos = geo.attributes.position;
  const top = new THREE.Color(MAP.earthTop);
  const bottom = new THREE.Color(MAP.earthBottom);
  const c = new THREE.Color();
  const colors: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const a = THREE.MathUtils.clamp((pos.getY(i) - y0) / (y1 - y0), 0, 1);
    c.copy(bottom).lerp(top, Math.sqrt(a));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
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
    strength: z.strength,
    gain: z.gain ?? 1,
    height: z.height ?? [-0.1, 0.5],
    tag: z.tag,
    path: z.path?.map((v) => new THREE.Vector3(...v)),
    punch: z.punch,
  });
  if (z.visual === null) return;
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
