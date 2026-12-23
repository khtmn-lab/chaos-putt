// Prüft alles, was von anderen Spielern kommt. Jeder kann einem Kanal beitreten und beliebige Daten senden,
// darum wird hier nur durchgelassen, was die erwartete Form hat. null = Nachricht verwerfen.
import { BUILD_TIMES, HIDDEN_ITEMS, ITEMS } from './course/items';
import type { ItemType, PlacedItem, Vec3 } from './course/types';
import type { Builder, CursorMsg, DocChange, DocMsg, EditMsg, FullMsg } from './editor/cobuild';
import { LIMITS, sanitizeDoc, sanitizeHole, type CourseDoc } from './editor/format';
import type { ShotRecord } from './game';
import type { Hold } from './holds';
import type { AimMsg, BallState, LobbyListing, LobbyMeta, PlayerInfo, ScoreMsg, ShotMsg, Stats } from './net';
import type { HelloMsg, Snapshot, StateMsg } from './online/snapshot';
import type { Caught, TrapMsg } from './traps';

type Raw = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Z0-9]{5}$/;
const MODE = /^(custom:[0-9a-f-]{36}|campaign:[a-z]{1,20}|[a-z]{1,20})$/i;
/** Mehr Löcher oder Runden hat kein Modus */
const MAX_HOLE = 18;
/** Wählbare Rundenzahlen im Chaos-Modus */
const ROUNDS = [3, 5, 9];
const MAX_ITEMS = 200;
/** Loch-Nummer für das Übungsgrün in der Lobby */
export const PRACTICE_HOLE = -1;
const COORD = 2000;

const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && isNum(v, min, max);
/** Kennungen von Spielern und Gegenständen */
const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w:.-]{1,64}$/.test(v);

/** Text ohne Steuerzeichen und ohne unsichtbare Zeichen, die z.B. die Leserichtung umdrehen */
export function cleanText(v: unknown, max: number, fallback: string): string {
  const s = typeof v === 'string' ? v.slice(0, 200).replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, max) : '';
  return s || fallback;
}

export const cleanColor = (v: unknown, fallback = '#ffffff'): string => (typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : fallback);

export const isRoomCode = (v: unknown): v is string => typeof v === 'string' && CODE.test(v);

function vec(v: unknown, lim: number): Vec3 | null {
  return Array.isArray(v) && v.length === 3 && v.every((x) => isNum(x, -lim, lim)) ? [v[0], v[1], v[2]] : null;
}

const isItem = (v: unknown): v is ItemType => typeof v === 'string' && Object.hasOwn(ITEMS, v);

const ids = (v: unknown, max: number): string[] => (Array.isArray(v) ? v.slice(0, max).filter(isId) : []);

// ---------- Lobby ----------

export function lobbyMeta(v: unknown): LobbyMeta | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const m = obj(v);
  return {
    name: cleanText(m.name, 24, 'Lobby'),
    mode: typeof m.mode === 'string' && MODE.test(m.mode) ? m.mode : 'classic',
    isPublic: m.isPublic === true,
    maxPlayers: isInt(m.maxPlayers, 2, 8) ? m.maxPlayers : 8,
    time: isInt(m.time, 30, 1800) ? m.time : undefined,
    strokes: isInt(m.strokes, 2, 50) ? m.strokes : undefined,
    rev: isInt(m.rev, 0, 1e6) ? m.rev : 0,
    kicked: ids(m.kicked, 64),
    rounds: ROUNDS.includes(m.rounds as number) ? (m.rounds as number) : undefined,
    build: BUILD_TIMES.includes(m.build as number) ? (m.build as number) : undefined,
    off: Array.isArray(m.off) && m.off.length ? [...new Set(m.off.slice(0, 64).filter(isItem))] : undefined,
    noBump: m.noBump === true || undefined,
    host: isId(m.host) ? m.host : undefined,
  };
}

/** key = Schlüssel, unter dem der Spieler angemeldet ist; muss zu seiner Kennung passen */
export function playerInfo(v: unknown, key: string): PlayerInfo | null {
  const p = obj(v);
  if (!isId(p.id) || p.id !== key || !isNum(p.joinedAt, 0, 1e14)) return null;
  return {
    id: p.id,
    name: cleanText(p.name, 16, 'Spieler'),
    color: cleanColor(p.color),
    skin: isId(p.skin) ? p.skin : undefined,
    trail: isId(p.trail) ? p.trail : undefined,
    cup: isId(p.cup) ? p.cup : undefined,
    title: isId(p.title) ? p.title : undefined,
    tag: isId(p.tag) ? p.tag : undefined,
    rank: isInt(p.rank, 0, 9) ? p.rank : undefined,
    club: isId(p.club) ? p.club : undefined,
    tone: isId(p.tone) ? p.tone : undefined,
    account: typeof p.account === 'string' && UUID.test(p.account) ? p.account : undefined,
    joinedAt: p.joinedAt,
    at: isNum(p.at, 0, 1e14) ? p.at : 0,
    ready: p.ready === true,
    build: isInt(p.build, 0, 1e14) ? p.build : undefined,
    lobby: lobbyMeta(p.lobby),
  };
}

