// Aufbau der gespeicherten Statistik und wie zwei Stände zusammenkommen. Ohne Abhängigkeiten, weil sync.ts es braucht.

type Counts = Record<string, number>;

export interface StatsSave {
  /** Zähler, die nur wachsen */
  n: Counts;
  /** Bestwerte */
  max: Counts;
  /** Gespielte Löcher pro Landschaft */
  themes: Counts;
  /** Pro Loch (Kurs:Nummer): wie oft gespielt und wie viele Schläge insgesamt */
  tries: Counts;
  spent: Counts;
  /** Erreichte Erfolge mit Zeitpunkt */
  done: Counts;
}

export const STATS_KEY = 'cp-stats';

function counts(v: unknown): Counts {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] > 0));
}

export function cleanStats(v: unknown): StatsSave {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<StatsSave>;
  return { n: counts(s.n), max: counts(s.max), themes: counts(s.themes), tries: counts(s.tries), spent: counts(s.spent), done: counts(s.done) };
}

function combine(a: Counts, b: Counts, pick: (x: number, y: number) => number): Counts {
  const out: Counts = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? pick(out[k], v) : v;
  return out;
}

const round = (v: number) => Math.round(v * 100) / 100;

/**
 * Ohne Account Gespieltes kommt einmalig dazu. Danach enthalten beide Seiten dieselben Spiele,
 * Zusammenzählen würde sie doppelt werten: dann gilt der höhere Stand.
 */
export function mergeStats(local: unknown, remote: unknown, state: 'guest' | 'dirty' | 'clean'): StatsSave {
  const l = cleanStats(local);
  const r = cleanStats(remote);
  const add = state === 'guest' ? (x: number, y: number) => round(x + y) : Math.max;
  return { n: combine(l.n, r.n, add), max: combine(l.max, r.max, Math.max), themes: combine(l.themes, r.themes, add), tries: combine(l.tries, r.tries, add), spent: combine(l.spent, r.spent, add), done: combine(l.done, r.done, Math.min) };
}
