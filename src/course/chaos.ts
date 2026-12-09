import { floor, wall } from './builder';
import type { CourseDef, HoleDef, TrackPiece } from './types';

/*
 * Chaos-Modus: eine einzige, lange Strecke, die mehrmals gespielt wird.
 * Vor jeder weiteren Runde stellt jeder Spieler einen Gegenstand auf die Strecke.
 *
 * Die Strecke ist ein durchgehendes, glattes Netz entlang von Kontrollpunkten.
 * Jeder Abschnitt zwischen zwei Punkten hat eigene Eigenschaften (flach/Halfpipe, Banden, Untergrund).
 * Zum Umbauen einfach Punkte verschieben oder ergänzen und den passenden Abschnitt eintragen.
 */

const W = 6; // Breite der Strecke
const GREEN_Y = 0.3;

const track: TrackPiece = {
  type: 'track',
  width: W,
  wallHeight: 0.5,
  points: [
    [0, 0, 8], //  0 Start
    [0, 0, -6], //  1
    [0, 1.2, -19], //  2 Rampe hoch
    [0, 1.2, -32], //  3 Plateau
    [6, 1.2, -41], //  4 Rechtskurve
    [17, 1.0, -45], //  5
    [29, 0.6, -45], //  6 Abfahrt
    [43, 0.35, -45], //  7 Halfpipe
    [56, 0.2, -48], //  8 Halfpipe, leicht nach links
    [64, 0.15, -56], //  9 Linkskurve
    [66, 0.1, -67], // 10 freie Passage
    [66, 0.1, -78], // 11
    [66, 0.9, -84], // 12 Schanze
  ],
  segments: [
    { kind: 'flat', walls: true }, // Start
    { kind: 'flat', walls: true }, // Rampe
    { kind: 'flat', walls: false }, // Plateau ohne Banden
    { kind: 'flat', walls: true }, // Rechtskurve
    { kind: 'flat', walls: true },
    { kind: 'flat', walls: true }, // Abfahrt
    { kind: 'pipe' }, // Halfpipe
    { kind: 'pipe' },
    { kind: 'flat', walls: true }, // Linkskurve
    { kind: 'flat', walls: false }, // Passage ohne Banden
    { kind: 'flat', walls: true },
    { kind: 'flat', walls: true }, // Schanze
  ],
};

const chaosHole: HoleDef = {
  name: 'Chaos-Strecke',
  par: 8,
  start: [0, 0, 5],
  startYaw: 0,
  cup: [66, GREEN_Y, -98],
  timeLimit: 300,
  maxStrokes: 15,
  pieces: [
    track,
    wall(-3, 8, 3, 8, 0.5), // Rückwand am Start
    // Ziel-Grün hinter der Lücke nach der Schanze
    floor(62.5, -104, 69.5, -86, GREEN_Y),
    wall(62.5, -86, 62.5, -104, 0.5, GREEN_Y),
    wall(69.5, -86, 69.5, -104, 0.5, GREEN_Y),
    wall(62.5, -104, 69.5, -104, 0.5, GREEN_Y),
  ],
};

export const CHAOS: CourseDef = {
  id: 'chaos',
  name: 'Chaos',
  description: 'Lange Strecke, mehrere Runden. Vor jeder Runde stellt jeder einen Gegenstand auf.',
  holes: [chaosHole],
  party: { rounds: 5 },
};
