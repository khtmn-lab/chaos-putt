// Pflanzen und kleine Dinge, die in großer Zahl (instanziert) verteilt werden.
import * as THREE from 'three';
import { blob, box, cone, cyl, join, part, roof, tube, type Geo } from './geo';
import * as yard from './yard';

export interface PropModel {
  /** Farb- und Formvarianten, zufällig gemischt */
  variants: Geo[];
  /** Vereinfachte Varianten für weit entfernte Stellen */
  far?: Geo[];
  /** Leuchtende Teile (unabhängig vom Licht) */
  glow?: Geo;
  /** Schwankt leicht im Wind */
  sway?: boolean;
  shadow?: boolean;
}

const BARK = 0x7a5538, BARK_DARK = 0x4f3727, WOOD = 0xa97c50, STONE = 0x9aa0a3, SNOW = 0xf6fafd;

function leafTree(dark: number, light: number, detail: number, shape = 0): Geo {
  const trunk = part(tube([[0, -0.2, 0], [0.05, 0.9, 0], [0, 1.9, 0.05]], 0.2, 0.12), BARK_DARK, BARK);
  const c = (r: number, x: number, y: number, z: number) => part(blob(r, x, y, z, detail, 0.16, 0.9), dark, light);
  if (shape === 1) return join(trunk, c(1.0, 0, 2.3, 0), c(0.85, 0.1, 3.2, 0.05), c(0.55, -0.05, 3.95, 0));
  return join(trunk, c(1.15, 0, 2.5, 0), c(0.85, 0.75, 2.35, 0.25), c(0.8, -0.65, 2.45, -0.3), c(0.75, 0.05, 3.2, -0.1), c(0.6, -0.2, 2.2, 0.75));
}
const leafTrees = (pairs: [number, number][]): PropModel => ({
  variants: pairs.flatMap(([a, b]) => [leafTree(a, b, 1, 0), leafTree(a, b, 1, 1)]),
  far: pairs.flatMap(([a, b]) => [leafTree(a, b, 0, 0), leafTree(a, b, 0, 1)]),
  sway: true,
  shadow: true,
});

function pine(dark: number, light: number, tiers: number, sides: number, snow = false): Geo {
  const parts = [part(cyl(0.12, 0.2, 1, 0, -0.2, 0, 6), BARK_DARK, BARK)];
  for (let i = 0; i < tiers; i++) {
    const k = 1 - i / (tiers + 0.6);
    const y = 0.55 + (i * 3.1) / tiers;
    const g = cone(1.25 * k + 0.1, 1.35, 0, y, 0, sides).rotateY(i * 1.3);
    parts.push(part(g, dark, light));
    // Schneehaube: oberer Teil desselben Kegels, minimal größer
    if (snow) parts.push(part(cone((1.25 * k + 0.1) * 0.66 + 0.03, 1.35 * 0.66 + 0.05, 0, y + 1.35 * 0.34 - 0.01, 0, sides).rotateY(i * 1.3), 0xdbe8f1, SNOW));
  }
  return join(parts);
}
const pines = (pairs: [number, number][], snow = false): PropModel => ({
  variants: pairs.flatMap(([a, b]) => [pine(a, b, 4, 9, snow), pine(a, b, 5, 8, snow)]),
  far: pairs.map(([a, b]) => pine(a, b, 3, 6, snow)),
  sway: true,
  shadow: true,
});

function birch(dark: number, light: number, detail: number): Geo {
  const parts = [part(tube([[0, -0.2, 0], [0.04, 1.4, 0], [0.1, 3, 0]], 0.13, 0.07), 0xe9e6dc, 0xf5f3ec)];
  for (const [y, a] of [[0.4, 0.4], [0.9, 2], [1.35, 4], [1.8, 5.2]]) parts.push(part(box(0.14, 0.05, 0.1, Math.cos(a) * 0.06, y, Math.sin(a) * 0.06), 0x3b3b3b));
  for (const [r, x, y, z] of [[0.7, 0.1, 2.6, 0], [0.62, 0.35, 3.2, 0.1], [0.5, -0.1, 3.7, 0], [0.45, -0.4, 2.8, 0.2]])
    parts.push(part(blob(r, x, y, z, detail, 0.18, 1.1), dark, light));
  return join(parts);
}

function bareTree(snow: boolean, [t0, t1, b0, b1] = [0x4a3a30, 0x7d6857, 0x5b483b, snow ? 0xdce6ec : 0x8c7564]): Geo {
  const p = [part(tube([[0, -0.2, 0], [0.05, 1.1, 0], [-0.05, 2.1, 0.05], [0.05, 3.2, 0]], 0.17, 0.04), t0, t1)];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, y = 1.1 + i * 0.28, l = 1.15 - i * 0.12;
    p.push(part(tube([[0, y, 0], [Math.cos(a) * l * 0.6, y + 0.4, Math.sin(a) * l * 0.6], [Math.cos(a) * l, y + 1, Math.sin(a) * l]], 0.06, 0.02, 4), b0, b1));
  }
  return join(p);
}

function palm(lean: number, h: number): Geo {
  const trunk: [number, number, number][] = [];
  for (let i = 0; i <= 6; i++) trunk.push([lean * (i / 6) ** 1.7, -0.2 + ((h + 0.2) * i) / 6, 0]);
  const p = [part(tube(trunk, 0.2, 0.1, 7), 0x8a6844, 0xb8946a)];
  for (let f = 0; f < 9; f++) {
    // Wedel: gebogener, in der Mitte geknickter Streifen
    const a = (f / 9) * Math.PI * 2, L = f % 2 ? 1.9 : 2.2, rise = f % 2 ? 0.55 : 0.25;
    const tri: number[] = [];
    const row = (t: number) => {
      const r = t * L, y = h + rise * Math.sin(t * 2.2) - t * t * (f % 2 ? 0.7 : 1.3), w = 0.34 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) + 0.02;
      const at = (s: number, dy: number) => [lean + Math.cos(a) * r - Math.sin(a) * w * s, y + dy, Math.sin(a) * r + Math.cos(a) * w * s];
      return [at(-1, -0.14), at(0, 0), at(1, -0.14)];
    };
    for (let i = 0; i < 5; i++) {
      const q = row(i / 5), n = row((i + 1) / 5);
      for (const s of [0, 1]) tri.push(...q[s], ...q[s + 1], ...n[s], ...q[s + 1], ...n[s + 1], ...n[s]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    p.push(part(g, 0x3f8f4a, 0x7cc05f));
  }
  for (const [x, z] of [[0.13, 0.1], [-0.12, 0.08], [0, -0.15]]) p.push(part(blob(0.12, lean + x, h - 0.12, z, 0, 0), 0x6b4a2c));
  return join(p);
}

function cactus(arms: number): Geo {
  const p = [part(cyl(0.2, 0.24, 2.5, 0, -0.1, 0, 9), 0x3f7a4a, 0x6aa560), part(blob(0.2, 0, 2.4, 0, 1, 0), 0x6aa560)];
  for (let i = 0; i < arms; i++) {
    const s = i % 2 ? -1 : 1, y = 0.95 + i * 0.4;
    p.push(part(tube([[0, y, 0], [s * 0.55, y + 0.05, 0], [s * 0.62, y + 0.3, 0], [s * 0.62, y + 1, 0]], 0.13, 0.12, 7), 0x47834f, 0x73ad66), part(blob(0.125, s * 0.62, y + 1, 0, 0, 0), 0x73ad66));
  }
  return join(p);
}
const barrel = join(part(blob(0.36, 0, 0.27, 0, 1, 0.04, 0.95), 0x4c8a50, 0x84b46a), [0, 1, 2, 3].map((i) => part(blob(0.07, Math.cos(i * 1.6) * 0.1, 0.62, Math.sin(i * 1.6) * 0.1, 0, 0), 0xf08aa8)));

function bamboo(): Geo {
  const p: Geo[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 0.12 + i * 0.08, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 3 + (i % 3) * 0.7;
    p.push(part(tube([[x, -0.1, z], [x * 1.3, h / 2, z * 1.3], [x * 2, h, z * 2]], 0.055, 0.035, 5), 0x7d9c3c, 0xb5cc64));
    for (let k = 0; k < 4; k++) p.push(part(cone(0.1, 0.75, 0, 0, 0, 3).rotateZ(2 + (k % 2) * 0.4).rotateY(k * 1.7 + i).translate(x * 1.8, h * (0.62 + k * 0.11), z * 1.8), 0x6f9a3a, 0x9fc35a));
  }
  return join(p);
}

const bush = (dark: number, light: number, berries?: number, detail = 1) =>
  join(
    part(blob(0.55, 0, 0.32, 0, detail, 0.15, 0.85), dark, light),
    part(blob(0.4, 0.45, 0.25, 0.12, detail, 0.15, 0.85), dark, light),
    part(blob(0.38, -0.42, 0.22, -0.12, detail, 0.15, 0.85), dark, light),
    berries === undefined ? [] : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => part(blob(0.055, Math.cos(i * 0.85) * 0.5, 0.42 + (i % 3) * 0.12, Math.sin(i * 0.85) * 0.44, 0, 0), berries)),
  );
