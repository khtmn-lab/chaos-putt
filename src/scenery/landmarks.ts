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
