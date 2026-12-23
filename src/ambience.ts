// Umgebungsgeräusche je Landschaft: Dauerrauschen (Wind, Meer, Lava) und einzelne Laute in zufälligen Abständen
// (Vögel, Grillen, Blasen). Eigene Lautstärke (Einstellungen).
import { sfx } from './sound';
import { noise, tone, type Synth } from './synth';

interface Bed {
  /** Filter des Rauschens */
  type: BiquadFilterType;
  f: number;
  q?: number;
  gain: number;
  /** Auf- und Abschwellen: Perioden in Sekunden, Anteil der Lautstärke und der Filterfrequenz */
  swell: number;
  depth: number;
  sweep?: number;
}

interface Call {
  play: Synth;
  /** Abstand zwischen zwei Lauten in Sekunden */
  every: [min: number, max: number];
  gain: number;
}

const between = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// ---------- einzelne Laute ----------

/** Vogelruf aus kurzen Pfeiftönen: jeder gleitet von a nach b */
const whistle = (notes: [at: number, a: number, b: number, dur: number][]): Synth => (c, o, t, s) => {
  const k = between(0.92, 1.08);
  for (const [at, a, b, dur] of notes) tone(c, o, t + at, 'sine', a * k, b * k, dur, 0.5 * s, 0.012);
};
const TIT = whistle([0, 0.22, 0.44, 0.66].flatMap((d) => [[d, 4300, 4100, 0.07], [d + 0.1, 3300, 3200, 0.09]] as [number, number, number, number][]));
const FINCH = whistle([[0, 3100, 3600, 0.06], [0.09, 3400, 3000, 0.06], [0.18, 3700, 3100, 0.06], [0.27, 3300, 2600, 0.07], [0.38, 2500, 4200, 0.16]]);
const TRILL = whistle(Array.from({ length: 9 }, (_, i) => [i * 0.055, 4600 - i * 90, 3900 - i * 90, 0.035]));
const BIRDS: Synth = (...a) => pick([TIT, FINCH, TRILL])(...a);
const CUCKOO = whistle([[0, 670, 660, 0.2], [0.42, 540, 530, 0.3], [1.5, 670, 660, 0.2], [1.92, 540, 530, 0.3]]);
/** Japanischer Buschsänger: langer Ton, dann ein Schnörkel */
const UGUISU = whistle([[0, 1650, 1680, 0.75], [0.85, 2500, 3600, 0.09], [0.96, 3600, 2100, 0.16]]);
const EAGLE = whistle([[0, 2900, 2300, 0.55], [0.12, 3050, 1900, 0.6]]);
const OWL = whistle([[0, 390, 360, 0.35], [0.75, 400, 380, 0.12], [0.95, 400, 340, 0.6]]);

