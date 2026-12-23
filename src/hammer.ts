// Riesenhammer: schlägt im Takt auf die Bahn. Steht nur von der Uhrzeit abhängig, dadurch sehen ihn alle gleich.
import type * as CANNON from 'cannon-es';
import type * as THREE from 'three';
import type { Zone } from './course/build';

/** Radius des Hammerkopfs in Metern */
export const HAMMER_R = 0.6;
/** Dauer eines Takts und seiner Teile in Sekunden */
const PERIOD = 2.8, FALL = 0.16, DOWN = 0.6, LIFT = 1.6;
const UP = 1.25;
/** Tempo, mit dem ein getroffener Ball wegfliegt */
const OUT = 6.5, HOP = 3.2;

const beatOf = (t: number, phase: number) => t / PERIOD + phase / (Math.PI * 2);
const secondsIn = (t: number, phase: number) => (((beatOf(t, phase) % 1) + 1) % 1) * PERIOD;

/** Winkel des Stiels über der Waagrechten und Nummer des Schlags */
export function hammerAt(t: number, phase: number): { angle: number; beat: number } {
  const s = secondsIn(t, phase);
  // der Schlag zählt ab dem Aufprall
  const beat = Math.floor(beatOf(t - FALL, phase));
  const windUp = 0.12;
  if (s < FALL) return { angle: (UP + windUp) * (1 - (s / FALL) ** 2), beat };
  if (s < DOWN) return { angle: 0, beat };
  const smooth = (x: number) => x * x * (3 - 2 * x);
  if (s < LIFT) return { angle: UP * smooth((s - DOWN) / (LIFT - DOWN)), beat };
  // kurz ausholen: daran sieht man, dass es gleich knallt
  return { angle: UP + windUp * smooth(Math.max(0, (s - (PERIOD - 0.45)) / 0.45)), beat };
}

/** Regeln für einen Ball am Hammer; merkt sich den letzten Treffer */
export class HammerHits {
  private last = NaN;

  /** slam = Ball lag darunter und fliegt weg, bounce = prallt am stehenden Kopf ab */
  /** blocked wird erst gefragt, wenn der Kopf den Ball wirklich berührt */
  apply(z: Zone, p: CANNON.Vec3, v: CANNON.Vec3, ballR: number, t: number, blocked: () => boolean): 'slam' | 'bounce' | null {
    const phase = z.strength ?? 0;
    const s = secondsIn(t, phase);
    if (s < FALL * 0.75 || s > DOWN + 0.12) return null;
    let x = p.x - z.center.x, d = p.z - z.center.z;
    const r = Math.hypot(x, d), reach = HAMMER_R + ballR;
    if (r >= reach || blocked()) return null;
    if (r < 0.03) [x, d] = [z.dir.x, z.dir.z];
    const l = Math.hypot(x, d) || 1;
    x /= l;
    d /= l;
    const beat = Math.floor(beatOf(t, phase));
    if (s < FALL + 0.03 && this.last !== beat) {
      this.last = beat;
      v.set(x * OUT, HOP, d * OUT);
      return 'slam';
    }
    // gerade getroffen: fliegt noch unter dem Kopf heraus
    if (this.last === beat) return null;
    const vn = v.x * x + v.z * d;
    if (vn < 0) {
      v.x -= 1.7 * vn * x;
      v.z -= 1.7 * vn * d;
    }
    p.x += x * (reach - r);
    p.z += d * (reach - r);
    return vn < -0.2 ? 'bounce' : null;
  }
}

/** Meldet jeden Aufprall der aufgestellten Hämmer (für Ton und Staub) */
export class HammerBeats {
  private all: { at: THREE.Vector3; phase: number; beat: number }[] = [];

  set(zones: Zone[]) {
    this.all = zones.filter((z) => z.effect === 'hammer').map((z) => ({ at: z.center, phase: z.strength ?? 0, beat: NaN }));
  }

  update(t: number, onSlam: (at: THREE.Vector3) => void) {
    for (const h of this.all) {
      const { beat } = hammerAt(t, h.phase);
      if (beat === h.beat + 1) onSlam(h.at);
      h.beat = beat;
    }
  }
}
