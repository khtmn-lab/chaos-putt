import type { HoleDef } from './course';
import type { PlayerInfo, Stats } from './net';

// Ehrungen am Spielende: aus Punkten und den Zählern jedes Spielers (siehe StatKey in game.ts)

export interface Award {
  title: string;
  /** Kurze Erklärung mit dem Wert des Gewinners */
  detail: string;
  winners: PlayerInfo[];
}

interface AwardDef {
  title: string;
  /** Wert eines Spielers; höher gewinnt. 0 oder weniger = kein Anspruch */
  value: (s: Stats, holes: number[], course: HoleDef[]) => number;
  detail: (v: number) => string;
  /** Erst ab diesem Wert gibt es die Ehrung */
  min?: number;
}

const n = (s: Stats, k: string) => s[k] ?? 0;
const m = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const times = (v: number) => (v === 1 ? 'einmal' : `${v}-mal`);

const DEFS: AwardDef[] = [
  {
    title: 'Ass im Ärmel',
    value: (_s, h) => h.filter((x) => x === 1).length,
    detail: (v) => (v === 1 ? 'Ein Hole in One' : `${v} Holes in One`),
  },
  {
    title: 'Fallensteller',
    value: (s) => n(s, 'trap'),
    detail: (v) => `${times(v)} jemanden von der Bahn geworfen`,
  },
  {
    title: 'Wasserratte',
    value: (s) => n(s, 'oob'),
    detail: (v) => `${times(v)} im Aus gelandet`,
  },
  {
    title: 'Autoscooter-Champion',
    value: (s) => n(s, 'bumpGiven'),
    detail: (v) => `${times(v)} jemanden angerempelt`,
  },
  {
    title: 'Punchingball',
    value: (s) => n(s, 'bumpTaken'),
    detail: (v) => `${times(v)} weggeschubst worden`,
  },
  {
    title: 'Pechvogel',
    value: (s) => n(s, 'antiup'),
    detail: (v) => (v === 1 ? 'Ein Anti-Up erwischt' : `${v} Anti-Ups erwischt`),
  },
  {
    title: 'Glückspilz',
    value: (s) => n(s, 'powerup'),
    detail: (v) => (v === 1 ? 'Ein Power-Up eingesammelt' : `${v} Power-Ups eingesammelt`),
  },
  {
    title: 'Crashtest-Dummy',
    value: (s) => n(s, 'mine') + n(s, 'tank') + n(s, 'mover'),
    detail: (v) => `${times(v)} von Fallen erwischt`,
  },
  {
    title: 'Stammgast',
    value: (s) => n(s, 'beer'),
    detail: (v) => `${times(v)} am Bierfass`,
  },
  {
    title: 'Bandenkönig',
    value: (s) => n(s, 'wall'),
    detail: (v) => `${v} Bandentreffer`,
    min: 3,
  },
  {
    title: 'Vielflieger',
    value: (s) => n(s, 'air'),
    detail: (v) => `${m(v)} Sekunden in der Luft`,
    min: 1.5,
  },
  {
    title: 'Kanonier',
    value: (s) => n(s, 'longest'),
    detail: (v) => `Längster Schlag: ${m(v)} m`,
    min: 3,
  },
  {
    title: 'Birdie-Jäger',
    value: (_s, h, c) => h.filter((x, i) => x != null && c[i] && x < c[i].par && x !== 1).length,
    detail: (v) => (v === 1 ? 'Ein Loch unter Par' : `${v} Löcher unter Par`),
  },
  {
    title: 'Schlagzahl-Sammler',
    value: (_s, h, c) => h.filter((x, i) => x != null && x >= (c[i]?.maxStrokes ?? 10)).length,
    detail: (v) => (v === 1 ? 'Einmal die Höchstzahl erreicht' : `${v}-mal die Höchstzahl erreicht`),
  },
  {
    title: 'Weltenbummler',
    value: (s) => n(s, 'distance'),
    detail: (v) => `${m(Math.round(v))} m zurückgelegt`,
    min: 10,
  },
];

/** Höchstens so viele Ehrungen, damit der Endbildschirm übersichtlich bleibt */
const MAX_AWARDS = 8;

export function computeAwards(players: PlayerInfo[], scores: Map<string, number[]>, stats: Map<string, Stats>, course: HoleDef[]): Award[] {
  const out: Award[] = [];
  for (const d of DEFS) {
    let best = 0;
    let winners: PlayerInfo[] = [];
    for (const p of players) {
      const v = d.value(stats.get(p.id) ?? {}, scores.get(p.id) ?? [], course);
      if (v <= 0 || v < (d.min ?? 0)) continue;
      if (v > best + 1e-6) {
        best = v;
        winners = [p];
      } else if (Math.abs(v - best) <= 1e-6) winners.push(p);
    }
    // Wenn alle gleich gut sind, ist es keine Ehrung
    if (winners.length && (players.length === 1 || winners.length < players.length)) out.push({ title: d.title, detail: d.detail(best), winners });
    if (out.length >= MAX_AWARDS) break;
  }
  return out;
}
