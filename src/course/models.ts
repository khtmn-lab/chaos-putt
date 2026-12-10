// 3D-Modelle der Gegenstände (nur Grafik). Physik steht in items.ts.
// Lokales Koordinatensystem: y = oben, -z = vorne (Blick-/Schubrichtung), Ursprung = Aufstellpunkt.
// Animationen: userData.update = (t: Sekunden) => void
import * as THREE from 'three';

type Anim = (t: number) => void;

const std = (color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

function animate(obj: THREE.Object3D, fn: Anim) {
  obj.userData.update = fn;
  return obj;
}

// ---------- Texturen ----------

const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

function brickTex() {
  return canvasTex('brick', 256, 128, (g) => {
    g.fillStyle = '#e6d6bd';
    g.fillRect(0, 0, 256, 128);
    const rows = 4, cols = 4, bh = 128 / rows, bw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c < cols + 1; c++) {
        const x = c * bw + (r % 2 ? bw / 2 : 0);
        const shade = 0.85 + ((r * 7 + c * 13) % 5) * 0.04;
        g.fillStyle = `rgb(${Math.round(186 * shade)},${Math.round(82 * shade)},${Math.round(58 * shade)})`;
        g.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6);
      }
    }
  });
}

function hazardTex() {
  return canvasTex('hazard', 128, 128, (g) => {
    g.fillStyle = '#ffcf33';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#26262e';
    for (let i = -2; i < 4; i++) {
      g.beginPath();
      g.moveTo(i * 64, 128);
      g.lineTo(i * 64 + 32, 128);
      g.lineTo(i * 64 + 32 + 128, 0);
      g.lineTo(i * 64 + 128, 0);
      g.closePath();
      g.fill();
    }
  });
}

/** Pfeil-/Winkelform (zeigt nach +y in 2D) */
function chevron(w = 0.5, h = 0.32, t = 0.12) {
  const s = new THREE.Shape();
  s.moveTo(0, h / 2);
  s.lineTo(w / 2, -h / 2 + t);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(0, h / 2 - t * 1.4);
  s.lineTo(-w / 2, -h / 2);
  s.lineTo(-w / 2, -h / 2 + t);
  s.closePath();
  // flach auf den Boden legen, Spitze nach -z
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

// ---------- Modelle ----------

export function wallModel() {
  const g = new THREE.Group();
  const tex = brickTex().clone();
  tex.needsUpdate = true;
  tex.repeat.set(3, 1);
  const bricks = std(0xffffff, { map: tex, roughness: 0.9 });
  g.add(mesh(new THREE.BoxGeometry(1.86, 0.44, 0.28), bricks, 0, 0.22, 0));
  const stone = std(0xd9d2c3, { roughness: 0.8 });
  g.add(mesh(new THREE.BoxGeometry(1.9, 0.06, 0.34), stone, 0, 0.47, 0));
  for (const x of [-1.0, 1.0]) {
    g.add(mesh(new THREE.BoxGeometry(0.22, 0.56, 0.34), stone, x, 0.28, 0));
    g.add(mesh(new THREE.BoxGeometry(0.28, 0.06, 0.4), std(0xbfb6a5), x, 0.58, 0));
  }
  return g;
}

export function bumperModel() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.06, 32), std(0x2b2d42), 0, 0.03, 0));
  const body = std(0xe8465a, { roughness: 0.3, metalness: 0.15 });
  g.add(mesh(new THREE.CylinderGeometry(0.48, 0.5, 0.36, 32), body, 0, 0.24, 0));
  const band = mesh(new THREE.TorusGeometry(0.5, 0.045, 10, 40), std(0xffffff, { roughness: 0.3 }), 0, 0.24, 0);
  band.rotation.x = Math.PI / 2;
  g.add(band);
  g.add(mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.06, 32), std(0xffffff, { roughness: 0.3 }), 0, 0.44, 0));
  const lampMat = std(0xffd166, { emissive: 0xffb703, emissiveIntensity: 0.6, roughness: 0.2 });
  const lamp = mesh(new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lampMat, 0, 0.47, 0);
  g.add(lamp);
  return animate(g, (t) => {
    lampMat.emissiveIntensity = 0.45 + 0.35 * Math.sin(t * 5);
  });
}