const bushes = (...v: [dark: number, light: number, berries?: number][]): PropModel => ({ variants: v.map((b) => bush(...b)), far: v.map(([a, b]) => bush(a, b, undefined, 0)), sway: true, shadow: true });

const rock = (a: number, b: number, cap?: number) => [
  join(part(blob(0.5, 0, 0.12, 0, 1, 0.3, 0.65), a, b), cap === undefined ? [] : part(blob(0.4, 0, 0.25, 0, 1, 0.2, 0.5), cap)),
  join(part(blob(0.45, 0.1, 0.2, 0, 0, 0.35, 0.95), a, b), part(blob(0.28, -0.42, 0.08, 0.2, 0, 0.3, 0.7), a, b), cap === undefined ? [] : part(blob(0.33, 0.1, 0.4, 0, 0, 0.2, 0.6), cap)),
];

/** Büschel aus Halmen */
function tuft(dark: number, light: number, h = 0.32, n = 7): Geo {
  const tri: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = 0.03 + (i / n) * 0.12, x = Math.cos(a) * r, z = Math.sin(a) * r, k = h * (0.7 + ((i * 37) % 10) / 20);
    const dx = -Math.sin(a) * 0.028, dz = Math.cos(a) * 0.028;
    tri.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x * 2.4, k, z * 2.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  const out = part(g, dark, light);
  // Normalen nach oben, damit Gras gleichmäßig hell wirkt
  const nrm = out.attributes.normal;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return out;
}
const tufts = (dark: number, light: number, h?: number): PropModel => ({ variants: [tuft(dark, light, h), tuft(dark, light, (h ?? 0.32) * 1.25, 5)], sway: true });

const flower = (petal: number, center: number) => {
  const p: Geo[] = [];
  for (const [x, z, h] of [[0, 0, 0.32], [0.16, 0.07, 0.25], [-0.1, 0.14, 0.28]]) {
    p.push(part(cyl(0.01, 0.014, h, x, 0, z, 4), 0x4f8f45));
    for (let i = 0; i < 5; i++) p.push(part(blob(0.045, x + Math.cos(i * 1.257) * 0.055, h, z + Math.sin(i * 1.257) * 0.055, 0, 0, 0.5), petal));
    p.push(part(blob(0.035, x, h + 0.015, z, 0, 0), center));
  }
  return join(p);
};
const flowers = (...c: number[]): PropModel => ({ variants: c.map((x) => flower(x, x === 0xffd34d ? 0xb9772a : 0xffd34d)), sway: true });

const mushroom = (cap: number, dots: number) =>
  join(
    [[0, 0, 1], [0.2, 0.1, 0.65], [-0.12, 0.18, 0.5]].map(([x, z, s]) =>
      join(part(cyl(0.05 * s, 0.07 * s, 0.22 * s, x, 0, z, 7), 0xf1e8d6), part(blob(0.17 * s, x, 0.23 * s, z, 1, 0, 0.6), cap), [0, 1, 2, 3].map((i) => part(blob(0.028 * s, x + Math.cos(i * 1.7) * 0.1 * s, 0.31 * s, z + Math.sin(i * 1.7) * 0.1 * s, 0, 0), dots))),
    ),
  );

const pumpkin = (r: number, x = 0, z = 0) =>
  join(
    [0, 1, 2, 3, 4, 5, 6].map((i) => part(blob(r * 0.55, x + Math.cos(i * 0.898) * r * 0.5, r * 0.62, z + Math.sin(i * 0.898) * r * 0.5, 1, 0, 1.15), 0xc9591a, 0xf08c2e)),
    part(cyl(r * 0.07, r * 0.12, r * 0.4, x, r * 1.15, z, 5), 0x5d7a35),
  );

const bale = part(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 16).rotateZ(Math.PI / 2).translate(0, 0.6, 0), 0xc69a45, 0xe6c26c);
const logs = join([[-0.3, 0.18], [0.1, 0.18], [0.48, 0.18], [-0.1, 0.5], [0.29, 0.5], [0.1, 0.82]].map(([z, y]) => join(part(new THREE.CylinderGeometry(0.18, 0.18, 1.7, 9).rotateZ(Math.PI / 2).translate(0, y, z), BARK_DARK, BARK), part(new THREE.CylinderGeometry(0.15, 0.15, 1.72, 9).rotateZ(Math.PI / 2).translate(0, y, z), 0xd9b27c))));

const bench = (wood = WOOD, snow = false) =>
  join(
    [-0.65, 0.65].flatMap((x) => [part(box(0.07, 0.42, 0.42, x, 0, 0), 0x39423d), part(box(0.07, 0.5, 0.07, x, 0.42, -0.2), 0x39423d)]),
    [-0.14, 0, 0.14].map((z) => part(box(1.6, 0.05, 0.12, 0, 0.42, z), wood)),
    [0.6, 0.78].map((y) => part(box(1.6, 0.12, 0.05, 0, y, -0.17), wood)),
    snow ? [part(box(1.55, 0.07, 0.38, 0, 0.47, 0), SNOW), part(box(1.6, 0.06, 0.1, 0, 0.9, -0.17), SNOW)] : [],
  );
