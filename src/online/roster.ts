// Wer kurz die Verbindung verliert, bleibt noch einen Moment in der Runde, damit die anderen auf ihn warten.
import type { PlayerInfo } from '../net';

/** So lange wird auf jemanden gewartet (ms) */
const GRACE = 20000;

export class Roster {
  private gone = new Map<string, { player: PlayerInfo; at: number }>();
  private last: PlayerInfo[] = [];
  private timer = 0;

  constructor(private changed: () => void) {}

  /** present = laut Server da, keep = wer bei einem Abbruch noch gehalten wird */
  update(present: PlayerInfo[], keep: (id: string) => boolean): PlayerInfo[] {
    const now = performance.now();
    for (const p of this.last) if (!present.some((x) => x.id === p.id) && !this.gone.has(p.id) && keep(p.id)) this.gone.set(p.id, { player: p, at: now });
    for (const [id, g] of this.gone) if (present.some((x) => x.id === id) || !keep(id) || now - g.at >= GRACE) this.gone.delete(id);
    clearTimeout(this.timer);
    if (this.gone.size) this.timer = window.setTimeout(this.changed, Math.max(50, Math.min(...[...this.gone.values()].map((g) => g.at + GRACE - now)) + 20));
    // Nur wer eben noch da war, kann als abwesend gelten
    this.last = [...present];
    return [...present, ...[...this.gone.values()].map((g) => g.player)].sort((a, b) => a.joinedAt - b.joinedAt);
  }

  isAway(id: string) {
    return this.gone.has(id);
  }

  /** Absichtlich gegangen: nicht warten */
  drop(id: string) {
    this.gone.delete(id);
    this.last = this.last.filter((p) => p.id !== id);
  }

  clear() {
    clearTimeout(this.timer);
    this.gone.clear();
    this.last = [];
  }
}
