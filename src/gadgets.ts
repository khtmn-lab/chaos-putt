// Ballregeln für Drehscheibe und Rohr und der Farbring um aufgestellte Gegenstände.
// game.ts ruft sie nur auf, die Zahlen zum Nachstellen stehen alle hier.
import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import type { Zone } from './course/build';
import type { ItemType, PlacedItem } from './course/types';

/** So lange lenkt eine Drehscheibe höchstens pro Schlag, danach darf der Ball darauf liegen bleiben (Sekunden) */
const SPIN_MAX = 4;

/** Ball auf der Drehscheibe. used = Zeit auf Scheiben in diesem Schlag. Gibt true zurück, wenn die Scheibe wirkt */
export function spinBall(z: Zone, p: CANNON.Vec3, v: CANNON.Vec3, dt: number, used: number): boolean {
  const x = p.x - z.center.x, d = p.z - z.center.z;
  const r = Math.hypot(x, d);
  if (used > SPIN_MAX || r > z.halfW || r < 0.12) return false;
  const w = z.strength ?? 2;
  // Tempo der Scheibe unter dem Ball
  const sx = w * d, sz = -w * x;
  const speed = Math.hypot(v.x, v.z), under = Math.hypot(sx, sz);
  if (speed > under) {
    // rollt darüber: Richtung dreht sich mit
    const a = w * 0.9 * dt, c = Math.cos(a), s = Math.sin(a);
    [v.x, v.z] = [v.x * c + v.z * s, v.z * c - v.x * s];
  }
  const grip = (speed > under ? 0.4 : 7) * dt;
  v.x += (sx - v.x * (speed > under ? 0 : 1)) * grip;
  v.z += (sz - v.z * (speed > under ? 0 : 1)) * grip;
  return true;
}

/** Fahrt durch ein Rohr: der Ball folgt der Mittellinie und behält sein Tempo */
export class TubeRide {
  private d = 0;
  private curve: THREE.CurvePath<THREE.Vector3>;
  private length: number;
  readonly speed: number;

  constructor(path: THREE.Vector3[], speed: number) {
    this.curve = new THREE.CurvePath();
    for (let i = 1; i < path.length; i++) this.curve.add(new THREE.LineCurve3(path[i - 1], path[i]));
    this.length = this.curve.getLength();
    this.speed = THREE.MathUtils.clamp(speed, 2.8, 9);
  }

  /** Dauer der Fahrt in Sekunden */
  get duration() {
    return this.length / this.speed;
  }

  /** Ein Stück weiter. done = am anderen Ende angekommen */
  step(dt: number): { pos: THREE.Vector3; vel: THREE.Vector3; done: boolean } {
    this.d += this.speed * dt;
    const u = Math.min(1, this.d / this.length);
    return { pos: this.curve.getPointAt(u), vel: this.curve.getTangentAt(u).multiplyScalar(this.speed), done: u >= 1 };
  }
}

/** Radius des Farbrings, der zeigt, wer den Gegenstand gebaut hat */
const RING_R: Partial<Record<ItemType, number>> = {
  block: 1.3, bumper: 0.72, spinner: 0.6, kicker: 1.5, booster: 1.6, trampoline: 1.08, magnet: 0.65, wrecker: 1, launchpad: 1.3,
  fan: 2.9, movingwall: 1, mine: 0.6, beer: 1.3, conveyor: 1.95, turntable: 1.5, flipper: 0.48, pipe: 1.5, fogger: 0.72, fakebox: 0.36, fakehole: 0.36, glove: 0.62, sprinkler: 0.42, banana: 0.4, hammer: 0.78,
};

export function ownerRing(item: PlacedItem, color: string): THREE.Object3D {
  const r = RING_R[item.type] ?? 1;
  const m = new THREE.Mesh(
    new THREE.RingGeometry(r, r + 0.07, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }),
  );
  const n = new THREE.Vector3(...item.normal).normalize();
  m.position.set(...item.pos).addScaledVector(n, 0.02);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  return m;
}

const solid = new Map<string, THREE.Texture>();
/** Einfarbige Textur für die Farbstreifen an Untergründen */
export function colorTexture(color: string): THREE.Texture {
  let t = solid.get(color);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    g.fillRect(0, 0, 4, 4);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    solid.set(color, t);
  }
  return t;
}
