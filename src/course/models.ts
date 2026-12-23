// 3D-Modelle der Gegenstände (nur Grafik). Physik steht in items.ts.
//
// Farben und Materialien kommen aus dem Design der Landschaft (designs.ts): white() = Körper, green() = Akzent,
// brass() = Metall, oak()/walnut() = Holz, sign() = Pfeile, knob() = Erkennungszeichen. Rot nur als kleiner Warn-Akzent.
// Lokales Koordinatensystem: y = oben, -z = vorne (Pfeil-/Schubrichtung), Ursprung = Aufstellpunkt.
// Animationen: userData.update = (t: Sekunden) => void
import * as THREE from 'three';
import { glowBoost } from '../gfx/glow';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PALETTE = {
  white: 0xf8f5ee,
  green: 0x1d6b44,
  greenLight: 0x2f8a5b,
  brass: 0xd8ad5a,
  red: 0xd2433f,
  rubber: 0x26323a,
  steel: 0xc3cacf,
  banana: 0xf2cf4a,
};

import { applyPattern, type Mat } from './material';
import type { Design } from './designs';

type Anim = (t: number) => void;

let reflections: THREE.Texture | null = null;
/** Umgebung, die sich in Lack und Messing spiegelt. Vor dem ersten Modell setzen (macht game.ts). */
export function setReflections(tex: THREE.Texture) {
  reflections = tex;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Neues Material (für alles, was einzeln animiert wird) */
function own(color: number, o: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
  m.envMap = reflections;
  m.envMapIntensity = m.metalness > 0.6 ? 0.9 : 0.35;
  return m;
}
/** Gemeinsames Material (gecacht) */
function mat(color: number, roughness = 0.5, metalness = 0) {
  const key = `${color}/${roughness}/${metalness}`;
  let m = matCache.get(key);
  if (!m) matCache.set(key, (m = own(color, { roughness, metalness })));
  return m;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Holz mit feiner Maserung (gecacht) */
function wood(base: string, grain: string, side: THREE.Side = THREE.FrontSide) {
  const key = base + side;
  let m = matCache.get(key);
  if (!m) {
    const map = canvasTex(256, 256, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = grain;
      for (let i = 0; i < 46; i++) {
        g.globalAlpha = 0.08 + ((i * 37) % 10) / 45;
        g.lineWidth = 1 + (i % 3);
        const y = (i * 5.7) % 256;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x / 41 + i) * 3 * Math.sin((x / 256) * Math.PI));
        g.stroke();
      }
    });
    matCache.set(key, (m = own(0xffffff, { map, roughness: 0.55, side })));
  }
  return m;
}

