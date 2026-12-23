// Rasensprenger: ein Wasserstrahl dreht sich im Kreis und schiebt Bälle nach außen.
// Hängt nur von der Uhrzeit ab, dadurch sehen ihn alle gleich.
import type * as CANNON from 'cannon-es';
import type { Zone } from './course/build';

export const SPRAY_R = 2.8;
/** Eine Umdrehung in Sekunden, halbe Breite des Strahls in Radiant */
const TURN = 4.2, HALF = 0.24;
const PUSH = 13, MAX = 3.6;

/** Richtung des Strahls: 0 = nach vorne (-z), positiv = gegen den Uhrzeigersinn von oben */
export const jetAngle = (t: number, phase: number) => ((t / TURN) * Math.PI * 2 + phase) % (Math.PI * 2);

/** x, z = Lage des Balls in Richtung des Gegenstands gedreht. Gibt true zurück, wenn ihn der Strahl gerade erfasst */
export function inJet(x: number, z: number, t: number, phase: number): boolean {
  const r = Math.hypot(x, z);
  if (r > SPRAY_R || r < 0.25) return false;
  const off = Math.atan2(-x, -z) - jetAngle(t, phase);
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < HALF;
}

export function sprayBall(z: Zone, p: CANNON.Vec3, v: CANNON.Vec3, dt: number) {
  const x = p.x - z.center.x, d = p.z - z.center.z;
  const r = Math.hypot(x, d) || 1;
  if ((v.x * x + v.z * d) / r > MAX) return;
  v.x += (x / r) * PUSH * dt;
  v.z += (d / r) * PUSH * dt;
}