/** Bewegtes Teil der Drehmühle (Ursprung = Mitte des Arms) */
export function spinnerArm(length = 3) {
  const g = new THREE.Group();
  const red = std(0xe63946, { roughness: 0.4 });
  const white = std(0xf8f9fa, { roughness: 0.4 });
  const n = 6;
  const seg = (length - 0.4) / n;
  for (let i = 0; i < n; i++) {
    const x = -length / 2 + 0.2 + seg * (i + 0.5);
    g.add(mesh(new THREE.BoxGeometry(seg, 0.24, 0.14), i % 2 ? white : red, x, 0, 0));
  }
  for (const x of [-length / 2 + 0.1, length / 2 - 0.1]) g.add(mesh(new THREE.BoxGeometry(0.2, 0.3, 0.18), std(0x3d405b), x, 0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 20), std(0x3d405b, { metalness: 0.4, roughness: 0.35 }), 0, 0.03, 0));
  g.add(mesh(new THREE.ConeGeometry(0.17, 0.2, 20), std(0xffd166, { metalness: 0.3, roughness: 0.3 }), 0, 0.34, 0));
  return g;
}

export function spinnerBase() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.04, 24), std(0x6c757d), 0, 0.02, 0, false));
  return g;
}

/** Schanze: Keil, steigt nach vorne (-z) an. Oberfläche passt zur Physik-Platte in items.ts */
export function kickerModel() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0.653, 0);
  shape.lineTo(-0.924, 0.452);
  shape.lineTo(-0.924, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  geo.translate(1.1, 0, 0);
  g.add(mesh(geo, std(0x9b5de5, { roughness: 0.5 })));
  const slope = new THREE.Group();
  slope.position.set(0, 0.226 + 0.006, -0.1355);
  slope.rotation.x = Math.atan2(0.452, 1.577);
  const yellow = std(0xffd166, { roughness: 0.4 });
  for (const x of [-1.0, 1.0]) slope.add(mesh(new THREE.BoxGeometry(0.16, 0.02, 1.64), yellow, x, 0, 0, false));
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const z of [0.35, -0.05, -0.45]) {
    const c = new THREE.Mesh(chevron(0.7, 0.32, 0.12), white);
    c.position.set(0, 0.012, z);
    slope.add(c);
  }
  g.add(slope);
  // Lippe an der hohen Kante
  g.add(mesh(new THREE.BoxGeometry(2.2, 0.05, 0.08), yellow, 0, 0.44, -0.9));
  return g;
}

export function boosterModel() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.6, 0.02, 2.6), std(0x2b2d42, { roughness: 0.6 }), 0, 0.012, 0, false));
  const frame = std(0xffb703, { roughness: 0.4 });
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.03, 2.6), frame, -0.76, 0.02, 0, false));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.03, 2.6), frame, 0.76, 0.02, 0, false));
  const mats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const m = std(0xffb703, { emissive: 0xff7b00, emissiveIntensity: 0.2 });
    mats.push(m);
    const c = new THREE.Mesh(chevron(1.1, 0.42, 0.15), m);
    c.position.set(0, 0.026, 0.9 - i * 0.6);
    g.add(c);
  }
  return animate(g, (t) => {
    const k = Math.floor(t * 6) % 4;
    mats.forEach((m, i) => (m.emissiveIntensity = i === k ? 1.4 : 0.15));
  });
}

export function bombModel() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.35, 24, 16), std(0x22223b, { roughness: 0.3, metalness: 0.4 }), 0, 0.35, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 12), std(0x6c757d, { metalness: 0.6 }), 0, 0.72, 0));
  const fuse = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 6), std(0xc9ada7), 0.05, 0.85, 0);
  fuse.rotation.z = -0.4;
  g.add(fuse);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const spark = mesh(new THREE.SphereGeometry(0.06, 10, 8), sparkMat, 0.1, 0.97, 0, false);
  g.add(spark);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.3, 3.5, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0.8 }),
  );
  ring.position.y = 0.03;
  g.add(ring);
  return animate(g, (t) => spark.scale.setScalar(0.8 + 0.5 * Math.abs(Math.sin(t * 14))));
}

