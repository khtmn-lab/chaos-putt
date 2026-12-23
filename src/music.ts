// Hintergrundmusik, komplett im Browser erzeugt (Web Audio, keine Dateien).
// Zwei Stücke: ruhig im Menü, fröhlich und flott im Spiel. Eigene Lautstärke (ESC-Menü).
import { sfx } from './sound';

export type TrackName = 'menu' | 'game' | 'final' | 'none';

interface Song {
  bpm: number;
  /** Akkorde (MIDI-Grundtöne der Stufen), je ein Takt */
  chords: number[][];
  bass: boolean;
  drums: 'soft' | 'groove';
  lead: 'bell' | 'marimba';
  pad: boolean;
  seed: number;
}

const SONGS: Record<Exclude<TrackName, 'none'>, Song> = {
  // Fmaj7 – Em7 – Dm7 – Cmaj7, entspannt
  menu: {
    bpm: 88,
    chords: [
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [48, 52, 55, 59],
    ],
    bass: true,
    drums: 'soft',
    lead: 'bell',
    pad: true,
    seed: 3,
  },
  // C – Am – F – G, verspielt
  game: {
    bpm: 116,
    chords: [
      [48, 52, 55, 60],
      [45, 48, 52, 57],
      [41, 45, 48, 53],
      [43, 47, 50, 55],
      [48, 52, 55, 60],
      [45, 48, 52, 57],
      [41, 45, 48, 53],
      [43, 47, 50, 55],
    ],
    bass: true,
    drums: 'groove',
    lead: 'marimba',
    pad: false,
    seed: 11,
  },
  // Am – F – C – G, schnell und dringend: große Finalrunde
  final: {
    bpm: 138,
    chords: [
      [45, 48, 52, 57],
      [41, 45, 48, 53],
      [48, 52, 55, 60],
      [43, 47, 50, 55],
      [45, 48, 52, 57],
      [41, 45, 48, 53],
      [40, 44, 47, 52],
      [40, 44, 47, 52],
    ],
    bass: true,
    drums: 'groove',
    lead: 'marimba',
    pad: true,
    seed: 23,
  },
};

const PENTA = [0, 2, 4, 7, 9];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class Music {
  volume = Number(localStorage.getItem('cp-music') ?? '0.35');
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private trackGain: GainNode | null = null;
  private current: TrackName = 'none';
  private wanted: TrackName = 'none';
  private timer = 0;
  private step = 0;
  private nextTime = 0;
  private melody: (number | null)[] = [];

  constructor() {
    sfx.onUnlock(() => this.start());
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    localStorage.setItem('cp-music', String(this.volume));
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.volume * 0.5, this.ctx.currentTime, 0.1);
  }

  /** Stück wechseln (sanft überblendet) */
  play(name: TrackName) {
    this.wanted = name;
    if (this.ctx) this.switchTo(name);
  }

  private start() {
    const ctx = sfx.context;
    if (!ctx || this.ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.volume * 0.5;
    // etwas Hall über eine einfache Echo-Schleife
    const delay = ctx.createDelay();
    delay.delayTime.value = 0.32;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.25;
    this.out.connect(ctx.destination);
    this.out.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(ctx.destination);
    this.switchTo(this.wanted);
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private switchTo(name: TrackName) {
    const ctx = this.ctx!;
    if (name === this.current) return;
    if (this.trackGain) {
      const old = this.trackGain;
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.35);
      setTimeout(() => old.disconnect(), 2500);
    }
    this.current = name;
    this.trackGain = null;
    if (name === 'none') return;
    this.trackGain = ctx.createGain();
    this.trackGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.trackGain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.5);
    this.trackGain.connect(this.out!);
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.1;
    this.melody = makeMelody(SONGS[name]);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.trackGain || this.current === 'none' || ctx.state !== 'running') return;
    const song = SONGS[this.current];
    const sixteenth = 60 / song.bpm / 4;
    // nicht nachholen, wenn der Tab lange im Hintergrund war
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.15) {
      this.playStep(song, this.step, this.nextTime, sixteenth);
      this.step++;
      this.nextTime += sixteenth;
    }
  }

  private playStep(song: Song, step: number, t: number, len: number) {
    const ctx = this.ctx!;
    const out = this.trackGain!;
    const bar = Math.floor(step / 16) % song.chords.length;
    const pos = step % 16;
    const chord = song.chords[bar];
    if (song.pad && pos === 0) for (const n of chord) pad(ctx, out, t, midi(n + 12), len * 16);
    if (song.bass) {
      const pattern = song.drums === 'groove' ? [0, 6, 8, 11, 14] : [0, 8];
      if (pattern.includes(pos)) bass(ctx, out, t, midi(chord[0] - 12 + (pos === 11 ? 7 : 0)), len * (song.drums === 'groove' ? 1.6 : 6));
    }
    if (song.drums === 'groove') {
      if (pos === 0 || pos === 8) kick(ctx, out, t);
      if (pos === 4 || pos === 12) snare(ctx, out, t);
      if (pos % 2 === 0) hat(ctx, out, t, pos % 4 === 2 ? 0.07 : 0.035);
    } else {
      if (pos === 0) kick(ctx, out, t, 0.35);
      if (pos % 4 === 2) hat(ctx, out, t, 0.025);
    }
    // Akkord-Begleitung (Arpeggio)
    if (song.lead === 'bell' && pos % 2 === 0) bell(ctx, out, t, midi(chord[(pos / 2) % 4] + 12), 0.05);
    if (song.lead === 'marimba' && (pos === 2 || pos === 10)) for (const n of chord.slice(1)) marimba(ctx, out, t, midi(n + 12), 0.04);
    // Melodie
    const m = this.melody[step % this.melody.length];
    if (m !== null && m !== undefined) {
      if (song.lead === 'bell') bell(ctx, out, t, midi(m), 0.07);
      else marimba(ctx, out, t, midi(m), 0.11);
    }
  }
}

