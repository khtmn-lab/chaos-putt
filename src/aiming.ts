// Alles, was beim Schlagen hilft: Zielpfeil am Boden, sichtbarer Schläger, Landepunkt unter dem fliegenden Ball.
import * as THREE from 'three';
import { clubOf } from './clubs';
import { cyl, rbox } from './course/models';

const UP = new THREE.Vector3(0, 1, 0);

/** Pfeil in Schussrichtung, der flach auf dem Boden liegt (n = Bodennormale) */
export class AimArrow {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private basis = new THREE.Matrix4();

  constructor(opacity = 0.8) {
    const geo = new THREE.ConeGeometry(0.09, 1, 12).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity }));
    this.mesh.visible = false;
  }

  show(at: THREE.Vector3, yaw: number, power: number, n: THREE.Vector3 = UP) {
    const m = this.mesh;
    m.visible = true;
    m.position.copy(at);
    const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    // Richtung in die Ebene des Bodens kippen, von oben gesehen zeigt der Pfeil weiter genau in Schussrichtung
    if (n.y > 0.3) dir.y = -(dir.x * n.x + dir.z * n.z) / n.y;
    dir.normalize();
    const back = dir.clone().negate();
    const right = new THREE.Vector3().crossVectors(UP, back).normalize();
    m.quaternion.setFromRotationMatrix(this.basis.makeBasis(right, new THREE.Vector3().crossVectors(back, right), back));
    m.scale.set(1, 1, 0.4 + power * 2.2);
    m.material.color.setHSL(0.33 - power * 0.33, 1, 0.55);
  }

  hide() {
    this.mesh.visible = false;
  }
}

/** Blasser Strich: dorthin ging der letzte Schlag, so lang wie der Pfeil bei dieser Kraft */
export class LastAim {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private last: { yaw: number; power: number } | null = null;
  private basis = new THREE.Matrix4();

  constructor() {
    const dashes = 9;
    const pos: number[] = [];
    for (let i = 0; i < dashes; i++) {
      const a = -i / dashes, b = -(i + 0.6) / dashes, w = 0.011;
      pos.push(-w, 0, a, w, 0, a, w, 0, b, -w, 0, a, w, 0, b, -w, 0, b);
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  set(yaw: number, power: number) {
    this.last = { yaw, power };
  }

  clear() {
    this.last = null;
    this.mesh.visible = false;
  }

  /** foot = Berührpunkt des Balls am Boden, n = Bodennormale */
  show(foot: THREE.Vector3, n: THREE.Vector3) {
    if (!this.last) return this.hide();
    const { yaw, power } = this.last;
    const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    if (n.y > 0.3) dir.y = -(dir.x * n.x + dir.z * n.z) / n.y;
    const back = dir.normalize().clone().negate();
    const right = new THREE.Vector3().crossVectors(n, back).normalize();
    this.mesh.quaternion.setFromRotationMatrix(this.basis.makeBasis(right, new THREE.Vector3().crossVectors(back, right), back));
    this.mesh.position.copy(foot).addScaledVector(dir, 0.14).addScaledVector(n, 0.008);
    this.mesh.scale.set(1, 1, 0.5 + power * 2.2);
    this.mesh.visible = true;
  }

  hide() {
    this.mesh.visible = false;
  }
}

/** Dauer des Durchschwungs in Sekunden */
const SWING = 0.32;

/** Putter: holt beim Aufladen aus und schwingt beim Schlag durch */
export class Club {
  readonly group = new THREE.Group();
  private arm = new THREE.Group();
  /** Kopf, Schaft, Griff, Zierstreifen */
  private mats = [0, 1, 2, 3].map(() => new THREE.MeshStandardMaterial({ transparent: true }));
  /** Je ein Kopf pro Form, sichtbar ist nur der gewählte */
  private heads: Record<string, THREE.Mesh>;
  private style = '';
  private headOpacity = 1;
  /** Winkel des Ausholens, von dem aus geschwungen wird */
  private angle = 0;
  /** Zeit seit dem Schlag, null = kein Schwung */
  private swing: number | null = null;

  constructor(ballRadius: number) {
    const [steel, shaft, grip, trim] = this.mats;
    const H = 1.05;
    // Gelenk oben am Griff, der Schläger hängt daran wie ein Pendel; der Schaft lehnt zur Seite und verdeckt den Ball nicht
    const lean = new THREE.Group();
    lean.rotation.z = -0.38;
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, to: THREE.Object3D) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.castShadow = true;
      to.add(m);
      return m;
    };
    add(cyl(0.011, 0.009, H - 0.05), shaft, H / 2, lean);
    add(cyl(0.02, 0.015, 0.26), grip, H - 0.1, lean);
    // Schlagfläche liegt bei allen Formen gleich weit vorn, der Rest baut nach hinten
    const mallet = new THREE.CylinderGeometry(0.115, 0.125, 0.06, 28, 1, false, -Math.PI / 2, Math.PI).translate(0, 0, -0.0275);
    this.heads = {
      blade: add(rbox(0.26, 0.065, 0.055, 0.015), steel, 0.035, this.arm),
      mallet: add(mallet, steel, 0.035, this.arm),
      hammer: add(rbox(0.21, 0.1, 0.09, 0.02).translate(0, 0, 0.0175), steel, 0.05, this.arm),
    };
    add(rbox(0.03, 0.012, 0.05, 0.004), trim, 0.035, this.heads.blade);
    add(rbox(0.25, 0.058, 0.012, 0.004), steel, 0, this.heads.mallet).position.z = -0.024;
    add(rbox(0.016, 0.012, 0.1, 0.004).translate(0, 0, 0.03), trim, 0.032, this.heads.mallet);
    add(rbox(0.03, 0.012, 0.08, 0.004).translate(0, 0, 0.0175), trim, 0.05, this.heads.hammer);
    this.setStyle(undefined);
    this.arm.add(lean);
    this.arm.position.y = -H;
    const pivot = new THREE.Group();
    pivot.add(this.arm);
    pivot.position.set(0, H - ballRadius + 0.01, ballRadius + 0.035);
    pivot.name = 'pivot';
    this.group.add(pivot);
    this.group.visible = false;
  }

