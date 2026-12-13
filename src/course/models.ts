// 3D-Modelle der Gegenstände (nur Grafik). Physik steht in items.ts.
//
// Einheitlicher Stil "Spielzeug": weiche, abgerundete Formen, kräftige aber warme Farben aus einer
// festen Palette, dunkles Marineblau als Rahmen/Sockel, Creme als Akzent, Gold für Nieten und Spitzen.
// Lokales Koordinatensystem: y = oben, -z = vorne (Pfeil-/Schubrichtung), Ursprung = Aufstellpunkt.
// Animationen: userData.update = (t: Sekunden) => void
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const PALETTE = {
  // Clean-Golf-Stil: Weiß, Clubgrün, Anthrazit, Messing und ein Flaggenrot als einziger kräftiger Akzent
  navy: 0x26323a,
  navyLight: 0x3a4750,
  cream: 0xf6f3ea,
  coral: 0xd2433f,
  coralDark: 0xa63431,
  teal: 0x2f7d4f,
  gold: 0xc9a45c,
  purple: 0x5d6e86,
  sky: 0x8fb9d9,
  steel: 0xa3adb5,
  iron: 0x4c5358,
  olive: 0x6b7d4a,
  oliveDark: 0x55663a,
  banana: 0xf2cf4a,
}

type Anim = (t: number) => void;

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Standard-Material des Stils (gecacht, wenn nichts animiert wird) */
function mat(color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const key = color + JSON.stringify(o);
  const shared = o.emissive === undefined;
  if (shared && matCache.has(key)) return matCache.get(key)!;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.08, ...o });
  if (shared) matCache.set(key, m);
  return m;
}
const glossy = (color: number) => mat(color, { roughness: 0.28, metalness: 0.15 });
const metal = (color: number) => mat(color, { roughness: 0.3, metalness: 0.75 });

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
}

/** Abgerundeter Quader */
const rbox = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.max(0.002, Math.min(r, w / 2, h / 2, d / 2) - 0.001));

function animate(obj: THREE.Object3D, fn: Anim) {
  obj.userData.update = fn;
  return obj;
}

/** Flache, weiche Bodenplatte (gemeinsames Erkennungszeichen aller Gegenstände) */
function basePlate(w: number, d: number, round = false) {
  const g = new THREE.Group();
  if (round) {
    g.add(mesh(new THREE.CylinderGeometry(w / 2, w / 2 + 0.03, 0.05, 40), mat(PALETTE.navy), 0, 0.025, 0, false));
    const ring = mesh(new THREE.TorusGeometry(w / 2 - 0.02, 0.022, 8, 48), mat(PALETTE.cream), 0, 0.05, 0, false);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  } else {
    g.add(mesh(rbox(w, 0.05, d, 0.025), mat(PALETTE.navy), 0, 0.025, 0, false));
    g.add(mesh(rbox(w - 0.08, 0.012, d - 0.08, 0.006), mat(PALETTE.navyLight), 0, 0.052, 0, false));
  }
  return g;
}

/** Gold-Niete */
const rivet = (x: number, y: number, z: number, r = 0.035) => mesh(new THREE.SphereGeometry(r, 10, 8), metal(PALETTE.gold), x, y, z, false);

/** Pfeil-/Winkelform, flach, Spitze nach -z */
function chevron(w = 0.5, h = 0.32, t = 0.12) {
  const s = new THREE.Shape();
  s.moveTo(0, h / 2);
  s.lineTo(w / 2, -h / 2 + t);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(0, h / 2 - t * 1.4);
  s.lineTo(-w / 2, -h / 2);
  s.lineTo(-w / 2, -h / 2 + t);
  s.closePath();
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

// ---------- Gegenstände ----------

/** Mauer: Spielzeug-Ziegel zwischen zwei Pfosten (2.2 x 0.55 x 0.3) */
export function wallModel() {
  const g = new THREE.Group();
  const bricks = [mat(PALETTE.coral), mat(PALETTE.coralDark)];
  const span = 1.8, bh = 0.22;
  for (let r = 0; r < 2; r++) {
    const n = 3;
    const bw = span / n;
    const shift = r % 2 ? bw / 2 : 0;
    for (let i = 0; i < n + (r % 2); i++) {
      let x0 = -span / 2 + i * bw - shift;
      let x1 = x0 + bw;
      x0 = Math.max(x0, -span / 2);
      x1 = Math.min(x1, span / 2);
      g.add(mesh(rbox(x1 - x0 - 0.03, bh - 0.02, 0.26, 0.04), bricks[(i + r) % 2], (x0 + x1) / 2, 0.02 + bh / 2 + r * bh, 0));
    }
  }
  for (const x of [-1.0, 1.0]) {
    g.add(mesh(rbox(0.24, 0.56, 0.34, 0.06), mat(PALETTE.navy), x, 0.28, 0));
    g.add(mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal(PALETTE.gold), x, 0.56, 0));
  }
  g.add(mesh(rbox(1.86, 0.06, 0.3, 0.03), mat(PALETTE.cream), 0, 0.48, 0));
  return g;
}