/** Wiederkehrende Melodie aus der Pentatonik, passend zu den Akkorden */
function makeMelody(song: Song) {
  let seed = song.seed;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const bars = song.chords.length;
  const notes: (number | null)[] = [];
  const density = song.lead === 'bell' ? 0.28 : 0.45;
  for (let b = 0; b < bars; b++) {
    for (let i = 0; i < 16; i++) {
      const strong = i % 4 === 0;
      if (rnd() < (strong ? density + 0.25 : density * 0.6)) {
        const deg = PENTA[Math.floor(rnd() * PENTA.length)];
        // C-Dur-Pentatonik passt über alle Akkorde beider Stücke
        notes.push(72 + deg - (rnd() < 0.3 ? 12 : 0));
      } else notes.push(null);
    }
  }
  // zweite Hälfte wiederholt die erste leicht abgewandelt → klingt nach einem Lied
  const half = Math.floor(notes.length / 2);
  if (bars >= 8) for (let i = 0; i < half; i++) if (rnd() < 0.7) notes[half + i] = notes[i];
  return notes;
}

// ---------- Instrumente ----------

function envGain(ctx: AudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function osc(ctx: AudioContext, type: OscillatorType, f: number, t: number, dur: number, dest: AudioNode, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = detune;
  o.connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function pad(ctx: AudioContext, out: AudioNode, t: number, f: number, dur: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.035, t + dur * 0.3);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1100;
  lp.connect(g).connect(out);
  osc(ctx, 'sawtooth', f, t, dur, lp, -8);
  osc(ctx, 'sawtooth', f, t, dur, lp, 8);
}

function bass(ctx: AudioContext, out: AudioNode, t: number, f: number, dur: number) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 500;
  lp.connect(envGain(ctx, out, t, 0.22, 0.01, dur));
  osc(ctx, 'triangle', f, t, dur, lp);
  osc(ctx, 'sine', f / 2, t, dur, lp);
}

function bell(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) {
  const g = envGain(ctx, out, t, peak, 0.005, 1.1);
  osc(ctx, 'sine', f, t, 1.2, g);
  const g2 = envGain(ctx, out, t, peak * 0.3, 0.005, 0.4);
  osc(ctx, 'sine', f * 3.01, t, 0.5, g2);
}

function marimba(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) {
  const g = envGain(ctx, out, t, peak, 0.003, 0.35);
  osc(ctx, 'sine', f, t, 0.4, g);
  const g2 = envGain(ctx, out, t, peak * 0.4, 0.002, 0.08);
  osc(ctx, 'sine', f * 4, t, 0.1, g2);
}

let noiseBuf: AudioBuffer | null = null;
function noiseSrc(ctx: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  return s;
}

function kick(ctx: AudioContext, out: AudioNode, t: number, peak = 0.5) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.15);
  o.connect(envGain(ctx, out, t, peak, 0.003, 0.22));
  o.start(t);
  o.stop(t + 0.3);
}

function snare(ctx: AudioContext, out: AudioNode, t: number) {
  const s = noiseSrc(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  s.connect(bp).connect(envGain(ctx, out, t, 0.13, 0.002, 0.14));
  s.start(t);
  s.stop(t + 0.2);
  const g = envGain(ctx, out, t, 0.08, 0.002, 0.08);
  osc(ctx, 'triangle', 220, t, 0.1, g);
}

function hat(ctx: AudioContext, out: AudioNode, t: number, peak: number) {
  const s = noiseSrc(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7000;
  s.connect(hp).connect(envGain(ctx, out, t, peak, 0.001, 0.04));
  s.start(t);
  s.stop(t + 0.06);
}

export const music = new Music();