const fence = join(
  [-1, 0, 1].map((x) => join(part(box(0.1, 0.8, 0.1, x, -0.1, 0), 0xe9e4d8), part(cone(0.085, 0.12, x, 0.7, 0, 4).rotateY(0), 0xf7f3ea))),
  [0.22, 0.5].map((y) => part(box(2.3, 0.09, 0.05, 0, y, 0.05), 0xf2ede1)),
);
const lampPost = join(part(cyl(0.035, 0.05, 1.5, 0, 0, 0, 7), 0x27302b), part(cyl(0.12, 0.14, 0.12, 0, 0, 0, 7), 0x27302b), part(cone(0.19, 0.16, 0, 1.83, 0, 6), 0x27302b), part(cyl(0.13, 0.09, 0.06, 0, 1.48, 0, 6), 0x27302b));
const lampGlow = part(cyl(0.13, 0.09, 0.28, 0, 1.55, 0, 6), 0xffd98a, 0xfff0c0);

const snowman = join(
  part(blob(0.46, 0, 0.36, 0, 2, 0), 0xdce9f2, SNOW),
  part(blob(0.33, 0, 0.98, 0, 2, 0), 0xe6f0f6, SNOW),
  part(blob(0.23, 0, 1.44, 0, 2, 0), 0xeef5fa, SNOW),
  part(new THREE.ConeGeometry(0.045, 0.3, 7).rotateX(Math.PI / 2).translate(0, 1.44, 0.34), 0xf08a24),
  [[-0.08, 1.52, 0.205], [0.08, 1.52, 0.205], [0, 0.88, 0.325], [0, 1.05, 0.325]].map(([x, y, z]) => part(blob(0.03, x, y, z, 0, 0), 0x22282b)),
  part(cyl(0.25, 0.25, 0.04, 0, 1.62, 0, 14), 0x22282b),
  part(cyl(0.16, 0.17, 0.26, 0, 1.65, 0, 14), 0x22282b),
  part(cyl(0.175, 0.175, 0.06, 0, 1.67, 0, 14), 0xc8413b),
  part(new THREE.TorusGeometry(0.2, 0.055, 6, 14).rotateX(Math.PI / 2).translate(0, 1.24, 0), 0xc8413b),
  part(box(0.1, 0.36, 0.05, 0.12, 0.88, 0.27), 0xc8413b),
  part(tube([[0.28, 1.02, 0], [0.6, 1.25, 0.05], [0.72, 1.42, 0.05]], 0.022, 0.012, 4), BARK_DARK),
  part(tube([[-0.28, 1.02, 0], [-0.6, 1.2, 0.05], [-0.74, 1.15, 0.1]], 0.022, 0.012, 4), BARK_DARK),
);

const umbrella = (a: number, b: number) => {
  const p = [part(tube([[0, 0, 0], [0.12, 2.1, 0]], 0.035, 0.035, 6), 0xf4efe4)];
  for (let i = 0; i < 10; i++) {
    const g = new THREE.ConeGeometry(1.15, 0.5, 2, 1, true, (i / 10) * Math.PI * 2, Math.PI / 5).translate(0.12, 2.05, 0);
    p.push(part(g, i % 2 ? a : b));
  }
  // Handtuch und Ball
  p.push(part(box(0.75, 0.03, 1.5, 0.75, 0.02, 0.2), a), part(box(0.77, 0.035, 0.2, 0.75, 0.02, 0.6), b), part(box(0.77, 0.035, 0.2, 0.75, 0.02, -0.2), b));
  p.push(part(blob(0.17, -0.65, 0.17, 0.5, 2, 0), b, a));
  return join(p);
};
const surfboards = join([[-0.35, 0xe05a4e, -0.12], [0.1, 0x3aa6b9, 0.05], [0.5, 0xf3c14b, 0.16]].map(([x, c, tilt]) => join(part(blob(1, 0, 0, 0, 2, 0).scale(0.24, 0.95, 0.045).rotateZ(-tilt).translate(x, 0.85, 0), c), part(blob(1, 0, 0, 0, 2, 0).scale(0.05, 0.9, 0.05).rotateZ(-tilt).translate(x, 0.85, 0), 0xfaf6ec))));
const torch = join(part(tube([[0, -0.1, 0], [0.03, 1.3, 0]], 0.04, 0.05, 6), 0x8d6a41, 0xb58d5a), part(cyl(0.11, 0.06, 0.2, 0.03, 1.25, 0, 8), 0x5d4327));
const torchGlow = join(part(cone(0.085, 0.3, 0.03, 1.42, 0, 6), 0xff8a2b, 0xffe28a), part(cone(0.05, 0.2, 0.03, 1.44, 0, 6), 0xfff3b8));
const starfish = join([0, 1, 2, 3, 4].map((i) => part(new THREE.ConeGeometry(0.06, 0.22, 4).rotateX(Math.PI / 2).translate(0, 0.03, 0.1).rotateY(i * 1.257), 0xe57a55)));
const shell = part(blob(0.12, 0, 0.05, 0, 1, 0.1, 0.55), 0xf3cfc0, 0xfff2ea);

const skull = join(
  part(blob(0.2, 0, 0.2, 0, 1, 0.05, 0.85), 0xe5dcc6, 0xf7f1e2),
  part(box(0.2, 0.14, 0.32, 0, 0.05, 0.2), 0xe9e0cb),
  [-1, 1].map((s) => join(part(tube([[s * 0.16, 0.28, 0], [s * 0.42, 0.34, 0], [s * 0.5, 0.58, 0]], 0.05, 0.015, 5), 0xcdbf9f), part(blob(0.045, s * 0.1, 0.22, 0.17, 0, 0), 0x3a2f28))),
);
const signPost = join(part(box(0.09, 1.25, 0.09, 0, -0.1, 0), BARK), part(box(0.85, 0.2, 0.05, 0.12, 0.88, 0.06, 0.08), WOOD), part(box(0.7, 0.18, 0.05, -0.12, 0.6, 0.06, -0.1), 0xc79a68));
const wheel = join(part(new THREE.TorusGeometry(0.5, 0.05, 6, 18).translate(0, 0.45, 0).rotateX(-0.2), BARK), [0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(0.95, 0.05, 0.05).rotateZ((i * Math.PI) / 4).translate(0, 0.45, 0).rotateX(-0.2), WOOD)));

const stoneLantern = (glowOnly: boolean): Geo =>
  glowOnly
    ? part(box(0.2, 0.18, 0.2, 0, 0.8, 0), 0xffdf9b)
    : join(
        part(cyl(0.26, 0.3, 0.14, 0, 0, 0, 6), 0x7f8684, STONE),
        part(cyl(0.1, 0.13, 0.55, 0, 0.14, 0, 6), 0x7f8684, STONE),
        part(cyl(0.24, 0.16, 0.12, 0, 0.67, 0, 6), STONE),
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(box(0.05, 0.2, 0.05, x * 0.12, 0.79, z * 0.12), STONE)),
        part(cone(0.36, 0.22, 0, 0.98, 0, 6), 0x6f7674, STONE),
        part(blob(0.06, 0, 1.23, 0, 0, 0), STONE),
      );
