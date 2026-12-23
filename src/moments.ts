// Töne zum Ergebnis am Loch: eine Melodie je nach Schlagzahl und das Publikum (Applaus, Jubel, Raunen).
import { env, tone, type Synth } from './synth';

export type MomentSound = 'ace' | 'eagle' | 'birdie' | 'par' | 'bogey' | 'double' | 'applause' | 'cheer' | 'ooh' | 'bronze' | 'silver' | 'gold';

/** Melodie zum Ergebnis eines eingelochten Balls */
export function resultSound(strokes: number, par: number): MomentSound {
  if (strokes === 1) return 'ace';
  const d = strokes - par;
  return d <= -2 ? 'eagle' : d === -1 ? 'birdie' : d === 0 ? 'par' : d === 1 ? 'bogey' : 'double';
}

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Töne als [Zeit in s, MIDI-Note, Dauer in s] */
function tune(notes: [at: number, note: number, dur: number][], peak: number, type: OscillatorType = 'triangle'): Synth {
  return (c, o, t, s) => {
    for (const [at, n, dur] of notes) {
      // kurz nach dem Klappern im Becher
      tone(c, o, t + 0.16 + at, type, midi(n), midi(n), dur, peak * s, 0.008);
      tone(c, o, t + 0.16 + at, 'sine', midi(n + 12), midi(n + 12), dur * 0.5, peak * 0.35 * s, 0.004);
    }
  };
}

/** Viele einzelne Klatscher, in einen Puffer gerechnet (count = Klatscher, len = Sekunden) */
function clapping(c: AudioContext, count: number, len: number) {
  const buf = c.createBuffer(2, Math.ceil(c.sampleRate * len), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < count; i++) {
      // schnell da, dann langsam ausdünnend
      const at = Math.floor(Math.random() ** 1.6 * (len - 0.05) * c.sampleRate);
      const n = Math.floor(c.sampleRate * (0.012 + Math.random() * 0.014));
      const f = ((900 + Math.random() * 1300) / c.sampleRate) * Math.PI * 2;
      const loud = 0.12 + Math.random() * 0.3;
      for (let k = 0; k < n; k++) {
        const e = (1 - k / n) ** 3;
        d[at + k] += (Math.sin(k * f) * 0.45 + (Math.random() * 2 - 1) * 0.55) * e * loud;
      }
    }
  }
  return buf;
}

const claps = new Map<number, AudioBuffer>();
function applause(count: number, len: number, peak: number): Synth {
  return (c, o, t, s) => {
    let buf = claps.get(count);
    if (!buf) claps.set(count, (buf = clapping(c, count, len)));
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak * s, t + 0.25);
    g.gain.setValueAtTime(peak * s, t + len * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(g).connect(o);
    src.start(t);
  };
}

/** Mehrere Stimmen auf einem Vokal: Tonhöhe von f0 über f1 nach f2 */
function voices(n: number, [f0, f1, f2]: number[], formants: number[], len: number, peak: number): Synth {
  return (c, o, t, s) => {
    const mix = env(c, o, t, peak * s, len * 0.22, len * 0.78);
    for (const f of formants) {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 5;
      bp.connect(mix);
      for (let i = 0; i < n; i++) {
        const osc = c.createOscillator();
        osc.type = 'sawtooth';
        // tiefe und hohe Stimmen gemischt, keine genau gleich
        const k = (i % 2 ? 1.5 : 1) * (0.88 + Math.random() * 0.26);
        const at = t + Math.random() * 0.12;
        osc.frequency.setValueAtTime(f0 * k, at);
        osc.frequency.linearRampToValueAtTime(f1 * k, at + len * 0.3);
        osc.frequency.linearRampToValueAtTime(f2 * k, at + len);
        osc.connect(bp);
        osc.start(at);
        osc.stop(t + len + 0.15);
      }
    }
  };
}

const woo = voices(5, [210, 390, 330], [700, 1150], 1.5, 0.16);
const bigApplause = applause(520, 3.6, 0.55);

export const MOMENTS: Record<MomentSound, Synth> = {
  // Hole in One: große Fanfare
  ace: tune([[0, 67, 0.1], [0.1, 72, 0.1], [0.2, 76, 0.1], [0.3, 79, 0.28], [0.58, 76, 0.1], [0.68, 79, 0.1], [0.78, 84, 0.7], [0.78, 76, 0.7], [0.78, 72, 0.7]], 0.2),
  eagle: tune([[0, 72, 0.1], [0.09, 76, 0.1], [0.18, 79, 0.1], [0.27, 84, 0.16], [0.43, 88, 0.45], [0.43, 79, 0.45]], 0.19),
  birdie: tune([[0, 72, 0.1], [0.09, 76, 0.1], [0.18, 79, 0.1], [0.27, 84, 0.32]], 0.19),
  // Par: zufriedenes Ding-Dong
  par: tune([[0, 72, 0.16], [0.15, 79, 0.34]], 0.18),
  bogey: tune([[0, 76, 0.14], [0.15, 74, 0.14], [0.3, 69, 0.36]], 0.16),
  // schlechter: tapsig nach unten
  double: tune([[0, 67, 0.17], [0.2, 66, 0.17], [0.4, 65, 0.17], [0.6, 60, 0.5]], 0.16),
  // Medaillen: gleiche Fanfare, jede Stufe länger und voller
  bronze: tune([[0, 67, 0.14], [0.16, 72, 0.14], [0.32, 76, 0.55], [0.32, 67, 0.55]], 0.18),
  silver: tune([[0, 67, 0.12], [0.14, 72, 0.12], [0.28, 76, 0.12], [0.42, 79, 0.3], [0.74, 77, 0.12], [0.88, 79, 0.75], [0.88, 76, 0.75], [0.88, 72, 0.75]], 0.17),
  gold: tune(
    [
      [0, 67, 0.1], [0.12, 67, 0.1], [0.24, 72, 0.22], [0.24, 64, 0.22], [0.5, 76, 0.22], [0.5, 67, 0.22], [0.76, 79, 0.4], [0.76, 72, 0.4],
      [1.2, 77, 0.12], [1.34, 79, 0.12], [1.48, 81, 0.22], [1.48, 77, 0.22], [1.74, 83, 0.22], [1.74, 79, 0.22],
      [2, 84, 1.3], [2, 79, 1.3], [2, 76, 1.3], [2, 72, 1.3], [2.12, 88, 0.5], [2.24, 91, 0.5], [2.36, 96, 0.9],
    ],
    0.15,
  ),
  applause: applause(170, 2.2, 0.32),
  cheer: (c, o, t, s) => {
    bigApplause(c, o, t, s);
    woo(c, o, t + 0.1, s);
  },
  // knapp vorbei
  ooh: voices(5, [215, 250, 165], [430, 820], 1.15, 0.2),
};
