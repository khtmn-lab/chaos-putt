// Versteckte Golfbälle: in jedem Kampagnen-Loch liegt einer neben der Bahn in der Landschaft. Anklicken sammelt ihn ein.
// Der Platz steht in scenery/ball-places.ts (sonst hängt er nur von Loch und Landschaft ab), alle Spieler finden ihn also an derselben Stelle.
import * as THREE from 'three';
import { sfx } from './sound';
import { progressChanged } from './account/sync';
import type { BuiltTrack } from './course/build';
import { normalId } from './course/campaign';
import type { HoleDef } from './course/types';
import { mulberry } from './scenery/geo';

const KEY = 'cp-found';
const R = 0.17;
/** Ab dieser Entfernung (Meter) funkelt es leise */
const WARM = 7;

// ---------- Sammlung ----------

function loadAll(): Record<string, unknown> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** Nummern der Löcher, in denen der Ball schon gefunden ist. Normale und schwere Fassung teilen sich die Bälle. */
export function foundBalls(course: string): number[] {
  const list = loadAll()[normalId(course)];
  return Array.isArray(list) ? list.filter((n) => Number.isInteger(n) && n >= 0 && n < 9) : [];
}

export function saveFound(course: string, hole: number) {
  const found = new Set(foundBalls(course)).add(hole);
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadAll(), [normalId(course)]: [...found].sort((a, b) => a - b) }));
  } catch {
    // Speicher voll oder gesperrt: dann eben ohne Sammlung
  }
  progressChanged();
}

// ---------- Platz suchen ----------

interface Thing {
  x: number;
  z: number;
  r: number;
}

/** Pflanzen und Steine als Kreise, alles Große (Teiche, Gebäude) als Rechteck */
function surroundings(scenery: THREE.Object3D, terrain: THREE.Object3D) {
  const things: Thing[] = [];
  const blocks: THREE.Box3[] = [];
  const m = new THREE.Matrix4();
  scenery.updateWorldMatrix(false, true);
  scenery.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh === terrain) return;
    const inst = o as THREE.InstancedMesh;
    if (!inst.isInstancedMesh) {
      const b = new THREE.Box3().setFromObject(mesh).expandByScalar(0.4);
      // das Meer liegt überall, Wolken und Vögel sind hoch genug
      if (b.max.x - b.min.x < 60 && b.min.y < 4) blocks.push(b);
      return;
    }
    const g = inst.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    // Gras und Blumen verdecken nichts
    if (max.y - min.y < 0.45) return;
    const r = Math.max(max.x, -min.x, max.z, -min.z);
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, m);
      things.push({ x: m.elements[12], z: m.elements[14], r: r * m.getMaxScaleOnAxis() });
    }
  });
  return { things, blocks };
}

function findPlace(def: HoleDef, tracks: BuiltTrack[], scenery: THREE.Object3D, terrain: THREE.Object3D, seed: number, fixed?: [number, number]): THREE.Vector3 | null {
  const samples = tracks.flatMap((t) => t.samples.map((s) => ({ p: s.center, right: s.right, half: t.piece.width / 2 })));
  if (!samples.length) return null;
  const pieces = def.pieces.flatMap((p) => (p.type === 'box' ? [{ x: p.pos[0], z: p.pos[2], r: Math.hypot(p.size[0], p.size[2]) / 2 }] : []));
  const onTrack = (x: number, z: number, near = 1) => samples.some((o) => Math.hypot(o.p.x - x, o.p.z - z) < o.half + near) || pieces.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + near - 0.5);
  const drop = (x: number, z: number) => {
    const ground = new THREE.Raycaster(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0)).intersectObject(terrain, false)[0];
    return ground ? ground.point.add(new THREE.Vector3(0, R * 0.8, 0)) : null;
  };
  if (fixed && !onTrack(...fixed, 0.9)) return drop(...fixed);
  const { things, blocks } = surroundings(scenery, terrain);
  const rand = mulberry(seed ^ 0x601f);
  let best: { x: number; z: number; score: number } | null = null;
  for (let i = 0; i < 160; i++) {
    // nicht gleich am Abschlag
    const s = samples[Math.floor((0.15 + rand() * 0.85) * (samples.length - 1))];
    const off = (rand() < 0.5 ? -1 : 1) * (s.half + 1.3 + rand() * 4.5);
    const x = s.p.x + s.right.x * off, z = s.p.z + s.right.z * off;
    if (onTrack(x, z)) continue;
    if (blocks.some((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z)) continue;
    // Abstand zum nächsten Ding: frei liegen muss er, aber gern dicht daneben
    let gap = Infinity;
    for (const t of things) gap = Math.min(gap, Math.hypot(t.x - x, t.z - z) - t.r);
    if (gap < R) continue;
    const score = Math.abs(gap - 0.35) + rand() * 0.2;
    if (!best || score < best.score) best = { x, z, score };
  }
  return best && drop(best.x, best.z);
}

