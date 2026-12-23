// Ergebnisse auf geteilten Strecken. Sie gehören zu einer Bahn, nicht zu ihrer Nummer: Wird die Bahn umgebaut,
// ändert sich ihre Kennung und die Bestenliste beginnt dort von vorn. Name, Par und Deko zählen nicht dazu.
import { getCourse } from '../course';
import type { CourseDef } from '../course/types';
import { supabase } from '../net';
import type { EdHole } from './format';

/** localStorage: Kennung der Strecke → Kennung der Bahn → Schläge */
export const COURSE_BEST = 'cp-course-best';
/** So viele Strecken merkt sich der Browser */
const MAX_COURSES = 100;
type Best = Record<string, number>;

export function buildKey(h: EdHole, powerups: boolean): string {
  const text = JSON.stringify([
    h.width,
    h.points,
    h.segments.map((s) => [s.kind, !!s.bridge, s.walls, s.surface, s.width ?? 0]),
    h.items.map((i) => [i.type, i.pos, i.normal, i.yaw, i.power ?? 1]),
    h.cup ?? 0,
    powerups,
  ]);
  // zwei 32-Bit-Streuwerte (FNV-1a mit verschiedenen Startwerten), nur zum Wiedererkennen
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
    b ^= b >>> 15;
  }
  return [a, b].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

/** Geteilte Strecke mit vergleichbaren Ergebnissen (im Party-Modus stehen jedes Mal andere Gegenstände) */
export const hasCourseRecords = (c: CourseDef) => c.id.startsWith('custom:') && !c.party && c.holes.every((h) => h.key);

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) < 100;

function readBest(v: unknown): Best {
  const entries = v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : [];
  return Object.fromEntries(entries.filter((e): e is [string, number] => isCount(e[1])));
}

function readAll(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(COURSE_BEST) ?? '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const inOrder = (c: CourseDef, best: Best) => c.holes.map((h) => best[h.key!] ?? null);

/** Eigenes bestes Ergebnis pro Bahn, wie sie jetzt gebaut ist */
export const courseBest = (id: string): (number | null)[] => inOrder(getCourse(id), readBest(readAll()[id]));

export function saveCourseBest(c: CourseDef, hole: number, strokes: number | undefined) {
  const key = c.holes[hole]?.key;
  if (!key || !isCount(strokes)) return;
  const { [c.id]: old, ...rest } = readAll();
  const best = readBest(old);
  best[key] = Math.min(best[key] ?? 99, strokes);
  // zuletzt gespielte hinten, die ältesten fallen heraus
  const kept = Object.entries(rest).slice(1 - MAX_COURSES);
  try {
    localStorage.setItem(COURSE_BEST, JSON.stringify(Object.fromEntries([...kept, [c.id, best]])));
  } catch {
    // Speicher voll oder gesperrt: dann eben ohne Rekord
  }
  void upload(c);
}

async function upload(c: CourseDef) {
  if (!supabase || !(await supabase.auth.getSession()).data.session) return;
  const best = courseBest(c.id);
  const mine = Object.fromEntries(c.holes.flatMap((h, i) => (best[i] == null ? [] : [[h.key, best[i]]])));
  if (!Object.keys(mine).length) return;
  const { error } = await supabase.rpc('save_course_scores', { p_course: c.id.slice(7), p_best: mine });
  if (error) console.warn('Bestenliste:', error.message);
}

/** Eigene Ergebnisse und die der Freunde, null = keine Verbindung. Nur aufrufen, wenn jemand angemeldet ist (me). */
export async function courseScores(id: string, me: string): Promise<{ id: string; name: string; best: (number | null)[] }[] | null> {
  const c = getCourse(id);
  if (!supabase || !hasCourseRecords(c)) return null;
  const { data, error } = await supabase.rpc('course_friend_scores', { p_course: id.slice(7) });
  if (error) {
    console.warn('Bestenliste:', error.message);
    return null;
  }
  const rows = (data as { id: string; name: string; best: unknown }[]).map((r) => ({ id: r.id, name: r.name, best: inOrder(c, readBest(r.best)) }));
  // Ohne Anmeldung oder ohne Verbindung Gespieltes nachreichen
  const online = rows.find((r) => r.id === me)?.best;
  if (courseBest(id).some((s, i) => s != null && s < (online?.[i] ?? Infinity))) void upload(c);
  return rows;
}
