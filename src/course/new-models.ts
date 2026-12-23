// 3D-Modelle für Boxhandschuh, Rasensprenger, Falsches Loch und den Deckel auf dem Loch.
// Gleiche Regeln wie in models.ts: Farben nur aus dem Design, y = oben, -z = vorne.
import * as THREE from 'three';
import { gloveOut, GLOVE_REACH, type Punch } from '../glove';
import { jetAngle, SPRAY_R } from '../sprinkler';
import { animate, basePlate, brass, cyl, dome, fuse, green, group, hoop, knob, mesh, oak, rbox, sign, walnut, white } from './models';

const H = Math.PI / 2;

/** Boxhandschuh in einer Kiste, schnellt nach vorne heraus. Ursprung = Vorderkante der Kiste */
export function gloveModel(punch: Punch) {
  const y = 0.3;
  const box = fuse(
    mesh(rbox(0.72, 0.06, 0.62, 0.025), oak(), 0, 0.03, 0.3),
    mesh(rbox(0.62, 0.52, 0.5, 0.06), white(), 0, y, 0.3),
    mesh(rbox(0.64, 0.09, 0.52, 0.03), green(), 0, y + 0.2, 0.3, false),
    mesh(hoop(0.2, 0.03).rotateX(H), brass(), 0, y, 0.045, false),
    mesh(cyl(0.18, 0.18, 0.02, 28).rotateX(H), walnut(), 0, y, 0.05, false),
    knob(0.08, 0, 0.62, 0.3),
  );
  const glove = fuse(
    mesh(new THREE.SphereGeometry(0.19, 24, 18).scale(1, 0.92, 1.05), green(), 0, 0, -0.16),
    mesh(new THREE.SphereGeometry(0.085, 16, 12).scale(0.8, 0.8, 1.5), green(), 0.16, 0.05, -0.1),
    mesh(cyl(0.12, 0.13, 0.12, 24).rotateX(H), white(), 0, 0, 0.02),
    mesh(hoop(0.125, 0.018).rotateX(H), brass(), 0, 0, 0.075, false),
  );
  // Feder zwischen Kiste und Handschuh: 1 m lang gebaut, wird beim Ausfahren gestreckt
  const coil = Array.from({ length: 73 }, (_, i) => new THREE.Vector3(Math.cos((i / 72) * 18 * Math.PI) * 0.075, Math.sin((i / 72) * 18 * Math.PI) * 0.075, -i / 72));
  const spring = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 144, 0.014, 6), brass());
  // Pfeil vor der Kiste zeigt, wohin er schlägt
  const tip = new THREE.Shape();
  tip.moveTo(-0.16, 0);
  tip.lineTo(0.16, 0);
  tip.lineTo(0, 0.24);
  tip.closePath();
  const arrow = mesh(new THREE.ShapeGeometry(tip).rotateX(-H), sign(), 0, 0.012, -0.5, false);
  return animate(group(box, arrow, spring, glove), (t) => {
    const out = gloveOut(t - punch.at) * (GLOVE_REACH - 0.35);
    glove.position.set(0, y, -out);
    spring.position.set(0, y, 0.05);
    spring.scale.z = out + 0.05;
  });
}

const water = new THREE.MeshStandardMaterial({ color: 0xbfe9ff, emissive: 0x5fb8e8, emissiveIntensity: 0.35, roughness: 0.15, transparent: true, opacity: 0.8 });
const DROPS = 56;

/** Rasensprenger: Kopf dreht sich, der Strahl reicht bis zum Ring am Boden */
export function sprinklerModel(phase: number) {
  const top = 0.42;
  const base = fuse(
    basePlate(0.62, 0.62, true),
    mesh(cyl(0.15, 0.2, 0.26, 28), white(), 0, 0.18, 0),
    mesh(hoop(0.16, 0.025), green(), 0, 0.24, 0, false),
    mesh(new THREE.RingGeometry(SPRAY_R - 0.05, SPRAY_R, 72).rotateX(-H), sign(), 0, 0.012, 0, false),
  );
  const head = group(
    fuse(
      mesh(dome(0.13, 0.9), green(), 0, 0.3, 0),
      mesh(cyl(0.035, 0.05, 0.34, 16).rotateX(-H + 0.45), brass(), 0, top, -0.12),
      mesh(cyl(0.055, 0.055, 0.05, 16).rotateX(-H + 0.45), brass(), 0, top + 0.07, -0.27, false),
    ),
  );
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 6), water, DROPS);
  drops.frustumCulled = false;
  head.add(drops);
  const m = new THREE.Matrix4();
  return animate(group(base, head), (t) => {
    head.rotation.y = jetAngle(t, phase);
    for (let i = 0; i < DROPS; i++) {
      const k = (i / DROPS + t * 1.7) % 1;
      const d = 0.3 + k * (SPRAY_R - 0.35);
      // Bogen aus der Düse, vorne fächert der Strahl auf
      const y = (top + 0.08) * (1 - k * k) + 0.75 * k * (1 - k);
      const s = 0.6 + k * 0.9;
      m.makeScale(s, s, s).setPosition(Math.sin(i * 7.3) * 0.3 * k * k, Math.max(0.03, y + Math.cos(i * 4.1) * 0.05 * k), -d);
      drops.setMatrixAt(i, m);
    }
    drops.instanceMatrix.needsUpdate = true;
  });
}

const dark = new THREE.MeshBasicMaterial({ color: 0x111111, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
const rim = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });

/** Falsches Loch: sieht von Weitem aus wie das echte. flag = dieselbe Fahne wie am Loch */
export function fakeHoleModel(radius: number, flag: THREE.Object3D) {
  return group(
    mesh(new THREE.CircleGeometry(radius, 32).rotateX(-H), dark, 0, 0.006, 0, false),
    mesh(new THREE.RingGeometry(radius - 0.004, radius + 0.025, 40).rotateX(-H), rim, 0, 0.007, 0, false),
    flag,
  );
}

/** Deckel auf dem Loch, bündig mit dem Grün */
export function lidModel(radius: number) {
  return fuse(
    mesh(cyl(radius + 0.02, radius + 0.02, 0.012, 40), white(), 0, 0.004, 0, false),
    mesh(new THREE.RingGeometry(radius * 0.78, radius * 0.94, 40).rotateX(-H), green(), 0, 0.012, 0, false),
    ...[0.25, 0.75].map((a) => mesh(new THREE.PlaneGeometry(radius * 1.35, 0.045).rotateX(-H).rotateY(a * Math.PI), green(), 0, 0.012, 0, false)),
  );
}
