// Wellenboden: ein Stück Bahn, über das Wellen laufen. Der feste Boden bleibt darunter liegen, die Welle
// hebt den Ball an und trägt ihn mit. Alles hängt nur von der Uhrzeit ab, dadurch sehen alle dieselbe Welle.
import * as THREE from 'three';
import type { BuiltTrack } from './course/build';
import { floorMaterial } from './course/trim';
import { MAP } from './course/theme';
import type { TrackSample } from './course/track';

/** Länge des Stücks mit den Streifen an beiden Enden */
export const WAVE_LENGTH = 8;
/** Streifen an jedem Ende, dort ist der Boden ruhig */
const EDGE = 0.5;
const HEIGHT = 0.36, LONG = 2.8, PERIOD = 2.5;
/** Ab so vielen Sekunden auf der Welle in einem Schlag darf der Ball liegen bleiben (z. B. an einer Mauer) */
export const WAVE_MAX = 6;
const ROW = 0.14, COLS = 12;
const LIFT = 0.012;

export interface WaveContact {
  normal: THREE.Vector3;
  /** Abstand der Ballmitte zur Oberfläche */
  gap: number;
  /** Tempo der Oberfläche entlang der Normale */
  speed: number;
  /** Laufrichtung der Welle */
  along: THREE.Vector3;
}

/** Passt ein Wellenboden auf dieses Stück? Nicht in Halfpipes und nicht über Lücken */
export const waveFits = (track: BuiltTrack, d0: number, d1: number) =>
  track.samples.every((s) => s.dist < d0 || s.dist > d1 || (s.pipe < 0.02 && !track.piece.segments[s.seg]?.gap));

export class WaveField {
  readonly group = new THREE.Group();
  private samples: TrackSample[];
  private geo = new THREE.BufferGeometry();
  private rows: { d: number; center: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3 }[] = [];
  private from: number;
  private to: number;
  private half: number;
  private worn = 0;
  private base = new THREE.Color(MAP.fairway);

  /** dir = 1: Welle läuft Richtung Loch, -1: zurück */
  constructor(track: BuiltTrack, d0: number, d1: number, private dir: 1 | -1, private phase: number) {
    this.from = d0 + EDGE;
    this.to = d1 - EDGE;
    this.half = track.piece.width / 2;
    this.samples = track.samples.filter((s) => s.dist > d0 - 1 && s.dist < d1 + 1);
    const n = Math.max(2, Math.ceil((this.to - this.from) / ROW));
    for (let i = 0; i <= n; i++) this.rows.push(this.frame(this.from + ((this.to - this.from) * i) / n));
    const verts = this.rows.length * (COLS + 5);
    for (const name of ['position', 'normal', 'color', 'pp']) this.geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    const idx: number[] = [];
    const w = COLS + 5;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < w - 1; c++) {
        // Spalten 0,1 und w-2,w-1 sind die Seitenwände
        if (c === 1 || c === w - 3) continue;
        const a = r * w + c;
        idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    this.geo.setIndex(idx);
    const pp = this.geo.attributes.pp;
    this.rows.forEach((f, r) => {
      for (let c = 0; c < w; c++) pp.setXYZ(r * w + c, this.lat(c), 0, f.d);
    });
    const mesh = new THREE.Mesh(this.geo, floorMaterial(true));
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.noWear = true;
    this.group.add(mesh);
    this.group.userData.update = (t: number) => this.draw(t);
    this.draw(0);
  }

  /** So oft wurde das Stück schon überrollt: es wird fleckiger */
  setWorn(hits: number) {
    this.worn = Math.min(1, hits / 10);
  }

  private lat(col: number) {
    return ((THREE.MathUtils.clamp(col - 2, 0, COLS) / COLS) * 2 - 1) * this.half;
  }

