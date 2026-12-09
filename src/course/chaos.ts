import { arc, bumper, floor, halfpipe, spinner, straight, wall, walls } from './builder';
import type { CourseDef, HoleDef } from './types';

/*
 * Chaos-Modus: eine einzige, lange Karte. Hier wird dauerhaft weitergebaut.
 * Abschnitte (in Spielrichtung):
 *  1. Startplatz
 *  2. Rampe hoch auf ein Plateau
 *  3. Plateau ohne Banden mit Drehmühle (Absturzgefahr)
 *  4. Rechtskurve mit Banden
 *  5. Abfahrt
 *  6. Halfpipe-Rinne
 *  7. Linkskurve
 *  8. Schmale Eisbrücke ohne Banden
 *  9. Sprungschanze über eine Lücke
 * 10. Ziel-Grün mit Bumpern
 */

const W = 3; // Standardbreite
const PLATEAU_Y = 1.0;

const chaosHole: HoleDef = {
  name: 'Chaos-Strecke',
  par: 9,
  start: [0, 0, 6],
  startYaw: 0,
  cup: [34, 0.4, -45],
  timeLimit: 300,
  maxStrokes: 15,
  pieces: [
    // 1. Startplatz
    floor(-W / 2, 0, W / 2, 8),
    ...walls([[-W / 2, 0], [-W / 2, 8], [W / 2, 8], [W / 2, 0]], 0.4, 0, false),

    // 2. Rampe hoch aufs Plateau
    ...straight([0, 0, 0], [0, PLATEAU_Y, -5], { width: W, wallHeight: 0.5 }),

    // 3. Plateau ohne Banden, schmaler, mit Drehmühle
    ...straight([0, PLATEAU_Y, -5], [0, PLATEAU_Y, -14], { width: 2.2, walls: 'none' }),
    spinner(0, PLATEAU_Y, -9.5, 1.9, 1.2),

    // 4. Rechtskurve (Richtung +x), Banden außen und innen
    ...arc(5, -14, 5, Math.PI, Math.PI * 1.5, PLATEAU_Y, PLATEAU_Y, { width: W, walls: 'both' }, 12),

    // 5. Abfahrt
    ...straight([5, PLATEAU_Y, -19], [13, 0.6, -19], { width: W }),

    // 6. Halfpipe-Rinne, leicht abschüssig
    ...halfpipe([12.8, 0.6, -19], [29.2, 0.1, -19], 1.6),

    // 7. Linkskurve (Richtung -z)
    ...arc(29, -24, 5, Math.PI / 2, 0, 0.1, 0.1, { width: W, walls: 'both' }, 12),

    // 8. Schmale Eisbrücke ohne Banden
    ...straight([34, 0.1, -24], [34, 0.1, -31], { width: 1.6, walls: 'none', surface: 'ice' }),

    // 9. Sprungschanze, danach eine Lücke
    ...straight([34, 0.1, -31], [34, 0.85, -34.5], { width: 2.4, wallHeight: 0.4 }),

    // 10. Ziel-Grün (Landezone), Banden links, rechts und hinten
    floor(30.5, -49, 37.5, -35.7, 0.4),
    wall(30.5, -35.7, 30.5, -49, 0.5, 0.4),
    wall(37.5, -35.7, 37.5, -49, 0.5, 0.4),
    wall(30.5, -49, 37.5, -49, 0.5, 0.4),
    bumper(32.3, 0.4, -41.5, 0.4),
    bumper(35.7, 0.4, -41.5, 0.4),
    bumper(34, 0.4, -43.2, 0.3),
  ],
};

export const CHAOS: CourseDef = {
  id: 'chaos',
  name: 'Chaos',
  description: 'Eine lange, wilde Strecke mit Halfpipe, Sprung und Abgründen',
  holes: [chaosHole],
};
