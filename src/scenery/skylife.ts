// Leben am Himmel: Heißluftballons, Vogelschwärme, Sternschnuppen, ein Wal über dem Riff.
// Hängt am Himmel (Backdrop) und wandert deshalb mit der Kamera mit.
import * as THREE from 'three';
import { bird, flatShape } from './animals';
import { blob, box, hash, join, mulberry, part, tube, type Geo } from './geo';
import type { Theme } from './themes';

interface Plan {
  /** Ballonfarben, ein Paar je Ballon */
  balloons?: [number, number][];
  /** Vogelschwarm: Farbe und Anzahl */
  flock?: { color: number; n: number };
  whale?: boolean;
}

const PLANS: Record<string, Plan> = {
  meadow: { balloons: [[0xd2433f, 0xfaf3e2], [0x2f7fc0, 0xf5c842], [0x2f8a56, 0xfaf3e2]], flock: { color: 0x3c4a55, n: 9 } },
  autumn: { balloons: [[0xd9722b, 0xfbe6b8], [0x8c3a2a, 0xf0b93c]], flock: { color: 0x4a3a30, n: 13 } },
  winter: { balloons: [[0xb3262b, 0xf6f1e6]], flock: { color: 0x55636f, n: 11 } },
  island: { balloons: [[0xf0b63c, 0xffffff]], flock: { color: 0xf2f6f8, n: 9 } },
  desert: { balloons: [[0x2fa0a0, 0xf6e2b8], [0xc8452f, 0xf3c065], [0x6a3f8a, 0xf0a868]], flock: { color: 0x5a3f30, n: 7 } },
  sakura: { balloons: [[0xf59dbb, 0xffffff], [0x8c6fc0, 0xffe3ec]], flock: { color: 0xffffff, n: 9 } },
  night: { flock: { color: 0x0e1430, n: 7 } },
  volcano: { flock: { color: 0x160d14, n: 15 } },
  reef: { whale: true },
};

export interface SkyLife {
  group: THREE.Group;
  /** Sternschnuppe, wird direkt nach den Sternen gezeichnet (hinter den Bergen) */
  streak: THREE.Mesh | null;
  update: (t: number) => void;
}

