// Erzeugt aus einer TrackPiece-Beschreibung ein nahtloses Dreiecksnetz für Boden und Banden.
import * as THREE from 'three';
import type { SurfaceId, TrackPiece, Vec3 } from './types';
import { MAP } from './theme';

/** Punkte pro Querschnitt (ungerade, damit es eine Mittellinie gibt) */
export const K = 23;
/** Abstand der Querschnitte entlang der Strecke in Metern */
const STEP = 0.35;
/** Länge der weichen Überblendung zwischen flach und Halfpipe und zwischen zwei Breiten */
const BLEND = 4;

export interface TrackSample {
  center: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  dist: number;
  seg: number;
  pipe: number; // 0 = flach, 1 = Halfpipe
  /** Breite der Fahrbahn an dieser Stelle */
  width: number;
}

export interface TrackMeshes {
  /** Boden-Netze, gruppiert nach Untergrund (jedes ein eigener Physik-Körper) */
  floors: { surface: SurfaceId; color?: number; positions: number[]; indices: number[]; colors: number[]; pp: number[] }[];
  /** Banden: Innenfläche für die Physik, die Grafik entsteht in joints.ts */
  walls: { physPositions: number[]; physIndices: number[]; from: number; to: number; side: 1 | -1 }[];
  samples: TrackSample[];
}

export function sampleTrack(t: TrackPiece): TrackSample[] {
  const pts = t.points.map((p) => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const nSeg = pts.length - 1;
  const samples: TrackSample[] = [];
  let dist = 0;
  let prev: THREE.Vector3 | null = null;
  for (let k = 0; k < nSeg; k++) {
    const len = pts[k].distanceTo(pts[k + 1]);
    const m = Math.max(2, Math.ceil(len / STEP));
    for (let i = 0; i < m || (k === nSeg - 1 && i === m); i++) {
      const tt = (k + i / m) / nSeg;
      const center = curve.getPoint(tt);
      const tangent = curve.getTangent(tt).normalize();
      if (prev) dist += center.distanceTo(prev);
      prev = center.clone();
      let right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0));
      if (right.lengthSq() < 1e-6) right = new THREE.Vector3(1, 0, 0);
      right.normalize();
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
      samples.push({ center, right, up, dist, seg: Math.min(k, nSeg - 1), pipe: 0, width: t.width });
    }
  }
  // Halfpipe-Anteil weich überblenden
  const varied = t.segments.some((s) => s.width !== undefined);
  const total = dist;
  const starts = t.segments.map((_, k) => samples.find((s) => s.seg === k)?.dist ?? total);
  for (const s of samples) {
    // Anteil jedes Abschnitts an dem Stück Strecke rund um diese Stelle
    const from = Math.max(0, s.dist - BLEND / 2), to = Math.min(total, s.dist + BLEND / 2);
    let pipe = 0;
    let wide = 0;
    t.segments.forEach((seg, k) => {
      const share = Math.max(0, Math.min(to, starts[k + 1] ?? total) - Math.max(from, starts[k])) / (to - from);
      if (seg.kind === 'pipe') pipe += share;
      wide += share * (seg.width ?? t.width);
    });
    s.pipe = pipe * pipe * (3 - 2 * pipe); // smoothstep
    if (varied) s.width = wide;
  }
  return samples;
}

/** Querschnittspunkt j (0..K-1) einer Probe: seitlicher Versatz und Höhe */
export function profile(s: TrackSample, j: number): THREE.Vector3 {
  const { width } = s;
  const a = j / (K - 1);
  const half = width / 2;
  const theta = (a - 0.5) * Math.PI;
  const lateral = (a - 0.5) * width * (1 - s.pipe) + Math.sin(theta) * half * s.pipe;
  const h = (half - Math.cos(theta) * half) * s.pipe;
  return s.center.clone().addScaledVector(s.right, lateral).addScaledVector(s.up, h);
}

export const wallHeight = (t: TrackPiece) => t.wallHeight ?? 0.45;
/** Halfpipe-Anteil, ab dem der hochgezogene Rand so hoch ist wie die Bande */
export const pipeLimit = (s: TrackSample, h: number) => Math.min(1, h / (s.width / 2));

/** Steht an dieser Stelle eine Bande? Zur Halfpipe hin so lange, bis der Rand der Rinne ihre Höhe erreicht */
export function hasWall(t: TrackPiece, s: TrackSample, seg = s.seg): boolean {
  const o = t.segments[seg];
  if (!o || o.gap) return false;
  const walls = o.kind === 'pipe' ? nextToWall(t, seg) : !!o.walls;
  return walls && s.pipe < pipeLimit(s, wallHeight(t));
}