  private frame(d: number) {
    const s = this.samples;
    let i = s.findIndex((x) => x.dist >= d);
    if (i <= 0) i = i < 0 ? s.length - 1 : 1;
    const a = s[i - 1], b = s[i];
    const k = THREE.MathUtils.clamp((d - a.dist) / Math.max(1e-6, b.dist - a.dist), 0, 1);
    const right = a.right.clone().lerp(b.right, k).normalize(), up = a.up.clone().lerp(b.up, k).normalize();
    return { d, center: a.center.clone().lerp(b.center, k), right, up, fwd: up.clone().cross(right) };
  }

  /** Höhe über der Bahn bei d Metern */
  private height(d: number, t: number) {
    const fade = THREE.MathUtils.smoothstep(Math.min(d - this.from, this.to - d), 0, 1.1);
    return LIFT + HEIGHT * fade * (0.5 + 0.5 * Math.sin(((d * this.dir) / LONG - (t % 10000) / PERIOD) * Math.PI * 2 + this.phase));
  }

  private slope(d: number, t: number) {
    return (this.height(d + 0.02, t) - this.height(d - 0.02, t)) / 0.04;
  }

  /** Oberfläche unter einem Punkt, null = nicht über der Welle */
  contact(p: { x: number; y: number; z: number }, t: number): WaveContact | null {
    let near: TrackSample | null = null, best = 9;
    for (const s of this.samples) {
      const q = (s.center.x - p.x) ** 2 + (s.center.y - p.y) ** 2 + (s.center.z - p.z) ** 2;
      if (q < best + this.half * this.half) {
        best = q - this.half * this.half;
        near = s;
      }
    }
    if (!near) return null;
    const v = new THREE.Vector3(p.x, p.y, p.z);
    const d = near.dist + v.clone().sub(near.center).dot(near.up.clone().cross(near.right));
    if (d < this.from || d > this.to) return null;
    const f = this.frame(d);
    v.sub(f.center);
    const y = v.dot(f.up);
    if (Math.abs(v.dot(f.right)) > this.half || y < -0.3 || y > 1.5) return null;
    const h = this.height(d, t);
    const normal = f.up.clone().addScaledVector(f.fwd, -this.slope(d, t)).normalize();
    const flat = normal.dot(f.up);
    return { normal, gap: (y - h) * flat, speed: ((this.height(d, t + 0.01) - this.height(d, t - 0.01)) / 0.02) * flat, along: f.fwd.multiplyScalar(this.dir) };
  }

  private draw(t: number) {
    const pos = this.geo.attributes.position, nor = this.geo.attributes.normal, col = this.geo.attributes.color;
    const w = COLS + 5, v = new THREE.Vector3(), n = new THREE.Vector3();
    this.rows.forEach((f, r) => {
      const h = this.height(f.d, t);
      n.copy(f.up).addScaledVector(f.fwd, -this.slope(f.d, t)).normalize();
      // Kämme heller, Täler dunkler: so liest man die Bewegung auch von oben
      const light = 0.8 + 0.42 * (h / HEIGHT);
      for (let c = 0; c < w; c++) {
        const i = r * w + c, side = c < 2 ? -1 : c > w - 3 ? 1 : 0;
        const lat = this.lat(c);
        v.copy(f.center).addScaledVector(f.right, lat).addScaledVector(f.up, c === 0 || c === w - 1 ? 0 : h);
        pos.setXYZ(i, v.x, v.y, v.z);
        if (side) nor.setXYZ(i, f.right.x * side, f.right.y * side, f.right.z * side);
        else nor.setXYZ(i, n.x, n.y, n.z);
        const spot = Math.sin(lat * 3.1 + f.d * 1.7) * Math.sin(lat * 1.3 - f.d * 2.9 + 1) > 1 - this.worn * 1.3 ? 0.62 : 1;
        const l = light * spot * (side ? 0.75 : 1);
        col.setXYZ(i, this.base.r * l, this.base.g * l * (spot < 1 ? 0.88 : 1), this.base.b * l * (spot < 1 ? 0.75 : 1));
      }
    });
    pos.needsUpdate = nor.needsUpdate = col.needsUpdate = true;
  }
}
