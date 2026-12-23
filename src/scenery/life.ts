// Bewegtes in der Landschaft: Rauch aus Schornsteinen, Enten, Schwäne, Kois und Eisläufer auf den Teichen,
// Boote und Delfine vor der Insel, rollende Steppenläufer. Alles hängt nur von Startwert und Uhrzeit ab.
import * as THREE from 'three';
import { flatShape, type Live, type World } from './animals';
import { blob, box, cone, cyl, join, mulberry, part, tube, type Geo } from './geo';
import { figure } from './people';

export type PondLife = 'duck' | 'swan' | 'koi' | 'skater' | 'bubble';

interface Smoke {
  /** [unten, oben] */
  color: [number, number];
  size: number;
  rise: number;
  drift: number;
}
const SMOKE: Record<string, Smoke> = {
  winter: { color: [0xdfe6ec, 0xffffff], size: 0.3, rise: 3.2, drift: 1.3 },
  volcano: { color: [0x5a4448, 0x8d7478], size: 0.42, rise: 3, drift: 1 },
  night: { color: [0x6a78a8, 0xa8b4dc], size: 0.24, rise: 2, drift: 0.7 },
  // Luftblasen
  reef: { color: [0xbfeef8, 0xffffff], size: 0.1, rise: 5, drift: 0.25 },
};
const CHIMNEY: Smoke = { color: [0xc9c9c6, 0xf4f3ef], size: 0.27, rise: 3, drift: 1.2 };

const EYE = 0x1b1a18;
const duck = (body: number, belly: number, head: number): Geo =>
  join(
    part(blob(0.2, 0, 0.06, 0, 1, 0, 0.75).scale(0.8, 1, 1.35), belly, body),
    part(cone(0.07, 0.2, 0, 0, 0, 5).rotateX(-1.1).translate(0, 0.14, -0.24), body),
    part(tube([[0, 0.1, 0.17], [0, 0.25, 0.22]], 0.055, 0.05, 6), 0xffffff, head),
    part(blob(0.09, 0, 0.31, 0.24, 1, 0), head),
    part(box(0.07, 0.025, 0.11, 0, 0.28, 0.35), 0xf0a030),
    [-1, 1].flatMap((s) => [part(blob(0.071, 0, 0, 0, 1, 0).scale(0.4, 0.8, 1.9).translate(s * 0.15, 0.1, -0.03), body), part(blob(0.014, s * 0.065, 0.335, 0.29, 0, 0), EYE)]),
  );
const swan = (): Geo =>
  join(
    part(blob(0.28, 0, 0.08, 0, 1, 0, 0.75).scale(0.8, 1, 1.45), 0xd3dcef, 0xffffff),
    [-1, 1].map((s) => part(blob(0.18, 0, 0, 0, 1, 0).scale(0.35, 0.9, 1.6).rotateX(0.35).translate(s * 0.17, 0.2, -0.1), 0xe4eaf8, 0xffffff)),
    part(tube([[0, 0.12, 0.32], [0, 0.32, 0.44], [0, 0.52, 0.38], [0, 0.66, 0.42]], 0.07, 0.045, 7), 0xf0f4ff),
    part(blob(0.075, 0, 0.68, 0.45, 1, 0), 0xffffff),
    part(cone(0.03, 0.12, 0, 0, 0, 5).rotateX(Math.PI / 2).translate(0, 0.66, 0.56), 0xf0903a),
    [-1, 1].map((s) => part(blob(0.014, s * 0.055, 0.7, 0.5, 0, 0), EYE)),
  );
const koi = (a: number, b: number): Geo =>
  join(
    part(blob(0.12, 0, 0, 0, 1, 0).scale(0.75, 0.12, 2.1), a),
    part(blob(0.075, 0.015, 0.008, 0.06, 1, 0.2).scale(1, 0.1, 1.2), b),
    part(blob(0.071, -0.01, 0.008, -0.13, 1, 0.2).scale(0.8, 0.1, 1), b),
    part(flatShape([[0, 0], [0.1, -0.16], [0, -0.1], [-0.1, -0.16]]).translate(0, 0, -0.23), a),
    [-1, 1].map((s) => part(flatShape([[0, 0.04], [s * 0.13, -0.06], [0, -0.05]]).translate(s * 0.07, 0, 0.09), b)),
  );
