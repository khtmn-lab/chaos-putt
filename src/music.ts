// Hintergrundmusik, komplett im Browser erzeugt (Web Audio, keine Dateien).
// Ruhig im Menü, im Spiel zwei Stücke je Landschaft im Wechsel (songs.ts, songs-second.ts). Eigene Lautstärke (ESC-Menü).
import { hasSong, SONGS, type Lead, type Song, type SongName } from './songs';
import { SECOND } from './songs-second';
import { sfx } from './sound';

/** game = Stück der aktuellen Landschaft, final = große Finalrunde */
export type TrackName = 'menu' | 'game' | 'final' | 'none';

/** So lange (s) läuft ein Stück mindestens, bevor am Ende eines Durchgangs das andere der Landschaft kommt */
const PIECE = 150;

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class Music {
  volume = Number(localStorage.getItem('cp-music') ?? '0.35');
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private trackGain: GainNode | null = null;
  private current: SongName | 'none' = 'none';
  private wanted: TrackName = 'none';
  private landscape: SongName = 'meadow';
  private piece: Song = SONGS.menu;
  private since = 0;
  /** Welches der beiden Stücke einer Landschaft zuletzt lief */
  private turns = new Map<SongName, number>();
  private step = 0;
  private nextTime = 0;
  private melody: (number | null)[] = [];

  constructor() {
    sfx.onUnlock(() => this.start());
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    localStorage.setItem('cp-music', String(this.volume));
    sfx.setMuted(false);
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.volume * 0.5, this.ctx.currentTime, 0.1);
  }

  /** Stück wechseln (sanft überblendet) */
  play(name: TrackName) {
    this.wanted = name;
    if (this.ctx) this.switchTo(this.song);
  }

  /** Landschaft des aktuellen Lochs: bestimmt das Stück im Spiel */
  setLandscape(id: string) {
    this.landscape = hasSong(id) ? id : 'meadow';
    this.play(this.wanted);
  }

  private get song() {
    return this.wanted === 'game' ? this.landscape : this.wanted;
  }

  private start() {
    const ctx = sfx.context, final = sfx.output;
    if (!ctx || !final || this.ctx) return;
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
    this.out.connect(final);
    this.out.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(final);
    this.switchTo(this.song);
    window.setInterval(() => this.schedule(), 25);
  }

  private switchTo(name: SongName | 'none') {
    if (name !== this.current) this.begin(name);
  }

  /** Erstes oder zweites Stück, immer das andere als beim letzten Mal */
  private pick(name: SongName): Song {
    const second = SECOND[name];
    if (!second) return SONGS[name];
    const turn = 1 - (this.turns.get(name) ?? Math.round(Math.random()));
    this.turns.set(name, turn);
    return turn ? second : SONGS[name];
  }

  private begin(name: SongName | 'none') {
    const ctx = this.ctx!;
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
    this.since = ctx.currentTime;
    this.piece = this.pick(name);
    this.melody = makeMelody(this.piece);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.trackGain || this.current === 'none' || ctx.state !== 'running') return;
    const song = this.piece;
    const sixteenth = 60 / song.bpm / 4;
    // im Hintergrund weckt der Browser das Spiel nur noch einmal pro Sekunde
    const ahead = document.hidden ? 1.6 : 0.15;
    // nicht nachholen, wenn der Tab lange im Hintergrund war
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + ahead) {
      this.playStep(song, this.step, this.nextTime, sixteenth);
      this.step++;
      this.nextTime += sixteenth;
      if (SECOND[this.current] && this.step % this.melody.length === 0 && ctx.currentTime - this.since > PIECE) return this.begin(this.current);
    }
  }

  private playStep(song: Song, step: number, t: number, len: number) {
    const ctx = this.ctx!;
    const out = this.trackGain!;
    const bar = Math.floor(step / 16) % song.chords.length;
    const pos = step % 16;
    const chord = song.chords[bar];
    // wiegender Rhythmus: jedes zweite Achtel etwas später
    if (song.swing && pos % 4 === 2) t += len * song.swing * 2;
    if (song.pad && pos === 0) for (const n of chord) pad(ctx, out, t, midi(n + 12), len * 16, song.pad);
    if (song.bass.at.includes(pos)) {
      // kurz vor Taktende die Quinte
      const low = song.classic || chord[0] > 45 ? chord[0] - 12 : chord[0];
      bass(ctx, out, t, midi(low + (pos === 11 ? 7 : 0)), len * song.bass.len);
    }
    drums(ctx, out, t, song.drums, pos);
    // Begleitung
    const comp = song.comp;
    if (comp?.at.includes(pos)) {
      const play = LEADS[comp.by];
      if (comp.roll) play(ctx, out, t, midi(chord[comp.at.indexOf(pos) % 4] + 12), comp.gain);
      else for (const n of chord.slice(1)) play(ctx, out, t, midi(n + 12), comp.gain);
    }
    // Melodie, macht in jedem vierten Durchgang Pause
    const m = this.melody[step % this.melody.length];
    if (m === null || m === undefined || (!song.classic && Math.floor(step / this.melody.length) % 4 === 3)) return;
    LEADS[song.lead](ctx, out, t, midi(m), song.leadGain);
  }
}