/** Bumper: Flipper-Pilz mit Leuchtkappe (Radius 0.5) */
export function bumperModel() {
  const g = new THREE.Group();
  g.add(basePlate(1.12, 1.12, true));
  g.add(mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.3, 40), glossy(PALETTE.coral), 0, 0.2, 0));
  const band = mesh(new THREE.TorusGeometry(0.49, 0.05, 12, 48), mat(PALETTE.cream), 0, 0.22, 0);
  band.rotation.x = Math.PI / 2;
  g.add(band);
  g.add(mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.06, 40), mat(PALETTE.navy), 0, 0.38, 0));
  const lampMat = mat(PALETTE.gold, { emissive: 0xb08a40, emissiveIntensity: 0.4, roughness: 0.2 });
  g.add(mesh(new THREE.SphereGeometry(0.3, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), lampMat, 0, 0.41, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(rivet(Math.cos(a) * 0.4, 0.41, Math.sin(a) * 0.4, 0.025));
  }
  return animate(g, (t) => {
    lampMat.emissiveIntensity = 0.45 + 0.35 * Math.sin(t * 5);
  });
}

/** Bewegter Teil der Drehmühle (Ursprung = Mitte des Arms) */
export function spinnerArm(length = 3) {
  const g = new THREE.Group();
  const n = 6;
  const seg = (length - 0.5) / n;
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + 0.25 + seg * (i + 0.5);
    g.add(mesh(rbox(seg - 0.02, 0.22, 0.14, 0.04), mat(i % 2 ? PALETTE.cream : PALETTE.coral), x, 0, 0));
  }
  for (const x of [-length / 2 + 0.12, length / 2 - 0.12]) g.add(mesh(rbox(0.24, 0.28, 0.2, 0.06), mat(PALETTE.navy), x, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 24), mat(PALETTE.navy), 0, 0.02, 0));
  g.add(mesh(new THREE.SphereGeometry(0.16, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal(PALETTE.gold), 0, 0.2, 0));
  return g;
}

export function spinnerBase() {
  return basePlate(0.8, 0.8, true);
}

/** Schanze: Keil, steigt nach vorne (-z) an. Oberfläche passt zur Physik-Platte in items.ts */
export function kickerModel() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0.653, 0);
  shape.lineTo(-0.924, 0.452);
  shape.lineTo(-0.924, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.0, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  geo.translate(1.0, 0, 0);
  g.add(mesh(geo, mat(PALETTE.purple)));
  for (const x of [-1.0, 1.1]) {
    const side = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    side.rotateY(-Math.PI / 2);
    side.translate(x, 0.01, 0);
    g.add(mesh(side, mat(PALETTE.navy)));
  }
  const slope = new THREE.Group();
  slope.position.set(0, 0.226 + 0.006, -0.1355);
  slope.rotation.x = Math.atan2(0.452, 1.577);
  const white = mat(PALETTE.cream, { emissive: 0x333333 });
  for (const z of [0.4, 0.0, -0.4]) {
    const c = new THREE.Mesh(chevron(0.8, 0.34, 0.12), white);
    c.position.set(0, 0.008, z);
    slope.add(c);
  }
  g.add(slope);
  g.add(mesh(rbox(2.2, 0.06, 0.1, 0.03), metal(PALETTE.gold), 0, 0.43, -0.9));
  return g;
}

/** Booster: Pad mit nacheinander leuchtenden Pfeilen */
export function boosterModel() {
  const g = new THREE.Group();
  g.add(basePlate(1.6, 2.6));
  const mats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const m = mat(PALETTE.gold, { emissive: 0x9c7a35, emissiveIntensity: 0.2 });
    mats.push(m);
    const c = new THREE.Mesh(chevron(1.1, 0.42, 0.15), m);
    c.position.set(0, 0.06, 0.9 - i * 0.6);
    g.add(c);
  }
  for (const [x, z] of [[-0.7, -1.2], [0.7, -1.2], [-0.7, 1.2], [0.7, 1.2]]) g.add(rivet(x, 0.055, z));
  return animate(g, (t) => {
    const k = Math.floor(t * 6) % 4;
    mats.forEach((m, i) => (m.emissiveIntensity = i === k ? 1.5 : 0.12));
  });
}

/** Bombe (nur Vorschau) mit Wirkungsradius */
export function bombModel() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.38, 28, 18), glossy(PALETTE.navy), 0, 0.38, 0));
  const band = mesh(new THREE.TorusGeometry(0.38, 0.03, 8, 40), metal(PALETTE.gold), 0, 0.38, 0);
  band.rotation.x = Math.PI / 2;
  g.add(band);
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 16), metal(PALETTE.steel), 0, 0.78, 0));
  const fuse = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 6), mat(PALETTE.cream), 0.05, 0.9, 0);
  fuse.rotation.z = -0.4;
  g.add(fuse);
  const spark = mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: PALETTE.gold }), 0.1, 1.02, 0, false);
  g.add(spark);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.3, 3.5, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: PALETTE.coral, transparent: true, opacity: 0.85 }),
  );
  ring.position.y = 0.03;
  g.add(ring);
  return animate(g, (t) => spark.scale.setScalar(0.8 + 0.5 * Math.abs(Math.sin(t * 14))));
}