export function lobbyListing(v: unknown): LobbyListing | null {
  const l = obj(v);
  const meta = lobbyMeta(v);
  if (!meta || !isRoomCode(l.code)) return null;
  return { ...meta, isPublic: true, code: l.code, host: cleanText(l.host, 16, 'Spieler'), players: isInt(l.players, 1, 99) ? l.players : 1, inGame: l.inGame === true };
}

// ---------- Spiel ----------

export function placedItem(v: unknown): PlacedItem | null {
  const i = obj(v);
  const pos = vec(i.pos, COORD);
  const normal = vec(i.normal, 1.01);
  if (!isId(i.id) || typeof i.type !== 'string' || !Object.hasOwn(ITEMS, i.type) || !pos || !normal || !isNum(i.yaw, -1000, 1000)) return null;
  if (typeof i.owner !== 'string' || (i.owner && !isId(i.owner))) return null;
  return { id: i.id, type: i.type as ItemType, pos, normal, yaw: i.yaw, owner: i.owner };
}

export function startMsg(v: unknown): { participants: string[]; seed?: number; meta?: LobbyMeta } | null {
  const m = obj(v);
  if (!Array.isArray(m.participants) || m.participants.length > 32) return null;
  return { participants: m.participants.filter(isId), seed: isInt(m.seed, 0, 0xffffffff) ? m.seed : undefined, meta: lobbyMeta(m.meta) };
}

export function holeMsg(v: unknown): { index: number; items?: PlacedItem[]; tied?: string[] } | null {
  const m = obj(v);
  if (!isInt(m.index, 0, MAX_HOLE - 1)) return null;
  const tied = Array.isArray(m.tied) ? ids(m.tied, 32) : undefined;
  if (!Array.isArray(m.items)) return { index: m.index, tied };
  return { index: m.index, tied, items: m.items.slice(0, MAX_ITEMS).map(placedItem).filter((i): i is PlacedItem => !!i) };
}

export function buildMsg(v: unknown): number | null {
  const { round } = obj(v);
  return isInt(round, 0, MAX_HOLE - 1) ? round : null;
}

/** item null = Spieler setzt diese Runde aus */
export function placeMsg(v: unknown): { owner: string; item: PlacedItem | null } | null {
  const m = obj(v);
  if (!isId(m.owner)) return null;
  if (m.item == null) return { owner: m.owner, item: null };
  const item = placedItem(m.item);
  return item && item.owner === m.owner ? { owner: m.owner, item } : null;
}

/** hold null = nichts mehr in der Hand */
export function holdMsg(v: unknown): { owner: string; hold: Hold | null } | null {
  const m = obj(v);
  if (!isId(m.owner)) return null;
  if (m.hold == null) return { owner: m.owner, hold: null };
  const h = obj(m.hold);
  const pos = vec(h.pos, COORD);
  const normal = vec(h.normal, 1.01);
  if (!isItem(h.type) || HIDDEN_ITEMS.includes(h.type) || !pos || !normal || !isNum(h.yaw, -1000, 1000)) return null;
  return { owner: m.owner, hold: { type: h.type, pos, normal, yaw: h.yaw } };
}

export function usedMsg(v: unknown): { id: string; by?: string } | null {
  const { id, by } = obj(v);
  return isId(id) ? { id, by: isId(by) ? by : undefined } : null;
}

/** Ein Ball hat einen aufgestellten Gegenstand getroffen */
export function wornMsg(v: unknown): string | null {
  const { id } = obj(v);
  return isId(id) ? id : null;
}

export function hitMsg(v: unknown): { target: string; dv: Vec3 } | null {
  const m = obj(v);
  const dv = vec(m.dv, 60);
  return isId(m.target) && dv ? { target: m.target, dv } : null;
}

export function ballMsg(v: unknown): BallState | null {
  const b = obj(v);
  const p = vec(b.p, COORD);
  if (!isId(b.id) || !isInt(b.hole, PRACTICE_HOLE, MAX_HOLE - 1) || !p || !isInt(b.strokes, 0, 99)) return null;
  return { id: b.id, hole: b.hole, p, strokes: b.strokes, t: isNum(b.t, 0, 1e14) ? b.t : undefined };
}

