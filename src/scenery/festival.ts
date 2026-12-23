// Festtage nach dem Kalender: Lichterketten zu Weihnachten, Kürbisse zu Halloween, Raketen an Silvester.
import * as THREE from 'three';
import type { BuiltHole } from '../course/build';
import { glowing, type LightSpot } from '../gfx/glow';
import type { Live, World } from './animals';
import { blob, box, cyl, join, mulberry, part, type Geo } from './geo';

export type Festival = 'xmas' | 'halloween' | 'newyear' | null;
let forced: Festival | undefined;
/** Nur zum Ausprobieren (cp.festival in der Konsole); undefined = wieder nach Kalender */
export const forceFestival = (f?: Festival) => void (forced = f);

export function festival(d = new Date()): Festival {
  if (forced !== undefined) return forced;
  const m = d.getMonth() + 1, day = d.getDate();
  if ((m === 12 && day === 31) || (m === 1 && day === 1)) return 'newyear';
  if (m === 12 || (m === 1 && day <= 6)) return 'xmas';
  if ((m === 10 && day >= 24) || (m === 11 && day === 1)) return 'halloween';
  return null;
}

const BULBS = [0xff4a3a, 0xffc23a, 0x4adf6a, 0x4a9aff, 0xffe9b0];

export interface Tree {
  /** Netz des Baums in Weltkoordinaten */
  geo: THREE.BufferGeometry;
  m: THREE.Matrix4;
  /** Entfernung zur Bahn */
  d: number;
}