const CROW: Synth = (c, o, t, s) => {
  for (const d of [0, 0.42, 0.84]) {
    tone(c, o, t + d, 'sawtooth', 620, 470, 0.2, 0.2 * s, 0.02);
    noise(c, o, t + d, 0.2, 0.3 * s, 'bandpass', 1500, 1100, 3, 0.02);
  }
};
const WOODPECKER: Synth = (c, o, t, s) => {
  for (let i = 0; i < 9; i++) noise(c, o, t + i * 0.055, 0.03, 0.8 * s * (1 - i * 0.06), 'bandpass', 1100, 800, 5, 0.001);
};
const GULL: Synth = (c, o, t, s) => {
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    tone(c, o, t + i * 0.36, 'triangle', 1250, 950, 0.26, 0.4 * s, 0.03);
    tone(c, o, t + i * 0.36, 'sawtooth', 1900, 1400, 0.24, 0.07 * s, 0.03);
  }
};
const RUSTLE: Synth = (c, o, t, s) => {
  noise(c, o, t, 0.8, 0.5 * s, 'highpass', 2600, 3600, 0.6, 0.25);
  noise(c, o, t + 0.5, 0.6, 0.35 * s, 'highpass', 3200, 2600, 0.6, 0.2);
};
const JINGLE: Synth = (c, o, t, s) => {
  for (let i = 0; i < 7; i++) for (const f of [5100, 6400]) tone(c, o, t + i * 0.19 + Math.random() * 0.03, 'sine', f, f * 0.99, 0.12, 0.12 * s, 0.002);
};
/** Zikaden, Grillen: schnell zirpender Ton */
const chirp = (f: number, pulses: number, gap: number, groups: number, pause: number): Synth => (c, o, t, s) => {
  const k = between(0.95, 1.05);
  for (let g = 0; g < groups; g++) for (let i = 0; i < pulses; i++) tone(c, o, t + g * pause + i * gap, 'sine', f * k, f * k * 0.98, gap * 0.5, 0.35 * s, 0.004);
};
const CICADA = chirp(5200, 26, 0.042, 1, 0);
const CRICKET = chirp(4300, 3, 0.045, 5, 0.42);
/** Bambusrohr, das ans Wasserbecken schlägt */
const BAMBOO: Synth = (c, o, t, s) => {
  tone(c, o, t, 'triangle', 430, 330, 0.16, 0.9 * s, 0.002);
  noise(c, o, t, 0.05, 0.5 * s, 'bandpass', 900, 600, 3, 0.001);
};
const DRIP: Synth = (c, o, t, s) => {
  const f = between(900, 1600);
  tone(c, o, t, 'sine', f, f * 1.7, 0.07, 0.5 * s, 0.003);
};
const SHIMMER: Synth = (c, o, t, s) => {
  for (let i = 0; i < 5; i++) tone(c, o, t + i * between(0.07, 0.16), 'sine', pick([1976, 2349, 2637, 2960, 3520]), 2200, 0.5, 0.14 * s, 0.01);
};
/** Dicke Blase in der Lava */
const BLOB: Synth = (c, o, t, s) => {
  for (let i = 0; i < 2 + Math.random() * 3; i++) {
    const f = between(70, 130);
    tone(c, o, t + i * between(0.12, 0.3), 'sine', f, f * 2.1, 0.13, 0.9 * s, 0.01);
  }
};
const CRACKLE: Synth = (c, o, t, s) => {
  for (let i = 0; i < 12; i++) noise(c, o, t + Math.random() * 0.9, 0.012, between(0.3, 1) * s, 'highpass', 2200, 1800, 1, 0.001);
};
const FAR_BOOM: Synth = (c, o, t, s) => {
  tone(c, o, t, 'sine', 58, 32, 1.8, 0.9 * s, 0.08);
  noise(c, o, t, 2.4, 0.6 * s, 'lowpass', 260, 60, 0.7, 0.1);
};
const BUBBLES: Synth = (c, o, t, s) => {
  let at = t;
  for (let i = 0; i < 4 + Math.random() * 7; i++) {
    const f = between(380, 980);
    tone(c, o, (at += between(0.04, 0.13)), 'sine', f, f * 1.8, 0.06, 0.4 * s, 0.004);
  }
};
const WHALE: Synth = (c, o, t, s) => {
  const f = between(170, 240);
  tone(c, o, t, 'sine', f, f * 1.7, 1.6, 0.5 * s, 0.5);
  tone(c, o, t + 1.7, 'sine', f * 1.7, f * 0.8, 1.9, 0.45 * s, 0.4);
  tone(c, o, t + 1.7, 'triangle', f * 3.4, f * 1.6, 1.7, 0.06 * s, 0.4);
};

// ---------- Landschaften ----------

const wind = (gain: number, f = 420): Bed => ({ type: 'bandpass', f, q: 0.6, gain, swell: 9, depth: 0.55, sweep: 0.4 });

