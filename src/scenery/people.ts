// Publikum am Grün: kleine Figuren auf Holztribünen. Sie schauen dem Ball nach und jubeln.
import * as THREE from 'three';
import type { CrowdMood } from '../crowd';
import type { Live, World } from './animals';
import { blob, box, cone, cyl, join, mulberry, part, tube, type Geo } from './geo';
import { lit } from './kit';

type Hat = 'straw' | 'beanie' | 'cowboy' | 'flower' | 'wizard' | 'miner' | 'diver';
const LOOK: Record<string, { hat: Hat; shirts: number[]; wood: [number, number]; flags: number[] }> = {
  meadow: { hat: 'straw', shirts: [0xd2433f, 0x2f7d4f, 0x3f79c0, 0xf0b63c, 0xffffff], wood: [0x8a5a33, 0xc79a68], flags: [0xd2433f, 0xffffff, 0x2f7d4f] },
  autumn: { hat: 'beanie', shirts: [0xb5421e, 0xc9791c, 0x5f6b3a, 0x7a3b2a, 0xe3c07a], wood: [0x6b452c, 0xa06f43], flags: [0xe07a28, 0xf7c548, 0x9a2f22] },
  winter: { hat: 'beanie', shirts: [0xb3262b, 0x2d5f8a, 0x2f7d4f, 0xf0f4f6, 0x7a4f9a], wood: [0x6f4a32, 0x9a6d4a], flags: [0xb3262b, 0xffffff, 0x2f7d4f] },
  island: { hat: 'straw', shirts: [0x2fb3c4, 0xf08a5a, 0xffd23f, 0xe85d8a, 0xffffff], wood: [0x9a7448, 0xd8b684], flags: [0x2fb3c4, 0xffd23f, 0xe85d8a] },
  desert: { hat: 'cowboy', shirts: [0xa8412c, 0x3c6a8c, 0xe3c07a, 0x7a4a2a, 0xf2ede1], wood: [0x7c4c2c, 0xb87c4c], flags: [0xa8412c, 0xe3c07a, 0x2f7f80] },
  sakura: { hat: 'flower', shirts: [0xf59dbb, 0x6f8fd0, 0xffffff, 0xb890e0, 0x8fc47a], wood: [0x6e2f28, 0xb0483c], flags: [0xf59dbb, 0xffffff, 0xd9749c] },
  night: { hat: 'wizard', shirts: [0x5b4aa8, 0x2f8a94, 0x8a4a9c, 0x3f62b0, 0x4a9a78], wood: [0x3a3550, 0x5f5880], flags: [0x7df0e0, 0xb8a0ff, 0xd9ff8a] },
  volcano: { hat: 'miner', shirts: [0xc9502a, 0x5a5560, 0xe0a030, 0x8a3a30, 0xd8d0c8], wood: [0x3a2f33, 0x6b5550], flags: [0xff7a24, 0xffc04a, 0xa83020] },
  reef: { hat: 'diver', shirts: [0x2f6f9c, 0xe0783a, 0xf5c842, 0x3f9d8a, 0xc05a9a], wood: [0x5a7a78, 0x9ab8ac], flags: [0xffd23f, 0xe85d8a, 0xffffff] },
};
const SKIN = [0xf6d3b4, 0xe8b78f, 0xc98c60, 0x9a6440, 0x6d4329];

