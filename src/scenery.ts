// Landschaft rund um eine Bahn: Gelände mit Hügeln, Bäume, Büsche, Steine, Wolken.
// Wird für jede Bahn passend zu ihrem Grundriss erzeugt und ist für alle Spieler gleich (fester Zufall).
import * as THREE from 'three';
import { mergeGeometries as mergeRaw } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUND_Y, type BuiltHole } from './course/build';
import type { HoleDef } from './course/types';
import { MAP } from './course/theme';

interface Spot {
  x: number;
  z: number;
  r: number;
}

/** Zusammenführen, egal ob mit oder ohne Index */
const mergeGeometries = (geos: THREE.BufferGeometry[]) => mergeRaw(geos.map((g) => (g.index ? g.toNonIndexed() : g)));

function rng(seedStr: string) {
  let h = 2166136261;
  for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Grundriss der Bahn als Kreise */
function footprint(def: HoleDef, built: BuiltHole): Spot[] {
  const out: Spot[] = [];
  for (const t of built.tracks) {
    for (let i = 0; i < t.samples.length; i += 2) {
      const c = t.samples[i].center;
      out.push({ x: c.x, z: c.z, r: t.piece.width / 2 + 0.5 });
    }
  }
  for (const p of def.pieces) {
    if (p.type !== 'box') continue;
    const [x, , z] = p.pos;
    const [w, , d] = p.size;
    const step = 1.5;
    const nx = Math.max(1, Math.ceil(w / step)), nz = Math.max(1, Math.ceil(d / step));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++)
        out.push({ x: x - w / 2 + (i + 0.5) * (w / nx), z: z - d / 2 + (j + 0.5) * (d / nz), r: Math.max(w / nx, d / nz) * 0.75 });
  }
  return out;
}

function distTo(spots: Spot[], x: number, z: number) {
  let best = Infinity;
  for (const s of spots) best = Math.min(best, Math.hypot(s.x - x, s.z - z) - s.r);
  return best;
}

const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Hügel: nahe der Bahn flach, weiter weg sanft ansteigend */
function hills(x: number, z: number) {
  return (
    Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038 - 0.7) * 3.2 +
    Math.sin(x * 0.11 + z * 0.07) * 1.1 +
    Math.cos(z * 0.13 - x * 0.05) * 0.8 +
    2.2
  );
}

