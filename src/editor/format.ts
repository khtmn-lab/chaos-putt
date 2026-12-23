// Datenformat für selbst gebaute Strecken (Strecken-Editor) und Umwandlung in normale Bahnen.
// Eine Bahn besteht aus Kontrollpunkten (daraus wird eine glatte Strecke), Einstellungen pro Abschnitt
// und Hindernissen. Start ist immer der erste Punkt, das Grün mit Loch hängt automatisch am letzten Punkt.
import { itemPieces, POWER_RANGE, TUNABLE } from '../course/items';
import { wall, floor } from '../course/builder';
import type { CourseDef, DecoSpot, HoleDef, ItemType, Piece, SurfaceId, TrackPiece, Vec3 } from '../course/types';
import { THEMES } from '../scenery';
import { DECO, DECO_SIZE } from '../scenery/deco';
import { buildKey } from './records';

export interface EdSegment {
  /** gap = Lücke, über die der Ball springen muss (nie der erste Abschnitt, dort ist der Abschlag) */
  kind: 'flat' | 'pipe' | 'gap';
  /** Auf Pfosten statt Erdsockel, darunter kann die Bahn durchführen (nur bei flat) */
  bridge?: boolean;
  walls: boolean;
  surface: SurfaceId;
  /** Eigene Breite in m, ohne = Breite der Bahn */
  width?: number;
}

export interface EdItem {
  type: ItemType;
  pos: Vec3;
  normal: Vec3;
  yaw: number;
  /** Tempo oder Stärke, 1 = normal (siehe TUNABLE) */
  power?: number;
}

export interface EdHole {
  name: string;
  par: number;
  width: number;
  points: Vec3[];
  segments: EdSegment[];
  /** Loch auf dem Grün: Meter ab dem Eingang und nach rechts, ohne = Mitte */
  cup?: [fwd: number, right: number];
  items: EdItem[];
  deco: DecoSpot[];
}

export interface CustomCourse {
  v: 1;
  /** Lokale Kennung (bleibt auch nach dem Veröffentlichen) */
  id: string;
  name: string;
  author: string;
  /** Party-Modus: so viele Runden auf Bahn 1 mit Gegenständen, 0 = aus */
  party: number;
  /** Überraschungskisten auf der Strecke */
  powerups: boolean;
  /** Feste Landschaft (id aus scenery/themes.ts), ohne = zufällig */
  theme?: string;
  holes: EdHole[];
  /** Online-Kopie (Supabase) */
  remoteId?: string;
  /** Geheimer Schlüssel zum Ändern der Online-Kopie (nur lokal gespeichert) */
  editKey?: string;
  /** Lokal geändert, seit es zuletzt online aktualisiert wurde */
  dirty?: boolean;
  updatedAt: number;
}

export const LIMITS = { holes: 9, points: 100, items: 80, deco: 60, minW: 3, maxW: 8, minSegW: 1.5, maxSegW: 10, minY: 0, maxY: 14, xz: 250, minGap: 1.5 };

/** Untergründe, die man im Editor pro Abschnitt wählen kann */
export const EDITOR_SURFACES: { id: SurfaceId; name: string }[] = [
  { id: 'grass', name: 'Rasen' },
  { id: 'ice', name: 'Eis' },
  { id: 'sand', name: 'Sand' },
  { id: 'sticky', name: 'Kleber' },
  { id: 'oil', name: 'Öl' },
];

/** Hindernisse, die der Editor anbietet (Flächen wie Eis/Sand gibt es pro Abschnitt) */
export const EDITOR_ITEMS: ItemType[] = [
  'block',
  'movingwall',
  'bumper',
  'spinner',
  'wrecker',
  'kicker',
  'booster',
  'launchpad',
  'trampoline',
  'conveyor',
  'turntable',
  'flipper',
  'pipe',
  'fogger',
  'magnet',
  'fan',
  'beer',
  'mine',
];

export const GREEN_DEPTH = 5;
/** Gerades Stück zwischen letztem Punkt und Grün, damit das Grün achsparallel anschließt */
const RUN_OUT = 2.5;
/** So weit bleibt das Loch vom Rand des Grüns weg */
const CUP_MARGIN = 0.6;
const WALL_H = 0.5;

export function newHole(n: number): EdHole {
  return {
    name: `Bahn ${n}`,
    par: 3,
    width: 4,
    points: [
      [0, 0, 8],
      [0, 0, -2],
      [0, 0, -12],
    ],
    segments: [
      { kind: 'flat', walls: true, surface: 'grass' },
      { kind: 'flat', walls: true, surface: 'grass' },
    ],
    items: [],
    deco: [],
  };
}

