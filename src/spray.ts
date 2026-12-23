// Spritzer und Staub je nach Untergrund: Schnee, Sand, Asche, Blütenblätter, Wasser, Lava ...
// Alle Teilchen stecken in einem einzigen Netz (ein Zeichenaufruf).
import * as THREE from 'three';

export type SprayKind = 'grass' | 'leaves' | 'snow' | 'sand' | 'petals' | 'spores' | 'ash' | 'silt' | 'ice' | 'oil' | 'sticky' | 'water' | 'lava' | 'drops' | 'splinters' | 'shards' | 'sparks' | 'shells';

interface Look {
  colors: number[];
  size: number;
  /** Tempo nach oben und zur Seite */
  up: number;
  out: number;
  gravity: number;
  life: number;
  /** wird beim Fliegen größer (Staub) */
  puff?: number;
  /** flache Teilchen (Blätter) */
  flat?: boolean;
  /** heller als das Licht der Szene */
  glow?: boolean;
}

const LOOKS: Record<SprayKind, Look> = {
  grass: { colors: [0x5bb872, 0x86b95c, 0xe8dcc0], size: 0.022, up: 1.3, out: 0.8, gravity: 6, life: 0.6, flat: true },
  leaves: { colors: [0xd9722b, 0xf0b93c, 0xb84426], size: 0.034, up: 1.5, out: 1, gravity: 2.6, life: 1.1, flat: true },
  snow: { colors: [0xffffff, 0xe6f1f8], size: 0.03, up: 1.5, out: 0.9, gravity: 4, life: 0.75, puff: 0.03 },
  sand: { colors: [0xe9cf8a, 0xd8b56a, 0xf3e2b0], size: 0.02, up: 1.5, out: 0.9, gravity: 7, life: 0.6 },
  petals: { colors: [0xffc4d6, 0xffe3ec, 0xf59dbb], size: 0.032, up: 1.4, out: 0.9, gravity: 2, life: 1.3, flat: true },
  spores: { colors: [0x7df0e0, 0xb8a0ff, 0xd9ff8a], size: 0.018, up: 1.0, out: 0.7, gravity: 0.6, life: 1.2 },
  ash: { colors: [0x5a525a, 0x3b3740, 0xff8a3a], size: 0.028, up: 1.1, out: 0.8, gravity: 1.6, life: 0.95, puff: 0.04 },
  silt: { colors: [0xe8deb4, 0xcfc393, 0xe6fbff], size: 0.03, up: 0.7, out: 0.6, gravity: 0.2, life: 1.3, puff: 0.05 },
  ice: { colors: [0xffffff, 0xbfeaff, 0x8fd4f5], size: 0.016, up: 1.2, out: 1.1, gravity: 7, life: 0.5 },
  oil: { colors: [0x1c1b24, 0x3a3848], size: 0.02, up: 1, out: 0.6, gravity: 8, life: 0.5 },
  sticky: { colors: [0xf4a62a, 0xffc860], size: 0.024, up: 0.9, out: 0.4, gravity: 7, life: 0.5 },
  water: { colors: [0xffffff, 0x9fdcf0, 0x5fb8d8], size: 0.04, up: 3.4, out: 1.2, gravity: 8, life: 0.95 },
  drops: { colors: [0xbfe9f7, 0x8fd0e6], size: 0.014, up: 0.35, out: 0.3, gravity: 5, life: 0.4 },
  // harte Treffer an Banden
  splinters: { colors: [0xd9b27c, 0x9a6b3f, 0xf0dcb4], size: 0.032, up: 1.8, out: 1.2, gravity: 6, life: 0.8, flat: true },
  shards: { colors: [0xffffff, 0xbfeaff, 0x8fd4f5], size: 0.03, up: 1.8, out: 1.2, gravity: 6, life: 0.8 },
  sparks: { colors: [0xfff1b8, 0xffc04a, 0xff7a1e], size: 0.013, up: 1.7, out: 1.4, gravity: 5, life: 0.45, glow: true },
  shells: { colors: [0xfff3ea, 0xf4c9d4, 0xd8e6f0], size: 0.022, up: 1.1, out: 0.8, gravity: 2.4, life: 0.9, flat: true },
  lava: { colors: [0xff7a1e, 0xffc04a, 0xff4a1a], size: 0.045, up: 3, out: 1.1, gravity: 7, life: 1 },
};

