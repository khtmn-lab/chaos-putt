// Kleine Helfer für die Landschafts-Modelle: Formen mit eingebackenen Farben, zusammengefügt zu einem Netz.
// Jedes Modell steht auf y = 0, Vorderseite zeigt nach +z (Richtung Bahn).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Geo = THREE.BufferGeometry;

/** Zufallsgenerator mit festem Startwert */
export function mulberry(a: number) {
  a |= 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zahl aus mehreren Zahlen mischen (Startwert pro Rasterzelle) */
export function hash(...n: number[]) {
  let h = 2166136261;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 13;
  }
  return Math.imul(h ^ (h >>> 16), 0x5bd1e995) >>> 0;
}

/** Form einfärben (unten → oben mit Verlauf) und kantig schattieren */
export function part(geo: Geo, color: number, top = color): Geo {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
  g.computeVertexNormals();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const pos = g.attributes.position;
  const a = new THREE.Color(color), b = new THREE.Color(top), c = new THREE.Color();
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    c.copy(a).lerp(b, max.y > min.y ? (pos.getY(i) - min.y) / (max.y - min.y) : 0);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

export const join = (...parts: (Geo | Geo[])[]): Geo => mergeGeometries(parts.flat())!;

export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) =>
  new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y + h / 2, z);
export const cyl = (rTop: number, rBottom: number, h: number, x = 0, y = 0, z = 0, n = 8) =>
  new THREE.CylinderGeometry(rTop, rBottom, h, n).translate(x, y + h / 2, z);
export const cone = (r: number, h: number, x = 0, y = 0, z = 0, n = 8) => new THREE.ConeGeometry(r, h, n).translate(x, y + h / 2, z);

/** Unregelmäßige Kugel (Baumkrone, Stein, Schneeball bei jitter = 0), y = Mittelpunkt */
export function blob(r: number, x = 0, y = 0, z = 0, detail = 1, jitter = 0.12, squash = 1) {
  // winzige Teile (Blütenblätter, Knöpfe) brauchen nur acht Flächen
  const g = r < 0.07 ? new THREE.OctahedronGeometry(1) : new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
    // gleiche Ecke → gleicher Versatz, sonst reißt das Netz auf
    const k = 1 + (Math.sin(px * 12.3 + py * 7.7 + x * 5 + y * 3) + Math.sin(pz * 11.1 - py * 5.3 + z * 7)) * 0.5 * jitter;
    p.setXYZ(i, px * k * r, py * k * r * squash, pz * k * r);
  }
  return g.translate(x, y, z);
}

/** Gebogener Stab durch mehrere Punkte (Palmenstamm, Äste) */
export function tube(points: [number, number, number][], r0: number, r1: number, n = 6): Geo {
  const v = points.map((p) => new THREE.Vector3(...p));
  const parts: Geo[] = [];
  for (let i = 0; i < v.length - 1; i++) {
    const d = v[i + 1].clone().sub(v[i]);
    const a = r0 + ((r1 - r0) * i) / (v.length - 1), b = r0 + ((r1 - r0) * (i + 1)) / (v.length - 1);
    const g = new THREE.CylinderGeometry(b, a, d.length() * 1.04, n);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    g.translate(v[i].x + d.x / 2, v[i].y + d.y / 2, v[i].z + d.z / 2);
    parts.push(g.toNonIndexed());
  }
  return mergeGeometries(parts)!;
}

/** Satteldach: Breite x, Höhe y, Tiefe z */
export function roof(w: number, h: number, d: number, y: number): Geo {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, y, -d / 2);
}