export function buildFestival(kind: Festival, built: BuiltHole, world: World, trees: Tree[], seed: number, start: readonly number[], chains: boolean, take: (x: number, z: number, r: number) => void): (Live & { lights: LightSpot[] }) | null {
  if (!kind) return null;
  const group = new THREE.Group();
  group.name = 'festival';
  const owned: { dispose: () => void }[] = [];
  const lights: LightSpot[] = [];
  const updates: ((t: number) => void)[] = [];
  const rand = mulberry(seed ^ 0x2412);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, shadow = false) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = shadow;
    group.add(o);
    owned.push(g);
    return o;
  };

  /** Die Kette darf nicht über eine Bahn oder am Abschlag vorbei hängen */
  const free = (a: THREE.Vector3, b: THREE.Vector3) =>
    [0.2, 0.4, 0.6, 0.8].every((k) => {
      const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      return world.clearance(x, z) > -0.25 && Math.hypot(x - start[0], z - start[2]) > 4;
    });

  if (kind !== 'halloween') {
    const bulbs: { p: THREE.Vector3; r: number }[] = [];
    const wood: Geo[] = [];
    const wire: number[] = [];
    // Pfosten entlang der Bahn, dazwischen hängt die Kette
    const H = 2.75, STEP = 3;
    for (const t of chains ? built.tracks : []) {
      const side = rand() < 0.5 ? -1 : 1;
      let last = -Infinity, before: THREE.Vector3 | null = null;
      for (const s of t.samples) {
        if (s.dist - last < STEP) continue;
        last = s.dist;
        let top: THREE.Vector3 | null = null;
        for (const off of [0.9, 1.3, 0.65]) {
          const x = s.center.x + s.right.x * side * (t.piece.width / 2 + off), z = s.center.z + s.right.z * side * (t.piece.width / 2 + off);
          // der Blick vom Abschlag bleibt frei
          if (Math.hypot(x - start[0], z - start[2]) < 5) break;
          if (world.clearance(x, z) < 0.1 || !world.free(x, z, -0.6)) continue;
          const y = world.ground(x, z), h = Math.max(H, s.center.y + 1.15 - y);
          wood.push(part(cyl(0.035, 0.05, h, x, y, z, 6), 0x4a3524, 0x7a5a3c), part(blob(0.075, x, y + h, z, 1, 0), 0xf2ead8));
          take(x, z, 0.4);
          top = new THREE.Vector3(x, y + h - 0.05, z);
          break;
        }
        if (top && before && top.distanceTo(before) < 10 && free(before, top)) {
          const n = Math.round(top.distanceTo(before) / 0.36), sag = Math.min(0.7, top.distanceTo(before) * 0.1);
          let p0 = before;
          for (let i = 1; i <= n; i++) {
            const k = i / n, p = before.clone().lerp(top, k);
            p.y -= sag * 4 * k * (1 - k);
            wire.push(p0.x, p0.y, p0.z, p.x, p.y, p.z);
            if (i < n) bulbs.push({ p: p.clone().setY(p.y - 0.06), r: 0.05 });
            p0 = p;
          }
          const mid = before.clone().lerp(top, 0.5);
          lights.push({ x: mid.x, z: mid.z, r: 2.6, color: new THREE.Color(0xffb870).multiplyScalar(0.6) });
        }
        before = top ?? before;
      }
    }
    // Bäume in der Nähe: Lichter sitzen auf der Oberfläche der Krone
    const near = trees.filter((t) => t.d < 10).sort((a, b) => a.d - b.d).slice(0, 14);
    const c = new THREE.Vector3(), n = new THREE.Vector3();
    for (const t of near) {
      const p = t.geo.attributes.position, nrm = t.geo.attributes.normal;
      if (!t.geo.boundingBox) t.geo.computeBoundingBox();
      const low = t.geo.boundingBox!.max.y * 0.3;
      for (let i = 0, k = 0; i < 160 && k < 26; i++) {
        const v = Math.floor(rand() * p.count);
        if (p.getY(v) < low || nrm.getY(v) < -0.1) continue;
        n.fromBufferAttribute(nrm, v);
        c.fromBufferAttribute(p, v).addScaledVector(n, 0.07).applyMatrix4(t.m);
        bulbs.push({ p: c.clone(), r: 0.055 });
        k++;
      }
    }
    if (wood.length) mesh(join(wood), world.single, true);
    if (wire.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
      const m = new THREE.LineBasicMaterial({ color: 0x26352c });
      group.add(new THREE.LineSegments(g, m));
      owned.push(g, m);
    }
    // drei Gruppen, die versetzt funkeln
    const ball = new THREE.IcosahedronGeometry(1, 1), m4 = new THREE.Matrix4(), col = new THREE.Color();
    owned.push(ball);
    for (let k = 0; k < 3; k++) {
      const mine = bulbs.filter((_, i) => i % 3 === k);
      if (!mine.length) continue;
      const m = glowing(new THREE.MeshBasicMaterial());
      const inst = new THREE.InstancedMesh(ball, m, mine.length);
      mine.forEach((b, i) => {
        inst.setMatrixAt(i, m4.makeScale(b.r, b.r * 1.25, b.r).setPosition(b.p));
        inst.setColorAt(i, col.setHex(BULBS[(i * 2 + k) % BULBS.length]));
      });
      inst.raycast = () => {};
      group.add(inst);
      owned.push(m, inst);
      updates.push((t) => m.color.setScalar(0.72 + 0.28 * Math.sin(t * 2.2 + k * 2.1)));
    }
  } else {
    const shell = (r: number): Geo =>
      join([0, 1, 2, 3, 4, 5, 6].map((i) => part(blob(r * 0.55, Math.cos(i * 0.898) * r * 0.5, r * 0.62, Math.sin(i * 0.898) * r * 0.5, 1, 0, 1.15), 0xb84e14, 0xf08c2e)), part(cyl(r * 0.07, r * 0.12, r * 0.42, 0, r * 1.15, 0, 5), 0x5d7a35));
    // Gesicht: Augen, Nase und gezackter Mund als leuchtende Flächen vorn auf der Schale
    const flat = (pts: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
    const curved = (g: THREE.BufferGeometry) => {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, 0.475 - p.getX(i) ** 2 * 0.62 - (p.getY(i) - 0.28) ** 2 * 0.5);
      return part(g, 0xff9a2a, 0xffd860);
    };
    const face = join(
      [-1, 1].map((s) => curved(flat([[s * 0.07, 0.33], [s * 0.22, 0.31], [s * 0.17, 0.44]]))),
      curved(flat([[-0.035, 0.25], [0.035, 0.25], [0, 0.31]])),
      [-2, -1, 0, 1].map((i) => curved(flat([[i * 0.1, 0.17 + Math.abs(i) * 0.02], [i * 0.1 + 0.1, 0.17 + Math.abs(i + 1) * 0.02], [i * 0.1 + 0.07, 0.1 + Math.abs(i + 0.5) * 0.03], [i * 0.1 + 0.03, 0.1 + Math.abs(i + 0.5) * 0.03]]))),
    );
    const bodies: Geo[] = [], faces: Geo[] = [], big = shell(0.45), small = shell(0.24);
    const m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    for (const t of built.tracks) {
      let last = -2;
      for (const s of t.samples) {
        if (s.dist - last < 4.5) continue;
        last = s.dist;
        const side = rand() < 0.5 ? -1 : 1;
        // schaut den Spielern entgegen
        const back = new THREE.Vector3(0, 1, 0).cross(s.right);
        for (const off of [1.3, 1.9, 0.95, 2.6]) {
          const x = s.center.x + s.right.x * side * (t.piece.width / 2 + off), z = s.center.z + s.right.z * side * (t.piece.width / 2 + off);
          if (world.clearance(x, z) < 0.35 || !world.free(x, z, 0.6)) continue;
          const y = world.ground(x, z), stand = Math.max(0, Math.min(0.9, s.center.y - 0.35 - y)), k = 0.95 + rand() * 0.35;
          // steht auf einer Kiste, damit das Gesicht über die Bande schaut
          bodies.push(part(box(0.72, stand, 0.72, x, y - 0.03, z, rand() * 0.4), 0x5a4028, 0x8a6a45));
          const at = m4.compose(new THREE.Vector3(x, y + stand - 0.03, z), new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(s.center.x - back.x * 4 - x, s.center.z - back.z * 4 - z) + (rand() - 0.5) * 0.4), new THREE.Vector3(k, k, k));
          bodies.push(big.clone().applyMatrix4(at));
          faces.push(face.clone().applyMatrix4(at));
          bodies.push(small.clone().translate(x + 0.62, y - 0.02, z + 0.3));
          take(x, z, 0.8);
          lights.push({ x, z, r: 2.8, color: new THREE.Color(0xff8a2a) });
          break;
        }
      }
    }
    if (bodies.length) {
      mesh(join(bodies), world.single, true).receiveShadow = true;
      const m = glowing(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      mesh(join(faces), m);
      owned.push(m);
      // Kerzenlicht flackert
      updates.push((t) => m.color.setScalar(0.85 + 0.1 * Math.sin(t * 9) + 0.08 * Math.sin(t * 23)));
    }
  }

  if (kind === 'newyear') {
    const SLOTS = 5, SPARKS = 150, N = SLOTS * (SPARKS + 1);
    const box2 = new THREE.Box2();
    for (const t of built.tracks) for (const s of t.samples) box2.expandByPoint(new THREE.Vector2(s.center.x, s.center.z));
    const mid = box2.isEmpty() ? new THREE.Vector2() : box2.getCenter(new THREE.Vector2()), reach = box2.isEmpty() ? 10 : box2.getSize(new THREE.Vector2()).length() / 2;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 4);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    const m = glowing(new THREE.PointsMaterial({ size: 1.5, map: sparkle(), vertexColors: true, transparent: true, depthWrite: false, fog: false }));
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.raycast = () => {};
    group.add(pts);
    owned.push(g, m, m.map!);
    const c = new THREE.Color();
    updates.push((t) => {
      for (let s = 0; s < SLOTS; s++) {
        const PERIOD = 5.5, f = t / PERIOD + s / SLOTS, n = Math.floor(f), age = (f - n) * PERIOD;
        const r = mulberry(seed + n * 977 + s * 131);
        const a = r() * Math.PI * 2, l = reach + 22 + r() * 28, high = 15 + r() * 14, RISE = 1.4;
        const x = mid.x + Math.cos(a) * l, z = mid.y + Math.sin(a) * l;
        const hue = r(), two = r() < 0.4 ? (hue + 0.45) % 1 : hue, wide = 8 + r() * 5, ring = r() < 0.3;
        const o = s * (SPARKS + 1);
        const set = (i: number, px: number, py: number, pz: number, h: number, light: number) => {
          pos.set([px, py, pz], (o + i) * 3);
          c.setHSL(h, 0.9, 0.6).toArray(col, (o + i) * 4);
          col[(o + i) * 4 + 3] = light;
        };
        const rise = Math.min(1, age / RISE);
        set(0, x, high * (1 - (1 - rise) ** 2), z, 0.11, age < RISE ? 1 : 0);
        const b = age - RISE, k = 1 - Math.exp(-2.6 * Math.max(0, b)), fade = b < 0 ? 0 : Math.max(0, 1 - b / 2.6) ** 1.5;
        for (let i = 0; i < SPARKS; i++) {
          // gleichmäßig auf einer Kugel verteilt, manche Raketen bilden einen Ring
          const v = ring ? Math.sin(i) * 0.12 : 1 - (2 * (i + 0.5)) / SPARKS, w = i * 2.399963, q = Math.sqrt(1 - v * v), size = wide * (i % 3 ? 1 : 0.62);
          set(i + 1, x + Math.cos(w) * q * k * size, high + v * k * size - Math.max(0, b) ** 2 * 0.7, z + Math.sin(w) * q * k * size, i % 3 ? hue : two, fade * (0.7 + 0.3 * Math.sin(b * 30 + i * 7)));
        }
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    });
  }

  const update = (t: number) => updates.forEach((f) => f(t));
  update(0);
  return { group, lights, update, dispose: () => owned.forEach((d) => d.dispose()) };
}

function sparkle() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.3, 'rgba(255,255,255,.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