export function aimMsg(v: unknown): AimMsg | null {
  const a = obj(v);
  return isId(a.id) && isInt(a.hole, 0, MAX_HOLE - 1) && isNum(a.yaw, -1e4, 1e4) && isNum(a.power, -1, 1) ? { id: a.id, hole: a.hole, yaw: a.yaw, power: a.power } : null;
}

export function scoreMsg(v: unknown): ScoreMsg | null {
  const s = obj(v);
  return isId(s.id) && isInt(s.hole, 0, MAX_HOLE - 1) && isInt(s.strokes, 1, 99) ? { id: s.id, hole: s.hole, strokes: s.strokes } : null;
}

export function shotMsg(v: unknown): ShotMsg | null {
  const m = obj(v);
  const s = obj(m.shot);
  const { path } = s;
  if (!isId(m.id) || !isInt(m.hole, 0, MAX_HOLE - 1)) return null;
  if (!Array.isArray(path) || path.length < 6 || path.length > 6000 || path.length % 3 || !path.every((x) => isNum(x, -COORD, COORD))) return null;
  if (!isNum(s.dt, 0.001, 1) || !isNum(s.score, -1e6, 1e6)) return null;
  const count = (x: unknown, max: number) => (isNum(x, 0, max) ? x : 0);
  const shot: ShotRecord = {
    path: path as number[],
    dt: s.dt,
    sunk: s.sunk === true,
    walls: Math.round(count(s.walls, 999)),
    air: count(s.air, 999),
    length: count(s.length, 1e5),
    from: count(s.from, 1e4),
    stroke: Math.round(count(s.stroke, 99)),
    score: s.score,
  };
  return { id: m.id, hole: m.hole, shot };
}

export function replayMsg(v: unknown): { hole: number; id: string } | null {
  const m = obj(v);
  return isInt(m.hole, 0, MAX_HOLE - 1) && isId(m.id) ? { hole: m.hole, id: m.id } : null;
}

/** Nur Einträge mit gültigem Namen und einer Zahl im erlaubten Bereich */
function numbers(v: unknown, max: number): Record<string, number> {
  return Object.fromEntries(Object.entries(obj(v)).slice(0, 32).filter((e): e is [string, number] => isId(e[0]) && isNum(e[1], 0, max)));
}

export function statsMsg(v: unknown): { id: string; stats: Stats } | null {
  const m = obj(v);
  return isId(m.id) ? { id: m.id, stats: numbers(m.stats, 1e5) } : null;
}

const caughtBy = (v: unknown): Caught => Object.fromEntries(Object.entries(numbers(v, 99)).map(([k, n]) => [k, Math.floor(n)]));

export function trapMsg(v: unknown): TrapMsg | null {
  const m = obj(v);
  if (!isId(m.id)) return null;
  const caught = caughtBy(m.caught);
  const hit = obj(m.hit);
  const valid = isId(hit.owner) && typeof hit.type === 'string' && Object.hasOwn(ITEMS, hit.type);
  return { id: m.id, caught, hit: valid ? { owner: hit.owner as string, type: hit.type as ItemType } : undefined };
}

// ---------- Wiedereinstieg ----------

/** Schläge pro Loch, null = noch nicht gespielt */
function strokeList(v: unknown): (number | null)[] {
  return Array.isArray(v) ? v.slice(0, MAX_HOLE).map((x) => (isInt(x, 1, 99) ? x : null)) : [];
}

function perPlayer<T>(v: unknown, parse: (x: unknown) => T | null, max = 32): Record<string, T> {
  const out: [string, T][] = [];
  for (const [id, x] of Object.entries(obj(v)).slice(0, max)) {
    const parsed = isId(id) ? parse(x) : null;
    if (parsed !== null) out.push([id, parsed]);
  }
  return Object.fromEntries(out);
}

const placedItems = (v: unknown): PlacedItem[] => (Array.isArray(v) ? v.slice(0, MAX_ITEMS).map(placedItem).filter((i): i is PlacedItem => !!i) : []);

export function snapshot(v: unknown): Snapshot | null {
  const s = obj(v);
  const meta = lobbyMeta(s.meta);
  if (!meta || !isInt(s.seed, 0, 0xffffffff) || !isInt(s.hole, 0, MAX_HOLE - 1) || !isNum(s.elapsed, 0, 1e7)) return null;
  if (s.phase !== 'play' && s.phase !== 'build' && s.phase !== 'end') return null;
  return {
    meta,
    seed: s.seed,
    participants: ids(s.participants, 32),
    phase: s.phase,
    hole: s.hole,
    elapsed: s.elapsed,
    items: placedItems(s.items),
    gone: placedItems(s.gone),
    placed: ids(s.placed, 32),
    scores: perPlayer(s.scores, strokeList),
    caught: perPlayer(s.caught, caughtBy),
    balls: perPlayer(s.balls, (x) => {
      const b = obj(x);
      const p = vec(b.p, COORD);
      return p && isInt(b.strokes, 0, 99) ? { p, strokes: b.strokes } : null;
    }),
    wear: perPlayer(s.wear, (n) => (isInt(n, 1, 999) ? n : null), MAX_ITEMS),
    boxes: Array.isArray(s.boxes) ? s.boxes.slice(0, 64).map((b): [number, number] => (Array.isArray(b) && isInt(b[0], 0, 9999) && isNum(b[1], 0, 60) ? [b[0], b[1]] : [0, 0])) : [],
    playoff: Array.isArray(s.playoff) ? s.playoff.slice(0, 3).map((x) => ids(x, 32)) : undefined,
  };
}