/** Trampolin: runder Rahmen mit Federn und Zielscheibe */
export function trampolineModel() {
  const g = new THREE.Group();
  g.add(basePlate(1.9, 1.9, true));
  const frame = mesh(new THREE.TorusGeometry(0.82, 0.07, 14, 56), glossy(PALETTE.teal), 0, 0.1, 0);
  frame.rotation.x = Math.PI / 2;
  g.add(frame);
  g.add(mesh(new THREE.CircleGeometry(0.76, 48).rotateX(-Math.PI / 2), mat(PALETTE.navyLight, { roughness: 0.9 }), 0, 0.07, 0, false));
  const ringMat = mat(PALETTE.gold, { emissive: 0x9c7a35, emissiveIntensity: 0.25 });
  const ring = mesh(new THREE.RingGeometry(0.34, 0.44, 48).rotateX(-Math.PI / 2), ringMat, 0, 0.075, 0, false);
  g.add(ring);
  g.add(mesh(new THREE.CircleGeometry(0.13, 24).rotateX(-Math.PI / 2), ringMat, 0, 0.075, 0, false));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 6), metal(PALETTE.cream), Math.cos(a) * 0.79, 0.08, Math.sin(a) * 0.79, false));
  }
  return animate(g, (t) => {
    const k = 1 + 0.07 * Math.sin(t * 6);
    ring.scale.set(k, 1, k);
  });
}

/** Magnet: großer Hufeisenmagnet auf Sockel, Feldringe ziehen sich zusammen */
export function magnetModel(radius: number) {
  const g = new THREE.Group();
  g.add(basePlate(0.95, 0.95, true));
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.22, 28), mat(PALETTE.navy), 0, 0.16, 0));
  const gold = mesh(new THREE.TorusGeometry(0.31, 0.025, 8, 32), metal(PALETTE.gold), 0, 0.27, 0);
  gold.rotation.x = Math.PI / 2;
  g.add(gold);
  // U-Form als weiche Röhre
  const R = 0.3, legH = 0.42, y0 = 0.6;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(-R, y0 + legH * (1 - i / 6), 0));
  for (let i = 1; i < 16; i++) {
    const a = Math.PI + (i / 16) * Math.PI;
    pts.push(new THREE.Vector3(Math.cos(a) * R, y0 + Math.sin(a) * R, 0));
  }
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(R, y0 + legH * (i / 6), 0));
  const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  g.add(mesh(new THREE.TubeGeometry(path, 80, 0.13, 20, false), glossy(PALETTE.coral)));
  for (const x of [-R, R]) {
    g.add(mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.18, 20), metal(0xe9ecef), x, y0 + legH + 0.09, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.135, 0.03, 20), metal(0xe9ecef), x, y0 + legH + 0.195, 0));
  }
  const edge = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.08, radius, 72).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: PALETTE.teal, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  edge.position.y = 0.02;
  g.add(edge);
  const waves: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: PALETTE.teal, transparent: true, opacity: 0.4, depthWrite: false }),
    );
    w.position.y = 0.021;
    waves.push(w);
    g.add(w);
  }
  return animate(g, (t) => {
    waves.forEach((w, i) => {
      const f = (t * 0.45 + i / 3) % 1;
      const r = radius * (1 - f) + 0.5 * f;
      w.scale.set(r, 1, r);
      (w.material as THREE.MeshBasicMaterial).opacity = 0.45 * Math.sin(f * Math.PI);
    });
  });
}

/**
 * Abrissbirne: großes Portal, die Beine reichen 3 m in den Boden (auch neben der Strecke schwebt nichts).
 * Ursprung = Aufstellpunkt, Drehpunkt in Höhe height.
 */