/** Hut in Weiß bzw. festen Farben, sitzt auf einem Kopf mit Mittelpunkt y = 0 und Radius 0.13 */
function hat(kind: Hat): Geo {
  switch (kind) {
    case 'straw':
      return join(part(cyl(0.22, 0.23, 0.02, 0, 0.06, 0, 12), 0xe6c67c), part(cyl(0.1, 0.13, 0.1, 0, 0.07, 0, 10), 0xf0d592), part(cyl(0.132, 0.134, 0.03, 0, 0.075, 0, 10), 0xc2453a));
    case 'cowboy':
      return join(part(cyl(0.23, 0.2, 0.025, 0, 0.06, 0, 12).scale(1, 1, 1.15), 0x6b4527), part(cyl(0.09, 0.13, 0.14, 0, 0.07, 0, 10), 0x8a5a33), part(cyl(0.132, 0.134, 0.025, 0, 0.08, 0, 10), 0xe8cf9c));
    case 'beanie':
      return join(part(new THREE.SphereGeometry(0.142, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.03, 0), 0xffffff), part(cyl(0.15, 0.15, 0.045, 0, 0.015, 0, 10), 0xf2ede1), part(blob(0.071, 0, 0.19, 0, 0, 0).scale(0.7, 1, 0.7), 0xffffff));
    case 'flower':
      return join([0, 1, 2, 3, 4, 5, 6].map((i) => part(blob(0.04, Math.cos(i * 0.9) * 0.125, 0.07, Math.sin(i * 0.9) * 0.125, 0, 0), i % 2 ? 0xffffff : 0xf58fb4)), part(cyl(0.128, 0.132, 0.02, 0, 0.045, 0, 10), 0x5f9a4a), part(blob(0.125, 0, 0.04, -0.03, 1, 0), 0x3a2a26));
    case 'wizard':
      return join(part(cyl(0.21, 0.22, 0.02, 0, 0.06, 0, 12), 0x3b2f78), part(cone(0.135, 0.36, 0, 0.07, 0, 10), 0x4b3d94, 0x7a68d0), part(cyl(0.13, 0.136, 0.03, 0, 0.075, 0, 10), 0xffd35c));
    case 'miner':
      return join(part(new THREE.SphereGeometry(0.146, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.02, 0), 0xf0b030), part(cyl(0.17, 0.17, 0.02, 0, 0.01, 0, 12), 0xd89420), part(blob(0.045, 0, 0.09, 0.13, 0, 0), 0xfff6cf));
    case 'diver':
      return join(part(new THREE.TorusGeometry(0.145, 0.025, 6, 14).translate(0, 0, 0.0), 0xd0a24a), part(new THREE.TorusGeometry(0.09, 0.022, 6, 12).translate(0, 0.0, 0.115), 0x2b3a44), part(cyl(0.018, 0.018, 0.24, 0.15, 0, 0.02, 5), 0xf0783a), part(blob(0.07, 0, 0.12, -0.03, 0, 0).scale(1.5, 0.7, 1.3), 0x2b3a44));
  }
}

export interface Look {
  shirt: number;
  trousers: number;
  hat: Hat;
  /** Farbe für Mützen (sonst wie im Hut-Modell) */
  hatColor?: number;
  skin?: number;
  arms?: 'down' | 'wide';
  beard?: number;
  /** Kleid oder Kimono statt Hose */
  gown?: boolean;
}

/** Körper ohne Beine, Hüfte bei y = 0 */
export function torso({ shirt, trousers, arms = 'down', skin = SKIN[0], gown }: Look): Geo {
  return join(
    part(cyl(0.085, 0.145, 0.34, 0, -0.04, 0, 9), lit(shirt, 0.82), shirt),
    part(blob(0.09, 0, 0.29, 0, 1, 0, 0.6), shirt),
    part(cyl(0.142, 0.147, 0.04, 0, 0.02, 0, 9), lit(trousers, 0.7)),
    gown ? part(cyl(0.13, 0.19, 0.24, 0, -0.22, 0, 9), lit(shirt, 0.8), shirt) : [],
    [-1, 1].map((s) => (arms === 'wide' ? part(tube([[s * 0.09, 0.27, 0], [s * 0.24, 0.24, 0.04], [s * 0.38, 0.28, 0.02]], 0.042, 0.035, 6), shirt) : part(tube([[s * 0.11, 0.28, 0], [s * 0.18, 0.13, 0.01], [s * 0.18, 0.02, 0.07]], 0.042, 0.035, 6), shirt))),
    [-1, 1].map((s) => part(blob(0.071, 0, 0, 0, 1, 0).scale(0.62, 0.62, 0.62).translate(s * (arms === 'wide' ? 0.41 : 0.18), arms === 'wide' ? 0.29 : 0, arms === 'wide' ? 0.02 : 0.09), skin)),
  );
}

