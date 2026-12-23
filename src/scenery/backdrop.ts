// Alles, was mit der Kamera mitwandert: Himmel, Sonne/Mond, Sterne, Horizont, Wolken und Wetter.
import * as THREE from 'three';
import { mulberry } from './geo';
import { skyLife, type SkyLife } from './skylife';
import type { SceneryPick, Theme } from './themes';

const R = 380;
const skyMat = (o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ fog: false, depthWrite: false, depthTest: false, ...o });

function skyDome(t: Theme): THREE.Mesh {
  const geo = new THREE.SphereGeometry(R, 32, 24);
  const cols: number[] = [];
  const h = new THREE.Color(t.sky.horizon), top = new THREE.Color(t.sky.top), c = new THREE.Color();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    c.copy(h).lerp(top, Math.min(1, Math.max(0, pos.getY(i) / R) ** 0.6));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(geo, skyMat({ vertexColors: true, side: THREE.BackSide }));
}

/** Silhouette am Horizont, unten in Himmelsfarbe auslaufend */
function ridge(t: Theme, rand: () => number, layer: number): THREE.Mesh {
  const N = 240, r = 340;
  const ph = [rand() * 6, rand() * 6, rand() * 6];
  const horizon = new THREE.Color(t.sky.horizon);
  const color = new THREE.Color(t.ridge.color).lerp(horizon, layer ? 0.15 : 0.5);
  const cap = new THREE.Color(t.ridge.cap ?? t.ridge.color).lerp(horizon, layer ? 0.1 : 0.4);
  const cones = Array.from({ length: 5 }, (_, i) => ({ a: ((i + rand() * 0.7) / 5) * Math.PI * 2, h: 32 + rand() * 26, w: 0.26 + rand() * 0.1 }));
  const volcanic = t.ridge.kind === 'volcanoes';
  const toCone = (a: number, c: number) => Math.abs(Math.atan2(Math.sin(a - c - layer), Math.cos(a - c - layer)));
  /** Glut leuchtet nur am Kraterrand */
  const inCrater = (a: number) => cones.some((c) => toCone(a, c.a) < c.w * 0.14);
  /** Ab dieser Höhe Schnee */
  const capFrom = 26;
  const height = (a: number) => {
    const w = (f: number, p: number) => Math.sin(a * f + p);
    if (t.ridge.kind === 'peaks') {
      const z = (f: number, p: number) => 1 - Math.abs(w(f, p));
      return 12 + (z(4, ph[0]) * 34 + z(9, ph[1]) * 14 + z(23, ph[2]) * 5) * (layer ? 0.75 : 1.25);
    }
    if (t.ridge.kind === 'mesas') {
      const s = w(5, ph[0]) + w(11, ph[1]) * 0.6;
      const step = (x: number) => THREE.MathUtils.smoothstep(s, x, x + 0.12);
      return 6 + (step(0.1) * 20 + step(0.75) * 16) * (layer ? 0.7 : 1.1) + w(31, ph[2]);
    }
    if (t.ridge.kind === 'volcanoes') {
      let h = 10 + w(9, ph[0]) * 3 + w(23, ph[1]) * 1.5;
      for (const c of cones) {
        const d = toCone(a, c.a) / c.w;
        // Kegel mit abgeschnittener Spitze
        if (d < 1) h = Math.max(h, 8 + Math.min(1, (1 - Math.max(0, d - 0.12)) ** 2.1) * c.h * (layer ? 0.75 : 1.15));
      }
      return h;
    }
    return 14 + (w(3, ph[0]) * 7 + w(7, ph[1]) * 4 + w(17, ph[2]) * 1.2) * (layer ? 0.8 : 1.4) + (layer ? 0 : 9);
  };
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, h = height(a);
    // drei Reihen: Fuß (Himmelsfarbe), Hang, Kamm
    for (const [y, c] of [[-14, horizon], [h * (volcanic ? 0.8 : t.ridge.cap ? 0.62 : 0.5), color], [h, t.ridge.cap && (volcanic ? inCrater(a) : h > capFrom) ? cap : color]] as [number, THREE.Color][]) {
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      col.push(c.r, c.g, c.b);
    }
    if (i < N) for (const k of [0, 1]) { const o = i * 3 + k; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return new THREE.Mesh(g, skyMat({ vertexColors: true, side: THREE.DoubleSide }));
}

/** Schräge Lichtstrahlen von der Wasseroberfläche, nach unten auslaufend */
function rays(rand: () => number): THREE.Mesh {
  const pos: number[] = [], col: number[] = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.2, w = 0.04 + rand() * 0.08, lean = 0.22, k = 0.05 + rand() * 0.1;
    const p = (b: number, y: number, r: number) => [Math.cos(b) * r, y, Math.sin(b) * r];
    // Streifen nebeneinander, zur Mitte hin am hellsten
    const top = (f: number) => p(a + f * w, 300, 170), foot = (f: number) => p(a + lean + f * w * 1.6, 0, 330);
    for (let j = -4; j < 4; j++) {
      const f = j / 4, n = (j + 1) / 4, [l, r] = [f, n].map((x) => k * (1 - x * x) ** 2);
      pos.push(...top(f), ...foot(f), ...foot(n), ...top(f), ...foot(n), ...top(n));
      for (const v of [l, 0, 0, l, 0, r]) col.push(v * 0.7, v, v);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(g, skyMat({ vertexColors: true, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending }));
}

/** Kleine Zeichenfläche als Textur */
function dot(draw: (c: CanvasRenderingContext2D) => void): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const softDot = () =>
  dot((c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
const leafDot = () =>
  dot((c) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(10, 54);
    c.quadraticCurveTo(6, 14, 54, 10);
    c.quadraticCurveTo(56, 52, 10, 54);
    c.fill();
  });

const bubbleDot = () =>
  dot((c) => {
    c.fillStyle = 'rgba(255,255,255,.18)';
    c.strokeStyle = 'rgba(255,255,255,.95)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(32, 32, 26, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(32, 32, 16, 3.5, 4.5);
    c.stroke();
  });

const WEATHER = {
  snow: { n: 700, size: 0.09, fall: 0.9, drift: 0.35, colors: [0xffffff], map: 'soft', opacity: 0.95 },
  leaves: { n: 130, size: 0.17, fall: 0.55, drift: 0.8, colors: [0xd9722b, 0xf0b93c, 0xb84426], map: 'leaf', opacity: 1 },
  petals: { n: 260, size: 0.1, fall: 0.4, drift: 0.7, colors: [0xffc4d6, 0xffe3ec, 0xf59dbb], map: 'leaf', opacity: 0.95 },
  fireflies: { n: 150, size: 0.16, fall: 0, drift: 0.5, colors: [0xd9ff8a, 0xfff2a0, 0x9ffff0], map: 'soft', opacity: 0.95 },
  dust: { n: 160, size: 0.06, fall: 0.05, drift: 1.4, colors: [0xffe9c8], map: 'soft', opacity: 0.55 },
  // fall < 0: steigt auf
  embers: { n: 260, size: 0.09, fall: -0.55, drift: 0.6, colors: [0xff7a24, 0xffb545, 0xff4a1a], map: 'soft', opacity: 1 },
  bubbles: { n: 190, size: 0.13, fall: -0.7, drift: 0.16, colors: [0xffffff, 0xd6f7ff], map: 'bubble', opacity: 0.85 },
} as const;
const DOTS = { soft: softDot, leaf: leafDot, bubble: bubbleDot };
/** Halbe Kantenlänge des Wetter-Würfels um die Kamera */
const W = 13;

export class Backdrop {
  /** Himmel, bleibt auf der Kamera zentriert */
  readonly sky = new THREE.Group();
  readonly weather = new THREE.Group();
  private clouds: THREE.Group | null = null;
  private life: SkyLife | null = null;
  private points: THREE.Points | null = null;
  private base = new Float32Array(0);
  private kind: Theme['weather'];
  private textures: Partial<Record<keyof typeof DOTS, THREE.Texture>> = {};

  set({ theme: t, seed, light }: SceneryPick) {
    const rand = mulberry(seed ^ 0x77aa);
    for (const g of [this.sky, this.weather]) {
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.geometry) return;
        m.geometry.dispose();
        if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
        (m.material as THREE.Material).dispose();
      });
      g.clear();
    }
    let order = -100;
    const add = (o: THREE.Object3D, to: THREE.Object3D = this.sky) => {
      o.renderOrder = order++;
      o.frustumCulled = false;
      to.add(o);
    };
    add(skyDome(t));
    if (t.sky.stars) {
      const p: number[] = [];
      for (let i = 0; i < 700; i++) {
        const a = rand() * Math.PI * 2, y = 0.06 + rand() * 0.94, r = Math.sqrt(1 - y * y);
        p.push(Math.cos(a) * r * 370, y * 370, Math.sin(a) * r * 370);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      // transparent: false, damit Sterne in derselben Reihenfolge wie der Himmel gezeichnet werden
      add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.8, sizeAttenuation: false, fog: false, depthTest: false, depthWrite: false })));
    }
    this.life = light ? null : skyLife(t, seed);
    if (this.life?.streak) add(this.life.streak);
    if (t.sky.orb) {
      const a = rand() * Math.PI * 2, e = 0.3 + rand() * 0.2;
      const at = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(360);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(t.sky.orb.size, 40), skyMat({ color: t.sky.orb.color }));
      disc.position.copy(at);
      disc.lookAt(0, 0, 0);
      add(disc);
    }
    if (t.ridge.kind !== 'none') for (const layer of [0, 1]) add(ridge(t, rand, layer));

    if (t.underwater) add(rays(rand));

    if (this.life) this.sky.add(this.life.group);

    this.clouds = null;
    if (t.clouds !== undefined) {
      const clouds = (this.clouds = new THREE.Group());
      const mat = new THREE.MeshLambertMaterial({ color: t.clouds, emissive: t.clouds, emissiveIntensity: 0.35, flatShading: true, fog: false });
      const puff = new THREE.IcosahedronGeometry(1, 1);
      for (let i = 0; i < 16; i++) {
        const cloud = new THREE.Group();
        const a = ((i + rand() * 0.7) / 16) * Math.PI * 2, r = 130 + rand() * 90;
        cloud.position.set(Math.cos(a) * r, 48 + rand() * 45, Math.sin(a) * r);
        cloud.rotation.y = -a + Math.PI / 2;
        const n = 3 + Math.floor(rand() * 4);
        for (let j = 0; j < n; j++) {
          const m = new THREE.Mesh(puff, mat);
          const s = (4 + rand() * 5) * (1 - Math.abs(j - (n - 1) / 2) / n);
          m.scale.set(s * 1.5, s * 0.75, s);
          m.position.set((j - n / 2) * 5 + rand() * 2, rand() * 2, rand() * 4);
          cloud.add(m);
        }
        clouds.add(cloud);
      }
      this.sky.add(clouds);
    }

    this.points = null;
    this.kind = light ? undefined : t.weather;
    if (this.kind) {
      const w = WEATHER[this.kind];
      this.base = Float32Array.from({ length: w.n * 3 }, () => (rand() * 2 - 1) * W);
      const cols: number[] = [], c = new THREE.Color();
      for (let i = 0; i < w.n; i++) {
        c.setHex(w.colors[Math.floor(rand() * w.colors.length)]);
        cols.push(c.r, c.g, c.b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w.n * 3), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const map = (this.textures[w.map] ??= DOTS[w.map]());
      this.points = new THREE.Points(
        g,
        new THREE.PointsMaterial({ size: w.size, map, vertexColors: true, transparent: true, opacity: w.opacity, depthWrite: false, fog: false, blending: this.kind === 'fireflies' || this.kind === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending }),
      );
      this.points.frustumCulled = false;
      this.points.renderOrder = 50;
      this.weather.add(this.points);
    }
  }

  /** visible = false in der Nebelbank */
  update(t: number, cam: THREE.Vector3, visible = true) {
    this.sky.visible = this.weather.visible = visible;
    this.sky.position.copy(cam);
    if (this.clouds) this.clouds.rotation.y = (t * 0.0025) % (Math.PI * 2);
    if (visible) this.life?.update(t % 10000);
    if (!this.points || !this.kind || !visible) return;
    const w = WEATHER[this.kind], b = this.base;
    const p = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const tt = t % 10000;
    // Teilchen stehen in der Welt und springen am Rand des Würfels auf die andere Seite
    const wrap = (v: number, c: number) => c + ((((v - c + W) % (2 * W)) + 2 * W) % (2 * W)) - W;
    for (let i = 0; i < w.n; i++) {
      const k = i * 3, s = 0.7 + (i % 7) * 0.1;
      const x = b[k] + tt * w.drift * 0.6 * (this.kind === 'fireflies' ? 0 : 1) + Math.sin(tt * s + i) * w.drift;
      const y = b[k + 1] - tt * w.fall * s + (Math.abs(w.fall) < 0.1 ? Math.sin(tt * 0.6 * s + i * 2) * 0.5 : 0);
      const z = b[k + 2] + Math.cos(tt * s * 0.8 + i * 1.7) * w.drift;
      p.setXYZ(i, wrap(x, cam.x), this.kind === 'fireflies' ? -1.2 + ((b[k + 1] + W) / (2 * W)) * 3.5 + Math.sin(tt * s + i) * 0.3 : wrap(y, cam.y), wrap(z, cam.z));
    }
    p.needsUpdate = true;
  }
}
