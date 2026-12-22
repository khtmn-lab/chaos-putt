// Designs für Gegenstände und Strecke, drei Vorschläge je Landschaft.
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
  id: string;
  theme: string;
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
const S = (r: number, w = 28, h = 18) => new THREE.SphereGeometry(r, w, h);
const at = (o: THREE.Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => (o.position.set(x, y, z), o.rotation.set(rx, ry, rz), o);
const ring = (n: number, f: (a: number, i: number) => THREE.Object3D) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
const M = (g: THREE.BufferGeometry, d: Mat, x = 0, y = 0, z = 0, sh = true) => mesh(g, pm(d), x, y, z, sh);

const gold: Mat = { c: 0xe0b050, rough: 0.24, metal: 0.9 };
const brassM: Mat = { c: 0xd8ad5a, rough: 0.24, metal: 0.9 };
const copper: Mat = { c: 0xc9764a, rough: 0.28, metal: 0.9 };
const silver: Mat = { c: 0xdfe8ee, rough: 0.2, metal: 0.85 };
const iron: Mat = { c: 0x4a4f55, rough: 0.45, metal: 0.7 };
const woodM = (c: number, c2: number, extra: Partial<Mat> = {}): Mat => ({ c, c2, p: 'wood', s: 1.4, rough: 0.6, ...extra });
const oakM = woodM(0xcb9a62, 0x8a5c30), walnutM = woodM(0x8a5a33, 0x4a2c14);
const SNOW = 0xf7fbff;

const golf = (r: number) => group(M(S(r), { c: 0xf8f5ee, rough: 0.28 }), golfDimples(r, r > 0.5 ? 260 : 120, r * 0.062));
const pumpkin = (r: number, c = 0xf07f1e, stem = 0x5d7a35) => {
  const g = group(...ring(9, (a) => at(M(S(r * 0.5, 14, 12).scale(1, 1.62, 1), { c, rough: 0.45 }), Math.cos(a) * r * 0.53, 0, Math.sin(a) * r * 0.53)));
  g.add(at(M(cyl(r * 0.09, r * 0.15, r * 0.42, 8), { c: stem }), r * 0.04, r * 0.93, 0, 0, 0, -0.25));
  g.add(at(M(new THREE.TorusGeometry(r * 0.16, r * 0.025, 6, 14, 4.6), { c: stem }), r * 0.25, r * 0.86, 0.05 * r, 1.2, 0.4, 0));
  return g;
};
const apple = (r: number) => group(M(S(r).scale(1, 0.93, 1), { c: 0xd8322c, rough: 0.22 }), M(dome(r * 0.4, 0.3).rotateX(Math.PI), { c: 0x8c1f1a }, 0, r * 0.95, 0), at(M(cyl(r * 0.05, r * 0.06, r * 0.45, 8), walnutM), 0, r * 1.05, 0, 0, 0, -0.2), at(M(S(r * 0.26, 12, 8).scale(1.4, 0.18, 0.7), { c: 0x58a13a }), r * 0.34, r * 1.12, 0, 0, 0.3, 0.4));
const skep = (r: number) => {
  const g = group(M(S(r * 0.8), { c: 0xc98a2b }));
  for (let i = 0; i < 7; i++) { const y = -0.72 + i * 0.25, R = Math.sqrt(Math.max(0.05, 1 - (y * 0.95) ** 2)); g.add(M(hoop(r * R * 0.9, r * 0.155), { c: 0xecb646, c2: 0xc58a26, p: 'wedges', s: 46, rough: 0.8 }, 0, y * r, 0)); }
  g.add(M(S(r * 0.2, 12, 8), { c: 0xecb646 }, 0, r * 0.95, 0), at(M(cyl(r * 0.2, r * 0.2, 0.1 * r, 18).rotateX(Math.PI / 2), { c: 0x3a2412 }), 0, -r * 0.3, r * 1.02));
  return g;
};
const acorn = (r: number, nut: Mat = copper, cap = woodM(0x7a4a28, 0x3e2210)) => group(
  M(S(r).scale(0.93, 1, 0.93), nut), at(M(new THREE.ConeGeometry(r * 0.16, r * 0.3, 14), nut), 0, -r * 1.05, 0, Math.PI, 0, 0),
  M(dome(r * 1.04, 0.92), { ...cap, p: 'scales', c2: 0xb98450, s: 3.2 / r, rough: 0.8 }, 0, r * 0.18, 0), M(hoop(r * 1.0, r * 0.1), cap, 0, r * 0.2, 0), at(M(cyl(r * 0.07, r * 0.1, r * 0.4, 10), cap), 0, r * 1.25, 0, 0, 0, -0.2));
const logEnd = (r: number) => {
  const g = group(M(cyl(r * 0.98, r * 0.98, r * 1.5, 26), { c: 0x6a452a, c2: 0x3a2416, p: 'wedges', s: 26, rough: 0.9 }));
  for (const s of [-1, 1]) { g.add(M(cyl(r * 0.9, r * 0.9, 0.02 * r, 30), { c: 0xe0b780 }, 0, s * r * 0.76, 0, false)); for (const k of [0.7, 0.5, 0.3, 0.12]) g.add(M(hoop(r * k, r * 0.022), { c: 0x9b6a3a }, 0, s * r * 0.77, 0, false)); }
  g.add(M(cyl(r * 1.01, r * 1.01, r * 0.5, 30), { c: 0xb3261f, c2: 0x201a1a, p: 'plaid', s: 2.6 / r, c3: 0xe9d9b0, rough: 0.9 }));
  return g;
};
const peppermint = (r: number) => group(M(S(r), { c: 0xfaf6f2, c2: 0xd4202c, p: 'wedges', s: 7, rough: 0.16 }), M(cyl(r * 0.22, r * 0.22, r * 0.16, 20), gold, 0, r * 1.0, 0), at(M(new THREE.TorusGeometry(r * 0.13, r * 0.035, 8, 18), gold), 0, r * 1.18, 0));
const iceCrystal = (r: number, c = 0xbfeaff, glow = 0.22) => {
  const m: Mat = { c, c2: 0xffffff, p: 'crackle', s: 2.4 / r, rough: 0.08, metal: 0.15, shine: glow };
  const g = group(M(new THREE.IcosahedronGeometry(r * 0.98, 0), m));
  ring(5, (a, i) => { const k = 0.85 + (i % 3) * 0.16; g.add(at(M(new THREE.ConeGeometry(r * 0.24, r * k, 6), m), Math.cos(a) * r * 0.5, r * 0.85, Math.sin(a) * r * 0.5, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5)); return g; });
  g.add(M(new THREE.ConeGeometry(r * 0.3, r * 1.1, 6), m, 0, r * 1.2, 0));
  return g;
};
const snowHead = (r: number) => {
  const g = group(M(S(r), { c: 0xf6fafc, rough: 0.9 }), M(cyl(r * 0.62, r * 0.66, r * 0.75, 26), { c: 0xb3262b, c2: 0xf6f1e6, p: 'nordic', s: 2.6 / r, rough: 0.95 }, 0, r * 1.02, 0), M(hoop(r * 0.7, r * 0.15), { c: 0xf6f1e6, rough: 1 }, 0, r * 0.68, 0), M(S(r * 0.24, 12, 10), { c: 0xf6f1e6, rough: 1 }, 0, r * 1.5, 0));
  for (const f of [0, 2.094, 4.189]) { const h = group(...[-0.3, 0.3].map((x) => M(S(r * 0.09, 10, 8), { c: 0x20242a, rough: 0.3 }, x * r, r * 0.3, r * 0.9)), at(M(new THREE.ConeGeometry(r * 0.1, r * 0.6, 10), { c: 0xf08a24 }), 0, r * 0.08, r * 1.2, Math.PI / 2)); h.rotation.y = f + 1.047; g.add(h); }
  return g;
};
const coconut = (r: number) => {
  const g = group(M(S(r).scale(1, 0.96, 1), { c: 0x7a4c2a, c2: 0x4f2f18, p: 'wedges', s: 40, rough: 0.95 }));
  for (const f of [1.047, 3.14, 5.236]) { const h = group(...[[-0.26, 0.24], [0.26, 0.24], [0, -0.14]].map(([x, y]) => M(S(r * 0.12, 10, 8), { c: 0x2a170b }, x * r, y * r, r * 0.9))); h.rotation.y = f; g.add(h); }
  ring(6, (a) => { const l = group(M(S(r * 0.55, 10, 8).scale(1, 0.07, 0.3), { c: 0x3fa34a }, r * 0.45, 0, 0)); l.position.y = r * 0.98; l.rotation.set(0, a, -0.18, 'YXZ'); g.add(l); return l; });
  return g;
};
const beachball = (r: number) => {
  const cs = [0xf4f6f4, 0xe23b3b, 0xf4f6f4, 0x2b8fd6, 0xf4f6f4, 0xf6c22f];
  const g = group(...cs.map((c, i) => M(new THREE.SphereGeometry(r, 8, 20, (i / 6) * Math.PI * 2, Math.PI / 3), { c, rough: 0.22 })));
  for (const s of [-1, 1]) g.add(M(dome(r * 0.25, 0.22).rotateX(s < 0 ? Math.PI : 0), { c: 0xffffff, rough: 0.3 }, 0, s * r * 0.96, 0));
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
const scarab = (r: number) => {
  const g = group(M(S(r), { c: 0x1f4fa8, c2: 0x2f7fd0, p: 'speck', s: 1.4 / r, rough: 0.2, metal: 0.2 }), ...[-0.5, 0, 0.5].map((y) => M(hoop(r * Math.sqrt(1 - y * y) * 1.0, r * 0.055), gold, 0, y * r, 0)), M(dome(r * 0.4, 0.5), gold, 0, r * 0.86, 0));
  g.add(at(M(cyl(r * 0.42, r * 0.42, r * 0.09, 30).rotateX(Math.PI / 2), { c: 0xe2542f, rough: 0.2 }), 0, r * 1.5, 0), at(M(new THREE.TorusGeometry(r * 0.44, r * 0.06, 8, 30), gold), 0, r * 1.5, 0));
  return g;
};
const cactusBall = (r: number) => {
  const g = group(M(S(r).scale(1, 0.95, 1), { c: 0x3f9a55, c2: 0x2c7540, p: 'wedges', s: 14, rough: 0.7 }));
  ring(14, (a) => { for (const y of [-0.45, -0.05, 0.4]) { const R = Math.sqrt(1 - y * y); g.add(M(S(r * 0.045, 6, 5), { c: 0xfdf3d0 }, Math.cos(a) * R * r, y * r * 0.95, Math.sin(a) * R * r, false)); } return g; });
  ring(7, (a) => { g.add(at(M(S(r * 0.26, 10, 8).scale(1.3, 0.3, 0.7), { c: 0xf0418f }), Math.cos(a) * r * 0.26, r * 1.02, Math.sin(a) * r * 0.26, 0, -a, 0.5)); return g; });
  g.add(M(S(r * 0.15, 10, 8), { c: 0xffd23f }, 0, r * 1.05, 0));
  return g;
};
const lantern = (r: number, c = 0xe0342c) => group(
  M(S(r, 28, 20).scale(1, 0.95, 1), { c, c2: 0xb01f1c, p: 'bands', s: 5.5 / r, rough: 0.6, shine: 0.22 }), ...[-1, 1].flatMap((s) => [M(cyl(r * 0.5, r * 0.5, r * 0.2, 26), { c: 0x1d1a1c, rough: 0.25 }, 0, s * r * 0.92, 0), M(hoop(r * 0.5, r * 0.04), gold, 0, s * r * 0.83, 0)]),
  at(M(new THREE.TorusGeometry(r * 0.16, r * 0.03, 8, 16), gold), 0, r * 1.14, 0));
const stones = (r: number) => {
  const st = (c: number): Mat => ({ c, c2: 0xc4c9c4, c3: 0x6a7174, p: 'speck', s: 1.2 / r, rough: 0.9 });
  return group(M(S(r, 24, 14).scale(1.02, 0.86, 1), { ...st(0x8b9291), top: 0x6f9a4c }), M(S(r * 0.66, 20, 12).scale(1, 0.5, 0.94), st(0xa9aeaa), r * 0.05, r * 1.02, 0), M(S(r * 0.4, 18, 12).scale(1, 0.6, 1), st(0x747b7d), -r * 0.03, r * 1.42, 0));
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
const moon = (r: number) => {
  const g = group(M(S(r), { c: 0xf6e9b4, c2: 0xdcc680, p: 'speck', s: 0.45 / r, rough: 0.8, shine: 0.35 }));
  for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.75 - (i / 8) * 1.4, R = Math.sqrt(1 - y * y); const c = M(new THREE.TorusGeometry(r * (0.1 + (i % 3) * 0.05), r * 0.03, 6, 16), { c: 0xd8c27c, shine: 0.25 }, Math.cos(a) * R * r, y * r, Math.sin(a) * R * r); c.lookAt(c.position.clone().multiplyScalar(3)); g.add(c); }
  g.add(at(M(hoop(r * 1.38, r * 0.045), gold), 0, 0, 0, 0.35, 0, 0.25), at(M(star5(r * 0.2, r * 0.06), gold), r * 1.3, r * 0.36, 0));
  return g;
};

// Kleine Schmuckteile (Ursprung = Oberkante der Bande)
const post = (d: Mat, h = 0.34, w = 0.12) => M(rbox(w, h, w, 0.02), d, 0, h / 2 - 0.12, 0);
const flower = (c: number, x: number, y: number, z: number, r = 0.07) => group(...ring(5, (a) => M(S(r * 0.62, 8, 6).scale(1, 0.4, 1), { c }, x + Math.cos(a) * r * 0.75, y, z + Math.sin(a) * r * 0.75, false)), M(S(r * 0.42, 8, 6), { c: 0xffd24a }, x, y + r * 0.2, z, false));
const planter = (cols: number[], box: Mat) => group(M(rbox(0.9, 0.16, 0.24, 0.02), box, 0, 0.08, 0), M(rbox(0.86, 0.1, 0.2, 0.05), { c: 0x4f9440, c2: 0x3b7a33, p: 'speck', s: 1.6 }, 0, 0.18, 0), ...cols.map((c, i) => flower(c, -0.36 + (i * 0.72) / (cols.length - 1), 0.27 + (i % 2) * 0.05, (i % 2) * 0.08 - 0.04)));
const chain = (len: number, n: number, sag: number, y: number, f: (i: number, x: number, y: number) => THREE.Object3D, rope: Mat) => {
  const p = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector3(t * len, y - sag * 4 * t * (1 - t), 0); });
  return group(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 18, 0.014, 6), rope, 0, 0, 0, false), ...Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return f(i, t * len, y - sag * 4 * t * (1 - t)); }));
};
const mound = (r: number) => M(S(r, 14, 10).scale(1.5, 0.55, 0.62), { c: SNOW, rough: 0.95 }, 0, 0.01, 0);
const pennant = (c: number, x: number, y: number, s = 0.2) => { const sh = new THREE.Shape(); sh.moveTo(-s / 2, 0); sh.lineTo(s / 2, 0); sh.lineTo(0, -s * 1.25); return mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }), pm({ c }), x, y, 0, false); };
const roundPlate = (d: Mat, trim: Mat, extra?: (r: number) => THREE.Object3D[]) => (r: number) => group(M(cyl(r, r + 0.03, 0.06, 48), d, 0, 0.03, 0, false), M(hoop(r - 0.02, 0.018), trim, 0, 0.06, 0, false), ...(extra?.(r) ?? []));