const redLantern = join(part(box(0.07, 1.8, 0.07, 0, -0.1, 0), 0x3a2c26), part(box(0.7, 0.06, 0.06, 0.26, 1.6, 0), 0x3a2c26), part(cyl(0.09, 0.09, 0.04, 0.5, 1.5, 0, 8), 0x2b2320), part(cyl(0.09, 0.09, 0.04, 0.5, 1.12, 0, 8), 0x2b2320));
const redLanternGlow = part(blob(0.2, 0.5, 1.33, 0, 1, 0, 1), 0xe0442f, 0xff8a55);

const crystal = join([[0, 0, 0.9, 0], [0.2, 0.05, 0.6, -0.35], [-0.18, 0.08, 0.5, 0.35], [0.03, 0.2, 0.42, 0.1]].map(([x, z, h, t]) => part(join(cyl(0.11, 0.09, h * 0.75, 0, 0, 0, 6).toNonIndexed(), cone(0.11, h * 0.25, 0, h * 0.75, 0, 6).toNonIndexed()).rotateZ(t).translate(x, 0, z), 0x4b7bd6, 0xa7f0ff)));
const glowCaps = (a: number, b: number) => join([[0, 0, 1], [0.24, 0.12, 0.7], [-0.17, 0.2, 0.55]].map(([x, z, s]) => part(blob(0.2 * s, x, 0.42 * s, z, 1, 0, 0.55), a, b)));
const glowStems = join([[0, 0, 1], [0.24, 0.12, 0.7], [-0.17, 0.2, 0.55]].map(([x, z, s]) => part(cyl(0.045 * s, 0.07 * s, 0.4 * s, x, 0, z, 6), 0x9fb6c9)));
const presents = join([[0, 0, 0.34, 0xc8413b, 0xf4e7c4], [0.38, 0.1, 0.26, 0x2f7d56, 0xf4e7c4], [-0.3, 0.2, 0.22, 0x3b6fb0, 0xe9c35a]].map(([x, z, s, c, r]) => join(part(box(s, s * 0.85, s, x, 0, z), c), part(box(s * 1.02, s * 0.87, s * 0.18, x, 0, z), r), part(box(s * 0.18, s * 0.87, s * 1.02, x, 0, z), r), part(blob(s * 0.16, x, s * 0.92, z, 0, 0), r))));
const beehive = join(part(box(0.09, 0.5, 0.09, -0.2, -0.1, 0), BARK), part(box(0.09, 0.5, 0.09, 0.2, -0.1, 0), BARK), part(box(0.62, 0.3, 0.5, 0, 0.38, 0), 0xe8c25a), part(box(0.62, 0.28, 0.5, 0, 0.69, 0), 0xf4ead0), part(box(0.3, 0.04, 0.03, 0, 0.46, 0.25), 0x3a2f28), part(roof(0.78, 0.2, 0.62, 0.97), 0x5f7f8e));

// ---------- Vulkan ----------
const ASH = 0x2b272c, ASH_LIGHT = 0x5d5459;
/** Sechseckige Basaltsäulen, zur Mitte hin höher */
const basalt = (n: number, h: number, seed: number) =>
  join(
    Array.from({ length: n }, (_, i) => {
      const a = i * 2.4 + seed, r = 0.3 * Math.sqrt(i), k = h * (1 - i / (n * 1.25)) * (0.82 + ((i * 7 + seed) % 5) * 0.08);
      return [part(cyl(0.27, 0.29, k, Math.cos(a) * r * 1.6, -0.2, Math.sin(a) * r * 1.6, 6), ASH, ASH_LIGHT), part(cyl(0.25, 0.27, 0.05, Math.cos(a) * r * 1.6, k - 0.2, Math.sin(a) * r * 1.6, 6), 0x7a6f72)];
    }).flat(),
  );
/** Dunkle Schollen, dazwischen leuchtet der Kern */
const lavaRock = join([0, 1, 2, 3, 4, 5, 6].map((i) => { const a = i * 0.898; return part(blob(0.23, Math.cos(a) * 0.36, 0.14 + (i % 2) * 0.1, Math.sin(a) * 0.36, 0, 0.3, 0.95), ASH, ASH_LIGHT); }), part(blob(0.24, 0.02, 0.4, 0, 0, 0.3, 0.7), ASH, 0x6a5e62));
const lavaCore = part(blob(0.43, 0, 0.14, 0, 1, 0.08, 0.8), 0xff3d0c, 0xff8a24);
const obsidian = join([[0, 0, 1.5, 0.05], [0.24, 0.08, 0.95, -0.4], [-0.22, 0.1, 0.8, 0.42], [0.06, -0.22, 0.65, -0.15]].map(([x, z, h, t]) => part(new THREE.ConeGeometry(0.2, h, 5).rotateY(x * 9).translate(0, h / 2 - 0.1, 0).rotateZ(t).translate(x, 0, z), 0x1b1822, 0x6b5f86)));
const flame = (x: number, y: number, z: number, s: number) => join(part(cone(0.15 * s, 0.55 * s, x, y, z, 6), 0xff5a1c, 0xffc24a), part(cone(0.09 * s, 0.38 * s, x + 0.1 * s, y, z + 0.05 * s, 5), 0xff8a2a, 0xffe08a), part(cone(0.08 * s, 0.34 * s, x - 0.1 * s, y, z - 0.03 * s, 5), 0xff7a22, 0xffd46a));
const brazier = join([0, 1, 2].map((i) => part(tube([[Math.cos(i * 2.094) * 0.3, -0.05, Math.sin(i * 2.094) * 0.3], [Math.cos(i * 2.094) * 0.07, 0.6, Math.sin(i * 2.094) * 0.07], [Math.cos(i * 2.094) * 0.24, 1.0, Math.sin(i * 2.094) * 0.24]], 0.03, 0.03, 5), 0x26252a, 0x4a474d)), part(cyl(0.34, 0.16, 0.22, 0, 0.82, 0, 9), 0x2b2a30, 0x55525a), part(new THREE.TorusGeometry(0.34, 0.03, 5, 12).rotateX(Math.PI / 2).translate(0, 1.04, 0), 0x8a5a34));
const mineCart = join(
  part(new THREE.CylinderGeometry(0.72, 0.5, 0.62, 4).rotateY(Math.PI / 4).scale(1.1, 1, 0.8).translate(0, 0.62, 0), 0x5a3f34, 0x7d5a45),
  part(new THREE.TorusGeometry(0.72, 0.035, 4, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).scale(1.1, 1, 0.8).translate(0, 0.94, 0), 0x3a393f),
  [[-0.32, 0.3], [0.32, 0.3], [-0.32, -0.3], [0.32, -0.3]].map(([x, z]) => part(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 10).rotateX(Math.PI / 2).translate(x, 0.17, z), 0x3a393f)),
  [-0.3, 0.3].map((z) => part(box(2.2, 0.05, 0.05, 0, 0, z), 0x6a666c)),
  [-0.8, -0.3, 0.2, 0.7].map((x) => part(box(0.14, 0.04, 0.95, x, -0.02, 0), 0x4a352b)),
  [[-0.25, 0.1], [0.2, -0.1], [0.05, 0.18]].map(([x, z]) => part(blob(0.22, x, 0.92, z, 0, 0.3), ASH, ASH_LIGHT)),
);
const cartGlow = join([[0.32, 0.12], [-0.05, -0.15], [-0.36, -0.08]].map(([x, z]) => part(blob(0.15, x, 0.97, z, 0, 0.3), 0xff5a1c, 0xffb33a)));

