// Fallen-Punkte: Fliegt ein Ball von der Bahn, nachdem ihn im selben Schlag der Gegenstand eines
// Mitspielers erwischt hat, bekommt dessen Besitzer einen Schlag abgezogen.
import type { ItemType } from './course/types';

/** Besitzer → wie oft er einen bestimmten Spieler in dieser Partie erwischt hat */
export type Caught = Record<string, number>;

export interface TrapMsg {
  /** Wer erwischt wurde */
  id: string;
  /** Gesamtstand dieses Spielers (nicht nur der neue Treffer), damit verlorene Nachrichten nichts verfälschen */
  caught: Caught;
  /** Der neue Treffer; fehlt beim Abgleich am Spielende */
  hit?: { owner: string; type: ItemType };
}

export class TrapScore {
  private by = new Map<string, Caught>();

  clear() {
    this.by.clear();
  }

  /** Neuen Treffer zählen, gibt den Gesamtstand des Erwischten zurück */
  add(victim: string, owner: string): Caught {
    const c = { ...this.of(victim) };
    c[owner] = (c[owner] ?? 0) + 1;
    this.by.set(victim, c);
    return c;
  }

  set(victim: string, caught: Caught) {
    this.by.set(victim, caught);
  }

  /** Stand aller Spieler, für den Wiedereinstieg */
  all(): Record<string, Caught> {
    return Object.fromEntries(this.by);
  }

  of(victim: string): Caught {
    return this.by.get(victim) ?? {};
  }

  /** So viele Schläge bekommt ein Spieler abgezogen */
  bonus(owner: string): number {
    let n = 0;
    for (const c of this.by.values()) n += c[owner] ?? 0;
    return n;
  }
}