export function wreckerFrame(legX: number, height: number) {
  const g = new THREE.Group();
  const frame = mat(PALETTE.gold);
  const dark = mat(PALETTE.navy);
  const legLen = height + 3;
  for (const x of [-legX, legX]) {
    for (const z of [-0.35, 0.35]) g.add(mesh(rbox(0.16, legLen, 0.16, 0.05), frame, x, height - legLen / 2, z));
    let k = 0;
    for (let y = -2.6; y < height - 0.6; y += 0.9, k++) {
      g.add(mesh(rbox(0.08, 0.08, 0.7, 0.03), dark, x, y, 0, false));
      const diag = mesh(rbox(0.06, 1.1, 0.06, 0.02), dark, x, y + 0.45, 0, false);
      diag.rotation.x = k % 2 ? 0.66 : -0.66;
      g.add(diag);
    }
  }
  // Querträger mit Warnstreifen
  const beamLen = legX * 2 + 0.5;
  const stripes = 14;
  const sw = beamLen / stripes;
  for (let i = 0; i < stripes; i++)
    g.add(mesh(rbox(sw + 0.002, 0.45, 0.9, 0.02), mat(i % 2 ? PALETTE.gold : PALETTE.navy), -beamLen / 2 + (i + 0.5) * sw, height + 0.2, 0));
  g.add(mesh(rbox(beamLen + 0.06, 0.08, 0.96, 0.03), dark, 0, height + 0.45, 0));
  // Aufhängung
  g.add(mesh(rbox(0.5, 0.3, 0.5, 0.08), mat(PALETTE.coral), 0, height - 0.12, 0));
  for (const x of [-legX, legX]) for (const z of [-0.47, 0.47]) g.add(rivet(x, height + 0.2, z, 0.05));
  return g;
}

/** Bewegter Teil der Abrissbirne: Ursprung = Mitte der Kugel, Kette reicht hoch bis zum Drehpunkt */
export function wreckerBall(radius: number, chain: number) {
  const g = new THREE.Group();
  const iron = mat(PALETTE.iron, { roughness: 0.4, metalness: 0.7 });
  g.add(mesh(new THREE.SphereGeometry(radius, 40, 28), iron));
  const band = mesh(new THREE.TorusGeometry(radius, radius * 0.06, 10, 56), mat(PALETTE.coral));
  band.rotation.x = Math.PI / 2;
  g.add(band);
  g.add(mesh(new THREE.CylinderGeometry(radius * 0.26, radius * 0.38, radius * 0.3, 20), iron, 0, radius * 0.98, 0));
  g.add(mesh(new THREE.TorusGeometry(radius * 0.16, radius * 0.05, 8, 20), metal(PALETTE.steel), 0, radius * 1.28, 0));
  // Kette aus Gliedern
  const link = new THREE.TorusGeometry(0.09, 0.03, 8, 16).scale(1, 1.6, 1);
  const linkMat = metal(PALETTE.steel);
  let i = 0;
  for (let y = radius * 1.42; y < chain; y += 0.24, i++) {
    const l = mesh(link, linkMat, 0, y, 0, i % 3 === 0);
    l.rotation.y = i % 2 ? Math.PI / 2 : 0;
    g.add(l);
  }
  return g;
}

/** Launchpad: Sprungplatte, die schräg nach oben in Pfeilrichtung schießt */
export function launchpadModel() {
  const g = new THREE.Group();
  g.add(basePlate(1.7, 1.7));
  for (const [x, z, w, d] of [[0, -0.8, 1.7, 0.1], [0, 0.8, 1.7, 0.1], [-0.8, 0, 0.1, 1.7], [0.8, 0, 0.1, 1.7]] as const)
    g.add(mesh(rbox(w, 0.08, d, 0.04), metal(PALETTE.gold), x, 0.07, z, false));
  const plate = new THREE.Group();
  plate.position.y = 0.06;
  const glow = mat(PALETTE.teal, { emissive: PALETTE.teal, emissiveIntensity: 0.35, roughness: 0.35 });
  plate.add(mesh(rbox(1.36, 0.04, 1.36, 0.02), glow, 0, 0, 0, false));
  const arrowMat = mat(PALETTE.cream, { emissive: 0x555555 });
  for (const z of [0.32, -0.15]) {
    const c = new THREE.Mesh(chevron(0.9, 0.42, 0.14), arrowMat);
    c.position.set(0, 0.025, z);
    plate.add(c);
  }
  g.add(plate);
  // Flugbahn-Hinweis
  const trailMat = mat(PALETTE.gold, { emissive: 0x9c7a35, emissiveIntensity: 0.4 });
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.1, 0.55), new THREE.Vector3(0, 1.1, -0.1), new THREE.Vector3(0, 0.75, -0.8));
  g.add(mesh(new THREE.TubeGeometry(curve, 24, 0.025, 8, false), trailMat, 0, 0, 0, false));
  const tip = mesh(new THREE.ConeGeometry(0.07, 0.18, 12), trailMat, 0, 0.72, -0.84, false);
  tip.rotation.x = -Math.PI / 2 - 0.5;
  g.add(tip);
  return animate(g, (t) => {
    const f = (t * 0.8) % 1;
    plate.position.y = 0.06 + (f < 0.12 ? Math.sin((f / 0.12) * Math.PI) * 0.1 : 0);
    glow.emissiveIntensity = 0.3 + 0.6 * Math.max(0, 1 - f * 4);
  });
}

/**
 * Riesiger Ventilator: steht auf zwei Beinen, der Ball rollt darunter durch.
 * Bläst nach -z über die Länge reach.
 */
