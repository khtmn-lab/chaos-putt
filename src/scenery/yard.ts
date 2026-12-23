// Kleine Szenen am Bahnrand: Brunnen, Schubkarre, Vogelscheuche, Picknick, Ruderboot ...
import * as THREE from 'three';
import { blob, box, cone, cyl, join, part, tube, type Geo } from './geo';
import { crate, firewood, gableRoof, hayBale, keg, lit, move, quad, tone, wagonWheel } from './kit';

const WOOD = 0xa97c50, IRON = 0x2f3336, STONE = 0x9aa0a3;

export const well = (): Geo =>
  join(
    [0, 1, 2].flatMap((r) => Array.from({ length: 11 }, (_, i) => part(new THREE.BoxGeometry(0.31, 0.2, 0.17).translate(0, 0.08 + r * 0.21, 0.52).rotateY((i + (r % 2) * 0.5) * 0.571), tone(STONE, i + r * 3)))),
    part(cyl(0.45, 0.45, 0.04, 0, 0.42, 0, 12), 0x2f5f74),
    [-1, 1].map((s) => part(box(0.09, 1.55, 0.09, s * 0.56, 0, 0), 0x6b4527, WOOD)),
    part(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 7).rotateZ(Math.PI / 2).translate(0, 1.2, 0), WOOD),
    part(tube([[0.62, 1.2, 0], [0.74, 1.2, 0], [0.74, 1.0, 0.1]], 0.02, 0.02, 4), IRON),
    part(cyl(0.012, 0.012, 0.4, 0, 0.82, 0, 4), 0xd8c69a),
    part(cyl(0.12, 0.09, 0.18, 0, 0.66, 0, 9), 0x7a5133, WOOD),
    move(gableRoof(1, 0.45, 1.5, 1.5, 0.14, 4, 8, 0xa8453a), 0, 0, 0, Math.PI / 2),
  );

export const wheelbarrow = (load: number[]): Geo =>
  join(
    part(quad([-0.28, 0.3, -0.35], [0.28, 0.3, -0.35], [0.24, 0.22, 0.3], [-0.24, 0.22, 0.3]), 0x3f7f5a),
    part(quad([-0.28, 0.3, -0.35], [-0.4, 0.55, -0.45], [-0.36, 0.52, 0.45], [-0.24, 0.22, 0.3]), 0x3f7f5a, 0x5fa87a),
    part(quad([0.28, 0.3, -0.35], [0.4, 0.55, -0.45], [0.36, 0.52, 0.45], [0.24, 0.22, 0.3]), 0x3f7f5a, 0x5fa87a),
    part(quad([-0.24, 0.22, 0.3], [0.24, 0.22, 0.3], [0.36, 0.52, 0.45], [-0.36, 0.52, 0.45]), 0x3f7f5a, 0x5fa87a),
    [-1, 1].flatMap((s) => [part(tube([[s * 0.1, 0.18, 0.6], [s * 0.25, 0.27, -0.2], [s * 0.3, 0.42, -0.95]], 0.03, 0.03, 5), WOOD), part(box(0.04, 0.3, 0.05, s * 0.26, -0.02, -0.3), IRON)]),
    wagonWheel(0.19, 0x4a4f52).rotateY(Math.PI / 2).translate(0, 0.18, 0.6),
    Array.from({ length: 13 }, (_, i) => part(blob(0.13, Math.sin(i * 2.4) * 0.2, 0.42 + (i % 4) * 0.05, -0.05 + Math.cos(i * 2.4) * 0.27, 0, 0.2), tone(load[i % load.length], i))),
  );