const EARTH: [number, number] = [0x9c6b46, 0x5b3b2a];

export const DESIGNS: Design[] = [
  // ===== Sommerwiese =====
  {
    id: 'meadow-a', theme: 'meadow', name: 'Clubhaus',
    body: { c: 0xf8f5ee, rough: 0.28 }, accent: { c: 0x1d6b44, rough: 0.32 }, metal: brassM, base: oakM, dark: walnutM,
    sign: 0xf8f5ee, lamp: 0xffd68a, hero: golf,
    floor: { c: 0x4fae66 }, wall: { c: 0xeeebe2 }, wallTop: woodM(0xb98d5c, 0x8f6336),
    pole: [0xfff1d6, 0xd2433f], flag: { c: 0xd2433f }, earth: EARTH,
  },
  {
    id: 'meadow-b', theme: 'meadow', name: 'Bauernhof',
    body: { c: 0xb7372c, c2: 0x7f2119, p: 'wood', s: 1.6, rough: 0.7 }, accent: { c: 0xf5efe0, rough: 0.5 }, metal: iron, base: woodM(0xd9b56a, 0xa67c35), dark: woodM(0xf2ead8, 0xc9bda2),
    sign: 0xb7372c, badge: 0xb7372c, lamp: 0xffd24a, hero: apple,
    floor: { c: 0x6fb04a, c2: 0x5e9c3e, p: 'checker', s: 0.66 }, wall: { c: 0xb7372c, c2: 0x7f2119, p: 'planks', s: 3.4 }, wallTop: { c: 0xf5efe0 },
    ornaments: [{ every: 2.6, make: [() => group(...[0, 0.52, 1.04, 1.56, 2.08].map((x) => group(M(rbox(0.12, 0.42, 0.05, 0.015), { c: 0xf5efe0 }, x, 0.2, 0), at(M(rbox(0.085, 0.085, 0.05, 0.01), { c: 0xf5efe0 }), x, 0.41, 0, 0, 0, Math.PI / 4))), M(rbox(2.6, 0.07, 0.04, 0.01), { c: 0xf5efe0 }, 1.3, 0.13, 0.04), M(rbox(2.6, 0.07, 0.04, 0.01), { c: 0xf5efe0 }, 1.3, 0.3, 0.04))], span: true }],
    pole: [0xf5efe0, 0xb7372c], flag: { c: 0xb7372c, c2: 0xf5efe0, p: 'checker', s: 14 }, earth: [0x8d5f3b, 0x55371f],
  },
  {
    id: 'meadow-c', theme: 'meadow', name: 'Honiggarten',
    body: { c: 0xf6bc3a, c2: 0xc77f14, p: 'honey', s: 6.5, rough: 0.35 }, accent: { c: 0x3b2a1e, rough: 0.4 }, metal: gold, base: woodM(0xe8cf9a, 0xbf9a5c), dark: woodM(0x9a6a3a, 0x5f3d1c),
    sign: 0xffcf4d, badge: 0x3b2a1e, lamp: 0xffe07a, hero: skep,
    floor: { c: 0x57b35c }, wall: { c: 0xf3c04a, c2: 0xb87415, p: 'honey', s: 3.6 }, wallTop: woodM(0xe8cf9a, 0xbf9a5c),
    ornaments: [{ every: 2.2, make: [() => planter([0xff7eb0, 0xffffff, 0xa86be0, 0xff7eb0, 0xffffff], woodM(0xd9b77c, 0xa67c44)), () => planter([0xffffff, 0xf25c54, 0xffd24a, 0xf25c54, 0xffffff], woodM(0xd9b77c, 0xa67c44))] }],
    pole: [0xffcf4d, 0x3b2a1e], flag: { c: 0xf6bc3a, c2: 0x3b2a1e, p: 'bands', s: 9 }, earth: EARTH,
  },
  // ===== Herbstwald =====
  {
    id: 'autumn-a', theme: 'autumn', name: 'Kürbisfest',
    body: { c: 0xf07f1e, c2: 0xc95c0c, p: 'wedges', s: 12, rough: 0.45 }, accent: { c: 0x43254f, rough: 0.35 }, metal: { c: 0x8fae3c, rough: 0.45 }, base: woodM(0x7a4e2c, 0x3f2412), dark: woodM(0x4a2f22, 0x241510),
    sign: 0xffa53a, signGlow: 0.25, badge: 0x43254f, lamp: 0xffb03a, hero: pumpkin,
    floor: { c: 0x5f8f3e, c2: 0xe08a2a, c3: 0xc4431f, p: 'leaves', s: 0.95 }, wall: { c: 0x5a3824, c2: 0x2e1a10, p: 'planks', s: 3 }, wallTop: woodM(0x43254f, 0x2b1535),
    ornaments: [{ every: 2.4, make: [() => { const p = pumpkin(0.21); p.position.y = 0.17; return p; }, () => group(at(pumpkin(0.14, 0xf3a83a), -0.2, 0.11, 0), at(pumpkin(0.17, 0xe2641a), 0.12, 0.14, 0)), () => { const p = pumpkin(0.18, 0xf2e3c2, 0x7f8a4a); p.position.y = 0.15; return p; }] }],
    pole: [0xf07f1e, 0x43254f], flag: { c: 0xf07f1e, c2: 0x43254f, p: 'stripes', s: 5 }, earth: [0x6b4329, 0x36200f],
  },
  {
    id: 'autumn-b', theme: 'autumn', name: 'Holzfäller',
    body: { c: 0xb3261f, c2: 0x201a1a, c3: 0xe9d9b0, p: 'plaid', s: 5, rough: 0.9 }, accent: { c: 0x24493a, rough: 0.5 }, metal: iron, base: woodM(0xd6a46a, 0x96653a), dark: woodM(0x6a452a, 0x3a2416),
    sign: 0xf0dfb8, badge: 0xb3261f, lamp: 0xffcf7a, hero: logEnd,
    floor: { c: 0x4c8a4a }, wall: { c: 0x4a2f1c }, wallTop: { c: 0x4a2f1c },
    rails: [{ m: woodM(0x9b6a40, 0x5a381d, { s: 1.1 }), r: 0.15, y: 0.26, off: 0.06 }, { m: woodM(0xa87548, 0x643f22, { s: 1.1 }), r: 0.15, y: 0.86, off: 0.06 }],
    ornaments: [{ every: 3.4, make: [() => group(M(cyl(0.12, 0.12, 0.95, 16), { c: 0x6a452a, c2: 0x3a2416, p: 'wedges', s: 18, rough: 0.9 }, 0, 0.02, 0.06), M(cyl(0.11, 0.11, 0.02, 20), { c: 0xe5bd86 }, 0, 0.5, 0.06, false), M(hoop(0.06, 0.008), { c: 0x9b6a3a }, 0, 0.51, 0.06, false))] }],
    pole: [0xf0dfb8, 0x24493a], flag: { c: 0xb3261f, c2: 0x201a1a, c3: 0xe9d9b0, p: 'plaid', s: 7 }, earth: [0x7a5233, 0x412815],
  },
  {
    id: 'autumn-c', theme: 'autumn', name: 'Eichel und Kupfer',
    body: { c: 0xf4e8d2, rough: 0.35 }, accent: { c: 0x7c2230, rough: 0.3 }, metal: copper, base: woodM(0x8d5530, 0x4f2b14), dark: woodM(0x5f3520, 0x331a0d),
    sign: 0xf4d9a8, badge: 0x7c2230, lamp: 0xffb765, hero: acorn,
    floor: { c: 0x7a9440 }, wall: { c: 0xf4e8d2, c2: 0xd98a3a, c3: 0x9c2f2a, p: 'leaves', s: 2.1 }, wallTop: { c: 0x7c2230 },
    rails: [{ m: { c: 0xc9764a }, r: 0.06, y: 1.02, off: -0.02 }],
    ornaments: [{ every: 3.2, make: [() => { const a = acorn(0.16); a.position.y = 0.28; return group(M(cyl(0.1, 0.13, 0.12, 20), copper, 0, 0.05, 0), a); }] }],
    pole: [0xf4e8d2, 0x7c2230], flag: { c: 0x7c2230, c2: 0xf0a04a, c3: 0xf4d9a8, p: 'leaves', s: 7 }, earth: [0x80502f, 0x452712],
  },
  // ===== Winterwald =====
  {
    id: 'winter-a', theme: 'winter', name: 'Zuckerstange',
    body: { c: 0xfaf6f2, c2: 0xd4202c, p: 'stripes', s: 3.4, rough: 0.18 }, accent: { c: 0x1f8a5b, rough: 0.22 }, metal: gold, base: { c: 0xb5713a, c2: 0x9a5a2a, p: 'speck', s: 1, rough: 0.8 }, dark: { c: 0xd4202c, rough: 0.2 },
    sign: 0xffffff, badge: 0xd4202c, lamp: 0xffe9a8, hero: peppermint,
    plate: (r) => group(M(cyl(r, r + 0.03, 0.07, 40), { c: 0xb5713a, c2: 0x9a5a2a, p: 'speck', s: 1, rough: 0.8 }, 0, 0.035, 0, false), ...ring(Math.max(10, Math.round(r * 36)), (a) => M(S(0.035, 8, 6), { c: 0xfffaf4, rough: 0.6 }, Math.cos(a) * (r - 0.03), 0.075, Math.sin(a) * (r - 0.03), false))),
    floor: { c: 0x3fae86, c2: 0x55bd98, p: 'checker', s: 0.66 }, wall: { c: 0xb5713a, c2: 0x8f5226, p: 'speck', s: 1 }, wallTop: { c: 0xfffaf4 },
    rails: [{ m: { c: 0xfaf6f2, c2: 0xd4202c, p: 'stripes', s: 2.2 }, r: 0.145, y: 1, off: 0.03 }],
    ornaments: [{ every: 3.6, make: [() => { const c = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const a = (i / 8) * Math.PI; return new THREE.Vector3(0.17 - Math.cos(a) * 0.17, 0.72 + Math.sin(a) * 0.17, 0); }); return group(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 0.4, 0), ...c, new THREE.Vector3(0.34, 0.62, 0)]), 40, 0.055, 12), { c: 0xfaf6f2, c2: 0xd4202c, p: 'stripes', s: 7, rough: 0.2 }), ...[-1, 1].map((s) => at(M(S(0.09, 10, 8).scale(1.3, 0.8, 0.5), { c: 0x1f8a5b }), s * 0.1, 0.32, -0.05, 0, 0, s * 0.4)), M(S(0.045, 10, 8), { c: 0x1f8a5b }, 0, 0.32, -0.07)); }, () => group(M(new THREE.SphereGeometry(0.17, 18, 10, 0, Math.PI * 2, 0, 1.7), { c: 0xe94f7c, rough: 0.5 }, 0, 0.15, 0), M(hoop(0.165, 0.025), { c: 0xfffaf4 }, 0, 0.13, 0))] }],
    pole: [0xffffff, 0xd4202c], flag: { c: 0xd4202c, c2: 0xffffff, p: 'stripes', s: 5 }, earth: [0x9a6238, 0x5b3417],
  },
  {
    id: 'winter-b', theme: 'winter', name: 'Eispalast',
    body: { c: 0xd9f3ff, c2: 0xffffff, p: 'crackle', s: 3, rough: 0.08, metal: 0.1, shine: 0.12 }, accent: { c: 0x2a63b8, c2: 0x5fa4e6, p: 'crackle', s: 2.4, rough: 0.12, metal: 0.2 }, metal: silver, base: { c: 0x9fd4ef, c2: 0xe9faff, p: 'crackle', s: 2.4, rough: 0.12, shine: 0.08 }, dark: { c: 0x6fb2dd, c2: 0xcdeeff, p: 'crackle', s: 2.4, rough: 0.15 },
    sign: 0xeafaff, signGlow: 0.3, badge: 0x2a63b8, lamp: 0x9fe8ff, hero: iceCrystal,
    floor: { c: 0x3c86b4, c2: 0x74b6d8, p: 'crackle', s: 0.8 }, wall: { c: 0xbfe6f7, c2: 0x7fbfe0, c3: 0x7fbfe0, p: 'bricks', s: 1.7, shine: 0.1 }, wallTop: { c: 0xf4fbff },
    ornaments: [{ every: 1.7, make: [() => group(...[[0, 0.62, 0.11, 0], [0.13, 0.42, 0.085, -0.35], [-0.14, 0.36, 0.08, 0.4]].map(([x, h, r, z]) => at(M(new THREE.ConeGeometry(r, h, 6), { c: 0xb8e8ff, c2: 0xffffff, p: 'crackle', s: 5, rough: 0.08, shine: 0.25 }), x, h / 2 - 0.03, 0, 0, 0, z))), () => mound(0.24)], vary: true }],
    pole: [0xffffff, 0x5fa4e6], flag: { c: 0x2a63b8, c2: 0xeafaff, p: 'nordic', s: 13 }, earth: [0xa9d3e6, 0x5b8fb3],
  },
  {
    id: 'winter-c', theme: 'winter', name: 'Almhütte',
    body: { c: 0xb3262b, c2: 0xf6f1e6, p: 'nordic', s: 7, rough: 0.95 }, accent: { c: 0x23483a, rough: 0.6 }, metal: brassM, base: woodM(0x9a6638, 0x5a3719, { top: SNOW }), dark: woodM(0x6d4526, 0x3b2311, { top: SNOW }),
    sign: 0xf6f1e6, badge: 0xb3262b, lamp: 0xffd27a, hero: snowHead,
    plate: (r) => group(M(cyl(r, r + 0.04, 0.05, 40), woodM(0x9a6638, 0x5a3719), 0, 0.025, 0, false), ...ring(Math.max(7, Math.round(r * 16)), (a, i) => M(S(0.07 + (i % 3) * 0.018, 10, 8).scale(1.4, 0.7, 1.4), { c: SNOW, rough: 0.95 }, Math.cos(a) * r, 0.03, Math.sin(a) * r, false))),
    floor: { c: 0x3f8a5c }, wall: { c: 0x7a4d2b, c2: 0x42270f, p: 'planks', s: 3 }, wallTop: { c: SNOW },
    rails: [{ m: { c: SNOW }, r: 0.13, y: 1, off: 0.03 }],
    ornaments: [{ every: 2.8, span: true, make: [() => group(M(cyl(0.035, 0.04, 0.8, 10), woodM(0x6d4526, 0x3b2311), 0, 0.35, 0), M(S(0.065, 10, 8), { c: SNOW }, 0, 0.76, 0), chain(2.8, 8, 0.2, 0.7, (i, x, y) => M(S(0.05, 10, 8), { c: [0xffcf6a, 0xff6a5a, 0x7ad38a, 0x7ab8ff][i % 4], shine: 0.9 }, x, y - 0.04, 0, false), { c: 0x23362e }))] }],
    pole: [0xf6f1e6, 0xb3262b], flag: { c: 0xb3262b, c2: 0xf6f1e6, p: 'nordic', s: 13 }, earth: [0x7a5a44, 0x46301f],
  },
  // ===== Tropeninsel =====
  {
    id: 'island-a', theme: 'island', name: 'Tiki',
    body: { c: 0x8c5428, c2: 0xe9c27a, p: 'zigzag', s: 4.4, rough: 0.75 }, accent: { c: 0x16a39a, rough: 0.35 }, metal: { c: 0xf0a62e, rough: 0.5 }, base: { c: 0xd8b566, c2: 0x9c7a34, c3: 0xe9cf8e, p: 'bamboo', s: 4, rough: 0.5 }, dark: woodM(0x63371b, 0x33190a),
    sign: 0xffe08a, badge: 0x8c5428, lamp: 0xff9b3a, hero: coconut,
    floor: { c: 0x46b06a }, wall: { c: 0x6b3f1f, c2: 0xe0a64a, c3: 0x16a39a, p: 'zigzag', s: 3.6 }, wallTop: woodM(0x63371b, 0x33190a),
    rails: [{ m: { c: 0xd8b566, c2: 0x8f6f2c, c3: 0xe9cf8e, p: 'bambooX', s: 1.6 }, r: 0.11, y: 1.05, off: 0.02 }],
    ornaments: [{ every: 3.8, make: [() => group(M(cyl(0.05, 0.05, 0.75, 12), { c: 0xd8b566, c2: 0x8f6f2c, p: 'bamboo', s: 4 }, 0, 0.36, 0.02), M(cyl(0.11, 0.06, 0.2, 14), woodM(0x63371b, 0x33190a), 0, 0.8, 0.02), M(new THREE.ConeGeometry(0.085, 0.3, 10), { c: 0xff9b2a, shine: 1 }, 0, 1.02, 0.02, false), M(new THREE.ConeGeometry(0.05, 0.18, 8), { c: 0xffe27a, shine: 1 }, 0, 0.98, -0.03, false)), () => { const c = coconut(0.15); c.position.y = 0.24; return c; }] }],
    pole: [0xffe08a, 0x16a39a], flag: { c: 0x16a39a, c2: 0xffe08a, p: 'zigzag', s: 7 }, earth: [0xc79a5c, 0x7d5630],
  },
  {
    id: 'island-b', theme: 'island', name: 'Strandbad',
    body: { c: 0xfbfbf6, c2: 0x2b8fd6, p: 'stripes', s: 3, rough: 0.3 }, accent: { c: 0x1f77bd, rough: 0.28 }, metal: { c: 0xf6c22f, rough: 0.35 }, base: woodM(0xe9d3a6, 0xc2a26a), dark: { c: 0xe8503f, rough: 0.35 },
    sign: 0xffffff, badge: 0xe23b3b, lamp: 0xffe066, hero: beachball,
    floor: { c: 0x37b3a4, c2: 0x4cc4b5, p: 'scales', s: 0.8 }, wall: { c: 0xfbfbf6, c2: 0x2b8fd6, p: 'stripes', s: 1.25 }, wallTop: { c: 0xfbfbf6 },
    rails: [{ m: { c: 0xf2e3bd, c2: 0xc7a86c, p: 'rope', s: 9 }, r: 0.085, y: 1.05 }],
    ornaments: [{ every: 3.4, make: [() => group(...ring(8, (_, i) => at(M(new THREE.TorusGeometry(0.22, 0.075, 12, 8, Math.PI / 4), { c: i % 2 ? 0xffffff : 0xe8402f, rough: 0.35 }), 0, 0.33, 0, 0, 0, (i * Math.PI) / 4))), () => { const b = beachball(0.18); b.position.y = 0.24; b.rotation.z = 0.4; return b; }] }],
    pole: [0xffffff, 0xe23b3b], flag: { c: 0xe23b3b, c2: 0xf6c22f, p: 'bands', s: 6 }, earth: [0xe0c48c, 0xa98953],
  },
  {
    id: 'island-c', theme: 'island', name: 'Piratenschatz',
    body: woodM(0x7b4c2a, 0x3d2110), accent: { c: 0x20242c, rough: 0.4 }, metal: gold, base: woodM(0x9c6a3c, 0x54341a), dark: woodM(0x4a2b18, 0x22120a),
    sign: 0xe9bf55, badge: 0x20242c, lamp: 0xffc64a, hero: skull,
    floor: { c: 0xb98a55, c2: 0x8a6034, c3: 0x5a3b1e, p: 'planks', s: 1.6 }, wall: { c: 0x5c3820, c2: 0x2c190c, p: 'planks', s: 3 }, wallTop: { c: 0xd9a83f },
    ornaments: [{ every: 2.6, span: true, make: [() => group(M(cyl(0.07, 0.09, 0.62, 14), woodM(0x7b4c2a, 0x3d2110), 0, 0.22, 0), M(S(0.1, 14, 10), gold, 0, 0.57, 0), M(hoop(0.082, 0.02), gold, 0, 0.36, 0), chain(2.6, 0, 0.16, 0.4, () => group(), { c: 0xd8bd86, c2: 0x9a7a44, p: 'stripes', s: 14 }), (() => { const r = chain(2.6, 0, 0.16, 0.4, () => group(), { c: 0xd8bd86, c2: 0x9a7a44, p: 'stripes', s: 14 }); r.scale.set(1, 1, 1); r.position.y = 0.02; return r; })())] }],
    pole: [0x4a2b18, 0xd9a83f], flag: { c: 0x17191e, c2: 0xf1ead6, p: 'dots', s: 9 }, earth: [0x5a3a24, 0x2c1a0f],
  },
  // ===== Wüstencanyon =====
  {
    id: 'desert-a', theme: 'desert', name: 'Wilder Westen',
    body: woodM(0xb98a5e, 0x74502f), accent: { c: 0x9a5a30, c2: 0x7a4322, p: 'speck', s: 1.4, rough: 0.75 }, metal: brassM, base: woodM(0x8f6a4a, 0x553a24), dark: woodM(0x5e4028, 0x301e11),
    sign: 0xf3dfb0, badge: 0x7a3a1a, lamp: 0xffc873, hero: sheriff,
    floor: { c: 0x86a04e }, wall: { c: 0xa27a54, c2: 0x5f4026, p: 'planks', s: 2.6 }, wallTop: woodM(0x74502f, 0x452c18),
    ornaments: [{ every: 2.8, span: true, make: [() => group(post(woodM(0x74502f, 0x452c18), 0.7, 0.13), chain(2.8, 0, 0.12, 0.46, () => group(), { c: 0xd9bb85, c2: 0x9c7a48, p: 'stripes', s: 14 }), at(M(star5(0.13, 0.03), gold), 0, 0.36, -0.095)), () => group(post(woodM(0x74502f, 0x452c18), 0.7, 0.13), chain(2.8, 0, 0.12, 0.46, () => group(), { c: 0xd9bb85, c2: 0x9c7a48, p: 'stripes', s: 14 }), at(M(new THREE.TorusGeometry(0.11, 0.028, 8, 20, 4.6), iron), 0, 0.34, -0.08, 0, 0, 2.4))] }],
    pole: [0xf3dfb0, 0x9a5a30], flag: { c: 0xb8332c, c2: 0xf3dfb0, p: 'dots', s: 15 }, earth: [0xb77446, 0x7c4526],
  },
  {
    id: 'desert-b', theme: 'desert', name: 'Pharao',
    body: { c: 0xe8cf9c, c2: 0xb8965a, p: 'bricks', s: 2.6, rough: 0.85 }, accent: { c: 0x1f4fa8, c2: 0x3d86d6, p: 'speck', s: 1, rough: 0.2 }, metal: gold, base: { c: 0xd9b878, c2: 0xb08c4c, p: 'speck', s: 1.4, rough: 0.9 }, dark: { c: 0x178f8a, rough: 0.3 },
    sign: 0xf0c552, badge: 0x1f4fa8, lamp: 0xffd96a, hero: scarab,
    floor: { c: 0x2f9a8a }, wall: { c: 0xe3c68c, c2: 0xa88448, p: 'bricks', s: 1.5 }, wallTop: { c: 0x1f4fa8, c2: 0xe8b93e, p: 'stripes', s: 1.1 },
    rails: [{ m: { c: 0xe8b93e }, r: 0.05, y: 0.98, off: -0.09 }],
    ornaments: [{ every: 3.4, make: [() => { const geo = cyl(0.05, 0.17, 0.85, 4).rotateY(Math.PI / 4); return group(M(rbox(0.36, 0.1, 0.3, 0.02), { c: 0xd9b878 }, 0, 0.05, 0), M(geo, { c: 0xe8cf9c, c2: 0xb8965a, p: 'bricks', s: 5, rough: 0.85 }, 0, 0.5, 0), M(new THREE.ConeGeometry(0.075, 0.13, 4).rotateY(Math.PI / 4), gold, 0, 0.99, 0)); }, () => group(M(rbox(0.36, 0.1, 0.3, 0.02), { c: 0xd9b878 }, 0, 0.05, 0), at(scarab(0.14), 0, 0.24, 0))] }],
    pole: [0xe8b93e, 0x1f4fa8], flag: { c: 0x1f4fa8, c2: 0xe8b93e, p: 'zigzag', s: 6 }, earth: [0xd3a765, 0x94683a],
  },
  {
    id: 'desert-c', theme: 'desert', name: 'Fiesta',
    body: { c: 0xf0418f, c2: 0xffd23f, c3: 0x18b5b0, p: 'zigzag', s: 4, rough: 0.5 }, accent: { c: 0x11938f, rough: 0.35 }, metal: { c: 0xffc02e, rough: 0.4 }, base: { c: 0xd2693c, c2: 0xb04f28, p: 'speck', s: 1.2, rough: 0.85 }, dark: { c: 0x8a2f6b, rough: 0.5 },
    sign: 0xffd23f, badge: 0xf0418f, lamp: 0xffe04a, hero: cactusBall,
    floor: { c: 0x58a854 }, wall: { c: 0xf4e3c8, c2: 0xe2542f, c3: 0x11938f, p: 'zigzag', s: 3 }, wallTop: { c: 0xd2693c },
    ornaments: [{ every: 3, span: true, make: [() => group(M(cyl(0.035, 0.035, 0.95, 10), { c: 0x8a2f6b }, 0, 0.42, 0), M(S(0.07, 10, 8), { c: 0xffc02e }, 0, 0.92, 0), chain(3, 11, 0.2, 0.86, (i, x, y) => pennant([0xf0418f, 0xffd23f, 0x18b5b0, 0xe2542f, 0x8a4fc4][i % 5], x, y, 0.24), { c: 0xfdf3dc }))] }],
    pole: [0xffd23f, 0xf0418f], flag: { c: 0x18b5b0, c2: 0xf0418f, c3: 0xffd23f, p: 'zigzag', s: 7 }, earth: [0xc4683c, 0x7f3c1e],
  },
  // ===== Kirschblütengarten =====
  {
    id: 'sakura-a', theme: 'sakura', name: 'Schreintor',
    body: { c: 0xd8382a, rough: 0.22 }, accent: { c: 0x1f1c20, rough: 0.18 }, metal: gold, base: { c: 0x2a2527, rough: 0.2 }, dark: { c: 0x9c211a, rough: 0.25 },
    sign: 0xf0c25a, badge: 0xd8382a, lamp: 0xffd890, hero: lantern,
    floor: { c: 0x5da65a }, wall: { c: 0xd8382a }, wallTop: { c: 0x1f1c20 },
    rails: [{ m: { c: 0x2a2629 }, r: 0.1, y: 1.06 }],
    ornaments: [{ every: 2.9, make: [() => group(M(cyl(0.065, 0.075, 0.55, 14), { c: 0xd8382a, rough: 0.25 }, 0, 0.22, 0), M(cyl(0.085, 0.085, 0.1, 14), { c: 0x1f1c20 }, 0, 0.06, 0), M(cyl(0.05, 0.1, 0.06, 14), gold, 0, 0.51, 0), M(S(0.065, 12, 8).scale(1, 1.3, 1), gold, 0, 0.6, 0)), () => { const l = lantern(0.17); l.position.y = 0.36; return l; }] }],
    pole: [0x1f1c20, 0xd8382a], flag: { c: 0xfaf4ea, c2: 0xd8382a, p: 'dots', s: 4 }, earth: [0x6d6a66, 0x3f3b3a],
  },
  {
    id: 'sakura-b', theme: 'sakura', name: 'Zen-Garten',
    body: { c: 0xb9beb8, c2: 0xd3d7d1, c3: 0x868d8f, p: 'speck', s: 1.3, rough: 0.9 }, accent: { c: 0x4e7f3e, c2: 0x6fa352, p: 'speck', s: 1.2, rough: 0.95 }, metal: { c: 0xc7a867, c2: 0x8d7436, p: 'bambooX', s: 4, rough: 0.5 }, base: { c: 0x8b9291, c2: 0xc9cdc8, c3: 0x5c6466, p: 'speck', s: 1.3, rough: 0.92 }, dark: { c: 0xb8c46a, c2: 0x74803a, c3: 0xd3dc92, p: 'bamboo', s: 3.4, rough: 0.5 },
    sign: 0xf2eedd, badge: 0x4e7f3e, lamp: 0xfff0b8, hero: stones,
    floor: { c: 0x86b266, c2: 0x74a155, p: 'rake', s: 1.7 }, wall: { c: 0x9aa09d, c2: 0xb4b9b4, c3: 0x7c8385, p: 'speck', s: 0.8 }, wallTop: { c: 0x7da34f, c2: 0x618a3a, p: 'speck', s: 0.7 },
    rails: [{ m: { c: 0xb8c46a, c2: 0x6f7a36, c3: 0xd3dc92, p: 'bambooX', s: 1.5 }, r: 0.09, y: 1.5 }],
    ornaments: [{ every: 2.2, make: [() => group(M(cyl(0.075, 0.075, 0.5, 14), { c: 0xb8c46a, c2: 0x6f7a36, c3: 0xd3dc92, p: 'bamboo', s: 4.5 }, 0, 0.18, 0), at(M(hoop(0.105, 0.022), { c: 0x3a2f22 }), 0, 0.24, 0, 0.5)), () => { const s = stones(0.13); s.position.set(0, 0.1, 0); return s; }] }],
    pole: [0xf2eedd, 0x4e7f3e], flag: { c: 0xf2eedd, c2: 0x4e7f3e, p: 'scales', s: 6 }, earth: [0x7d8280, 0x4a5050],
  },
  {
    id: 'sakura-c', theme: 'sakura', name: 'Blütenpapier',
    body: { c: 0xfff4f5, c2: 0xf5a3bf, c3: 0xd9467f, p: 'leaves', s: 6, rough: 0.6 }, accent: { c: 0xd9467f, c2: 0xe978a2, p: 'scales', s: 5, rough: 0.5 }, metal: gold, base: woodM(0xf0d7bd, 0xd0a888), dark: woodM(0xa4586a, 0x733646),
    sign: 0xfff4f5, badge: 0xd9467f, lamp: 0xffe3a8, hero: temari,
    floor: { c: 0x7cbd74, c2: 0xffc3d6, c3: 0xffe6ee, p: 'leaves', s: 1.25 }, wall: { c: 0xffeef2, c2: 0xf29ab8, p: 'scales', s: 2.2 }, wallTop: { c: 0xd9467f },
    ornaments: [{ every: 1.9, make: [() => group(M(cyl(0.1, 0.1, 0.42, 22), { c: 0xfff6ec, shine: 0.4 }, 0, 0.21, 0), M(cyl(0.115, 0.115, 0.04, 22), { c: 0xa4586a }, 0, 0.02, 0), M(cyl(0.115, 0.115, 0.04, 22), { c: 0xa4586a }, 0, 0.42, 0), flower(0xf58fb2, 0, 0.47, 0, 0.1)), () => group(flower(0xffb3cb, -0.2, 0.05, 0, 0.13), flower(0xf58fb2, 0.06, 0.06, 0.02, 0.16), flower(0xffffff, 0.3, 0.05, -0.02, 0.12))] }],
    pole: [0xffffff, 0xd9467f], flag: { c: 0xf8b3cb, c2: 0xffffff, c3: 0xd9467f, p: 'leaves', s: 7 }, earth: [0xb08a78, 0x6f5048],
  },
  // ===== Zauberwald bei Nacht =====
  {
    id: 'night-a', theme: 'night', name: 'Leuchtpilze',
    body: { c: 0xe6efe0, rough: 0.7, shine: 0.12 }, accent: { c: 0x159c98, c2: 0x8dfbe4, p: 'dots', s: 5, rough: 0.35, shine: 0.3 }, metal: { c: 0x7ff0d2, rough: 0.4, shine: 0.55 }, base: woodM(0x6b4d3c, 0x35241b, { top: 0x3f8a5a }), dark: woodM(0x4b352b, 0x251812, { top: 0x3f8a5a }),
    sign: 0xc8fff0, signGlow: 0.6, badge: 0x0f7d7a, lamp: 0x7dffe0, hero: shroom,
    floor: { c: 0x2f8f6a }, wall: { c: 0x5a4034, c2: 0x2b1c15, p: 'planks', s: 2.6 }, wallTop: { c: 0x3f8a5a, c2: 0x57a870, p: 'speck', s: 0.7 },
    ornaments: [{ every: 1.8, vary: true, make: [() => group(at(shroom(0.15), 0, 0.2, 0), M(cyl(0.05, 0.07, 0.2, 10), { c: 0xe6efe0, shine: 0.2 }, 0, 0.05, 0), at(shroom(0.09, { c: 0x8a5af0, shine: 0.5 }), 0.24, 0.1, 0.02)), () => group(at(shroom(0.12, { c: 0x8a5af0, shine: 0.5 }), 0, 0.15, 0), at(shroom(0.08), -0.2, 0.09, 0))] }],
    pole: [0xe6efe0, 0x159c98], flag: { c: 0x159c98, c2: 0xc8fff0, p: 'dots', s: 9, shine: 0.4 }, earth: [0x4a3a3a, 0x231b24],
  },
  {
    id: 'night-b', theme: 'night', name: 'Runen und Kristall',
    body: { c: 0x3a3354, c2: 0xb47bff, c3: 0x5a3f92, p: 'runes', s: 3.4, glow: 0x9a4dff, rough: 0.6 }, accent: { c: 0x7a3fe0, c2: 0xd7b0ff, p: 'crackle', s: 3, rough: 0.12, shine: 0.35 }, metal: { c: 0xc9b3ff, rough: 0.2, metal: 0.6, shine: 0.25 }, base: { c: 0x4a4560, c2: 0x6e6888, c3: 0x2c283c, p: 'speck', s: 1.3, rough: 0.9 }, dark: { c: 0x2c283c, rough: 0.7 },
    sign: 0xe6ccff, signGlow: 0.8, badge: 0x7a3fe0, lamp: 0xc58aff, hero: (r) => iceCrystal(r, 0xa866ff, 0.5),
    floor: { c: 0x3b3f7a, c2: 0x9c7bff, c3: 0x4c4a94, p: 'runes', s: 0.55, glow: 0x5a34c8 }, wall: { c: 0x4a4560, c2: 0x2a263a, c3: 0x2a263a, p: 'bricks', s: 1.5 }, wallTop: { c: 0x5d5778 },
    ornaments: [{ every: 2, vary: true, make: [() => group(...[[0, 0.72, 0.12, 0], [0.16, 0.46, 0.09, -0.4], [-0.15, 0.4, 0.085, 0.42]].map(([x, h, r, z]) => at(M(new THREE.ConeGeometry(r, h, 6), { c: 0xa866ff, c2: 0xf0dcff, p: 'crackle', s: 5, rough: 0.1, shine: 0.6 }), x, h / 2 - 0.03, 0, 0, 0, z))), () => group(at(M(rbox(0.26, 0.52, 0.12, 0.03), { c: 0x4a4560, c2: 0xb47bff, c3: 0x5a3f92, p: 'runes', s: 6, glow: 0xa35cff, rough: 0.8 }), 0, 0.22, 0, 0, 0.1, 0.06))] }],
    pole: [0xe6ccff, 0x7a3fe0], flag: { c: 0x7a3fe0, c2: 0xe6ccff, p: 'zigzag', s: 6, shine: 0.4 }, earth: [0x3a3550, 0x1b1828],
  },
  {
    id: 'night-c', theme: 'night', name: 'Sternwarte',
    body: { c: 0x1e2d66, c2: 0xffe9a0, p: 'stars', s: 6, glow: 0xffdf80, rough: 0.25 }, accent: { c: 0x2f4aa6, rough: 0.25 }, metal: { ...gold, shine: 0.12 }, base: { c: 0xf0ead8, c2: 0xcfc6ae, p: 'crackle', s: 1.4, rough: 0.3 }, dark: { c: 0x141d47, rough: 0.3 },
    sign: 0xffe28a, signGlow: 0.6, badge: 0x1e2d66, lamp: 0xffe28a, hero: moon,
    floor: { c: 0x2f5a94, c2: 0xffefb8, p: 'stars', s: 1.1, glow: 0xb89a50 }, wall: { c: 0x1b2758, c2: 0xffe28a, p: 'stars', s: 3.4, glow: 0xffd25a }, wallTop: { c: 0xe6b84a, shine: 0.15 },
    ornaments: [{ every: 2.8, make: [() => { const c = new THREE.Shape(); c.absarc(0, 0, 0.24, 0.9, 5.4, false); c.absarc(0.13, 0, 0.19, 4.9, 1.4, true); return group(M(cyl(0.02, 0.03, 0.3, 10), gold, 0, 0.12, 0), M(new THREE.ExtrudeGeometry(c, { depth: 0.05, bevelEnabled: false }), { c: 0xffe28a, shine: 0.7 }, 0, 0.48, -0.025)); }, () => group(M(cyl(0.02, 0.03, 0.34, 10), gold, 0, 0.12, 0), M(star5(0.19, 0.05), { c: 0xffe28a, shine: 0.7 }, 0, 0.44, -0.025))] }],
    pole: [0xf0ead8, 0x2f4aa6], flag: { c: 0x1e2d66, c2: 0xffe28a, p: 'stars', s: 9, glow: 0xffd25a }, earth: [0x2a3566, 0x121836],
  },
];

let current = DESIGNS[0];
export const design = () => current;
/** Design für alles, was ab jetzt gebaut wird */
export function setDesign(d: Design) {
  current = d;
  useDesign(d);
  Object.assign(MAP, { fairway: d.floor.c, wall: d.wall.c, wallTop: d.wallTop.c, flag: d.flag.c, earthTop: d.earth[0], earthBottom: d.earth[1] });
  SURFACES.grass.color = d.floor.c;
  SURFACES.wall.color = d.wall.c;
}
setDesign(current);
