// Klänge der Einloch-Töne (Auswahl in cup-sounds.ts) und das Zeichen, dass ein Freund fertig ist.
import { noise, tone, type Synth } from './synth';

export type CupSound = 'toneBell' | 'toneCoin' | 'toneGong' | 'friendIn';

/** Teiltöne: Verhältnis zum Grundton, Lautstärke, Dauer */
const ring = (f: number, parts: [ratio: number, peak: number, dur: number][], attack = 0.002): Synth => (c, o, t, s) => {
  for (const [r, peak, dur] of parts) tone(c, o, t, 'sine', f * r, f * r * 0.999, dur, peak * s, attack);
};
const bell = ring(1046.5, [[0.5, 0.12, 2.2], [1, 0.2, 1.8], [1.19, 0.09, 1.3], [1.5, 0.08, 1.1], [2, 0.1, 0.9], [2.74, 0.05, 0.5], [4.07, 0.03, 0.25]]);
const clink = ring(2093, [[1, 0.13, 0.22], [1.51, 0.1, 0.16], [2.43, 0.05, 0.1]], 0.001);
const gong = ring(130.8, [[1, 0.34, 2.8], [1.48, 0.17, 2.3], [2.02, 0.16, 2], [2.71, 0.1, 1.5], [3.43, 0.07, 1.1]], 0.02);

export const TONES: Record<CupSound, Synth> = {
  toneBell: (c, o, t, s) => bell(c, o, t, s * 0.8),
  // Münze fällt und kreiselt aus: die Abstände werden immer kürzer
  toneCoin: (c, o, t, s) => {
    let at = t;
    for (let i = 0; i < 8; i++) {
      clink(c, o, at, 1.7 * s * 0.86 ** i);
      at += 0.15 * 0.76 ** i;
    }
  },
  toneGong: (c, o, t, s) => {
    gong(c, o, t, s * 0.6);
    noise(c, o, t, 0.12, 0.2 * s, 'lowpass', 900, 300, 1, 0.003);
    // Schimmern, das erst nach dem Schlag aufblüht
    noise(c, o, t + 0.05, 1.2, 0.05 * s, 'bandpass', 1500, 700, 2, 0.3);
  },
  friendIn: (c, o, t, s) => {
    for (const [at, f] of [[0, 784], [0.12, 1046.5]]) {
      tone(c, o, t + at, 'sine', f, f, 0.28, 0.2 * s, 0.006);
      tone(c, o, t + at, 'triangle', f * 2, f * 2, 0.1, 0.05 * s, 0.004);
    }
  },
};
