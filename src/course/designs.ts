// Designs für Gegenstände und Strecke, eines je Landschaft.
// Ein Design besteht aus Materialien (body, accent, metal, base, dark), der Bahn (floor, wall, rails, ornaments)
// und dem Erkennungszeichen hero: Überraschungskiste, Abrissbirne, Bumper, Pfosten und Fahnenknauf.
import * as THREE from 'three';
import type { Mat } from './material';
import { cyl, dome, golfDimples, group, hoop, mesh, pm, rbox, useDesign } from './models';
import { MAP } from './theme';
import { SURFACES } from './surfaces';

type Parts = () => THREE.Object3D;
export interface Rail { m: Mat; r: number; /** Höhe als Anteil der Bandenhöhe */ y: number; off?: number }
export interface Ornament { every: number; make: Parts[]; span?: boolean; vary?: boolean; shift?: number }

export interface Design {
  name: string;
  body: Mat;
  accent: Mat;
  metal: Mat;
  base: Mat;
  dark: Mat;
  sign: number;
  signGlow?: number;
  badge?: number;
  lamp: number;
  hero: (r: number) => THREE.Object3D;
  /** Eigener Sockel für runde Gegenstände (Radius) */
  plate?: (r: number) => THREE.Object3D;
  floor: Mat;
  wall: Mat;
  wallTop: Mat;
  rails?: Rail[];
  ornaments?: Ornament[];
  pole: [number, number];
  flag: Mat;
  earth: [number, number];
}

