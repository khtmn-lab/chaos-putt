// Lustige Soundeffekte, komplett im Browser erzeugt (Web Audio, keine Dateien).
// Lautstärke 0..1 wird gespeichert (ESC-Menü).
import { MOMENTS, type MomentSound } from './moments';
import { Reverb, type Space } from './reverb';
import { noise, tone, env, type Synth } from './synth';
import { TONES, type CupSound } from './tones';
import { WALLS, type WallSound } from './wall-sounds';

export type SoundName =
  | 'putt'
  | 'cup'
  | 'boing'
  | 'bonk'
  | 'whoosh'
  | 'zap'
  | 'magnet'
  | 'clang'
  | 'boom'
  | 'rocket'
  | 'pop'
  | 'squish'
  | 'slip'
  | 'hiccup'
  | 'splash'
  | 'thud'
  | 'pew'
  | 'pickup'
  | 'power'
  | 'meow'
  | 'belt'
  | 'wobble'
  | 'sparkle'
  | 'glimmer'
  | 'click'
  | 'roll'
  | 'pole'
  | 'rim'
  | 'suspense'
  | 'screech'
  | 'tube'
  | MomentSound
  | WallSound
  | CupSound;

/** So laut bleibt alles, wenn ein anderer Tab offen ist */
const AWAY = 0.25;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private final: GainNode | null = null;
  private reverb: Reverb | null = null;
  private last = new Map<SoundName, number>();
  volume = Number(localStorage.getItem('cp-volume') ?? '0.6');

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    localStorage.setItem('cp-volume', String(this.volume));
    this.setMuted(false);
  }

  /** Alles stumm, ohne die eingestellte Lautstärke zu verlieren */
  muted = false;
  setMuted(on: boolean) {
    this.muted = on;
    this.level(0.02);
  }

  /** Spiel liegt in einem Tab im Hintergrund: leiser, und der Ball rollt dort nicht hörbar weiter */
  private away = false;
  setAway(on: boolean) {
    this.away = on;
    if (on) this.setRoll(0, null);
    this.level(on ? 0.25 : 0.12);
  }

  private level(ease: number) {
    if (this.master) this.master.gain.value = this.volume;
    this.final?.gain.setTargetAtTime(this.muted ? 0 : this.away ? AWAY : 1, this.ctx!.currentTime, ease);
  }

  /** Gemeinsamer Ausgang für Effekte, Umgebung und Musik (null bis zur ersten Nutzeraktion) */
  get output() {
    return this.final;
  }

  /** Was hier zusätzlich hineingeht, hallt im aktuellen Raum nach */
  get echo() {
    return this.reverb?.input ?? null;
  }

  setSpace(space: Space) {
    this.reverb?.set(space);
  }

  /** Browser erlauben Ton erst nach einer Nutzeraktion */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.final = this.ctx.createGain();
      this.final.gain.value = this.muted ? 0 : this.away ? AWAY : 1;
      this.final.connect(this.ctx.destination);
      this.reverb = new Reverb(this.ctx, this.final);
      this.master.connect(this.final);
      this.master.connect(this.reverb.input);
      for (const fn of this.unlockHandlers.splice(0)) fn();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Für die Musik: gemeinsamer AudioContext (null bis zur ersten Nutzeraktion) */
  get context() {
    return this.ctx;
  }
  private unlockHandlers: (() => void)[] = [];
  onUnlock(fn: () => void) {
    if (this.ctx) fn();
    else this.unlockHandlers.push(fn);
  }

  // Dauerhaftes Rollgeräusch wie ein echter Ball auf dem Grün: ein tiefes, weiches Grummeln
  // (braunes Rauschen) plus ein ganz leises Rascheln vom Untergrund. Kein periodisches Pulsieren,
  // das klang wie ein Motor. Beide Schichten folgen nur dem Tempo, sanft ein- und ausgeblendet.
  private roll: { rumble: GainNode; rumbleLp: BiquadFilterNode; grain: GainNode; grainBp: BiquadFilterNode } | null = null;
  setRoll(speed: number, surface: string | null) {
    const c = this.ctx;
    if (!c || !this.master || c.state !== 'running') return;
    if (!this.roll) {
      const len = c.sampleRate * 3;
      const brown = c.createBuffer(1, len, c.sampleRate);
      const pink = c.createBuffer(1, len, c.sampleRate);
      const bd = brown.getChannelData(0);
      const pd = pink.getChannelData(0);
      let last = 0, b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        // braunes Rauschen: aufsummiert, dadurch fast nur Tiefen
        last = (last + 0.02 * w) / 1.02;
        bd[i] = last * 3.2;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        pd[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
      }
      // Übergang am Schleifenende weich machen, sonst klickt es alle 3 Sekunden
      const fade = Math.floor(c.sampleRate * 0.05);
      for (const d of [bd, pd]) for (let i = 0; i < fade; i++) d[len - fade + i] = d[len - fade + i] * (1 - i / fade) + d[i] * (i / fade);
      const loop = (buf: AudioBuffer) => {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.loopEnd = buf.duration - 0.05;
        src.loopStart = 0.05;
        src.start(0, Math.random() * 2);
        return src;
      };
      const rumbleLp = c.createBiquadFilter();
      rumbleLp.type = 'lowpass';
      rumbleLp.Q.value = 0.3;
      const rumble = c.createGain();
      rumble.gain.value = 0;
      loop(brown).connect(rumbleLp).connect(rumble).connect(this.master);
      const grainBp = c.createBiquadFilter();
      grainBp.type = 'bandpass';
      grainBp.Q.value = 0.6;
      const grain = c.createGain();
      grain.gain.value = 0;
      loop(pink).connect(grainBp).connect(grain).connect(this.master);
      this.roll = { rumble, rumbleLp, grain, grainBp };
    }
    const k = surface ? Math.min(1, speed / 7) : 0;
    // Untergrund: Eis/Öl glatt und hell, Sand/Kleber dumpf und körnig, sonst Gras
    const smooth = surface === 'ice' || surface === 'oil';
    const soft = surface === 'sand' || surface === 'sticky';
    const lp = (smooth ? 520 : soft ? 160 : 260) + k * (smooth ? 900 : 380);
    const grainF = smooth ? 3200 : soft ? 900 : 1700;
    const grainAmt = smooth ? 0.35 : soft ? 0.9 : 0.5;
    const t = c.currentTime;
    // weiche Kurve: leise Bälle fast unhörbar, schnelle deutlich, aber nie laut
    const level = Math.pow(k, 1.4);
    this.roll.rumbleLp.frequency.setTargetAtTime(lp, t, 0.1);
    this.roll.grainBp.frequency.setTargetAtTime(grainF * (0.85 + k * 0.3), t, 0.1);
    this.roll.rumble.gain.setTargetAtTime(level * 0.09, t, surface ? 0.08 : 0.05);
    this.roll.grain.gain.setTargetAtTime(level * 0.012 * grainAmt, t, surface ? 0.08 : 0.05);
  }

  /** Abspielen; strength 0..1 skaliert die Lautstärke (z.B. nach Aufprall-Tempo) */
  /** Prüf-Ball rechnet im Hintergrund: nichts abspielen */
  silent = false;

  play(name: SoundName, strength = 1) {
    if (this.silent) return;
    if (!this.ctx || !this.master || this.volume <= 0 || this.muted || this.ctx.state !== 'running') return;
    // gleiches Geräusch nicht im Dauerfeuer
    const now = this.ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < 0.08) return;
    this.last.set(name, now);
    const s = Math.max(0.05, Math.min(1, strength));
    try {
      SOUNDS[name](this.ctx, this.master, now, s);
    } catch {
      /* Ton ist nicht wichtig genug für einen Absturz */
    }
  }
}

