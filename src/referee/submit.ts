// Neue Bestwerte zum Nachrechnen an den Server schicken. Freunde sehen sie erst danach in der Bestenliste.
// Ohne Account oder Verbindung bleiben die Aufzeichnungen liegen, bis es geht.
import { getAccount, onAccount } from '../account/api';
import { supabase } from '../net';
import type { Tape } from './tape';

interface Entry {
  course: string;
  hole: number;
  strokes: number;
  tape: Tape;
  tries: number;
}

export const QUEUE = 'cp-tapes';
/** Schon geprüfte Ergebnisse je Kurs und Loch */
export const CHECKED = 'cp-checked';
const MAX_ENTRIES = 40;
const MAX_TRIES = 6;
const PAUSE = 60_000;

function read<T>(key: string, empty: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? empty;
  } catch {
    return empty;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Speicher voll: dann bleibt dieses Ergebnis ungeprüft
  }
}

const queue = () => read<Record<string, Entry>>(QUEUE, {});
const checked = () => read<Record<string, number>>(CHECKED, {});
const keyOf = (course: string, hole: number) => `${course}/${hole}`;

/** Eingelocht. best = bisher bestes Ergebnis auf diesem Loch, auch das gerade gespielte */
export function submitTape(course: string, hole: number, strokes: number, best: number | null, tape: Tape | null) {
  const key = keyOf(course, hole), all = queue();
  if (!tape || (best !== null && strokes > best) || strokes >= Math.min(checked()[key] ?? Infinity, all[key]?.strokes ?? Infinity)) return;
  delete all[key];
  all[key] = { course, hole, strokes, tape, tries: 0 };
  for (const old of Object.keys(all).slice(0, -MAX_ENTRIES)) delete all[old];
  write(QUEUE, all);
  void send();
}

let busy = false;
let timer = 0;

/** Alle wartenden Ergebnisse nacheinander prüfen lassen */
async function send() {
  if (busy || !supabase || !getAccount()) return;
  busy = true;
  clearTimeout(timer);
  try {
    for (const key of Object.keys(queue())) {
      const entry = queue()[key];
      const me = getAccount()?.id;
      if (!entry || !me) continue;
      const ok = await check(entry);
      // inzwischen abgemeldet: gehört zum anderen Stand
      if (getAccount()?.id !== me) return;
      const now = queue();
      // inzwischen noch besser gespielt
      if (now[key]?.strokes !== entry.strokes) continue;
      if (ok === null && ++now[key].tries < MAX_TRIES) {
        write(QUEUE, now);
        timer = window.setTimeout(() => void send(), PAUSE);
        return;
      }
      delete now[key];
      write(QUEUE, now);
      if (ok) write(CHECKED, { ...checked(), [key]: entry.strokes });
    }
  } finally {
    busy = false;
  }
}

/** true = stimmt, false = stimmt nicht, null = gerade nicht erreichbar */
async function check({ course, hole, strokes, tape }: Entry): Promise<boolean | null> {
  let body: Record<string, unknown> = { course, hole, strokes, tape };
  for (let i = 0; i < 80; i++) {
    const { data, error } = await supabase!.functions.invoke('referee', { body });
    if (error || !data) return null;
    if (data.done) return data.ok === true;
    body = { id: data.id };
  }
  return null;
}

/** Nach dem Start und nach dem Anmelden nachholen, was noch wartet */
export function watchTapes() {
  onAccount(() => void send());
  timer = window.setTimeout(() => void send(), 5000);
}
