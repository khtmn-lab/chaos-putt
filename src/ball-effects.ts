// Schweife hinter dem Ball und Effekte beim Einlochen. Neues = Eintrag in TRAILS oder CUP_EFFECTS.
import * as THREE from 'three';
import type { Effects } from './effects';

/** Was ein Spieler gewählt hat; Unbekanntes (neuere Version eines Freundes) wird zum Standard */
export interface BallStyle {
  trail?: string;
  cup?: string;
  /** Schläger, siehe clubs.ts */
  club?: string;
  /** Einloch-Ton, siehe cup-sounds.ts */
  tone?: string;
}

export interface TrailDef {
  id: string;
  name: string;
  /** So viele Erfolge braucht man dafür */
  needs: number;
  /** Oder so viele versteckte Golfbälle */
  balls?: number;
  /** Form und Farben für das kleine Bild in der Auswahl; null = Spielerfarbe */
  shape: Shape;
  colors: (string | null)[];
  emit: (fx: Effects, at: THREE.Vector3, color: THREE.Color) => void;
}

type Shape = 'dot' | 'star' | 'leaf' | 'petal' | 'ring' | 'flake';

// ---------- Formen (einmal gebaut, von allen Teilchen geteilt) ----------

function outline(shape: Shape): THREE.Shape {
  const s = new THREE.Shape();
  if (shape === 'star' || shape === 'flake') {
    const tips = shape === 'star' ? 5 : 6;
    const inner = shape === 'star' ? 0.45 : 0.3;
    for (let i = 0; i < tips * 2; i++) {
      const a = (i / (tips * 2)) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? inner : 1;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  } else if (shape === 'leaf') {
    s.moveTo(0, 1);
    s.quadraticCurveTo(0.85, 0.1, 0, -1);
    s.quadraticCurveTo(-0.85, 0.1, 0, 1);
  } else if (shape === 'petal') {
    s.moveTo(0, -1);
    s.bezierCurveTo(1.3, -0.2, 0.8, 1, 0, 0.6);
    s.bezierCurveTo(-0.8, 1, -1.3, -0.2, 0, -1);
  } else s.absarc(0, 0, 1, 0, Math.PI * 2);
  return s;
}

const geos = new Map<string, THREE.BufferGeometry>();
function geo(shape: Shape | 'ball' | 'coin') {
  let g = geos.get(shape);
  if (!g) {
    g =
      shape === 'ball' ? new THREE.SphereGeometry(1, 10, 8)
      : shape === 'coin' ? new THREE.CylinderGeometry(1, 1, 0.22, 16)
      : shape === 'ring' ? new THREE.TorusGeometry(1, 0.14, 6, 16)
      : new THREE.ShapeGeometry(outline(shape), 6);
    geos.set(shape, g);
  }
  return g;
}

const rnd = (range: number) => (Math.random() - 0.5) * range;
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

interface Bit {
  size: number;
  vel: THREE.Vector3;
  life: number;
  gravity?: number;
  spin?: number;
  grow?: number;
  opacity?: number;
}

function spawn(fx: Effects, kind: Shape | 'ball' | 'coin', color: THREE.ColorRepresentation, at: THREE.Vector3, b: Bit) {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: b.opacity ?? 1, depthWrite: false });
  const m = new THREE.Mesh(geo(kind), mat);
  m.position.copy(at);
  m.scale.setScalar(b.size);
  m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  const s = b.spin ?? 0;
  fx.add({ obj: m, vel: b.vel, life: 0, max: b.life, grow: b.grow ?? 0, gravity: b.gravity ?? 0, spin: s ? new THREE.Vector3(rnd(s), rnd(s), 0) : undefined, fade: true });
}

const near = (at: THREE.Vector3, r: number) => new THREE.Vector3(at.x + rnd(r), at.y + rnd(r) * 0.5 + 0.02, at.z + rnd(r));

// ---------- Schweife ----------

const flutter = (shape: Shape, colors: string[], size: number) => (fx: Effects, at: THREE.Vector3) =>
  spawn(fx, shape, pick(colors), near(at, 0.14), { size: size * (0.7 + Math.random() * 0.6), vel: new THREE.Vector3(rnd(0.7), 0.35 + Math.random() * 0.4, rnd(0.7)), life: 0.9, gravity: 0.9, spin: 12 });

const RAINBOW = ['#ff5c5c', '#ffa63d', '#ffe14d', '#5ee07a', '#4dabff', '#b06bff'];
const GOLD = ['#ffd54a', '#fff3c0', '#f2b01e'];
let hue = 0;