const PLACES: Record<string, { beds: Bed[]; calls: Call[] }> = {
  meadow: { beds: [wind(0.05)], calls: [{ play: BIRDS, every: [1.8, 6], gain: 0.05 }, { play: CUCKOO, every: [25, 60], gain: 0.05 }] },
  autumn: { beds: [wind(0.075, 520)], calls: [{ play: RUSTLE, every: [3, 9], gain: 0.045 }, { play: CROW, every: [14, 35], gain: 0.05 }, { play: WOODPECKER, every: [12, 30], gain: 0.07 }] },
  winter: { beds: [{ type: 'bandpass', f: 760, q: 5, gain: 0.09, swell: 13, depth: 0.75, sweep: 0.35 }, wind(0.05, 300)], calls: [{ play: JINGLE, every: [22, 50], gain: 0.05 }, { play: OWL, every: [30, 70], gain: 0.04 }] },
  island: { beds: [{ type: 'lowpass', f: 900, gain: 0.11, swell: 7, depth: 0.8, sweep: 0.5 }, { type: 'highpass', f: 3000, gain: 0.012, swell: 7, depth: 0.9 }], calls: [{ play: GULL, every: [6, 18], gain: 0.055 }] },
  desert: { beds: [wind(0.08, 340)], calls: [{ play: CICADA, every: [4, 12], gain: 0.022 }, { play: EAGLE, every: [18, 45], gain: 0.05 }] },
  sakura: { beds: [{ type: 'bandpass', f: 1500, q: 0.7, gain: 0.028, swell: 5, depth: 0.25, sweep: 0.15 }], calls: [{ play: DRIP, every: [0.5, 2.5], gain: 0.035 }, { play: UGUISU, every: [8, 20], gain: 0.05 }, { play: BAMBOO, every: [16, 28], gain: 0.09 }] },
  night: { beds: [wind(0.035, 300)], calls: [{ play: CRICKET, every: [1.2, 3.5], gain: 0.028 }, { play: OWL, every: [14, 36], gain: 0.075 }, { play: SHIMMER, every: [9, 24], gain: 0.06 }] },
  volcano: { beds: [{ type: 'lowpass', f: 120, gain: 0.17, swell: 8, depth: 0.4 }, { type: 'bandpass', f: 500, q: 0.6, gain: 0.025, swell: 5, depth: 0.5 }], calls: [{ play: BLOB, every: [0.8, 3], gain: 0.12 }, { play: CRACKLE, every: [2, 7], gain: 0.05 }, { play: FAR_BOOM, every: [18, 45], gain: 0.25 }] },
  reef: { beds: [{ type: 'lowpass', f: 260, gain: 0.11, swell: 10, depth: 0.45, sweep: 0.3 }], calls: [{ play: BUBBLES, every: [1.5, 6], gain: 0.06 }, { play: WHALE, every: [20, 50], gain: 0.09 }] },
};

class Ambience {
  // ohne eigene Einstellung so laut wie bisher, da hing die Umgebung an den Effekten
  volume = Number(localStorage.getItem('cp-ambience') ?? sfx.volume);
  private gain: GainNode | null = null;
  private on = false;
  private place = '';
  private playing: { id: string; out: GainNode; sources: AudioScheduledSourceNode[]; next: number[] } | null = null;
  private timer = 0;

  constructor() {
    sfx.onUnlock(() => this.refresh());
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    localStorage.setItem('cp-ambience', String(this.volume));
    sfx.setMuted(false);
    if (this.gain) this.gain.gain.value = this.volume;
  }

  /** Ein Laut der Landschaft zum Anhören, falls sie gerade nicht läuft */
  preview() {
    const c = sfx.context, out = this.bus();
    if (!c || !out || this.playing) return;
    const { play, gain } = PLACES[Object.hasOwn(PLACES, this.place) ? this.place : 'meadow'].calls[0];
    play(c, out, c.currentTime + 0.02, gain);
  }

  private bus() {
    const c = sfx.context;
    if (!this.gain && c && sfx.output) {
      this.gain = c.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(sfx.output);
    }
    return this.gain;
  }

  /** Nur im Spiel hörbar, nicht im Menü */
  setActive(on: boolean) {
    this.on = on;
    this.refresh();
  }