const SOUNDS: Record<SoundName, Synth> = {
  ...MOMENTS,
  ...WALLS,
  ...TONES,
  // Schläger trifft Ball
  putt: (c, o, t, s) => {
    // Putter trifft Ball: kurzes, trockenes "Tock" mit etwas Körper
    noise(c, o, t, 0.035, 0.35 * s, 'bandpass', 2600, 1800, 1.4, 0.001);
    tone(c, o, t, 'sine', 1150, 700, 0.04, 0.22 * s, 0.001);
    tone(c, o, t, 'sine', 240, 150, 0.06, 0.25 * s, 0.002);
  },
  // Ball fällt ins Loch: Plopp und Klappern, die Melodie dazu hängt vom Ergebnis ab (moments.ts)
  cup: (c, o, t) => {
    tone(c, o, t, 'sine', 260, 140, 0.12, 0.45);
    [0, 0.07, 0.12, 0.155].forEach((d, i) => noise(c, o, t + d, 0.03, 0.22 / (i + 1), 'bandpass', 3200 - i * 300, 2200, 3, 0.001));
  },
  // Fahnenstange: heller Metallklang
  pole: (c, o, t, s) => {
    [1250, 2900, 4400].forEach((f, i) => tone(c, o, t, 'sine', f, f * 0.99, 0.5 - i * 0.12, (0.2 - i * 0.05) * s));
  },
  // Kreisen am Lochrand: hohles Rattern, das schneller wird
  rim: (c, o, t, s) => {
    for (let i = 0, at = 0; i < 9; i++, at += 0.075 - i * 0.004) tone(c, o, t + at, 'triangle', 330 + (i % 2) * 70, 240, 0.05, (0.34 - i * 0.02) * s);
    noise(c, o, t, 0.55, 0.14 * s, 'bandpass', 700, 1100, 4);
  },
  // Trampolin
  boing: (c, o, t, s) => {
    const osc = tone(c, o, t, 'sine', 180, 180, 0.5, 0.6 * s);
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.12);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.45);
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 18;
    lg.gain.value = 40;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + 0.55);
  },
  // Bumper
  bonk: (c, o, t, s) => {
    tone(c, o, t, 'square', 660, 330, 0.12, 0.25 * s);
    tone(c, o, t, 'sine', 990, 500, 0.15, 0.3 * s);
  },
  // Ventilator, Launchpad
  whoosh: (c, o, t, s) => noise(c, o, t, 0.6, 0.5 * s, 'bandpass', 400, 2400, 1.5, 0.15),
  // Booster
  zap: (c, o, t, s) => {
    tone(c, o, t, 'sawtooth', 200, 1400, 0.25, 0.2 * s);
    tone(c, o, t + 0.05, 'square', 400, 1800, 0.2, 0.1 * s);
  },
  magnet: (c, o, t, s) => {
    const osc = tone(c, o, t, 'sawtooth', 70, 90, 0.5, 0.18 * s, 0.08);
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 9;
    lg.gain.value = 25;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + 0.6);
  },
  // Abrissbirne, bewegliche Mauer
  clang: (c, o, t, s) => {
    [180, 410, 730, 1130].forEach((f) => tone(c, o, t, 'sine', f, f * 0.97, 0.9, 0.18 * s));
    noise(c, o, t, 0.1, 0.4 * s, 'highpass', 2000);
  },
  // Bombe, Mine
  boom: (c, o, t, s) => {
    tone(c, o, t, 'sine', 120, 30, 0.8, 0.9 * s);
    noise(c, o, t, 1.2, 0.8 * s, 'lowpass', 1800, 80, 0.7);
  },
  // Mine: Ball fliegt ab
  rocket: (c, o, t, s) => {
    tone(c, o, t, 'sine', 400, 2400, 1.6, 0.18 * s, 0.05);
    noise(c, o, t, 1.4, 0.3 * s, 'bandpass', 600, 3000, 1, 0.05);
  },
  // Gegenstand abgestellt
  pop: (c, o, t, s) => {
    tone(c, o, t, 'sine', 300, 900, 0.08, 0.5 * s);
    tone(c, o, t + 0.07, 'sine', 700, 1200, 0.06, 0.3 * s);
  },
  // Sand, Klebefläche
  squish: (c, o, t, s) => {
    noise(c, o, t, 0.25, 0.4 * s, 'lowpass', 900, 200, 4, 0.03);
    tone(c, o, t, 'sine', 160, 70, 0.25, 0.3 * s, 0.03);
  },
  // Eis, Öl
  slip: (c, o, t, s) => {
    tone(c, o, t, 'sine', 1200, 500, 0.35, 0.2 * s, 0.02);
    noise(c, o, t, 0.3, 0.15 * s, 'highpass', 4000, 2000);
  },
  // Bierfass
  hiccup: (c, o, t, s) => {
    tone(c, o, t, 'triangle', 300, 900, 0.09, 0.5 * s);
    tone(c, o, t + 0.25, 'sawtooth', 110, 80, 0.35, 0.25 * s, 0.02);
    noise(c, o, t + 0.25, 0.3, 0.12 * s, 'lowpass', 500, 200);
  },
  splash: (c, o, t, s) => noise(c, o, t, 0.4, 0.4 * s, 'bandpass', 1500, 500, 1, 0.01),
  // Landung
  thud: (c, o, t, s) => tone(c, o, t, 'sine', 140, 60, 0.12, 0.5 * s),
  // Panzer schießt
  pew: (c, o, t, s) => {
    tone(c, o, t, 'square', 1400, 180, 0.18, 0.18 * s);
    noise(c, o, t, 0.15, 0.3 * s, 'lowpass', 2500, 300);
  },
  // Power-Up eingesammelt
  pickup: (c, o, t, s) => [660, 880, 1320].forEach((f, i) => tone(c, o, t + i * 0.06, 'triangle', f, f, 0.1, 0.3 * s)),
  // Power Schlag
  power: (c, o, t, s) => {
    tone(c, o, t, 'sawtooth', 90, 45, 0.5, 0.35 * s);
    noise(c, o, t, 0.35, 0.5 * s, 'lowpass', 3000, 200, 0.7);
    tone(c, o, t, 'square', 220, 880, 0.2, 0.12 * s);
  },
  // Katzi
  meow: (c, o, t, s) => {
    const osc = tone(c, o, t, 'sawtooth', 500, 500, 0.55, 0.16 * s, 0.05);
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.linearRampToValueAtTime(820, t + 0.18);
    osc.frequency.linearRampToValueAtTime(560, t + 0.55);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1400;
    f.Q.value = 3;
    osc.disconnect();
    osc.connect(f).connect(env(c, o, t, 0.5 * s, 0.05, 0.5));
  },
  // Zitterhand, Wackelpudding
  wobble: (c, o, t, s) => {
    const osc = tone(c, o, t, 'sine', 300, 300, 0.6, 0.35 * s, 0.02);
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 12;
    lg.gain.value = 90;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + 0.65);
  },
  // Überraschungskiste glitzert / Einsammeln
  sparkle: (c, o, t, s) => [1568, 2093, 2637, 3136].forEach((f, i) => tone(c, o, t + i * 0.04, 'sine', f, f * 1.01, 0.18, 0.12 * s)),
  // Versteckter Golfball in der Nähe
  glimmer: (c, o, t, s) => [2637, 3520].forEach((f, i) => tone(c, o, t + i * 0.07, 'sine', f, f, 0.28, 0.035 * s, 0.01)),
  // Menü-Knöpfe
  click: (c, o, t, s) => tone(c, o, t, 'triangle', 1200, 800, 0.04, 0.25 * s),
  roll: (c, o, t, s) => noise(c, o, t, 0.1, 0.05 * s, 'lowpass', 400),
  // Zeitlupe am Loch: tiefes Absacken und zwei Herzschläge
  suspense: (c, o, t, s) => {
    noise(c, o, t, 0.7, 0.16 * s, 'lowpass', 900, 120, 0.7, 0.05);
    for (const d of [0.25, 1.0]) {
      tone(c, o, t + d, 'sine', 72, 44, 0.16, 0.5 * s, 0.01);
      tone(c, o, t + d + 0.2, 'sine', 62, 40, 0.18, 0.35 * s, 0.01);
    }
  },
  // Handbremse
  screech: (c, o, t, s) => {
    noise(c, o, t, 0.28, 0.3 * s, 'bandpass', 2600, 1500, 6, 0.01);
    tone(c, o, t, 'triangle', 1500, 900, 0.22, 0.12 * s, 0.01);
  },
  // Ball rollt durchs Rohr
  tube: (c, o, t, s) => {
    noise(c, o, t, 0.45, 0.35 * s, 'bandpass', 500, 1300, 5, 0.05);
    tone(c, o, t, 'sine', 210, 420, 0.4, 0.18 * s, 0.03);
  },
  // Förderband
  belt: (c, o, t, s) => {
    for (let i = 0; i < 4; i++) tone(c, o, t + i * 0.05, 'square', 120, 100, 0.03, 0.12 * s);
  },
};

export const sfx = new Sfx();
for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) window.addEventListener(ev, () => sfx.unlock(), { passive: true });
document.addEventListener('visibilitychange', () => sfx.setAway(document.hidden));