export function newCourse(author: string): CustomCourse {
  return {
    v: 1,
    id: crypto.randomUUID(),
    name: 'Neue Strecke',
    author: author.slice(0, 16) || 'Spieler',
    party: 0,
    powerups: false,
    holes: [newHole(1)],
    updatedAt: Date.now(),
  };
}

// ---------- Prüfen (Strecken aus dem Netz sind fremde Daten) ----------

const num = (v: unknown, min: number, max: number, def: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : def;
  return Math.min(max, Math.max(min, n));
};
const str = (v: unknown, max: number, def: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : def);
/** Auf Millimeter: hält geteilte Strecken klein. Beim Ersteller und bei allen anderen gleich, sonst laufen Hindernisse verschieden */
const mm = (x: number) => Math.round(x * 1000) / 1000;
const vec = (v: unknown, lim: number, minY = -lim, maxY = lim): Vec3 => {
  const a = Array.isArray(v) ? v : [];
  return [mm(num(a[0], -lim, lim, 0)), mm(num(a[1], minY, maxY, 0)), mm(num(a[2], -lim, lim, 0))];
};
const SURFACE_IDS = EDITOR_SURFACES.map((s) => s.id);

export function sanitizeHole(raw: unknown, n: number): EdHole {
  const h = (raw ?? {}) as Record<string, unknown>;
  let points = (Array.isArray(h.points) ? h.points : []).slice(0, LIMITS.points).map((p) => vec(p, LIMITS.xz, LIMITS.minY, LIMITS.maxY));
  if (points.length < 2) points = newHole(n).points;
  const width = num(h.width, LIMITS.minW, LIMITS.maxW, 4);
  const segsRaw = Array.isArray(h.segments) ? h.segments : [];
  const segments: EdSegment[] = points.slice(1).map((_, i) => {
    const s = (segsRaw[i] ?? {}) as Record<string, unknown>;
    return {
      kind: s.kind === 'pipe' ? 'pipe' : s.kind === 'gap' && i > 0 ? 'gap' : 'flat',
      ...(s.bridge === true ? { bridge: true } : {}),
      walls: s.walls !== false,
      surface: SURFACE_IDS.includes(s.surface as SurfaceId) ? (s.surface as SurfaceId) : 'grass',
      ...(typeof s.width === 'number' && s.width !== width ? { width: num(s.width, LIMITS.minSegW, LIMITS.maxSegW, width) } : {}),
    };
  });
  const items: EdItem[] = (Array.isArray(h.items) ? h.items : [])
    .slice(0, LIMITS.items)
    .map((it) => (it ?? {}) as Record<string, unknown>)
    .filter((it) => EDITOR_ITEMS.includes(it.type as ItemType))
    .map((it) => {
      const nrm = vec(it.normal, 1);
      const len = Math.hypot(...nrm) || 1;
      return {
        type: it.type as ItemType,
        pos: vec(it.pos, LIMITS.xz + 20, -5, LIMITS.maxY + 5),
        normal: (len < 0.1 ? [0, 1, 0] : nrm.map((x) => (Math.abs(len - 1) < 0.003 ? x : mm(x / len)))) as Vec3,
        yaw: mm(num(it.yaw, -100, 100, 0)),
        ...(TUNABLE[it.type as ItemType] && it.power !== undefined ? { power: mm(num(it.power, POWER_RANGE.min, POWER_RANGE.max, 1)) } : {}),
      };
    });
  const deco: DecoSpot[] = (Array.isArray(h.deco) ? h.deco : [])
    .slice(0, LIMITS.deco)
    .map((d) => (d ?? {}) as Record<string, unknown>)
    .filter((d) => typeof d.kind === 'string' && Object.hasOwn(DECO, d.kind))
    .map((d) => ({
      kind: d.kind as string,
      x: mm(num(d.x, -LIMITS.xz - 30, LIMITS.xz + 30, 0)),
      z: mm(num(d.z, -LIMITS.xz - 30, LIMITS.xz + 30, 0)),
      yaw: mm(num(d.yaw, -100, 100, 0)),
      size: mm(num(d.size, DECO_SIZE.min, DECO_SIZE.max, 1)),
      v: Math.floor(num(d.v, 0, 99, 0)),
    }));
  return {
    name: str(h.name, 24, `Bahn ${n}`),
    par: Math.round(num(h.par, 1, 9, 3)),
    width,
    points,
    segments,
    ...(Array.isArray(h.cup) ? { cup: clampCup(greenWidth(width, segments), num(h.cup[0], 0, GREEN_DEPTH, 0), num(h.cup[1], -20, 20, 0)) } : {}),
    items,
    deco,
  };
}