const skater = (shirt: number, hat: number): Geo => join(figure({ shirt, trousers: 0x2f3a4a, hat: 'beanie', hatColor: hat, arms: 'wide' }), [-1, 1].map((s) => part(box(0.03, 0.04, 0.24, s * 0.07, -0.03, 0.02), 0xc9d4da)), part(tube([[0, 0.56, 0.1], [0.06, 0.52, -0.12], [0.1, 0.5, -0.36]], 0.045, 0.03, 5), hat));

const boat = (hull: number, sailA: number, sailB: number): Geo => {
  const tri = (s: [number, number][], z: number, c: number) => part(new THREE.ShapeGeometry(new THREE.Shape(s.map(([x, y]) => new THREE.Vector2(x, y)))).rotateY(-Math.PI / 2).translate(z, 0, 0), c);
  return join(
    part(blob(1, 0, 0, 0, 2, 0).scale(0.68, 0.62, 1.95).translate(0, 0.1, 0), hull, 0xf6f1e6),
    part(box(0.95, 0.08, 2.7, 0, 0.5, 0), 0x9a6b45, 0xc79a68),
    part(box(0.7, 0.32, 0.9, 0, 0.55, -0.45), 0xf6f1e6),
    [-1, 1].map((s) => part(box(0.02, 0.13, 0.5, s * 0.355, 0.64, -0.45), 0x35566b)),
    part(cyl(0.05, 0.07, 4.4, 0, 0.45, 0.2, 7), 0x7a5133, 0xb98652),
    part(tube([[0, 1.05, 0.2], [0, 1.05, -1.6]], 0.035, 0.035, 5), 0x9a6b45),
    [0, 1, 2, 3].map((i) => { const y0 = 1.15 + i * 0.85, y1 = y0 + 0.85, w = (y: number) => 1.65 * (1 - (y - 1.15) / 3.45); return tri([[0.15, y0], [0.15 - w(y0), y0], [0.15 - w(y1), y1], [0.15, y1]], 0.02, i % 2 ? sailB : sailA); }),
    tri([[0.32, 1], [1.7, 0.75], [0.32, 4]], 0, 0xfdfaf2),
    part(flatShape([[0, 0], [0, -0.45], [0.22, -0.2]]).rotateZ(Math.PI / 2).translate(0, 4.75, 0.2), hull),
    [0, 1].map((i) => part(new THREE.TorusGeometry(0.13, 0.04, 5, 10).rotateY(Math.PI / 2).translate(i ? 0.67 : -0.67, 0.3, 0.3), 0xf07040)),
    // Segler am Heck
    figure({ shirt: hull, trousers: 0x3a4a5a, hat: 'straw', arms: 'down' }).scale(1.25, 1.25, 1.25).translate(0, 0.52, -1.25),
  );
};
const dolphin = (): Geo =>
  join(
    part(tube([[0, -0.12, -1], [0, 0.03, -0.55], [0, 0.1, 0], [0, 0.03, 0.55]], 0.07, 0.24, 8), 0xdfeaf0, 0x4f7a96),
    part(blob(0.27, 0, 0.04, 0.45, 1, 0, 0.9).scale(0.85, 1, 1.5), 0xe9f2f6, 0x4f7a96),
    part(new THREE.CylinderGeometry(0.05, 0.1, 0.3, 6).rotateX(Math.PI / 2).translate(0, -0.03, 0.92), 0x8fb0c4),
    part(new THREE.ConeGeometry(0.12, 0.34, 3).rotateX(-0.5).translate(0, 0.36, -0.05), 0x44708c),
    [-1, 1].flatMap((s) => [part(flatShape([[0, 0.1], [s * 0.42, -0.16], [0, -0.12]]).rotateZ(-s * 0.4).translate(s * 0.15, -0.06, 0.25), 0x44708c), part(flatShape([[0, 0.1], [s * 0.36, -0.2], [0, -0.08]]).translate(0, -0.13, -1.03), 0x44708c), part(blob(0.025, s * 0.17, 0.08, 0.7, 0, 0), EYE)]),
  );