export function fanModel(radius: number, hub: number, reach: number, width: number) {
  const g = new THREE.Group();
  const legX = radius + 0.3;
  for (const x of [-legX, legX]) {
    g.add(mesh(rbox(0.32, hub + 0.2, 0.55, 0.1), mat(PALETTE.navy), x, (hub + 0.2) / 2, 0.35));
    g.add(mesh(rbox(0.7, 0.1, 1.4, 0.04), mat(PALETTE.navyLight), x, 0.05, 0.35));
    g.add(rivet(x, hub, 0.06, 0.06));
    // Achse vom Bein zum Gehäuse
    const axle = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.35, 12), metal(PALETTE.gold), x - Math.sign(x) * 0.2, hub, 0.35);
    axle.rotation.z = Math.PI / 2;
    g.add(axle);
  }
  const head = new THREE.Group();
  head.position.set(0, hub, 0.35);
  g.add(head);
  head.add(mesh(new THREE.TorusGeometry(radius, 0.22, 18, 80), glossy(PALETTE.teal)));
  head.add(mesh(new THREE.TorusGeometry(radius - 0.2, 0.045, 8, 80), metal(PALETTE.gold), 0, 0, 0.12));
  head.add(mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.6, 28).rotateX(Math.PI / 2), mat(PALETTE.navy), 0, 0, 0.35));
  const grill = metal(PALETTE.cream);
  for (const r of [radius * 0.38, radius * 0.7]) head.add(mesh(new THREE.TorusGeometry(r, 0.025, 6, 56), grill, 0, 0, -0.2, false));
  for (let i = 0; i < 6; i++) {
    const b = mesh(new THREE.BoxGeometry(radius * 2, 0.03, 0.03), grill, 0, 0, -0.2, false);
    b.rotation.z = (i * Math.PI) / 6;
    head.add(b);
  }
  const blades = new THREE.Group();
  const bladeMat = mat(PALETTE.cream, { side: THREE.DoubleSide, roughness: 0.4 });
  for (let i = 0; i < 5; i++) {
    const holder = new THREE.Group();
    holder.rotation.z = (i / 5) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.5, 20, -0.5, 1.0), bladeMat);
    blade.position.x = radius * 0.12;
    blade.rotation.y = 0.45;
    blade.castShadow = true;
    holder.add(blade);
    blades.add(holder);
  }
  blades.add(mesh(new THREE.SphereGeometry(0.32, 20, 14), metal(PALETTE.gold)));
  head.add(blades);
  // Windstreifen
  const streaks: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Mesh(
      new THREE.PlaneGeometry(0.06, 1.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
    );
    s.userData.x = ((i * 37) % 18) / 17 - 0.5;
    s.userData.y = 0.15 + ((i * 5) % 6) * 0.35;
    streaks.push(s);
    g.add(s);
  }
  return animate(g, (t) => {
    blades.rotation.z = -t * 9;
    streaks.forEach((s, i) => {
      const f = (t * 0.6 + i / streaks.length) % 1;
      s.position.set(s.userData.x * (width - 0.4), s.userData.y, -0.6 - f * (reach - 1));
      (s.material as THREE.MeshBasicMaterial).opacity = 0.45 * Math.sin(f * Math.PI);
    });
  });
}

/** Schienen der beweglichen Mauer */
export function movingWallRails(travel: number) {
  const g = new THREE.Group();
  g.add(basePlate(travel + 0.4, 0.62));
  for (const z of [-0.16, 0.16]) g.add(mesh(rbox(travel, 0.04, 0.06, 0.02), metal(PALETTE.steel), 0, 0.075, z, false));
  for (const x of [-travel / 2, travel / 2]) {
    g.add(mesh(rbox(0.18, 0.22, 0.5, 0.06), mat(PALETTE.navy), x, 0.11, 0));
    g.add(rivet(x, 0.23, 0, 0.05));
  }
  return g;
}

/** Bewegter Teil der beweglichen Mauer (Ursprung = Mitte der Wand) */
export function movingWallBlock(w: number, h: number, d: number) {
  const g = new THREE.Group();
  const bw = w / 3;
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 3 + (r % 2); i++) {
      let x0 = -w / 2 + i * bw - (r % 2 ? bw / 2 : 0);
      let x1 = x0 + bw;
      x0 = Math.max(x0, -w / 2);
      x1 = Math.min(x1, w / 2);
      g.add(mesh(rbox(x1 - x0 - 0.03, h / 2 - 0.03, d, 0.04), mat((i + r) % 2 ? PALETTE.cream : PALETTE.teal), (x0 + x1) / 2, -h / 4 + (r * h) / 2, 0));
    }
  g.add(mesh(rbox(w + 0.06, 0.06, d + 0.04, 0.03), mat(PALETTE.cream), 0, h / 2 + 0.02, 0));
  // Räder
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2])
    for (const z of [-0.16, 0.16]) {
      const wheel = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 14), mat(PALETTE.navy), x, -h / 2 + 0.03, z, false);
      wheel.rotation.x = Math.PI / 2;
      g.add(wheel);
    }
  // Augen, damit sie lustig guckt
  for (const x of [-0.22, 0.22]) {
    g.add(mesh(new THREE.SphereGeometry(0.09, 14, 10), mat(0xffffff), x, 0.05, -d / 2 - 0.02, false));
    g.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(PALETTE.navy), x, 0.05, -d / 2 - 0.09, false));
  }
  return g;
}