// ---------- Im Spiel ----------

export class HiddenBall {
  private group = new THREE.Group();
  private glint: THREE.Sprite;
  private onFound: (() => void) | null = null;
  /** Einsammeln läuft seit */
  private takenAt: number | null = null;
  /** Warm und kalt: nächstes und letztes leises Funkeln */
  private nextGlimmer = 0;
  private glimmerAt = -9;

  constructor(parent: THREE.Object3D) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), new THREE.MeshLambertMaterial({ color: 0xffd257, emissive: 0x7a5200 }));
    ball.castShadow = true;
    this.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: star(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.glint.position.set(0.06, R * 0.9, 0.06);
    this.group.add(ball, this.glint);
    this.group.visible = false;
    parent.add(this.group);
  }

  clear() {
    this.onFound = null;
    this.takenAt = null;
    this.group.visible = false;
  }

  hide(def: HoleDef, tracks: BuiltTrack[], scenery: THREE.Object3D, terrain: THREE.Object3D, seed: number, onFound: () => void, fixed?: [number, number]) {
    this.clear();
    const at = findPlace(def, tracks, scenery, terrain, seed, fixed);
    if (!at) return;
    this.group.position.copy(at);
    this.group.scale.setScalar(1);
    this.group.visible = true;
    this.onFound = onFound;
  }

  /** Klick: true, wenn der Ball getroffen und eingesammelt wurde. Etwas Spielraum, vor allem für Finger. */
  take(ray: THREE.Ray, t: number): boolean {
    if (!this.onFound) return false;
    const d = ray.origin.distanceTo(this.group.position);
    if (d > 45 || ray.distanceToPoint(this.group.position) > R + 0.012 * d) return false;
    const found = this.onFound;
    this.onFound = null;
    this.takenAt = t;
    found();
    return true;
  }

  /** near = eigener Ball, solange er im Spiel ist */
  update(t: number, near: THREE.Vector3 | null) {
    if (!this.group.visible) return;
    if (this.takenAt !== null) {
      const k = (t - this.takenAt) / 0.7;
      if (k >= 1) return this.clear();
      this.group.position.y += 0.03;
      this.group.scale.setScalar(1 - k * k);
      return;
    }
    this.glimmer(t, near);
    // blitzt alle paar Sekunden kurz auf, und bei jedem leisen Funkeln
    const since = Math.min(t % 3.5, Math.max(0, t - this.glimmerAt));
    const k = since / 0.6;
    this.glint.visible = k < 1;
    if (k < 1) this.glint.scale.setScalar(Math.sin(k * Math.PI) * 0.75 + 0.001);
  }

  /** Je näher der eigene Ball, desto öfter und heller klingt es */
  private glimmer(t: number, near: THREE.Vector3 | null) {
    const warm = near ? 1 - near.distanceTo(this.group.position) / WARM : 0;
    if (warm <= 0) {
      this.nextGlimmer = t + 0.6;
      return;
    }
    // Uhr springt nach einer Pause oder einem neuen Loch
    if (this.nextGlimmer > t + 5) this.nextGlimmer = t;
    if (t < this.nextGlimmer) return;
    this.nextGlimmer = t + 4.2 - warm * 3;
    this.glimmerAt = t;
    sfx.play('glimmer', 0.35 + warm * 0.65);
  }
}

function star() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.translate(32, 32);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 14);
  glow.addColorStop(0, 'rgba(255,250,220,1)');
  glow.addColorStop(1, 'rgba(255,240,180,0)');
  g.fillStyle = glow;
  g.fillRect(-32, -32, 64, 64);
  g.fillStyle = 'rgba(255,250,225,0.95)';
  g.beginPath();
  for (let i = 0; i < 8; i++) g.lineTo(Math.cos((i * Math.PI) / 4) * (i % 2 ? 4 : 31), Math.sin((i * Math.PI) / 4) * (i % 2 ? 4 : 31));
  g.fill();
  return new THREE.CanvasTexture(c);
}

/** Kleiner Ball für Karten und Listen */
export const ballIcon = (found: boolean, label: string) =>
  `<svg class="found-ball${found ? ' found' : ''}" viewBox="0 0 16 16" role="img" aria-label="${label}"><circle cx="8" cy="8" r="6.5"/><path d="M5.5 6.2h.01M8 5h.01M10.5 6.2h.01M6.7 8.3h.01M9.3 8.3h.01"/></svg>`;