// ---------- Bausteine ----------
/** Kugel, kleine Kugeln mit weniger Ecken */
const S = (r: number, w = 28, h = 18) => {
  const cap = r < 0.035 ? 5 : r < 0.08 ? 7 : r < 0.16 ? 9 : r < 0.3 ? 16 : 32;
  return new THREE.SphereGeometry(r, Math.min(w, cap), Math.min(h, Math.ceil(cap * 0.7)));
};
const at = (o: THREE.Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => (o.position.set(x, y, z), o.rotation.set(rx, ry, rz), o);
const ring = (n: number, f: (a: number, i: number) => THREE.Object3D) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
const M = (g: THREE.BufferGeometry, d: Mat, x = 0, y = 0, z = 0, sh = true) => mesh(g, pm(d), x, y, z, sh);

const gold: Mat = { c: 0xe0b050, rough: 0.24, metal: 0.9 };
const brassM: Mat = { c: 0xd8ad5a, rough: 0.24, metal: 0.9 };
const iron: Mat = { c: 0x4a4f55, rough: 0.45, metal: 0.7 };
const woodM = (c: number, c2: number, extra: Partial<Mat> = {}): Mat => ({ c, c2, p: 'wood', s: 1.4, rough: 0.6, ...extra });
const oakM = woodM(0xcb9a62, 0x8a5c30), walnutM = woodM(0x8a5a33, 0x4a2c14);
const SNOW = 0xf7fbff;

const golf = (r: number) => group(M(S(r), { c: 0xf8f5ee, rough: 0.28 }), golfDimples(r, r > 0.5 ? 260 : 120, r * 0.062));
const pumpkin = (r: number, c = 0xf07f1e, stem = 0x5d7a35) => {
  const n = r < 0.25 ? 7 : 9;
  const g = group(...ring(n, (a) => at(M(S(r * 0.5, 14, 12).scale(1, 1.62, 1), { c, rough: 0.45 }), Math.cos(a) * r * 0.53, 0, Math.sin(a) * r * 0.53)));
  g.add(at(M(cyl(r * 0.09, r * 0.15, r * 0.42, 8), { c: stem }), r * 0.04, r * 0.93, 0, 0, 0, -0.25));
  g.add(at(M(new THREE.TorusGeometry(r * 0.16, r * 0.025, 6, 14, 4.6), { c: stem }), r * 0.25, r * 0.86, 0.05 * r, 1.2, 0.4, 0));
  return g;
};
const snowHead = (r: number) => {
  const g = group(M(S(r), { c: 0xf6fafc, rough: 0.9 }), M(cyl(r * 0.62, r * 0.66, r * 0.75, 26), { c: 0xb3262b, c2: 0xf6f1e6, p: 'nordic', s: 2.6 / r, rough: 0.95 }, 0, r * 1.02, 0), M(hoop(r * 0.7, r * 0.15), { c: 0xf6f1e6, rough: 1 }, 0, r * 0.68, 0), M(S(r * 0.24, 12, 10), { c: 0xf6f1e6, rough: 1 }, 0, r * 1.5, 0));
  for (const f of [0, 2.094, 4.189]) { const h = group(...[-0.3, 0.3].map((x) => M(S(r * 0.09, 10, 8), { c: 0x20242a, rough: 0.3 }, x * r, r * 0.3, r * 0.9)), at(M(new THREE.ConeGeometry(r * 0.1, r * 0.6, 10), { c: 0xf08a24 }), 0, r * 0.08, r * 1.2, Math.PI / 2)); h.rotation.y = f + 1.047; g.add(h); }
  return g;
};
const skull = (r: number) => {
  const bone: Mat = { c: 0xf1ead6, rough: 0.6 };
  const g = group(M(S(r), { c: 0x23262d, rough: 0.35, metal: 0.4 }), M(hoop(r * 1.0, r * 0.08), gold, 0, r * 0.62, 0).translateY(0));
  g.children[1].scale.set(0.8, 1, 0.8);
  for (const f of [1.047, 3.14, 5.236]) { const h = group(M(S(r * 0.36, 16, 12).scale(1, 0.95, 0.5), bone, 0, r * 0.1, r * 0.88), M(rbox(r * 0.36, r * 0.24, r * 0.2, r * 0.05), bone, 0, -r * 0.24, r * 0.92), ...[-0.14, 0.14].map((x) => M(S(r * 0.1, 10, 8), { c: 0x15171b }, x * r, r * 0.1, r * 1.03))); h.rotation.y = f; g.add(h); }
  g.add(at(M(cyl(r * 0.1, r * 0.12, r * 0.2, 12), gold), 0, r * 1.02, 0));
  return g;
};
const star5 = (R: number, t: number) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? R * 0.42 : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); };
const sheriff = (r: number) => {
  const leather: Mat = { c: 0x9a5a30, c2: 0x7a4322, p: 'speck', s: 1 / r, rough: 0.7 };
  const g = group(M(S(r), leather), M(hoop(r * 1.0, r * 0.05), { c: 0xe8cf9c, rough: 0.9 }), at(M(hoop(r * 1.0, r * 0.05), { c: 0xe8cf9c, rough: 0.9 }), 0, 0, 0, Math.PI / 2, 0, 0));
  for (const f of [1.047, 3.14, 5.236]) { const h = group(M(star5(r * 0.52, r * 0.12), gold, 0, 0, r * 0.93), ...ring(5, (a) => M(S(r * 0.07, 8, 6), gold, Math.cos(a + 1.571) * r * 0.52, Math.sin(a + 1.571) * r * 0.52, r * 0.99))); h.rotation.y = f; g.add(h); }
  // Cowboyhut
  const felt: Mat = { c: 0x5a3a22, rough: 0.95 };
  g.add(M(cyl(r * 0.95, r * 0.9, r * 0.06, 28).scale(1.15, 1, 0.8), felt, 0, r * 0.88, 0), M(cyl(r * 0.42, r * 0.55, r * 0.55, 22).scale(1, 1, 0.8), felt, 0, r * 1.15, 0), M(cyl(r * 0.56, r * 0.57, r * 0.12, 22).scale(1, 1, 0.82), { c: 0xb8332c }, 0, r * 0.96, 0));
  return g;
};
const temari = (r: number) => {
  const g = group(M(S(r), { c: 0xfbe9ee, rough: 0.7 }));
  const th = (c: number, rx: number, rz: number, k = 1) => g.add(at(M(hoop(r * 1.0, r * 0.045 * k), { c, rough: 0.6 }), 0, 0, 0, rx, 0, rz));
  th(0xd9467f, 0, 0, 1.4); for (const a of [0.8, -0.8]) { th(0xf08fb2, a, 0); th(0xf08fb2, 0, a); } th(gold.c, Math.PI / 2, 0); th(gold.c, 0, Math.PI / 2);
  ring(5, (a) => { g.add(at(M(S(r * 0.34, 12, 8).scale(1.1, 0.25, 0.8), { c: 0xffb7cf }), Math.cos(a) * r * 0.3, r * 1.03, Math.sin(a) * r * 0.3, 0, -a, 0.35)); return g; });
  g.add(M(S(r * 0.13, 10, 8), gold, 0, r * 1.1, 0));
  return g;
};
const shroom = (r: number, cap: Mat = { c: 0x22b8b0, rough: 0.35, shine: 0.35 }, dot = 0xd8fff4) => {
  const g = group(M(S(r * 0.72, 20, 14), { c: 0xe6efe0, rough: 0.8, shine: 0.15 }, 0, -r * 0.28, 0), M(dome(r * 1.12, 0.92), cap, 0, r * 0.05, 0), M(cyl(r * 1.1, r * 0.7, r * 0.16, 30), { c: 0xbfe8dc, shine: 0.35 }, 0, -r * 0.02, 0));
  for (let i = 0; i < 11; i++) { const a = i * 2.4, el = 0.22 + ((i * 5) % 11) / 11 * 1.2, R = r * 1.12; g.add(M(S(r * (0.1 + (i % 3) * 0.045), 10, 8), { c: dot, shine: 0.75 }, Math.cos(a) * Math.cos(el) * R, r * 0.05 + Math.sin(el) * R * 0.9, Math.sin(a) * Math.cos(el) * R, false)); }
  return g;
};
// Kleine Schmuckteile (Ursprung = Oberkante der Bande)
const post = (d: Mat, h = 0.34, w = 0.12) => M(rbox(w, h, w, 0.02), d, 0, h / 2 - 0.12, 0);
const flower = (c: number, x: number, y: number, z: number, r = 0.07) => group(...ring(5, (a) => M(S(r * 0.62, 8, 6).scale(1, 0.4, 1), { c }, x + Math.cos(a) * r * 0.75, y, z + Math.sin(a) * r * 0.75, false)), M(S(r * 0.42, 8, 6), { c: 0xffd24a }, x, y + r * 0.2, z, false));
const chain = (len: number, n: number, sag: number, y: number, f: (i: number, x: number, y: number) => THREE.Object3D, rope: Mat) => {
  const p = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector3(t * len, y - sag * 4 * t * (1 - t), 0); });
  return group(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 18, 0.014, 6), rope, 0, 0, 0, false), ...Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return f(i, t * len, y - sag * 4 * t * (1 - t)); }));
};
// ---------- Vulkan ----------
const basaltM: Mat = { c: 0x37343c, c2: 0x5d5862, p: 'speck', s: 1.2, rough: 0.8 };
const lavaM = (s: number, c = 0x2a262c): Mat => ({ c, c2: 0xffb02e, c3: 0xd63a0c, p: 'runes', s, glow: 0xff5a10, rough: 0.7 });
const hot: Mat = { c: 0xff7a1c, shine: 0.75, rough: 0.5 };
const lavaBall = (r: number) => {
  // glühender Kern, darüber schwarze Schollen
  const g = group(M(S(r * 0.93), { c: 0xff6414, shine: 0.85 }));
  const n = 26;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996;
    const slab = M(new THREE.CylinderGeometry(r * 0.27, r * 0.33, r * 0.16, 6), { c: [0x2d2930, 0x3b363e, 0x242026][i % 3], rough: 0.75 });
    slab.position.set(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(r * 0.94);
    slab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q));
    slab.rotateY(i);
    g.add(slab);
  }
  return g;
};
const flameBowl = () => group(M(cyl(0.12, 0.06, 0.13, 10), basaltM, 0, 0.1, 0), ...[[0, 0, 0.27, 0.065], [0.05, 0.02, 0.18, 0.045], [-0.05, -0.02, 0.16, 0.04]].map(([x, z, h, w], i) => M(new THREE.ConeGeometry(w, h, 8), { c: i ? 0xff6a14 : 0xffb63c, shine: 0.9 }, x, 0.16 + h / 2, z, false)));
const hexPosts = () => group(...[[-0.13, 0.32], [0, 0.46], [0.13, 0.26]].map(([x, h]) => M(new THREE.CylinderGeometry(0.078, 0.082, h, 6), { c: 0x45414a, rough: 0.8 }, x, h / 2 - 0.12, 0)), M(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 6), hot, 0, 0.345, 0, false));

