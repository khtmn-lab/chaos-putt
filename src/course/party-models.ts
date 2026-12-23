// 3D-Modelle der neueren Gegenstände: Drehscheibe, Flipperhebel, Rohr, Nebelmaschine.
// Gleiche Regeln wie in models.ts: Farben nur aus dem Design, y = oben, -z = vorne.
import * as THREE from 'three';
import { hammerAt } from '../hammer';
import { animate, basePlate, brass, cyl, dome, fuse, green, group, hoop, knob, mesh, oak, rbox, sign, walnut, white } from './models';

const H = Math.PI / 2;

/** Drehscheibe: speed = Umdrehung in rad/s, positiv = gegen den Uhrzeigersinn (von oben) */
export function turntableModel(radius: number, speed: number) {
  const parts: THREE.Object3D[] = [
    mesh(cyl(radius, radius, 0.03, 56), green(), 0, 0, 0, false),
    mesh(hoop(radius - 0.05, 0.02), brass(), 0, 0.015, 0, false),
    mesh(cyl(0.16, 0.16, 0.012, 28), brass(), 0, 0.02, 0, false),
  ];
  // Drei geschwungene Pfeile zeigen die Drehrichtung
  const dir = Math.sign(speed) || 1;
  for (let i = 0; i < 3; i++) {
    const a0 = (i / 3) * Math.PI * 2, r = radius * 0.62, len = 1.25;
    const start = dir > 0 ? a0 : a0 - len;
    parts.push(mesh(new THREE.RingGeometry(r - 0.07, r + 0.07, 20, 1, start, len).rotateX(-H), sign(), 0, 0.0175, 0, false));
    const tip = new THREE.Shape();
    tip.moveTo(-0.19, 0);
    tip.lineTo(0.19, 0);
    tip.lineTo(0, 0.3 * dir);
    tip.closePath();
    const end = a0 + dir * len;
    const head = mesh(new THREE.ShapeGeometry(tip).rotateX(-H), sign(), Math.cos(end) * r, 0.0175, -Math.sin(end) * r, false);
    head.rotation.y = end;
    parts.push(head);
  }
  const disc = fuse(...parts);
  disc.position.y = 0.035;
  const g = group(fuse(mesh(cyl(radius + 0.09, radius + 0.13, 0.04, 56), oak(), 0, 0.015, 0, false)), disc);
  return animate(g, (t) => {
    disc.rotation.y = (t * speed) % (Math.PI * 2);
  });
}

/** Flipperhebel: Ursprung = Mitte des Hebels, Drehpunkt liegt bei x = -length / 2 */
export function flipperArm(length: number) {
  const shape = new THREE.Shape();
  const a = 0.17, b = 0.1, l = length;
  shape.moveTo(0, a);
  shape.lineTo(l - b, b);
  shape.absarc(l - b, 0, b, H, -H, true);
  shape.lineTo(0, -a);
  shape.absarc(0, 0, a, -H, -3 * H, true);
  const blade = (h: number, y: number, m: THREE.Material) =>
    mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 14 }).rotateX(-H).translate(-l / 2, y, 0), m);
  return fuse(blade(0.24, -0.13, white()), blade(0.03, 0.11, green()), mesh(cyl(0.09, 0.09, 0.08, 20), brass(), -l / 2, 0.17, 0), mesh(cyl(0.05, 0.05, 0.02, 16), brass(), l / 2 - 0.1, 0.145, 0, false));
}

export function flipperBase() {
  return fuse(basePlate(0.62, 0.62, true), mesh(cyl(0.21, 0.22, 0.03), walnut(), 0, 0.06, 0, false));
}

let glass: THREE.MeshStandardMaterial | null = null;
/** Glasrohr entlang path (Mitte des Rohrs), Ringe an den Enden und an den Übergängen */
export function pipeModel(path: THREE.Vector3[], radius: number, rings: { at: THREE.Vector3; dir: THREE.Vector3; end: boolean }[]) {
  glass ??= new THREE.MeshStandardMaterial({ color: 0xe4f4f6, roughness: 0.1, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, 'centripetal'), 40, radius, 24, false), glass);
  const parts = rings.flatMap(({ at, dir, end }) => {
    const torus = mesh(new THREE.TorusGeometry(radius + 0.01, end ? 0.06 : 0.035, 10, 36), end ? green() : brass());
    torus.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const foot = mesh(rbox(0.34, 0.1, 0.34, 0.03), oak(), 0, -radius + 0.02, 0);
    const out = group(torus, foot);
    out.position.copy(at);
    return out;
  });
  return group(fuse(...parts), tube);
}