let D: Design;
/** Design für alle ab jetzt gebauten Modelle (setzt designs.ts) */
export function useDesign(d: Design) {
  D = d;
}
const flatMats = new Map<string, THREE.MeshStandardMaterial>();
/** Gemeinsames Material für einfarbige Teile mit ähnlichem Glanz, Farbe steckt in den Ecken (weniger Zeichenaufrufe) */
function flatClass(d: Mat) {
  const metal = (d.metal ?? 0) >= 0.5, r = d.rough ?? 0.5;
  const rough = metal ? 0.27 : r < 0.36 ? 0.28 : r < 0.65 ? 0.5 : 0.85;
  const shine = d.shine ? Math.max(0.2, Math.round(d.shine * 4) / 4) : 0;
  const key = `${metal}/${rough}/${shine}`;
  let m = flatMats.get(key);
  if (!m) {
    m = own(0xffffff, { vertexColors: true, roughness: rough, metalness: metal ? 0.9 : 0 });
    if (shine) {
      m.onBeforeCompile = (s) => {
        s.uniforms.glowBoost = glowBoost;
        // nur kräftig Leuchtendes bekommt einen Schein
        s.fragmentShader = `uniform float glowBoost;\n${s.fragmentShader}`.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${shine.toFixed(2)}${shine >= 0.5 ? ' * mix(1.0, glowBoost, 0.2)' : ''};`);
      };
      m.customProgramCacheKey = () => `shine${shine}`;
    }
    flatMats.set(key, m);
  }
  return m;
}
/** Material aus einer Beschreibung (gecacht) */
export function pm(d: Mat): THREE.MeshStandardMaterial {
  const key = JSON.stringify(d);
  let m = matCache.get(key);
  if (!m) {
    m = own(d.c, { roughness: d.rough ?? 0.5, metalness: d.metal ?? 0 });
    if (d.shine) {
      m.emissive.setHex(d.c);
      m.emissiveIntensity = d.shine;
    }
    // einfarbig: fuse() darf es mit anderen einfarbigen Teilen zusammenlegen
    if (!d.p && d.top === undefined) m.userData.flat = flatClass(d);
    matCache.set(key, applyPattern(m, d));
  }
  return m;
}
export const white = () => pm(D.body);
export const green = () => pm(D.accent);
export const brass = () => pm(D.metal);
export const oak = () => pm(D.base);
export const walnut = () => pm(D.dark);
/** Pfeile und Zeichen: heben sich immer von accent ab */
export const sign = () => pm({ c: D.sign, rough: 0.4, shine: D.signGlow });
const steel = () => mat(PALETTE.steel, 0.3, 0.8);
const red = () => mat(PALETTE.red, 0.4);
const rubber = () => mat(PALETTE.rubber, 0.85);

const H = Math.PI / 2;
export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
}
export function group(...parts: THREE.Object3D[]) {
  const g = new THREE.Group();
  if (parts.length) g.add(...parts);
  return g;
}

/** Abgerundeter Quader */
export const rbox = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.max(0.002, Math.min(r, w / 2, h / 2, d / 2) - 0.001));
export const cyl = (top: number, bottom: number, h: number, n = Math.max(top, bottom) < 0.06 ? 10 : Math.max(top, bottom) < 0.25 ? 20 : 40) => new THREE.CylinderGeometry(top, bottom, h, n);
export const dome = (r: number, sy = 1) => new THREE.SphereGeometry(r, r < 0.3 ? 18 : 32, r < 0.3 ? 8 : 14, 0, Math.PI * 2, 0, H).scale(1, sy, 1);
/** Liegender Ring */
export const hoop = (R: number, r: number) => new THREE.TorusGeometry(R, r, r < 0.03 ? 6 : 10, R < 0.12 ? 20 : R < 0.3 ? 32 : 56).rotateX(H);

export function animate<T extends THREE.Object3D>(obj: T, fn: Anim) {
  obj.userData.update = fn;
  return obj;
}

/**
 * Fasst unbewegte Teile je Material zu einem Netz zusammen (weniger Zeichenaufrufe, wenn viele
 * Gegenstände auf der Strecke stehen). Nur für Gruppen verwenden, in denen sich nichts einzeln bewegt.
 */
export function fuse(...parts: THREE.Object3D[]) {
  const src = group(...parts);
  src.updateMatrixWorld(true);
  const sets = new Map<string, { m: THREE.Material; shadow: boolean; geos: THREE.BufferGeometry[] }>();
  src.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh) return;
    const own = me.material as THREE.MeshStandardMaterial;
    const flat = own.userData.flat as THREE.MeshStandardMaterial | undefined;
    const m = flat ?? own;
    const key = m.uuid + me.castShadow;
    if (!sets.has(key)) sets.set(key, { m, shadow: me.castShadow, geos: [] });
    const geo = me.geometry.index ? me.geometry.toNonIndexed() : me.geometry.clone();
    geo.clearGroups();
    if (flat && !geo.attributes.color) {
      const col = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) own.color.toArray(col, i);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    sets.get(key)!.geos.push(geo.applyMatrix4(me.matrixWorld));
  });
  const out = new THREE.Group();
  for (const s of sets.values()) out.add(mesh(mergeGeometries(s.geos)!, s.m, 0, 0, 0, s.shadow));
  return out;
}

/** Erkennungszeichen des Designs als Knauf */
export function knob(r: number, x: number, y: number, z: number) {
  const o = D.hero(r);
  o.position.set(x, y, z);
  return o;
}

/** Messing-Niete */
const rivet = (x: number, y: number, z: number, r = 0.035) => mesh(new THREE.SphereGeometry(r, 10, 8), brass(), x, y, z, false);
const corners = (w: number, d: number, y: number, r = 0.035) => [-1, 1].flatMap((a) => [-1, 1].map((b) => rivet(a * w, y, b * d, r)));

/** Eichensockel mit Messing: gemeinsames Erkennungszeichen aller Gegenstände */
export function basePlate(w: number, d: number, round = false) {
  if (round && D.plate) return D.plate(w / 2);
  if (round) return group(mesh(cyl(w / 2, w / 2 + 0.03, 0.06, 48), oak(), 0, 0.03, 0, false), mesh(hoop(w / 2 - 0.02, 0.018), brass(), 0, 0.06, 0, false));
  return group(mesh(rbox(w, 0.05, d, 0.025), oak(), 0, 0.025, 0, false), ...corners(w / 2 - 0.07, d / 2 - 0.07, 0.055));
}

/** Pfeil-/Winkelform, flach, Spitze nach -z */
function chevron(w = 0.5, h = 0.32, t = 0.12) {
  const s = new THREE.Shape();
  s.moveTo(0, h / 2);
  s.lineTo(w / 2, -h / 2 + t);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(0, h / 2 - t);
  s.lineTo(-w / 2, -h / 2);
  s.lineTo(-w / 2, -h / 2 + t);
  s.closePath();
  return new THREE.ShapeGeometry(s).rotateX(-H);
}

// ---------- Gegenstände ----------

/** Lackiertes Brett mit grünem Streifen und Holzkappe, wie die Banden (Mitte = Ursprung) */
function plank(w: number, h: number, d: number) {
  return [
    mesh(rbox(w, h - 0.06, d - 0.06, 0.03), white(), 0, -0.03, 0),
    mesh(rbox(w + 0.004, 0.09, d - 0.045, 0.01), green(), 0, -0.02, 0, false),
    mesh(rbox(w, 0.07, d, 0.02), walnut(), 0, h / 2 - 0.035, 0),
  ];
}

/** Mauer: weißes Brett zwischen zwei Eichenpfosten (2.2 x 0.55 x 0.3) */
export function wallModel() {
  const board = group(...plank(1.84, 0.5, 0.3));
  board.position.y = 0.25;
  return fuse(board, ...[-1, 1].flatMap((x) => [mesh(rbox(0.2, 0.56, 0.32, 0.03), oak(), x, 0.28, 0), knob(0.13, x, 0.66, 0)]));
}

/** Bumper: weiß lackiert mit grünem Gummiring und leuchtender Kappe (Radius 0.5) */
export function bumperModel() {
  const lamp = own(D.lamp, { roughness: 0.3, emissive: D.lamp, emissiveIntensity: 0.4 });
  const g = fuse(
    basePlate(1.12, 1.12, true),
    mesh(cyl(0.44, 0.47, 0.3), white(), 0, 0.21, 0),
    mesh(hoop(0.465, 0.055), green(), 0, 0.23, 0),
    mesh(cyl(0.46, 0.46, 0.05), oak(), 0, 0.385, 0),
    mesh(hoop(0.45, 0.016), brass(), 0, 0.41, 0, false),
    mesh(hoop(0.245, 0.02), brass(), 0, 0.415, 0, false),
  );
  g.add(mesh(hoop(0.35, 0.03), lamp, 0, 0.415, 0), fuse(knob(0.27, 0, 0.6, 0)));
  return animate(g, (t) => {
    lamp.emissiveIntensity = 0.35 + 0.35 * Math.sin(t * 4);
  });
}

/** Bewegter Teil der Drehmühle: Fahnenstange mit zwei Schlägerköpfen (Ursprung = Mitte des Arms) */
export function spinnerArm(length = 3) {
  const parts: THREE.Object3D[] = [
    mesh(cyl(0.05, 0.05, length - 0.5, 20).rotateZ(H), white()),
    mesh(cyl(0.17, 0.2, 0.3), oak()),
    mesh(dome(0.15, 0.7), brass(), 0, 0.15, 0),
  ];
  for (const f of [-0.62, -0.34, 0.34, 0.62]) parts.push(mesh(cyl(0.054, 0.054, 0.2, 20).rotateZ(H), green(), (f * length) / 2, 0, 0, false));
  for (const s of [-1, 1]) {
    const x = s * (length / 2 - 0.17);
    parts.push(mesh(rbox(0.34, 0.24, 0.2, 0.09), walnut(), x, 0, 0));
    for (const z of [-0.1, 0.1]) parts.push(mesh(rbox(0.28, 0.16, 0.02, 0.008), brass(), x, 0, z, false));
  }
  return fuse(...parts);
}

export function spinnerBase() {
  return fuse(basePlate(0.8, 0.8, true));
}

/** Schanze: Keil, steigt nach vorne (-z) an. Oberfläche passt zur Physik-Platte in items.ts */
export function kickerModel() {
  const shape = new THREE.Shape();
  shape.moveTo(0.653, 0);
  shape.lineTo(-0.924, 0.452);
  shape.lineTo(-0.924, 0);
  shape.closePath();
  const wedge = (w: number, x: number) => new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }).rotateY(-H).translate(x, 0, 0);
  const parts: THREE.Object3D[] = [mesh(wedge(2.0, 1.0), green())];
  for (const x of [-1.0, 1.1]) parts.push(mesh(wedge(0.1, x), oak(), 0, 0.012, 0));
  const slope = new THREE.Group();
  slope.position.set(0, 0.226 + 0.006, -0.1355);
  slope.rotation.x = Math.atan2(0.452, 1.577);
  for (const z of [0.42, 0.0, -0.42]) slope.add(mesh(chevron(0.9, 0.38, 0.15), sign(), 0, 0.008, z, false));
  parts.push(slope, mesh(rbox(2.2, 0.05, 0.08, 0.025), brass(), 0, 0.435, -0.9));
  return fuse(...parts);
}

/** Booster: grüne Matte im Eichenrahmen, Pfeile leuchten nacheinander */
export function boosterModel() {
  const g = fuse(basePlate(1.6, 2.6), mesh(rbox(1.42, 0.02, 2.42, 0.008), green(), 0, 0.05, 0, false));
  const mats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const m = own(D.sign, { roughness: 0.4, emissive: D.sign, emissiveIntensity: 0.05 });
    mats.push(m);
    g.add(mesh(chevron(1.0, 0.44, 0.17), m, 0, 0.066, 0.86 - i * 0.57, false));
  }
  return animate(g, (t) => {
    const k = Math.floor(t * 6) % 4;
    mats.forEach((m, i) => (m.emissiveIntensity = i === k ? 0.7 : 0.02));
  });
}

/** Bombe (nur Vorschau) mit Wirkungsradius */
export function bombModel() {
  const g = fuse(
    mesh(new THREE.SphereGeometry(0.38, 28, 18), green(), 0, 0.38, 0),
    mesh(hoop(0.38, 0.03), brass(), 0, 0.38, 0),
    mesh(cyl(0.1, 0.12, 0.12, 20), brass(), 0, 0.78, 0),
  );
  const fuseCord = mesh(cyl(0.02, 0.02, 0.25, 8), white(), 0.05, 0.9, 0);
  fuseCord.rotation.z = -0.4;
  const spark = mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb03a }), 0.1, 1.02, 0, false);
  const ring = mesh(new THREE.RingGeometry(3.3, 3.5, 64).rotateX(-H), new THREE.MeshBasicMaterial({ color: PALETTE.red, transparent: true, opacity: 0.85 }), 0, 0.03, 0, false);
  g.add(fuseCord, spark, ring);
  return animate(g, (t) => spark.scale.setScalar(0.8 + 0.5 * Math.abs(Math.sin(t * 14))));
}

/** Trampolin: Zielscheibe wie auf der Driving Range, weißer Rahmen auf Eiche */
export function trampolineModel() {
  const g = fuse(
    mesh(cyl(0.95, 0.98, 0.07, 56), oak(), 0, 0.035, 0, false),
    mesh(hoop(0.84, 0.065), white(), 0, 0.1, 0),
    ...Array.from({ length: 16 }, (_, i) => rivet(Math.cos((i / 8) * Math.PI) * 0.84, 0.165, Math.sin((i / 8) * Math.PI) * 0.84, 0.03)),
  );
  const target = fuse(
    mesh(cyl(0.79, 0.79, 0.02, 56), green(), 0, 0, 0, false),
    mesh(new THREE.RingGeometry(0.33, 0.55, 56).rotateX(-H), sign(), 0, 0.0125, 0, false),
    mesh(new THREE.CircleGeometry(0.12, 32).rotateX(-H), brass(), 0, 0.0125, 0, false),
  );
  target.position.y = 0.075;
  g.add(target);
  return animate(g, (t) => {
    target.position.y = 0.078 + 0.012 * Math.sin(t * 6);
  });
}

/** Magnet: grünes Hufeisen mit weißen Spitzen, Feldringe ziehen sich zusammen */
export function magnetModel(radius: number) {
  const R = 0.3, legH = 0.36, y0 = 0.64;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(-R, y0 + legH * (1 - i / 6), 0));
  for (let i = 1; i < 16; i++) {
    const a = Math.PI + (i / 16) * Math.PI;
    pts.push(new THREE.Vector3(Math.cos(a) * R, y0 + Math.sin(a) * R, 0));
  }
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(R, y0 + legH * (i / 6), 0));
  const g = fuse(
    basePlate(0.95, 0.95, true),
    mesh(cyl(0.24, 0.34, 0.2), oak(), 0, 0.16, 0),
    mesh(hoop(0.25, 0.02), brass(), 0, 0.26, 0),
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 70, 0.13, 20, false), green()),
    ...[-R, R].flatMap((x) => [mesh(cyl(0.136, 0.136, 0.2, 24), white(), x, 1.1, 0), mesh(hoop(0.134, 0.018), brass(), x, 1.0, 0)]),
  );
  const field = (inner: number, outer: number, opacity: number, y: number) =>
    mesh(new THREE.RingGeometry(inner, outer, 72).rotateX(-H), new THREE.MeshBasicMaterial({ color: PALETTE.white, transparent: true, opacity, depthWrite: false }), 0, y, 0, false);
  g.add(field(radius - 0.08, radius, 0.5, 0.02));
  const waves = [0, 1, 2].map(() => field(0.94, 1, 0.4, 0.021));
  g.add(...waves);
  return animate(g, (t) => {
    waves.forEach((w, i) => {
      const f = (t * 0.45 + i / 3) % 1;
      const r = radius * (1 - f) + 0.5 * f;
      w.scale.set(r, 1, r);
      (w.material as THREE.MeshBasicMaterial).opacity = 0.4 * Math.sin(f * Math.PI);
    });
  });
}

/**
 * Abrissbirne: großes Portal aus Eiche, die Beine reichen 3 m in den Boden (auch neben der Strecke schwebt nichts).
 * Ursprung = Aufstellpunkt, Drehpunkt in Höhe height.
 */
export function wreckerFrame(legX: number, height: number) {
  const parts: THREE.Object3D[] = [];
  const legLen = height + 3;
  for (const x of [-legX, legX]) {
    for (const z of [-0.35, 0.35]) parts.push(mesh(rbox(0.16, legLen, 0.16, 0.04), oak(), x, height - legLen / 2, z));
    let k = 0;
    for (let y = -2.6; y < height - 0.6; y += 0.9, k++) {
      parts.push(mesh(rbox(0.08, 0.08, 0.7, 0.03), white(), x, y, 0, false));
      const diag = mesh(rbox(0.06, 1.1, 0.06, 0.02), white(), x, y + 0.45, 0, false);
      diag.rotation.x = k % 2 ? 0.66 : -0.66;
      parts.push(diag);
    }
  }
  // Querträger: weiß mit grünem Streifen und Holzkappe wie die Mauer
  const beamLen = legX * 2 + 0.5;
  parts.push(
    mesh(rbox(beamLen, 0.45, 0.86, 0.04), white(), 0, height + 0.2, 0),
    mesh(rbox(beamLen + 0.004, 0.13, 0.875, 0.01), green(), 0, height + 0.2, 0, false),
    mesh(rbox(beamLen + 0.08, 0.09, 0.98, 0.03), walnut(), 0, height + 0.46, 0),
    mesh(rbox(0.5, 0.3, 0.5, 0.08), brass(), 0, height - 0.12, 0),
  );
  for (const x of [-legX, legX]) for (const z of [-0.45, 0.45]) parts.push(rivet(x, height + 0.2, z, 0.06));
  return fuse(...parts);
}

/** Bewegter Teil der Abrissbirne: Ursprung = Mitte der Kugel, Kette reicht hoch bis zum Drehpunkt */
export function wreckerBall(radius: number, chain: number) {
  const parts: THREE.Object3D[] = [
    D.hero(radius),
    mesh(cyl(radius * 0.26, radius * 0.38, radius * 0.3, 24), brass(), 0, radius * 0.98, 0),
    mesh(new THREE.TorusGeometry(radius * 0.16, radius * 0.05, 8, 20), brass(), 0, radius * 1.28, 0),
  ];
  const link = new THREE.TorusGeometry(0.09, 0.03, 8, 14).scale(1, 1.6, 1);
  let i = 0;
  for (let y = radius * 1.42; y < chain; y += 0.24, i++) {
    const l = mesh(link, steel(), 0, y, 0);
    l.rotation.y = i % 2 ? H : 0;
    parts.push(l);
  }
  return fuse(...parts);
}

/** Dellen eines Golfballs, gleichmäßig verteilt */
export function golfDimples(radius: number, n: number, r: number) {
  const g = new THREE.Group();
  const m = mat(0xd9d5ca, 0.5);
  const geo = new THREE.CircleGeometry(r, 10);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y);
    const v = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s);
    const d = mesh(geo, m, 0, 0, 0, false);
    d.position.copy(v).multiplyScalar(radius * 1.0015 + 0.001);
    d.lookAt(v.multiplyScalar(radius * 3));
    g.add(d);
  }
  return g;
}

/** Launchpad: Abschlagmatte, die schräg nach oben in Pfeilrichtung schießt */
export function launchpadModel() {
  const parts: THREE.Object3D[] = [basePlate(1.7, 1.7)];
  for (const s of [-0.79, 0.79]) parts.push(mesh(rbox(1.7, 0.08, 0.1, 0.03), white(), 0, 0.07, s, false), mesh(rbox(0.1, 0.08, 1.5, 0.03), white(), s, 0.07, 0, false));
  parts.push(...corners(0.79, 0.79, 0.115));
  // Flugbahn-Hinweis aus Messing
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.1, 0.55), new THREE.Vector3(0, 1.1, -0.1), new THREE.Vector3(0, 0.75, -0.8));
  parts.push(mesh(new THREE.TubeGeometry(curve, 24, 0.022, 8, false), brass(), 0, 0, 0, false));
  const tip = mesh(new THREE.ConeGeometry(0.07, 0.18, 16), brass(), 0, 0.72, -0.84, false);
  tip.rotation.x = -H - 0.5;
  parts.push(tip);
  const g = fuse(...parts);
  const glow = own(D.accent.c, { roughness: 0.35, emissive: D.accent.c, emissiveIntensity: 0.1 });
  const plate = group(mesh(rbox(1.42, 0.04, 1.42, 0.02), glow, 0, 0, 0, false), ...[0.32, -0.18].map((z) => mesh(chevron(0.95, 0.44, 0.17), sign(), 0, 0.025, z, false)));
  g.add(plate);
  return animate(g, (t) => {
    const f = (t * 0.8) % 1;
    plate.position.y = 0.06 + (f < 0.12 ? Math.sin((f / 0.12) * Math.PI) * 0.1 : 0);
    glow.emissiveIntensity = 0.05 + 0.6 * Math.max(0, 1 - f * 4);
  });
}

/**
 * Riesiger Ventilator: Holzpropeller im weißen Ring, der Ball rollt darunter durch.
 * Bläst nach -z über die Länge reach.
 */
export function fanModel(radius: number, hub: number, reach: number, width: number) {
  const legX = radius + 0.3, Z = 0.35;
  const g = fuse(
    ...[-1, 1].flatMap((s) => [
      mesh(rbox(0.3, hub + 0.2, 0.5, 0.05), oak(), s * legX, (hub + 0.2) / 2, Z),
      mesh(rbox(0.7, 0.12, 1.4, 0.04), walnut(), s * legX, 0.06, Z),
      knob(0.3, s * legX, hub + 0.46, Z),
      ...corners(0.26, 0.6, 0.12).map((r) => (r.position.add(new THREE.Vector3(s * legX, 0, Z)), r)),
    ]),
    mesh(new THREE.TorusGeometry(radius, 0.19, 18, 80), white(), 0, hub, Z),
    ...[-0.15, 0.15].map((z) => mesh(new THREE.TorusGeometry(radius, 0.06, 10, 80), green(), 0, hub, Z + z, false)),
    mesh(new THREE.TorusGeometry(radius - 0.18, 0.03, 8, 80), brass(), 0, hub, Z, false),
    // Achse quer durch den Ring, hinter dem Propeller
    mesh(rbox(radius * 2, 0.09, 0.07, 0.03), walnut(), 0, hub, Z + 0.24),
    mesh(cyl(0.2, 0.24, 0.3, 28).rotateX(H), green(), 0, hub, Z + 0.2),
  );
  const blades: THREE.Object3D[] = [mesh(new THREE.SphereGeometry(0.25, 24, 16), brass())];
  for (let i = 0; i < 4; i++) {
    const blade = mesh(rbox(radius - 0.32, 0.4, 0.06, 0.03), i % 2 ? walnut() : oak(), radius * 0.46, 0, 0);
    blade.rotation.x = 0.45;
    const tip = mesh(rbox(0.14, 0.41, 0.066, 0.03), white(), radius * 0.46 + (radius - 0.32) / 2 - 0.14, 0, 0, false);
    tip.rotation.x = 0.45;
    const arm = group(blade, tip);
    arm.rotation.z = i * H;
    blades.push(arm);
  }
  const prop = fuse(...blades);
  prop.position.set(0, hub, Z - 0.05);
  g.add(prop);
  // Windstreifen
  const streaks: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Mesh(
      new THREE.PlaneGeometry(0.06, 1.4).rotateX(-H),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
    );
    s.userData.x = ((i * 37) % 18) / 17 - 0.5;
    s.userData.y = 0.15 + ((i * 5) % 6) * 0.35;
    streaks.push(s);
    g.add(s);
  }
  return animate(g, (t) => {
    prop.rotation.z = -t * 9;
    streaks.forEach((s, i) => {
      const f = (t * 0.6 + i / streaks.length) % 1;
      s.position.set(s.userData.x * (width - 0.4), s.userData.y, -0.6 - f * (reach - 1));
      (s.material as THREE.MeshBasicMaterial).opacity = 0.45 * Math.sin(f * Math.PI);
    });
  });
}

/** Schienen der beweglichen Mauer */
export function movingWallRails(travel: number) {
  return fuse(
    basePlate(travel + 0.4, 0.62),
    ...[-0.16, 0.16].map((z) => mesh(rbox(travel, 0.04, 0.05, 0.02), brass(), 0, 0.07, z, false)),
    ...[-travel / 2, travel / 2].flatMap((x) => [mesh(rbox(0.18, 0.22, 0.5, 0.05), walnut(), x, 0.11, 0), rivet(x, 0.23, 0, 0.05)]),
  );
}

/** Bewegter Teil der beweglichen Mauer (Ursprung = Mitte der Wand): Brett auf Messingrädern, mit Augen */
export function movingWallBlock(w: number, h: number, d: number) {
  const parts: THREE.Object3D[] = plank(w, h, d);
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) for (const z of [-0.16, 0.16]) parts.push(mesh(cyl(0.07, 0.07, 0.05, 18).rotateX(H), brass(), x, -h / 2 + 0.03, z, false));
  for (const x of [-0.22, 0.22]) {
    parts.push(mesh(new THREE.SphereGeometry(0.09, 14, 10), white(), x, 0.05, -d / 2 - 0.02, false));
    parts.push(mesh(new THREE.SphereGeometry(0.045, 10, 8), rubber(), x, 0.05, -d / 2 - 0.09, false));
  }
  return fuse(...parts);
}

/** Mine: weiße Kuppel mit kleiner roter Fahne und blinkendem Licht */
export function mineModel() {
  const lamp = own(PALETTE.red, { emissive: 0xff2020, emissiveIntensity: 1 });
  const g = fuse(
    basePlate(0.84, 0.84, true),
    mesh(dome(0.33, 0.42), white(), 0, 0.06, 0),
    mesh(hoop(0.33, 0.022), brass(), 0, 0.075, 0),
    mesh(hoop(0.2, 0.014), red(), 0, 0.17, 0, false),
    mesh(cyl(0.013, 0.013, 0.5, 10), white(), 0, 0.42, 0),
  );
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.24, -0.08);
  s.lineTo(0, -0.16);
  const flag = mesh(new THREE.ShapeGeometry(s), own(PALETTE.red, { side: THREE.DoubleSide }), 0, 0.66, 0);
  const ring = mesh(new THREE.RingGeometry(0.62, 0.68, 40).rotateX(-H), new THREE.MeshBasicMaterial({ color: PALETTE.red, transparent: true, opacity: 0.45, depthWrite: false }), 0, 0.02, 0, false);
  g.add(mesh(new THREE.SphereGeometry(0.03, 12, 8), lamp, 0, 0.69, 0, false), flag, ring);
  return animate(g, (t) => {
    lamp.emissiveIntensity = Math.floor(t * 2.5) % 2 === 0 ? 1.6 : 0.1;
    flag.rotation.y = Math.sin(t * 2) * 0.35;
  });
}

/** Bierfass: liegt quer, der Ball rollt hindurch (entlang z). Innenbreite etwa 1 m. */
export function beerBarrelModel(radius: number, length: number) {
  const parts: THREE.Object3D[] = [];
  const staves = 18;
  for (let i = 0; i < staves; i++) {
    const seg = new THREE.Group();
    seg.rotation.z = (i / staves) * Math.PI * 2;
    const w = ((Math.PI * 2 * radius) / staves) * 1.02;
    for (let k = 0; k < 3; k++) seg.add(mesh(rbox(w, 0.08, length / 3 + 0.02, 0.02), i % 2 ? walnut() : oak(), 0, radius + (k === 1 ? 0.06 : 0), (k - 1) * (length / 3)));
    parts.push(seg);
  }
  // Messingreifen, außen je ein grüner
  for (const z of [-length / 2 + 0.15, -length / 6, length / 6, length / 2 - 0.15]) {
    const inner = Math.abs(z) < length / 4;
    parts.push(mesh(new THREE.TorusGeometry(radius + (inner ? 0.1 : 0.05), 0.035, 8, 48), inner ? brass() : green(), 0, 0, z));
  }
  // Schild mit Hopfen, Schaum, dunkles Inneres
  parts.push(mesh(cyl(0.28, 0.28, 0.04, 28), white(), 0, radius + 0.12, 0), mesh(hoop(0.28, 0.015), brass(), 0, radius + 0.14, 0, false));
  parts.push(mesh(new THREE.SphereGeometry(0.11, 12, 10).scale(1, 1.3, 1), mat(PALETTE.greenLight), 0, radius + 0.16, 0));
  for (let i = 0; i < 7; i++) {
    const a = 0.5 + i * 0.35;
    parts.push(mesh(new THREE.SphereGeometry(0.12 + (i % 3) * 0.04, 12, 10), mat(0xfffbef, 0.9), Math.cos(a) * 0.15, radius + 0.08, -length / 2 + 0.05 + (i % 2) * 0.08));
  }
  parts.push(mesh(new THREE.CylinderGeometry(radius - 0.05, radius - 0.05, length, 24, 1, true, 0.9, Math.PI * 2 - 1.8).rotateX(H), wood('#4a2f18', '#1f1208', THREE.BackSide), 0, 0, 0, false));
  const barrel = fuse(...parts);
  barrel.position.y = radius;
  // Bierpfütze vorne
  return group(barrel, mesh(new THREE.CircleGeometry(0.5, 24).rotateX(-H).scale(1.4, 1, 1), mat(0xf2b134, 0.15), 0, 0.012, -length / 2 - 0.45, false));
}

// ---------- Förderband ----------

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const beltTex = new Map<Design, THREE.CanvasTexture>();
/** Grünes Band mit weißen Pfeilen, läuft in Richtung -z (Textur wird verschoben) */
function beltTexture() {
  const known = beltTex.get(D);
  if (known) return known;
  const tex = canvasTex(64, 128, (g) => {
    g.fillStyle = hex(D.accent.c);
    g.fillRect(0, 0, 64, 128);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 64, 3);
    g.fillStyle = hex(D.sign);
    g.beginPath();
    g.moveTo(32, 30);
    g.lineTo(56, 64);
    g.lineTo(44, 64);
    g.lineTo(32, 47);
    g.lineTo(20, 64);
    g.lineTo(8, 64);
    g.closePath();
    g.fill();
  });
  beltTex.set(D, tex);
  return tex;
}

/** Förderband: flach, der Ball rollt darüber. Band läuft in Richtung -z. */
export function conveyorModel(w: number, l: number) {
  const g = fuse(
    mesh(rbox(w + 0.2, 0.04, l + 0.2, 0.02), oak(), 0, 0.02, 0, false),
    ...[-1, 1].map((s) => mesh(rbox(0.1, 0.06, l + 0.2, 0.03), white(), s * (w / 2 + 0.06), 0.04, 0, false)),
    ...corners(w / 2 + 0.06, l / 2, 0.075),
  );
  // Rollen an beiden Enden, mit Markierungen, damit man das Drehen sieht
  const rollers = [-l / 2, l / 2].map((z) => {
    const marks = [0, 1, 2].map((i) => {
      const m = mesh(rbox(w + 0.12, 0.015, 0.03, 0.006), walnut(), 0, 0, 0, false);
      m.rotation.x = (i / 3) * Math.PI;
      return m;
    });
    const roller = fuse(mesh(cyl(0.05, 0.05, w + 0.1, 16).rotateZ(H), brass(), 0, 0, 0, false), ...marks);
    roller.position.set(0, 0.04, z);
    return roller;
  });
  const tex = beltTexture().clone();
  tex.needsUpdate = true;
  tex.repeat.set(1, l / 0.7);
  g.add(...rollers, mesh(new THREE.PlaneGeometry(w, l).rotateX(-H), own(0xffffff, { map: tex, roughness: 0.8 }), 0, 0.045, 0, false));
  // Band läuft in Pfeilrichtung (-z), genau dahin wird der Ball geschoben
  return animate(g, (t) => {
    tex.offset.y = -((t * 1.4) % 1);
    for (const r of rollers) r.rotation.x = (-t * 1.4 * 0.7) / 0.05;
  });
}

// ---------- Hole of Tanks ----------

/** Spielzeug-Panzer aus Lack und Messing, Kanone zeigt nach -z. Teile: 'turret' dreht sich, 'flash' = Mündungsfeuer */
export function tankModel() {
  const hull: THREE.Object3D[] = [];
  for (const x of [-0.24, 0.24]) {
    hull.push(mesh(rbox(0.14, 0.14, 0.66, 0.06), walnut(), x, 0.07, 0));
    for (const z of [-0.22, 0, 0.22]) hull.push(mesh(cyl(0.045, 0.045, 0.15, 14).rotateZ(H), brass(), x, 0.07, z, false));
  }
  hull.push(
    mesh(rbox(0.42, 0.14, 0.6, 0.05), green(), 0, 0.17, 0),
    mesh(rbox(0.36, 0.03, 0.12, 0.012), white(), 0, 0.245, 0.2, false),
    mesh(cyl(0.008, 0.008, 0.3, 6), brass(), -0.14, 0.38, 0.18, false),
    mesh(new THREE.SphereGeometry(0.025, 8, 6), red(), -0.14, 0.53, 0.18, false),
  );
  const turret = fuse(
    mesh(dome(0.16, 0.75).scale(1, 1, 1.1), white()),
    mesh(hoop(0.16, 0.014).scale(1, 1, 1.1), brass(), 0, 0.01, 0, false),
    mesh(cyl(0.035, 0.04, 0.42, 14).rotateX(H), brass(), 0, 0.07, -0.3),
    mesh(cyl(0.05, 0.05, 0.06, 14).rotateX(H), walnut(), 0, 0.07, -0.5, false),
    mesh(cyl(0.05, 0.05, 0.03, 16), oak(), 0.05, 0.125, 0.04, false),
  );
  turret.name = 'turret';
  turret.position.y = 0.24;
  const flash = mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 0, 0.07, -0.58, false);
  flash.name = 'flash';
  flash.visible = false;
  turret.add(flash);
  const g = fuse(...hull);
  g.add(turret);
  return g;
}

/** Granate des Panzers: Messing mit Leuchtspur */
export function shellModel() {
  return group(
    mesh(new THREE.SphereGeometry(0.06, 12, 8).scale(1, 1, 1.6), brass(), 0, 0, 0, false),
    mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb347 }), 0, 0, 0.08, false),
  );
}

// ---------- Power-Ups ----------

/** Bananenschale (Ball rutscht weg) */
export function bananaModel() {
  const g = new THREE.Group();
  const peel = mat(PALETTE.banana, 0.28);
  // Mitte und drei Schalenlappen
  g.add(mesh(new THREE.SphereGeometry(0.09, 14, 10).scale(1, 0.6, 1), peel, 0, 0.05, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const lobe = mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8).rotateX(Math.PI / 2).scale(1.3, 0.4, 1), peel, Math.sin(a) * 0.15, 0.025, Math.cos(a) * 0.15);
    lobe.rotation.y = a;
    g.add(lobe);
    g.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), walnut(), Math.sin(a) * 0.27, 0.03, Math.cos(a) * 0.27, false));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.08, 8), walnut(), 0, 0.12, 0, false));
  return g;
}

/** Katze: stupst den Ball an. Teile 'paw', 'head', 'tail' werden animiert. Schaut nach -z. */
export function catModel() {
  const g = new THREE.Group();
  const fur = mat(0xd98a3d, 0.7);
  const light = mat(PALETTE.white, 0.8);
  g.add(mesh(new THREE.SphereGeometry(0.16, 18, 12).scale(1, 0.9, 1.3), fur, 0, 0.17, 0.05));
  g.add(mesh(new THREE.SphereGeometry(0.1, 14, 10).scale(1, 0.8, 1.2), light, 0, 0.13, -0.08, false));
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.32, -0.15);
  head.add(mesh(new THREE.SphereGeometry(0.13, 18, 12), fur, 0, 0, 0));
  for (const x of [-0.07, 0.07]) {
    const ear = mesh(new THREE.ConeGeometry(0.05, 0.1, 4), fur, x, 0.12, 0.01);
    ear.rotation.z = -x * 3;
    head.add(ear);
    head.add(mesh(new THREE.SphereGeometry(0.025, 10, 8), mat(PALETTE.rubber, 0.2), x * 0.75, 0.02, -0.115, false));
    head.add(mesh(new THREE.SphereGeometry(0.008, 6, 4), mat(0xffffff), x * 0.75 + 0.008, 0.03, -0.135, false));
  }
  head.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), mat(PALETTE.red), 0, -0.02, -0.13, false));
  head.add(mesh(new THREE.SphereGeometry(0.05, 10, 8).scale(1.3, 0.8, 0.8), light, 0, -0.05, -0.1, false));
  g.add(head);
  // Halsband in Clubgrün mit Messing-Marke
  const collar = mesh(hoop(0.085, 0.018), green(), 0, 0.235, -0.1, false);
  collar.rotation.x = 0.5;
  g.add(collar, rivet(0, 0.2, -0.185, 0.02));
  for (const x of [-0.08, 0.08]) g.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), light, x, 0.04, 0.15, false));
  const paw = new THREE.Group();
  paw.name = 'paw';
  paw.position.set(0.07, 0.12, -0.14);
  paw.add(mesh(new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), fur, 0, -0.05, 0));
  paw.add(mesh(new THREE.SphereGeometry(0.042, 10, 8), light, 0, -0.11, 0, false));
  g.add(paw);
  g.add(mesh(new THREE.SphereGeometry(0.042, 10, 8), light, -0.07, 0.03, -0.14, false));
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(0, 0.15, 0.24);
  const tailMesh = mesh(new THREE.CapsuleGeometry(0.03, 0.26, 4, 8), fur, 0, 0.14, 0.02);
  tailMesh.rotation.x = 0.4;
  tail.add(tailMesh);
  g.add(tail);
  return g;
}

export type PowerKind = 'power' | 'banana' | 'lob' | 'magnet' | 'turbo' | 'angel' | 'shield' | 'brake' | 'cat' | 'shaky' | 'jelly' | 'fog' | 'lead';

/** Schrift der Überraschungskiste (gecacht) */
const badgeMats = new Map<Design, THREE.MeshStandardMaterial>();
function badge() {
  const known = badgeMats.get(D);
  if (known) return known;
  const map = canvasTex(256, 256, (g) => {
    g.font = '900 190px "Arial Black", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = hex(D.badge ?? D.accent.c);
    g.fillText('?', 128, 138);
  });
  const m = own(0xffffff, { map, transparent: true });
  badgeMats.set(D, m);
  return m;
}

/**
 * Überraschungskiste: großer Golfball mit Fragezeichen auf einem Messing-Tee.
 * Sieht immer gleich aus, damit man nicht erkennt, was drin ist (auch nicht ob gut oder schlecht).
 */
export function mysteryBoxModel() {
  const R = 0.2;
  const parts: THREE.Object3D[] = [D.hero(R)];
  for (let i = 0; i < 3; i++) {
    const side = group(
      mesh(cyl(0.105, 0.105, 0.08, 32).rotateX(H), brass(), 0, 0, R - 0.022, false),
      mesh(cyl(0.092, 0.092, 0.022, 32).rotateX(H), mat(0xfbf7ec, 0.4), 0, 0, R + 0.009, false),
      mesh(new THREE.PlaneGeometry(0.17, 0.17), badge(), 0, 0, R + 0.0215, false),
    );
    side.rotation.y = (i / 3) * Math.PI * 2;
    parts.push(side);
  }
  const ball = fuse(...parts);
  const profile = [[0, 0], [0.03, 0.02], [0.035, 0.2], [0.05, 0.25], [0.12, 0.3], [0.12, 0.315], [0, 0.29]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = fuse(basePlate(0.4, 0.4, true), mesh(new THREE.LatheGeometry(profile, 28), brass()));
  g.add(ball);
  // funkelnde Sternchen
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const sparks = [0, 1, 2, 3].map(() => new THREE.Mesh(new THREE.OctahedronGeometry(0.03), sparkMat));
  g.add(...sparks);
  return animate(g, (t) => {
    ball.rotation.y = t * 1.1;
    ball.position.y = 0.53 + Math.sin(t * 2.6) * 0.025;
    sparks.forEach((sp, i) => {
      const a = t * 1.8 + i * H;
      sp.position.set(Math.cos(a) * 0.34, 0.5 + Math.sin(t * 2.4 + i) * 0.18, Math.sin(a) * 0.34);
      sp.rotation.y = t * 4;
      sp.scale.setScalar(0.6 + 0.4 * Math.sin(t * 6 + i * 2));
    });
  });
}
