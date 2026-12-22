/** So langsam läuft der Ball in der Zeitlupe */
const SCALE = 0.25;
/** Längste Zeitlupe in echten Sekunden, damit das Spiel nicht aufgehalten wird */
const MAX_TIME = 3.2;
/** Nach dem Einlochen kurz weiterlaufen lassen */
const AFTER_SUNK = 0.7;

export interface PuttState {
  /** Ball → Loch (waagrecht) */
  dx: number;
  dz: number;
  vx: number;
  vz: number;
  /** Rollwiderstand in m/s² */
  decel: number;
  /** Entfernung zum Loch beim Schlag */
  from: number;
}

/**
 * Wird das gerade ein knapper Putt? Rollt der Ball gleich über oder an den Lochrand, und ist es spannend:
 * nur gerade so genug Tempo, fast zu schnell, nicht mittig, oder ein Schlag von weit weg.
 */
export function isClosePutt(s: PuttState): boolean {
  const speed = Math.hypot(s.vx, s.vz);
  if (s.from < 1.2 || speed < 0.1 || speed > 5) return false;
  const along = (s.dx * s.vx + s.dz * s.vz) / speed;
  const miss = Math.abs(s.dx * s.vz - s.dz * s.vx) / speed;
  if (along < 0.1 || miss > 0.36) return false;
  const roll = (speed * speed) / (2 * Math.max(0.05, s.decel));
  if (roll < along) {
    // bleibt vor dem Loch liegen: nur spannend, wenn es fast gereicht hätte
    return along - roll < 0.4 && speed / Math.max(0.05, s.decel) < 0.45;
  }
  const arrive = Math.sqrt(speed * speed - 2 * s.decel * along);
  if ((2 * along) / (speed + arrive) > 0.35) return false;
  return miss > 0.07 || arrive < 1 || arrive > 2 || s.from > 6;
}

/** Zeitlupe für den eigenen Ball, höchstens einmal pro Schlag, mit weichem Ein- und Ausblenden */
export class SlowMo {
  /** 0 = normales Tempo, 1 = volle Zeitlupe (auch für den Kamerazoom) */
  amount = 0;
  active = false;
  private left = 0;
  private used = false;

  constructor(private onChange: (on: boolean) => void) {}

  /** Neuer Schlag: Zeitlupe wieder erlaubt */
  arm() {
    this.used = false;
    this.stop();
  }

  reset() {
    this.used = true;
    this.amount = 0;
    this.stop();
  }

  tryStart(s: PuttState) {
    if (this.used || !isClosePutt(s)) return;
    this.used = true;
    this.active = true;
    this.left = MAX_TIME;
    this.onChange(true);
  }

  /** Ball ist drin: Moment noch kurz auskosten */
  sunk() {
    if (this.active) this.left = Math.min(this.left, AFTER_SUNK);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.onChange(false);
  }

  /** Ein Bild weiter (echte Zeit); gibt den Zeitfaktor zurück */
  update(dt: number): number {
    if (this.active && (this.left -= dt) <= 0) this.stop();
    const goal = this.active ? 1 : 0;
    this.amount += (goal - this.amount) * Math.min(1, dt * (this.active ? 14 : 5));
    if (!this.active && this.amount < 0.01) this.amount = 0;
    return 1 - (1 - SCALE) * this.amount;
  }
}
