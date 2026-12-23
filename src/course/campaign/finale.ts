// Großes Finale: Loch 9 führt mitten durch das Wahrzeichen der Landschaft.
// Aus dem Modell wird zur Laufzeit ein Torbogen herausgeschnitten, dahinter liegt ein echter Tunnel.
// Lokale Koordinaten: Ursprung = Bahnmitte auf Fahrbahnhöhe, x = rechts, y = oben, +z = Richtung Abschlag.
import * as THREE from 'three';
import { GROUND_Y } from '../build';
import { glowing } from '../../gfx/glow';
import { itemQuat } from '../items';
import { spinnerArm, spinnerBase, wreckerBall } from '../models';
import { blob, box, cyl, join, part, type Geo } from '../../scenery/geo';
import { landmark, type LandmarkKind } from '../../scenery/landmarks';
import type { MoverPiece, Piece, Quat, Vec3 } from '../types';

export type FinaleKind = 'windmill' | 'barn' | 'cabin' | 'lighthouse' | 'mesa' | 'pagoda' | 'giantTree' | 'volcano' | 'shipwreck';

interface Finale {
  /** Modell in lokalen Koordinaten */
  model: () => { body: Geo; glow?: Geo };
  /** Länge des Tunnels und Breite des Bauwerks auf Fahrbahnhöhe */
  length: number;
  width: number;
  /** Farben des Torbogens */
  arch: [number, number];
  /** Hindernis: Windmühlenflügel, Schiebetor, Pendel vor dem Eingang oder Drehmühle davor */
  guard: 'sails' | 'gate' | 'pendulum' | 'mill';
}

/** Halbe Breite und Höhe der Öffnung: gerade Seiten bis ARCH_Y, darüber ein Halbkreis */
const OPEN = 1;
const ARCH_Y = 0.75;
const TOP = ARCH_Y + OPEN;
/** So hoch reicht die Kollision des Bauwerks */
const SOLID = 4.5;
const FRAME = 0.28;

/** Vorhandenes Wahrzeichen der Landschaft vergrößert auf das Gelände stellen, deep = Sockel bis hinunter zum Gelände */
function scaled(kind: LandmarkKind, sx: number, sy: number, sz: number, lift = 0, base?: [w: number, d: number, color: number]) {
  const whole = landmark(kind), lm = whole.core ?? whole;
  const fit = (g: Geo) => g.clone().scale(sx, sy, sz).translate(0, GROUND_Y + lift, 0);
  const body = fit(lm.body);
  return { body: base ? join(body, part(box(base[0], lift + 0.4, base[1], 0, GROUND_Y - 0.1, 0), base[2])) : body, glow: lm.glow && fit(lm.glow) };
}

function giantTree() {
  const bark = 0x2f2a3c, barkTop = 0x6a5668;
  const caps: [number, number, number, number][] = [[2.9, 0.5, 1.9, 0.5], [-2.8, 1.5, -1, 0.42], [2.6, 2.6, -1.3, 0.38], [-2.2, 3, 1.5, 0.34]];
  return {
    body: join(
      part(new THREE.CylinderGeometry(1.7, 3, 6.6, 11, 4).translate(0, GROUND_Y + 3.2, 0), bark, barkTop),
      Array.from({ length: 7 }, (_, i) => part(blob(0.9, Math.cos(i * 0.9 + 0.4) * 2.9, GROUND_Y + 0.2, Math.sin(i * 0.9 + 0.4) * 2.9, 1, 0.2, 0.9), bark, 0x4b3f52)),
      ([[0, 6.6, 0, 3], [2.4, 6, 0.6, 2.1], [-2.4, 6.2, -0.4, 2.2], [0.4, 6.1, 2.3, 2], [-0.3, 6.3, -2.4, 2], [0.5, 8.4, 0, 2.1]] as const).map(([x, y, z, r], i) => part(blob(r, x, y, z, 1, 0.14, 0.78), i % 2 ? 0x3a3470 : 0x243f6b, i % 2 ? 0x7a68b0 : 0x4f7fa5)),
      caps.map(([x, y, z, r]) => part(cyl(r * 0.25, r * 0.35, r * 0.9, x, y - r * 0.8, z), 0xd8e6da)),
    ),
    glow: join(
      caps.map(([x, y, z, r]) => part(new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1).translate(x, y, z), 0x1aa7a0, 0x9ffbe8)),
      [[-1.1, 3.2], [1.1, 3.4]].map(([x, y]) => part(cyl(0.33, 0.33, 0.1, 0, 0, 0, 12).rotateX(Math.PI / 2).translate(x, y, 1.98), 0xffc466, 0xffe2a0)),
    ),
  };
}