// ---------- Korallenriff ----------
/** Seetang: gewellte Bänder an einem Stiel */
function kelp(h: number, n: number, dark: number, light: number): Geo {
  const p: Geo[] = [];
  for (let s = 0; s < n; s++) {
    const a = s * 2.4, bx = Math.cos(a) * 0.22, bz = Math.sin(a) * 0.22, k = h * (1 - s * 0.13);
    const at = (t: number): [number, number, number] => [bx * (1 + t) + Math.sin(t * 5 + s * 2) * 0.16, t * k - 0.1, bz * (1 + t) + Math.cos(t * 4 + s) * 0.16];
    p.push(part(tube([at(0), at(0.25), at(0.5), at(0.75), at(1)], 0.045, 0.02, 4), dark, light));
    const tri: number[] = [];
    const m = Math.round(k * 3.4);
    for (let i = 1; i <= m; i++) {
      const [x, y, z] = at(i / m), d = i * 2.3 + s, L = 1.05 * (1 - (i / m) * 0.45), cx = Math.cos(d), cz = Math.sin(d);
      const q = (l: number, w: number, dy: number) => [x + cx * l * L - cz * w, y + dy, z + cz * l * L + cx * w];
      tri.push(...q(0, 0, 0), ...q(0.45, 0.17, 0.22), ...q(0.45, -0.17, 0.22), ...q(0.45, 0.17, 0.22), ...q(1, 0, 0.12), ...q(0.45, -0.17, 0.22));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    p.push(part(g, dark, light));
  }
  return join(p);
}
/** Geweihkoralle: verzweigte Äste mit hellen Spitzen */
function staghorn(dark: number, light: number, n: number, depth: number): Geo {
  const p: Geo[] = [part(blob(0.34, 0, 0.02, 0, 0, 0.2, 0.6), dark)];
  const grow = (x: number, y: number, z: number, a: number, tilt: number, len: number, r: number, d: number) => {
    const X = x + Math.cos(a) * Math.sin(tilt) * len, Y = y + Math.cos(tilt) * len, Z = z + Math.sin(a) * Math.sin(tilt) * len;
    p.push(part(tube([[x, y, z], [X, Y, Z]], r, r * 0.72, 5), dark, light));
    if (d === 0) p.push(part(blob(r * 0.95, X, Y, Z, 0, 0), light));
    else for (const s of [-1, 1]) grow(X, Y, Z, a + s * 0.75, tilt * 0.7 + 0.12 * s + 0.1, len * 0.74, r * 0.74, d - 1);
  };
  for (let i = 0; i < n; i++) grow(Math.cos(i * 2.4) * 0.12, 0, Math.sin(i * 2.4) * 0.12, i * 2.4, i === 0 ? 0.12 : 0.62, 0.72, 0.12, depth);
  return join(p);
}
const tableCoral = (dark: number, light: number, n = 11): Geo =>
  join([[0, 0, 0.95, 1.15], [0.5, 0.35, 0.55, 0.7], [-0.45, 0.4, 1.35, 0.62]].map(([x, z, h, r]) => [part(cyl(0.13, 0.22, h, x, -0.1, z, 5), dark), part(cyl(r, r * 0.3, 0.24, x, h - 0.12, z, n), dark, light), part(cyl(r * 0.94, r, 0.05, x, h + 0.12, z, n), light)]).flat());
const tubeSponge = (dark: number, light: number, inner: number, n = 8): Geo =>
  join([[0, 0, 1.5, 0], [0.3, 0.12, 1.05, -0.2], [-0.27, 0.12, 1.2, 0.18], [0.06, -0.3, 0.8, 0.05], [0.02, 0.34, 0.6, 0]].map(([x, z, h, t]) => [part(new THREE.CylinderGeometry(0.19, 0.13, h, n).translate(0, h / 2 - 0.1, 0).rotateZ(t).translate(x, 0, z), dark, light), part(new THREE.CylinderGeometry(0.13, 0.13, 0.03, n).translate(0, h - 0.1, 0).rotateZ(t).translate(x, 0, z), inner)]).flat());
/** Fächerkoralle: flaches Geäst mit Rand */
const fanCoral = (dark: number, light: number) => {
  const p: Geo[] = [part(cyl(0.05, 0.09, 0.25, 0, -0.05, 0, 5), dark)];
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + (i / 8) * 2.44, L = 0.85 + Math.sin(i * 1.9) * 0.12;
    p.push(part(tube([[0, 0.15, 0], [Math.cos(a) * L * 0.5, 0.15 + Math.sin(a) * L * 0.5, 0.03], [Math.cos(a) * L, 0.15 + Math.sin(a) * L, 0]], 0.03, 0.016, 4), dark, light));
  }
  for (const r of [0.4, 0.62, 0.82]) p.push(part(new THREE.TorusGeometry(r, 0.014, 3, 12, 2.44).rotateZ(0.35).translate(0, 0.15, 0), light));
  return join(p);
};
/** Von weitem genügt eine Scheibe mit Zacken */
const fanFar = (dark: number, light: number): Geo => part(new THREE.CircleGeometry(0.95, 9, 0.35, 2.44).translate(0, 0.1, 0), dark, light);
const brainCoral = (dark: number, light: number): Geo =>
  join(part(blob(0.45, 0, 0.12, 0, 1, 0.05, 0.8), dark, light), [0, 1, 2, 3, 4].map((i) => part(new THREE.TorusGeometry(0.43 * Math.cos(-0.6 + i * 0.3), 0.024, 3, 8, Math.PI).scale(1, 0.84, 1).translate(0, 0.13, 0.45 * Math.sin(-0.6 + i * 0.3)), light)));
const anemone = (body: number, dark: number, tip: number, n = 11): Geo =>
  join(part(cyl(0.2, 0.24, 0.22, 0, -0.04, 0, 9), body), Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = 0.05 + (i / n) * 0.15; return part(tube([[Math.cos(a) * r, 0.15, Math.sin(a) * r], [Math.cos(a) * r * 1.7, 0.34, Math.sin(a) * r * 1.7], [Math.cos(a) * r * 2.3, 0.46 - r * 0.4, Math.sin(a) * r * 2.3]], 0.028, 0.034, 4), dark, tip); }));