// ---------- Korallenriff ----------
const nacre: Mat = { c: 0xfdf3ee, c2: 0xf3c6dc, c3: 0xb8ecec, p: 'speck', s: 0.45, rough: 0.14, metal: 0.12 };
const pearlM: Mat = { c: 0xfff4f0, rough: 0.1, metal: 0.2, shine: 0.18 };
/** Kammmuschel, aufrecht, Rippen nach oben */
const scallop = (r: number, c: number, c2: number) => {
  const g = group();
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.36, L = r * (1 - Math.abs(i) * 0.045);
    g.add(at(M(new THREE.CylinderGeometry(r * 0.2, r * 0.05, L * 1.5, 8).scale(1, 1, 0.55), { c: i % 2 ? c2 : c, rough: 0.35 }), Math.sin(a) * L * 0.75, Math.cos(a) * L * 0.75, 0, 0, 0, -a));
    g.add(at(M(S(r * 0.2, 9, 6).scale(1, 0.8, 0.55), { c: i % 2 ? c2 : c, rough: 0.35 }), Math.sin(a) * L * 1.5, Math.cos(a) * L * 1.5, 0, 0, 0, -a));
  }
  g.add(M(rbox(r * 0.55, r * 0.2, r * 0.22, 0.01), { c: c2, rough: 0.4 }, 0, r * 0.08, 0));
  return g;
};
const pearlHero = (r: number) => {
  const g = group(M(S(r), nacre));
  // Kranz aus Muscheln, die die Perle halten
  ring(6, (a, i) => { const s = scallop(r * 0.4, i % 2 ? 0xffa9b8 : 0x8fdcd6, i % 2 ? 0xffd3d6 : 0xd0f6ee); s.position.set(Math.sin(a) * r * 0.72, -r * 0.72, Math.cos(a) * r * 0.72); s.rotation.set(0.42, 0, 0); const h = group(s); s.position.set(0, -r * 0.72, r * 0.8); h.rotation.y = a; g.add(h); return g; });
  ring(8, (a) => { g.add(M(S(r * 0.09, 8, 6), gold, Math.cos(a) * r * 0.3, r * 0.98, Math.sin(a) * r * 0.3)); return g; });
  g.add(M(S(r * 0.2, 12, 9), { c: 0xffc4d2, rough: 0.12, metal: 0.2 }, 0, r * 1.1, 0));
  return g;
};
const EARTH: [number, number] = [0x9c6b46, 0x5b3b2a];