const FINALES: Record<FinaleKind, Finale> = {
  windmill: { model: () => scaled('windmill', 1.55, 1.05, 1.6), length: 4.7, width: 4.7, arch: [0x8b9190, 0xb9bebb], guard: 'sails' },
  barn: { model: () => scaled('barn', 1.4, 1.35, 1.25), length: 5.8, width: 5.6, arch: [0xe9e2d2, 0xf6f1e4], guard: 'gate' },
  cabin: { model: () => scaled('cabin', 1.55, 1.45, 1.45), length: 4.8, width: 6, arch: [0x6d4526, 0x9a6638], guard: 'pendulum' },
  lighthouse: { model: () => scaled('lighthouse', 2.1, 1.35, 2.1, 0.1), length: 5.4, width: 5.6, arch: [0x857d70, 0xcfc6b4], guard: 'mill' },
  mesa: { model: () => scaled('mesa', 0.95, 0.95, 0.95), length: 6.8, width: 7, arch: [0x74502f, 0xb98a5e], guard: 'gate' },
  pagoda: { model: () => scaled('pagoda', 1.85, 1.5, 1.85, 0.9, [7.2, 7.2, 0x868d8b]), length: 5, width: 5.2, arch: [0xb93426, 0xd8492f], guard: 'gate' },
  giantTree: { model: giantTree, length: 5, width: 5, arch: [0x4b3f52, 0x7a6678], guard: 'pendulum' },
  volcano: { model: () => scaled('volcano', 0.85, 0.95, 0.85), length: 7, width: 7, arch: [0x37343c, 0x5d5862], guard: 'pendulum' },
  shipwreck: { model: () => scaled('shipwreck', 1.5, 2.2, 1.7), length: 4.6, width: 9.6, arch: [0x5c4230, 0xa57d55], guard: 'pendulum' },
};

/** Platz vor dem Bauwerk, den das Hindernis braucht */
const FRONT = 0.55;
const HINGE = 3.4;

function movers(f: Finale, visuals: boolean): MoverPiece[] {
  const z = f.length / 2 + FRONT;
  const show = (o: () => THREE.Object3D) => (visuals ? { visual: o() } : {});
  const base = { type: 'mover' as const, offset: [0, 0, 0] as Vec3, amp: 0 };
  if (f.guard === 'sails') {
    // zwei gekreuzte Balken drehen sich um eine Achse längs der Bahn, die Spitzen streichen knapp über den Boden
    const axis: Quat = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const span = (HINGE - 0.05) * 2;
    return [0, 1].map((i) => ({ ...base, motion: 'spin', pos: [0, HINGE, z], quat: axis, size: [span, 0.14, 0.5], freq: 0.075, phase: (i * Math.PI) / 2, ...show(() => sail(span)) }));
  }
  if (f.guard === 'gate') return [{ ...base, motion: 'slide', pos: [0, 0.45, z - 0.2], size: [1.15, 0.8, 0.2], amp: OPEN - 0.45, freq: 0.24, ...show(door) }];
  if (f.guard === 'pendulum') {
    const r = 0.36, chain = HINGE - r - 0.06;
    return [{ ...base, motion: 'swing', shape: 'sphere', pos: [0, HINGE, z], size: [r, r, r], offset: [0, -chain, 0], amp: 0.42, freq: 0.32, ...show(() => wreckerBall(r, chain)) }];
  }
  return [{ ...base, motion: 'spin', pos: [0, 0.17, z + 0.95], size: [3, 0.26, 0.16], freq: 0.22, ...show(() => spinnerArm(3)) }];
}

