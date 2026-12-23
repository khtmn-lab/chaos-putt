// Landschaft rund um eine Bahn: Gelände, Wald, Unterholz, Deko am Bahnrand, große Einzelstücke.
// Alles hängt nur von Bahn, Landschaft und Startwert ab, dadurch sehen alle Spieler dasselbe.
import * as THREE from 'three';
import { GROUND_Y, type BuiltHole } from '../course/build';
import type { HoleDef } from '../course/types';
import { glowBoost, glowing, lit, paintLights, type LightSpot } from '../gfx/glow';
import { mood } from '../gfx/mood';
import { buildAnimals, type Live, type World } from './animals';
import { Basin, BASIN_Y } from './basin';
import { DECO, decoFits } from './deco';
import { buildFestival, festival, type Tree } from './festival';
import { hash, mulberry, type Geo } from './geo';
import { bladeClump, bladeLook, clearPush, push, PUSH_GLSL, pushGrass, trackEdges } from './grass';
import { groundDetail } from './ground';
import { landmark, type LandmarkKind } from './landmarks';
import { buildLife } from './life';
import { buildPeople, type People } from './people';
import { prop, type PropKind } from './plants';
import { buildShafts } from './shafts';
import type { SceneryPick, Theme } from './themes';
import { buildSea, pondGeometry, pondMaterial, waterLily } from './water';

export { Backdrop } from './backdrop';
export { campaignScenery, EDITOR_SCENERY, editorScenery, pickScenery, THEMES, type SceneryPick } from './themes';

/** Baum oder großes Einzelstück, dem die Kamera ausweicht */
export interface Obstacle {
  x: number;
  z: number;
  r: number;
  /** Höhe der Oberkante */
  top: number;
}

interface Spot {
  x: number;
  z: number;
  r: number;
}

/** Grundriss der Bahn als Kreise */
function footprint(def: HoleDef, built: BuiltHole): Spot[] {
  const out: Spot[] = [];
  for (const t of built.tracks) {
    let last = -Infinity;
    for (const s of t.samples) {
      if (s.dist - last < 0.9) continue;
      last = s.dist;
      out.push({ x: s.center.x, z: s.center.z, r: s.width / 2 + 0.5 });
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

const smooth = THREE.MathUtils.smoothstep;

/** Hügel: nahe der Bahn flach, weiter weg sanft ansteigend */
function hills(x: number, z: number) {
  return (
    Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038 - 0.7) * 3.2 +
    Math.sin(x * 0.11 + z * 0.07) * 1.1 +
    Math.cos(z * 0.13 - x * 0.05) * 0.8 +
    2.2
  );
}

const SEA = -0.95;

/**
 * Geländehöhe über GROUND_Y. Bis 18 m neben der Bahn ist sie in jeder Landschaft gleich:
 * dort können Ventilatoren stehen, die über mehrere Runden liegen bleiben.
 */
function relief(shape: Theme['shape'], x: number, z: number, d: number) {
  const base = hills(x, z) * smooth(d, 10, 40);
  if (shape === 'hills') return base;
  const k = smooth(d, 18, 45);
  if (shape === 'dunes') return base * (1 - k) + (Math.abs(Math.sin(x * 0.05 + z * 0.03)) * 3 + Math.sin(z * 0.09) * 0.6) * k;
  const coast = d + Math.sin(x * 0.09) * 5 + Math.cos(z * 0.08 + x * 0.03) * 5;
  const s = smooth(coast, 20, 46) * smooth(d, 18, 24);
  return base * (1 - s) - 5 * s;
}

// ---------- Material ----------

const wind = { value: 0 };
const plain = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const MAT = {
  still: plain(),
  sway: plain(),
  /** Gras und Blumen: wie sway, weichen außerdem dem Ball aus */
  soft: plain(),
  single: plain(),
  glow: glowing(new THREE.MeshBasicMaterial({ vertexColors: true })),
  glowSingle: glowing(new THREE.MeshBasicMaterial({ vertexColors: true })),
};
const swaying = (soft: boolean) => (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.uniforms.wind = wind;
  if (soft) s.uniforms.push = push;
  s.vertexShader = `uniform float wind;\n${soft ? `uniform vec4 push[${push.value.length}];\n` : ''}${s.vertexShader}`.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
      float bend = position.y * position.y * 0.006 + position.y * 0.012;
      transformed.x += sin(wind * 1.3 + ph) * bend;
      transformed.z += cos(wind * 1.1 + ph * 1.4) * bend * 0.7;
    #endif
    ${soft ? PUSH_GLSL : ''}`,
  );
  // Halme sind flach: auch von hinten so hell wie von vorn
  if (soft) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
};
MAT.sway.onBeforeCompile = swaying(false);
MAT.soft.onBeforeCompile = swaying(true);
MAT.soft.customProgramCacheKey = () => 'soft';
for (const m of [MAT.still, MAT.sway, MAT.soft, MAT.single]) lit(m);

/** Zähflüssige Lava: dunkle Krustenschollen auf heller Glut */
function lava(m: THREE.Material) {
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind;
    s.uniforms.glowBoost = glowBoost;
    s.vertexShader = `varying vec2 vGround;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    s.fragmentShader = `uniform float wind, glowBoost;\nvarying vec2 vGround;\n${s.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 q = vGround * 1.5;
        for (int i = 0; i < 3; i++) q += 0.6 * sin(q.yx * 1.3 + vec2(wind * 0.16, -wind * 0.12) + float(i) * 2.1);
        float net = 1.0 - min(abs(sin(q.x)), abs(sin(q.y)));
        diffuseColor.rgb = mix(vec3(0.1, 0.025, 0.02), diffuseColor.rgb, smoothstep(0.3, 0.75, net));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.72, 0.2), smoothstep(0.82, 1.0, net));
        diffuseColor.rgb *= mix(1.0, glowBoost, smoothstep(0.45, 0.95, net));
      }`,
    );
  };
  m.customProgramCacheKey = () => 'lava';
}

