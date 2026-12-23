// Baukasten für Kampagnen-Löcher: Ein Loch wird wie ein Weg beschrieben, den man abläuft
// (geradeaus, Kurve, Lücke, Platz), am Ende kommt das Grün. Daraus entsteht eine normale HoleDef.
//
// Winkel in Grad, links = positiv. "side" ist der Abstand von der Mitte in Metern, rechts = positiv.
import * as THREE from 'three';
import { CUP_DEPTH, GROUND_Y } from '../build';
import { floor, wall } from '../builder';
import { itemQuat } from '../items';
import { trackPointAt } from '../terrain';
import { sampleTrack, type TrackSample } from '../track';
import { finaleFixtures, finalePieces, type FinaleKind } from './finale';
import { harden, type HardStyle } from './hard';
import { CUP_PLATE, hillHeight, mound, type Hill } from '../mound';
import type { HoleDef, ItemType, Piece, PlacedItem, Quat, SurfaceId, TrackPiece, TrackSegment, Vec3 } from '../types';

const WALL_H = 0.5;
/** So liegt eine Bodenplatte minimal unter der anschließenden Strecke (kein Flimmern, keine Kante) */
const SINK = 0.003;
/** So dicht vor einem Platz ist eine Rampe schon wieder eben */
const EVEN = 0.25;
/** Gerades Stück zwischen einer Kurve und einem Platz, damit die Kante nicht schräg liegt */
const LEAD = 0.9;

/**
 * Etwas auf der Bahn: ein Gegenstand aus dem Party-Modus oder eines der einfachen Hindernisse
 * pin   = Bumper, size = Radius
 * post  = harter Pfosten, size = Radius
 * mill  = Drehmühle, size = Länge, speed = rad/s
 * gate  = Schiebetor quer zur Fahrt, size = Breite des Tors, speed = Fahrten pro Sekunde
 * bar   = feste Mauer quer zur Fahrt, size = Breite
 * finale = Wahrzeichen der Landschaft mit Tunnel, braucht eine waagrechte, achsparallele Gerade
 */
type Extra = 'pin' | 'post' | 'mill' | 'gate' | 'bar' | 'finale';
export interface Thing {
  type: ItemType | Extra;
  /** Meter ab Beginn des Abschnitts */
  at: number;
  /** Mehr als die halbe Breite = steht neben der Bahn (z.B. Ventilator) */
  side?: number;
  /** Drehung gegenüber der Fahrtrichtung */
  yaw?: number;
  size?: number;
  speed?: number;
  finale?: FinaleKind;
}
export const thing = (type: Thing['type'], at: number, side = 0, more: Partial<Thing> = {}): Thing => ({ type, at, side, ...more });

export interface PathOpts {
  /** Höhenunterschied bis zum Ende des Abschnitts */
  up?: number;
  pipe?: boolean;
  /** Banden (Standard an) */
  walls?: boolean;
  surface?: SurfaceId;
  bridge?: boolean;
  on?: Thing[];
}

/** Gerade, die mitten durch das Wahrzeichen führt */
export const finale = (kind: FinaleKind, len = 14, at = len / 2): Step => go(len, { on: [thing('finale', at, 0, { finale: kind })] });

type Rect = [at1: number, side1: number, at2: number, side2: number];

export interface RoomOpts {
  on?: Thing[];
  surface?: SurfaceId;
  /** Loch im Boden, durch das der Ball fällt */
  pit?: Rect;
  /** Flächen mit anderem Untergrund */
  patches?: [SurfaceId, Rect][];
  /** Innenwände von Punkt zu Punkt */
  inner?: Rect[];
  /** Eingang um so viele Meter aus der Mitte versetzt (der Platz rückt nach rechts) */
  shift?: number;
  /** Welliger Boden: Hügel und Mulden, crown = Höhe rund ums Loch */
  hills?: Hill[];
  crown?: number;
}

export type Step =
  | { k: 'go'; len: number; o: PathOpts }
  | { k: 'turn'; deg: number; r: number; o: PathOpts }
  | { k: 'gap'; len: number; up: number }
  | { k: 'room'; d: number; w: number; exit: { dir: 0 | 90 | -90; at: number } | null; cup: [number, number] | null; o: RoomOpts };