function sail(span: number) {
  const g = new THREE.Group();
  const frame = part(box(span, 0.1, 0.12), 0x7d5a38, 0xa97c50);
  const cloth = [-1, 1].map((s) => join(part(box(span * 0.36, 0.04, 0.5, (s * span) / 3.3, 0.03, 0), 0xf6f1e4), [-0.12, 0, 0.12].map((k) => part(box(0.05, 0.08, 0.52, (s * span) / 3.3 + k * span, 0.01, 0), 0xa97c50))));
  const m = new THREE.Mesh(join(frame, cloth), new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.position.y = -0.05;
  m.castShadow = true;
  g.add(m);
  return g;
}

function door() {
  const m = new THREE.Mesh(
    join(
      part(box(1.15, 0.8, 0.12, 0, -0.4, 0), 0x6d4526, 0x9a6638),
      [-0.3, 0.3].map((y) => part(box(1.17, 0.1, 0.2, 0, y - 0.05, 0), 0xeadfc8)),
      part(new THREE.BoxGeometry(0.1, 0.95, 0.18).rotateZ(1.05), 0xeadfc8),
    ),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  m.castShadow = true;
  return m;
}

/** Alles aus den lokalen Koordinaten an seine Stelle auf der Bahn setzen */
function placer(pos: Vec3, heading: number) {
  const q = itemQuat([0, 1, 0], heading);
  const move = (p: Vec3): Vec3 => new THREE.Vector3(...p).applyQuaternion(q).add(new THREE.Vector3(...pos)).toArray() as Vec3;
  const turn = (r: Quat = [0, 0, 0, 1]): Quat => q.clone().multiply(new THREE.Quaternion(...r)).toArray() as Quat;
  return { q, move, turn };
}

/** Kollision: zwei Seiten, Sturz über dem Tor und Flügelmauern bis zur Bande. W = Breite der Bahn */
export function finalePieces(kind: FinaleKind, pos: Vec3, heading: number, W: number): Piece[] {
  const f = FINALES[kind];
  const { move, turn } = placer(pos, heading);
  const solid = (x: number, y: number, w: number, h: number, d = f.length, z = 0): Piece => ({ type: 'box', role: 'wall', pos: move([x, y + h / 2, z]), size: [w, h, d], quat: turn(), visual: null });
  const side = f.width / 2 - OPEN;
  const out: Piece[] = [-1, 1].map((s) => solid(s * (OPEN + side / 2), -0.3, side, SOLID + 0.3));
  out.push(solid(0, TOP, f.width, SOLID - TOP));
  // schmaler als die Bahn: Lücke zwischen Bauwerk und Bande schließen
  const gap = W / 2 - f.width / 2;
  if (gap > 0.02) for (const s of [-1, 1]) for (const z of [-1, 1]) out.push({ ...(solid(s * (f.width / 2 + gap / 2), -0.05, gap, 0.55, 0.25, z * (f.length / 2 - 0.2)) as Extract<Piece, { type: 'box' }>), visual: undefined });
  return out;
}

/** Grafik und bewegte Teile, erst beim Aufbau der Bahn erzeugt (Farben der Landschaft) */
export function finaleFixtures(kind: FinaleKind, pos: Vec3, heading: number): Piece[] {
  const f = FINALES[kind];
  const { q, move, turn } = placer(pos, heading);
  const { body, glow } = f.model();
  const group = new THREE.Group();
  group.position.set(...pos);
  group.quaternion.copy(q);
  const mats = [cut(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), cut(glowing(new THREE.MeshBasicMaterial({ vertexColors: true }))), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })];
  const add = (g: Geo, m: THREE.Material, shadow = true) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = shadow;
    group.add(o);
  };
  add(body, mats[0]);
  if (glow) add(glow, mats[1], false);
  add(arch(f), mats[2]);
  // Steht das Bauwerk zwischen Kamera und Ball, wird es durchsichtig
  const reach = new THREE.Box3(new THREE.Vector3(-f.width / 2 - 0.6, -1, -f.length / 2 - 0.4), new THREE.Vector3(f.width / 2 + 0.6, 11, f.length / 2 + 0.4));
  const ray = new THREE.Ray(), a = new THREE.Vector3(), b = new THREE.Vector3(), hit = new THREE.Vector3();
  const inv = q.clone().invert();
  let shown = 1;
  // für den Hall: Ball ist im Tunnel
  group.userData.inside = (ball: THREE.Vector3) => {
    b.copy(ball).sub(group.position).applyQuaternion(inv);
    return Math.abs(b.x) < OPEN && Math.abs(b.z) < f.length / 2 && b.y > -0.5 && b.y < TOP;
  };
  group.userData.fade = (ball: THREE.Vector3, camera: THREE.Vector3, dt: number) => {
    a.copy(camera).sub(group.position).applyQuaternion(inv);
    b.copy(ball).sub(group.position).applyQuaternion(inv);
    ray.origin.copy(a);
    ray.direction.copy(b).sub(a).normalize();
    const blocked = reach.containsPoint(a) || (!!ray.intersectBox(reach, hit) && hit.distanceTo(a) < b.distanceTo(a));
    const want = blocked ? 0.16 : 1;
    if (shown === want) return;
    shown = Math.abs(want - shown) < 0.02 ? want : shown + (want - shown) * Math.min(1, dt * 9);
    for (const m of mats) {
      if (m.transparent !== shown < 1) {
        m.transparent = shown < 1;
        m.depthWrite = shown === 1;
        m.needsUpdate = true;
      }
      m.opacity = shown;
    }
  };
  const out: Piece[] = [{ type: 'deco', visual: group }, ...movers(f, true).map((m): Piece => ({ ...m, pos: move(m.pos), quat: turn(m.quat) }))];
  if (f.guard === 'mill') {
    const base = spinnerBase();
    base.position.set(...move([0, 0, f.length / 2 + FRONT + 0.95]));
    out.push({ type: 'deco', visual: base });
  }
  return out;
}

