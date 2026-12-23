// "Hole of Tanks": kleine Panzer fahren auf einem Stück Strecke herum und schießen auf Bälle,
// die sie sehen. Bewegung hängt nur von der Zeit ab, damit alle Spieler die Panzer gleich sehen.
import * as THREE from 'three';
import type { BuiltTrack } from './course/build';
import { shellModel, tankModel } from './course/models';
import { trackPointAt } from './course/terrain';

const RANGE = 8;
/** cos(60°): Sichtfeld ±60° um die Fahrtrichtung */
const VIEW_COS = 0.5;
const COOLDOWN = 2.5;
const SHELL_SPEED = 11;
export const TANK_R = 0.36;

interface Tank {
  model: THREE.Object3D;
  turret: THREE.Object3D;
  flash: THREE.Object3D;
  ph: [number, number];
  w: [number, number];
  pos: THREE.Vector3;
  fwd: THREE.Vector3;
  up: THREE.Vector3;
  reload: number;
  flashT: number;
}

interface Shell {
  obj: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

export class TankField {
  group = new THREE.Group();
  tanks: Tank[] = [];
  private shells: Shell[] = [];
  private mid: number;
  private halfL: number;
  /** Wie weit die Panzer zur Seite fahren, 1 = bis zum Rand */
  private lat: number;

  constructor(
    private track: BuiltTrack,
    d0: number,
    d1: number,
    seed: number,
  ) {
    this.mid = (d0 + d1) / 2;
    this.halfL = Math.max(0.5, (d1 - d0) / 2 - 0.6);
    this.lat = Math.max(1, track.piece.width - 1.4) / track.piece.width;
    const rnd = (k: number) => {
      const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 3; i++) {
      const model = tankModel();
      const tank: Tank = {
        model,
        turret: model.getObjectByName('turret')!,
        flash: model.getObjectByName('flash')!,
        ph: [rnd(i * 4) * Math.PI * 2, rnd(i * 4 + 1) * Math.PI * 2],
        w: [0.18 + rnd(i * 4 + 2) * 0.2, 0.25 + rnd(i * 4 + 3) * 0.25],
        pos: new THREE.Vector3(),
        fwd: new THREE.Vector3(0, 0, -1),
        up: new THREE.Vector3(0, 1, 0),
        // nicht alle gleichzeitig schießen
        reload: 0.8 + i * 0.7,
        flashT: 0,
      };
      this.tanks.push(tank);
      this.group.add(model);
    }
    this.place(0);
  }

  /** Ort eines Panzers zur Zeit t (Lissajous-Bahn innerhalb des Stücks) */
  private at(tank: Tank, t: number) {
    const d = this.mid + Math.sin(t * tank.w[0] + tank.ph[0]) * this.halfL;
    const lat = Math.sin(t * tank.w[1] + tank.ph[1]) * this.lat;
    const f = trackPointAt(this.track, d, lat);
    return { pos: f.pos, up: f.up };
  }

  private place(t: number) {
    for (const tank of this.tanks) {
      const a = this.at(tank, t);
      const b = this.at(tank, t + 0.1);
      tank.pos.copy(a.pos);
      tank.up.copy(a.up);
      const fwd = b.pos.sub(a.pos);
      if (fwd.lengthSq() > 1e-6) tank.fwd.copy(fwd.normalize());
      tank.model.position.copy(tank.pos);
      // Modell schaut nach -z → -z auf Fahrtrichtung drehen
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), tank.fwd, tank.up);
      tank.model.quaternion.setFromRotationMatrix(m);
      tank.model.updateMatrixWorld();
    }
  }

  /**
   * Bewegen, zielen, schießen. Gibt die Flugrichtung einer Granate zurück, die den Ball getroffen hat.
   * ball = null: kein eigener Ball im Spiel (Panzer fahren nur herum).
   */
  update(t: number, dt: number, ball: THREE.Vector3 | null): THREE.Vector3 | null {
    this.place(t);
    let hit: THREE.Vector3 | null = null;
    for (const tank of this.tanks) {
      tank.reload -= dt;
      // nach der Bau-Phase nicht sofort losschießen
      if (!ball) tank.reload = Math.max(tank.reload, 1);
      if (tank.flashT > 0 && (tank.flashT -= dt) <= 0) tank.flash.visible = false;
      let aim = 0;
      if (ball) {
        const to = ball.clone().sub(tank.pos);
        const dist = to.length();
        const flat = to.clone().addScaledVector(tank.up, -to.dot(tank.up));
        const seen = dist < RANGE && Math.abs(to.dot(tank.up)) < 2 && flat.lengthSq() > 1e-6 && flat.clone().normalize().dot(tank.fwd) > VIEW_COS;
        if (seen) {
          // Turm zum Ball drehen (lokal: -z = vorne)
          const local = ball.clone().applyMatrix4(tank.model.matrixWorld.clone().invert());
          aim = Math.atan2(-local.x, -local.z);
          if (tank.reload <= 0) {
            tank.reload = COOLDOWN;
            tank.flash.visible = true;
            tank.flashT = 0.1;
            const muzzle = tank.pos.clone().addScaledVector(tank.up, 0.3);
            const dir = ball.clone().sub(muzzle).normalize();
            muzzle.addScaledVector(dir, 0.55);
            const obj = shellModel();
            obj.position.copy(muzzle);
            obj.lookAt(muzzle.clone().sub(dir));
            this.group.add(obj);
            this.shells.push({ obj, pos: muzzle, vel: dir.multiplyScalar(SHELL_SPEED), life: RANGE / SHELL_SPEED + 0.3 });
            this.onShot?.(muzzle.clone());
          }
        }
      }
      tank.turret.rotation.y += (aim - tank.turret.rotation.y) * Math.min(1, dt * 8);
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.pos.addScaledVector(s.vel, dt);
      s.obj.position.copy(s.pos);
      s.life -= dt;
      if (ball && !hit && s.pos.distanceTo(ball) < 0.25) {
        hit = s.vel.clone().normalize();
        s.life = 0;
      }
      if (s.life <= 0) {
        this.group.remove(s.obj);
        s.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.shells.splice(i, 1);
      }
    }
    return hit;
  }

  onShot?: (at: THREE.Vector3) => void;
}