const seaStar = (c: number, dots: number) => join([0, 1, 2, 3, 4].map((i) => join(part(new THREE.ConeGeometry(0.085, 0.3, 5).scale(1, 1, 0.5).rotateX(Math.PI / 2).translate(0, 0.035, 0.14).rotateY(i * 1.257), c), part(blob(0.018, Math.sin(i * 1.257) * 0.1, 0.075, Math.cos(i * 1.257) * 0.1, 0, 0), dots))));
/** Riesenmuschel, halb offen, mit Perle */
const clam = join(
  part(blob(0.5, 0, 0.12, 0, 1, 0.04, 0.42), 0x9a86b8, 0xd8c8ea),
  part(blob(0.4, 0, 0.24, 0.03, 1, 0, 0.3), 0xf59ab0, 0xffd0d8),
  part(blob(0.5, 0, 0, 0, 1, 0.04, 0.3).translate(0, 0, 0.42).rotateX(-0.95).translate(0, 0.22, -0.4), 0x9a86b8, 0xe6daf2),
  [-2, -1, 0, 1, 2].map((i) => part(tube([[i * 0.08, 0.3, -0.42], [i * 0.15, 0.72, -0.36], [i * 0.19, 1.0, -0.02]], 0.045, 0.06, 5), 0xb7a3d2, 0xf0e6f8)),
);
const pearl = part(blob(0.13, 0, 0.42, 0.1, 1, 0), 0xfff0e4, 0xffffff);
const chest = join(
  part(box(0.95, 0.45, 0.6, 0, -0.03, 0), 0x6b4226, 0x8d5c36),
  part(new THREE.CylinderGeometry(0.3, 0.3, 0.95, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-1.1).translate(0, 0.52, -0.32), 0x7a4c2b, 0xa06c42),
  [-0.36, 0, 0.36].map((x) => part(box(0.08, 0.47, 0.63, x, -0.03, 0), 0xc79a3c)),
  part(blob(0.4, 0, 0.36, 0.02, 1, 0.12, 0.4).scale(1.05, 1, 0.66), 0xe0a52e, 0xffd95a),
  [[0.6, 0.35], [0.45, 0.5], [-0.55, 0.42], [0.1, 0.52]].map(([x, z]) => part(cyl(0.06, 0.06, 0.025, x, 0.02, z, 8), 0xf0b93c)),
  part(blob(0.07, 0.2, 0.52, 0.1, 0, 0), 0xe0425a),
  part(blob(0.07, -0.18, 0.53, 0.06, 0, 0), 0x3fc0a8),
);
const amphora = join(
  [[0, 0, 0, 1], [0.6, 0.15, 1.35, 0.85]].map(([x, z, tilt, s]) =>
    join(
      part(new THREE.LatheGeometry([[0.02, 0], [0.12, 0.03], [0.27, 0.42], [0.25, 0.62], [0.1, 0.82], [0.09, 0.95], [0.15, 1.02]].map(([r, y]) => new THREE.Vector2(r, y)), 10), 0xb0613c, 0xd98f60),
      part(new THREE.CylinderGeometry(0.275, 0.275, 0.05, 10).translate(0, 0.5, 0), 0xf2dcc0),
      [-1, 1].map((k) => part(tube([[k * 0.1, 0.92, 0], [k * 0.25, 0.86, 0], [k * 0.25, 0.64, 0]], 0.025, 0.025, 4), 0xb0613c)),
    ).scale(s, s, s).rotateZ(-tilt).translate(x, tilt ? 0.18 : -0.05, z),
  ),
);
const anchor = join(
  part(tube([[0, 0, 0], [0, 1.5, 0]], 0.06, 0.05, 6), 0x4a5a60, 0x7d9094),
  part(new THREE.TorusGeometry(0.6, 0.06, 5, 12, Math.PI).rotateZ(Math.PI).translate(0, 0.62, 0), 0x4a5a60, 0x7d9094),
  [-1, 1].map((s) => part(new THREE.ConeGeometry(0.14, 0.3, 4).rotateZ(s * 0.35).translate(s * 0.6, 0.72, 0), 0x5b6c72)),
  part(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 6).rotateZ(Math.PI / 2).translate(0, 1.3, 0), 0x6e8085),
  part(new THREE.TorusGeometry(0.13, 0.03, 5, 10).translate(0, 1.62, 0), 0x6e8085),
).rotateZ(0.32).rotateX(-0.2).translate(0, -0.12, 0);
/** Fisch, schwimmt nach +z */
const fish = (body: number, belly: number, stripe: number) => {
  const flat = (s: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(s.map(([x, y]) => new THREE.Vector2(x, y)))).rotateY(-Math.PI / 2);
  return join(
    part(blob(0.2, 0, 0, 0, 1, 0).scale(0.42, 0.85, 1.25), belly, body),
    part(new THREE.CylinderGeometry(0.168, 0.168, 0.05, 10).rotateX(Math.PI / 2).scale(0.46, 1, 1).translate(0, 0, 0.05), stripe),
    part(flat([[-0.2, 0], [-0.42, 0.17], [-0.37, 0], [-0.42, -0.17]]), stripe),
    part(flat([[0.08, 0.13], [-0.14, 0.29], [-0.17, 0.09]]), stripe),
    [-1, 1].map((s) => part(blob(0.025, s * 0.065, 0.04, 0.17, 0, 0), 0x1b2024)),
  );
};
const jelly = (c: number, d: number) => join(part(new THREE.SphereGeometry(0.36, 10, 5, 0, Math.PI * 2, 0, 1.7).scale(1, 0.85, 1), c, d), part(cyl(0.12, 0.05, 0.25, 0, -0.22, 0, 6), d), Array.from({ length: 7 }, (_, i) => { const a = i * 0.898, x = Math.cos(a) * 0.25, z = Math.sin(a) * 0.25; return part(tube([[x, 0, z], [x * 0.8, -0.4, z * 1.1], [x * 1.1, -0.8, z * 0.8], [x * 0.8, -1.15, z]], 0.02, 0.008, 3), c, d); }));
const turtle = join(
  part(blob(0.5, 0, 0.05, 0, 1, 0.02, 0.45).scale(0.9, 1, 1.1), 0x4a7a4a, 0x86a85a),
  part(blob(0.46, 0, -0.03, 0, 1, 0, 0.3).scale(0.9, 1, 1.1), 0xe6d9a6),
  part(blob(0.16, 0, 0.05, 0.66, 1, 0, 0.85), 0x7fa86a, 0xa9c98a),
  [-1, 1].flatMap((s) => [part(blob(0.3, 0, 0, 0, 1, 0).scale(1.3, 0.14, 0.5).rotateY(s * 0.6).translate(s * 0.62, 0, 0.28), 0x7fa86a), part(blob(0.18, 0, 0, 0, 0, 0).scale(1, 0.16, 0.7).rotateY(s * -0.7).translate(s * 0.4, 0, -0.5), 0x7fa86a), part(blob(0.028, s * 0.12, 0.1, 0.74, 0, 0), 0x1b2024)]),
);