export function buildScenery(def: HoleDef, built: BuiltHole): THREE.Group {
  const group = new THREE.Group();
  const spots = footprint(def, built);
  const box = new THREE.Box2();
  for (const s of spots) box.expandByPoint(new THREE.Vector2(s.x, s.z));
  const center = box.getCenter(new THREE.Vector2());
  const size = box.getSize(new THREE.Vector2());
  const rand = rng(def.name);

  // Grobes Raster für schnelle Abstandsabfragen
  const cell = 6;
  const grid = new Map<string, Spot[]>();
  for (const s of spots) {
    const k = `${Math.floor(s.x / cell)},${Math.floor(s.z / cell)}`;
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(s);
  }
  const near = (x: number, z: number, maxR: number) => {
    const out: Spot[] = [];
    const n = Math.ceil(maxR / cell) + 1;
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) out.push(...(grid.get(`${cx + i},${cz + j}`) ?? []));
    return out;
  };
  const clearance = (x: number, z: number) => {
    const list = near(x, z, 18);
    return list.length ? distTo(list, x, z) : 18;
  };
  const heightAt = (x: number, z: number, d = clearance(x, z)) => GROUND_Y + hills(x, z) * smooth(10, 40, d);

  // ---------- Gelände ----------
  const extent = Math.max(size.x, size.y) / 2 + 110;
  const seg = 90;
  const groundGeo = new THREE.PlaneGeometry(extent * 2, extent * 2, seg, seg).rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position;
  const colors: number[] = [];
  const g1 = new THREE.Color(MAP.meadow[0]), g2 = new THREE.Color(MAP.meadow[1]), g3 = new THREE.Color(MAP.meadow[2]);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + center.x, z = pos.getZ(i) + center.y;
    const d = clearance(x, z);
    pos.setXYZ(i, x, heightAt(x, z, d) - 0.02, z);
    const n = Math.sin(x * 0.3) * Math.cos(z * 0.27) * 0.5 + Math.sin(x * 0.07 + z * 0.09) * 0.5;
    c.copy(g1).lerp(n > 0 ? g2 : g3, Math.abs(n));
    colors.push(c.r, c.g, c.b);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.name = 'terrain';
  ground.receiveShadow = true;
  group.add(ground);

  // ---------- Pflanzen und Steine (instanziert) ----------
  const flat = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true });
  const trunkMat = flat(MAP.earthTop);

  const pineCrown = mergeGeometries([
    new THREE.ConeGeometry(1.3, 1.8, 7).translate(0, 1.6, 0),
    new THREE.ConeGeometry(1.05, 1.6, 7).translate(0, 2.4, 0),
    new THREE.ConeGeometry(0.75, 1.4, 7).translate(0, 3.15, 0),
  ])!;
  const roundCrown = mergeGeometries([
    new THREE.IcosahedronGeometry(1.2, 0).translate(0, 2.2, 0),
    new THREE.IcosahedronGeometry(0.85, 0).translate(0.55, 2.7, 0.2),
    new THREE.IcosahedronGeometry(0.8, 0).translate(-0.5, 2.6, -0.3),
  ])!;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.6, 6).translate(0, 0.8, 0);
  const bushGeo = mergeGeometries([
    new THREE.IcosahedronGeometry(0.55, 0).translate(0, 0.35, 0),
    new THREE.IcosahedronGeometry(0.4, 0).translate(0.45, 0.28, 0.1),
    new THREE.IcosahedronGeometry(0.38, 0).translate(-0.4, 0.25, -0.15),
  ])!;
  const rockGeo = new THREE.DodecahedronGeometry(0.5, 0).scale(1, 0.6, 0.85).translate(0, 0.15, 0);
  const flowerGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.015, 0.015, 0.22, 4).translate(0, 0.11, 0),
    new THREE.IcosahedronGeometry(0.11, 0).scale(1, 0.6, 1).translate(0, 0.24, 0),
  ])!;

  type Kind = { geo: THREE.BufferGeometry; mat: THREE.Material; colors?: number[]; shadow: boolean; trunk?: boolean };
  const kinds: Record<string, Kind> = {
    pine: { geo: pineCrown, mat: flat(0xffffff), colors: [0x2d6a4f, 0x1b4332, 0x40916c], shadow: true, trunk: true },
    round: { geo: roundCrown, mat: flat(0xffffff), colors: [0x52b788, 0x74c69d, 0x95d5b2, 0xe9c46a, 0xf4a261], shadow: true, trunk: true },
    bush: { geo: bushGeo, mat: flat(0xffffff), colors: [0x40916c, 0x52b788, 0x2d6a4f], shadow: true },
    rock: { geo: rockGeo, mat: flat(0xffffff), colors: [0x9a9a9a, 0x8d99ae, 0xadb5bd], shadow: true },
    flower: { geo: flowerGeo, mat: flat(0xffffff), colors: [0xff6b6b, 0xffd166, 0xffffff, 0xc77dff], shadow: false },
  };
  const placed: Record<string, THREE.Matrix4[]> = { pine: [], round: [], bush: [], rock: [], flower: [] };
  const trunks: THREE.Matrix4[] = [];
  const taken: Spot[] = [];

  const area = (extent * 2) ** 2;
  const tryPlace = (kind: string, count: number, minD: number, maxD: number, minScale: number, maxScale: number, gap: number) => {
    let n = 0;
    for (let tries = 0; tries < count * 12 && n < count; tries++) {
      const x = center.x + (rand() * 2 - 1) * extent * 0.92;
      const z = center.y + (rand() * 2 - 1) * extent * 0.92;
      const d = clearance(x, z);
      if (d < minD || d > maxD) continue;
      // nicht in andere Bäume hinein
      const s = minScale + rand() * (maxScale - minScale);
      if (gap > 0 && taken.some((t) => Math.hypot(t.x - x, t.z - z) < (t.r + gap * s) * 0.8)) continue;
      if (gap > 0) taken.push({ x, z, r: gap * s });
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, heightAt(x, z, d) - 0.05, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
        new THREE.Vector3(s, s * (0.85 + rand() * 0.3), s),
      );
      placed[kind].push(m);
      if (kinds[kind].trunk) trunks.push(m);
      n++;
    }
  };
  const density = area / 10000;
  tryPlace('pine', Math.round(55 * density), 6, 200, 0.8, 1.5, 1.3);
  tryPlace('round', Math.round(45 * density), 6, 200, 0.7, 1.3, 1.3);
  tryPlace('pine', Math.round(25 * density), 4.5, 14, 0.7, 1.1, 1.3);
  tryPlace('bush', Math.round(40 * density), 1.8, 40, 0.7, 1.3, 0.7);
  tryPlace('rock', Math.round(22 * density), 1.6, 60, 0.5, 1.6, 0.6);
  tryPlace('flower', Math.round(90 * density), 1.2, 25, 0.8, 1.3, 0);

  for (const [kind, mats] of Object.entries(placed)) {
    if (!mats.length) continue;
    const k = kinds[kind];
    const inst = new THREE.InstancedMesh(k.geo, k.mat, mats.length);
    mats.forEach((m, i) => {
      inst.setMatrixAt(i, m);
      const cols = k.colors ?? [0xffffff];
      inst.setColorAt(i, new THREE.Color(cols[Math.floor(rand() * cols.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.06));
    });
    inst.castShadow = k.shadow;
    inst.receiveShadow = true;
    group.add(inst);
  }
  if (trunks.length) {
    const inst = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
    trunks.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.castShadow = true;
    group.add(inst);
  }

  // ---------- Wolken ----------
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xdde8f0, emissiveIntensity: 0.5, flatShading: true, fog: false });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    const a = rand() * Math.PI * 2;
    const r = 70 + rand() * 110;
    cloud.position.set(center.x + Math.cos(a) * r, 38 + rand() * 30, center.y + Math.sin(a) * r);
    const n = 3 + Math.floor(rand() * 4);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(puff, cloudMat);
      const s = 4 + rand() * 5;
      m.scale.set(s * 1.4, s * 0.7, s);
      m.position.set((j - n / 2) * 5 + rand() * 2, rand() * 2, rand() * 4);
      cloud.add(m);
    }
    group.add(cloud);
  }
  return group;
}

/** Himmelskuppel mit Farbverlauf (folgt der Kamera) */
export function createSky(horizon: number, top: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(380, 32, 16);
  const cols: number[] = [];
  const h = new THREE.Color(horizon), t = new THREE.Color(top), c = new THREE.Color();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 380;
    c.copy(h).lerp(t, THREE.MathUtils.clamp(Math.pow(Math.max(0, y), 0.6), 0, 1));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  return sky;
}