export function trampolineModel() {
  const g = new THREE.Group();
  const frameMat = std(0x3a86ff, { roughness: 0.35, metalness: 0.2 });
  const frame = mesh(new THREE.TorusGeometry(0.82, 0.07, 12, 48), frameMat, 0, 0.1, 0);
  frame.rotation.x = Math.PI / 2;
  g.add(frame);
  const matMat = std(0x1d1d2b, { roughness: 0.8 });
  const pad = mesh(new THREE.CircleGeometry(0.76, 40).rotateX(-Math.PI / 2), matMat, 0, 0.06, 0, false);
  g.add(pad);
  const ringMat = std(0xffd166, { emissive: 0xffb703, emissiveIntensity: 0.3 });
  const ring = mesh(new THREE.RingGeometry(0.34, 0.44, 40).rotateX(-Math.PI / 2), ringMat, 0, 0.065, 0, false);
  g.add(ring);
  g.add(mesh(new THREE.CircleGeometry(0.12, 24).rotateX(-Math.PI / 2), ringMat, 0, 0.065, 0, false));
  const spring = std(0xadb5bd, { metalness: 0.7, roughness: 0.3 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6), spring, Math.cos(a) * 0.82, 0.05, Math.sin(a) * 0.82, false));
  }
  return animate(g, (t) => {
    const k = 1 + 0.06 * Math.sin(t * 6);
    ring.scale.set(k, 1, k);
  });
}

export function magnetModel(radius: number) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.08, 24), std(0x495057, { metalness: 0.5 }), 0, 0.04, 0));
  const red = std(0xd62828, { roughness: 0.35, metalness: 0.2 });
  const arc = mesh(new THREE.TorusGeometry(0.26, 0.1, 14, 28, Math.PI), red, 0, 0.42, 0);
  arc.rotation.z = Math.PI; // Bogen unten, Schenkel nach oben
  g.add(arc);
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 10), std(0x495057), 0, 0.2, 0));
  const silver = std(0xdee2e6, { metalness: 0.8, roughness: 0.2 });
  for (const x of [-0.26, 0.26]) {
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.3, 0.2), red, x, 0.57, 0));
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.1, 0.2), silver, x, 0.77, 0));
  }
  // Wirkungsbereich und nach innen laufende Feldringe
  const edge = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.08, radius, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  edge.position.y = 0.02;
  g.add(edge);
  const waves: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.4, depthWrite: false }),
    );
    w.position.y = 0.021;
    waves.push(w);
    g.add(w);
  }
  return animate(g, (t) => {
    waves.forEach((w, i) => {
      const f = (t * 0.45 + i / 3) % 1;
      const r = radius * (1 - f) + 0.45 * f;
      w.scale.set(r, 1, r);
      (w.material as THREE.MeshBasicMaterial).opacity = 0.45 * Math.sin(f * Math.PI);
    });
  });
}

/** Gestell des Pendels (steht fest) */
export function pendulumFrame(postX: number, height: number) {
  const g = new THREE.Group();
  const metal = std(0x3d5a80, { metalness: 0.4, roughness: 0.4 });
  for (const x of [-postX, postX]) {
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.11, height, 14), metal, x, height / 2, 0));
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.5), std(0x293241), x, 0.03, 0));
  }
  const bar = mesh(new THREE.CylinderGeometry(0.08, 0.08, postX * 2 + 0.2, 14), metal, 0, height, 0);
  bar.rotation.z = Math.PI / 2;
  g.add(bar);
  g.add(mesh(new THREE.SphereGeometry(0.13, 14, 10), std(0xffd166, { metalness: 0.5 }), 0, height, 0));
  return g;
}

/** Bewegter Teil des Pendels: Ursprung = Mitte des Gewichts, Stange reicht bis zum Drehpunkt */
export function pendulumArm(length: number) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, length, 8), std(0xadb5bd, { metalness: 0.7, roughness: 0.3 }), 0, length / 2, 0));
  const head = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.44, 24), std(0xe63946, { roughness: 0.35, metalness: 0.25 }));
  head.rotation.x = Math.PI / 2;
  g.add(head);
  const rim = std(0x2b2d42, { metalness: 0.5, roughness: 0.3 });
  for (const z of [-0.2, 0.2]) {
    const r = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 24), rim, 0, 0, z);
    r.rotation.x = Math.PI / 2;
    g.add(r);
  }
  g.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.5), std(0xffd166), 0, 0.2, 0));
  return g;
}

