// Aufprall an der Bande, je nach Material der Landschaft. Neue Landschaft = Eintrag in MATERIAL.
import { noise, tone, type Synth } from './synth';

export type WallSound = 'wall' | 'wallIce' | 'wallStone' | 'wallShell' | 'wallBamboo' | 'wallMoss';

const MATERIAL: Record<string, WallSound> = {
  meadow: 'wall',
  autumn: 'wall',
  island: 'wall',
  desert: 'wall',
  winter: 'wallIce',
  sakura: 'wallBamboo',
  night: 'wallMoss',
  volcano: 'wallStone',
  reef: 'wallShell',
};

export const wallSound = (theme: string): WallSound => (Object.hasOwn(MATERIAL, theme) ? MATERIAL[theme] : 'wall');

/** Kein Treffer klingt genau wie der letzte */
const vary = () => 0.94 + Math.random() * 0.12;

export const WALLS: Record<WallSound, Synth> = {
  // Holz: kurzes, kräftiges Klopfen
  wall: (c, o, t, s) => {
    const k = vary();
    tone(c, o, t, 'triangle', 420 * k, 190 * k, 0.09, 0.7 * s);
    tone(c, o, t, 'sine', 160 * k, 90 * k, 0.12, 0.6 * s);
    noise(c, o, t, 0.06, 0.45 * s, 'bandpass', 1400 * k, 600, 1.5);
  },
  // Eis: heller, gläserner Klick mit feinem Splittern
  wallIce: (c, o, t, s) => {
    const k = vary();
    tone(c, o, t, 'sine', 1900 * k, 1860 * k, 0.16, 0.34 * s, 0.001);
    tone(c, o, t, 'sine', 3130 * k, 3090 * k, 0.11, 0.2 * s, 0.001);
    tone(c, o, t, 'sine', 4870 * k, 4800 * k, 0.07, 0.1 * s, 0.001);
    tone(c, o, t, 'sine', 330 * k, 200 * k, 0.07, 0.5 * s, 0.002);
    for (const d of [0, 0.03, 0.055]) noise(c, o, t + d, 0.02, 0.22 * s, 'highpass', 5200, 4200, 1, 0.001);
  },
  // Stein: hart und trocken, wenig Ton
  wallStone: (c, o, t, s) => {
    const k = vary();
    noise(c, o, t, 0.035, 0.95 * s, 'bandpass', 2300 * k, 1500, 1.2, 0.001);
    noise(c, o, t, 0.09, 0.6 * s, 'lowpass', 700, 260, 1, 0.001);
    tone(c, o, t, 'triangle', 760 * k, 640 * k, 0.035, 0.45 * s, 0.001);
    tone(c, o, t, 'sine', 125 * k, 70 * k, 0.11, 0.75 * s, 0.002);
  },
  // Muschel: hohles, keramisches Klingen
  wallShell: (c, o, t, s) => {
    const k = vary();
    tone(c, o, t, 'sine', 930 * k, 910 * k, 0.17, 0.42 * s, 0.001);
    tone(c, o, t, 'sine', 1540 * k, 1510 * k, 0.12, 0.26 * s, 0.001);
    tone(c, o, t, 'sine', 2480 * k, 2440 * k, 0.07, 0.15 * s, 0.001);
    tone(c, o, t, 'sine', 260 * k, 170 * k, 0.08, 0.45 * s, 0.002);
    noise(c, o, t, 0.03, 0.3 * s, 'bandpass', 3000, 2200, 2, 0.001);
  },
  // Bambus: hohl und rund
  wallBamboo: (c, o, t, s) => {
    const k = vary();
    tone(c, o, t, 'triangle', 610 * k, 520 * k, 0.12, 0.7 * s, 0.001);
    tone(c, o, t, 'sine', 1240 * k, 1080 * k, 0.05, 0.28 * s, 0.001);
    noise(c, o, t, 0.04, 0.4 * s, 'bandpass', 950, 650, 3, 0.001);
  },
  // Moos auf altem Holz: gedämpft
  wallMoss: (c, o, t, s) => {
    const k = vary();
    tone(c, o, t, 'sine', 250 * k, 120 * k, 0.12, 0.85 * s, 0.004);
    tone(c, o, t, 'triangle', 360 * k, 210 * k, 0.05, 0.3 * s, 0.003);
    noise(c, o, t, 0.08, 0.4 * s, 'lowpass', 620, 260, 1, 0.004);
  },
};
