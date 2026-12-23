// Anti-Up „Lochdeckel“: Einen Schlag lang liegt für den eigenen Ball ein Deckel auf dem Loch.
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { CUP_R } from './course/build';
import { lidModel } from './course/new-models';

export class Lid {
  /** Verschließt das Loch im Boden, solange es zu ist */
  readonly body: CANNON.Body;
  readonly group = new THREE.Group();
  private closed = false;

  constructor(private world: CANNON.World, material: CANNON.Material) {
    this.body = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(CUP_R, 0.05, CUP_R)), material });
    this.group.visible = false;
  }

  /** Neues Loch: offen, Aussehen passend zur Landschaft */
  place(cup: { x: number; y: number; z: number }) {
    this.set(false);
    this.body.position.set(cup.x, cup.y - 0.05, cup.z);
    this.body.aabbNeedsUpdate = true;
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      o.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
    }
    this.group.add(lidModel(CUP_R));
    this.group.position.set(cup.x, cup.y, cup.z);
  }

  get shut() {
    return this.closed;
  }

  set(on: boolean) {
    if (on === this.closed) return;
    this.closed = on;
    if (on) this.world.addBody(this.body);
    else this.world.removeBody(this.body);
  }

  /** Liegt ein Ball an dieser Stelle auf dem Deckel oder ragt darüber? */
  under(p: { x: number; z: number }, ballR: number) {
    return Math.hypot(p.x - this.body.position.x, p.z - this.body.position.z) < CUP_R + ballR;
  }
}
