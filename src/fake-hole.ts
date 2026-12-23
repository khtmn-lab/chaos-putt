// Falsches Loch: verschluckt den Ball kurz und spuckt ihn in eine zufällige Richtung wieder aus.
import * as THREE from 'three';
import type { Zone } from './course/build';

/** Hineinfallen und unten bleiben (Sekunden) */
const FALL = 0.22, WAIT = 1;
const DEPTH = 0.3;
const OUT = 3.6, UP = 4.4;

export class FakeFall {
  private age = 0;
  private up: THREE.Vector3;

  constructor(private from: THREE.Vector3, private z: Zone, private ballR: number) {
    this.up = new THREE.Vector3(0, 1, 0).applyQuaternion(z.inv.clone().invert());
  }

  /** Ein Stück weiter. vel ist gesetzt, sobald der Ball wieder herausfliegt */
  step(dt: number): { pos: THREE.Vector3; vel: THREE.Vector3 | null } {
    this.age += dt;
    const { center } = this.z;
    if (this.age < FALL + WAIT) {
      const k = Math.min(1, this.age / FALL);
      return { pos: this.from.clone().lerp(center, Math.min(1, k * 2)).addScaledVector(this.up, -DEPTH * k * k), vel: null };
    }
    const a = Math.random() * Math.PI * 2;
    return { pos: center.clone().addScaledVector(this.up, this.ballR + 0.03), vel: new THREE.Vector3(Math.cos(a) * OUT, UP, Math.sin(a) * OUT) };
  }
}
