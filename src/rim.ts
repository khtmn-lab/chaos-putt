// Kreisen am Lochrand: etwas zu schnelle, nicht mittige Putts drehen eine Runde um das Loch,
// dann fallen sie hinein oder springen wieder heraus. game.ts ruft nur tryRim und step auf.
import type * as CANNON from 'cannon-es';
import { CUP_R } from './course/build';

/** Nur dazwischen kreist der Ball: langsamer fällt er gleich, schneller springt er darüber (m/s) */
const MIN_SPEED = 1.7;
const MAX_SPEED = 4.6;
/** So weit neben der Mitte muss er das Loch treffen */
const MIN_MISS = 0.075;
/** Hier kreist die Ballmitte */
const RIDE_R = CUP_R - 0.012;

export interface RimStep {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** null = kreist noch */
  end: 'drop' | 'out' | null;
}

export class RimRide {
  private turned = 0;
  readonly drops: boolean;
  /** So weit dreht er sich um das Loch (Bogenmaß) */
  private total: number;

  constructor(
    private cup: { x: number; y: number; z: number },
    private ballR: number,
    private angle: number,
    private dir: 1 | -1,
    private r0: number,
    private y0: number,
    private speed: number,
  ) {
    // je weiter außen, desto eher springt er heraus
    this.drops = speed < 2.55 - 3 * (r0 - MIN_MISS);
    this.total = this.drops ? Math.PI * 2.3 : Math.PI * (1.25 + 0.6 * Math.min(1, (r0 - MIN_MISS) / 0.1));
  }

  step(dt: number): RimStep {
    this.speed = Math.max(1.3, this.speed - 1.4 * dt);
    const grow = Math.min(1, this.turned / 1.4);
    const k = Math.min(1, this.turned / this.total);
    // am Ende hinein (Kreis wird enger, Ball sinkt) oder wieder hinauf auf den Rand
    const last = Math.max(0, (k - 0.72) / 0.28);
    let r = this.r0 + (RIDE_R - this.r0) * (1 - (1 - grow) ** 2);
    const low = this.cup.y + this.ballR * 0.72;
    let y = this.y0 + (low - this.y0) * grow;
    if (this.drops) {
      r -= last * last * 0.075;
      y -= last * last * this.ballR * 1.3;
    } else {
      r += last * last * 0.03;
      y += last * this.ballR * 0.3;
    }
    const w = this.speed / Math.max(r, 0.12);
    this.angle += this.dir * w * dt;
    this.turned += w * dt;
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const out = this.speed * (this.turned >= this.total && !this.drops ? 0.25 : 0);
    return {
      x: this.cup.x + c * r,
      y,
      z: this.cup.z + s * r,
      vx: -s * this.dir * this.speed + c * out,
      vz: c * this.dir * this.speed + s * out,
      end: this.turned < this.total ? null : this.drops ? 'drop' : 'out',
    };
  }
}

/** Beginnt, sobald der Ball der Lochmitte am nächsten ist: dort läuft er genau quer dazu, also ohne Knick in den Kreis */
export function tryRim(cup: { x: number; y: number; z: number }, p: CANNON.Vec3, v: CANNON.Vec3, ballR: number): RimRide | null {
  const dx = p.x - cup.x, dz = p.z - cup.z;
  const miss = Math.hypot(dx, dz), speed = Math.hypot(v.x, v.z);
  if (miss < MIN_MISS || miss > CUP_R - 0.015 || speed < MIN_SPEED || speed > MAX_SPEED) return null;
  // noch auf dem Weg zur Mitte, oder in der Luft
  if (dx * v.x + dz * v.z < 0 || p.y > cup.y + ballR + 0.03 || p.y < cup.y + ballR * 0.3 || Math.abs(v.y) > 1.6) return null;
  return new RimRide(cup, ballR, Math.atan2(dz, dx), dx * v.z - dz * v.x > 0 ? 1 : -1, miss, p.y, speed);
}
