// Große Einzelstücke (Windmühle, Hütte, Leuchtturm, Pagode ...). Vorderseite zeigt nach +z (Richtung Bahn).
import * as THREE from 'three';
import { BUILDINGS } from './buildings';
import { blob, box, cone, cyl, join, part, roof, tube, type Geo } from './geo';

export interface Landmark {
  body: Geo;
  glow?: Geo;
  /** Nur das Bauwerk, ohne Kleinkram davor (für die Finallöcher) */
  core?: { body: Geo; glow?: Geo };
  /** Drehendes Teil: Achse z (sonst axis), Mittelpunkt at, Umdrehungen/s */
  spin?: { geo: Geo; at: [number, number, number]; speed: number; axis?: 'x' | 'y'; glow?: boolean };
  /** Hier steigt Rauch auf (unter Wasser: Luftblasen) */
  smoke?: [number, number, number][];
  /** Platzbedarf */
  r: number;
}

const WOOD = 0xa97c50, DARK = 0x4a3527, STONE = 0x9aa0a3, SNOW = 0xf6fafd, WHITE = 0xf2ede1;

const DEFS = {
  ...BUILDINGS,
  /** Kleiner Vulkan mit Lavaströmen und Rauch */
  volcano: (): Landmark => {
    const b = new THREE.CylinderGeometry(1.35, 5.4, 6.4, 13, 5);
    const p = b.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = (y + 3.2) / 6.4;
      // nach innen gewölbter Hang mit Rippen
      const k = (1 - 0.2 * Math.sin(t * Math.PI)) * (1 + Math.sin(a * 5) * 0.06 * (1 - t) + Math.sin(a * 3 + y) * 0.05);
      p.setXYZ(i, x * k, y, z * k);
    }
    const slope = (a: number, wob: number): [number, number, number][] =>
      [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => { const r = (1.35 + 4.05 * t) * (1 - 0.2 * Math.sin((1 - t) * Math.PI)) * 0.99, q = a + Math.sin(t * 7 + wob) * 0.13 * t; return [Math.cos(q) * r, 6.1 - t * 6.35, Math.sin(q) * r]; });
    return {
      r: 5.6,
      body: join(
        part(b.translate(0, 2.9, 0), 0x2b262b, 0x6b5558),
        [[0.3, 7.6, 0.9, 0], [0.9, 8.7, 1.15, 0.3], [1.7, 9.9, 1.4, 0.1], [2.9, 11, 1.6, 0.4]].map(([x, y, r, z]) => part(blob(r, x, y, z, 1, 0.16, 0.8), 0x5a4448, 0x8d7478)),
        [0.6, 2.7, 4.6].map((a) => part(blob(0.8, Math.cos(a) * 5, 0.1, Math.sin(a) * 5, 0, 0.3, 0.8), 0x2b262b, 0x5d5055)),
      ),
      glow: join(
        part(cyl(1.28, 1.28, 0.1, 0, 6.08, 0, 13), 0xffb03a),
        [1.35, 2.3, 0.25, 4.4].map((a, i) => part(tube(slope(a, i * 2), 0.2, 0.36, 5), 0xff4a14, 0xffc04a)),
        part(blob(0.85, 1.05, -0.02, 5.1, 1, 0.1, 0.16), 0xff6a1e),
      ),
    };
  },
  /** Gerippe eines Drachen, halb in der Asche */
  dragon: (): Landmark => {
    const A = 0xb8a68c, B = 0xf0e4cc;
    const spine: [number, number, number][] = [[-4.2, 0.1, -0.6], [-3, 0.7, 0], [-1.6, 1.5, 0.1], [0, 1.9, 0], [1.5, 1.8, -0.1], [2.5, 2.2, 0], [3.2, 2.5, 0.3]];
    return {
      r: 4.6,
      body: join(
        part(tube(spine, 0.16, 0.2, 6), A, B),
        spine.slice(1, 6).map(([x, y, z]) => part(cone(0.13, 0.5, x, y + 0.1, z, 4), A, B)),
        [-2, -1.2, -0.4, 0.4, 1.2].flatMap((x, i) => { const w = 0.95 + Math.sin((i + 1) * 0.6) * 0.45, y = 1.45 + Math.sin(i * 0.8) * 0.4; return [-1, 1].map((s) => part(tube([[x, y, 0], [x + 0.1, y - 0.1, s * w], [x + 0.15, y - 1, s * w * 1.05], [x + 0.1, -0.2, s * w * 0.7]], 0.09, 0.05, 5), A, B)); }),
        part(blob(0.62, 3.7, 2.4, 0.5, 1, 0.05, 0.75), A, B),
        part(new THREE.CylinderGeometry(0.2, 0.46, 1.1, 6).rotateZ(-Math.PI / 2 - 0.25).translate(4.5, 2.1, 0.55), A, B),
        part(new THREE.CylinderGeometry(0.12, 0.3, 1.1, 5).rotateZ(-Math.PI / 2 - 0.55).translate(4.3, 1.65, 0.55), A),
        [-1, 1].map((s) => part(tube([[3.4, 2.75, 0.5 + s * 0.35], [2.8, 3.3, 0.5 + s * 0.6], [2.6, 3.9, 0.5 + s * 0.55]], 0.13, 0.03, 5), 0x6a5a4c, A)),
        [0, 1, 2, 3].map((i) => part(new THREE.ConeGeometry(0.05, 0.24, 4).rotateX(Math.PI).translate(4.2 + i * 0.2, 1.85 - i * 0.05, 0.82 - i * 0.03), B)),
      ),
      glow: join([-1, 1].map((s) => part(blob(0.13, 4.0, 2.55, 0.5 + s * 0.42, 1, 0), 0xff5a1c, 0xffb040))),
    };
  },
  /** Felsentor aus Basaltsäulen mit Lavafall */
  lavaGate: (): Landmark => ({
    r: 3.6,
    body: join(
      Array.from({ length: 22 }, (_, i) => {
        const s = i % 2 ? -1 : 1, k = Math.floor(i / 2), x = s * (1.75 + (k % 4) * 0.5), z = (Math.floor(k / 4) - 1) * 0.52 + (k % 2) * 0.26, h = 4.7 - (k % 4) * 0.95 - Math.abs(z) * 0.6;
        return [part(cyl(0.3, 0.32, h, x, -0.3, z, 6), 0x2b262b, 0x5d5055), part(cyl(0.28, 0.3, 0.06, x, h - 0.3, z, 6), 0x7a6d71)];
      }).flat(),
      [-1.2, -0.6, 0, 0.6, 1.2].map((x, i) => part(cyl(0.34, 0.3, 0.9 + (i % 2) * 0.35, x, 3.7 - (i % 2) * 0.12, 0, 6), 0x3a3337, 0x6b5d62)),
      part(cyl(1.7, 1.9, 0.25, 0, -0.15, 0.6, 11), 0x332d31),
    ),
    glow: join(
      part(box(1.1, 3.9, 0.12, 0, 0, 0.12), 0xff4a14, 0xffc04a),
      part(box(0.5, 4.3, 0.16, 0.1, 0.05, 0.16), 0xff8a26, 0xffe08a),
      part(cyl(1.4, 1.45, 0.08, 0, 0.08, 0.6, 11), 0xff7a22),
    ),
  }),
  /** Gesunkenes Schiff, in Schräglage */
  shipwreck: (): Landmark => {
    const hull = (t: number) => ({ w: 1.35 * Math.sin(Math.min(1, 0.25 + t * 1.05) * Math.PI * 0.62) * (t > 0.7 ? 1 - ((t - 0.7) / 0.3) ** 2 * 0.9 : 1), top: 1.5 + (t - 0.45) ** 2 * 3.4 });
    const planks: Geo[] = [];
    const N = 9;
    for (const s of [-1, 1])
      for (let i = 0; i < N; i++)
        for (let r = 0; r < 4; r++) {
          // Löcher im Rumpf
          if ((s === 1 && (i === 4 || i === 5) && r < 3 && r > 0) || (s === -1 && i === 2 && r === 2)) continue;
          const a = hull(i / N), b = hull((i + 1) / N), x0 = -3.4 + (i / N) * 6.8, x1 = -3.4 + ((i + 1) / N) * 6.8;
          const P = (h: typeof a, x: number, q: number) => [x, h.top * q, s * h.w * (0.35 + 0.65 * Math.sqrt(q))];
          const q0 = r / 4, q1 = (r + 0.93) / 4;
          const v = [P(a, x0, q0), P(b, x1, q0), P(b, x1, q1), P(a, x0, q1)];
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute([v[0], v[1], v[2], v[0], v[2], v[3]].flat(), 3));
          planks.push(part(g, (i + r) % 2 ? 0x6a4b35 : 0x7d5a40, r === 3 ? 0xa57d55 : (i + r) % 3 ? 0x86624a : 0x6f8a6a));
        }
    const body = join(
      planks,
      part(box(5.4, 0.08, 1.9, -0.3, 1.25, 0), 0x8a6848),
      part(box(1.5, 0.9, 2.1, -2.7, 1.5, 0), 0x7d5a40, 0xa57d55),
      part(box(1.6, 0.1, 2.25, -2.7, 2.4, 0), 0x5c4230),
      part(tube([[0.3, 0.6, 0], [0.4, 3.2, 0], [0.55, 5, 0]], 0.13, 0.09, 6), 0x6a4b35, 0x93704f),
      part(tube([[1.9, 0.6, 0], [1.95, 2.6, 0]], 0.12, 0.1, 6), 0x6a4b35, 0x93704f),
      part(tube([[2.9, 1.7, 0], [4.6, 2.6, 0]], 0.1, 0.05, 5), 0x6a4b35, 0x93704f),
      part(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5).rotateX(Math.PI / 2 - 0.2).translate(0.47, 3.9, 0), 0x6a4b35),
      part(new THREE.ShapeGeometry(new THREE.Shape([[-1.1, 0], [1.1, 0], [0.9, -1.5], [0.4, -1.1], [0.1, -1.9], [-0.4, -1.3], [-1, -1.6]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateY(Math.PI / 2).rotateX(-0.2).translate(0.52, 3.85, 0), 0xb9c4a8, 0xe2e4d0),
    );
    return {
      r: 4.4,
      body: join(
        body.rotateX(0.24).rotateZ(0.09).translate(0, -0.25, 0),
        [[-1.6, 1.5, 0x7a5ad0, 0xd9c4ff], [1.4, 1.7, 0xe0566f, 0xffc0c4], [2.9, -1.2, 0xd8a01f, 0xffdc55]].map(([x, z, a, b]) => [0, 1, 2, 3].map((i) => part(tube([[x, -0.1, z], [x + Math.cos(i * 1.7) * 0.35, 0.5, z + Math.sin(i * 1.7) * 0.35], [x + Math.cos(i * 1.7) * 0.45, 0.95 + i * 0.1, z + Math.sin(i * 1.7) * 0.45]], 0.1, 0.06, 5), a, b))).flat(),
      ),
      glow: join([-0.5, 0.35].map((z) => part(box(0.06, 0.4, 0.4, -3.38, 1.55, z).rotateX(0.24).rotateZ(0.09).translate(0, -0.25, 0), 0xffe08a)))
    };
  },
  /** Felsbogen, dicht mit Korallen bewachsen */
  coralArch: (): Landmark => {
    const p: Geo[] = [];
    const cols: [number, number][] = [[0xe0566f, 0xffc0c4], [0xf08a30, 0xffe0a0], [0x7a5ad0, 0xd9c4ff], [0x2f9a9a, 0x9ff0dc], [0xd8a01f, 0xffe880]];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI, x = Math.cos(a) * 2.3, y = Math.sin(a) * 3.1;
      p.push(part(blob(0.8 - Math.sin(a) * 0.18, x, y, Math.sin(i * 2) * 0.12, 1, 0.24), 0x54757e, 0xa3bdb6));
      for (let k = 0; k < 3; k++) {
        const b = a + (k - 1) * 0.12, [c, d] = cols[(i * 2 + k) % 5], z = (k - 1) * 0.5, R = 0.62;
        const X = Math.cos(b) * (2.3 + R), Y = Math.sin(b) * (3.1 + R);
        if (k === 1) p.push(part(blob(0.26, X, Y, z, 1, 0.1), c, d));
        else for (const s of [-0.5, 0, 0.5]) p.push(part(tube([[X * 0.95, Y * 0.95, z], [X * 1.04 + s * 0.2, Y * 1.04 + 0.25, z + s * 0.3], [X * 1.08 + s * 0.4, Y * 1.06 + 0.5, z * 1.2 + s * 0.45]], 0.07, 0.045, 5), c, d));
      }
    }
    return { r: 3.4, body: join(p) };
  },
  /** Versunkener Tempel */
  sunkenTemple: (): Landmark => {
    const A = 0x9fb8b4, B = 0xe6efe2;
    const col = (x: number, z: number, h: number) => join(part(box(0.75, 0.2, 0.75, x, 0.5, z), A, B), part(cyl(0.25, 0.3, h, x, 0.7, z, 10), A, B), part(h > 2 ? box(0.75, 0.22, 0.75, x, 0.7 + h, z) : cyl(0.12, 0.25, 0.2, x, 0.7 + h, z, 6), B));
    return {
      r: 3.7,
      body: join(
        part(box(5.6, 0.3, 4.2, 0, -0.15, 0), 0x86a3a0, B),
        part(box(5, 0.35, 3.6, 0, 0.15, 0), A, B),
        [-2, -0.7, 0.7, 2].map((x, i) => col(x, 1.35, i === 3 ? 1.3 : 2.7)),
        [-2, 0.7, 2].map((x) => col(x, -1.35, x === 0.7 ? 0.9 : 2.7)),
        part(box(3.5, 0.4, 0.75, -0.65, 3.62, 1.35), A, B),
        part(roof(3.6, 0.95, 0.75, 4.02).translate(-0.65, 0, 1.35), B),
        part(new THREE.CylinderGeometry(0.27, 0.27, 1.9, 10).rotateZ(Math.PI / 2).rotateY(0.5).translate(2.1, 0.2, 2.6), A, B),
        part(blob(0.3, 0, 1.25, 0, 1, 0), 0x7fb0c0, 0xd0f0f0),
        part(cyl(0.3, 0.4, 0.5, 0, 0.5, 0, 8), A, B),
        [[-2.4, 1.9, 0xe0566f, 0xffc0c4], [1.4, 2.1, 0x7a5ad0, 0xd9c4ff], [2.6, -1.7, 0xf08a30, 0xffe0a0]].map(([x, z, a, b]) => [0, 1, 2, 3].map((i) => part(tube([[x, 0, z], [x + Math.cos(i * 1.7) * 0.3, 0.45, z + Math.sin(i * 1.7) * 0.3], [x + Math.cos(i * 1.7) * 0.4, 0.9, z + Math.sin(i * 1.7) * 0.4]], 0.09, 0.05, 5), a, b))).flat(),
      ),
    };
  },
} satisfies Record<string, () => Landmark>;

export type LandmarkKind = keyof typeof DEFS;

const cache = new Map<LandmarkKind, Landmark>();
export function landmark(kind: LandmarkKind): Landmark {
  let m = cache.get(kind);
  if (!m) cache.set(kind, (m = DEFS[kind]()));
  return m;
}