export const scarecrow = (): Geo =>
  join(
    part(cyl(0.04, 0.05, 1.7, 0, -0.1, 0, 6), WOOD),
    part(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 6).rotateZ(Math.PI / 2).translate(0, 1.18, 0), WOOD),
    part(cyl(0.17, 0.24, 0.6, 0, 0.68, 0, 8), 0x9a3f2f, 0xc05a40),
    [-1, 1].map((s) => part(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 7).rotateZ(Math.PI / 2).translate(s * 0.36, 1.18, 0), 0xb04c38)),
    [-1, 1].flatMap((s) => Array.from({ length: 6 }, (_, i) => part(tube([[s * 0.58, 1.18, 0], [s * 0.76, 1.18 + Math.sin(i) * 0.09, Math.cos(i) * 0.09]], 0.015, 0.008, 3), 0xe6c26c))),
    Array.from({ length: 11 }, (_, i) => part(tube([[Math.sin(i * 0.57) * 0.2, 0.7, Math.cos(i * 0.57) * 0.2], [Math.sin(i * 0.57) * 0.28, 0.48, Math.cos(i * 0.57) * 0.28]], 0.02, 0.008, 3), 0xd9b050)),
    part(box(0.14, 0.13, 0.02, 0.07, 0.82, 0.21), 0x4f6f9a),
    part(blob(0.19, 0, 1.5, 0, 1, 0.04), 0xd8b984, 0xf0dcb0),
    [-0.07, 0.07].map((x) => part(blob(0.03, x, 1.54, 0.17, 0, 0), IRON)),
    part(box(0.14, 0.018, 0.02, 0, 1.42, 0.18), IRON),
    part(cyl(0.34, 0.36, 0.03, 0, 1.63, 0, 12), 0xc9a24a),
    part(cone(0.19, 0.3, 0, 1.64, 0, 9), 0xb8903a, 0xe6cc80),
    // Krähe auf dem Arm
    part(blob(0.08, 0.5, 1.33, 0, 1, 0, 0.9).scale(1, 1, 1), 0x23262b), part(blob(0.071, 0.44, 1.41, 0.02, 0, 0), 0x2e3238), part(cone(0.02, 0.08, 0, 0, 0, 4).rotateZ(Math.PI / 2).translate(0.36, 1.41, 0.02), 0xe0a030),
  );

export const picnic = (a: number, b: number): Geo =>
  join(
    Array.from({ length: 36 }, (_, i) => { const x = i % 6, z = Math.floor(i / 6); return part(box(0.25, 0.03, 0.25, (x - 2.5) * 0.25, 0.03, (z - 2.5) * 0.25), (x + z) % 2 ? a : b); }),
    part(box(0.42, 0.24, 0.28, -0.35, 0.06, -0.3, 0.3), 0x9a6b3a, 0xc79a5c), part(new THREE.TorusGeometry(0.17, 0.02, 4, 10, Math.PI).rotateY(0.3).translate(-0.35, 0.3, -0.3), 0x8a5a30),
    part(cyl(0.05, 0.06, 0.24, 0.1, 0.06, -0.4, 8), 0x3f7f5a), part(cyl(0.02, 0.03, 0.1, 0.1, 0.3, -0.4, 6), 0x5fa87a),
    [[0.35, 0.1], [-0.2, 0.35]].map(([x, z]) => join(part(cyl(0.14, 0.1, 0.03, x, 0.06, z, 12), 0xffffff), part(cone(0.09, 0.1, x, 0.09, z, 3), 0xf0c060))),
    [0, 1, 2].map((i) => part(blob(0.071, 0.05 + i * 0.1, 0.12, 0.05 + (i % 2) * 0.1, 1, 0), [0xd0342c, 0x7ab84a, 0xe8a030][i])),
  );

export const rowboat = (): Geo =>
  join(
    [-1, 1].flatMap((s) => [0, 1, 2].flatMap((r) => Array.from({ length: 6 }, (_, i) => {
      const w = (t: number) => Math.sin(Math.min(1, 0.22 + t * 0.95) * Math.PI) ** 0.6 * 0.5, t0 = i / 6, t1 = (i + 1) / 6, k = [0.45, 0.72, 0.9, 1];
      const P = (t: number, q: number): [number, number, number] => [s * w(t) * k[q], 0.06 + q * 0.13 + (t - 0.45) ** 2 * 0.5, -1.05 + t * 2.1];
      return part(quad(P(t0, r), P(t1, r), P(t1, r + 1), P(t0, r + 1)), r === 2 ? 0x2f8fa8 : tone(0xe9e2d2, i + r), r === 2 ? 0x4fb8cc : 0xfaf6ea);
    }))),
    part(box(0.42, 0.04, 1.6, 0, 0.09, 0), 0x9a7448), [-0.35, 0.35].map((z) => part(box(0.85, 0.05, 0.2, 0, 0.32, z), 0xc79c66)),
    [-1, 1].map((s) => part(tube([[s * 0.18, 0.42, -0.95], [s * 0.3, 0.46, 0.85]], 0.025, 0.025, 5), WOOD)), [-1, 1].map((s) => part(box(0.13, 0.02, 0.32, s * 0.3, 0.45, 0.95), 0xe9e2d2)),
    part(cyl(0.12, 0.09, 0.18, 0, 0.12, -0.65, 8), 0x7f8b8d),
  ).rotateZ(0.09);