// Bäume, Büsche und Kleines pro Name. Wird erst gebaut, wenn eine Landschaft es braucht.
const DEFS = {
  oak: () => leafTrees([[0x2f7a45, 0x7cc36a], [0x3c8a4c, 0x9bd07a], [0x2a6e4a, 0x62b06c]]),
  pine: () => pines([[0x1f5a43, 0x3f8a5c], [0x184a3a, 0x33755a]]),
  birch: () => ({ variants: [birch(0x6aa84f, 0xb7dc7c, 1)], far: [birch(0x6aa84f, 0xb7dc7c, 0)], sway: true, shadow: true }),
  autumnOak: () => leafTrees([[0xb5421e, 0xf08a35], [0xc9791c, 0xf7c548], [0x9a2f22, 0xdc5a35], [0x8a7a2a, 0xc9b04a]]),
  autumnBirch: () => ({ variants: [birch(0xd69a1f, 0xffdc62, 1)], far: [birch(0xd69a1f, 0xffdc62, 0)], sway: true, shadow: true }),
  autumnPine: () => pines([[0x2c5540, 0x557a4c]]),
  snowPine: () => pines([[0x1f4f45, 0x3b7565], [0x274f50, 0x457a72]], true),
  bareTree: () => ({ variants: [bareTree(true)], shadow: true }),
  palm: () => ({ variants: [palm(0.9, 4), palm(-0.6, 3.3), palm(0.3, 4.6)], sway: true, shadow: true }),
  cactus: () => ({ variants: [cactus(1), cactus(2), cactus(3)], shadow: true }),
  barrel: () => ({ variants: [barrel], shadow: true }),
  deadTree: () => ({ variants: [bareTree(false)], shadow: true }),
  cherry: () => leafTrees([[0xe48bab, 0xffd3e0], [0xd9749c, 0xffbdd2], [0xf0b2c6, 0xfff0f4]]),
  bamboo: () => ({ variants: [bamboo()], sway: true, shadow: true }),
  nightPine: () => pines([[0x16394a, 0x2f6a70], [0x1b3350, 0x3a5f80]]),
  nightOak: () => leafTrees([[0x243f6b, 0x4f7fa5], [0x3a3470, 0x7a68b0]]),

  bush: () => bushes([0x2f7a45, 0x74b95f], [0x3a8450, 0x8cc76c], [0x2f7a45, 0x68ad5b, 0xe8edf5]),
  autumnBush: () => bushes([0xa8501f, 0xe39a3f], [0x7d7a2c, 0xb9ac4e, 0xc93a2c]),
  snowBush: () => bushes([0x3f6f62, SNOW], [0x3f6f62, 0xe8f1f6, 0xd0342c]),
  fern: () => ({ variants: [tuft(0x2f8a4a, 0x79c75c, 0.95, 15)], sway: true }),
  dryBush: () => ({ variants: [tuft(0x9a7a44, 0xd4b471, 0.6, 15)], sway: true }),
  azalea: () => bushes([0x3a7a4a, 0x7ab567, 0xf27aa6], [0xc75886, 0xf6a9c6]),
  nightBush: () => bushes([0x1f3f58, 0x3f7a86], [0x2b3568, 0x5a68a5]),

  rock: () => ({ variants: rock(0x80868a, 0xb9bfc0), shadow: true }),
  mossRock: () => ({ variants: rock(0x757c74, 0xa9b0a4, 0x6f9a55), shadow: true }),
  snowRock: () => ({ variants: rock(0x6f7b86, 0xa5b0b9, SNOW), shadow: true }),
  redRock: () => ({ variants: rock(0xa8542f, 0xe0935c), shadow: true }),
  beachRock: () => ({ variants: rock(0x9d9482, 0xd9d0bb), shadow: true }),
  nightRock: () => ({ variants: rock(0x3a4a68, 0x6a7fa0), shadow: true }),

  grass: () => tufts(0x5a9147, 0x9cc96a),
  autumnGrass: () => tufts(0x97803a, 0xd6b95c),
  frostGrass: () => tufts(0x9fb5b8, 0xf0f6f8, 0.24),
  beachGrass: () => tufts(0x9aa85a, 0xd3d48a, 0.5),
  desertGrass: () => tufts(0xb08d4a, 0xe3c983, 0.34),
  zenGrass: () => tufts(0x5f9a50, 0xa9d17c, 0.26),
  nightGrass: () => tufts(0x24506a, 0x4f9a94),

  flowers: () => flowers(0xffffff, 0xffd34d, 0xe9606b, 0xa98be0, 0xf59cc0),
  tulips: () => flowers(0xf27aa6, 0xffffff, 0xffc2d6),
  hibiscus: () => flowers(0xf0506a, 0xffd34d, 0xff9a5a),
  mushroom: () => ({ variants: [mushroom(0xc8372d, 0xfff6e8), mushroom(0xa9703c, 0xc99663)] }),
  leaves: () => ({ variants: [0xd9722b, 0xe8b23a, 0xb33f24].map((c) => join([0, 1, 2, 3, 4, 5, 6].map((i) => part(new THREE.CircleGeometry(0.09, 5).rotateX(-1.4 - (i % 3) * 0.1).rotateY(i * 2).translate(Math.cos(i * 2.4) * 0.1 * i, 0.035 + i * 0.004, Math.sin(i * 2.4) * 0.1 * i), c)))) }),
  starfish: () => ({ variants: [starfish, shell] }),
  glowshroom: () => ({ variants: [glowStems], glow: glowCaps(0x2fb9c9, 0x9ff5e9) }),
  crystal: () => ({ variants: [part(blob(0.22, 0, 0.02, 0, 0, 0.2, 0.5), 0x3a4a68)], glow: crystal }),

  bench: () => ({ variants: [bench()], shadow: true }),
  snowBench: () => ({ variants: [bench(WOOD, true)], shadow: true }),
  fence: () => ({ variants: [fence], shadow: true }),
  lamp: () => ({ variants: [lampPost], glow: lampGlow, shadow: true }),
  bale: () => ({ variants: [bale], shadow: true }),
  logs: () => ({ variants: [logs], shadow: true }),
  pumpkins: () => ({ variants: [join(pumpkin(0.4), pumpkin(0.26, 0.6, 0.15), pumpkin(0.2, -0.45, 0.3)), pumpkin(0.45)], shadow: true }),
  snowman: () => ({ variants: [snowman], shadow: true }),
  presents: () => ({ variants: [presents], shadow: true }),
  umbrella: () => ({ variants: [umbrella(0xe0564a, 0xfaf6ec), umbrella(0x2f9db0, 0xfaf6ec), umbrella(0xf0b63c, 0xfaf6ec)], shadow: true }),
  surfboards: () => ({ variants: [surfboards], shadow: true }),
  torch: () => ({ variants: [torch], glow: torchGlow, shadow: true }),
  skull: () => ({ variants: [skull], shadow: true }),
  sign: () => ({ variants: [signPost], shadow: true }),
  wheel: () => ({ variants: [wheel], shadow: true }),
  stoneLantern: () => ({ variants: [stoneLantern(false)], glow: stoneLantern(true), shadow: true }),
  redLantern: () => ({ variants: [redLantern], glow: redLanternGlow, shadow: true }),
  basalt: () => ({ variants: [basalt(8, 3.4, 0), basalt(6, 2.4, 2), basalt(10, 4.3, 4)], shadow: true }),
  charTree: () => ({ variants: [bareTree(false, [0x1c181b, 0x3a3135, 0x231e21, 0x4d3c3a])], shadow: true }),
  emberTree: () => leafTrees([[0x4a1220, 0xb8282a], [0x5e1a1c, 0xd84a26]]),
  blackRock: () => ({ variants: rock(ASH, 0x6a5f63), shadow: true }),
  lavaRock: () => ({ variants: [lavaRock], glow: lavaCore, shadow: true }),
  emberBush: () => ({ variants: [tuft(0x5a1f1a, 0xe8652a, 0.62, 15), tuft(0x4a1a22, 0xc43a2a, 0.55, 13)], sway: true }),
  obsidian: () => ({ variants: [obsidian], shadow: true }),
  ashGrass: () => tufts(0x4a3a3a, 0xa86a4a, 0.28),
  fireLily: () => flowers(0xff6a2a, 0xffa03a, 0xe83a3a),
  brazier: () => ({ variants: [brazier], glow: flame(0, 1.02, 0, 1.25), shadow: true }),
  mineCart: () => ({ variants: [mineCart], glow: cartGlow, shadow: true }),

  kelp: () => ({ variants: [kelp(4.6, 3, 0x3a7a3f, 0xa8c24a), kelp(3.4, 3, 0x2f7a5a, 0x7fc77a), kelp(5.6, 2, 0x5a7a2f, 0xc2c050)], far: [kelp(4.4, 1, 0x3a7a3f, 0xa8c24a)], sway: true, shadow: true }),
  staghorn: () => ({ variants: [staghorn(0xe0566f, 0xffc0c4, 5, 2), staghorn(0xf08a30, 0xffe0a0, 4, 2), staghorn(0x7a5ad0, 0xd9c4ff, 5, 2)], far: [staghorn(0xe0566f, 0xffc0c4, 2, 1), staghorn(0xf08a30, 0xffe0a0, 2, 1), staghorn(0x7a5ad0, 0xd9c4ff, 2, 1)], shadow: true }),
  tableCoral: () => ({ variants: [tableCoral(0x2f8f9a, 0x8fe0d4), tableCoral(0xb8487f, 0xf5a8c8), tableCoral(0xc98a35, 0xf5d488)], far: [tableCoral(0x2f8f9a, 0x8fe0d4, 6), tableCoral(0xb8487f, 0xf5a8c8, 6), tableCoral(0xc98a35, 0xf5d488, 6)], shadow: true }),
  tubeSponge: () => ({ variants: [tubeSponge(0xd8a01f, 0xffdc55, 0x8a5a14), tubeSponge(0x8a3f9f, 0xd58ae0, 0x4a1f5a), tubeSponge(0xd8503f, 0xff9a7a, 0x7a241c)], far: [tubeSponge(0xd8a01f, 0xffdc55, 0x8a5a14, 5), tubeSponge(0x8a3f9f, 0xd58ae0, 0x4a1f5a, 5)], shadow: true }),
  fanCoral: () => ({ variants: [fanCoral(0x9a2f7a, 0xf07ac0), fanCoral(0xc9402f, 0xff9060), fanCoral(0x5a3fae, 0xa98cf0)], far: [fanFar(0x9a2f7a, 0xf07ac0), fanFar(0xc9402f, 0xff9060), fanFar(0x5a3fae, 0xa98cf0)], sway: true, shadow: true }),
  brainCoral: () => ({ variants: [brainCoral(0x4a9a6a, 0xb0e08a), brainCoral(0xc97a4a, 0xf8c99a), brainCoral(0xb85a8a, 0xf5b0d0)], far: [part(blob(0.45, 0, 0.12, 0, 1, 0.05, 0.8), 0x4a9a6a, 0xb0e08a), part(blob(0.45, 0, 0.12, 0, 1, 0.05, 0.8), 0xb85a8a, 0xf5b0d0)], shadow: true }),
  anemone: () => ({ variants: [anemone(0xa03f5a, 0xe0607f, 0xffd0d8), anemone(0x3f6f9a, 0x4fb8c8, 0xd0fff0), anemone(0x9a6a2f, 0xf0a03f, 0xfff0a8)], far: [anemone(0xa03f5a, 0xe0607f, 0xffd0d8, 4), anemone(0x3f6f9a, 0x4fb8c8, 0xd0fff0, 4)], sway: true }),
  reefRock: () => ({ variants: rock(0x5f7f86, 0xa9c0b8, 0x8f7fae), shadow: true }),
  seaGrass: () => tufts(0x2f8a62, 0x9ad87a, 0.42),
  seaStars: () => ({ variants: [seaStar(0xe8503f, 0xffd0a8), seaStar(0xf0a030, 0xfff0c0), seaStar(0x8a5ad0, 0xe0d0ff)] }),
  clam: () => ({ variants: [clam], glow: pearl, shadow: true }),
  chest: () => ({ variants: [chest], shadow: true }),
  amphora: () => ({ variants: [amphora], shadow: true }),
  anchor: () => ({ variants: [anchor], shadow: true }),
  fish: () => ({ variants: [fish(0xf08020, 0xffb050, 0xffffff), fish(0x2a62d0, 0x5aa8f0, 0xffd640), fish(0xffd23a, 0xfff0a0, 0x2a2f38), fish(0xe8508a, 0xffb0c8, 0x7a3fc0)] }),
  jelly: () => ({ variants: [part(blob(0.05, 0, 0, 0, 0, 0), 0xffffff)], glow: jelly(0xc77af0, 0xffd6f5) }),
  turtle: () => ({ variants: [turtle] }),
  well: () => ({ variants: [yard.well()], shadow: true }),
  wheelbarrow: () => ({ variants: [yard.wheelbarrow([0x4f9a45, 0xe9606b, 0xffd34d])], shadow: true }),
  leafbarrow: () => ({ variants: [yard.wheelbarrow([0xd9722b, 0xe8b23a, 0xb33f24])], shadow: true }),
  scarecrow: () => ({ variants: [yard.scarecrow()], shadow: true }),
  picnic: () => ({ variants: [yard.picnic(0xd2433f, 0xffffff)], shadow: true }),
  hanami: () => ({ variants: [yard.picnic(0xe07a9c, 0xfff0f4)], shadow: true }),
  rowboat: () => ({ variants: [yard.rowboat()], shadow: true }),
  sled: () => ({ variants: [yard.sled()], shadow: true }),
  wagon: () => ({ variants: [yard.wagon()], shadow: true }),
  haycart: () => ({ variants: [yard.haycart()], shadow: true }),
  cauldron: () => ({ variants: [yard.cauldron()], glow: yard.cauldronGlow(), shadow: true }),
  anvil: () => ({ variants: [yard.anvil()], shadow: true }),
  manta: () => ({ variants: [yard.manta()] }),
  seahorse: () => ({ variants: [yard.seahorse(0xe0783a, 0xffc04a), yard.seahorse(0x9a4fc0, 0xe0a0f0)] }),
  beehive: () => ({ variants: [beehive], shadow: true }),
} satisfies Record<string, () => PropModel>;

export type PropKind = keyof typeof DEFS;

const cache = new Map<PropKind, PropModel>();
export function prop(kind: PropKind): PropModel {
  let m = cache.get(kind);
  if (!m) cache.set(kind, (m = DEFS[kind]()));
  return m;
}
