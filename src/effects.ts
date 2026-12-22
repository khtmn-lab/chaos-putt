// Kleine Grafik-Effekte: Explosion (Mine/Bombe), Raketen-Rauch, Ölspur.
import * as THREE from 'three';

interface Particle {
  obj: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  grow: number;
  gravity: number;
  spin?: THREE.Vector3;
  fade: boolean;
}

const puffGeo = new THREE.IcosahedronGeometry(1, 1);
const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
const confettiGeo = new THREE.PlaneGeometry(0.05, 0.08);
const ringGeo = new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2);
const trailGeo = new THREE.SphereGeometry(1, 10, 8);
const discGeo = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);

export class Effects {
  group = new THREE.Group();
  private parts: Particle[] = [];
  private decals: { obj: THREE.Mesh; life: number }[] = [];

  private add(p: Particle) {
    this.parts.push(p);
    this.group.add(p.obj);
  }

  /** Explosion mit Feuerball, Druckwelle, Trümmern und Rauch */
  explode(pos: THREE.Vector3, scale = 1) {
    const fire = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 1, depthWrite: false }));
    fire.position.copy(pos);
    fire.scale.setScalar(0.3 * scale);
    this.add({ obj: fire, vel: new THREE.Vector3(0, 1, 0), life: 0, max: 0.5, grow: 6 * scale, gravity: 0, fade: true });
    const core = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 1, depthWrite: false }));
    core.position.copy(pos);
    core.scale.setScalar(0.2 * scale);
    this.add({ obj: core, vel: new THREE.Vector3(), life: 0, max: 0.25, grow: 5 * scale, gravity: 0, fade: true });
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.position.copy(pos).add(new THREE.Vector3(0, 0.05, 0));
    ring.scale.setScalar(0.2);
    this.add({ obj: ring, vel: new THREE.Vector3(), life: 0, max: 0.6, grow: 9 * scale, gravity: 0, fade: true });
    const colors = [0x5a6b3c, 0x2b2d42, 0xffc857, 0xef6f6c];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(cubeGeo, new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6 }));
      m.position.copy(pos);
      m.scale.setScalar((0.06 + Math.random() * 0.1) * scale);
      m.castShadow = true;
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 5;
      this.add({
        obj: m,
        vel: new THREE.Vector3(Math.cos(a) * sp, 4 + Math.random() * 6, Math.sin(a) * sp).multiplyScalar(scale),
        life: 0,
        max: 1.6,
        grow: 0,
        gravity: 12,
        spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        fade: false,
      });
    }
    for (let i = 0; i < 10; i++) this.smoke(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8)), 0.4 * scale, 1.8);
  }

  /** Rauchwölkchen (z.B. hinter dem fliegenden Ball) */
  smoke(pos: THREE.Vector3, size = 0.15, life = 1.2, color = 0xd9d9d9) {
    const m = new THREE.Mesh(puffGeo, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, flatShading: true }));
    m.position.copy(pos);
    m.scale.setScalar(size);
    this.add({ obj: m, vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6), life: 0, max: life, grow: size * 1.5, gravity: 0, fade: true });
  }

  /** Konfetti beim Einlochen */
  confetti(pos: THREE.Vector3) {
    const cols = [0xffffff, 0xd2433f, 0x2f7d4f, 0xc9a45c, 0x8fb9d9, 0xf6f3ea];
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(confettiGeo, new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide, transparent: true }));
      m.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const r = 0.8 + Math.random() * 1.6;
      this.add({
        obj: m,
        vel: new THREE.Vector3(Math.cos(a) * r, 3 + Math.random() * 3, Math.sin(a) * r),
        life: 0,
        max: 1.8 + Math.random() * 0.8,
        grow: 0,
        gravity: 5,
        spin: new THREE.Vector3(Math.random() * 14, Math.random() * 14, 0),
        fade: true,
      });
    }
  }

  /** Staubwolke (Landung, kräftiger Schlag) */
  dust(pos: THREE.Vector3, amount = 1) {
    const n = Math.round(6 * amount);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(puffGeo, new THREE.MeshLambertMaterial({ color: 0xe8dcc0, transparent: true, opacity: 0.7, depthWrite: false, flatShading: true }));
      m.position.copy(pos);
      m.scale.setScalar(0.04);
      const a = (i / n) * Math.PI * 2;
      this.add({ obj: m, vel: new THREE.Vector3(Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9), life: 0, max: 0.5, grow: 0.25, gravity: 0, fade: true });
    }
  }

  /** Grasschnipsel und Ring beim Schlag */
  hit(pos: THREE.Vector3, dir: THREE.Vector3, power: number) {
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
    ring.position.copy(pos);
    ring.scale.setScalar(0.1);
    this.add({ obj: ring, vel: new THREE.Vector3(), life: 0, max: 0.35, grow: 1.2 + power * 1.5, gravity: 0, fade: true });
    for (let i = 0; i < 4 + power * 8; i++) {
      const m = new THREE.Mesh(cubeGeo, new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0x5bb872 : 0x86b95c, transparent: true }));
      m.position.copy(pos);
      m.scale.set(0.015, 0.04, 0.015);
      this.add({
        obj: m,
        vel: new THREE.Vector3(-dir.x * (0.3 + Math.random()) + (Math.random() - 0.5), 1 + Math.random() * 1.5, -dir.z * (0.3 + Math.random()) + (Math.random() - 0.5)),
        life: 0,
        max: 0.6,
        grow: 0,
        gravity: 6,
        spin: new THREE.Vector3(10, 6, 0),
        fade: true,
      });
    }
  }

  /** Leuchtspur hinter schnellen Bällen */
  trail(pos: THREE.Vector3, color: THREE.Color) {
    const m = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false }));
    m.position.copy(pos);
    m.scale.setScalar(0.07);
    this.add({ obj: m, vel: new THREE.Vector3(), life: 0, max: 0.3, grow: -0.2, gravity: 0, fade: true });
  }

  /** Funke/Flamme hinter dem Ball */
  flame(pos: THREE.Vector3) {
    const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0xff7b00 : 0xffd166, transparent: true, opacity: 1, depthWrite: false }));
    m.position.copy(pos);
    m.scale.setScalar(0.1);
    this.add({ obj: m, vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, -2, (Math.random() - 0.5) * 0.8), life: 0, max: 0.35, grow: 0.3, gravity: 0, fade: true });
  }

  /** Öltropfen auf dem Boden (verblasst langsam) */
  oil(pos: THREE.Vector3, up: THREE.Vector3) {
    const m = new THREE.Mesh(discGeo, new THREE.MeshStandardMaterial({ color: 0x1d1c26, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    m.position.copy(pos).addScaledVector(up, 0.01);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    m.scale.set(0.09 + Math.random() * 0.05, 1, 0.09 + Math.random() * 0.05);
    this.group.add(m);
    this.decals.push({ obj: m, life: 6 });
    if (this.decals.length > 160) this.removeDecal(0);
  }

  private removeDecal(i: number) {
    const d = this.decals[i];
    this.group.remove(d.obj);
    (d.obj.material as THREE.Material).dispose();
    this.decals.splice(i, 1);
  }

  clear() {
    for (const p of this.parts) {
      this.group.remove(p.obj);
      (p.obj.material as THREE.Material).dispose();
    }
    this.parts = [];
    while (this.decals.length) this.removeDecal(0);
  }

  update(dt: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) {
        this.group.remove(p.obj);
        (p.obj.material as THREE.Material).dispose();
        this.parts.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.obj.position.addScaledVector(p.vel, dt);
      if (p.grow) p.obj.scale.addScalar(p.grow * dt).max(new THREE.Vector3(0.001, 0.001, 0.001));
      if (p.spin) {
        p.obj.rotation.x += p.spin.x * dt;
        p.obj.rotation.y += p.spin.y * dt;
      }
      if (p.fade) (p.obj.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) this.removeDecal(i);
      else if (d.life < 1.5) (d.obj.material as THREE.MeshStandardMaterial).opacity = 0.85 * (d.life / 1.5);
    }
  }
}