export const sled = (): Geo =>
  join(
    [-0.22, 0.22].map((x) => part(tube([[x, 0.42, 0.75], [x, 0.12, 0.7], [x, 0.04, 0.45], [x, 0.04, -0.7]], 0.03, 0.03, 5), 0xb5342c)),
    [-0.4, 0.3].flatMap((z) => [-0.22, 0.22].map((x) => part(box(0.05, 0.2, 0.05, x, 0.05, z), 0xb5342c))),
    [-0.18, 0, 0.18].map((x) => part(box(0.16, 0.04, 1.35, x, 0.25, -0.08), 0xc79a68)),
    firewood(0, -0.1, 2, 2, Math.PI / 2, 0.24), part(tube([[0, 0.3, 0.7], [0.1, 0.05, 1.1], [0.3, 0.03, 1.3]], 0.015, 0.015, 3), 0xd8c69a),
    part(blob(0.4, 0, -0.08, -0.2, 1, 0.1, 0.3), 0xe3edf5, 0xffffff),
  );

/** Planwagen */
export const wagon = (): Geo =>
  join(
    part(box(1, 0.1, 1.9, 0, 0.5, 0), 0x6b4527), [-1, 1].map((s) => [0, 1].map((r) => part(box(0.06, 0.17, 1.95, s * 0.52, 0.58 + r * 0.18, 0), tone(0x9a6b45, r + s)))).flat(), [-1, 1].map((s) => part(box(1.05, 0.34, 0.06, 0, 0.58, s * 0.96), 0x8a5a33)),
    [-1, 1].flatMap((s) => [-0.62, 0.62].map((z) => wagonWheel(z < 0 ? 0.42 : 0.34).rotateY(Math.PI / 2).translate(s * 0.66, z < 0 ? 0.42 : 0.34, z))),
    // Plane über Bögen
    Array.from({ length: 6 }, (_, i) => { const z0 = -1 + i * 0.333, sag = (z: number) => 1 - 0.05 * Math.abs(Math.sin(z * 4.7)); return part(new THREE.CylinderGeometry(0.62 * sag(z0 + 0.33), 0.62 * sag(z0), 0.34, 12, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(0.9, 1, 1).translate(0, 0.92, z0 + 0.17), 0xd9ceb4, 0xfbf5e4); }),
    part(tube([[0, 0.45, 0.95], [0, 0.12, 1.75]], 0.04, 0.04, 5), 0x6b4527), keg(-0.85, -0.5, 0.4, 0x8a5a33, 0),
  );

export const haycart = (): Geo =>
  join(
    part(box(1.05, 0.08, 1.6, 0, 0.42, 0), 0x8a5a33), [-1, 1].flatMap((s) => [-0.7, -0.35, 0, 0.35, 0.7].map((z) => part(new THREE.BoxGeometry(0.05, 0.5, 0.05).rotateZ(-s * 0.2).translate(s * 0.55, 0.7, z), WOOD))), [-1, 1].map((s) => part(box(0.05, 0.06, 1.6, s * 0.59, 0.86, 0), WOOD)),
    [-1, 1].map((s) => wagonWheel(0.42).rotateY(Math.PI / 2).translate(s * 0.68, 0.42, -0.1)), [-0.3, 0.3].map((x) => part(tube([[x, 0.42, 0.7], [x, 0.1, 1.55]], 0.035, 0.035, 5), 0x8a5a33)),
    part(blob(0.62, 0, 0.78, -0.05, 1, 0.2, 0.75).scale(0.85, 1, 1.25), 0xc69a45, 0xf0d68c), Array.from({ length: 16 }, (_, i) => part(tube([[Math.sin(i * 2) * 0.35, 0.95, Math.cos(i * 2) * 0.5], [Math.sin(i * 2) * 0.6, 0.85 + (i % 3) * 0.12, Math.cos(i * 2) * 0.78]], 0.018, 0.008, 3), 0xf2dc98)),
    hayBale(0.95, 0, 0.6, 0.5),
  );

export const cauldron = (): Geo =>
  join(
    part(blob(0.32, 0, 0.42, 0, 1, 0, 0.88), 0x1c202a, 0x3f4860), part(new THREE.TorusGeometry(0.26, 0.04, 5, 14).rotateX(Math.PI / 2).translate(0, 0.62, 0), 0x3f4860),
    [0, 1, 2].map((i) => part(tube([[Math.sin(i * 2.09) * 0.75, -0.05, Math.cos(i * 2.09) * 0.75], [Math.sin(i * 2.09) * 0.06, 1.35, Math.cos(i * 2.09) * 0.06]], 0.035, 0.03, 5), 0x5a4038, 0x8a6a58)), part(cyl(0.012, 0.012, 0.65, 0, 0.68, 0, 3), IRON),
    Array.from({ length: 8 }, (_, i) => part(blob(0.09, Math.sin(i * 0.785) * 0.42, 0.02, Math.cos(i * 0.785) * 0.42, 0, 0.2), tone(0x5a6a88, i))), part(cyl(0.05, 0.05, 0.16, 0.7, 0, 0.4, 7), 0x9a5fc0), part(cyl(0.02, 0.02, 0.07, 0.7, 0.16, 0.4, 5), 0xd8c0a0), part(cyl(0.05, 0.05, 0.12, 0.55, 0, 0.55, 7), 0x3f9ab0),
  );
export const cauldronGlow = (): Geo => join(part(cyl(0.25, 0.25, 0.03, 0, 0.63, 0, 12), 0x6dff8a, 0xc8ffb0), [[0.1, 0.05, 0.071], [-0.08, 0.08, 0.05], [0, -0.1, 0.06]].map(([x, z, r]) => part(blob(r, x, 0.68, z, 0, 0), 0xc8ffb0)), [0, 1, 2, 3, 4].map((i) => part(cone(0.08, 0.24, Math.sin(i * 1.26) * 0.16, 0.0, Math.cos(i * 1.26) * 0.16, 5), 0x4fd8e0, 0xd0fff0)));

export const anvil = (): Geo =>
  join(
    part(cyl(0.26, 0.3, 0.36, 0, -0.05, 0, 9), 0x4a332b, 0x7a5a45), part(box(0.24, 0.14, 0.2, 0, 0.31, 0), 0x4a5055), part(box(0.58, 0.13, 0.25, 0.03, 0.45, 0), 0x5f676c, 0x9aa3a8), part(new THREE.ConeGeometry(0.095, 0.28, 6).rotateZ(Math.PI / 2).translate(-0.39, 0.52, 0), 0x8a9398),
    part(tube([[0.05, 0.62, 0], [0.45, 0.7, 0.12]], 0.022, 0.022, 4), WOOD), part(box(0.12, 0.12, 0.24, 0.03, 0.58, 0), IRON),
    crate(0.85, -0.1, 0.42, 0.3, 0x6b4a3a), [0, 1, 2, 3].map((i) => part(blob(0.11, 0.78 + (i % 2) * 0.14, 0.45, -0.17 + (i >> 1) * 0.14, 0, 0.25), i % 2 ? 0xd9a83a : 0x5d5055, i % 2 ? 0xffe08a : 0x8a7d82)),
    part(tube([[0.62, 0, 0.3], [0.5, 0.75, 0.05]], 0.025, 0.025, 4), WOOD), part(tube([[0.28, 0.66, 0.05], [0.5, 0.78, 0.05], [0.72, 0.68, 0.05]], 0.03, 0.02, 4), 0x9aa3a8),
  );

/** Manta, schaut nach +z */
export const manta = (): Geo => {
  const wing = (s: number) => { const P: [number, number, number][] = [[0, 0.1, 0.5], [s * 0.6, 0.05, 0.42], [s * 1.35, 0.16, -0.1], [s * 0.6, 0, -0.32], [0, 0.04, -0.5]]; return [part(quad(P[0], P[1], P[3], P[4]), 0x2f4f78, 0x4f7ab0), part(quad(P[1], P[2], P[2], P[3]), 0x2f4f78, 0x5f8ac0)]; };
  return join(wing(1), wing(-1), part(blob(0.26, 0, 0.02, 0, 1, 0, 0.45).scale(0.9, 1, 1.9), 0xe6eef4, 0x3f6494), part(tube([[0, 0.03, -0.45], [0, 0.05, -1], [0, 0.02, -1.6]], 0.03, 0.008, 4), 0x2f4f78), [-1, 1].flatMap((s) => [part(tube([[s * 0.14, 0.02, 0.42], [s * 0.17, -0.02, 0.66]], 0.05, 0.03, 5), 0x2f4f78), part(blob(0.03, s * 0.23, 0.06, 0.34, 0, 0), 0x101820)]));
};

export const seahorse = (a: number, b: number): Geo =>
  join(part(tube([[0, -0.42, 0.1], [0, -0.5, 0.02], [0, -0.42, -0.06], [0, -0.22, -0.04], [0, 0.02, 0.05], [0, 0.22, 0]], 0.025, 0.085, 6), a, b), part(blob(0.1, 0, 0.02, 0.06, 1, 0, 1.25), a, b), part(blob(0.085, 0, 0.32, 0.03, 1, 0), b), part(new THREE.CylinderGeometry(0.022, 0.035, 0.16, 5).rotateX(Math.PI / 2 + 0.25).translate(0, 0.28, 0.15), b), [0, 1, 2].map((i) => part(cone(0.025, 0.08, 0, 0.4 - i * 0.05, -0.02 - i * 0.04, 4), lit(b, 1.2))), part(quad([0, 0.12, -0.06], [0, 0.02, -0.2], [0, -0.08, -0.16], [0, -0.1, -0.05]), lit(b, 1.15)), [-1, 1].map((s) => part(blob(0.018, s * 0.075, 0.34, 0.07, 0, 0), 0x101820)));
