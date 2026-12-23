// Spielstand zwischen Browser und Account abgleichen. Das Spiel liest und schreibt immer nur localStorage,
// dadurch läuft ohne Account und ohne Verbindung alles genauso.
import { supabase } from '../net';
import { COURSE_BEST } from '../editor/records';
import { CHECKED, QUEUE } from '../referee/submit';
import { mergeStats, STATS_KEY } from '../stats-data';

/** Woher der lokale Stand kommt: ohne Account gespielt, noch nicht hochgeladen, oder schon abgeglichen */
export type LocalState = 'guest' | 'dirty' | 'clean';
type Merge = (local: any, remote: any, state: LocalState) => unknown;
type Json = Record<string, unknown>;

const OWNER = 'cp-owner';
const DIRTY = 'cp-dirty';

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && v > 0 && v < 100;
const lower = (a: unknown, b: unknown) => (isCount(a) ? (isCount(b) ? Math.min(a, b) : a) : isCount(b) ? b : null);

/** Pro Loch das bessere Ergebnis */
export function mergeBest(a: unknown, b: unknown): (number | null)[] {
  const x = Array.isArray(a) ? a : [];
  const y = Array.isArray(b) ? b : [];
  return Array.from({ length: Math.min(18, Math.max(x.length, y.length)) }, (_, i) => lower(x[i], y[i]));
}

function perCourse(merge: Merge): Merge {
  return (local, remote, state) => {
    const l = isObject(local) ? local : {};
    const r = isObject(remote) ? remote : {};
    return Object.fromEntries([...new Set([...Object.keys(r), ...Object.keys(l)])].map((id) => [id, id in l && id in r ? merge(l[id], r[id], state) : (l[id] ?? r[id])]));
  };
}

const mergeCampaign: Merge = (l, r, state) => {
  const run = state === 'dirty' ? l?.run : state === 'clean' ? r?.run : (l?.run ?? r?.run);
  // total nie aus best berechnen: es zählt nur eine komplett gespielte Runde
  return { best: mergeBest(l?.best, r?.best), total: lower(l?.total, r?.total) ?? undefined, run };
};

/** Gesammeltes bleibt gesammelt */
const union: Merge = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])].filter(Number.isInteger).sort((x, y) => x - y);

/** Was im Account liegt: localStorage-Schlüssel (JSON) und wie zwei Stände zusammenkommen */
const KEYS: Record<string, Merge> = {
  'cp-campaigns': perCourse(mergeCampaign),
  'cp-best': perCourse(mergeBest),
  'cp-found': perCourse(union),
  [STATS_KEY]: mergeStats,
  // Ohne Account gestaltete Bälle kommen dazu, sonst gilt die zuletzt geänderte Liste
  'cp-owns': (l, r, state) => (state === 'guest' ? [...new Set([...(Array.isArray(r) ? r : []), ...(Array.isArray(l) ? l : [])])].slice(0, 6) : state === 'dirty' ? (l ?? r) : (r ?? l)),
};
/** Einstellungen, die auf jedem Gerät gleich sind. Neue Einstellung = Eintrag hier und `reload` in settings.ts */
export const SETTINGS = ['cp-volume', 'cp-music', 'cp-ambience', 'cp-look', 'cp-aim', 'cp-ui-size', 'cp-shadows', 'cp-resolution', 'cp-shake', 'cp-plants', 'cp-effects', 'cp-tips', 'cp-keys'];
/** Einfache Texte: hier gilt der zuletzt gewählte Wert */
const PREFS = ['cp-skin', 'cp-color', 'cp-own', 'cp-trail', 'cp-cup', 'cp-club', 'cp-tone', 'cp-title', 'cp-tag', ...SETTINGS];

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function readLocal(): Json {
  const out: Json = {};
  for (const key of Object.keys(KEYS)) {
    const v = readJson(key);
    if (v) out[key] = v;
  }
  for (const key of PREFS) {
    const v = localStorage.getItem(key);
    if (v) out[key] = v;
  }
  return out;
}