export const go = (len: number, o: PathOpts = {}): Step => ({ k: 'go', len, o });
export const left = (deg: number, r: number, o: PathOpts = {}): Step => ({ k: 'turn', deg, r, o });
export const right = (deg: number, r: number, o: PathOpts = {}): Step => ({ k: 'turn', deg: -deg, r, o });
/** Lücke zum Drüberspringen. Kommt davor eine Rampe, fliegt der Ball in deren Richtung ab. */
export const gap = (len: number, up = 0): Step => ({ k: 'gap', len, up });
/** Platz, auf der Gegenseite geht es weiter (exit = seitlicher Versatz des Ausgangs) */
export const room = (d: number, w: number, o: RoomOpts = {}, exit = 0): Step => ({ k: 'room', d, w, exit: { dir: 0, at: exit }, cup: null, o });
/** Platz mit Ausgang nach links oder rechts, at = Meter ab Eingang */
export const roomLeft = (d: number, w: number, at: number, o: RoomOpts = {}): Step => ({ k: 'room', d, w, exit: { dir: 90, at }, cup: null, o });
export const roomRight = (d: number, w: number, at: number, o: RoomOpts = {}): Step => ({ k: 'room', d, w, exit: { dir: -90, at }, cup: null, o });
/** Grün mit dem Loch, immer der letzte Schritt */
export const green = (d = 5, w = 5.5, cup: [at: number, side: number] = [d * 0.62, 0], o: RoomOpts = {}): Step => ({ k: 'room', d, w, exit: null, cup, o });

export interface HoleOpts {
  /** Starthöhe */
  y?: number;
  boxes?: boolean;
}

const rad = THREE.MathUtils.degToRad;

let hardStyle: HardStyle | null = null;
/** Alle Löcher, die build beschreibt, in der schweren Fassung bauen */
export function buildHard(style: HardStyle, build: () => HoleDef[]): HoleDef[] {
  hardStyle = style;
  try {
    return build().map((h, i) => ({ ...h, par: style.par[i] }));
  } finally {
    hardStyle = null;
  }
}

