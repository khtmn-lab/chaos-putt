// Bau-Phase: zeigt live, wo die anderen ihren Gegenstand gerade hinhalten.
import * as THREE from 'three';
import type { ItemType, Vec3 } from './course/types';
import type { TagTarget } from './nametags';

/** Gegenstand in der Hand eines Spielers */
export interface Hold {
  type: ItemType;
  pos: Vec3;
  normal: Vec3;
  yaw: number;
}

interface Held {
  hold: Hold;
  name: string;
  color: string;
  model: THREE.Object3D;
  /** Belag (Eis, Sand ...): liegt fest auf dem Streckenstück unter der Maus */
  patch: THREE.Object3D | null;
  patchKey: string;
  target: THREE.Vector3;
  turn: THREE.Quaternion;
}

interface Tools {
  scene: THREE.Scene;
  /** Halbdurchsichtiges Modell, am Ursprung */
  model: (type: ItemType) => THREE.Object3D;
  /** Belag unter pos und eine Kennung für das Streckenstück, null = kein Belag */
  patch: (type: ItemType, pos: Vec3, yaw: number) => { key: string; make: () => THREE.Object3D } | null;
  turn: (type: ItemType, normal: Vec3, yaw: number) => THREE.Quaternion;
  free: (o: THREE.Object3D) => void;
}

/** So oft pro Sekunde meldet man höchstens, wo man baut */
const EVERY = 125;

export class Holds {
  private held = new Map<string, Held>();
  /** Wem die Kamera zusieht */
  private watched: string | null = null;

  constructor(private t: Tools) {}

  set(id: string, hold: Hold | null, name = '', color = '#ffffff') {
    let h = this.held.get(id);
    if (h && h.hold.type !== hold?.type) {
      this.drop(id, h);
      h = undefined;
    }
    if (!hold) return;
    if (!h) {
      const model = this.t.model(hold.type);
      this.t.scene.add(model);
      h = { hold, name, color, model, patch: null, patchKey: '', target: new THREE.Vector3(...hold.pos), turn: new THREE.Quaternion() };
      model.position.copy(h.target);
      model.quaternion.copy(this.t.turn(hold.type, hold.normal, hold.yaw));
      this.held.set(id, h);
    }
    h.hold = hold;
    h.target.set(...hold.pos);
    h.turn.copy(this.t.turn(hold.type, hold.normal, hold.yaw));
    const patch = this.t.patch(hold.type, hold.pos, hold.yaw);
    if ((patch?.key ?? '') === h.patchKey) return;
    this.dropPatch(h);
    if (!patch) return;
    h.patch = patch.make();
    h.patchKey = patch.key;
    this.t.scene.add(h.patch);
  }

  private dropPatch(h: Held) {
    if (h.patch) {
      this.t.scene.remove(h.patch);
      this.t.free(h.patch);
    }
    h.patch = null;
    h.patchKey = '';
  }

  private drop(id: string, h: Held) {
    this.held.delete(id);
    this.t.scene.remove(h.model);
    this.t.free(h.model);
    this.dropPatch(h);
  }

  clear() {
    for (const [id, h] of [...this.held]) this.drop(id, h);
    this.watched = null;
  }

  update(t: number, dt: number) {
    const k = Math.min(1, dt * 10);
    for (const h of this.held.values()) {
      h.model.position.lerp(h.target, k);
      h.model.quaternion.slerp(h.turn, k);
      for (const o of [h.model, h.patch]) o?.traverse((c) => c.userData.update?.(t));
    }
  }

  tags(): TagTarget[] {
    return [...this.held].map(([id, h]) => ({ id: `hold:${id}`, name: h.name, color: h.color, pos: h.model.position }));
  }

  /** Punkt, auf den die Kamera schaut, solange jemand baut; bleibt bei einem Spieler, bis er fertig ist */
  focus(): THREE.Vector3 | null {
    if (!this.watched || !this.held.has(this.watched)) this.watched = this.held.keys().next().value ?? null;
    return this.watched ? this.held.get(this.watched)!.model.position : null;
  }
}

/** Meldet den eigenen Gegenstand gebremst weiter; die letzte Stelle kommt immer an */
export class HoldSender {
  private last = 0;
  private timer = 0;
  private next: Hold | null = null;
  private sent = '';

  constructor(private send: (hold: Hold | null) => void) {}

  set(hold: Hold | null) {
    this.next = hold && { type: hold.type, pos: round(hold.pos), normal: round(hold.normal), yaw: +hold.yaw.toFixed(3) };
    if (this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.last = performance.now();
      const key = JSON.stringify(this.next);
      if (key !== this.sent) this.send(this.next);
      this.sent = key;
    }, Math.max(0, this.last + EVERY - performance.now()));
  }
}

const round = (v: Vec3): Vec3 => [+v[0].toFixed(3), +v[1].toFixed(3), +v[2].toFixed(3)];