export function mergeProgress(local: Json, remote: Json, state: LocalState): Json {
  const out: Json = {};
  for (const [key, merge] of Object.entries(KEYS)) if (local[key] || remote[key]) out[key] = merge(local[key], remote[key], state);
  for (const key of PREFS) {
    const [first, second] = state === 'dirty' ? [local, remote] : [remote, local];
    const v = first[key] ?? second[key];
    if (typeof v === 'string') out[key] = v;
  }
  return out;
}

/** Unabhängig von der Reihenfolge der Schlüssel, denn Postgres sortiert sie um */
function stable(v: unknown): string {
  return JSON.stringify(v, (_, x) => (isObject(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
}

let userId: string | null = null;
let changes = 0;
let timer = 0;
let queue: Promise<boolean> = Promise.resolve(true);

/** Nach jeder Änderung am Spielstand aufrufen; lädt gesammelt hoch, wenn jemand angemeldet ist */
export function progressChanged() {
  changes++;
  if (!userId) return;
  localStorage.setItem(DIRTY, '1');
  clearTimeout(timer);
  timer = window.setTimeout(() => void syncNow(), 1500);
}

/** Bestes Ergebnis auf festen Bahnen außerhalb der Kampagnen merken */
export function saveBest(course: string, hole: number, strokes: number) {
  const stored = readJson('cp-best');
  const all = isObject(stored) ? stored : {};
  const mine: (number | null)[] = [];
  mine[hole] = strokes;
  all[course] = mergeBest(all[course], Array.from(mine, (v) => v ?? null));
  try {
    localStorage.setItem('cp-best', JSON.stringify(all));
  } catch {
    // Speicher voll oder gesperrt: dann eben ohne Fortschritt
  }
  progressChanged();
}

export function localBest(course: string): (number | null)[] {
  const all = readJson('cp-best');
  return mergeBest(isObject(all) ? all[course] : null, null);
}

/** true = Browser und Account sind auf demselben Stand */
export function syncNow(): Promise<boolean> {
  clearTimeout(timer);
  queue = queue.then(run).catch((e) => {
    console.warn('Spielstand nicht abgeglichen:', e);
    return false;
  });
  return queue;
}

async function run(): Promise<boolean> {
  const id = userId;
  if (!supabase || !id) return false;
  const { data, error } = await supabase.from('progress').select('data').eq('user_id', id).maybeSingle();
  if (error) throw error;
  if (userId !== id) return false;
  const remote: Json = isObject(data?.data) ? data.data : {};
  // Liegt hier noch der Stand eines anderen Accounts, darf er nicht in diesen wandern
  const owner = localStorage.getItem(OWNER);
  if (owner && owner !== id) clearLocal();
  const state: LocalState = localStorage.getItem(OWNER) !== id ? 'guest' : localStorage.getItem(DIRTY) ? 'dirty' : 'clean';
  const local = readLocal();
  const merged = mergeProgress(local, remote, state);
  const seen = changes;
  if (stable(merged) !== stable(local)) {
    for (const [key, v] of Object.entries(merged)) localStorage.setItem(key, typeof v === 'string' ? v : JSON.stringify(v));
    window.dispatchEvent(new Event('cp-progress'));
  }
  localStorage.setItem(OWNER, id);
  if (stable(merged) !== stable(remote)) {
    localStorage.setItem(DIRTY, '1');
    const { error: saveError } = await supabase.from('progress').upsert({ user_id: id, data: merged });
    if (saveError) throw saveError;
  }
  if (changes === seen) localStorage.removeItem(DIRTY);
  return true;
}

function clearLocal() {
  for (const key of [...Object.keys(KEYS), COURSE_BEST, QUEUE, CHECKED, OWNER, DIRTY]) localStorage.removeItem(key);
}

export function startSync(id: string): Promise<boolean> {
  userId = id;
  return syncNow();
}

/** clear: Spielstand liegt sicher im Account und verschwindet aus diesem Browser */
export function stopSync(clear: boolean) {
  userId = null;
  clearTimeout(timer);
  if (!clear) return;
  clearLocal();
  window.dispatchEvent(new Event('cp-progress'));
}