  /** Schläger aus clubs.ts, Unbekanntes wird zum Standard */
  setStyle(id: string | undefined) {
    const def = clubOf(id);
    if (def.id === this.style) return;
    this.style = def.id;
    this.headOpacity = def.opacity ?? 1;
    this.mats.forEach((m, i) => {
      m.color.setHex(def.colors[i]);
      m.metalness = i === 2 ? 0 : def.metal;
      m.roughness = i === 2 ? 0.7 : def.rough;
      m.emissive.setHex(i === 0 && def.glow ? def.colors[0] : 0);
      m.emissiveIntensity = def.glow ?? 0;
    });
    for (const [k, head] of Object.entries(this.heads)) head.visible = k === def.head;
  }

  /** Ausholen: at = Ballmitte, power 0..1 */
  aim(at: THREE.Vector3, yaw: number, power: number) {
    this.swing = null;
    this.angle = 0.12 + power * 0.85;
    this.group.visible = true;
    this.group.position.copy(at);
    this.group.rotation.y = yaw;
    this.pose(this.angle, 1);
  }

  /** Durchschwingen und verschwinden */
  hit() {
    if (this.group.visible && this.swing === null) this.swing = 0;
  }

  /** Aufladen abgebrochen */
  hide() {
    if (this.swing === null) this.group.visible = false;
  }

  update(dt: number) {
    if (this.swing === null) return;
    this.swing += dt;
    const k = this.swing / SWING;
    if (k >= 1) {
      this.swing = null;
      this.group.visible = false;
      return;
    }
    // schnell nach vorn, dann ausklingen
    const e = 1 - (1 - k) ** 3;
    this.pose(this.angle * (1 - e * 1.8), Math.min(1, (1 - k) * 2));
  }

  private pose(angle: number, opacity: number) {
    this.group.children[0].rotation.x = -angle;
    this.mats.forEach((m, i) => (m.opacity = opacity * (i ? 1 : this.headOpacity)));
  }

  dispose() {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.mats) m.dispose();
  }
}

/** Ring am Boden unter dem fliegenden Ball: weiß über der Bahn, rot daneben */
export class LandingRing {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private ray = new THREE.Raycaster();

  constructor() {
    const geo = new THREE.RingGeometry(0.74, 1, 40).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
  }

  hide() {
    this.mesh.visible = false;
  }

  /** floors = befahrbarer Boden, heightAt = Gelände daneben */
  show(ball: THREE.Vector3, floors: THREE.Object3D[], heightAt: (x: number, z: number) => number) {
    this.ray.set(ball, new THREE.Vector3(0, -1, 0));
    const hit = this.ray.intersectObjects(floors, false)[0];
    const y = hit ? hit.point.y : heightAt(ball.x, ball.z);
    const h = ball.y - y;
    this.mesh.visible = h > 0.3;
    if (!this.mesh.visible) return;
    this.mesh.position.set(ball.x, y + 0.02, ball.z);
    const n = hit?.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : UP;
    this.mesh.quaternion.setFromUnitVectors(UP, n.y < 0 ? n.clone().negate() : n);
    // je höher der Ball, desto größer der Ring
    this.mesh.scale.setScalar(0.14 + Math.min(0.5, h * 0.045));
    this.mesh.material.color.setHex(hit ? 0xffffff : 0xe5473f);
    this.mesh.material.opacity = Math.min(0.9, (h - 0.3) * 2);
  }
}
