// Große Einzelstücke (Windmühle, Hütte, Leuchtturm, Pagode ...). Vorderseite zeigt nach +z (Richtung Bahn).
import * as THREE from 'three';
import { blob, box, cone, cyl, join, part, roof, tube, type Geo } from './geo';

export interface Landmark {
  body: Geo;
  glow?: Geo;
  /** Drehendes Teil: Achse z, Mittelpunkt at, Umdrehungen/s */
  spin?: { geo: Geo; at: [number, number, number]; speed: number };
  /** Platzbedarf */
  r: number;
}

const WOOD = 0xa97c50, DARK = 0x4a3527, STONE = 0x9aa0a3, SNOW = 0xf6fafd, WHITE = 0xf2ede1;

const DEFS = {
  windmill: (): Landmark => ({
    r: 3,
    body: join(
      part(cyl(1.7, 1.9, 0.6, 0, -0.3, 0, 8), 0x7f8684, STONE),
      part(cyl(1.05, 1.6, 5, 0, 0.3, 0, 8), 0xe2dccd, WHITE),
      part(cyl(1.25, 1.25, 0.18, 0, 5.2, 0, 8), WOOD),
      part(cone(1.35, 1.5, 0, 5.35, 0, 8), 0x9c3f36, 0xc65b4c),
      part(box(0.75, 1.4, 0.4, 0, 0.25, 1.36), DARK),
      part(box(0.45, 0.5, 0.3, 0, 2.7, 1.12), 0x4e6b78),
      part(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8).rotateX(Math.PI / 2).translate(0, 4.7, 1.3), DARK),
    ),
    spin: {
      at: [0, 4.7, 1.75],
      speed: 0.07,
      geo: join(
        part(blob(0.2, 0, 0, 0, 1, 0), DARK),
        [0, 1, 2, 3].map((i) => join(part(box(0.1, 3, 0.08, 0, 0, 0), WOOD), part(box(0.7, 2.2, 0.03, 0.36, 0.7, 0), 0xf6f1e4), part(box(0.7, 0.05, 0.05, 0.36, 1.4, 0.02), WOOD), part(box(0.7, 0.05, 0.05, 0.36, 2.1, 0.02), WOOD)).rotateZ((i * Math.PI) / 2)),
      ),
    },
  }),
  barn: (): Landmark => ({
    r: 3.6,
    body: join(
      part(box(4, 2.6, 4.6, 0, -0.3, 0), 0x96352c, 0xb8453a),
      part(roof(4.7, 1.9, 5.1, 2.3), 0x5b4a42, 0x7a665b),
      part(box(1.7, 1.9, 0.1, 0, -0.1, 2.3), WHITE),
      part(box(1.5, 1.7, 0.12, 0, 0, 2.31), 0x8c3028),
      part(new THREE.BoxGeometry(0.12, 2.2, 0.14).rotateZ(0.72).translate(0, 0.85, 2.31), WHITE),
      part(new THREE.BoxGeometry(0.12, 2.2, 0.14).rotateZ(-0.72).translate(0, 0.85, 2.31), WHITE),
      part(box(0.7, 0.6, 0.12, 0, 2.6, 2.3), WHITE),
      part(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 16).rotateZ(Math.PI / 2).translate(2.9, 0.6, 1.2), 0xc69a45, 0xe6c26c),
    ),
  }),
  cabin: (): Landmark => ({
    r: 3.2,
    body: join(
      [0, 1, 2, 3, 4, 5].map((i) => part(box(3.8 + (i % 2) * 0.12, 0.36, 3.2 + (i % 2) * 0.12, 0, -0.2 + i * 0.37, 0), i % 2 ? 0x7d5637 : 0x8f653f)),
      part(roof(4.7, 1.8, 4.1, 2), 0x5a4334),
      part(roof(4.95, 1.85, 4.25, 2.18), 0xdfeaf2, SNOW),
      part(box(0.8, 1.5, 0.12, -0.7, 0, 1.68), DARK),
      part(box(0.95, 0.85, 0.1, 0.85, 0.7, 1.66), WHITE),
      part(box(0.55, 1.9, 0.55, 1.1, 2.4, -0.7), 0x7b7f82, STONE),
      part(box(0.65, 0.14, 0.65, 1.1, 4.3, -0.7), SNOW),
    ),
    glow: join(part(box(0.36, 0.32, 0.12, 0.63, 0.76, 1.67), 0xffd27a), part(box(0.36, 0.32, 0.12, 1.07, 0.76, 1.67), 0xffd27a), part(box(0.36, 0.32, 0.12, 0.63, 1.16, 1.67), 0xffd27a), part(box(0.36, 0.32, 0.12, 1.07, 1.16, 1.67), 0xffd27a)),
  }),
  xmasTree: (): Landmark => {
    const lights: Geo[] = [part(blob(0.22, 0, 5.75, 0, 0, 0), 0xffe27a)];
    const colors = [0xffd35c, 0xff5b4d, 0x63c7ff, 0xfff4d0];
    for (let i = 0; i < 44; i++) {
      const y = 0.95 + (i / 44) * 4.5, r = 1.5 * (1 - (y - 0.6) / 5) + 0.06, a = i * 1.05;
      lights.push(part(blob(0.085, Math.cos(a) * r, y, Math.sin(a) * r, 0, 0), colors[i % 4]));
    }
    return {
      r: 2.4,
      body: join(
        part(cyl(0.2, 0.28, 0.9, 0, -0.2, 0, 8), DARK),
        [0, 1, 2, 3, 4].map((i) => part(cone(1.75 - i * 0.32, 1.6, 0, 0.5 + i * 0.92, 0, 11).rotateY(i), 0x1e5a41, 0x3a8a5c)),
      ),
      glow: join(lights),
    };
  },
  lighthouse: (): Landmark => ({
    r: 2.6,
    body: join(
      part(blob(2.3, 0, -0.5, 0, 1, 0.2, 0.55), 0x857d70, 0xb5ac9a),
      [0, 1, 2, 3, 4].map((i) => part(cyl(1.15 - (i + 1) * 0.12, 1.15 - i * 0.12, 1.3, 0, 0.4 + i * 1.3, 0, 14), i % 2 ? 0xd2493f : 0xf7f3ea)),
      part(cyl(0.85, 0.75, 0.16, 0, 6.9, 0, 14), 0x34403f),
      part(cyl(0.06, 0.06, 0.8, 0, 7.8, 0, 6), 0x34403f),
      part(cone(0.65, 0.6, 0, 7.85, 0, 12), 0xd2493f),
      part(box(0.5, 0.95, 0.2, 0, 0.7, 1.02), DARK),
    ),
    glow: part(cyl(0.42, 0.42, 0.8, 0, 7.06, 0, 12), 0xffe9a8),
  }),
  sailboat: (): Landmark => {
    const sail = (s: [number, number][], z: number, c: number) => part(new THREE.ShapeGeometry(new THREE.Shape(s.map(([x, y]) => new THREE.Vector2(x, y)))).translate(0, 0, z), c);
    return {
      r: 2.4,
      body: join(
        part(blob(1, 0, 0, 0, 2, 0).scale(1.9, 0.6, 0.65).translate(0, 0.1, 0), 0xb4483e, WHITE),
        part(box(2.6, 0.08, 0.85, 0, 0.42, 0), WOOD),
        part(cyl(0.05, 0.06, 4.2, 0.15, 0.4, 0, 6), WOOD),
        sail([[0.05, 1], [-1.6, 1], [0.05, 4.4]], 0.02, 0xfdfaf2),
        sail([[0.28, 1], [1.6, 0.9], [0.28, 3.8]], 0, 0xe0665a),
      ),
    };
  },
  beachHut: (): Landmark => ({
    r: 2.6,
    body: join(
      [[-1.2, -1], [1.2, -1], [-1.2, 1], [1.2, 1]].map(([x, z]) => part(cyl(0.08, 0.1, 2.4, x, -0.2, z, 6), 0x8d6a41)),
      part(box(2.8, 0.95, 0.2, 0, 0, 0.95), 0x9a7447, 0xc79c66),
      part(box(3.1, 0.1, 0.5, 0, 0.95, 1.05), 0xe2c08a),
      part(box(2.6, 1.9, 0.1, 0, 0, -1), 0xa57d4d),
      part(cone(2.5, 1.5, 0, 2, 0, 9), 0xa8873f, 0xdcc07a),
      [0xe0564a, 0x3aa6b9, 0xf3c14b].map((c, i) => part(cyl(0.05, 0.07, 0.25, -0.7 + i * 0.5, 1.05, 1.05, 7), c)),
      part(cyl(0.2, 0.2, 0.5, -0.8, 0, 1.9, 8), WOOD),
      part(cyl(0.2, 0.2, 0.5, 0.7, 0, 1.9, 8), WOOD),
    ),
  }),
  mesa: (): Landmark => ({
    r: 6,
    body: join(
      part(blob(4.6, 0, 0.3, 0, 1, 0.12, 0.35), 0xc98352, 0xb8683f),
      part(cyl(3.3, 4, 3, 0, 0.6, 0, 9), 0xa8522e, 0xc56f41),
      part(cyl(3.1, 3.25, 0.7, 0, 3.6, 0, 9), 0xe0a06a),
      part(cyl(2.6, 3, 2.2, 0.1, 4.3, 0, 9), 0xb35c34, 0xd2804c),
      part(cyl(2.45, 2.6, 0.4, 0.1, 6.5, 0, 9), 0xeab27a),
      part(cyl(0.7, 1, 4, 4.4, 0, 1.2, 7), 0xa8522e, 0xdc9058),
    ),
  }),
  windpump: (): Landmark => ({
    r: 2,
    body: join(
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(tube([[x * 0.9, -0.2, z * 0.9], [x * 0.14, 5, z * 0.14]], 0.05, 0.04, 5), 0x7f8684)),
      [1.2, 2.6, 3.8].flatMap((y) => { const s = (0.9 - 0.152 * y) * 2; return [part(box(s, 0.05, 0.05, 0, y, s / 2), STONE), part(box(s, 0.05, 0.05, 0, y, -s / 2), STONE), part(box(0.05, 0.05, s, s / 2, y, 0), STONE), part(box(0.05, 0.05, s, -s / 2, y, 0), STONE)]; }),
      part(box(0.04, 0.6, 1, 0, 4.8, -1.1), 0xb8453a),
      part(cyl(0.9, 0.9, 0.7, 1.7, -0.1, 0.6, 14), WOOD),
      part(cyl(0.8, 0.8, 0.05, 1.7, 0.58, 0.6, 14), 0x5bb0c4),
    ),
    spin: { at: [0, 5.1, 0.4], speed: 0.16, geo: join(part(blob(0.12, 0, 0, 0, 0, 0), DARK), Array.from({ length: 12 }, (_, i) => part(new THREE.BoxGeometry(0.26, 0.85, 0.03).rotateY(0.4).translate(0, 0.68, 0).rotateZ((i * Math.PI) / 6), i % 2 ? 0xdfe3e2 : 0xc3c9c8))) },
  }),
  torii: (): Landmark => ({
    r: 2.6,
    body: join(
      [-1.4, 1.4].map((x) => join(part(cyl(0.16, 0.19, 3.5, x, 0, 0, 10), 0xb93426, 0xd8492f), part(cyl(0.25, 0.27, 0.3, x, -0.1, 0, 10), 0x2e2a29))),
      part(box(3.7, 0.22, 0.24, 0, 2.7, 0), 0xcf4130),
      part(box(0.3, 0.5, 0.16, 0, 2.95, 0), 0x2e2a29),
      part(box(4.2, 0.2, 0.32, 0, 3.4, 0), 0xcf4130),
      part(box(4.6, 0.14, 0.46, 0, 3.6, 0), 0x2e2a29),
    ),
  }),
  pagoda: (): Landmark => {
    const p: Geo[] = [part(box(4.2, 0.5, 4.2, 0, -0.2, 0), 0x868d8b, STONE)];
    const g: Geo[] = [];
    for (let i = 0; i < 4; i++) {
      const w = 2.7 - i * 0.45, y = 0.3 + i * 1.65;
      p.push(part(box(w, 1.1, w, 0, y, 0), 0xf3ece0));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.push(part(box(0.14, 1.1, 0.14, (x * w) / 2, y, (z * w) / 2), 0xb93426));
      p.push(part(new THREE.CylinderGeometry(w * 0.42, w * 1.02, 0.6, 4).rotateY(Math.PI / 4).translate(0, y + 1.36, 0), 0x35505a, 0x4f7480));
      g.push(part(box(w * 0.34, 0.6, w + 0.04, 0, y + 0.2, 0), 0xffdd9c));
    }
    p.push(part(cyl(0.04, 0.07, 1.5, 0, 6.8, 0, 6), 0xc79a3c), part(blob(0.14, 0, 7.5, 0, 1, 0), 0xe0b450));
    return { r: 3, body: join(p), glow: join(g) };
  },
  stoneCircle: (): Landmark => {
    const p: Geo[] = [], g: Geo[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, h = 1.7 + ((i * 7) % 4) * 0.28;
      p.push(part(box(0.75, h, 0.4, 0, -0.2, 0).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5), 0x3d4d6c, 0x7188aa));
      g.push(part(box(0.12, h * 0.45, 0.44, 0, h * 0.25, 0).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5), 0x55d8e0, 0xb5fff2));
    }
    p.push(part(cyl(0.9, 1.05, 0.35, 0, -0.1, 0, 10), 0x4a5b7c));
    g.push(part(blob(0.35, 0, 1.15, 0, 1, 0), 0x7ff0ee, 0xe4fffb));
    return { r: 3.2, body: join(p), glow: join(g) };
  },
  treehouse: (): Landmark => ({
    r: 3,
    body: join(
      part(tube([[0, -0.3, 0], [0.1, 1.6, 0], [0, 3.2, 0], [0.1, 5.2, 0]], 0.75, 0.4, 9), 0x2f2a3c, 0x5b4a58),
      part(cyl(1.9, 1.7, 0.18, 0, 2.3, 0, 10), 0x7d5a45),
      part(box(1.9, 1.3, 1.7, 0, 2.48, 0.2), 0x8a6349, 0xa87a58),
      part(roof(2.5, 1, 2.2, 3.78).translate(0, 0, 0.2), 0x3b3560, 0x5e5590),
      part(blob(1.7, -1, 5.3, -0.5, 1, 0.16, 0.8), 0x243f6b, 0x4f7fa5),
      part(blob(1.6, 1.1, 5.5, -0.2, 1, 0.16, 0.8), 0x243f6b, 0x4f7fa5),
      part(blob(1.5, 0.1, 6.3, 0, 1, 0.16, 0.8), 0x3a3470, 0x7a68b0),
      [0, 1, 2, 3, 4, 5, 6].map((i) => part(box(0.6, 0.06, 0.06, 0, i * 0.36, 1.75), 0xa87a58)),
      [-0.3, 0.3].map((x) => part(box(0.06, 2.4, 0.06, x, 0, 1.75), 0x7d5a45)),
    ),
    glow: join(part(box(0.45, 0.45, 0.1, 0.5, 3, 1.03), 0xffd27a), part(box(0.5, 0.95, 0.1, -0.35, 2.5, 1.03), 0xffc466)),
  }),
} satisfies Record<string, () => Landmark>;

export type LandmarkKind = keyof typeof DEFS;

const cache = new Map<LandmarkKind, Landmark>();
export function landmark(kind: LandmarkKind): Landmark {
  let m = cache.get(kind);
  if (!m) cache.set(kind, (m = DEFS[kind]()));
  return m;
}
