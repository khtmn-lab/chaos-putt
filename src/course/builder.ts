// Bausteine zum Beschreiben von Bahnen. Jede Funktion gibt Pieces zurück,
// die einfach in das `pieces`-Array einer Bahn gestreut werden: pieces: [...straight(...), ...arc(...)]
import * as THREE from 'three';
import type { BoxPiece, BumperPiece, Piece, Quat, SpinnerPiece, SurfaceId, Vec3 } from './types';

export const FLOOR_T = 0.5;
export const WALL_T = 0.2;
export const WALL_H = 0.4;

type WallSides = 'both' | 'left' | 'right' | 'none';

export interface TrackOpts {
  /** Breite der Fahrbahn (Standard 3) */
  width?: number;
  /** Welche Seiten Banden bekommen (Standard 'both'). Links/rechts in Fahrtrichtung. */
  walls?: WallSides;
  wallHeight?: number;
  surface?: SurfaceId;
  color?: number;
}

const toQuat = (q: THREE.Quaternion): Quat => [q.x, q.y, q.z, q.w];

/** Drehung für eine Strecke, die in Richtung (dx, dy, dz) zeigt (lokale +z-Achse = Fahrtrichtung) */
function orient(dx: number, dy: number, dz: number, roll = 0): THREE.Quaternion {
  const yaw = Math.atan2(dx, dz);
  const pitch = -Math.atan2(dy, Math.hypot(dx, dz));
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
}

/** Achsparallele, flache Bodenplatte zwischen x1..x2 / z1..z2, Oberkante auf Höhe y */
export function floor(x1: number, z1: number, x2: number, z2: number, y = 0, surface?: SurfaceId): BoxPiece {
  return {
    type: 'box',
    role: 'floor',
    pos: [(x1 + x2) / 2, y - FLOOR_T / 2, (z1 + z2) / 2],
    size: [Math.abs(x2 - x1), FLOOR_T, Math.abs(z2 - z1)],
    surface,
  };
}

/** Einzelne Bande von (ax, az) nach (bx, bz) */
export function wall(ax: number, az: number, bx: number, bz: number, height = WALL_H, base = 0, surface?: SurfaceId): BoxPiece {
  const len = Math.hypot(bx - ax, bz - az) + WALL_T;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(bx - ax, bz - az), 0));
  return {
    type: 'box',
    role: 'wall',
    pos: [(ax + bx) / 2, base + height / 2, (az + bz) / 2],
    size: [WALL_T, height, len],
    quat: toQuat(q),
    surface,
  };
}

/** Bande neben einer Rampe von a nach b, um side nach x versetzt. Schließt oben und unten an Banden gleicher Höhe an. */
export function slopeWall(side: number, a: Vec3, b: Vec3, height = WALL_H): BoxPiece {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const q = orient(d.x, d.y, d.z);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const mid = new THREE.Vector3((a[0] + b[0]) / 2 + side, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).addScaledVector(up, height / 2);
  return { type: 'box', role: 'wall', pos: mid.toArray() as Vec3, size: [WALL_T, height, d.length() + WALL_T], quat: toQuat(q) };
}

/** Banden entlang eines Umrisses. closed = letzter Punkt wird mit dem ersten verbunden. */
export function walls(points: [number, number][], height = WALL_H, base = 0, closed = true): BoxPiece[] {
  const out: BoxPiece[] = [];
  const n = closed ? points.length : points.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[(i + 1) % points.length];
    out.push(wall(ax, az, bx, bz, height, base));
  }
  return out;
}

/**
 * Gerades Streckenstück von a nach b (Punkte = Mitte der Fahrbahn auf Bodenhöhe).
 * Unterschiedliche Höhen ergeben automatisch eine Rampe.
 */