  setLandscape(id: string) {
    this.place = id;
    this.refresh();
  }

  private refresh() {
    const c = sfx.context, master = this.bus();
    if (!c || !master) return;
    const id = this.on && Object.hasOwn(PLACES, this.place) ? this.place : '';
    if ((this.playing?.id ?? '') === id) return;
    if (this.playing) {
      const { out, sources } = this.playing;
      out.gain.setTargetAtTime(0, c.currentTime, 0.5);
      for (const s of sources) s.stop(c.currentTime + 3);
      setTimeout(() => out.disconnect(), 3200);
      this.playing = null;
    }
    clearInterval(this.timer);
    if (!id) return;
    const { beds, calls } = PLACES[id];
    const out = c.createGain();
    out.gain.setValueAtTime(0, c.currentTime);
    out.gain.setTargetAtTime(1, c.currentTime, 0.8);
    out.connect(master);
    this.playing = { id, out, sources: beds.flatMap((b) => bed(c, out, b)), next: calls.map((k) => c.currentTime + 1 + Math.random() * k.every[1] * 0.6) };
    this.timer = window.setInterval(() => this.call(), 250);
  }

  private call() {
    const c = sfx.context, p = this.playing;
    if (!c || !p || c.state !== 'running') return;
    PLACES[p.id].calls.forEach((k, i) => {
      if (c.currentTime < p.next[i]) return;
      p.next[i] = c.currentTime + between(...k.every);
      // jeder Laut kommt aus einer anderen Richtung und Entfernung
      const pan = c.createStereoPanner();
      pan.pan.value = between(-0.85, 0.85);
      pan.connect(p.out);
      // die Laute hallen mit, das Dauerrauschen nicht
      if (sfx.echo) {
        const send = c.createGain();
        send.gain.value = this.volume;
        pan.connect(send).connect(sfx.echo);
        setTimeout(() => send.disconnect(), 6000);
      }
      k.play(c, pan, c.currentTime + 0.02, k.gain * between(0.45, 1));
      setTimeout(() => pan.disconnect(), 6000);
    });
  }
}

let loop: AudioBuffer | null = null;
/** Rosa Rauschen als nahtlose Schleife */
function pinkLoop(c: AudioContext) {
  if (loop) return loop;
  const n = c.sampleRate * 6, fade = Math.floor(c.sampleRate * 0.2);
  const raw = new Float32Array(n + fade);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  loop = c.createBuffer(1, n, c.sampleRate);
  const d = loop.getChannelData(0);
  d.set(raw.subarray(0, n));
  // Ende läuft in den Anfang hinein
  for (let i = 0; i < fade; i++) d[i] = raw[i] * Math.sqrt(i / fade) + raw[n + i] * Math.sqrt(1 - i / fade);
  return loop;
}

function bed(c: AudioContext, out: AudioNode, b: Bed): AudioScheduledSourceNode[] {
  const src = c.createBufferSource();
  src.buffer = pinkLoop(c);
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = b.type;
  filter.frequency.value = b.f;
  filter.Q.value = b.q ?? 0.5;
  const g = c.createGain();
  g.gain.value = b.gain * (1 - b.depth / 2);
  src.connect(filter).connect(g).connect(out);
  // zwei Schwingungen mit krummem Verhältnis, damit es sich nicht hörbar wiederholt
  const waves = [1, 0.37].map((k) => {
    const lfo = c.createOscillator();
    lfo.frequency.value = k / b.swell;
    const amp = c.createGain();
    amp.gain.value = (b.gain * b.depth) / 4;
    lfo.connect(amp).connect(g.gain);
    if (b.sweep) {
      const sweep = c.createGain();
      sweep.gain.value = (b.f * b.sweep) / 2;
      lfo.connect(sweep).connect(filter.frequency);
    }
    lfo.start();
    return lfo;
  });
  src.start(0, Math.random() * 5);
  return [src, ...waves];
}

export const ambience = new Ambience();