/** Nach jeder Änderung im Editor: gespeicherte Form herstellen (gerundet, Lücke nie am Abschlag) */
export function tidyHole(h: EdHole, n: number) {
  const tidy = sanitizeHole(h, n);
  // immer dieselbe Reihenfolge der Felder, denn Stände werden als Text verglichen
  for (const k of Object.keys(h)) delete (h as unknown as Record<string, unknown>)[k];
  Object.assign(h, tidy);
}

export function sanitizeCourse(raw: unknown): CustomCourse {
  const c = (raw ?? {}) as Record<string, unknown>;
  const holesRaw = (Array.isArray(c.holes) ? c.holes : []).slice(0, LIMITS.holes);
  const holes = holesRaw.length ? holesRaw.map((h, i) => sanitizeHole(h, i + 1)) : [newHole(1)];
  return {
    v: 1,
    id: typeof c.id === 'string' && c.id.length <= 64 ? c.id : crypto.randomUUID(),
    name: str(c.name, 32, 'Eigene Strecke'),
    author: str(c.author, 16, 'Unbekannt'),
    party: [0, 3, 5, 9].includes(c.party as number) ? (c.party as number) : 0,
    powerups: c.powerups === true,
    theme: THEMES.find((t) => t.id === c.theme)?.id,
    holes,
    remoteId: typeof c.remoteId === 'string' ? c.remoteId : undefined,
    editKey: typeof c.editKey === 'string' ? c.editKey : undefined,
    dirty: c.dirty === true,
    updatedAt: num(c.updatedAt, 0, 1e15, Date.now()),
  };
}

/** Der Teil einer Strecke, an dem mehrere gemeinsam bauen (cobuild.ts) */
export type CourseDoc = Pick<CustomCourse, 'name' | 'party' | 'powerups' | 'theme' | 'holes'>;

export function sanitizeDoc(raw: unknown): CourseDoc {
  const { name, party, powerups, theme, holes } = sanitizeCourse(raw);
  return { name, party, powerups, ...(theme ? { theme } : {}), holes };
}

/** Nur der Teil, der online geteilt wird (ohne Schlüssel und lokale Kennungen) */
export function shareData(c: CustomCourse) {
  return { v: 1, name: c.name, author: c.author, party: c.party, powerups: c.powerups, theme: c.theme, holes: c.holes };
}

// ---------- Umwandeln in eine spielbare Bahn ----------

/** Wohin zeigt das Ende der Strecke (auf die nächste Achse gerundet) */
export function endAxis(h: EdHole): [number, number] {
  const a = h.points[h.points.length - 2];
  const b = h.points[h.points.length - 1];
  const dx = b[0] - a[0], dz = b[2] - a[2];
  return Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz) || -1];
}

const lastWidth = (width: number, segments: EdSegment[]) => segments[segments.length - 1].width ?? width;
const greenWidth = (width: number, segments: EdSegment[]) => Math.max(lastWidth(width, segments) + 1.5, 5);

/** Platz des Lochs so verschieben, dass es ganz auf dem Grün liegt */
export function clampCup(green: number, fwd: number, right: number): [number, number] {
  const side = green / 2 - CUP_MARGIN;
  return [mm(num(fwd, CUP_MARGIN, GREEN_DEPTH - CUP_MARGIN, 0)), mm(num(right, -side, side, 0))];
}

/** Lage des Grüns: Eingang, Richtung, Breite */
export function greenInfo(h: EdHole) {
  const last = h.points[h.points.length - 1];
  const [ax, az] = endAxis(h);
  const entry: Vec3 = [last[0] + ax * RUN_OUT, last[1], last[2] + az * RUN_OUT];
  const width = greenWidth(h.width, h.segments);
  const [fwd, right] = h.cup ?? [GREEN_DEPTH * 0.62, 0];
  const cup: Vec3 = [entry[0] + ax * fwd - az * right, entry[1], entry[2] + az * fwd + ax * right];
  return { entry, axis: [ax, az] as [number, number], width, cup };
}