/** Kopf mit Hut, Hals bei y = 0 */
export function headOf({ skin = SKIN[0], hat: kind, hatColor, beard }: Look): Geo {
  const h = hat(kind);
  if (hatColor !== undefined) {
    const c = h.attributes.color as THREE.BufferAttribute, k = new THREE.Color(hatColor);
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * k.r, c.getY(i) * k.g, c.getZ(i) * k.b);
  }
  return join(
    part(blob(0.13, 0, 0.13, 0, 1, 0), skin),
    [-1, 1].map((s) => part(blob(0.017, s * 0.048, 0.145, 0.118, 0, 0), 0x1b1a18)),
    part(blob(0.024, 0, 0.115, 0.13, 0, 0), lit(skin, 0.9)),
    beard !== undefined ? part(blob(0.11, 0, 0.05, 0.05, 1, 0.15, 1.2), beard, lit(beard, 1.15)) : [],
    h.translate(0, 0.13, 0),
  );
}

/** Ganze Figur aus einem Stück, steht auf y = 0 */
export const figure = (o: Look): Geo => join([-1, 1].map((s) => part(cyl(0.055, 0.05, 0.26, s * 0.065, 0, 0, 7), o.trousers)), torso(o).translate(0, 0.27, 0), headOf(o).translate(0, 0.6, 0));

const W = 2.5, DEPTH = 1.1, ROWS = 2;

/** Tribüne: zwei Stufen auf Pfosten, Geländer hinten mit Wimpeln. Vorderkante bei z = +DEPTH/2, Boden bei -legs. */
function stand(legs: number, [dark, light]: [number, number], flags: number[]): Geo {
  const parts: Geo[] = [];
  for (let r = 0; r < ROWS; r++) {
    const z = DEPTH / 2 - (r + 0.5) * (DEPTH / ROWS), y = r * 0.28;
    parts.push(part(box(W, 0.07, DEPTH / ROWS - 0.02, 0, y - 0.07, z), light), part(box(W, 0.21, 0.04, 0, y - 0.28, z + DEPTH / ROWS / 2 - 0.03), dark, light));
  }
  for (const x of [-W / 2 + 0.06, 0, W / 2 - 0.06]) {
    parts.push(part(box(0.09, legs, 0.09, x, -legs, DEPTH / 2 - 0.08), dark), part(box(0.09, legs + 1.15, 0.09, x, -legs, -DEPTH / 2 + 0.02), dark, light));
  }
  if (legs > 0.7) for (const s of [-1, 1]) parts.push(part(new THREE.BoxGeometry(Math.hypot(W / 2, legs - 0.3), 0.06, 0.04).rotateZ(s * Math.atan2(legs - 0.3, W / 2)).translate((s * W) / 4, -legs / 2 - 0.05, DEPTH / 2 - 0.02), dark));
  parts.push(part(box(W, 0.05, 0.05, 0, 0.95, -DEPTH / 2 + 0.02), light));
  for (let i = 0; i < 11; i++) {
    const x = -W / 2 + ((i + 0.5) * W) / 11;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x - 0.09, 0.95, 0, x + 0.09, 0.95, 0, x, 0.75, 0], 3));
    parts.push(part(g.translate(0, 0, -DEPTH / 2 + 0.06), flags[i % flags.length]));
  }
  return join(parts);
}

interface Person {
  x: number;
  y: number;
  z: number;
  size: number;
  /** eigener Takt, damit nicht alle gleichzeitig hüpfen */
  beat: number;
}

/** Wie lange eine Reaktion dauert (Sekunden) */
const MOOD_TIME: Record<CrowdMood, number> = { cheer: 3.6, clap: 2.2, ooh: 1.4 };