export function straight(a: Vec3, b: Vec3, opts: TrackOpts = {}, overlap = 0): Piece[] {
  const width = opts.width ?? 3;
  const sides = opts.walls ?? 'both';
  const wallH = opts.wallHeight ?? WALL_H;
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(dx, dy, dz);
  const q = orient(dx, dy, dz);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const right = new THREE.Vector3(-1, 0, 0).applyQuaternion(q); // rechts in Fahrtrichtung
  const mid = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);

  const pieces: Piece[] = [];
  const floorCenter = mid.clone().addScaledVector(up, -FLOOR_T / 2);
  pieces.push({
    type: 'box',
    role: 'floor',
    pos: floorCenter.toArray() as Vec3,
    size: [width, FLOOR_T, len + overlap],
    quat: toQuat(q),
    surface: opts.surface,
    color: opts.color,
  });
  const addWall = (side: 1 | -1) => {
    const c = mid
      .clone()
      .addScaledVector(right, side * (width / 2 + WALL_T / 2))
      .addScaledVector(up, wallH / 2 - FLOOR_T / 2);
    pieces.push({ type: 'box', role: 'wall', pos: c.toArray() as Vec3, size: [WALL_T, wallH + FLOOR_T, len + overlap], quat: toQuat(q) });
  };
  if (sides === 'both' || sides === 'right') addWall(1);
  if (sides === 'both' || sides === 'left') addWall(-1);
  return pieces;
}

/**
 * Kurve als Kreisbogen um (cx, cz). Winkel in Radiant, gemessen wie atan2(z, x).
 * Höhe kann sich von y1 nach y2 ändern (Wendel-Rampe).
 */
export function arc(
  cx: number,
  cz: number,
  radius: number,
  fromAngle: number,
  toAngle: number,
  y1: number,
  y2 = y1,
  opts: TrackOpts = {},
  segments = 10,
): Piece[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ang = fromAngle + (toAngle - fromAngle) * t;
    pts.push([cx + Math.cos(ang) * radius, y1 + (y2 - y1) * t, cz + Math.sin(ang) * radius]);
  }
  const out: Piece[] = [];
  const width = opts.width ?? 3;
  // Überlappung, damit an den Außenkanten keine Lücken entstehen
  const overlap = (width / 2 + WALL_T) * Math.abs(toAngle - fromAngle) / segments + 0.05;
  for (let i = 0; i < segments; i++) out.push(...straight(pts[i], pts[i + 1], opts, overlap));
  return out;
}

/**
 * Halfpipe-Rinne von a nach b (Punkte = tiefster Punkt der Rinne).
 * Der Ball kann an den Seiten hochrollen.
 */
export function halfpipe(a: Vec3, b: Vec3, radius = 1.6, opts: { surface?: SurfaceId; color?: number; strips?: number; spreadDeg?: number } = {}): Piece[] {
  const strips = opts.strips ?? 14;
  const spread = ((opts.spreadDeg ?? 200) * Math.PI) / 180; // >180° = Ränder biegen sich leicht nach innen
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(dx, dy, dz);
  const base = orient(dx, dy, dz);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(base);
  const axis = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).addScaledVector(up, radius);
  const stripW = 2 * radius * Math.sin(spread / strips / 2) + 0.06;
  const out: Piece[] = [];
  for (let i = 0; i < strips; i++) {
    const phi = -spread / 2 + (spread * (i + 0.5)) / strips;
    const rollQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), phi);
    const q = base.clone().multiply(rollQ);
    // Mittelpunkt des Streifens: vom Achsenmittelpunkt aus nach "unten" im gedrehten Rahmen
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(q);
    const c = axis.clone().addScaledVector(down, radius + FLOOR_T / 4);
    out.push({
      type: 'box',
      role: 'floor', // Rinne ist Fahrbahn, keine federnde Bande
      pos: c.toArray() as Vec3,
      size: [stripW, FLOOR_T / 2, len],
      quat: toQuat(q),
      surface: opts.surface ?? 'grass',
      color: opts.color,
    });
  }
  return out;
}

export function bumper(x: number, y: number, z: number, radius = 0.4, height = WALL_H): BumperPiece {
  return { type: 'bumper', pos: [x, y, z], radius, height, surface: 'bumper' };
}

export function spinner(x: number, y: number, z: number, length = 2.7, speed = 1.4): SpinnerPiece {
  return { type: 'spinner', pos: [x, y, z], length, speed };
}
