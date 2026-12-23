// Boxhandschuh: wartet, bis ein Ball vor ihm vorbeirollt, und schnellt dann heraus.
import type * as CANNON from 'cannon-es';
import type { Zone } from './course/build';

/** So weit reicht er, und so breit ist der Streifen davor (Meter) */
export const GLOVE_REACH = 2.2;
export const GLOVE_WIDTH = 1;
/** Ausfahren, stehen bleiben, zurückziehen, bis zum nächsten Schlag (Sekunden) */
const OUT = 0.09, HOLD = 0.2, BACK = 0.8, REST = 1.6;
const SPEED = 7, HOP = 1.8;
/** Wer langsamer ist, liegt für ihn */
const WAKE = 0.15;

/** Zustand eines Handschuhs, Modell und Regel teilen ihn */
export interface Punch {
  /** Uhrzeit des letzten Schlags */
  at: number;
  /** Trifft in diesem Schlag niemanden mehr */
  spent: boolean;
}

export const newPunch = (): Punch => ({ at: -Infinity, spent: true });

/** 0 = in der Kiste, 1 = ganz draußen */
export function gloveOut(age: number): number {
  if (!(age >= 0) || age > OUT + HOLD + BACK) return 0;
  if (age < OUT) return age / OUT;
  if (age < OUT + HOLD) return 1;
  const k = 1 - (age - OUT - HOLD) / BACK;
  return k * k * (3 - 2 * k);
}

/** Auslösen, wenn er bereit ist. Gibt true zurück, wenn er jetzt losschlägt */
export function trigger(p: Punch, speed: number, t: number, spent = false): boolean {
  // Uhr zurückgestellt (neue Partie): von vorn
  if (p.at > t) p.at = -Infinity;
  if (speed < WAKE || t - p.at < REST) return false;
  p.at = t;
  p.spent = spent;
  return true;
}

/** Ball liegt im Streifen vor dem Handschuh. ahead = Abstand zur Kiste. Gibt true zurück, wenn er getroffen wird */
export function punchBall(z: Zone, p: Punch, v: CANNON.Vec3, ahead: number, t: number, blocked: () => boolean): boolean {
  const age = t - p.at;
  if (p.spent || age < 0 || age > OUT + HOLD || gloveOut(age) * GLOVE_REACH < ahead) return false;
  p.spent = true;
  if (blocked()) return false;
  // etwas Schwung quer dazu bleibt erhalten
  const along = v.x * z.dir.x + v.z * z.dir.z;
  v.set((v.x - along * z.dir.x) * 0.3 + z.dir.x * SPEED, HOP, (v.z - along * z.dir.z) * 0.3 + z.dir.z * SPEED);
  return true;
}
