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
  /** Banden: Innenfläche für die Physik, Volumen für die Grafik */
  walls: { physPositions: number[]; physIndices: number[]; visPositions: number[]; visIndices: number[]; visColors: number[]; visPP: number[]; topFrom: number[]; from: number; to: number; side: 1 | -1 }[];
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
  const raw = samples.map((s) => (t.segments[s.seg]?.kind === 'pipe' ? 1 : 0));
  const varied = t.segments.some((s) => s.width !== undefined);
  const widths = samples.map((s) => t.segments[s.seg]?.width ?? t.width);
  for (let i = 0; i < samples.length; i++) {
    let sum = 0;
    let wide = 0;
    let n = 0;
    for (let j = 0; j < samples.length; j++) {
      if (Math.abs(samples[j].dist - samples[i].dist) <= BLEND / 2) {
        sum += raw[j];
        wide += widths[j];
        n++;
      }
    }
    const p = sum / n;
    samples[i].pipe = p * p * (3 - 2 * p); // smoothstep
    if (varied) samples[i].width = wide / n;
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

  // Banden: zusammenhängende Läufe mit walls=true und (fast) flachem Profil
  const hasWall = (i: number) => !!t.segments[samples[i].seg]?.walls && !isGap(i) && samples[i].pipe < 0.05;
  const wallH = t.wallHeight ?? 0.45;
  let runStart = -1;
  for (let i = 0; i <= samples.length; i++) {
    const on = i < samples.length && hasWall(i);
    if (on && runStart < 0) runStart = i;
    if (!on && runStart >= 0) {
      // vor einer Lücke bis genau an die Kante bauen
      const end = i < samples.length && isGap(i) ? i : i - 1;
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
  const WALL_SIDE = new THREE.Color(1, 1, 1), WALL_TOP = WALL_SIDE;
  const T = 0.2;
  const physPositions: number[] = [];
  const physIndices: number[] = [];
  const visPositions: number[] = [];
  const visColors: number[] = [];
  const visIndices: number[] = [];
  const push = (arr: number[], v: THREE.Vector3) => arr.push(v.x, v.y, v.z);
  // Querschnitt pro Probe: innen unten, innen oben, außen oben, außen unten
  const rows: THREE.Vector3[][] = [];
  for (let i = from; i <= to; i++) {
    const s = samples[i];
    const half = s.width / 2;
    const edge = s.center.clone().addScaledVector(s.right, side * half);
    const outer = s.center.clone().addScaledVector(s.right, side * (half + T));
    const lowIn = edge.clone().addScaledVector(s.up, -0.3);
    const highIn = edge.clone().addScaledVector(s.up, h);
    rows.push([lowIn, highIn, outer.clone().addScaledVector(s.up, h), outer.clone().addScaledVector(s.up, -0.3)]);
    push(physPositions, lowIn);
    push(physPositions, highIn);
  }
  const n = rows.length;
  for (let r = 0; r < n - 1; r++) {
    const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
    // Innenfläche zeigt zur Fahrbahn
    if (side === 1) physIndices.push(a, b, c, b, d, c);
    else physIndices.push(a, c, b, b, c, d);
  }
  // Grafik: jede Fläche mit eigenen Ecken (saubere, flache Schattierung), Deckel an den Enden
  const visPP: number[] = [];
  const topFrom: number[] = [];
  const quadStrip = (f: number, color: THREE.Color) => {
    if (f === 1) topFrom.push(visIndices.length);
    const base = visPositions.length / 3;
    for (const row of rows) {
      push(visPositions, row[f]);
      push(visPositions, row[(f + 1) % 4]);
      const d = samples[from + rows.indexOf(row)].dist;
      const hs = [-0.3, h, h + T, h + T + 0.3 + h];
      visPP.push(d, hs[f] + 0.001, 0, d, hs[f + 1] + 0.001, 0);
      visColors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }
    for (let r = 0; r < n - 1; r++) {
      const a = base + r * 2, b = a + 1, c = a + 2, d = a + 3;
      visIndices.push(a, c, b, b, c, d);
    }
  };
  quadStrip(0, WALL_SIDE); // innen
  quadStrip(1, WALL_TOP); // oben
  topFrom.push(visIndices.length);
  quadStrip(2, WALL_SIDE); // außen
  for (const row of [rows[0], rows[n - 1]]) {
    const base = visPositions.length / 3;
    for (const v of row) {
      push(visPositions, v);
      visPP.push(0, v.y, 0);
      visColors.push(WALL_SIDE.r, WALL_SIDE.g, WALL_SIDE.b);
    }
    visIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { physPositions, physIndices, visPositions, visIndices, visColors, visPP, topFrom, from, to, side };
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
