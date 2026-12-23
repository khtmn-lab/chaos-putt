import { floor, wall } from './builder';
import type { CourseDef, HoleDef, TrackPiece } from './types';

/*
 * Zweite Chaos-Strecke: in einer weiten Schleife auf den Gipfel, über die Brücke zurück über den Start,
 * mit Anlauf über die Schlucht und durch die Halfpipe hinunter zum Grün.
 * Aufbau wie in chaos.ts: ein Punkt pro Stützstelle, dazwischen je ein Abschnitt.
 */

const track: TrackPiece = {
  type: 'track',
  width: 6,
  wallHeight: 0.5,
  points: [
    [0, 0, 8], //  0 Start
    [0, 0, -7], //  1
    [-6, 0, -17], //  2 Linkskurve
    [-17, 0.4, -20], //  3 bergauf
    [-26, 1.1, -13], //  4 Kehre
    [-26, 1.9, -2], //  5
    [-18, 2.4, 3], //  6 Gipfel ohne Banden
    [-8, 2.4, 0], //  7
    [8, 2.4, -6], //  8 Brücke über den Start
    [18, 2.1, -13], //  9 Abfahrt
    [23, 1.2, -23], // 10
    [24, 1.5, -30], // 11 Absprung
    [24, 1, -33], // 12 Schlucht
    [23, 0.6, -42], // 13 Landung
    [16, 0.4, -52], // 14 Halfpipe
    [4, 0.25, -56], // 15 Halfpipe
    [-8, 0.2, -56], // 16 Auslauf
    [-11, 0.2, -56], // 17
  ],
  segments: [
    { kind: 'flat', walls: true }, // Start
    { kind: 'flat', walls: true }, // Linkskurve
    { kind: 'flat', walls: true }, // bergauf
    { kind: 'flat', walls: true }, // Kehre
    { kind: 'flat', walls: true },
    { kind: 'flat', walls: true },
    { kind: 'flat', walls: false }, // Gipfel ohne Banden
    { kind: 'flat', walls: true, bridge: true }, // Brücke
    { kind: 'flat', walls: true },
    { kind: 'flat', walls: true }, // Abfahrt
    { kind: 'flat', walls: true }, // Absprung
    { kind: 'flat', gap: true }, // Schlucht
    { kind: 'flat', walls: true }, // Landung
    { kind: 'pipe' }, // Halfpipe
    { kind: 'pipe' },
    { kind: 'flat', walls: true }, // Auslauf
    { kind: 'flat', walls: true },
  ],
};

const GREEN = { x1: -20, x2: -10.95, z1: -59.5, z2: -52.5, y: 0.19 };

const hole: HoleDef = {
  name: 'Chaos-Gipfel',
  par: 10,
  start: [0, 0, 5],
  startYaw: 0,
  cup: [-16, GREEN.y, -56],
  timeLimit: 300,
  maxStrokes: 15,
  pieces: [
    track,
    wall(-3, 8, 3, 8, 0.5), // Rückwand am Start
    floor(GREEN.x1, GREEN.z1, GREEN.x2, GREEN.z2, GREEN.y),
    wall(GREEN.x1, GREEN.z1, GREEN.x2, GREEN.z1, 0.5, GREEN.y),
    wall(GREEN.x1, GREEN.z2, GREEN.x2, GREEN.z2, 0.5, GREEN.y),
    wall(GREEN.x1, GREEN.z1, GREEN.x1, GREEN.z2, 0.5, GREEN.y),
    // Ecken neben der Einfahrt
    wall(GREEN.x2, GREEN.z1, GREEN.x2, -59.1, 0.5, GREEN.y),
    wall(GREEN.x2, -52.9, GREEN.x2, GREEN.z2, 0.5, GREEN.y),
  ],
};

export const GIPFEL: CourseDef = {
  id: 'gipfel',
  name: 'Chaos-Gipfel',
  description: 'Bergauf, Brücke, Schlucht',
  holes: [hole],
  party: { rounds: 9, choose: true },
};