/** Wiederkehrende Melodie aus der Pentatonik, passend zu den Akkorden */
function makeMelody(song: Song) {
  if (!song.classic) return makeTune(song);
  let seed = song.seed;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const bars = song.chords.length;
  const notes: (number | null)[] = [];
  const density = song.density;
  for (let b = 0; b < bars; b++) {
    for (let i = 0; i < 16; i++) {
      const strong = i % 4 === 0;
      if (rnd() < (strong ? density + 0.25 : density * 0.6)) {
        const deg = song.scale[Math.floor(rnd() * song.scale.length)];
        // C-Dur-Pentatonik passt über alle Akkorde beider Stücke
        notes.push(song.root + deg - (rnd() < 0.3 ? 12 : 0));
      } else notes.push(null);
    }
  }
  // zweite Hälfte wiederholt die erste leicht abgewandelt → klingt nach einem Lied
  const half = Math.floor(notes.length / 2);
  if (bars >= 8) for (let i = 0; i < half; i++) if (rnd() < 0.7) notes[half + i] = notes[i];
  return notes;
}

/**
 * Melodie aus kleinen Motiven: Sie wandert in Schritten durch die Tonleiter, trifft auf betonten Zeiten
 * einen Akkordton und wiederholt den Rhythmus der ersten beiden Takte. Dadurch bleibt sie im Ohr.
 */
function makeTune(song: Song) {
  let seed = song.seed;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5; i++) rnd();
  const steps: number[] = [];
  for (let o = -1; o <= 1; o++) for (const d of song.scale) steps.push(song.root + o * 12 + d);
  const mid = song.scale.length;
  const rhythms = [0, 1].map(() => Array.from({ length: 8 }, (_, i) => rnd() < (i === 0 ? 0.95 : i % 2 ? song.density * 0.75 : song.density + 0.25)));
  const notes: (number | null)[] = [];
  let at = mid + 2;
  song.chords.forEach((chord, bar) => {
    const last = bar % 4 === 3;
    for (let i = 0; i < 8; i++) {
      // vierter Takt endet mit langem Ton
      if (!rhythms[bar % 2][i] || (last && i > 4)) {
        notes.push(null, null);
        continue;
      }
      const jump = rnd();
      at += jump < 0.4 ? 1 : jump < 0.8 ? -1 : jump < 0.9 ? 2 : -2;
      // zurück zur Mitte, wenn es zu hoch oder tief wird
      if (at > mid + song.scale.length) at -= 3;
      if (at < mid - 2) at += 3;
      if (i % 4 === 0) {
        const fits = (k: number) => chord.some((n) => (steps[k] - n) % 12 === 0);
        at = [0, 1, -1, 2, -2].map((d) => at + d).find((k) => steps[k] !== undefined && fits(k)) ?? at;
      }
      notes.push(steps[at], null);
    }
  });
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

function pad(ctx: AudioContext, out: AudioNode, t: number, f: number, dur: number, peak: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.3);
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

/** Gezupfte Saite (Gitarre, Koto) */
function pluck(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
  lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.35);
  lp.connect(envGain(ctx, out, t, peak, 0.003, 0.9));
  osc(ctx, 'sawtooth', f, t, 0.95, lp);
  osc(ctx, 'triangle', f, t, 0.95, lp, 5);
}

/** Flöte mit leichtem Vibrato und etwas Atem */
function flute(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) {
  const g = envGain(ctx, out, t, peak, 0.07, 0.6);
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  const vib = ctx.createOscillator(), depth = ctx.createGain();
  vib.frequency.value = 5.2;
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(f * 0.009, t + 0.3);
  vib.connect(depth).connect(o.frequency);
  o.connect(g);
  for (const x of [o, vib]) {
    x.start(t);
    x.stop(t + 0.75);
  }
  const air = noiseSrc(ctx), bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f * 2;
  bp.Q.value = 2;
  air.connect(bp).connect(envGain(ctx, out, t, peak * 0.25, 0.03, 0.2));
  air.start(t);
  air.stop(t + 0.3);
}

