// Raumklang: in Tunneln, in der Wüstenschlucht und unter Wasser hallen Effekte und Umgebung nach.
export type Space = 'open' | 'tunnel' | 'canyon' | 'water';

interface Room {
  /** Anteil des Halls */
  wet: number;
  /** Länge der Hallfahne in Sekunden und wie schnell sie abklingt */
  len: number;
  fade: number;
  /** Alles darüber (Hz) schluckt der Raum */
  low: number;
  /** Deutliche Echos: Zeitpunkte in Sekunden */
  echoes?: number[];
}

const ROOMS: Record<Exclude<Space, 'open'>, Room> = {
  tunnel: { wet: 1, len: 1.6, fade: 5, low: 2800 },
  canyon: { wet: 0.5, len: 2.2, fade: 4.5, low: 2200, echoes: [0.24, 0.5, 0.86] },
  water: { wet: 0.75, len: 1.9, fade: 4, low: 800 },
};

/** Raum einer Landschaft, wenn der Ball nicht gerade in einem Tunnel steckt */
export const spaceOf = (theme: string): Space => (theme === 'desert' ? 'canyon' : theme === 'reef' ? 'water' : 'open');

function impulse(c: BaseAudioContext, r: Room) {
  const n = Math.floor(c.sampleRate * r.len);
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    // bei einer Schlucht ist die Fahne dünn, dafür kommen einzelne Echos zurück
    const tail = r.echoes ? 0.25 : 1;
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * tail * Math.exp((-i / n) * r.fade);
    r.echoes?.forEach((at, k) => {
      const from = Math.floor((at + ch * 0.013) * c.sampleRate), len = Math.floor(c.sampleRate * 0.03);
      for (let i = 0; i < len && from + i < n; i++) d[from + i] += (Math.random() * 2 - 1) * 1.6 * 0.6 ** k * (1 - i / len);
    });
  }
  return buf;
}

interface Built {
  send: GainNode;
  /** Läuft, solange der Raum noch ausklingt */
  timer: number;
}

export class Reverb {
  private space: Space = 'open';
  private rooms = new Map<Space, Built>();
  /** Alles, was hallen soll, geht hier hinein */
  readonly input: GainNode;

  constructor(private c: AudioContext, private out: AudioNode) {
    this.input = c.createGain();
  }

  set(space: Space) {
    if (space === this.space) return;
    const old = this.rooms.get(this.space);
    if (old) {
      old.send.gain.setTargetAtTime(0, this.c.currentTime, 0.12);
      // danach abhängen, damit ein stiller Raum nichts kostet
      old.timer = window.setTimeout(() => this.input.disconnect(old.send), 1000);
    }
    this.space = space;
    if (space === 'open') return;
    let room = this.rooms.get(space);
    if (!room) this.rooms.set(space, (room = this.build(ROOMS[space])));
    clearTimeout(room.timer);
    this.input.connect(room.send);
    room.send.gain.setTargetAtTime(ROOMS[space].wet, this.c.currentTime, 0.12);
  }

  private build(r: Room): Built {
    const send = this.c.createGain();
    send.gain.value = 0;
    const conv = this.c.createConvolver();
    conv.buffer = impulse(this.c, r);
    const lp = this.c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = r.low;
    send.connect(conv).connect(lp).connect(this.out);
    return { send, timer: 0 };
  }
}