export interface People extends Live {
  /** Ball, dem die Figuren nachschauen */
  watch: (ball: THREE.Vector3) => void;
  react: (mood: CrowdMood) => void;
}

/** Tribünen in der Nähe des Lochs aufstellen. */
export function buildPeople(themeId: string, seed: number, cup: [number, number, number], start: [number, number, number], world: World): People {
  const look = LOOK[themeId] ?? LOOK.meadow;
  const rand = mulberry(seed ^ 0x9e0b);
  const group = new THREE.Group();
  const owned: { dispose: () => void }[] = [];
  const people: Person[] = [];
  const back = Math.atan2(cup[2] - start[2], cup[0] - start[0]);
  const used: [number, number][] = [];

  // Kandidaten rund ums Loch, am liebsten schräg dahinter; dicht an der Bahn
  const spots: { x: number; z: number; cost: number }[] = [];
  for (let i = 0; i < 28; i++) {
    const off = ((i - 13.5) / 14) * Math.PI;
    for (let r = 1.6; r < 9; r += 0.35) {
      const x = cup[0] + Math.cos(back + off) * r, z = cup[2] + Math.sin(back + off) * r;
      if (world.clearance(x, z) < 1.05 || !world.free(x, z, 1.3)) continue;
      // zwischen Spieler und Loch stünden sie im Weg
      if (Math.abs(off) < 2.4) spots.push({ x, z, cost: r + Math.abs(Math.abs(off) - 0.9) * 1.6 + rand() * 0.4 });
      break;
    }
  }
  spots.sort((a, b) => a.cost - b.cost);
  for (const s of spots) {
    if (used.length >= 2) break;
    if (used.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 3.4)) continue;
    const yaw = Math.atan2(cup[0] - s.x, cup[2] - s.z);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const at = (lx: number, lz: number): [number, number] => [s.x + lx * cos + lz * sin, s.z - lx * sin + lz * cos];
    // Ecken dürfen nicht in die Bahn ragen
    if (![[-1, 1], [1, 1], [-1, -1], [1, -1]].every(([a, b]) => world.clearance(...at((a * W) / 2, (b * DEPTH) / 2)) > 0.1)) continue;
    used.push([s.x, s.z]);
    world.reserve(s.x, s.z, 1.9);
    const ground = world.ground(s.x, s.z);
    // erste Reihe etwas unter der Höhe des Grüns: gute Sicht, aber nicht im Bild
    const floor = Math.max(ground + 0.3, cup[1] - 0.12);
    const geo = stand(floor - ground + 0.1, look.wood, look.flags);
    const mesh = new THREE.Mesh(geo, world.single);
    mesh.position.set(s.x, floor, s.z);
    mesh.rotation.y = yaw;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    owned.push(geo);
    for (let r = 0; r < ROWS; r++)
      for (let k = 0; k < 4; k++) {
        if (rand() < 0.12) continue;
        const [x, z] = at(((k + 0.5) / 4 - 0.5) * (W - 0.2) + (rand() - 0.5) * 0.12 + (r ? 0.12 : -0.12), DEPTH / 2 - (r + 0.5) * (DEPTH / ROWS));
        people.push({ x, y: floor + r * 0.28, z, size: 0.85 + rand() * 0.3, beat: rand() });
      }
  }

  const n = people.length;
  const none: People = { group, update: () => {}, watch: () => {}, react: () => {}, dispose: () => owned.forEach((o) => o.dispose()) };
  if (!n) return none;

  const tint = (list: number[]) => people.map(() => new THREE.Color(list[Math.floor(rand() * list.length)]));
  const shirts = tint(look.shirts), skins = tint(SKIN), hats = look.hat === 'beanie' ? tint(look.shirts) : people.map(() => new THREE.Color(1, 1, 1)), trousers = tint([0x2f3a4a, 0x4a3b30, 0x5a6270, 0x353030]);
  const add = (geo: Geo, colors: THREE.Color[], count = n) => {
    const m = new THREE.InstancedMesh(geo, world.material, count);
    for (let i = 0; i < count; i++) m.setColorAt(i, colors[i % n]);
    m.castShadow = true;
    m.frustumCulled = false;
    group.add(m);
    owned.push(m, geo);
    return m;
  };
  const legs = add(part(cyl(0.1, 0.09, 0.24, 0, 0, 0, 8), 0xffffff), trousers);
  const body = add(part(join(part(cyl(0.085, 0.145, 0.34, 0, 0.2, 0, 9), 0xffffff), part(blob(0.09, 0, 0.53, 0, 1, 0, 0.6), 0xffffff)), 0xd8d8d8, 0xffffff), shirts);
  const head = add(join(part(blob(0.13, 0, 0, 0, 1, 0), 0xffffff), [-1, 1].map((s) => part(blob(0.017, s * 0.048, 0.015, 0.118, 0, 0), 0x1b1a18))), skins);
  const cap = add(hat(look.hat), hats);
  const arms = add(join(part(cyl(0.035, 0.04, 0.2, 0, -0.2, 0, 6), 0xffffff), part(blob(0.045, 0, -0.23, 0, 0, 0), 0xf2d8c4)), shirts, n * 2);

  let mood: CrowdMood | null = null;
  let since = 0, clock = 0;
  const ball = new THREE.Vector3(...cup);
  const root = new THREE.Matrix4(), part4 = new THREE.Matrix4(), out = new THREE.Matrix4();
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

  const update = (t: number) => {
    clock = t;
    if (mood && (t - since > MOOD_TIME[mood] || t < since)) mood = null;
    people.forEach((o, i) => {
      const left = mood ? MOOD_TIME[mood] - (t - since) : 0;
      // weich hinein und hinaus
      const k = mood ? Math.min(1, (t - since) / 0.2, left / 0.4) : 0;
      const wave = t * (8.5 + o.beat * 2.5) + o.beat * 6;
      const jump = mood === 'cheer' ? Math.abs(Math.sin(wave * 0.75)) * 0.22 * k : 0;
      const lean = mood === 'ooh' ? 0.3 * k : 0;
      const yaw = Math.atan2(ball.x - o.x, ball.z - o.z);
      root.compose(p.set(o.x, o.y + jump, o.z), q.setFromEuler(e.set(lean, yaw, Math.sin(t * 1.1 + o.beat * 9) * 0.03, 'YXZ')), s.setScalar(o.size));
      legs.setMatrixAt(i, root);
      body.setMatrixAt(i, root);
      const nod = mood === 'ooh' ? 0.25 * k : Math.sin(t * 0.9 + o.beat * 20) * 0.06;
      part4.compose(p.set(0, 0.7, 0), q.setFromEuler(e.set(nod, 0, 0, 'XYZ')), one);
      out.multiplyMatrices(root, part4);
      head.setMatrixAt(i, out);
      cap.setMatrixAt(i, out);
      for (const a of [0, 1]) {
        const side = a ? 1 : -1;
        let x = -0.05, y = 0, z = side * 0.16;
        if (mood === 'cheer') {
          x = -0.2 * k;
          z = side * (0.16 + (2.45 + Math.sin(wave) * 0.3) * k);
        } else if (mood === 'clap') {
          x = -1.35 * k;
          y = -side * (0.28 + Math.abs(Math.sin(wave * 1.2)) * 0.35) * k;
        } else if (mood === 'ooh') {
          // Hände an den Kopf
          x = -2.5 * k;
          y = -side * 0.35 * k;
        }
        part4.compose(p.set(side * 0.12, 0.52, 0), q.setFromEuler(e.set(x, y, z, 'YXZ')), one);
        arms.setMatrixAt(i + a * n, out.multiplyMatrices(root, part4));
      }
    });
    for (const m of [legs, body, head, cap, arms]) m.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return {
    group,
    update,
    watch: (b) => void ball.copy(b),
    react: (m) => {
      mood = m;
      since = clock;
    },
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}
