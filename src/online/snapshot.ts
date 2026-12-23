// Vollständiger Stand einer laufenden Runde. Wer neu dazukommt oder kurz weg war, bekommt ihn von einem Mitspieler.
import type { PlacedItem } from '../course/types';
import type { LobbyMeta, Room } from '../net';
import type { Caught } from '../traps';

export interface Snapshot {
  meta: LobbyMeta;
  seed: number;
  participants: string[];
  phase: 'play' | 'build' | 'end';
  hole: number;
  /** Sekunden seit Beginn des Lochs bzw. der Bau-Phase */
  elapsed: number;
  items: PlacedItem[];
  /** Wer in der Bau-Phase schon fertig ist */
  placed: string[];
  scores: Record<string, (number | null)[]>;
  caught: Record<string, Caught>;
  balls: Record<string, { p: [number, number, number]; strokes: number }>;
  /** Gebaut, aber nicht mehr da (weggebombt, ausgelöst); fürs Erinnerungsbild */
  gone: PlacedItem[];
  /** Kennung des Gegenstands: so oft wurde er schon getroffen */
  wear: Record<string, number>;
  /** Überraschungskisten: wie oft schon neu erschienen, und Sekunden bis zum nächsten Mal (0 = steht da) */
  boxes: [number, number][];
  /** Stechen: wer in welchem Extra-Loch spielt */
  playoff?: string[][];
}

export interface HelloMsg {
  id: string;
  /** Runde, in der ich noch bin, mit meinen eigenen Ergebnissen */
  seed?: number;
  scores?: (number | null)[];
}

export interface StateMsg {
  to: string;
  state: Snapshot | null;
}

interface Hooks {
  room: () => Room | null;
  /** Eigener Stand, null = hier läuft nichts und lief nichts */
  snapshot: () => Snapshot | null;
  restore: (s: Snapshot) => void;
  /** Ergebnisse, die jemand während seiner Unterbrechung gespielt hat */
  merge: (m: HelloMsg) => void;
  hello: () => HelloMsg;
  /** Niemand antwortet */
  alone: () => void;
  /** Hier läuft nichts, in das man einsteigen könnte */
  none: () => void;
}

const RETRY = 1800;
const TRIES = 4;

/** Fragt nach dem Verbinden den aktuellen Stand ab und beantwortet solche Fragen der anderen */
export class RoomSync {
  /** Eigener Stand ist vielleicht veraltet: nichts entscheiden und niemandem antworten */
  waiting = false;
  private tries = 0;
  private timer = 0;
  private answers = new Map<string, number>();

  constructor(private h: Hooks) {}

  /** Nach jedem (Wieder-)Verbinden aufrufen */
  ask() {
    this.waiting = true;
    this.tries = 0;
    this.attempt();
  }

  stop() {
    this.waiting = false;
    clearTimeout(this.timer);
    for (const t of this.answers.values()) clearTimeout(t);
    this.answers.clear();
  }

  private attempt() {
    clearTimeout(this.timer);
    const room = this.h.room();
    if (!room || !this.waiting) return;
    // Keine Antwort: niemand da, oder nur noch Karteileichen auf dem Server
    if (this.tries && (room.players.length <= 1 || this.tries >= TRIES)) {
      this.waiting = false;
      this.h.alone();
      return;
    }
    this.tries++;
    room.sendHello(this.h.hello());
    this.timer = window.setTimeout(() => this.attempt(), RETRY);
  }

  onHello(m: HelloMsg) {
    const room = this.h.room();
    if (!room) return;
    this.h.merge(m);
    if (this.waiting) return;
    const state = this.h.snapshot();
    const running = !!state && state.phase !== 'end';
    // Einer antwortet, die anderen springen nur ein, wenn nichts kommt
    const rank = Math.max(0, room.players.filter((p) => p.id !== m.id).findIndex((p) => p.id === room.me.id));
    clearTimeout(this.answers.get(m.id));
    this.answers.set(
      m.id,
      window.setTimeout(() => {
        this.answers.delete(m.id);
        if (!this.waiting) this.h.room()?.sendState({ to: m.id, state: this.h.snapshot() });
      }, (running ? 0 : 1000) + rank * 250),
    );
  }

  onState(m: StateMsg) {
    const room = this.h.room();
    clearTimeout(this.answers.get(m.to));
    this.answers.delete(m.to);
    if (!room || m.to !== room.me.id || !this.waiting) return;
    this.waiting = false;
    clearTimeout(this.timer);
    if (m.state) this.h.restore(m.state);
    else this.h.none();
  }
}