export function trackPiece(h: EdHole): TrackPiece {
  const g = greenInfo(h);
  const lastSeg = h.segments[h.segments.length - 1];
  return {
    type: 'track',
    width: h.width,
    wallHeight: WALL_H,
    points: [...h.points.map((p) => [...p] as Vec3), g.entry],
    segments: [
      ...h.segments.map((s) => ({
        kind: s.kind === 'pipe' ? ('pipe' as const) : ('flat' as const),
        walls: s.walls,
        surface: s.surface === 'grass' ? undefined : s.surface,
        width: s.width,
        gap: s.kind === 'gap',
        bridge: s.kind === 'flat' && !!s.bridge,
      })),
      { kind: 'flat', walls: lastSeg.kind === 'flat' ? lastSeg.walls : true, width: lastSeg.width },
    ],
  };
}

function trackLength(h: EdHole) {
  let L = 0;
  for (let i = 1; i < h.points.length; i++) {
    const [a, b] = [h.points[i - 1], h.points[i]];
    L += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return L;
}

export function holeToDef(h: EdHole, index: number, powerups: boolean): HoleDef {
  const g = greenInfo(h);
  const [ax, az] = g.axis;
  const lx = -az, lz = ax; // seitlich
  const y = g.entry[1];
  const D = GREEN_DEPTH, G = g.width;
  const E = g.entry;
  const pieces: Piece[] = [trackPiece(h)];

  // Grün (achsparallel, damit das Loch echt ausgespart werden kann)
  const x1 = E[0] - ax * 0.05 + lx * (G / 2), z1 = E[2] - az * 0.05 + lz * (G / 2);
  const x2 = E[0] + ax * D - lx * (G / 2), z2 = E[2] + az * D - lz * (G / 2);
  pieces.push(floor(Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2), y - 0.003));
  const P = (f: number, s: number): [number, number] => [E[0] + ax * f + lx * s, E[2] + az * f + lz * s];
  const wallBetween = (a: [number, number], b: [number, number]) => wall(a[0], a[1], b[0], b[1], WALL_H, y - 0.003);
  pieces.push(wallBetween(P(0, G / 2), P(D, G / 2)), wallBetween(P(D, G / 2), P(D, -G / 2)), wallBetween(P(D, -G / 2), P(0, -G / 2)));
  const inner = lastWidth(h.width, h.segments) / 2 + 0.1;
  if (G / 2 - inner > 0.3) pieces.push(wallBetween(P(0, G / 2), P(0, inner)), wallBetween(P(0, -G / 2), P(0, -inner)));

  // Start: Rückwand hinter dem ersten Punkt, Ball etwas davor
  const [p0, p1] = h.points;
  let dx = p1[0] - p0[0], dz = p1[2] - p0[2];
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl;
  dz /= dl;
  const rx = -dz, rz = dx;
  const bx = p0[0] - dx * 0.3, bz = p0[2] - dz * 0.3;
  // liegt gleich hinter dem Start ein breiterer Abschnitt, ist die Bahn dort schon breiter
  const early = h.segments.filter((_, i) => i === 0 || Math.hypot(h.points[i][0] - p0[0], h.points[i][2] - p0[2]) < 2.5);
  const back = Math.max(...early.map((s) => s.width ?? h.width)) / 2 + 0.1;
  pieces.push(wall(bx + rx * back, bz + rz * back, bx - rx * back, bz - rz * back, WALL_H, p0[1] - 0.05));
  const t = Math.min(0.45, 1.3 / Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]));
  const start: Vec3 = [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t];

  const items = h.items.map((it, i) => ({ ...it, id: `ed${index}-${i}` }));

  const len = trackLength(h);
  return {
    name: h.name,
    par: h.par,
    start,
    startYaw: Math.atan2(-dx, -dz),
    cup: [g.cup[0], y - 0.003, g.cup[2]],
    pieces,
    fixtures: () => items.flatMap((it) => itemPieces(it)),
    timeLimit: Math.round(Math.min(300, Math.max(120, 60 + len * 2))),
    maxStrokes: len > 80 ? 15 : 10,
    powerups,
    deco: h.deco,
  };
}

export const customId = (c: CustomCourse) => (c.remoteId ? `custom:${c.remoteId}` : `local:${c.id}`);

export function courseToDef(c: CustomCourse): CourseDef {
  return {
    id: customId(c),
    name: c.name,
    description: `Eigene Strecke von ${c.author}`,
    holes: c.holes.map((h, i) => ({ ...holeToDef(h, i, c.powerups), key: buildKey(h, c.powerups) })),
    party: c.party > 0 ? { rounds: c.party } : undefined,
    theme: c.theme,
    custom: true,
  };
}