/** Torrahmen, der durch das ganze Bauwerk reicht und so den Tunnel auskleidet */
function arch(f: Finale): Geo {
  const line = (r: number, path: THREE.Path) => {
    path.moveTo(-r, -0.02);
    path.lineTo(-r, ARCH_Y);
    path.absarc(0, ARCH_Y, r, Math.PI, 0, true);
    path.lineTo(r, -0.02);
  };
  const shape = new THREE.Shape();
  line(OPEN + FRAME, shape);
  shape.lineTo(OPEN, -0.02);
  shape.lineTo(OPEN, ARCH_Y);
  shape.absarc(0, ARCH_Y, OPEN, 0, Math.PI, false);
  shape.lineTo(-OPEN, -0.02);
  shape.closePath();
  const depth = f.length + 0.3;
  return part(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -depth / 2), ...f.arch);
}

/** Alles innerhalb des Torbogens nicht zeichnen */
function cut<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = `varying vec3 vCut;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = position;');
    const [w, h] = [OPEN + 0.05, ARCH_Y].map((v) => v.toFixed(3));
    s.fragmentShader = `varying vec3 vCut;\n${s.fragmentShader}`.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>\nif (abs(vCut.x) < ${w} && (vCut.y < ${h} || length(vCut.xy - vec2(0.0, ${h})) < ${w})) discard;`,
    );
  };
  m.customProgramCacheKey = () => 'finale';
  return m;
}