export function hole(name: string, par: number, width: number, steps: Step[], opts: HoleOpts = {}): HoleDef {
  if (hardStyle) steps = harden(name, width, steps, hardStyle);
  const points: Vec3[] = [];
  const segments: TrackSegment[] = [];
  const pieces: Piece[] = [];
  /** Auf der Strecke liegende Dinge: erst platzieren, wenn die glatte Kurve feststeht */
  const onTrack: { t: Thing; p: THREE.Vector3; h: number }[] = [];
  const items: PlacedItem[] = [];
  const fixtures: (() => Piece[])[] = [];
  let x = 0, y = opts.y ?? 0, z = 0, h = 0;
  let cup: Vec3 | null = null;

  const fwd = (a = h): [number, number] => [-Math.sin(a), -Math.cos(a)];
  const add = (seg: TrackSegment) => {
    points.push([x, y, z]);
    if (points.length > 1) segments.push(seg);
  };
  const move = (d: number, dy = 0) => {
    const [fx, fz] = fwd();
    x += fx * d;
    z += fz * d;
    y += dy;
  };
  const itemId = () => `k${items.length}`;
  const place = (t: Thing, pos: Vec3, normal: Vec3, heading: number, W: number) => {
    const yaw = heading + rad(t.yaw ?? 0);
    const q = itemQuat(normal, yaw);
    const quat: Quat = [q.x, q.y, q.z, q.w];
    const lift = (up: number): Vec3 => [pos[0] + normal[0] * up, pos[1] + normal[1] * up, pos[2] + normal[2] * up];
    if (t.type === 'pin' || t.type === 'post')
      pieces.push({ type: 'bumper', pos: lift(-0.05), radius: t.size ?? 0.3, height: 0.5, surface: t.type === 'pin' ? 'bumper' : 'wall' });
    else if (t.type === 'mill') pieces.push({ type: 'spinner', pos, length: t.size ?? W - 0.7, speed: t.speed ?? 1.3 });
    else if (t.type === 'gate') {
      const w = t.size ?? 1.4;
      pieces.push({ type: 'mover', motion: 'slide', pos: lift(0.3), quat, size: [w, 0.5, 0.25], offset: [0, 0, 0], amp: Math.max(0, (W - w) / 2 - 0.08), freq: t.speed ?? 0.25, phase: pos[0] + pos[2] });
    } else if (t.type === 'bar') pieces.push({ type: 'box', role: 'wall', pos: lift(0.2), size: [t.size ?? 1.5, 0.6, 0.25], quat });
    else if (t.type === 'finale') {
      pieces.push(...finalePieces(t.finale!, pos, yaw, W));
      fixtures.push(() => finaleFixtures(t.finale!, pos, yaw));
    } else items.push({ id: itemId(), type: t.type, pos, normal, yaw, owner: '' });
  };

  add({ kind: 'flat' });
  let slope = 0;
  steps.forEach((s, si) => {
    const before = steps[si - 1];
    const after = steps[si + 1];
    if (s.k === 'go' || s.k === 'turn') {
      const o = s.o;
      const seg: TrackSegment = { kind: o.pipe ? 'pipe' : 'flat', walls: o.walls !== false, surface: o.surface, bridge: o.bridge };
      const up = o.up ?? 0;
      // Kurve direkt an einem Platz: etwas enger, dafür vorn und hinten gerade. Anfang und Ende bleiben, wo sie sind.
      const lead = s.k === 'turn' && (before?.k === 'room' || after?.k === 'room') ? LEAD : 0;
      const r = s.k === 'turn' ? s.r - lead / Math.tan(Math.abs(rad(s.deg)) / 2) : 0;
      const bend = s.k === 'turn' ? Math.abs(rad(s.deg)) * r : 0;
      const len = s.k === 'go' ? s.len : bend + 2 * lead;
      const at = [x, y, z, h] as const;
      /** Stelle nach d Metern in diesem Abschnitt */
      const locate = (d: number): [THREE.Vector3, number] => {
        const yy = at[1] + (up * d) / len;
        if (s.k === 'go') {
          const [fx, fz] = fwd(at[3]);
          return [new THREE.Vector3(at[0] + fx * d, yy, at[2] + fz * d), at[3]];
        }
        const sg = Math.sign(s.deg);
        const arc = THREE.MathUtils.clamp(d - lead, 0, bend);
        const a = at[3] + (sg * arc) / r;
        // Mittelpunkt der Kurve liegt seitlich (links bei positiver Drehung)
        const [fx, fz] = fwd(at[3]), [gx, gz] = fwd(a);
        const [lx, lz] = [-Math.cos(at[3]) * sg, Math.sin(at[3]) * sg];
        const before = Math.min(d, lead), beyond = Math.max(0, d - lead - bend);
        const cx = at[0] + fx * before + lx * r, cz = at[2] + fz * before + lz * r;
        return [new THREE.Vector3(cx + Math.cos(a) * sg * r + gx * beyond, yy, cz - Math.sin(a) * sg * r + gz * beyond), a];
      };
      const stops: number[] = [];
      if (s.k === 'go') {
        // Stützpunkte nah an den Enden halten Geraden gerade und Rampen eben
        const edge = Math.min(1.2, len / 3);
        if (len > 2.4 && (up === 0 || before?.k === 'gap')) stops.push(edge);
        if (len > 2.4 && (up === 0 || after?.k === 'gap' || after?.k === 'room')) stops.push(len - edge);
        // eine Rampe endet kurz vor dem Platz, damit sie eben hineinläuft
        if (len > 2.4 && up !== 0 && after?.k === 'room') stops.push(len - EVEN);
      } else {
        const n = Math.max(2, Math.ceil(Math.abs(s.deg) / 24));
        for (let i = lead ? 0 : 1; i < n + (lead ? 1 : 0); i++) stops.push(lead + (bend * i) / n);
      }
      stops.push(len);
      for (const d of stops) {
        const [p, a] = locate(d);
        [x, y, z, h] = [p.x, s.k === 'go' && up !== 0 && after?.k === 'room' && d >= len - EVEN ? at[1] + up : p.y, p.z, a];
        add(seg);
      }
      slope = up / len;
      for (const t of o.on ?? []) {
        const [p, a] = locate(t.at);
        onTrack.push({ t, p, h: a });
      }
    } else if (s.k === 'gap') {
      const seg: TrackSegment = { kind: 'flat', gap: true };
      const y1 = y + s.up;
      const run = Math.min(0.8, s.len / 3);
      move(run, slope * run);
      add(seg);
      move(s.len - 2 * run);
      y = y1;
      add(seg);
      move(run);
      add(seg);
      slope = 0;
    } else {
      buildRoom(s);
      slope = 0;
    }
  });

  function buildRoom(s: Extract<Step, { k: 'room' }>) {
    // auf die Achse einrasten, damit das Loch echt ausgespart werden kann
    const h0 = Math.round(h / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(h - h0) > 1e-3) throw new Error(`${name}: Platz steht nicht achsparallel`);
    h = h0;
    const [fx, fz] = fwd().map(Math.round);
    const [rx, rz] = [-fz, fx];
    const o = s.o;
    const E: Vec3 = [x, y, z];
    const top = y - SINK;
    const shift = o.shift ?? 0;
    /** Punkt im Platz: Meter ab Eingang, Meter rechts der Eingangsmitte */
    const P = (at: number, side: number): [number, number] => [E[0] + fx * at + rx * side, E[2] + fz * at + rz * side];
    const s1 = shift - s.w / 2, s2 = shift + s.w / 2;
    const plate = ([a1, b1, a2, b2]: Rect) => {
      const [p, q] = [P(a1, b1), P(a2, b2)];
      if (a2 - a1 > 0.01 && b2 - b1 > 0.01)
        pieces.push(floor(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), top, o.surface));
    };
    if (o.hills) {
      const crown = o.crown ?? 0;
      pieces.push(mound(hillHeight(o.hills, { d: s.d, s1, s2 }, s.cup, crown), { d: s.d, s1, s2 }, s.cup, top, P));
      const flat = (a1: number, b1: number, a2: number, b2: number, up: number) => {
        const [p, q] = [P(a1, b1), P(a2, b2)];
        pieces.push(floor(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), top + up));
      };
      if (s.cup) flat(s.cup[0] - CUP_PLATE, s.cup[1] - CUP_PLATE, s.cup[0] + CUP_PLATE, s.cup[1] + CUP_PLATE, crown);
      // Sockel unter der tiefsten Mulde, der Ball rollt nur auf dem Netz darüber. Schmale Ränder schließen die Seiten.
      flat(0, s1, s.d, s2, Math.min(0, crown, ...o.hills.map((h) => h.high)) * 1.6 - 0.1 - CUP_DEPTH);
      const rim = 0.05;
      flat(-rim, s1 - rim, rim, s2 + rim, -SINK);
      flat(s.d - rim, s1 - rim, s.d + rim, s2 + rim, -SINK);
      flat(rim, s1 - rim, s.d - rim, s1 + rim, -SINK);
      flat(rim, s2 - rim, s.d - rim, s2 + rim, -SINK);
    } else if (o.pit) {
      const [a1, b1, a2, b2] = o.pit;
      plate([-0.05, s1, a1, s2]);
      plate([a2, s1, s.d + 0.05, s2]);
      plate([a1, s1, a2, b1]);
      plate([a1, b2, a2, s2]);
    } else plate([-0.05, s1, s.d + 0.05, s2]);

    const inner = width / 2 + 0.1;
    const w = (a: [number, number], b: [number, number]) => {
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.3) pieces.push(wall(a[0], a[1], b[0], b[1], WALL_H, top));
    };
    /** Seite des Platzes mit Öffnung für die Strecke */
    const side = (from: number, to: number, open: number | null, at: (v: number) => [number, number]) => {
      if (open === null) return w(at(from), at(to));
      if (open - inner > from) w(at(from), at(open - inner));
      if (open + inner < to) w(at(open + inner), at(to));
    };
    const ex = s.exit;
    side(s1, s2, 0, (v) => P(0, v));
    side(s1, s2, ex?.dir === 0 ? ex.at : null, (v) => P(s.d, v));
    side(0, s.d, ex?.dir === 90 ? ex.at : null, (v) => P(v, s1));
    side(0, s.d, ex?.dir === -90 ? ex.at : null, (v) => P(v, s2));
    for (const [a1, b1, a2, b2] of o.inner ?? []) w(P(a1, b1), P(a2, b2));

    for (const [surface, [a1, b1, a2, b2]] of o.patches ?? []) {
      const [cx, cz] = P((a1 + a2) / 2, (b1 + b2) / 2);
      pieces.push({ type: 'zone', effect: 'surface', surface, pos: [cx, top, cz], normal: [0, 1, 0], yaw: h, size: [b2 - b1, a2 - a1], color: SURFACE_COLOR[surface] ?? 0xffffff });
    }
    for (const t of o.on ?? []) {
      const [px, pz] = P(t.at, t.side ?? 0);
      place(t, [px, top, pz], [0, 1, 0], h, 4);
    }

    if (s.cup) {
      const [cx, cz] = P(s.cup[0], s.cup[1]);
      cup = [cx, top + (o.hills ? (o.crown ?? 0) : 0), cz];
      return;
    }
    // Die Strecke läuft unsichtbar durch den Platz weiter (für Fortschrittsleiste und Landschaft)
    const seg: TrackSegment = { kind: 'flat', gap: true };
    const mark = (p: [number, number]) => {
      [x, z] = p;
      add(seg);
    };
    if (ex!.dir === 0) {
      if (ex!.at) {
        mark(P(1, 0));
        mark(P(s.d - 1, ex!.at));
      }
      mark(P(s.d, ex!.at));
    } else {
      mark(P(ex!.at * 0.6, 0));
      mark(P(ex!.at, ex!.dir === 90 ? s1 * 0.5 : s2 * 0.5));
      mark(P(ex!.at, ex!.dir === 90 ? s1 : s2));
      h += rad(ex!.dir);
    }
  }

  if (!cup) throw new Error(`${name}: kein Grün`);
  const track: TrackPiece = { type: 'track', width, wallHeight: WALL_H, points, segments };
  const samples = sampleTrack(track);
  const built = { piece: track, samples, floorBodies: new Set<never>() };
  for (const { t, p, h: heading } of onTrack) {
    const near = nearest(samples, p);
    if (Math.abs(t.side ?? 0) > width / 2) {
      // neben der Bahn: steht auf dem Gelände
      const v = near.center.clone().addScaledVector(near.right, t.side!);
      place(t, [v.x, GROUND_Y, v.z], [0, 1, 0], heading, width);
      continue;
    }
    const at = trackPointAt(built, near.dist, (t.side ?? 0) / (width / 2));
    place(t, at.pos.toArray() as Vec3, at.up.toArray() as Vec3, heading, width);
  }
  const len = samples[samples.length - 1].dist;
  const y0 = opts.y ?? 0;
  const half = width / 2 + 0.1;
  pieces.unshift(track, wall(-half, 0, half, 0, WALL_H, y0));
  return {
    name,
    par,
    start: [0, y0, -1.3],
    startYaw: 0,
    cup,
    pieces,
    items,
    fixtures: fixtures.length ? () => fixtures.flatMap((f) => f()) : undefined,
    timeLimit: Math.round(Math.min(300, Math.max(120, 60 + len * 2))),
    maxStrokes: len > 60 ? 15 : 10,
    powerups: !!opts.boxes,
  };
}

const SURFACE_COLOR: Partial<Record<SurfaceId, number>> = { sand: 0xe9cf8a, ice: 0xbfeaff, sticky: 0xf4a62a, oil: 0x24222e };

function nearest(samples: TrackSample[], p: THREE.Vector3) {
  return samples.reduce((a, b) => (b.center.distanceToSquared(p) < a.center.distanceToSquared(p) ? b : a));
}