/** Hafenwasser: helle, langsam wandernde Wellenlinien */
function ripples(m: THREE.Material) {
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind;
    s.vertexShader = `varying vec2 vGround;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    s.fragmentShader = `uniform float wind;\nvarying vec2 vGround;\n${s.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 q = vGround * vec2(0.55, 0.9);
        for (int i = 0; i < 3; i++) q += 0.55 * sin(q.yx * 1.4 + vec2(wind * 0.35, -wind * 0.28) + float(i) * 1.9);
        float net = 1.0 - min(abs(sin(q.x)), abs(sin(q.y)));
        diffuseColor.rgb *= 0.86 + 0.2 * sin(vGround.x * 0.11 + wind * 0.1) * sin(vGround.y * 0.13);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.93, 0.95), 0.5 * smoothstep(0.9, 1.0, net));
      }`,
    );
  };
  m.customProgramCacheKey = () => 'ripples';
}

/** Schild am Abschlag: neben der Bahn, ein Stück vor dem Ball und gut im Bild */
function signSpot(def: HoleDef, world: World): Scenery['sign'] {
  const [sx, , sz] = def.start;
  const yaw = def.startYaw ?? Math.atan2(sx - def.cup[0], sz - def.cup[2]);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  // zuletzt weiter weg suchen (breite Bahnen)
  for (const [ahead, near, far] of [[3, 1, 5.5], [2.2, 1, 5.5], [3.8, 1, 5.5], [1.4, 1, 5.5], [0.4, 1, 5.5], [5, 1, 10], [8, 1, 10], [-1, 1, 10]])
    for (let side = near; side < far; side += 0.2)
      for (const s of [-1, 1]) {
        const x = sx + fx * ahead - fz * side * s, z = sz + fz * ahead + fx * side * s;
        if (!world.free(x, z, 0.6) || world.clearance(x, z) < 0.35 || world.clearance(x - fz * 0.7, z + fx * 0.7) < 0.1 || world.clearance(x + fz * 0.7, z - fx * 0.7) < 0.1) continue;
        // schaut zur Kamera hinter dem Ball
        return { x, y: world.ground(x, z), z, yaw: Math.atan2(sx - fx * 3 - x, sz - fz * 3 - z) };
      }
  return null;
}

/** Dichteste Einstellung für Pflanzen */
export const MAX_PLANTS = 1.6;
/** Diese Bäume stehen auch bei der luftigsten Einstellung */
const ALWAYS = 0.4;
/** Wie weit das Licht leuchtender Dinge reicht */
const SHINE: Partial<Record<PropKind, number>> = { lamp: 3.4, torch: 3.2, brazier: 3.6, stoneLantern: 2.6, redLantern: 2.8, lavaRock: 2, crystal: 1.9, glowshroom: 1.8 };
const hues = new WeakMap<Geo, THREE.Color>();
/** Mittlere Farbe eines leuchtenden Teils, kräftig genug zum Beleuchten */
function hue(g: Geo) {
  let c = hues.get(g);
  if (!c) {
    c = new THREE.Color(0, 0, 0);
    const a = g.attributes.color;
    for (let i = 0; i < a.count; i++) c.add(new THREE.Color().fromBufferAttribute(a, i));
    c.multiplyScalar(1 / Math.max(c.r, c.g, c.b, 0.001));
    hues.set(g, c);
  }
  return c;
}
const clumps = new Map<string, Geo[]>();
function bladesOf(themeId: string) {
  let list = clumps.get(themeId);
  const [dark, light] = bladeLook(themeId);
  // drei für die Wiese, drei für die Kante der Bahn
  if (!list) clumps.set(themeId, (list = [1, 2, 3, 4, 5, 6].map((s) => bladeClump(dark, light, s, s > 3))));
  return list;
}

/** Blütenfarben der Seerosen */
const LILIES: Record<string, [number, number]> = { meadow: [0xf6a8c4, 0xffffff], autumn: [0xf3d9a0, 0xfffaf0], sakura: [0xf07aa6, 0xffe0ec], night: [0x7f8fe8, 0xe4f4ff] };

/** Kantenlänge der Kacheln, in die Pflanzen aufgeteilt werden (nur sichtbare werden gezeichnet) */
const TILE = 64;

export interface Scenery {
  group: THREE.Group;
  terrain: THREE.Mesh;
  /** Abstand eines Punkts zum Rand der Bahn (negativ = auf der Bahn) */
  clearance: (x: number, z: number) => number;
  /** Bäume und große Einzelstücke nah an der Bahn */
  obstacles: Obstacle[];
  /** Höhe des Geländes */
  heightAt: (x: number, z: number) => number;
  /** Pflanzendichte: 1 = normal, weniger = luftig, mehr = dicht (bis MAX_PLANTS) */
  setDensity: (k: number) => void;
  /** Ab jetzt zu sehen: Lampenlicht und Gras gelten immer nur für eine Landschaft */
  enter: () => void;
  /** ball = eigener Ball, dem das Publikum nachschaut und das Gras ausweicht */
  update: (t: number, ball?: THREE.Vector3) => void;
  /** Publikum am Grün (nicht im Editor) */
  people: People | null;
  /** Platz für das Schild am Abschlag, y = Boden */
  sign: { x: number; y: number; z: number; yaw: number } | null;
  /** Liegt hier ein Teich, das Meer oder Lava? y = Oberfläche */
  liquidAt: (x: number, z: number) => { kind: 'water' | 'lava'; y: number } | null;
  dispose: () => void;
}

/** Landschaft am Stück bauen */
export function buildScenery(def: HoleDef, built: BuiltHole, look: SceneryPick): Scenery {
  const steps = sceneryParts(def, built, look);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Dasselbe in kleinen Stücken: an jedem yield darf das Spiel ein Bild zeichnen (src/preload.ts) */
export function* sceneryParts(def: HoleDef, built: BuiltHole, { theme, seed, light, keep = [] }: SceneryPick): Generator<void, Scenery> {
  const group = new THREE.Group();
  const owned: { dispose: () => void }[] = [];
  const spins: { o: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[] = [];
  /** Schornsteine, aus denen Rauch steigt */
  const chimneys: THREE.Vector3[] = [];
  const spots = footprint(def, built);
  const bounds = new THREE.Box2();
  for (const s of spots) bounds.expandByPoint(new THREE.Vector2(s.x, s.z));
  const center = bounds.getCenter(new THREE.Vector2());
  const size = bounds.getSize(new THREE.Vector2());
  const rand = mulberry(seed);

  let nearest = spots[0];
  const clearance = (x: number, z: number) => {
    let best = Infinity;
    for (const s of spots) {
      const dx = s.x - x, dz = s.z - z;
      const d = Math.sqrt(dx * dx + dz * dz) - s.r;
      if (d < best) {
        best = d;
        nearest = s;
      }
    }
    return best;
  };
  // Hafenbecken zählt für die Hügel wie ein Stück Bahn, damit rundherum alles flach bleibt
  const basin = def.basin ? new Basin(def.basin) : null;
  const heightAt = (x: number, z: number, d: number) => {
    if (!basin) return GROUND_Y + relief(theme.shape, x, z, d);
    const shore = basin.distance(x, z);
    return GROUND_Y + relief(theme.shape, x, z, Math.min(d, Math.max(0, shore))) - 2 * smooth(-shore, 0.2, 2.5);
  };

  // ---------- Gelände ----------
  const extent = Math.max(size.x, size.y) / 2 + 125;
  const seg = light ? 70 : 130;
  const geo = new THREE.PlaneGeometry(extent * 2, extent * 2, seg, seg).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const [g1, g2, g3] = theme.ground.map((c) => new THREE.Color(c));
  const wet = g3.clone().multiplyScalar(0.7);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (i % 200 === 0) yield;
    const x = pos.getX(i) + center.x, z = pos.getZ(i) + center.y;
    const y = heightAt(x, z, clearance(x, z));
    pos.setXYZ(i, x, y - 0.02, z);
    const n = Math.sin(x * 0.3) * Math.cos(z * 0.27) * 0.5 + Math.sin(x * 0.07 + z * 0.09) * 0.5;
    c.copy(g1).lerp(n > 0 ? g2 : g3, Math.abs(n));
    if (theme.shape === 'island') c.lerp(wet, smooth(GROUND_Y + SEA + 0.5 - y, 0, 0.7));
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  groundDetail(terrain.material, theme.id, wind, !!theme.underwater);
  lit(terrain.material);
  terrain.receiveShadow = true;
  group.add(terrain);
  owned.push(geo, terrain.material);

  const lavaMat = (color: number) => {
    const m = new THREE.MeshBasicMaterial({ color });
    lava(m);
    owned.push(m);
    return m;
  };
  if (basin) {
    const g = basin.water();
    let m: THREE.Material;
    if (theme.pond?.glow) m = lavaMat(theme.pond.water);
    else {
      ripples((m = new THREE.MeshPhongMaterial({ color: 0x2f8fa8, transparent: true, opacity: 0.92, shininess: 90, specular: 0x3a4a55 })));
      owned.push(m);
    }
    const water = new THREE.Mesh(g, m);
    water.receiveShadow = true;
    const quay = new THREE.Mesh(basin.quay(0xa9a59a), MAT.single);
    quay.castShadow = quay.receiveShadow = true;
    owned.push(g, quay.geometry);
    group.add(water, quay);
  }
  const isIsland = theme.shape === 'island';
  let sea: THREE.Mesh | null = null;
  if (isIsland) {
    const m = (sea = buildSea(geo, GROUND_Y + SEA, center, theme, wind));
    owned.push(m.geometry, m.material as THREE.Material);
    group.add(m);
  }

  // ---------- Verteilen ----------
  /** Belegte Plätze (große Einzelstücke, Teiche, Deko am Rand) */
  const taken: Spot[] = keep.map(([x, z]) => ({ x, z, r: 0.5 }));
  const isFree = (x: number, z: number, r: number) => (!basin || basin.distance(x, z) > r + 0.8) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const tiles = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean; m: THREE.Matrix4[]; tint: number[]; at: number[] }>();
  /** Ab dieser Pflanzendichte steht das nächste Stück */
  let rank = 0;
  const lights: LightSpot[] = [];
  /** Bäume nah an der Bahn, die bei jeder Dichte stehen */
  const steady: (Tree & Obstacle)[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const obstacles: Obstacle[] = [];
  const allObstacles: (Obstacle & { at: number })[] = [];
  const block = (o: Obstacle) => void allObstacles.push({ ...o, at: rank });
  const add = (id: string, g: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean, m: THREE.Matrix4, tint: number) => {
    const x = m.elements[12], z = m.elements[14], key = `${id}|${Math.floor(x / TILE)}|${Math.floor(z / TILE)}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { geo: g, mat, shadow, m: [], tint: [], at: [] }));
    t.m.push(m);
    t.tint.push(tint);
    t.at.push(rank);
  };
  const isTree = new Set<PropKind>(theme.trees.map(([k]) => k));

  const put = (kind: PropKind, x: number, z: number, d: number, scale: number, r: () => number, yaw = r() * Math.PI * 2, y = heightAt(x, z, d) - 0.05, far = d > 32 || !!light) => {
    const model = prop(kind);
    const list = (far && model.far) || model.variants;
    const v = Math.floor(r() * list.length);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, yaw), new THREE.Vector3(scale, scale * (0.9 + r() * 0.2), scale));
    const tint = 0.9 + r() * 0.16;
    // weiter weg kommt die Kamera nie hin
    if (d < 14 && isTree.has(kind)) {
      if (!list[v].boundingBox) list[v].computeBoundingBox();
      const b = list[v].boundingBox!;
      const o = { x, z, r: ((b.max.x - b.min.x + b.max.z - b.min.z) / 4) * scale * 0.75, top: y + b.max.y * scale };
      block(o);
      if (rank <= ALWAYS) steady.push({ ...o, geo: list[v], m, d });
    }
    add(`${kind}${far ? 'f' : ''}${v}`, list[v], model.sway ? (model.shadow ? MAT.sway : MAT.soft) : MAT.still, !!model.shadow && d < 30, m, tint);
    if (model.glow) {
      add(`${kind}*`, model.glow, MAT.glow, false, m, tint);
      if (d < 16 && rank <= 1) lights.push({ x, z, r: (SHINE[kind] ?? 1.7) * scale, color: hue(model.glow) });
    }
  };
  const choose = (mix: [PropKind, number][], r: () => number): PropKind => {
    let k = r() * mix.reduce((a, [, w]) => a + w, 0);
    for (const [kind, w] of mix) if ((k -= w) <= 0) return kind;
    return mix[0][0];
  };
  /** Zufälliger freier Platz mit Abstand minD..maxD zur Bahn */
  const findSpot = (minD: number, maxD: number, r: number): (Spot & { d: number; yaw: number }) | null => {
    for (let i = 0; i < 80; i++) {
      const s = spots[Math.floor(rand() * spots.length)];
      const a = rand() * Math.PI * 2, l = s.r + minD + rand() * (maxD - minD);
      const x = s.x + Math.cos(a) * l, z = s.z + Math.sin(a) * l;
      const d = clearance(x, z);
      if (d < minD || d > maxD || !isFree(x, z, r)) continue;
      return { x, z, r, d, yaw: Math.atan2(nearest.x - x, nearest.z - z) };
    }
    return null;
  };

  const showLandmark = (kind: LandmarkKind, x: number, y: number, z: number, yaw: number, size = 1) => {
    const lm = landmark(kind);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.scale.setScalar(size);
    const body = new THREE.Mesh(lm.body, MAT.single);
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    if (!lm.body.boundingBox) lm.body.computeBoundingBox();
    block({ x, z, r: lm.r * 0.8 * size, top: y + lm.body.boundingBox!.max.y * size });
    if (lm.glow) {
      g.add(new THREE.Mesh(lm.glow, MAT.glowSingle));
      if (!lm.glow.boundingBox) lm.glow.computeBoundingBox();
      const at = lm.glow.boundingBox!.getCenter(new THREE.Vector3()).multiplyScalar(size).applyAxisAngle(up, yaw);
      lights.push({ x: x + at.x, z: z + at.z, r: lm.r * size + 1.5, color: hue(lm.glow).clone().multiplyScalar(0.7) });
    }
    if (lm.spin) {
      const rotor = new THREE.Mesh(lm.spin.geo, lm.spin.glow ? MAT.glowSingle : MAT.single);
      rotor.position.set(...lm.spin.at);
      g.add(rotor);
      spins.push({ o: rotor, speed: lm.spin.speed * Math.PI * 2, axis: lm.spin.axis ?? 'z' });
    }
    for (const at of lm.smoke ?? []) chimneys.push(new THREE.Vector3(...at).multiplyScalar(size).applyAxisAngle(up, yaw).add(g.position));
    group.add(g);
  };

  // Von Hand gesetzte Deko (Strecken-Editor) zuerst, alles andere weicht ihr aus
  for (const s of def.deco ?? []) {
    const info = DECO[s.kind];
    const d = clearance(s.x, s.z);
    if (!info || !decoFits(info, s.size, d)) continue;
    taken.push({ x: s.x, z: s.z, r: info.r * s.size });
    if (info.tree) isTree.add(info.prop!);
    const y = heightAt(s.x, s.z, d) - 0.05;
    if (info.landmark) showLandmark(info.landmark, s.x, y, s.z, s.yaw, s.size);
    else if (info.prop) {
      // erste Zufallszahl wählt die Variante, die übrigen sind neutral
      const n = prop(info.prop).variants.length;
      let first = true;
      put(info.prop, s.x, s.z, d, s.size, () => (first ? ((first = false), ((s.v % n) + 0.5) / n) : 0.5), s.yaw, y, false);
    }
  }

  // Schild, Publikum und Tiere: zuerst Platz sichern, dann wächst der Rest darum herum
  let sign: Scenery['sign'] = null;
  let people: People | null = null;
  const alive: Live[] = [];
  const ponds: { x: number; z: number; r: number; y: number }[] = [];
  /** Auslauf der Tiere: hier stehen keine Bäume und Büsche */
  const meadows: Spot[] = [];
  const roomy = (x: number, z: number, r: number) => isFree(x, z, r) && meadows.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r * 0.4);
  const world: World = {
    find: (r, minD, maxD, space) => {
      for (let i = 0; i < 60; i++) {
        const s = spots[Math.floor(r() * spots.length)];
        const a = r() * Math.PI * 2, l = s.r + minD + r() * (maxD - minD);
        const x = s.x + Math.cos(a) * l, z = s.z + Math.sin(a) * l, d = clearance(x, z);
        if (d >= minD && d <= maxD && isFree(x, z, space)) return { x, z };
      }
      return null;
    },
    ground: (x, z) => heightAt(x, z, clearance(x, z)) - 0.02,
    clearance,
    free: isFree,
    reserve: (x, z, r) => void meadows.push({ x, z, r }),
    material: MAT.still,
    single: MAT.single,
    glow: MAT.glow,
  };

  if (!light) {
    sign = signSpot(def, world);
    if (sign) taken.push({ x: sign.x, z: sign.z, r: 1 });
    people = buildPeople(theme.id, seed, def.cup, def.start, {
      ...world,
      reserve: (x, z, r) => {
        taken.push({ x, z, r });
        block({ x, z, r: 1.1, top: def.cup[1] + 1.4 });
      },
    });
    alive.push(people);

    const placeLandmark = (kind: LandmarkKind, minD: number, maxD: number, y?: number) => {
      const lm = landmark(kind);
      const s = findSpot(minD, maxD, lm.r);
      if (!s) return;
      taken.push({ ...s, r: lm.r + 0.8 });
      showLandmark(kind, s.x, y ?? heightAt(s.x, s.z, s.d) - 0.05, s.z, s.yaw + (rand() - 0.5) * 0.5);
    };
    // Große Einzelstücke: lange Strecken bekommen mehr davon
    const length = size.x + size.y;
    for (let i = 0, n = Math.max(3, 2 + Math.round(length / 45)); i < n; i++) {
      const kind = theme.landmarks[i % theme.landmarks.length];
      const r = landmark(kind).r;
      placeLandmark(kind, r + 2.5, r + 11);
    }

    // Teiche liegen im flachen Bereich nahe der Bahn
    const pond = theme.pond;
    for (let i = 0, n = pond ? 1 + Math.round(length / 70) : 0; pond && i < n; i++) {
      const r = 2 + rand() * 1.4;
      const s = findSpot(r + 1.2, r + 5, r + 0.6);
      if (!s) continue;
      taken.push({ ...s, r: r + 0.7 });
      const p1 = rand() * 6, p2 = rand() * 6;
      const edge = (a: number) => r * (1 + Math.sin(a * 2 + p1) * 0.13 + Math.sin(a * 3 + p2) * 0.07);
      const g = pondGeometry(edge), pm = pond.glow ? lavaMat(pond.water) : pondMaterial(theme, wind);
      owned.push(g, pm);
      if (pond.glow) lights.push({ x: s.x, z: s.z, r: r + 3.4, color: new THREE.Color(1, 0.34, 0.07) });
      // knapp über dem höchsten Geländepunkt am Ufer, damit nichts durchs Wasser ragt
      let y = -Infinity;
      for (let k = 0; k < 12; k++) {
        const x = s.x + Math.cos(k * 0.524) * r * 1.2, z = s.z + Math.sin(k * 0.524) * r * 1.2;
        y = Math.max(y, heightAt(x, z, clearance(x, z)));
      }
      const water = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(g, pm);
      water.position.set(s.x, y + 0.05, s.z);
      ponds.push({ x: s.x, z: s.z, r: r * 0.95, y: y + 0.05 });
      water.receiveShadow = true;
      group.add(water);
      const palms = pond.rim === 'palm';
      const n2 = palms ? 6 : Math.round(r * 7);
      for (let k = 0; k < n2; k++) {
        const a = ((k + rand() * 0.5) / n2) * Math.PI * 2, e = edge(a) + (palms ? 0.6 : 0.1);
        const x = s.x + Math.cos(a) * e, z = s.z + Math.sin(a) * e;
        const d = clearance(x, z);
        if (!palms || d > 3) put(pond.rim, x, z, d, palms ? 0.8 + rand() * 0.3 : 0.55 + rand() * 0.4, rand);
      }
      if (pond.lilies !== undefined) {
        const lg = new THREE.CircleGeometry(0.26, 9, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2);
        const lm = new THREE.MeshLambertMaterial({ color: pond.lilies });
        const [petal, tip] = LILIES[theme.id] ?? LILIES.meadow;
        const bloom = waterLily(petal, tip);
        owned.push(lg, lm, bloom);
        for (let k = 0; k < 7; k++) {
          const a = rand() * Math.PI * 2, e = edge(a) * (0.25 + rand() * 0.5);
          const m = new THREE.Mesh(lg, lm);
          m.position.set(s.x + Math.cos(a) * e, y + 0.075, s.z + Math.sin(a) * e);
          m.rotation.y = rand() * 6;
          m.scale.setScalar(0.7 + rand() * 0.6);
          group.add(m);
          if (k % 2) continue;
          const b = new THREE.Mesh(bloom, MAT.single);
          b.position.copy(m.position);
          b.rotation.y = k;
          b.scale.setScalar(m.scale.x * 1.15);
          b.castShadow = true;
          group.add(b);
        }
      }
    }

    // Deko am Bahnrand, zur Bahn gedreht
    for (let i = 0, n = 6 + Math.round(length / 5); i < n; i++) {
      const s = findSpot(1, 3.4, 1.3);
      if (!s) continue;
      taken.push({ ...s, r: 1.3 });
      put(theme.wayside[Math.floor(rand() * theme.wayside.length)], s.x, s.z, s.d, 0.95 + rand() * 0.15, rand, s.yaw + (rand() - 0.5) * 0.3);
    }
    yield;
    alive.push(buildAnimals(theme.id, seed, world));
    // Neben jedem Versteck wächst ein Busch: man muss schon hinschauen
    for (const [x, z] of keep) {
      clearance(x, z);
      const a = Math.atan2(nearest.z - z, nearest.x - x);
      for (const turn of [0.9, -0.9, 1.6, -1.6, 2.4, Math.PI]) {
        const bx = x + Math.cos(a + turn) * 1.05, bz = z + Math.sin(a + turn) * 1.05, d = clearance(bx, bz);
        if (d < 0.7 || keep.some(([kx, kz]) => Math.hypot(kx - bx, kz - bz) < 1)) continue;
        const r = mulberry(hash(seed, 77, Math.round(x * 10), Math.round(z * 10)));
        put(choose(theme.under, r), bx, bz, d, 0.95, r);
        break;
      }
    }
  }
  yield;
  if (!light) {
    alive.push(
      buildLife(theme.id, seed, world, {
        chimneys,
        ponds,
        pondLife: theme.pond?.life,
        tumbleweeds: theme.tumbleweeds,
        sea: isIsland ? { center, y: GROUND_Y + SEA, reach: Math.max(size.x, size.y) / 2, isSea: (x, z) => heightAt(x, z, clearance(x, z)) < GROUND_Y + SEA - 1.5 } : undefined,
      }),
    );
  }

  for (const a of alive) {
    group.add(a.group);
    owned.push(a);
  }

  // Schwärme kreisen neben der Bahn, nie darüber
  const swim: ((t: number) => void)[] = [];
  for (const w of light ? [] : theme.swimmers ?? []) {
    const model = prop(w.kind);
    const fish: { x: number; y: number; z: number; r: number; a: number; s: number; v: number }[] = [];
    for (let i = 0; i < w.groups; i++) {
      const s = findSpot(5, 13, 0);
      if (!s) continue;
      const r = Math.min(4, s.d - 2), y = heightAt(s.x, s.z, s.d) + w.height[0] + rand() * (w.height[1] - w.height[0]);
      const a = rand() * 6, v = (w.speed / r) * (rand() < 0.5 ? -1 : 1);
      for (let k = 0; k < w.size; k++)
        fish.push({ x: s.x, y: y + (rand() - 0.5) * 1.1, z: s.z, r: r + (rand() - 0.5) * 1.3, a: a + (w.size > 4 ? k * 0.13 : k * 2.1) + rand() * 0.12, s: 1 + rand() * 0.6, v });
    }
    model.variants.forEach((g, vi) => {
      const mine = fish.filter((_, i) => i % model.variants.length === vi);
      if (!mine.length) return;
      const meshes = [new THREE.InstancedMesh(g, MAT.still, mine.length), ...(model.glow ? [new THREE.InstancedMesh(model.glow, MAT.glow, mine.length)] : [])];
      for (const m of meshes) {
        m.frustumCulled = false;
        // MAT.still und MAT.glow rechnen mit einer Farbe je Stück
        mine.forEach((_, i) => m.setColorAt(i, new THREE.Color(1, 1, 1)));
        group.add(m);
        owned.push(m);
      }
      const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      swim.push((t) => {
        mine.forEach((f, i) => {
          const a = f.a + t * f.v;
          p.set(f.x + Math.cos(a) * f.r, f.y + Math.sin(t * 0.8 + i * 1.9) * 0.18, f.z + Math.sin(a) * f.r);
          q.setFromAxisAngle(up, -a + (f.v > 0 ? 0 : Math.PI) + Math.sin(t * 6 + i) * 0.09);
          m4.compose(p, q, sc.setScalar(f.s));
          for (const m of meshes) m.setMatrixAt(i, m4);
        });
        for (const m of meshes) m.instanceMatrix.needsUpdate = true;
      });
    });
  }
  for (const f of swim) f(0);

  /** Raster ablaufen: pro Zelle eigener Zufall, dadurch bleibt der Wald beim Umbauen der Strecke stehen */
  const scatter = function* (cell: number, salt: number, maxD: number, fn: (x: number, z: number, d: number, r: () => number) => void) {
    const m = Math.min(extent - 4, Math.max(size.x, size.y) / 2 + maxD + cell);
    const x0 = Math.floor((center.x - m) / cell), x1 = Math.ceil((center.x + m) / cell);
    const z0 = Math.floor((center.y - m) / cell), z1 = Math.ceil((center.y + m) / cell);
    for (let i = x0; i <= x1; i++, yield)
      for (let j = z0; j <= z1; j++) {
        const r = mulberry(hash(seed, salt, i, j));
        const x = (i + 0.5 + (r() - 0.5) * 0.75) * cell, z = (j + 0.5 + (r() - 0.5) * 0.75) * cell;
        const d = clearance(x, z);
        if (d <= maxD) fn(x, z, d, r);
      }
  };
  const off = (seed % 1000) * 0.37;
  /** 0 = Lichtung, 1 = dichter Wald */
  const woods = (x: number, z: number) => smooth(Math.sin(x * 0.075 + off) + Math.cos(z * 0.068 - off * 1.7) + Math.sin((x + z) * 0.041 + off * 0.6), -1, 0.35);
  const dry = (y: number) => !isIsland || y > GROUND_Y + SEA + 0.45;
  const thin = light ? 0.35 : 1;

  // Wald: am dichtesten im Ring um die Bahn, im Dunst weiter hinten lockerer
  yield* scatter(light ? 4.5 : 3.1, 1, light ? 45 : 110, (x, z, d, r) => {
    if (d < 4.6) return;
    const [dense, sparse] = theme.forest;
    const p = (sparse + (dense - sparse) * woods(x, z)) * smooth(d, 3, 9) * (1 - 0.45 * smooth(d, 45, 90));
    rank = r() / p;
    if (rank > MAX_PLANTS || !roomy(x, z, 1.1) || keep.some(([kx, kz]) => Math.hypot(kx - x, kz - z) < 2.7) || !dry(heightAt(x, z, d))) return;
    put(choose(theme.trees, r), x, z, d, ((d < 9 ? 0.7 : 0.85) + r() * 0.5) * (theme.treeScale ?? 1), r);
  });
  // Unterholz
  yield* scatter(2.3, 2, light ? 20 : 45, (x, z, d, r) => {
    if (d < 1.6) return;
    rank = r() / (0.34 * thin * (1 - 0.6 * smooth(d, 14, 40)));
    if (rank > MAX_PLANTS || !roomy(x, z, 0.7) || !dry(heightAt(x, z, d))) return;
    put(choose(theme.under, r), x, z, d, 0.65 + r() * 0.65, r);
  });
  if (!light) {
    // Gras und Blumeninseln nah an der Bahn
    yield* scatter(0.8, 3, 11, (x, z, d, r) => {
      if (d < 0.3) return;
      rank = r() / Math.max(0.001, 0.62 * (1 - smooth(d, 5, 11)));
      if (rank > MAX_PLANTS || !isFree(x, z, 0)) return;
      put(theme.grass, x, z, d, 0.8 + r() * 0.8, r);
    });
    yield* scatter(0.75, 4, 12, (x, z, d, r) => {
      const patch = Math.sin(x * 0.55 + off) * Math.cos(z * 0.6 - off) + Math.sin((x - z) * 0.23 + off);
      if (d < 0.5 || patch < 0.75) return;
      rank = r() / 0.6;
      if (rank > MAX_PLANTS || !isFree(x, z, 0)) return;
      const k = Math.abs(Math.floor(Math.sin(Math.floor(x / 7) * 3.1 + Math.floor(z / 7) * 5.7 + off) * 50));
      put(theme.patches[k % theme.patches.length], x, z, d, 0.8 + r() * 0.6, r);
    });
  }

  yield;
  let lightGain = 0;
  if (!light) {
    // Halme direkt am Bahnrand: oben an der Kante und unten, wo die Erde ins Gelände übergeht
    const list = bladesOf(theme.id), [, , tall, share] = bladeLook(theme.id);
    const blade = (x: number, y: number, z: number, yaw: number, size: number, r: () => number, v = Math.floor(r() * 3)) =>
      add(`blade${v}`, list[v], MAT.soft, false, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, yaw), new THREE.Vector3(size, size * tall, size)), 0.88 + r() * 0.2);
    for (const e of trackEdges(def, built, seed)) {
      rank = e.r() / share;
      if (rank <= MAX_PLANTS) blade(e.x, e.y, e.z, e.yaw, e.size * (0.75 + e.r() * 0.45), e.r, 3 + Math.floor(e.r() * 3));
    }
    const foot = (x: number, z: number, r: () => number) => {
      rank = r() / share;
      if (rank > MAX_PLANTS) return;
      const a = r() * Math.PI * 2, l = r() * 0.25, bx = x + Math.cos(a) * l, bz = z + Math.sin(a) * l, d = clearance(bx, bz);
      if (d > -0.32 && isFree(bx, bz, 0)) blade(bx, heightAt(bx, bz, d) - 0.03, bz, r() * 6, 0.8 + r() * 0.6, r);
    };
    built.tracks.forEach((t, ti) =>
      t.samples.forEach((s, i) => {
        for (const side of [-1, 1])
          for (let k = 0; k < 3; k++) {
            const r = mulberry(hash(seed, 92, ti, i, side, k)), off = side * (t.piece.width / 2 + 0.28 + r() ** 1.6 * 1.1);
            foot(s.center.x + s.right.x * off, s.center.z + s.right.z * off, r);
          }
      }),
    );
    def.pieces.forEach((p, pi) => {
      if (p.type !== 'box' || p.role !== 'floor') return;
      const [w, , d] = p.size, n = Math.round((w + d) * 2 * 6);
      for (let i = 0; i < n; i++) {
        const r = mulberry(hash(seed, 93, pi, i)), at = r() * (w + d) * 2, off = 0.28 + r() ** 1.6 * 0.9;
        const [x, z] = at < w ? [at - w / 2, -d / 2 - off] : at < w * 2 ? [at - w * 1.5, d / 2 + off] : at < w * 2 + d ? [-w / 2 - off, at - w * 2 - d / 2] : [w / 2 + off, at - w * 2 - d * 1.5];
        foot(p.pos[0] + x, p.pos[2] + z, r);
      }
    });
    rank = 0;
    yield;

    const { lamps, shafts } = mood(theme.id);
    // die Banden der Almhütte haben schon eigene Lichterketten
    const party = buildFestival(festival(), built, world, steady, seed, def.start, theme.id !== 'winter', (x, z, r) => void taken.push({ x, z, r }));
    if (party) {
      group.add(party.group);
      alive.push(party);
      owned.push(party);
      lights.push(...party.lights);
    }
    if (shafts) {
      const beams = buildShafts(theme, steady, clearance, (x, z) => heightAt(x, z, clearance(x, z)), mulberry(seed ^ 0x51f7), shafts, wind);
      if (beams) {
        group.add(beams);
        owned.push(beams.geometry, beams.material as THREE.Material);
      }
    }
    lightGain = party ? Math.max(lamps, 0.6) : lamps;
  }

  const tint = new THREE.Color();
  const beds: { mesh: THREE.InstancedMesh; at: number[] }[] = [];
  for (const t of tiles.values()) {
    yield;
    const inst = new THREE.InstancedMesh(t.geo, t.mat, t.m.length);
    // was zuerst wegfällt, liegt hinten: die Dichte stellt nur noch die Anzahl um
    const order = t.at.map((_, i) => i).sort((a, b) => t.at[a] - t.at[b]);
    order.forEach((from, i) => {
      inst.setMatrixAt(i, t.m[from]);
      inst.setColorAt(i, tint.setScalar(t.tint[from]));
    });
    beds.push({ mesh: inst, at: order.map((i) => t.at[i]) });
    inst.castShadow = t.shadow;
    inst.receiveShadow = t.mat !== MAT.glow;
    inst.computeBoundingSphere();
    group.add(inst);
    owned.push(inst);
  }

  const setDensity = (k: number) => {
    for (const b of beds) {
      const n = b.at.findIndex((v) => v > k);
      b.mesh.count = n < 0 ? b.at.length : n;
      b.mesh.visible = b.mesh.count > 0;
    }
    obstacles.length = 0;
    obstacles.push(...allObstacles.filter((o) => o.at <= k));
  };
  setDensity(1);

  return {
    group,
    terrain,
    enter: () => {
      paintLights(lights, lightGain);
      clearPush();
    },
    setDensity,
    clearance,
    obstacles,
    heightAt: (x, z) => Math.max(heightAt(x, z, clearance(x, z)), basin && basin.distance(x, z) < 0 ? BASIN_Y : -Infinity),
    people,
    sign,
    liquidAt: (x, z) => {
      if (basin && basin.distance(x, z) < 0) return { kind: theme.pond?.glow ? 'lava' : 'water', y: BASIN_Y };
      const p = ponds.find((o) => Math.hypot(o.x - x, o.z - z) < o.r);
      if (p) return { kind: theme.pond?.glow ? 'lava' : 'water', y: p.y };
      return isIsland && heightAt(x, z, clearance(x, z)) < GROUND_Y + SEA ? { kind: 'water', y: GROUND_Y + SEA } : null;
    },
    update: (t, ball) => {
      if (ball) {
        people?.watch(ball);
        pushGrass(t, ball);
      }
      for (const a of alive) a.update(t % 10000);
      wind.value = t % 10000;
      for (const s of spins) s.o.rotation[s.axis] = -(t * s.speed) % (Math.PI * 2);
      for (const f of swim) f(wind.value);
      // leichte Dünung
      if (sea) sea.position.y = GROUND_Y + SEA + Math.sin(t * 0.7) * 0.05;
    },
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}
