// Halme am Bahnrand und Gras, das dem Ball ausweicht.
import * as THREE from 'three';
import type { BuiltHole } from '../course/build';
import type { HoleDef } from '../course/types';
import { hash, mulberry, type Geo } from './geo';

/** [unten, oben, Höhe, Anteil der Plätze] */
const BLADES: Record<string, [number, number, number, number]> = {
  meadow: [0x4f8a3c, 0x9ccb62, 1, 1],
  autumn: [0x8f7434, 0xdcb95a, 1, 0.9],
  winter: [0x93aab0, 0xf2f8fb, 0.6, 0.55],
  island: [0x8a9c50, 0xd8d88c, 1.1, 0.45],
  desert: [0xa88242, 0xe8cd84, 0.8, 0.35],
  sakura: [0x55924a, 0xb0d982, 0.85, 1],
  night: [0x1f4a62, 0x58ada0, 1, 0.9],
  volcano: [0x3c2f33, 0xb5623c, 0.8, 0.5],
  reef: [0x2f7a5c, 0x8fd08a, 1.3, 0.6],
};
export const bladeLook = (themeId: string) => BLADES[themeId] ?? BLADES.meadow;

/** Büschel gebogener Halme, jeder aus zwei Knicken. edge = wächst nur nach +z (Bande im Rücken) */
export function bladeClump(dark: number, light: number, seed: number, edge = false, n = 8): Geo {
  const r = mulberry(seed), pos: number[] = [], col: number[] = [];
  const a = new THREE.Color(dark), b = new THREE.Color(light), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const dir = r() * Math.PI * 2, x = (r() - 0.5) * 0.34, z = edge ? r() * 0.07 : (r() - 0.5) * 0.24, h = 0.2 + r() * 0.22, lean = 0.04 + r() * 0.13, w = 0.012 + r() * 0.007;
    const lx = Math.cos(dir) * lean, lz = (edge ? Math.abs(Math.sin(dir)) : Math.sin(dir)) * lean, sx = -Math.sin(dir) * w, sz = Math.cos(dir) * w * (edge ? 0.3 : 1);
    const at = (k: number, s: number) => [x + lx * k * k + sx * s, h * k * (1 - 0.12 * k), z + lz * k * k + sz * s];
    const l0 = at(0, 1), r0 = at(0, -1), l1 = at(0.55, 0.8), r1 = at(0.55, -0.8), tip = at(1, 0);
    pos.push(...l0, ...r0, ...l1, ...r0, ...r1, ...l1, ...l1, ...r1, ...tip);
    const shade = 0.88 + r() * 0.24;
    for (const k of [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1]) {
      c.copy(a).lerp(b, k).multiplyScalar(shade);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export interface EdgeSpot {
  x: number;
  y: number;
  z: number;
  /** zeigt von der Bahn weg */
  yaw: number;
  size: number;
  r: () => number;
}

/** Plätze an der Oberkante der Erde neben Strecke und Bande. Nie dort, wo eine andere Bahn liegt. */
export function trackEdges(def: HoleDef, built: BuiltHole, seed: number): EdgeSpot[] {
  const out: EdgeSpot[] = [];
  const boxes = def.pieces.flatMap((p) => (p.type === 'box' ? [{ x: p.pos[0], z: p.pos[2], y: p.pos[1], r: Math.hypot(p.size[0], p.size[2]) / 2 }] : []));
  built.tracks.forEach((t, ti) => {
    let last = -Infinity;
    t.samples.forEach((s, i) => {
      const seg = t.piece.segments[s.seg];
      if (s.dist - last < 0.24 || !seg || seg.gap || seg.bridge || s.pipe > 0.05 || Math.abs(s.right.y) > 0.2) return;
      last = s.dist;
      for (const side of [-1, 1]) {
        const r = mulberry(hash(seed, 91, ti, i, side));
        const wall = !!seg.walls;
        const p = s.center.clone().addScaledVector(s.right, side * (t.piece.width / 2 + (wall ? 0.25 : 0.03) + r() * 0.05)).addScaledVector(s.up, wall ? -0.32 : -0.06);
        const near = (x: number, y: number, z: number, d: number) => Math.hypot(x - p.x, z - p.z) < d && y > p.y - 0.4 && y < p.y + 3;
        if (boxes.some((b) => near(b.x, b.y, b.z, b.r + 0.1))) continue;
        if (built.tracks.some((o) => o.samples.some((q) => (o !== t || Math.abs(q.dist - s.dist) > o.piece.width) && near(q.center.x, q.center.y, q.center.z, o.piece.width / 2 + 0.2)))) continue;
        out.push({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(s.right.x * side, s.right.z * side), size: wall ? 1.75 : 0.75, r });
      }
    });
  });
  return out;
}

// ---------- Ausweichen ----------

const TRAIL = 6;
/** Letzte Stellen des Balls, w = wie stark sich das Gras dort noch biegt */
export const push = { value: Array.from({ length: TRAIL }, () => new THREE.Vector4()) };
export const PUSH_GLSL = `
  #ifdef USE_INSTANCING
    {
      vec3 root = instanceMatrix[3].xyz;
      vec2 off = vec2(0.0);
      for (int i = 0; i < ${TRAIL}; i++) {
        vec3 d = root - push[i].xyz;
        float far = length(d.xz);
        off += d.xz / max(far, 0.05) * push[i].w * (1.0 - smoothstep(0.08, 0.7, far)) * (1.0 - smoothstep(0.5, 1.1, abs(d.y)));
      }
      float amount = min(1.0, length(off)), tall = max(0.0, position.y);
      if (amount > 0.001) {
        vec3 shove = vec3(normalize(off).x, 0.0, normalize(off).y) * amount * tall * 1.1;
        shove.y = -amount * tall * 0.55;
        transformed += transpose(mat3(instanceMatrix)) * shove / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
      }
    }
  #endif`;

const marks: { p: THREE.Vector3; t: number }[] = [];
export function clearPush() {
  marks.length = 0;
  for (const v of push.value) v.w = 0;
}
/** Ball drückt das Gras zur Seite; hinter ihm federt es zurück */
export function pushGrass(t: number, ball: THREE.Vector3) {
  const last = marks[0];
  // Uhr springt (neue Runde, Wiederholung) oder Ball wurde versetzt
  if (last && (t < last.t || t - last.t > 5)) marks.length = 0;
  if (!marks.length || marks[0].p.distanceTo(ball) > 0.3) {
    marks.unshift({ p: ball.clone(), t });
    if (marks.length > TRAIL) marks.pop();
  }
  push.value.forEach((v, i) => {
    const m = marks[i];
    if (!m) return void (v.w = 0);
    if (i === 0) {
      // am Ball selbst voll gedrückt
      m.t = t;
      v.set(ball.x, ball.y, ball.z, 1);
      return;
    }
    const age = t - m.t;
    v.set(m.p.x, m.p.y, m.p.z, Math.exp(-2.4 * age) * Math.cos(age * 6));
  });
}