/** Steeldrum: Grundton mit singenden Obertönen */
function steel(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) {
  osc(ctx, 'sine', f, t, 0.7, envGain(ctx, out, t, peak, 0.004, 0.6), 4);
  osc(ctx, 'sine', f * 2.005, t, 0.5, envGain(ctx, out, t, peak * 0.55, 0.025, 0.4));
  osc(ctx, 'sine', f * 3.02, t, 0.2, envGain(ctx, out, t, peak * 0.2, 0.003, 0.14));
}

/** Akkordeon, Schalmei */
function reed(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(3200, f * 4);
  lp.connect(envGain(ctx, out, t, peak, 0.03, 0.42));
  osc(ctx, 'square', f, t, 0.5, lp, -6);
  osc(ctx, 'sawtooth', f, t, 0.5, lp, 7);
}

/** Glasharfe: langsam anschwellend */
function glass(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) {
  const g = envGain(ctx, out, t, peak, 0.09, 1.5);
  osc(ctx, 'sine', f, t, 1.6, g, -5);
  osc(ctx, 'sine', f, t, 1.6, g, 6);
  osc(ctx, 'sine', f * 2, t, 0.8, envGain(ctx, out, t, peak * 0.2, 0.05, 0.7));
}

const LEADS: Record<Lead, (ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number) => void> = { bell, marimba, pluck, flute, steel, reed, glass };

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

/** Trommel mit fallender Tonhöhe (Bongo, Taiko, Hufe) */
function drum(ctx: AudioContext, out: AudioNode, t: number, f: number, peak: number, len: number) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.62, t + len);
  o.connect(envGain(ctx, out, t, peak, 0.002, len));
  o.start(t);
  o.stop(t + len + 0.1);
}

function drums(ctx: AudioContext, out: AudioNode, t: number, kind: Song['drums'], pos: number) {
  switch (kind) {
    case 'groove':
      if (pos === 0 || pos === 8) kick(ctx, out, t);
      if (pos === 4 || pos === 12) snare(ctx, out, t);
      if (pos % 2 === 0) hat(ctx, out, t, pos % 4 === 2 ? 0.07 : 0.035);
      break;
    case 'soft':
      if (pos === 0) kick(ctx, out, t, 0.35);
      if (pos % 4 === 2) hat(ctx, out, t, 0.025);
      break;
    case 'shaker':
      if (pos === 0 || pos === 10) kick(ctx, out, t, 0.3);
      if (pos % 2 === 0) hat(ctx, out, t, pos % 4 === 0 ? 0.045 : 0.025);
      break;
    case 'sleigh':
      if (pos === 0 || pos === 8) kick(ctx, out, t, 0.28);
      // Schellen: mehrere hohe Töne kurz hintereinander
      if (pos % 4 === 0) for (const f of [5200, 6700, 8100]) osc(ctx, 'sine', f, t, 0.1, envGain(ctx, out, t, 0.012, 0.003, 0.1));
      if (pos % 4 === 0) hat(ctx, out, t, 0.04);
      break;
    case 'bongo':
      if (pos === 0 || pos === 8) kick(ctx, out, t, 0.36);
      if ([3, 6, 11].includes(pos)) drum(ctx, out, t, 330, 0.16, 0.12);
      if ([4, 12, 14].includes(pos)) drum(ctx, out, t, 220, 0.2, 0.16);
      if (pos % 2 === 0) hat(ctx, out, t, 0.028);
      break;
    case 'trot':
      // Hufschlag: klack-klack-klack
      if (pos % 4 === 0) drum(ctx, out, t, 520, 0.12, 0.05);
      if (pos % 4 === 2 || pos % 4 === 3) drum(ctx, out, t, 700, 0.07, 0.04);
      if (pos === 0) kick(ctx, out, t, 0.3);
      break;
    case 'taiko':
      if ([0, 6, 12].includes(pos)) drum(ctx, out, t, 96, 0.42, 0.34);
      if ([3, 9, 14, 15].includes(pos)) drum(ctx, out, t, 170, 0.14, 0.14);
      break;
  }
}

export const music = new Music();