/** Mine: flache Scheibe mit blinkendem Licht */
export function mineModel() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'mine-body';
  body.add(mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.12, 28), mat(0x5a6b3c, { roughness: 0.7 }), 0, 0.06, 0));
  body.add(mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.06, 28), mat(0x6f8248, { roughness: 0.7 }), 0, 0.15, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    body.add(rivet(Math.cos(a) * 0.36, 0.12, Math.sin(a) * 0.36, 0.03));
  }
  body.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 16), metal(PALETTE.steel), 0, 0.21, 0));
  const lampMat = mat(PALETTE.coral, { emissive: 0xff2020, emissiveIntensity: 1 });
  body.add(mesh(new THREE.SphereGeometry(0.06, 14, 10), lampMat, 0, 0.27, 0, false));
  g.add(body);
  // Warnring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.7, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: PALETTE.coral, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  ring.position.y = 0.02;
  g.add(ring);
  return animate(g, (t) => {
    const on = Math.floor(t * 2.5) % 2 === 0;
    lampMat.emissiveIntensity = on ? 1.6 : 0.1;
  });
}

/** Bierfass: liegt quer, der Ball rollt hindurch (entlang z). Innenbreite etwa 1 m. */
export function beerBarrelModel(radius: number, length: number) {
  const outer = new THREE.Group();
  const g = new THREE.Group();
  g.position.y = radius;
  outer.add(g);
  const staves = 18;
  const wood = [mat(0xb5793f, { roughness: 0.75 }), mat(0x9c6431, { roughness: 0.75 })];
  // Dauben als Ring aus abgerundeten Brettern, leicht bauchig
  for (let i = 0; i < staves; i++) {
    const a = (i / staves) * Math.PI * 2;
    const seg = new THREE.Group();
    seg.rotation.z = a;
    const w = ((Math.PI * 2 * radius) / staves) * 1.02;
    for (let k = 0; k < 3; k++) {
      const z = (k - 1) * (length / 3);
      const r = radius + (k === 1 ? 0.06 : 0);
      seg.add(mesh(rbox(w, 0.08, length / 3 + 0.02, 0.02), wood[i % 2], 0, r, z));
    }
    g.add(seg);
  }
  // Eisenreifen
  for (const z of [-length / 2 + 0.15, -length / 6, length / 6, length / 2 - 0.15]) {
    const hoop = mesh(new THREE.TorusGeometry(radius + (Math.abs(z) < length / 4 ? 0.1 : 0.05), 0.035, 8, 48), metal(PALETTE.iron), 0, 0, z);
    g.add(hoop);
  }
  // Schild mit Hopfen-Symbol oben
  g.add(mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), mat(PALETTE.cream), 0, radius + 0.12, 0));
  g.add(mesh(new THREE.SphereGeometry(0.11, 12, 10).scale(1, 1.3, 1), mat(0x7cb342), 0, radius + 0.16, 0));
  // Schaum, der oben herausquillt
  const foam = mat(0xfffbef, { roughness: 0.9 });
  for (let i = 0; i < 7; i++) {
    const a = 0.5 + i * 0.35;
    g.add(mesh(new THREE.SphereGeometry(0.12 + (i % 3) * 0.04, 12, 10), foam, Math.cos(a) * 0.15, radius + 0.08, -length / 2 + 0.05 + (i % 2) * 0.08));
  }
  // Bierpfütze vorne
  const puddle = mesh(new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2).scale(1.4, 1, 1), mat(0xf2b134, { roughness: 0.15 }), 0, 0.012, -length / 2 - 0.45, false);
  outer.add(puddle);
  // dunkles Inneres, damit man sieht, dass es hohl ist
  const inner = mesh(new THREE.CylinderGeometry(radius - 0.05, radius - 0.05, length, 24, 1, true, 0.9, Math.PI * 2 - 1.8).rotateX(Math.PI / 2), mat(0x3b2412, { side: THREE.BackSide, roughness: 1 }), 0, 0, 0, false);
  g.add(inner);
  return outer;
}

// ---------- Förderband ----------

let beltTex: THREE.CanvasTexture | null = null;
/** Gummiband mit hellen Pfeilen, läuft in Richtung -z (Textur wird verschoben) */
function beltTexture() {
  if (beltTex) return beltTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2f3142';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#3a3d52';
  for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 64, 3);
  g.fillStyle = '#f6f3ea';
  g.beginPath();
  g.moveTo(32, 30);
  g.lineTo(56, 64);
  g.lineTo(44, 64);
  g.lineTo(32, 47);
  g.lineTo(20, 64);
  g.lineTo(8, 64);
  g.closePath();
  g.fill();
  beltTex = new THREE.CanvasTexture(c);
  beltTex.colorSpace = THREE.SRGBColorSpace;
  beltTex.wrapS = beltTex.wrapT = THREE.RepeatWrapping;
  return beltTex;
}