/** Von Knut ausgesucht (22.12.2026): ein Design je Landschaft, Schlüssel = Theme.id */
export const DESIGNS: Record<string, Design> = {
  meadow: {
    name: 'Clubhaus',
    body: { c: 0xf8f5ee, rough: 0.28 }, accent: { c: 0x1d6b44, rough: 0.32 }, metal: brassM, base: oakM, dark: walnutM,
    sign: 0xf8f5ee, lamp: 0xffd68a, hero: golf,
    floor: { c: 0x4fae66 }, wall: { c: 0xeeebe2 }, wallTop: woodM(0xb98d5c, 0x8f6336),
    pole: [0xfff1d6, 0xd2433f], flag: { c: 0xd2433f }, earth: EARTH,
  },
  autumn: {
    name: 'Kürbisfest',
    body: { c: 0xf07f1e, c2: 0xc95c0c, p: 'wedges', s: 12, rough: 0.45 }, accent: { c: 0x43254f, rough: 0.35 }, metal: { c: 0x8fae3c, rough: 0.45 }, base: woodM(0x7a4e2c, 0x3f2412), dark: woodM(0x4a2f22, 0x241510),
    sign: 0xffa53a, signGlow: 0.25, badge: 0x43254f, lamp: 0xffb03a, hero: pumpkin,
    floor: { c: 0x5f8f3e, c2: 0xe08a2a, c3: 0xc4431f, p: 'leaves', s: 0.95 }, wall: { c: 0x5a3824, c2: 0x2e1a10, p: 'planks', s: 3 }, wallTop: woodM(0x43254f, 0x2b1535),
    ornaments: [{ every: 2.4, make: [() => { const p = pumpkin(0.21); p.position.y = 0.17; return p; }, () => group(at(pumpkin(0.14, 0xf3a83a), -0.2, 0.11, 0), at(pumpkin(0.17, 0xe2641a), 0.12, 0.14, 0)), () => { const p = pumpkin(0.18, 0xf2e3c2, 0x7f8a4a); p.position.y = 0.15; return p; }] }],
    pole: [0xf07f1e, 0x43254f], flag: { c: 0xf07f1e, c2: 0x43254f, p: 'stripes', s: 5 }, earth: [0x6b4329, 0x36200f],
  },
  winter: {
    name: 'Almhütte',
    body: { c: 0xb3262b, c2: 0xf6f1e6, p: 'nordic', s: 7, rough: 0.95 }, accent: { c: 0x23483a, rough: 0.6 }, metal: brassM, base: woodM(0x9a6638, 0x5a3719, { top: SNOW }), dark: woodM(0x6d4526, 0x3b2311, { top: SNOW }),
    sign: 0xf6f1e6, badge: 0xb3262b, lamp: 0xffd27a, hero: snowHead,
    plate: (r) => group(M(cyl(r, r + 0.04, 0.05, 40), woodM(0x9a6638, 0x5a3719), 0, 0.025, 0, false), ...ring(Math.max(7, Math.round(r * 16)), (a, i) => M(S(0.07 + (i % 3) * 0.018, 10, 8).scale(1.4, 0.7, 1.4), { c: SNOW, rough: 0.95 }, Math.cos(a) * r, 0.03, Math.sin(a) * r, false))),
    floor: { c: 0x3f8a5c }, wall: { c: 0x7a4d2b, c2: 0x42270f, p: 'planks', s: 3 }, wallTop: { c: SNOW },
    rails: [{ m: { c: SNOW }, r: 0.13, y: 1, off: 0.03 }],
    ornaments: [{ every: 2.8, span: true, make: [() => group(M(cyl(0.035, 0.04, 0.8, 10), woodM(0x6d4526, 0x3b2311), 0, 0.35, 0), M(S(0.065, 10, 8), { c: SNOW }, 0, 0.76, 0), chain(2.8, 8, 0.2, 0.7, (i, x, y) => M(S(0.05, 10, 8), { c: [0xffcf6a, 0xff6a5a, 0x7ad38a, 0x7ab8ff][i % 4], shine: 0.9 }, x, y - 0.04, 0, false), { c: 0x23362e }))] }],
    pole: [0xf6f1e6, 0xb3262b], flag: { c: 0xb3262b, c2: 0xf6f1e6, p: 'nordic', s: 13 }, earth: [0x7a5a44, 0x46301f],
  },
  island: {
    name: 'Piratenschatz',
    body: woodM(0x7b4c2a, 0x3d2110), accent: { c: 0x20242c, rough: 0.4 }, metal: gold, base: woodM(0x9c6a3c, 0x54341a), dark: woodM(0x4a2b18, 0x22120a),
    sign: 0xe9bf55, badge: 0x20242c, lamp: 0xffc64a, hero: skull,
    floor: { c: 0xb98a55, c2: 0x8a6034, c3: 0x5a3b1e, p: 'planks', s: 1.6 }, wall: { c: 0x5c3820, c2: 0x2c190c, p: 'planks', s: 3 }, wallTop: { c: 0xd9a83f },
    ornaments: [{ every: 2.6, span: true, make: [() => group(M(cyl(0.07, 0.09, 0.62, 14), woodM(0x7b4c2a, 0x3d2110), 0, 0.22, 0), M(S(0.1, 14, 10), gold, 0, 0.57, 0), M(hoop(0.082, 0.02), gold, 0, 0.36, 0), chain(2.6, 0, 0.16, 0.4, () => group(), { c: 0xd8bd86, c2: 0x9a7a44, p: 'stripes', s: 14 }), (() => { const r = chain(2.6, 0, 0.16, 0.4, () => group(), { c: 0xd8bd86, c2: 0x9a7a44, p: 'stripes', s: 14 }); r.scale.set(1, 1, 1); r.position.y = 0.02; return r; })())] }],
    pole: [0x4a2b18, 0xd9a83f], flag: { c: 0x17191e, c2: 0xf1ead6, p: 'dots', s: 9 }, earth: [0x5a3a24, 0x2c1a0f],
  },
  desert: {
    name: 'Wilder Westen',
    body: woodM(0xb98a5e, 0x74502f), accent: { c: 0x9a5a30, c2: 0x7a4322, p: 'speck', s: 1.4, rough: 0.75 }, metal: brassM, base: woodM(0x8f6a4a, 0x553a24), dark: woodM(0x5e4028, 0x301e11),
    sign: 0xf3dfb0, badge: 0x7a3a1a, lamp: 0xffc873, hero: sheriff,
    floor: { c: 0x86a04e }, wall: { c: 0xa27a54, c2: 0x5f4026, p: 'planks', s: 2.6 }, wallTop: woodM(0x74502f, 0x452c18),
    ornaments: [{ every: 2.8, span: true, make: [() => group(post(woodM(0x74502f, 0x452c18), 0.7, 0.13), chain(2.8, 0, 0.12, 0.46, () => group(), { c: 0xd9bb85, c2: 0x9c7a48, p: 'stripes', s: 14 }), at(M(star5(0.13, 0.03), gold), 0, 0.36, -0.095)), () => group(post(woodM(0x74502f, 0x452c18), 0.7, 0.13), chain(2.8, 0, 0.12, 0.46, () => group(), { c: 0xd9bb85, c2: 0x9c7a48, p: 'stripes', s: 14 }), at(M(new THREE.TorusGeometry(0.11, 0.028, 8, 20, 4.6), iron), 0, 0.34, -0.08, 0, 0, 2.4))] }],
    pole: [0xf3dfb0, 0x9a5a30], flag: { c: 0xb8332c, c2: 0xf3dfb0, p: 'dots', s: 15 }, earth: [0xb77446, 0x7c4526],
  },
  sakura: {
    name: 'Blütenpapier',
    body: { c: 0xfff4f5, c2: 0xf5a3bf, c3: 0xd9467f, p: 'leaves', s: 6, rough: 0.6 }, accent: { c: 0xd9467f, c2: 0xe978a2, p: 'scales', s: 5, rough: 0.5 }, metal: gold, base: woodM(0xf0d7bd, 0xd0a888), dark: woodM(0xa4586a, 0x733646),
    sign: 0xfff4f5, badge: 0xd9467f, lamp: 0xffe3a8, hero: temari,
    floor: { c: 0x7cbd74, c2: 0xffc3d6, c3: 0xffe6ee, p: 'leaves', s: 1.25 }, wall: { c: 0xffeef2, c2: 0xf29ab8, p: 'scales', s: 2.2 }, wallTop: { c: 0xd9467f },
    ornaments: [{ every: 1.9, make: [() => group(M(cyl(0.1, 0.1, 0.42, 22), { c: 0xfff6ec, shine: 0.4 }, 0, 0.21, 0), M(cyl(0.115, 0.115, 0.04, 22), { c: 0xa4586a }, 0, 0.02, 0), M(cyl(0.115, 0.115, 0.04, 22), { c: 0xa4586a }, 0, 0.42, 0), flower(0xf58fb2, 0, 0.47, 0, 0.1)), () => group(flower(0xffb3cb, -0.2, 0.05, 0, 0.13), flower(0xf58fb2, 0.06, 0.06, 0.02, 0.16), flower(0xffffff, 0.3, 0.05, -0.02, 0.12))] }],
    pole: [0xffffff, 0xd9467f], flag: { c: 0xf8b3cb, c2: 0xffffff, c3: 0xd9467f, p: 'leaves', s: 7 }, earth: [0xb08a78, 0x6f5048],
  },
  night: {
    name: 'Leuchtpilze',
    body: { c: 0xe6efe0, rough: 0.7, shine: 0.12 }, accent: { c: 0x159c98, c2: 0x8dfbe4, p: 'dots', s: 5, rough: 0.35, shine: 0.3 }, metal: { c: 0x7ff0d2, rough: 0.4, shine: 0.55 }, base: woodM(0x6b4d3c, 0x35241b, { top: 0x3f8a5a }), dark: woodM(0x4b352b, 0x251812, { top: 0x3f8a5a }),
    sign: 0xc8fff0, signGlow: 0.6, badge: 0x0f7d7a, lamp: 0x7dffe0, hero: shroom,
    floor: { c: 0x2f8f6a }, wall: { c: 0x5a4034, c2: 0x2b1c15, p: 'planks', s: 2.6 }, wallTop: { c: 0x3f8a5a, c2: 0x57a870, p: 'speck', s: 0.7 },
    ornaments: [{ every: 1.8, vary: true, make: [() => group(at(shroom(0.15), 0, 0.2, 0), M(cyl(0.05, 0.07, 0.2, 10), { c: 0xe6efe0, shine: 0.2 }, 0, 0.05, 0), at(shroom(0.09, { c: 0x8a5af0, shine: 0.5 }), 0.24, 0.1, 0.02)), () => group(at(shroom(0.12, { c: 0x8a5af0, shine: 0.5 }), 0, 0.15, 0), at(shroom(0.08), -0.2, 0.09, 0))] }],
    pole: [0xe6efe0, 0x159c98], flag: { c: 0x159c98, c2: 0xc8fff0, p: 'dots', s: 9, shine: 0.4 }, earth: [0x4a3a3a, 0x231b24],
  },
  volcano: {
    name: 'Lavaglut',
    body: lavaM(3.4), accent: { c: 0xe8541a, rough: 0.4, shine: 0.3 }, metal: { c: 0xff9a2e, rough: 0.35, shine: 0.45 }, base: { c: 0x423d47, c2: 0x6a646f, p: 'speck', s: 1.2, rough: 0.8 }, dark: { c: 0x2b282f, rough: 0.7 },
    sign: 0xffc24a, signGlow: 0.6, badge: 0x2a262c, lamp: 0xff8a2a, hero: lavaBall,
    floor: { c: 0x625c68, c2: 0x4c4752, p: 'crackle', s: 0.45 }, wall: lavaM(1.7), wallTop: { c: 0x37343c },
    rails: [{ m: { c: 0xff7a1c, shine: 0.7 }, r: 0.035, y: 1, off: 0 }],
    ornaments: [{ every: 2.3, make: [hexPosts, flameBowl] }],
    pole: [0x37343c, 0xff8a2a], flag: { c: 0xff6a1a, c2: 0xffc24a, p: 'stripes', s: 5, shine: 0.35 }, earth: [0x3a3239, 0x1c171c],
  },
  reef: {
    name: 'Perlmutt',
    body: nacre, accent: { c: 0x4fc4be, c2: 0x9ff0e2, p: 'scales', s: 5, rough: 0.25 }, metal: gold, base: { c: 0xf6dcc8, c2: 0xe3bfa6, p: 'speck', s: 1, rough: 0.6 }, dark: { c: 0x2f8f94, rough: 0.35 },
    sign: 0xfff4f0, badge: 0x2f8f94, lamp: 0xfff0c8, hero: pearlHero,
    floor: { c: 0x58c4b0, c2: 0x67cdb9, p: 'scales', s: 0.8 }, wall: { c: 0xfff0ec, c2: 0xf5b3c6, p: 'scales', s: 2.2 }, wallTop: { c: 0xffd9d9 },
    ornaments: [
      { every: 1.9, make: [() => scallop(0.17, 0xff9fb2, 0xffd3d6), () => scallop(0.17, 0x7fd6d0, 0xcff6ee)] },
      { every: 1.9, shift: 0.5, make: [() => group(M(S(0.095, 14, 10), pearlM, 0, 0.09, 0), M(hoop(0.07, 0.02), gold, 0, 0.02, 0))] },
    ],
    pole: [0xfff4f0, 0x4fc4be], flag: { c: 0xffb3c4, c2: 0xffffff, p: 'scales', s: 8 }, earth: [0xd9bfa4, 0x8f7a70],
  },
};

let current = DESIGNS.meadow;
export const design = () => current;
/** Design zur Landschaft für alles, was ab jetzt gebaut wird. true = es hat gewechselt */
export function setDesign(theme: string): boolean {
  const d = DESIGNS[theme] ?? DESIGNS.meadow;
  if (d === current) return false;
  use(d);
  return true;
}
function use(d: Design) {
  current = d;
  useDesign(d);
  Object.assign(MAP, { fairway: d.floor.c, wall: d.wall.c, wallTop: d.wallTop.c, flag: d.flag.c, earthTop: d.earth[0], earthBottom: d.earth[1] });
  SURFACES.grass.color = d.floor.c;
  SURFACES.wall.color = d.wall.c;
}
use(current);
