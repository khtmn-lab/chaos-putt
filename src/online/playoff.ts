// Stechen: Liegen am Ende mehrere gleichauf vorn, spielen nur sie noch ein Loch. Seine Schläge zählen nicht zur
// Gesamtzahl, sie entscheiden nur über den Sieg.

import { hash } from '../scenery/geo';

/** Nach so vielen Extra-Löchern ohne Entscheidung bleibt es beim geteilten Sieg */
const MAX_EXTRA = 3;

type Scores = Map<string, (number | null)[]>;

export class Playoff {
  /** Wer in welchem Extra-Loch spielt */
  extra: string[][] = [];
  /** Löcher der eigentlichen Runde */
  base = 0;

  /** Neue Runde mit so vielen Löchern */
  reset(base: number) {
    this.base = base;
    this.extra = [];
  }

  /** Gehört dieses Loch zum Stechen? */
  isExtra(hole: number) {
    return this.extra.length > 0 && hole >= this.base;
  }

  plays(id: string, hole: number) {
    return !this.isExtra(hole) || !!this.extra[hole - this.base]?.includes(id);
  }

  /** Welches Loch der Runde noch einmal gespielt wird (bei allen dasselbe) */
  source(hole: number, seed: number) {
    if (!this.isExtra(hole)) return hole;
    const order = Array.from({ length: this.base }, (_, i) => i).sort((a, b) => hash(seed, a) - hash(seed, b) || a - b);
    return order[hole - this.base] ?? 0;
  }

  /** Nur die Ergebnisse der eigentlichen Runde */
  regular<T>(list: T[]): T[] {
    return list.slice(0, this.base);
  }

  /** Wer nach den bisherigen Extra-Löchern noch vorn liegt */
  private leaders(scores: Scores): string[] {
    let ids = this.extra[0] ?? [];
    this.extra.forEach((_, k) => {
      const strokes = (id: string) => scores.get(id)?.[this.base + k] ?? Infinity;
      const best = Math.min(...ids.map(strokes));
      ids = ids.filter((id) => strokes(id) === best);
    });
    return ids;
  }

  /** Wer ins (nächste) Stechen muss, null = der Sieg steht fest */
  next(players: string[], total: (id: string) => number, scores: Scores): string[] | null {
    if (this.extra.length >= MAX_EXTRA) return null;
    const best = Math.min(...players.map(total));
    const tied = (this.extra.length ? this.leaders(scores) : players.filter((id) => total(id) === best)).filter((id) => players.includes(id));
    return tied.length > 1 ? tied : null;
  }

  /** Aufschlag für die Reihenfolge am Ende: wer im Stechen verloren hat, steht knapp hinter dem Sieger */
  penalty(id: string, scores: Scores) {
    return this.extra[0]?.includes(id) && !this.leaders(scores).includes(id) ? 0.5 : 0;
  }
}