export function helloMsg(v: unknown): HelloMsg | null {
  const m = obj(v);
  if (!isId(m.id)) return null;
  return { id: m.id, seed: isInt(m.seed, 0, 0xffffffff) ? m.seed : undefined, scores: strokeList(m.scores) };
}

export function stateMsg(v: unknown): StateMsg | null {
  const m = obj(v);
  if (!isId(m.to)) return null;
  const state = m.state == null ? null : snapshot(m.state);
  return m.state != null && !state ? null : { to: m.to, state };
}

export function pulseMsg(v: unknown): { id: string; ping: number } | null {
  const m = obj(v);
  return isId(m.id) && isNum(m.ping, 0, 60000) ? { id: m.id, ping: m.ping } : null;
}

export function byeMsg(v: unknown): string | null {
  const { id } = obj(v);
  return isId(id) ? id : null;
}

// ---------- Gemeinsam bauen (src/editor/cobuild.ts) ----------

const MAX_REV = 1e9;

/** key = Schlüssel, unter dem jemand angemeldet ist; muss zur Kennung passen */
export function builder(v: unknown, key: string): Builder | null {
  const b = obj(v);
  if (!isId(b.id) || b.id !== key || !isNum(b.joinedAt, 0, 1e14)) return null;
  return { id: b.id, name: cleanText(b.name, 16, 'Spieler'), color: cleanColor(b.color), owner: b.owner === true, joinedAt: b.joinedAt, hole: isInt(b.hole, 0, LIMITS.holes - 1) ? b.hole : 0 };
}

function courseDoc(v: unknown): CourseDoc {
  const doc = sanitizeDoc(v);
  return { ...doc, name: cleanText(doc.name, 32, 'Eigene Strecke') };
}

function docChange(v: unknown): DocChange | null {
  const c = obj(v);
  if (!isInt(c.count, 1, LIMITS.holes) || !Array.isArray(c.holes) || c.holes.length > LIMITS.holes) return null;
  const holes: DocChange['holes'] = [];
  for (const h of c.holes) {
    if (!Array.isArray(h) || !isInt(h[0], 0, c.count - 1)) return null;
    holes.push([h[0], sanitizeHole(h[1], h[0] + 1)]);
  }
  if (c.meta == null) return { count: c.count, holes };
  const { holes: _, ...meta } = courseDoc(c.meta);
  return { meta, count: c.count, holes };
}

export function coEdit(v: unknown): EditMsg | null {
  const m = obj(v);
  const change = docChange(m.change);
  return change && isId(m.from) && isId(m.run) && isInt(m.rev, 0, MAX_REV) && isInt(m.seq, 1, 1e14) ? { from: m.from, seq: m.seq, run: m.run, rev: m.rev, change } : null;
}

export function coDoc(v: unknown): DocMsg | null {
  const m = obj(v);
  const change = docChange(m.change);
  return change && isId(m.by) && isId(m.run) && isInt(m.rev, 1, MAX_REV) && isInt(m.seq, 0, 1e14) ? { run: m.run, rev: m.rev, by: m.by, seq: m.seq, change } : null;
}

export function coFull(v: unknown): FullMsg | null {
  const m = obj(v);
  if (!isId(m.to) || !isId(m.run) || !isInt(m.rev, 0, MAX_REV) || !isInt(m.ack, 0, 1e14) || !Array.isArray(obj(m.doc).holes)) return null;
  return { to: m.to, run: m.run, rev: m.rev, ack: m.ack, doc: courseDoc(m.doc) };
}

export function coPulse(v: unknown): { run: string; rev: number } | null {
  const m = obj(v);
  return isId(m.run) && isInt(m.rev, 0, MAX_REV) ? { run: m.run, rev: m.rev } : null;
}

export function coCursor(v: unknown): CursorMsg | null {
  const m = obj(v);
  const p = vec(m.p, COORD);
  return isId(m.id) && isInt(m.hole, 0, LIMITS.holes - 1) && p ? { id: m.id, hole: m.hole, p } : null;
}
