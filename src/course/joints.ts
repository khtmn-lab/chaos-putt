// Fügt alle Banden einer Bahn zu durchgehenden Zügen zusammen: Wo zwei Banden aufeinandertreffen, entsteht eine
// Ecke auf Gehrung statt zweier Enden, die sich überlappen oder eine Lücke lassen. Nur Grafik, die Physik bleibt je Bauteil.
import * as THREE from 'three';
import { decorate, railsAlong, wallMaterials, type PathPoint } from './trim';

/** So weit reicht eine Bande unter die Fahrbahn */
export const WALL_DROP = 0.3;
/** Halbe Dicke einer Bande */
export const HALF_T = 0.1;
/** Enden, die waagrecht und senkrecht näher beieinander liegen, gehören zusammen */
const SNAP = 0.3, SNAP_Y = 0.15;
/** Ab diesem Winkel ist es eine Ecke, darunter läuft die Bande einfach weiter */
const CORNER = THREE.MathUtils.degToRad(20);

export interface WallPoint {
  /** Mitte der Oberkante */
  top: THREE.Vector3;
  up: THREE.Vector3;
  /** Rechts in Laufrichtung */
  right: THREE.Vector3;
  /** Linke und rechte Kante, gemessen entlang right */
  from: number;
  to: number;
}

export interface WallLine {
  points: WallPoint[];
  height: number;
  /** Auf welcher Seite außen ist (1 = rechts), 0 = unbekannt */
  out: 1 | -1 | 0;
}

interface Row extends WallPoint {
  /** Hier beginnt nach einer Ecke eine neue Seite */
  corner: boolean;
}

const flip = (l: WallLine): WallLine => ({
  ...l,
  out: -l.out as WallLine['out'],
  points: l.points.map((p) => ({ ...p, right: p.right.clone().negate(), from: -p.to, to: -p.from })).reverse(),
});

/** Laufrichtung am Anfang bzw. Ende */
const heading = (p: WallPoint) => new THREE.Vector3().crossVectors(p.up, p.right).setY(0).normalize();

/** Jedes Ende mit dem nächsten passenden Ende verbinden. Ende = 2 * Nummer der Bande + (0 Anfang, 1 Schluss) */
function pair(lines: WallLine[]): number[] {
  const ends = lines.flatMap((l) => [l.points[0].top, l.points[l.points.length - 1].top]);
  const found: [d: number, a: number, b: number][] = [];
  ends.forEach((a, i) => {
    for (let j = i + 1; j < ends.length; j++) {
      if (i >> 1 === j >> 1) continue;
      const d = Math.hypot(a.x - ends[j].x, a.z - ends[j].z);
      if (d < SNAP && Math.abs(a.y - ends[j].y) < SNAP_Y) found.push([d, i, j]);
    }
  });
  const mate: number[] = ends.map(() => -1);
  for (const [, a, b] of found.sort((p, q) => p[0] - q[0])) if (mate[a] < 0 && mate[b] < 0) [mate[a], mate[b]] = [b, a];
  return mate;
}

/** Ecke zwischen dem Ende a und dem Anfang b, oder null, wenn es (fast) geradeaus weitergeht */
function miter(a: WallPoint, b: WallPoint): WallPoint | null {
  const u = heading(a), v = heading(b);
  if (u.angleTo(v) < CORNER) return null;
  const mid = a.top.clone().add(b.top).multiplyScalar(0.5);
  // Schnittpunkt der beiden Mittellinien
  const cross = u.x * v.z - u.z * v.x;
  if (Math.abs(cross) > 0.2) {
    const t = ((b.top.x - a.top.x) * v.z - (b.top.z - a.top.z) * v.x) / cross;
    if (Math.abs(t) < SNAP * 2) mid.set(a.top.x + u.x * t, mid.y, a.top.z + u.z * t);
  }
  const right = a.right.clone().add(b.right).divideScalar(Math.max(0.3, 1 + a.right.dot(b.right)));
  return { top: mid, up: a.up.clone().add(b.up).normalize(), right, from: (a.from + b.from) / 2, to: (a.to + b.to) / 2 };
}

/** Alle Banden der Bahn zeichnen */
export function buildWalls(lines: WallLine[]): THREE.Group {
  const group = new THREE.Group();
  const mate = pair(lines);
  const used = new Set<number>();
  const chain = (first: number) => {
    // first = Ende, an dem der Zug beginnt
    const parts: WallLine[] = [];
    let end = first;
    let closed = false;
    for (;;) {
      const i = end >> 1;
      used.add(i);
      parts.push(end % 2 ? flip(lines[i]) : lines[i]);
      const next = mate[end ^ 1];
      if (next < 0) break;
      if (used.has(next >> 1)) {
        closed = next === first;
        break;
      }
      end = next;
    }
    group.add(buildChain(parts, closed));
  };
  mate.forEach((m, end) => m < 0 && !used.has(end >> 1) && chain(end));
  lines.forEach((_, i) => !used.has(i) && chain(i * 2));
  return group;
}