function balloon(a: number, b: number): Geo {
  const parts: Geo[] = [];
  const N = 12;
  // Hülle aus Streifen: Birnenform
  const profile = [[0.0, 7.4], [2.2, 7.0], [3.6, 5.8], [4.0, 4.2], [3.5, 2.4], [2.2, 0.6], [1.1, -0.7]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  for (let i = 0; i < N; i++) parts.push(part(new THREE.LatheGeometry(profile, 1, (i / N) * Math.PI * 2, (Math.PI * 2) / N), i % 2 ? a : b));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(part(tube([[x * 0.75, -0.7, z * 0.75], [x * 0.5, -2.3, z * 0.5]], 0.04, 0.04, 3), 0x5b4636));
  parts.push(part(box(1.3, 0.95, 1.3, 0, -3.2, 0), 0x8a5a33, 0xb98652));
  return join(parts);
}

const whale = (): Geo =>
  join(
    part(blob(4, 0, 0, 0, 2, 0, 0.8).scale(0.9, 1, 2.4), 0xbfe3ee, 0x2f6f9c),
    part(tube([[0, 0.2, -7], [0, 0.5, -11], [0, 0.9, -13.5]], 2.2, 0.5, 8), 0x3a7ba6),
    [-1, 1].flatMap((s) => [part(flatShape([[0, 0.8], [3.6, -1.6], [3.0, -2.4], [0, -0.8]]).scale(s, 1, 1).translate(0, 0.9, -13.6), 0x2f6f9c), part(flatShape([[0, 1], [4.8, -1.6], [4.2, -2.6], [0, -1]]).rotateZ(-0.35).scale(s, 1, 1).translate(s * 2.8, -1.2, 3.4), 0x2f6f9c)]),
  );

/** Alle so viele Sekunden eine Sternschnuppe */
const STAR_EVERY = 7;

export function skyLife(theme: Theme, seed: number): SkyLife {
  const group = new THREE.Group();
  const rand = mulberry(seed ^ 0x31f7);
  const plan = PLANS[theme.id] ?? {};
  const updates: ((t: number) => void)[] = [];
  // kein Dunst, sonst wären sie in der Ferne unsichtbar; emissive hellt die Unterseiten auf
  const mat = (emissive = 0, emissiveIntensity = 1) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, emissive, emissiveIntensity });

  if (plan.balloons) {
    const m = mat(0xffffff, 0.12);
    plan.balloons.forEach(([a, b], i) => {
      const o = new THREE.Mesh(balloon(a, b), m);
      const from = ((i + rand() * 0.6) / plan.balloons!.length) * Math.PI * 2, r = 95 + rand() * 55, y = 24 + rand() * 24, s = 0.9 + rand() * 0.35;
      o.scale.setScalar(s);
      group.add(o);
      updates.push((t) => {
        const w = from + t * 0.0035;
        o.position.set(Math.cos(w) * r, y + Math.sin(t * 0.13 + i * 2) * 3, Math.sin(w) * r);
        o.rotation.y = t * 0.03 + i;
      });
    });
  }

  if (plan.flock) {
    const { color, n } = plan.flock;
    const model = bird(color, color, color, color, color);
    const m = mat();
    const wings = [model.wing, model.wing.clone().scale(-1, 1, 1)];
    const body = new THREE.InstancedMesh(model.body, m, n);
    const pair = wings.map((g) => new THREE.InstancedMesh(g, m, n));
    for (const o of [body, ...pair]) {
      o.frustumCulled = false;
      group.add(o);
    }
    const at = new THREE.Matrix4(), wing = new THREE.Matrix4(), out = new THREE.Matrix4();
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3().setScalar(3.4);
    const FLIGHT = 75;
    updates.push((t) => {
      // zieht in Keilform quer über den Himmel, danach aus neuer Richtung
      const turn = Math.floor(t / FLIGHT), k = (t / FLIGHT - turn) * 2 - 1;
      const r = mulberry(hash(seed, turn));
      const dir = r() * Math.PI * 2, side = (r() < 0.5 ? -1 : 1) * (30 + r() * 45), high = 32 + r() * 22;
      const fx = Math.sin(dir), fz = Math.cos(dir);
      e.set(0, dir, 0);
      q.setFromEuler(e);
      for (let i = 0; i < n; i++) {
        const row = Math.ceil(i / 2), flank = i % 2 ? 1 : -1;
        const along = k * 260 - row * 3.4 + Math.sin(t * 0.7 + i) * 0.5, off = side + flank * row * 2.8;
        p.set(fx * along + fz * off, high + Math.sin(t * 0.9 + i * 1.3) * 0.6, fz * along - fx * off);
        at.compose(p, q, s);
        body.setMatrixAt(i, at);
        const flap = Math.sin(t * 7 - row * 0.6) * 0.5;
        pair.forEach((o, w) => o.setMatrixAt(i, out.multiplyMatrices(at, wing.makeRotationZ(w ? -flap : flap))));
      }
      for (const o of [body, ...pair]) o.instanceMatrix.needsUpdate = true;
    });
  }

  if (plan.whale) {
    // im Wasser verblasst alles zum Blau hin
    const o = new THREE.Mesh(whale(), mat(0x2a7fb8, 0.55));
    o.frustumCulled = false;
    group.add(o);
    const from = rand() * Math.PI * 2;
    updates.push((t) => {
      const a = from + t * 0.022;
      o.position.set(Math.cos(a) * 62, 27 + Math.sin(t * 0.11) * 4, Math.sin(a) * 62);
      o.rotation.set(Math.cos(t * 0.4) * 0.05, -a, 0);
    });
  }

  let streak: THREE.Mesh | null = null;
  if (theme.sky.stars) {
    const g = new THREE.BufferGeometry();
    // schmaler Schweif: vorne hell, hinten schwarz (= unsichtbar, weil addiert wird)
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.9, 0, 0, 0.9, 0, -52, 0, 0], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 0, 0, 0], 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const star = (streak = new THREE.Mesh(g, m));
    const basis = new THREE.Matrix4(), out = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3();
    updates.push((t) => {
      const n = Math.floor(t / STAR_EVERY), s = (t - n * STAR_EVERY) / 0.9;
      star.visible = s < 1;
      if (!star.visible) return;
      const r = mulberry(hash(seed, n, 9));
      const a = r() * Math.PI * 2, y = 0.42 + r() * 0.35, fall = r() < 0.5 ? -1 : 1;
      out.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      along.set(-Math.sin(a) * fall, -0.55, Math.cos(a) * fall).addScaledVector(out, -along.dot(out)).normalize();
      across.crossVectors(out, along);
      star.position.copy(out).multiplyScalar(360).addScaledVector(along, s * 130);
      star.quaternion.setFromRotationMatrix(basis.makeBasis(along, across, out));
      m.color.setScalar(Math.sin(Math.PI * s));
    });
  }

  return { group, streak, update: (t) => updates.forEach((f) => f(t)) };
}