let puffTex: THREE.CanvasTexture | null = null;
function puffTexture() {
  if (puffTex) return puffTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  puffTex = new THREE.CanvasTexture(c);
  return puffTex;
}

/** Nebelmaschine: Kessel mit Schornstein, Schwaden ziehen im Umkreis reach langsam herum */
export function foggerModel(reach: number) {
  const g = fuse(
    basePlate(0.72, 0.9),
    mesh(rbox(0.5, 0.36, 0.7, 0.08), white(), 0, 0.24, 0),
    mesh(rbox(0.51, 0.08, 0.71, 0.02), green(), 0, 0.24, 0, false),
    mesh(cyl(0.09, 0.11, 0.3), brass(), 0, 0.55, 0.16),
    mesh(cyl(0.14, 0.09, 0.08), walnut(), 0, 0.72, 0.16),
    mesh(dome(0.12, 0.8), brass(), 0, 0.42, -0.16),
    knob(0.09, 0, 0.56, -0.16),
  );
  const puffs: { s: THREE.Sprite; r: number; a: number; size: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: 0xf1f4f5, transparent: true, depthWrite: false }));
    puffs.push({ s, r: reach * Math.sqrt((i + 0.4) / 18), a: i * 2.39996, size: 2.1 + ((i * 7) % 5) * 0.22 });
    g.add(s);
  }
  return animate(g, (t) => {
    puffs.forEach(({ s, r, a, size }, i) => {
      const w = a + t * 0.12;
      s.position.set(Math.cos(w) * r, 0.85 + 0.15 * Math.sin(t * 0.5 + i * 1.7), Math.sin(w) * r);
      s.scale.setScalar(size * (1 + 0.1 * Math.sin(t * 0.7 + i)));
      s.material.opacity = 0.62 + 0.14 * Math.sin(t * 0.6 + i * 2.1);
    });
  });
}

/** Riesenhammer: Ursprung = Stelle, auf die er schlägt, Drehpunkt des Stiels liegt arm Meter dahinter (+z) */
export function hammerModel(radius: number, arm: number, phase: number) {
  const y = 0.5, h = 0.78;
  const head = fuse(
    mesh(cyl(0.075, 0.09, arm, 20).rotateX(H), oak(), 0, 0, -arm / 2),
    mesh(cyl(0.13, 0.13, 0.12, 20).rotateX(H), brass(), 0, 0, -arm + radius + 0.02),
    mesh(cyl(radius * 0.9, radius * 0.9, h * 0.6, 40), white(), 0, 0, -arm),
    ...[-1, 1].flatMap((s) => [
      mesh(cyl(radius, radius, h * 0.2, 40), green(), 0, s * h * 0.38, -arm),
      mesh(hoop(radius * 0.93, 0.03), brass(), 0, s * h * 0.26, -arm, false),
    ]),
    knob(0.13, 0, h * 0.5, -arm),
    mesh(cyl(0.12, 0.12, 0.7, 20).rotateZ(H), brass()),
  );
  head.position.set(0, y, arm);
  // Ring auf dem Boden: hier schlägt er ein
  const mark = group(
    fuse(
      mesh(new THREE.RingGeometry(radius * 0.92, radius + 0.06, 48).rotateX(-H), sign(), 0, 0.012, 0, false),
      mesh(new THREE.RingGeometry(radius * 0.34, radius * 0.44, 40).rotateX(-H), sign(), 0, 0.012, 0, false),
    ),
  );
  const base = fuse(
    mesh(rbox(0.9, 0.1, 0.8, 0.04), oak(), 0, 0.05, arm),
    ...[-0.26, 0.26].map((x) => mesh(rbox(0.12, 0.66, 0.36, 0.05), walnut(), x, 0.4, arm)),
    mesh(rbox(0.66, 0.12, 0.42, 0.04), green(), 0, 0.14, arm),
  );
  return animate(group(base, mark, head), (t) => {
    head.rotation.x = hammerAt(t, phase).angle;
  });
}