const tumbleweed = (): Geo =>
  join(Array.from({ length: 15 }, (_, i) => part(new THREE.TorusGeometry(0.3 + (i % 3) * 0.05, 0.014, 3, 9, 4.6).rotateX(i * 1.1).rotateY(i * 2.3), i % 2 ? 0x9a7638 : 0x7c5c2c, i % 3 ? 0xd4b06a : 0xb8924c)));

export interface Extras {
  /** Schornsteine */
  chimneys: THREE.Vector3[];
  ponds: { x: number; z: number; r: number; y: number }[];
  pondLife?: PondLife;
  /** Meer rund um die Insel */
  sea?: { center: THREE.Vector2; y: number; isSea: (x: number, z: number) => boolean; reach: number };
  tumbleweeds?: number;
}

export function buildLife(themeId: string, seed: number, world: World, o: Extras): Live {
  const group = new THREE.Group();
  const rand = mulberry(seed ^ 0x21fe);
  const owned: { dispose: () => void }[] = [];
  const updates: ((t: number) => void)[] = [];
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  const WHITE = new THREE.Color(1, 1, 1);
  const instances = (geo: Geo, n: number, shadow: boolean, mat = world.material) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) m.setColorAt(i, WHITE);
    m.castShadow = shadow;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    owned.push(m, geo);
    return m;
  };
  const set = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, k: number | [number, number, number]) => {
    q.setFromEuler(e.set(rx, ry, rz, 'YXZ'));
    if (typeof k === 'number') s.setScalar(k);
    else s.set(...k);
    m.setMatrixAt(i, m4.compose(p.set(x, y, z), q, s));
  };

  // ---------- Rauch ----------
  if (o.chimneys.length) {
    const c = SMOKE[themeId] ?? CHIMNEY, N = 8, underwater = themeId === 'reef';
    const haze = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false });
    owned.push(haze);
    const puffs = instances(part(blob(1, 0, 0, 0, 1, underwater ? 0 : 0.2, 0.9), ...c.color), N * o.chimneys.length, false, haze);
    updates.push((t) => {
      o.chimneys.forEach((at, j) => {
        for (let i = 0; i < N; i++) {
          const k = (t * 0.16 + i / N + j * 0.37) % 1, w = i * 2.4 + j;
          // quillt auf und löst sich oben auf
          const size = c.size * (underwater ? 0.5 + 0.5 * Math.min(1, k * 6) : 0.35 + k * 1.3) * Math.min(1, k * 8, (1 - k) * 3.2);
          set(puffs, j * N + i, at.x + c.drift * k ** 1.6 + Math.sin(w + k * 5) * 0.1, at.y + k * c.rise, at.z + c.drift * 0.4 * k ** 1.6 + Math.cos(w + k * 4) * 0.1, w, w * 2, 0, Math.max(0.001, size));
        }
      });
      puffs.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- Teiche ----------
  if (o.pondLife && o.ponds.length) {
    const kind = o.pondLife;
    if (kind === 'bubble') {
      const N = 5, m = instances(part(new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xffc04a, 0xff5a1c), N * o.ponds.length, false, world.glow);
      updates.push((t) => {
        o.ponds.forEach((w, j) => {
          for (let i = 0; i < N; i++) {
            const f = t * 0.35 + i / N + j * 0.3, n = Math.floor(f), k = f - n;
            const a = n * 2.4 + i * 1.7, r = w.r * (0.15 + ((n * 0.618 + i * 0.31) % 1) * 0.5);
            const size = k < 0.8 ? 0.24 * Math.sqrt(k / 0.8) : 0.001;
            set(m, j * N + i, w.x + Math.cos(a) * r, w.y - 0.02, w.z + Math.sin(a) * r, 0, 0, 0, size);
          }
        });
        m.instanceMatrix.needsUpdate = true;
      });
    } else {
      const models = kind === 'duck' ? [duck(0x7d6a55, 0xc9b79c, 0x2f7a55), duck(0x9a7a55, 0xd9c4a0, 0x9a7a55)] : kind === 'swan' ? [swan()] : kind === 'koi' ? [koi(0xffffff, 0xf0642a), koi(0xf58a2a, 0xffffff), koi(0xf6e6c8, 0x2f3438)] : [skater(0xb3262b, 0xffffff), skater(0x2d5f8a, 0xf0b63c)];
      const each = { duck: 2, swan: 2, koi: 3, skater: 1 }[kind];
      const v = { duck: 0.22, swan: 0.16, koi: 0.35, skater: 1.15 }[kind], y = { duck: 0, swan: 0, koi: 0.02, skater: 0.05 }[kind];
      models.forEach((g, vi) => {
        const m = instances(g, each * o.ponds.length, kind !== 'koi');
        const all = o.ponds.flatMap((w, j) => Array.from({ length: each }, (_, i) => ({ w, a: rand() * 6 + i * 2 + vi * 3.1, r: w.r * (0.3 + 0.33 * ((i * models.length + vi + 0.5) / (each * models.length))), dir: kind === 'skater' || (i + j) % 2 ? 1 : -1, k: 0.9 + rand() * 0.25 })));
        updates.push((t) => {
          all.forEach((b, i) => {
            // schwimmen mal schneller, mal langsamer
            const a = b.a + (b.dir * v * (t + Math.sin(t * 0.5 + i * 2) * 1.1)) / b.r, r = b.r * (1 + Math.sin(a * 3 + b.a) * 0.13);
            const glide = Math.sin(t * 3.2 + b.a);
            const bob = kind === 'duck' || kind === 'swan' ? Math.sin(t * 1.7 + i * 2) * 0.012 : 0;
            // Enten gründeln ab und zu
            const dip = kind === 'duck' ? THREE.MathUtils.smoothstep(Math.sin(t * 0.31 + b.a * 3), 0.93, 0.98) * 1.2 : 0;
            set(m, i, b.w.x + Math.cos(a) * r, b.w.y + y + bob, b.w.z + Math.sin(a) * r, dip + (kind === 'skater' ? 0.16 : 0), (b.dir > 0 ? -a : Math.PI - a) + (kind === 'skater' ? glide * 0.28 : kind === 'koi' ? Math.sin(t * 5 + i) * 0.12 : 0), kind === 'skater' ? 0.14 * b.dir + glide * 0.12 : 0, b.k);
          });
          m.instanceMatrix.needsUpdate = true;
        });
      });
    }
  }

  // ---------- Meer ----------
  if (o.sea) {
    const { center, y, isSea, reach } = o.sea;
    // ganz im Wasser liegende Kreise suchen
    const spots: { x: number; z: number; r: number }[] = [];
    for (let i = 0; i < 90 && spots.length < 9; i++) {
      const a = rand() * Math.PI * 2, l = reach + 45 + rand() * 45, r = spots.length < 6 ? 9 + rand() * 8 : 5;
      const x = center.x + Math.cos(a) * l, z = center.y + Math.sin(a) * l;
      if (![0, 1, 2, 3, 4, 5].every((k) => isSea(x + Math.cos(k * 1.05) * (r + 3), z + Math.sin(k * 1.05) * (r + 3))) || spots.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + r + 5)) continue;
      spots.push({ x, z, r });
    }
    const sails = spots.slice(0, 6), pods = spots.slice(6);
    [boat(0xb4483e, 0xfdfaf2, 0xe0665a), boat(0x2f6f9c, 0xfdfaf2, 0xf0c052)].forEach((g, vi) => {
      const mine = sails.filter((_, i) => i % 2 === vi).map((b) => ({ ...b, a: rand() * 6, dir: rand() < 0.5 ? 1 : -1 }));
      if (!mine.length) return g.dispose();
      const m = instances(g, mine.length, false);
      updates.push((t) => {
        mine.forEach((b, i) => {
          const a = b.a + (b.dir * t * 0.9) / b.r;
          set(m, i, b.x + Math.cos(a) * b.r, y + 0.02 + Math.sin(t * 0.9 + i * 2) * 0.07, b.z + Math.sin(a) * b.r, Math.sin(t * 0.8 + i) * 0.035, b.dir > 0 ? -a : Math.PI - a, Math.sin(t * 0.6 + i * 3) * 0.05 - b.dir * 0.09, 1);
        });
        m.instanceMatrix.needsUpdate = true;
      });
    });
    if (pods.length) {
      const N = 3, m = instances(dolphin(), N * pods.length, false);
      updates.push((t) => {
        pods.forEach((b, j) => {
          for (let i = 0; i < N; i++) {
            // springen kurz hintereinander, danach eine Weile abgetaucht
            const a = (t * 1.6) / b.r + j * 2 - i * 0.24, k = (((t + j * 4 - i * 0.45) % 7) + 7) % 7 / 1.5;
            const up = k < 1 ? Math.sin(k * Math.PI) : 0;
            set(m, j * N + i, b.x + Math.cos(a) * (b.r + (i % 2)), y - 0.75 + up * 2.3, b.z + Math.sin(a) * (b.r + (i % 2)), k < 1 ? -Math.cos(k * Math.PI) * 0.85 : 0, -a, 0, 1.25);
          }
        });
        m.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---------- Steppenläufer ----------
  if (o.tumbleweeds) {
    const runs: { x: number; z: number; dx: number; dz: number; y: number[]; from: number; size: number }[] = [];
    const L = 13, STEPS = 12;
    for (let i = 0; i < o.tumbleweeds * 6 && runs.length < o.tumbleweeds; i++) {
      const at = world.find(rand, 2.5, 12, 0.6);
      if (!at) continue;
      const a = rand() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      const pts = Array.from({ length: STEPS + 1 }, (_, k) => [at.x + dx * ((k / STEPS) * L), at.z + dz * ((k / STEPS) * L)]);
      // rollt neben der Bahn und an allem Großen vorbei
      if (!pts.every(([x, z]) => world.clearance(x, z) > 1 && world.free(x, z, 0.5))) continue;
      runs.push({ x: at.x, z: at.z, dx, dz, y: pts.map(([x, z]) => world.ground(x, z)), from: rand() * 40, size: 0.8 + rand() * 0.5 });
    }
    if (runs.length) {
      const m = instances(tumbleweed(), runs.length, true);
      updates.push((t) => {
        runs.forEach((r, i) => {
          const k = ((t + r.from) % 11) / 8, on = Math.min(1, k * 9, (1 - k) * 9);
          if (on <= 0) return set(m, i, r.x, r.y[0], r.z, 0, 0, 0, 0.001);
          const d = (k + Math.sin(k * 12) * 0.015) * L, f = Math.min(STEPS - 0.001, Math.max(0, (d / L) * STEPS)), n = Math.floor(f), R = 0.36 * r.size;
          set(m, i, r.x + r.dx * d, r.y[n] + (r.y[n + 1] - r.y[n]) * (f - n) + R + Math.abs(Math.sin(d * 1.3)) * 0.28, r.z + r.dz * d, d / R, Math.atan2(r.dx, r.dz), 0, r.size * on);
        });
        m.instanceMatrix.needsUpdate = true;
      });
    }
  }

  const update = (t: number) => updates.forEach((f) => f(t));
  update(0);
  return { group, update, dispose: () => owned.forEach((d) => d.dispose()) };
}
