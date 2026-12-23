// Reaktion des Publikums: Applaus und Jubel bei guten Ergebnissen, Raunen bei knappen Putts.
import { sfx } from './sound';

export type CrowdMood = 'cheer' | 'clap' | 'ooh';

/** So nah am Lochrand gilt ein Putt als knapp (Abstand des Balls zur Lochmitte) */
const CLOSE = 0.4;

export class Crowd {
  /** Kleinster Abstand zum Loch in diesem Schlag, null = Schlag zählt nicht (mehr) */
  private nearest: number | null = null;

  /** onReact: die Figuren am Grün machen mit */
  constructor(private onReact: (mood: CrowdMood) => void) {}

  /** Neuer Schlag aus dieser Entfernung zum Loch */
  arm(distance: number) {
    this.nearest = distance > 0.9 ? Infinity : null;
  }

  /** Jeden Takt: Abstand zum Loch, solange der Ball am Boden rollt. Raunt, wenn er knapp vorbeiläuft oder liegen bleibt. */
  track(distance: number, rolling: boolean) {
    if (this.nearest === null) return;
    this.nearest = Math.min(this.nearest, distance);
    if (this.nearest > CLOSE || (rolling && distance < this.nearest + 0.22)) return;
    this.nearest = null;
    this.react('ooh');
  }

  /** Eingelocht (eigener Ball, Wiederholung oder Mitspieler) */
  sunk(strokes: number, par: number, loud = 1) {
    this.nearest = null;
    if (strokes === 1 || strokes <= par - 2) this.react('cheer', loud);
    else if (strokes < par) this.react('clap', loud);
  }

  private react(mood: CrowdMood, loud = 1) {
    sfx.play(mood === 'clap' ? 'applause' : mood, loud);
    this.onReact(mood);
  }
}