/** Förderband: flach, der Ball rollt darüber. Band läuft in Richtung -z. */
export function conveyorModel(w: number, l: number) {
  const g = new THREE.Group();
  // Rahmen
  g.add(mesh(rbox(w + 0.2, 0.04, l + 0.2, 0.02), mat(PALETTE.navy), 0, 0.02, 0, false));
  for (const x of [-(w / 2 + 0.06), w / 2 + 0.06]) g.add(mesh(rbox(0.1, 0.06, l + 0.2, 0.03), mat(PALETTE.cream), x, 0.04, 0, false));
  // Rollen an beiden Enden
  const rollers: THREE.Object3D[] = [];
  for (const z of [-l / 2, l / 2]) {
    const roller = new THREE.Group();
    roller.position.set(0, 0.04, z);
    roller.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, w + 0.1, 16).rotateZ(Math.PI / 2), metal(PALETTE.steel), 0, 0, 0, false));
    // Markierungen, damit man das Drehen sieht
    for (let i = 0; i < 3; i++) {
      const m = mesh(rbox(w + 0.12, 0.015, 0.03, 0.006), mat(PALETTE.gold), 0, 0, 0, false);
      m.rotation.x = (i / 3) * Math.PI;
      roller.add(m);
    }
    rollers.push(roller);
    g.add(roller);
  }
  const tex = beltTexture().clone();
  tex.needsUpdate = true;
  tex.repeat.set(1, l / 0.7);
  const band = mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), mat(0xffffff, { map: tex, roughness: 0.8, emissive: 0x000000 }), 0, 0.045, 0, false);
  g.add(band);
  for (const [x, z] of [[-(w / 2 + 0.06), -l / 2], [w / 2 + 0.06, -l / 2], [-(w / 2 + 0.06), l / 2], [w / 2 + 0.06, l / 2]]) g.add(rivet(x, 0.075, z));
  // Band läuft in Pfeilrichtung (-z), genau dahin wird der Ball geschoben
  return animate(g, (t) => {
    tex.offset.y = -((t * 1.4) % 1);
    for (const r of rollers) r.rotation.x = -t * 1.4 * 0.7 / 0.05;
  });
}

// ---------- Hole of Tanks ----------

/** Spielzeug-Panzer, Kanone zeigt nach -z. Teile: 'turret' dreht sich, 'flash' = Mündungsfeuer */
export function tankModel(color = PALETTE.olive) {
  const g = new THREE.Group();
  // Ketten
  for (const x of [-0.24, 0.24]) {
    g.add(mesh(rbox(0.14, 0.14, 0.66, 0.06), mat(PALETTE.navy, { roughness: 0.8 }), x, 0.07, 0));
    for (const z of [-0.22, 0, 0.22]) g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.15, 12).rotateZ(Math.PI / 2), metal(PALETTE.steel), x, 0.07, z, false));
  }
  // Wanne
  g.add(mesh(rbox(0.42, 0.14, 0.6, 0.05), glossy(color), 0, 0.17, 0));
  g.add(mesh(rbox(0.36, 0.03, 0.12, 0.012), mat(PALETTE.cream), 0, 0.245, 0.2, false));
  // Turm
  const turret = new THREE.Group();
  turret.name = 'turret';
  turret.position.y = 0.24;
  turret.add(mesh(new THREE.SphereGeometry(0.16, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1.1), glossy(color === PALETTE.olive ? PALETTE.oliveDark : color), 0, 0, 0));
  turret.add(mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.42, 12).rotateX(Math.PI / 2), metal(PALETTE.iron), 0, 0.07, -0.3));
  turret.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12).rotateX(Math.PI / 2), metal(PALETTE.iron), 0, 0.07, -0.5, false));
  turret.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), mat(PALETTE.navyLight), 0.06, 0.13, 0.04, false));
  // Stern
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 0.025 : 0.06;
    if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const st = mesh(new THREE.ShapeGeometry(star), mat(PALETTE.gold), 0.165, 0.05, 0, false);
  st.rotation.y = Math.PI / 2;
  turret.add(st);
  const flash = mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 0, 0.07, -0.58, false);
  flash.name = 'flash';
  flash.visible = false;
  turret.add(flash);
  g.add(turret);
  // Antenne
  g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), mat(PALETTE.navy), -0.14, 0.38, 0.18, false));
  g.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), mat(PALETTE.coral), -0.14, 0.53, 0.18, false));
  return g;
}

/** Granate des Panzers */
export function shellModel() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.06, 12, 8).scale(1, 1, 1.6), metal(PALETTE.iron), 0, 0, 0, false));
  g.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb347 }), 0, 0, 0.08, false));
  return g;
}