/** Was neben der Bahn und auf ihr aufgewirbelt wird */
const GROUND: Record<string, SprayKind> = { meadow: 'grass', autumn: 'leaves', winter: 'snow', island: 'sand', desert: 'sand', sakura: 'petals', night: 'spores', volcano: 'ash', reef: 'silt' };
export const groundSpray = (themeId: string): SprayKind => GROUND[themeId] ?? 'grass';

/** Was bei einem harten Treffer von der Bande fliegt */
const WALLS: Record<string, SprayKind> = { winter: 'shards', desert: 'sand', night: 'sparks', volcano: 'sparks', reef: 'shells' };
export const wallSpray = (themeId: string): SprayKind => WALLS[themeId] ?? 'splinters';

const MAX = 240;

interface Bit {
  look: Look;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  size: number;
  life: number;
  spin: number;
}

export class Spray {
  readonly mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private rings: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; life: number }[] = [];
  readonly group = new THREE.Group();

  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: 0.12 }), MAX);
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.group.add(this.mesh);
    const ring = new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
      m.visible = false;
      this.group.add(m);
      this.rings.push({ mesh: m, life: 1 });
    }
  }

  /** amount = Stärke 0..1.5, along = Fahrtrichtung des Balls (Teilchen fliegen nach hinten weg) */
  burst(pos: THREE.Vector3, kind: SprayKind, amount: number, along?: { x: number; z: number }) {
    const look = LOOKS[kind];
    const n = Math.max(1, Math.round(16 * amount));
    for (let i = 0; i < n; i++) {
      if (this.bits.length >= MAX) this.bits.shift();
      const a = Math.random() * Math.PI * 2, r = look.out * (0.4 + Math.random() * 0.8) * (0.6 + amount * 0.5);
      this.bits.push({
        look,
        pos: pos.clone(),
        vel: new THREE.Vector3(Math.cos(a) * r - (along?.x ?? 0) * 0.25, look.up * (0.4 + Math.random() * 0.7) * (0.6 + amount * 0.5), Math.sin(a) * r - (along?.z ?? 0) * 0.25),
        size: look.size * (0.6 + Math.random() * 0.8),
        life: Math.random() * 0.15,
        spin: Math.random() * 6,
      });
      this.colors.push(look.colors[i % look.colors.length]);
    }
    while (this.colors.length > this.bits.length) this.colors.shift();
    if (kind !== 'water' && kind !== 'lava') return;
    // Ringe auf der Oberfläche
    this.rings.forEach((g, i) => {
      g.life = -i * 0.16;
      g.mesh.position.copy(pos).setY(pos.y + 0.02);
      g.mesh.material.color.setHex(kind === 'lava' ? 0xffc04a : 0xffffff);
    });
  }
  /** Farbe je Teilchen, gleiche Reihenfolge wie bits */
  private colors: number[] = [];

  clear() {
    this.bits = [];
    this.colors = [];
    this.mesh.count = 0;
    for (const g of this.rings) {
      g.life = 1;
      g.mesh.visible = false;
    }
  }

  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  update(dt: number) {
    for (const g of this.rings) {
      if (g.life >= 1) continue;
      g.life += dt * 1.1;
      g.mesh.visible = g.life > 0 && g.life < 1;
      if (g.life > 0) g.mesh.scale.setScalar(0.12 + g.life * 0.85);
      g.mesh.material.opacity = Math.max(0, 0.7 * (1 - g.life));
    }
    if (!this.bits.length && !this.mesh.count) return;
    let n = 0;
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i];
      b.life += dt / b.look.life;
      if (b.life >= 1) continue;
      this.bits[n] = b;
      this.colors[n] = this.colors[i];
      b.vel.y -= b.look.gravity * dt;
      b.pos.addScaledVector(b.vel, dt);
      const size = (b.size + (b.look.puff ?? 0) * b.life) * Math.min(1, (1 - b.life) * 2.5);
      this.q.setFromEuler(this.e.set(b.spin + b.life * 9, b.spin * 2 + b.life * 6, 0));
      this.mesh.setMatrixAt(n, this.m4.compose(b.pos, this.q, this.s.set(size, b.look.flat ? size * 0.15 : size, size)));
      this.mesh.setColorAt(n, this.c.setHex(this.colors[n]).multiplyScalar(b.look.glow ? 2.4 : 1));
      n++;
    }
    this.bits.length = this.colors.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