export const TRAILS: TrailDef[] = [
  { id: 'glow', name: 'Leuchtspur', needs: 0, shape: 'dot', colors: [null], emit: (fx, at, c) => fx.trail(at.clone(), c) },
  {
    id: 'sparks', name: 'Funken', needs: 3, shape: 'dot', colors: ['#ffd166', '#ff8a1f', '#fff1b8'],
    emit: (fx, at) => {
      for (let i = 0; i < 2; i++) spawn(fx, 'ball', pick(['#ffd166', '#ff8a1f', '#fff1b8']), near(at, 0.08), { size: 0.016, vel: new THREE.Vector3(rnd(1.8), 0.6 + Math.random(), rnd(1.8)), life: 0.45, gravity: 4 });
    },
  },
  { id: 'leaves', name: 'Blätter', needs: 6, shape: 'leaf', colors: ['#d9772b', '#b5441f', '#e0a93a'], emit: flutter('leaf', ['#d9772b', '#b5441f', '#e0a93a'], 0.055) },
  {
    id: 'bubbles', name: 'Blasen', needs: 9, shape: 'ring', colors: ['#d5f4ff'],
    emit: (fx, at) => {
      const size = 0.018 + Math.random() * 0.03;
      spawn(fx, 'ball', '#c9f0ff', near(at, 0.16), { size, vel: new THREE.Vector3(rnd(0.3), 0.5 + Math.random() * 0.5, rnd(0.3)), life: 1.1, opacity: 0.6 });
    },
  },
  { id: 'snow', name: 'Schnee', needs: 12, shape: 'flake', colors: ['#ffffff', '#cfeaff'], emit: flutter('flake', ['#ffffff', '#cfeaff'], 0.04) },
  { id: 'petals', name: 'Blüten', needs: 16, shape: 'petal', colors: ['#ffb7cf', '#ff8fb3', '#fff0f5'], emit: flutter('petal', ['#ffb7cf', '#ff8fb3', '#fff0f5'], 0.045) },
  { id: 'stars', name: 'Sterne', needs: 20, shape: 'star', colors: ['#ffe27a', '#fff6cf'], emit: flutter('star', ['#ffe27a', '#fff6cf', '#ffd23f'], 0.045) },
  {
    id: 'rainbow', name: 'Regenbogen', needs: 25, shape: 'dot', colors: RAINBOW,
    emit: (fx, at) => spawn(fx, 'ball', RAINBOW[(hue = (hue + 1) % RAINBOW.length)], at, { size: 0.07, vel: new THREE.Vector3(), life: 0.6, grow: -0.09, opacity: 0.85 }),
  },
  {
    id: 'gold', name: 'Goldspur', needs: 0, balls: 81, shape: 'star', colors: GOLD,
    emit: (fx, at) => {
      spawn(fx, 'ball', '#ffc933', at, { size: 0.075, vel: new THREE.Vector3(), life: 0.75, grow: -0.09, opacity: 0.9 });
      spawn(fx, 'star', pick(GOLD), near(at, 0.16), { size: 0.03 + Math.random() * 0.025, vel: new THREE.Vector3(rnd(0.8), 0.5 + Math.random() * 0.6, rnd(0.8)), life: 1.1, gravity: 1.1, spin: 14 });
    },
  },
];

const trailOf = (id: string | undefined) => TRAILS.find((t) => t.id === id) ?? TRAILS[0];

/** Ab diesem Tempo zieht der Ball einen Schweif; besondere sieht man auch bei ruhigen Schlägen */
export const trailSpeed = (id: string | undefined) => (trailOf(id) === TRAILS[0] ? 5 : 1.2);

export const emitTrail = (fx: Effects, id: string | undefined, at: THREE.Vector3, color: THREE.Color) => trailOf(id).emit(fx, at, color);

// ---------- Einlochen ----------

function burst(fx: Effects, at: THREE.Vector3, color: string) {
  for (let i = 0; i < 26; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(1.6 + Math.random() * 0.5);
    spawn(fx, 'ball', i % 4 ? color : '#ffffff', at, { size: 0.028, vel: v, life: 0.9 + Math.random() * 0.4, gravity: 1.6 });
  }
}