// ---------- Power-Ups ----------

/** Bananenschale (Ball rutscht weg) */
export function bananaModel() {
  const g = new THREE.Group();
  const peel = glossy(PALETTE.banana);
  // Mitte und drei Schalenlappen
  g.add(mesh(new THREE.SphereGeometry(0.09, 14, 10).scale(1, 0.6, 1), peel, 0, 0.05, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const lobe = mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8).rotateX(Math.PI / 2).scale(1.3, 0.4, 1), peel, Math.sin(a) * 0.15, 0.025, Math.cos(a) * 0.15);
    lobe.rotation.y = a;
    g.add(lobe);
    g.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), mat(0x6b4a1e), Math.sin(a) * 0.27, 0.03, Math.cos(a) * 0.27, false));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.08, 8), mat(0x6b4a1e), 0, 0.12, 0, false));
  return g;
}

/** Katze: stupst den Ball an. Teile 'paw', 'head', 'tail' werden animiert. Schaut nach -z. */
export function catModel() {
  const g = new THREE.Group();
  const fur = mat(0xd98a3d, { roughness: 0.7 });
  const light = mat(PALETTE.cream, { roughness: 0.8 });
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
    head.add(mesh(new THREE.SphereGeometry(0.025, 10, 8), mat(PALETTE.navy, { roughness: 0.2 }), x * 0.75, 0.02, -0.115, false));
    head.add(mesh(new THREE.SphereGeometry(0.008, 6, 4), mat(0xffffff), x * 0.75 + 0.008, 0.03, -0.135, false));
  }
  head.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), mat(PALETTE.coral), 0, -0.02, -0.13, false));
  head.add(mesh(new THREE.SphereGeometry(0.05, 10, 8).scale(1.3, 0.8, 0.8), light, 0, -0.05, -0.1, false));
  g.add(head);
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

export type PowerKind = 'power' | 'banana' | 'lob' | 'magnet' | 'turbo' | 'cat' | 'shaky' | 'jelly' | 'fog' | 'lead';

let mysteryTex: THREE.CanvasTexture | null = null;
/** Fragezeichen-Seite der Überraschungskiste */
function mysteryFace() {
  if (mysteryTex) return mysteryTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // weiß mit feinen Golfball-Dellen
  g.fillStyle = '#f6f3ea';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 6; y < 128; y += 12)
    for (let x = (y / 12) % 2 ? 12 : 6; x < 128; x += 12) {
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
  g.strokeStyle = '#2f7d4f';
  g.lineWidth = 5;
  g.strokeRect(9, 9, 110, 110);
  g.font = 'bold 92px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillText('?', 66, 71);
  g.fillStyle = '#2f7d4f';
  g.fillText('?', 64, 68);
  mysteryTex = new THREE.CanvasTexture(c);
  mysteryTex.colorSpace = THREE.SRGBColorSpace;
  return mysteryTex;
}

/** Schwebende Überraschungskiste: man sieht nicht, was drin ist */
export function mysteryBoxModel() {
  const g = new THREE.Group();
  const box = new THREE.Group();
  box.position.y = 0.45;
  const face = mat(0xffffff, { map: mysteryFace(), roughness: 0.4, emissive: 0x151515 });
  box.add(mesh(rbox(0.32, 0.32, 0.32, 0.05), face, 0, 0, 0));
  // Schleife in Clubgrün, Knoten aus Messing
  const ribbon = glossy(PALETTE.teal);
  box.add(mesh(rbox(0.335, 0.335, 0.06, 0.02), ribbon, 0, 0, 0, false));
  box.add(mesh(rbox(0.06, 0.335, 0.335, 0.02), ribbon, 0, 0, 0, false));
  for (const r of [0.6, -0.6]) {
    const loop = mesh(new THREE.TorusGeometry(0.06, 0.02, 8, 16), metal(PALETTE.gold), r * 0.1, 0.2, 0, false);
    loop.rotation.set(0, Math.PI / 2, r);
    box.add(loop);
  }
  g.add(box);
  // funkelnde Sternchen
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const sparks: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), sparkMat);
    sparks.push(sp);
    g.add(sp);
  }
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  glow.position.y = 0.015;
  g.add(glow);
  return animate(g, (t) => {
    box.rotation.y = t * 1.6;
    box.rotation.x = Math.sin(t * 1.3) * 0.15;
    box.position.y = 0.45 + Math.sin(t * 3) * 0.06;
    sparks.forEach((sp, i) => {
      const a = t * 1.8 + (i * Math.PI) / 2;
      sp.position.set(Math.cos(a) * 0.32, 0.45 + Math.sin(t * 2.4 + i) * 0.18, Math.sin(a) * 0.32);
      sp.rotation.y = t * 4;
      sp.scale.setScalar(0.6 + 0.4 * Math.sin(t * 6 + i * 2));
    });
    (glow.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.12 * Math.sin(t * 3);
  });
}
