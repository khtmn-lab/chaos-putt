// Dauerhafte Statistik: sammelt während des Lochs und speichert am Lochende.
import { progressChanged } from './account/sync';
import { checkAchievements, type Achievement } from './achievements';
import type { ShotRecord, StatKey } from './game';
import { cleanStats, STATS_KEY, type StatsSave } from './stats-data';

export function loadStats(): StatsSave {
  try {
    return cleanStats(JSON.parse(localStorage.getItem(STATS_KEY) ?? '{}'));
  } catch {
    return cleanStats(null);
  }
}

export class StatsRecorder {
  private pending = cleanStats(null);
  /** Löcher unter Par hintereinander in dieser Runde */
  private streak = 0;
  /** Holes in One hintereinander in dieser Runde */
  private aces = 0;

  constructor(private onAchievements: (list: Achievement[]) => void) {
    // Schon Erreichtes (Medaillen aus der Zeit vor den Erfolgen) ohne Meldung eintragen
    this.save(false);
    window.addEventListener('pagehide', () => this.save());
  }

  startRound() {
    this.streak = this.aces = 0;
  }

  /** Außerhalb einer Runde gezählt, gleich speichern */
  addNow(key: string) {
    this.add(key);
    this.save();
  }

  add(key: StatKey | string, amount = 1) {
    this.pending.n[key] = (this.pending.n[key] ?? 0) + amount;
  }

  best(key: string, value: number) {
    this.pending.max[key] = Math.max(this.pending.max[key] ?? 0, value);
  }

  shot(s: ShotRecord) {
    this.best('longest', s.length);
    this.best('air', s.air);
    if (!s.sunk) return;
    this.best('sunkFrom', s.from);
    this.best('sunkWalls', s.walls);
  }

  /** Loch beendet; inCup = wirklich eingelocht, key = Loch für das Angstloch (nur feste Kurse) */
  hole(strokes: number, par: number, inCup: boolean, theme: string, max: number, key?: string) {
    if (key) {
      this.pending.tries[key] = 1;
      this.pending.spent[key] = strokes;
    }
    this.add('holes');
    if (new Date().getHours() < 4) this.add('nightHoles');
    if (inCup && strokes === max) this.add('lastChance');
    this.aces = inCup && strokes === 1 ? this.aces + 1 : 0;
    this.best('aceStreak', this.aces);
    this.add('strokes', strokes);
    this.pending.themes[theme] = (this.pending.themes[theme] ?? 0) + 1;
    const under = inCup ? par - strokes : 0;
    if (inCup && strokes === 1) this.add('aces');
    if (under > 0) this.add('under');
    if (under > 1) this.add('eagles');
    this.streak = under > 0 ? this.streak + 1 : 0;
    this.best('streak', this.streak);
    this.save();
  }

  round(r: { strokes: number[]; pars: number[]; players: number; won: boolean; party: boolean; lead: number }) {
    this.add('rounds');
    if (r.players > 1) {
      this.add('friendRounds');
      this.best('players', r.players);
      if (r.won) this.add('wins');
      if (r.won && r.lead === 1) this.add('closeWins');
    }
    if (r.party) this.add('chaosRounds');
    if (r.pars.length >= 5 && !r.party && r.pars.every((p, i) => r.strokes[i] != null && r.strokes[i] <= p)) this.add('cleanRounds');
    if (r.pars.length >= 9 && r.pars.every((_, i) => r.strokes[i] != null && r.strokes[i] === r.strokes[0])) this.add('evenRounds');
    this.save();
  }

  private save(tell = true) {
    const p = this.pending;
    this.pending = cleanStats(null);
    const s = loadStats();
    const before = JSON.stringify(s);
    for (const part of ['n', 'themes', 'tries', 'spent'] as const) for (const [k, v] of Object.entries(p[part])) s[part][k] = Math.round(((s[part][k] ?? 0) + v) * 100) / 100;
    for (const [k, v] of Object.entries(p.max)) s.max[k] = Math.max(s.max[k] ?? 0, v);
    const fresh = checkAchievements(s);
    if (JSON.stringify(s) === before) return;
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(s));
    } catch {
      return; // Speicher voll oder gesperrt: dann eben ohne Statistik
    }
    progressChanged();
    if (tell && fresh.length) this.onAchievements(fresh);
  }
}