export const CUP_EFFECTS: { id: string; name: string; play: (fx: Effects, at: THREE.Vector3) => void }[] = [
  { id: 'confetti', name: 'Konfetti', play: (fx, at) => fx.confetti(at) },
  {
    id: 'fireworks',
    name: 'Feuerwerk',
    play: (fx, at) => {
      const colors = [...RAINBOW].sort(() => Math.random() - 0.5);
      for (let i = 0; i < 4; i++) setTimeout(() => burst(fx, new THREE.Vector3(at.x + rnd(1.6), at.y + 1.1 + Math.random() * 0.9, at.z + rnd(1.6)), colors[i]), i * 230);
    },
  },
  {
    id: 'petals',
    name: 'Blütenregen',
    play: (fx, at) => {
      for (let i = 0; i < 70; i++) {
        const from = new THREE.Vector3(at.x + rnd(2.4), at.y + 1.2 + Math.random() * 1.4, at.z + rnd(2.4));
        spawn(fx, 'petal', pick(['#ffb7cf', '#ff8fb3', '#fff0f5']), from, { size: 0.05 + Math.random() * 0.03, vel: new THREE.Vector3(rnd(0.6), 0.1, rnd(0.6)), life: 1.8 + Math.random() * 0.8, gravity: 0.7, spin: 7 });
      }
    },
  },
  {
    id: 'coins',
    name: 'Münzen',
    play: (fx, at) => {
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.5 + Math.random() * 1.1;
        spawn(fx, 'coin', pick(['#ffd54a', '#f2b01e', '#c98a12']), at, { size: 0.055, vel: new THREE.Vector3(Math.cos(a) * r, 3 + Math.random() * 2.4, Math.sin(a) * r), life: 1.3 + Math.random() * 0.4, gravity: 7, spin: 22 });
      }
    },
  },
];

export const playCupEffect = (fx: Effects, id: string | undefined, at: THREE.Vector3) => (CUP_EFFECTS.find((c) => c.id === id) ?? CUP_EFFECTS[0]).play(fx, at);

// ---------- Bilder für die Auswahl ----------

const PX = 2;
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w * PX;
  c.height = h * PX;
  const g = c.getContext('2d')!;
  g.scale(PX, PX);
  return [c, g];
}

function draw(g: CanvasRenderingContext2D, shape: Shape, color: string, x: number, y: number, r: number, turn: number) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(r, r);
  g.beginPath();
  outline(shape).getPoints(8).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  if (shape === 'ring') {
    g.lineWidth = 0.35;
    g.strokeStyle = color;
    g.stroke();
  } else {
    g.fillStyle = color;
    g.fill();
  }
  g.restore();
}

/** Schweif von links, der Ball rollt nach rechts */
export function trailImage(t: TrailDef, ballColor: string): string {
  const [c, g] = canvas(64, 30);
  const rows = t.id === 'glow' || t.id === 'rainbow' ? 1 : 2;
  for (let i = 0; i < 6; i++)
    for (let row = 0; row < rows; row++) {
      if (row && i % 2) continue;
      g.globalAlpha = 0.3 + i * 0.13;
      const wobble = rows > 1 ? Math.sin(i * 2.3 + row * 2) * 7 : 0;
      draw(g, t.shape, t.colors[(i + row) % t.colors.length] ?? ballColor, 5 + i * 7.6, 15 + wobble, (rows > 1 ? (t.id === 'sparks' ? 1.8 : 3.6) : 2.4 + i * 0.8), i + row);
    }
  g.globalAlpha = 1;
  draw(g, 'dot', ballColor, 53, 15, 8, 0);
  return c.toDataURL();
}

export function cupImage(id: string): string {
  const [c, g] = canvas(64, 34);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.beginPath();
  g.ellipse(32, 30, 10, 2.6, 0, 0, Math.PI * 2);
  g.fill();
  if (id === 'fireworks')
    for (const [x, y, r, col] of [[20, 12, 10, '#ff5c5c'], [43, 10, 8, '#4dabff'], [33, 20, 6, '#ffe14d']] as const)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        draw(g, 'dot', col, x + Math.cos(a) * r, y + Math.sin(a) * r, 1.3, 0);
        draw(g, 'dot', col, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, 0.9, 0);
      }
  else
    for (let i = 0; i < 16; i++) {
      const x = 10 + ((i * 0.618) % 1) * 44;
      const y = 3 + (((i * 7) % 16) / 16) * 21;
      if (id === 'petals') draw(g, 'petal', ['#ffb7cf', '#ff8fb3', '#fff0f5'][i % 3], x, y, 3.2, i);
      else if (id === 'coins') i % 2 || (draw(g, 'dot', '#a8780f', x, y, 3.8, 0), draw(g, 'dot', '#ffcf3f', x, y, 2.8, 0));
      else {
        g.save();
        g.translate(x, y);
        g.rotate(i);
        g.fillStyle = ['#ffffff', '#d2433f', '#5ee07a', '#e3c47e', '#8fb9d9'][i % 5];
        g.fillRect(-1.4, -2.2, 2.8, 4.4);
        g.restore();
      }
    }
  return c.toDataURL();
}
