// Rang und Fortschritt in Prozent. Gespeichert wird hier nichts: alles folgt aus Statistik, Medaillen und Golfbällen.
// Alle Werte darin wachsen nur, darum sinkt auch der Rang nie.
import { ACHIEVEMENTS } from '../achievements';
import { CAMPAIGNS, HARD_CAMPAIGNS, type CourseDef } from '../course';
import { medalFor, type Medal } from '../medals';
import { cleanStats, STATS_KEY, type StatsSave } from '../stats-data';

/** Spielstand, eigener oder der eines Freundes */
export interface Save {
  stats: StatsSave;
  /** Bestes Gesamtergebnis pro Kampagne */
  totals: Record<string, number>;
  /** Gefundene Golfbälle */
  found: number;
}

const HOLES = 9;
export const ALL_BALLS = CAMPAIGNS.length * HOLES;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** data hat denselben Aufbau wie im Account, siehe account/sync.ts */
export function readSave(data: Record<string, unknown>): Save {
  const totals: Record<string, number> = {};
  const campaigns = obj(data['cp-campaigns']);
  const found = obj(data['cp-found']);
  for (const { id } of [...CAMPAIGNS, ...HARD_CAMPAIGNS]) {
    const { total } = obj(campaigns[id]);
    if (typeof total === 'number' && total >= HOLES && total < 1000) totals[id] = total;
  }
  const balls = (v: unknown) => (Array.isArray(v) ? new Set(v.filter((n) => Number.isInteger(n) && n >= 0 && n < HOLES)).size : 0);
  return { stats: cleanStats(data[STATS_KEY]), totals, found: CAMPAIGNS.reduce((a, c) => a + balls(found[c.id]), 0) };
}

export function localSave(): Save {
  const data: Record<string, unknown> = {};
  for (const key of ['cp-campaigns', 'cp-found', STATS_KEY]) {
    try {
      data[key] = JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      // kaputter Eintrag zählt wie keiner
    }
  }
  return readSave(data);
}

export const medalIn = (s: Save, c: CourseDef): Medal => medalFor(c, s.totals[c.id]);
export const doneCount = (s: Save) => ACHIEVEMENTS.filter((a) => s.stats.done[a.id]).length;

const medalSum = (s: Save) => [...CAMPAIGNS, ...HARD_CAMPAIGNS].reduce((a, c) => a + medalIn(s, c), 0);

/** Punkte pro Stück */
const WORTH: Record<string, number> = { holes: 10, under: 10, eagles: 20, aces: 50, rounds: 20, wins: 30 };

export function points(s: Save): number {
  const played = Object.entries(WORTH).reduce((a, [key, worth]) => a + Math.floor(s.stats.n[key] ?? 0) * worth, 0);
  return played + doneCount(s) * 50 + medalSum(s) * 50 + s.found * 10;
}

export const RANKS: [name: string, from: number][] = [
  ['Platzreife', 0],
  ['Wochenendgolfer', 300],
  ['Clubmitglied', 900],
  ['Bahnkenner', 1800],
  ['Turnierspieler', 3200],
  ['Clubmeister', 5200],
  ['Profi', 8000],
  ['Meister', 12000],
  ['Großmeister', 17500],
  ['Legende', 25000],
];

export interface Rank {
  /** 0 bis 9 */
  level: number;
  name: string;
  /** Anteil bis zum nächsten Rang, 1 beim höchsten */
  progress: number;
  /** Punkte, ab denen der nächste Rang beginnt */
  next: number | null;
}

export function rankAt(p: number): Rank {
  const level = RANKS.filter(([, min]) => p >= min).length - 1;
  const [name, from] = RANKS[level];
  const next = RANKS[level + 1]?.[1] ?? null;
  return { level, name, next, progress: next === null ? 1 : (p - from) / (next - from) };
}

/** Wie viel vom ganzen Spiel geschafft ist: Medaillen, Erfolge und Golfbälle. 100 erst, wenn wirklich alles da ist */
export function percent(s: Save): number {
  const medals = medalSum(s) / ((CAMPAIGNS.length + HARD_CAMPAIGNS.length) * 3);
  return Math.floor((medals * 0.45 + (doneCount(s) / ACHIEVEMENTS.length) * 0.35 + (s.found / ALL_BALLS) * 0.2) * 100 + 1e-6);
}