export function sliderRails(travel: number) {
  const g = new THREE.Group();
  const metal = std(0x8d99ae, { metalness: 0.6, roughness: 0.35 });
  for (const z of [-0.2, 0.2]) g.add(mesh(new THREE.BoxGeometry(travel, 0.03, 0.06), metal, 0, 0.015, z, false));
  for (const x of [-travel / 2, travel / 2]) g.add(mesh(new THREE.BoxGeometry(0.14, 0.12, 0.6), std(0x2b2d42), x, 0.06, 0));
  return g;
}

/** Bewegter Teil der Schiebewand (Ursprung = Mitte der Wand) */
export function sliderWall(w: number, h: number, d: number) {
  const g = new THREE.Group();
  const tex = hazardTex().clone();
  tex.needsUpdate = true;
  tex.repeat.set(w / h / 2, 0.5);
  g.add(mesh(new THREE.BoxGeometry(w, h, d), std(0xffffff, { map: tex, roughness: 0.5 })));
  const cap = std(0x2b2d42, { metalness: 0.3 });
  g.add(mesh(new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04), cap, 0, h / 2, 0));
  for (const x of [-w / 2, w / 2]) g.add(mesh(new THREE.BoxGeometry(0.06, h + 0.04, d + 0.04), cap, x, 0, 0));
  return g;
}

/** Ventilator: Gehäuse am Ursprung, bläst nach -z über die Länge reach */
export function fanModel(reach: number, width: number) {
  const g = new THREE.Group();
  const dark = std(0x2b2d42, { metalness: 0.3, roughness: 0.4 });
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.12, 0.6), dark, 0, 0.06, 0.1));
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), dark, 0, 0.3, 0.15));
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0);
  g.add(head);
  const ringMat = std(0x48cae4, { metalness: 0.3, roughness: 0.35 });
  head.add(mesh(new THREE.TorusGeometry(0.52, 0.07, 12, 40), ringMat));
  head.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 32).rotateX(Math.PI / 2), dark, 0, 0, 0.2));
  const grill = std(0xdee2e6, { metalness: 0.6, roughness: 0.3 });
  for (const r of [0.2, 0.36]) head.add(mesh(new THREE.TorusGeometry(r, 0.012, 6, 32), grill, 0, 0, -0.08, false));
  for (let i = 0; i < 4; i++) {
    const b = mesh(new THREE.BoxGeometry(1.0, 0.014, 0.014), grill, 0, 0, -0.08, false);
    b.rotation.z = (i * Math.PI) / 4;
    head.add(b);
  }
  const blades = new THREE.Group();
  const bladeMat = std(0xf8f9fa, { roughness: 0.4, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12, -0.45, 0.9), bladeMat);
    b.position.set(0, 0, 0);
    const holder = new THREE.Group();
    holder.rotation.z = (i / 5) * Math.PI * 2;
    b.position.x = 0.12;
    b.rotation.y = 0.5;
    holder.add(b);
    blades.add(holder);
  }
  blades.add(mesh(new THREE.SphereGeometry(0.09, 14, 10), std(0xffd166, { metalness: 0.4 })));
  blades.position.z = 0.04;
  head.add(blades);
  // Windstreifen
  const streaks: THREE.Mesh[] = [];
  const streakMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.7).rotateX(-Math.PI / 2), streakMat.clone());
    s.userData.x = ((i * 37) % 9) / 8 - 0.5;
    s.userData.y = 0.12 + ((i * 5) % 4) * 0.12;
    streaks.push(s);
    g.add(s);
  }
  return animate(g, (t) => {
    blades.rotation.z = -t * 14;
    streaks.forEach((s, i) => {
      const f = (t * 0.9 + i / streaks.length) % 1;
      s.position.set(s.userData.x * (width - 0.4), s.userData.y, -0.5 - f * (reach - 0.8));
      (s.material as THREE.MeshBasicMaterial).opacity = 0.4 * Math.sin(f * Math.PI);
    });
  });
}

/** Kleine Markierung für Untergrund-Gegenstände in der Vorschau */
export function terrainMarker(color: number) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24), std(color), 0, 0.03, 0, false));
  return g;
}