/** Grenzt der Halfpipe-Abschnitt an einen flachen mit Banden? */
const nextToWall = (t: TrackPiece, seg: number) => [seg - 1, seg + 1].some((i) => t.segments[i]?.kind === 'flat' && !!t.segments[i].walls && !t.segments[i].gap);

export function buildTrackMeshes(t: TrackPiece): TrackMeshes {
  const samples = sampleTrack(t);
  const out: TrackMeshes = { floors: [], walls: [], samples };

  // Boden in Läufe gleichen Untergrunds aufteilen; Läufe teilen sich die Grenz-Reihe → nahtlos
  const surfAt = (i: number) => t.segments[samples[i].seg]?.surface ?? 'grass';
  const isGap = (i: number) => !!t.segments[samples[i].seg]?.gap;
  let start = 0;
  for (let i = 1; i <= samples.length; i++) {
    if (i === samples.length || surfAt(i) !== surfAt(start) || isGap(i) !== isGap(start)) {
      const end = Math.min(i, samples.length - 1);
      const seg = t.segments[samples[start].seg];
      if (!seg?.gap) out.floors.push(floorRun(samples, start, end, surfAt(start), seg?.color));
      start = i;
    }
  }

  // Banden: zusammenhängende Läufe mit walls=true
  const wallH = wallHeight(t);
  let runStart = -1;
  for (let i = 0; i <= samples.length; i++) {
    const on = i < samples.length && hasWall(t, samples[i]);
    if (on && runStart < 0) runStart = i;
    if (!on && runStart >= 0) {
      // bis genau an die Grenze des Abschnitts bauen
      const end = Math.min(i, samples.length - 1);
      if (end > runStart) {
        out.walls.push(wallRun(samples, runStart, end, wallH, 1));
        out.walls.push(wallRun(samples, runStart, end, wallH, -1));
      }
      runStart = -1;
    }
  }
  return out;
}

function floorRun(samples: TrackSample[], from: number, to: number, surface: SurfaceId, color?: number) {
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const pp: number[] = [];
  const base = new THREE.Color(color ?? MAP.fairway);
  const wallSide = new THREE.Color(MAP.wall);
  const wallTop = new THREE.Color(MAP.wallTop);
  const c = new THREE.Color();
  for (let i = from; i <= to; i++) {
    const s = samples[i];
    // leichte Streifen entlang der Strecke für ein Gefühl von Tempo
    // Mähstreifen wie auf einem Golfplatz
    const stripe = Math.floor(s.dist / 2) % 2 === 0 ? 1.04 : 0.9;
    for (let j = 0; j < K; j++) {
      const v = profile(s, j);
      positions.push(v.x, v.y, v.z);
      pp.push((j / (K - 1) - 0.5) * s.width * (1 + 0.57 * s.pipe), 0, s.dist);
      c.copy(base).multiplyScalar(stripe);
      // Halfpipe im Stil der Bahn: gleiche Fläche, oben eine Kante wie die Banden (orange, creme Rand)
      if (!color && s.pipe > 0) {
        const edge = Math.min(j, K - 1 - j);
        if (edge === 0) c.lerp(wallTop, s.pipe);
        else if (edge === 1) c.lerp(wallSide, s.pipe);
      }
      colors.push(c.r, c.g, c.b);
    }
  }
  const rows = to - from + 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let j = 0; j < K - 1; j++) {
      const a = r * K + j;
      const b = a + 1;
      const c = a + K;
      const d = c + 1;
      // Dreiecke so gewunden, dass die Normale nach oben zeigt
      indices.push(a, b, c, b, d, c);
    }
  }
  return { surface, color, positions, indices, colors, pp };
}


function wallRun(samples: TrackSample[], from: number, to: number, h: number, side: 1 | -1) {
  const physPositions: number[] = [];
  const physIndices: number[] = [];
  for (let i = from; i <= to; i++) {
    const s = samples[i];
    const edge = s.center.clone().addScaledVector(s.right, (side * s.width) / 2);
    for (const y of [-0.3, h]) physPositions.push(...edge.clone().addScaledVector(s.up, y).toArray());
  }
  for (let r = 0; r < to - from; r++) {
    const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
    // Innenfläche zeigt zur Fahrbahn
    if (side === 1) physIndices.push(a, b, c, b, d, c);
    else physIndices.push(a, c, b, b, c, d);
  }
  return { physPositions, physIndices, from, to, side };
}

/** Höhe/Normal-Hilfe für Platzierungen außerhalb: nächstgelegene Probe */
export function nearestSample(samples: TrackSample[], p: Vec3): TrackSample {
  const v = new THREE.Vector3(...p);
  let best = samples[0];
  let bd = Infinity;
  for (const s of samples) {
    const d = s.center.distanceToSquared(v);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}
