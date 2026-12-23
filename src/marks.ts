// Spuren, die der Untergrund hinterlässt: Rollspur auf Sand und Eis, Schmutz am Ball.
import * as THREE from 'three';
import type { SurfaceId } from './course';

const WET = { color: 0x16323a, width: 0.075 };
/** Nach so vielen Metern ist der Ball wieder trocken */
const DRY_AFTER = 6;

/** So viele Stücke Rollspur bleiben höchstens liegen, danach verschwinden die ältesten */
const MAX_MARKS = 700;
const STEP = 0.07;
const MARKS: Partial<Record<SurfaceId, { color: number; width: number }>> = {
  sand: { color: 0xb38f52, width: 0.085 },
  ice: { color: 0xf4fcff, width: 0.03 },
};

export class RollMarks {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private last: THREE.Vector3 | null = null;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();

  /** overlap: so weit ragen die Stücke ineinander. Bei blassen Spuren 0, sonst sieht man dort dunkle Streifen */
  constructor(readonly opacity = 0.75, private overlap = 0.01) {
    const mat = new THREE.MeshLambertMaterial({ transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, MAX_MARKS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.receiveShadow = true;
    this.clear();
  }

  clear() {
    this.n = 0;
    this.mesh.count = 0;
    this.last = null;
  }

  /** ground = Berührpunkt am Boden, null = in der Luft oder Untergrund ohne Spur */
  roll(surface: SurfaceId | null, ground: THREE.Vector3, normal: THREE.Vector3) {
    this.draw((surface && MARKS[surface]) || null, ground, normal);
  }

  draw(mark: { color: number; width: number } | null, ground: THREE.Vector3, normal: THREE.Vector3) {
    if (!mark) {
      this.last = null;
      return;
    }
    const from = this.last;
    if (!from) {
      this.last = ground.clone();
      return;
    }
    const d = ground.clone().sub(from);
    const len = d.length();
    if (len < STEP) return;
    this.last = ground.clone();
    // zurückgesetzt oder gesprungen: keine Spur quer über die Bahn
    if (len > 0.6) return;
    const dir = d.divideScalar(len);
    const right = new THREE.Vector3().crossVectors(dir, normal).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir);
    this.m.makeBasis(right.multiplyScalar(mark.width), up, dir.multiplyScalar(-(len + this.overlap)));
    this.m.setPosition(from.add(ground).multiplyScalar(0.5).addScaledVector(up, 0.012));
    const i = this.n++ % MAX_MARKS;
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.setColorAt(i, this.c.setHex(mark.color));
    this.mesh.count = Math.min(this.n, MAX_MARKS);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Nach dem Wasser: feuchte Spur, die mit dem Ball trocknet und danach verschwindet */
export class WetTrail {
  readonly marks = new RollMarks(0.34, 0);
  /** 1 = klatschnass, 0 = trocken */
  amount = 0;
  private drip = 0;
  private fade = 0;

  soak() {
    this.clear();
    this.amount = 1;
    this.fade = 1;
  }

  clear() {
    this.amount = this.fade = 0;
    this.marks.clear();
  }

  roll(moved: number, ground: THREE.Vector3, normal: THREE.Vector3, touching: boolean) {
    if (this.amount <= 0) return;
    this.marks.draw(touching ? { color: WET.color, width: WET.width * Math.sqrt(this.amount) } : null, ground, normal);
    this.amount = Math.max(0, this.amount - moved / DRY_AFTER);
  }

  /** true = jetzt fällt ein Tropfen */
  update(dt: number): boolean {
    if (this.amount <= 0 && this.fade > 0) {
      this.fade -= dt / 4;
      if (this.fade <= 0) this.clear();
    }
    (this.marks.mesh.material as THREE.Material).opacity = this.marks.opacity * Math.max(0, this.fade);
    this.drip -= dt;
    if (this.amount < 0.15 || this.drip > 0) return false;
    this.drip = 0.16 + (1 - this.amount) * 0.4;
    // liegt er länger, tropft er langsam trocken, bleibt aber feucht
    if (this.amount > 0.6) this.amount -= 0.02;
    return true;
  }
}

const DIRT: Partial<Record<SurfaceId, { color: number; rough: number }>> = {
  sand: { color: 0xc9a765, rough: 1 },
  ice: { color: 0xf7fcff, rough: 0.9 },
  oil: { color: 0x17161d, rough: 0.12 },
  sticky: { color: 0xe08f1a, rough: 0.25 },
};
/** Nach so vielen Metern auf sauberem Boden ist der Ball wieder blank */
const CLEAN_AFTER = 7;

/** Flecken als Durchsichtigkeit: helle Stellen bleiben am längsten schmutzig */
function specks(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 128);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const v = 90 + Math.floor(rnd() * 165);
    const x = rnd() * 256, y = rnd() * 128, r = 2 + rnd() * rnd() * 13;
    g.fillStyle = `rgb(${v},${v},${v})`;
    // links und rechts gleich, damit keine Naht entsteht
    for (const ox of [-256, 0, 256]) {
      g.beginPath();
      g.arc(x + ox, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  return new THREE.CanvasTexture(c);
}

/** Dünne Schicht über dem Ball: Sand, Schnee, Öl oder Kleber bleiben kurz haften */
export class BallDirt {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private amount = 0;

  constructor(ballRadius: number) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(ballRadius * 1.018, 24, 16), new THREE.MeshStandardMaterial({ alphaMap: specks(), alphaTest: 1 }));
    this.mesh.visible = false;
  }

  clear() {
    this.amount = 0;
    this.show();
  }

  /** moved = gerollte Meter seit dem letzten Aufruf */
  roll(surface: SurfaceId, moved: number) {
    const d = DIRT[surface];
    if (d) {
      this.amount = Math.min(1, this.amount + moved * 1.4);
      this.mesh.material.color.setHex(d.color);
      this.mesh.material.roughness = d.rough;
    } else if (this.amount > 0) this.amount = Math.max(0, this.amount - moved / CLEAN_AFTER);
    else return;
    this.show();
  }

  private show() {
    this.mesh.visible = this.amount > 0.02;
    // Flecken schrumpfen, statt durchsichtig zu werden
    this.mesh.material.alphaTest = 1 - 0.72 * this.amount;
  }
}
