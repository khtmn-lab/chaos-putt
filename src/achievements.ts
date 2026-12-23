// Erfolge: jeder ist ein Wert aus der Statistik, der ein Ziel erreichen muss. Neuer Erfolg = neue Zeile in ACHIEVEMENTS.
import { campaignProgress } from './campaign';
import { CAMPAIGNS } from './course';
import { campaignMedal } from './medals';
import { THEMES } from './scenery';
import type { StatsSave } from './stats-data';

export interface Achievement {
  /** wird gespeichert, nie ändern */
  id: string;
  name: string;
  text: string;
  goal: number;
  value: (s: StatsSave) => number;
  /** Steht bis zum Erreichen nur als Fragezeichen in der Liste */
  secret?: boolean;
}

const n = (...keys: string[]) => (s: StatsSave) => keys.reduce((a, k) => a + (s.n[k] ?? 0), 0);
const max = (key: string) => (s: StatsSave) => s.max[key] ?? 0;
const medals = (min: number) => () => CAMPAIGNS.filter((c) => campaignMedal(c.id) >= min).length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'ace', name: 'Volltreffer', text: 'Hole in One', goal: 1, value: n('aces') },
  { id: 'aces', name: 'Ass-Sammler', text: '10 Holes in One', goal: 10, value: n('aces') },
  { id: 'under', name: 'Erster Birdie', text: 'Ein Loch unter Par', goal: 1, value: n('under') },
  { id: 'unders', name: 'Vogelschwarm', text: '50 Löcher unter Par', goal: 50, value: n('under') },
  { id: 'eagle', name: 'Adlerauge', text: '2 Schläge unter Par', goal: 1, value: n('eagles') },
  { id: 'streak', name: 'Lauf', text: '3 Löcher in Folge unter Par', goal: 3, value: max('streak') },
  { id: 'streak6', name: 'Nicht zu stoppen', text: '6 Löcher in Folge unter Par', goal: 6, value: max('streak') },
  { id: 'clean', name: 'Saubere Runde', text: 'Eine Runde ohne Bogey', goal: 1, value: n('cleanRounds') },
  { id: 'putt', name: 'Fernputt', text: 'Aus 10 m eingelocht', goal: 10, value: max('sunkFrom') },
  { id: 'bank', name: 'Billard', text: 'Über 3 Banden eingelocht', goal: 3, value: max('sunkWalls') },
  { id: 'long', name: 'Weitschuss', text: 'Ein Schlag über 30 m', goal: 30, value: max('longest') },
  { id: 'longer', name: 'Kanone', text: 'Ein Schlag über 60 m', goal: 60, value: max('longest') },
  { id: 'air', name: 'Überflieger', text: '2 Sekunden in der Luft', goal: 2, value: max('air') },
  { id: 'holes', name: 'Stammspieler', text: '100 Löcher gespielt', goal: 100, value: n('holes') },
  { id: 'holes500', name: 'Dauerbrenner', text: '500 Löcher gespielt', goal: 500, value: n('holes') },
  { id: 'distance', name: 'Wandertag', text: '10 km gerollt', goal: 10000, value: n('distance') },
  { id: 'wall', name: 'Pingpong', text: '500 Bandentreffer', goal: 500, value: n('wall') },
  { id: 'oob', name: 'Verlaufen', text: '25-mal im Aus', goal: 25, value: n('oob') },
  { id: 'friends', name: 'Gute Gesellschaft', text: '10 Runden mit Freunden', goal: 10, value: n('friendRounds') },
  { id: 'crowd', name: 'Volles Haus', text: 'Runde zu viert', goal: 4, value: max('players') },
  { id: 'win', name: 'Sieger', text: 'Eine Runde gewonnen', goal: 1, value: n('wins') },
  { id: 'wins', name: 'Seriensieger', text: '10 Runden gewonnen', goal: 10, value: n('wins') },
  { id: 'chaos', name: 'Chaos überlebt', text: 'Eine Chaos-Partie beendet', goal: 1, value: n('chaosRounds') },
  { id: 'trap', name: 'Fallensteller', text: '10-mal jemanden erwischt', goal: 10, value: n('trap') },
  { id: 'crash', name: 'Bruchpilot', text: '25-mal in Fallen geraten', goal: 25, value: n('mine', 'tank', 'mover') },
  { id: 'bump', name: 'Autoscooter', text: '25-mal jemanden angerempelt', goal: 25, value: n('bumpGiven') },
  { id: 'lucky', name: 'Glückspilz', text: '25 Power-Ups', goal: 25, value: n('powerup') },
  { id: 'unlucky', name: 'Pechvogel', text: '25 Anti-Ups', goal: 25, value: n('antiup') },
  { id: 'world', name: 'Weltreise', text: 'In jeder Landschaft gespielt', goal: THEMES.length, value: (s) => THEMES.filter((t) => s.themes[t.id]).length },
  { id: 'medal', name: 'Edelmetall', text: 'Eine Medaille', goal: 1, value: medals(1) },
  { id: 'gold', name: 'Goldrausch', text: '3 Goldmedaillen', goal: 3, value: medals(3) },
  { id: 'tour', name: 'Auf Tour', text: 'Alle Kampagnen beendet', goal: CAMPAIGNS.length, value: () => CAMPAIGNS.filter((c) => campaignProgress(c.id).total).length },
  { id: 'lastchance', name: 'Letzte Chance', text: 'Mit dem letzten erlaubten Schlag eingelocht', goal: 1, value: n('lastChance'), secret: true },
  { id: 'nightowl', name: 'Nachteule', text: 'Nach Mitternacht gespielt', goal: 1, value: n('nightHoles'), secret: true },
  { id: 'twice', name: 'Doppelblitz', text: '2 Holes in One hintereinander', goal: 2, value: max('aceStreak'), secret: true },
  { id: 'clockwork', name: 'Uhrwerk', text: 'Eine Runde lang immer gleich viele Schläge', goal: 1, value: n('evenRounds'), secret: true },
  { id: 'close', name: 'Haarscharf', text: 'Mit einem Schlag Vorsprung gewonnen', goal: 1, value: n('closeWins'), secret: true },
  { id: 'poke', name: 'Stupser', text: 'Den Ball auf der Startseite 25-mal angestupst', goal: 25, value: n('pokes'), secret: true },
];

/** Neu Erreichtes eintragen und zurückgeben. Einmal Erreichtes bleibt, auch wenn sich Ziele ändern. */
export function checkAchievements(s: StatsSave): Achievement[] {
  const fresh = ACHIEVEMENTS.filter((a) => !s.done[a.id] && a.value(s) >= a.goal);
  for (const a of fresh) s.done[a.id] = Date.now();
  return fresh;
}

export const achievementCount = (s: StatsSave) => ACHIEVEMENTS.filter((a) => s.done[a.id]).length;
