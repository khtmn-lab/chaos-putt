import { floor, wall } from './builder';
import { harborModels } from './harbor';
import type { CourseDef, HoleDef, TrackPiece } from './types';

/*
 * Dritte Chaos-Strecke: vom Kai auf den Steg, zwischen den Kränen hinauf, über die lange Rampe hinunter,
 * mit Schwung über das Wasser und auf dem hinteren Steg zurück zum Grün.
 * Aufbau wie in chaos.ts: ein Punkt pro Stützstelle, dazwischen je ein Abschnitt.
 */

const track: TrackPiece = {
  type: 'track',
  width: 6,
  wallHeight: 0.5,
  points: [
    [0, 0, 8], //  0 Start auf dem Kai
    [0, 0, -5], //  1
    [0, 0, -16], //  2 Steg ohne Banden
    [5, 0.15, -25], //  3 Rechtskurve
    [15, 0.7, -28], //  4 bergauf
    [24, 1.5, -23], //  5 Kehre
    [26.5, 2.2, -13], //  6
    [28.5, 2.5, -7], //  7
    [34, 2.6, -4], //  8 oben am Kai
    [39.5, 2.6, -7], //  9 Anfang der Rampe
    [41, 2.4, -13], // 10
    [41, 1.65, -24], // 11
    [41, 0.85, -36], // 12
    [41, 1.3, -41.5], // 13 Absprung
    [41, 0.55, -46], // 14 Wasser
    [40, 0.3, -55], // 15 Landung
    [33, 0.25, -64], // 16 Linkskurve
    [21, 0.2, -67], // 17
    [9, 0.2, -67], // 18 Auslauf
    [5, 0.2, -67], // 19
  ],
  segments: [
    { kind: 'flat', walls: true }, // Kai
    { kind: 'flat', walls: false, bridge: true }, // Steg ohne Banden
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: true, bridge: true }, // bergauf
    { kind: 'flat', walls: true, bridge: true }, // Kehre
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: true, bridge: true }, // oben
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: true, bridge: true }, // lange Rampe
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: true, bridge: true }, // Absprung
    { kind: 'flat', gap: true }, // übers Wasser
    { kind: 'flat', walls: true, bridge: true }, // Landung
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: true, bridge: true },
    { kind: 'flat', walls: false, bridge: true }, // Steg ohne Banden
    { kind: 'flat', walls: true },
  ],
};

const GREEN = { x1: -4, x2: 5.05, z1: -70.5, z2: -63.5, y: 0.19 };

const hole: HoleDef = {
  name: 'Chaos-Hafen',
  par: 9,
  start: [0, 0, 5],
  startYaw: 0,
  cup: [0, GREEN.y, -67],
  timeLimit: 300,
  maxStrokes: 15,
  basin: [[-13, -6], [53, -6], [53, -76], [9, -76], [9, -58], [-13, -58]],
  pieces: [
    track,
    wall(-3, 8, 3, 8, 0.5), // Rückwand am Start
    floor(GREEN.x1, GREEN.z1, GREEN.x2, GREEN.z2, GREEN.y),
    wall(GREEN.x1, GREEN.z1, GREEN.x2, GREEN.z1, 0.5, GREEN.y),
    wall(GREEN.x1, GREEN.z2, GREEN.x2, GREEN.z2, 0.5, GREEN.y),
    wall(GREEN.x1, GREEN.z1, GREEN.x1, GREEN.z2, 0.5, GREEN.y),
    // Ecken neben der Einfahrt
    wall(GREEN.x2, GREEN.z1, GREEN.x2, -70.1, 0.5, GREEN.y),
    wall(GREEN.x2, -63.9, GREEN.x2, GREEN.z2, 0.5, GREEN.y),
  ],
  fixtures: harborModels,
};

export const HAFEN: CourseDef = {
  id: 'hafen',
  name: 'Chaos-Hafen',
  description: 'Stege, Kräne, Wasser',
  holes: [hole],
  party: { rounds: 9, choose: true },
  avoid: ['reef'],
};