function buildChain(parts: WallLine[], closed: boolean): THREE.Group {
  const rows: Row[] = [];
  parts.forEach((part, i) => {
    const pts = [...part.points];
    const join = (at: number) => {
      const other = parts[(i + at + parts.length) % parts.length];
      if (parts.length < 2 || (!closed && (i + at < 0 || i + at >= parts.length))) return null;
      return at < 0 ? miter(other.points[other.points.length - 1], pts[0]) : miter(pts[pts.length - 1], other.points[0]);
    };
    const [a, b] = [join(-1), join(1)];
    if (a) pts[0] = a;
    if (b) pts[pts.length - 1] = b;
    pts.forEach((p, k) => rows.push({ ...p, corner: k === 0 && !!a }));
  });
  // Rundweg ohne Ecke am Anfang: zurück zum ersten Punkt
  if (closed && !rows[0].corner) rows.push({ ...rows[0] });

  const height = parts[0].height;
  let vote = parts.reduce((s, p) => s + p.out, 0);
  if (!vote) {
    // nur einzelne Banden: außen ist die Seite, die vom Mittelpunkt wegzeigt
    const c = rows.reduce((s, r) => s.add(r.top), new THREE.Vector3()).divideScalar(rows.length);
    vote = rows.reduce((s, r) => s + Math.sign(r.top.clone().sub(c).dot(r.right)), 0);
  }
  const side = vote < 0 ? -1 : 1;
  let dist = 0;
  const path: PathPoint[] = rows.map((r, i) => {
    if (i) dist += r.top.distanceTo(rows[i - 1].top);
    return { p: r.top.clone().addScaledVector(r.up, -height), up: r.up, out: r.right.clone().multiplyScalar(side), dist };
  });

  const g = new THREE.Group();
  g.add(bandMesh(rows, path, height, closed), railsAlong(path, height));
  const starts = rows.flatMap((r, i) => (i === 0 || r.corner ? [i] : []));
  starts.forEach((s, k) => {
    const last = k === starts.length - 1;
    decorate(path.slice(s, last ? undefined : starts[k + 1]), height, rows[s].corner, !last || (closed && rows[0].corner));
  });
  return g;
}

/** Körper der Bande: Seiten, Oberkante und Unterseite, an offenen Enden ein Deckel */
function bandMesh(rows: Row[], path: PathPoint[], h: number, closed: boolean) {
  const pos: number[] = [], pp: number[] = [], index: number[] = [];
  const low = h + WALL_DROP;
  const section = rows.map((r) => {
    const at = (side: number, down: number) => r.top.clone().addScaledVector(r.right, side).addScaledVector(r.up, -down);
    return [at(r.from, low), at(r.from, 0), at(r.to, 0), at(r.to, low)];
  });
  // Höhe im Muster des Belags, läuft einmal um den Querschnitt
  const v = [-WALL_DROP, h, h + HALF_T * 2, h * 2 + HALF_T * 2 + WALL_DROP, h * 2 + HALF_T * 4 + WALL_DROP];
  const strip = (f: number) => {
    const base = pos.length / 3;
    section.forEach((s, i) => {
      for (const k of [0, 1]) {
        pos.push(...s[(f + k) % 4].toArray());
        pp.push(path[i].dist, v[f + k] + 0.001, 0);
      }
      // an einer Ecke liegen zwei Reihen aufeinander, damit die Kante scharf bleibt
      if (!i || rows[i].corner) return;
      const a = base + i * 2 - 2, b = a + 1, c = a + 2, d = a + 3;
      index.push(a, c, b, b, c, d);
    });
  };
  strip(1);
  const topEnd = index.length;
  strip(0);
  strip(2);
  strip(3);
  if (!closed)
    for (const s of [section[0], section[section.length - 1]]) {
      const base = pos.length / 3;
      s.forEach((p, i) => {
        pos.push(...p.toArray());
        pp.push(i > 1 ? HALF_T * 2 : 0, i % 3 ? h : -WALL_DROP, 0);
      });
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('pp', new THREE.Float32BufferAttribute(pp, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.addGroup(0, topEnd, 1);
  geo.addGroup(topEnd, index.length - topEnd, 0);
  const mesh = new THREE.Mesh(geo, wallMaterials());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
