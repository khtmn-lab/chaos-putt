import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { HoleDef, SurfaceId } from './course';
import { buildHole, CUP_DEPTH, CUP_R, type SurfaceMaterials } from './course/build';
import { SURFACES, type Surface } from './course/surfaces';

const BALL_R = 0.12;
const MAX_SPEED = 14;
const STOP_SPEED = 0.09;
export const MAX_STROKES = 10;

export interface GameEvents {
  onStroke: (strokes: number) => void;
  onSunk: (strokes: number) => void;
  onBallMove: (pos: [number, number, number]) => void;
  onPower: (power: number) => void;
}

interface Ghost {
  mesh: THREE.Mesh;
  target: THREE.Vector3;
}

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });

  private holeGroup = new THREE.Group();
  private holeBodies: CANNON.Body[] = [];
  private spinners: { body: CANNON.Body; mesh: THREE.Object3D }[] = [];
  private surfaceOf = new Map<CANNON.Body, Surface>();
  private bouncy = new Set<CANNON.Body>();
  private realCup = false;
  private sun: THREE.DirectionalLight;
  private surfaceMats: SurfaceMaterials;

  private ball: CANNON.Body;
  private ballMesh: THREE.Mesh;
  private aimArrow: THREE.Mesh;
  private ghosts = new Map<string, Ghost>();

  private hole: HoleDef | null = null;
  private cup = new THREE.Vector3();
  private lastRest = new CANNON.Vec3();
  private strokes = 0;
  private sunk = false;
  private sinkAnim = 0;
  private moving = false;
  private slowTime = 0;

  private menuMode = false;
  private spectateId: string | null = null;
  private menuAngle = 0;
  private menuCenter = new THREE.Vector3();
  /** Blickrichtung der Kamera */
  private yaw = 0;
  private pitch = 0.5;
  /** Schussrichtung (nur beim Aufladen unabhängig von der Kamera) */
  private aimYaw = 0;
  private drag: 'none' | 'look' | 'charge' = 'none';
  private dragPointer = -1;
  paused = false;
  private camDist = 3.2;
  private charging = false;
  private power = 0;
  private pointerStart = { x: 0, y: 0, yaw: 0, pitch: 0 };
  private keys = new Set<string>();
  private lastSend = 0;
  private clock = new THREE.Clock();

  constructor(
    private container: HTMLElement,
    ballColor: string,
    private ev: GameEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x8fd3ff);
    this.scene.fog = new THREE.Fog(0x8fd3ff, 25, 70);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x447744, 1.3));
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 2.2));
    sun.position.set(6, 12, 4);
    this.scene.add(sun.target);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = 14;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
    this.scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(80, 48),
      new THREE.MeshLambertMaterial({ color: 0x5aa85a }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.5;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.scene.add(this.holeGroup);

    // Physik
    this.world.allowSleep = false;
    (this.world.solver as CANNON.GSSolver).iterations = 12;
    const ballMat = new CANNON.Material('ball');
    // Für jeden Untergrund ein eigenes Material mit Reibung und Abprall gegenüber dem Ball
    this.surfaceMats = {} as SurfaceMaterials;
    for (const [id, surf] of Object.entries(SURFACES) as [SurfaceId, Surface][]) {
      const m = new CANNON.Material(id);
      this.surfaceMats[id] = m;
      this.world.addContactMaterial(new CANNON.ContactMaterial(ballMat, m, { friction: surf.friction, restitution: surf.restitution }));
    }

    this.ball = new CANNON.Body({
      mass: 0.05,
      shape: new CANNON.Sphere(BALL_R),
      material: ballMat,
      linearDamping: 0.04,
      angularDamping: 0.5,
    });
    this.world.addBody(this.ball);

    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 24, 16),
      new THREE.MeshStandardMaterial({ color: ballColor, roughness: 0.35 }),
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    const arrowGeo = new THREE.ConeGeometry(0.09, 1, 12);
    arrowGeo.rotateX(-Math.PI / 2);
    arrowGeo.translate(0, 0, -0.5);
    this.aimArrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    this.scene.add(this.aimArrow);

    this.bindInput();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }


  // ---------- Bahn laden ----------

  /** Loch beenden, ohne eingelocht zu haben (z.B. Zeit abgelaufen) */
  forceFinish() {
    this.cancelCharge();
    this.sunk = true;
    this.moving = false;
    this.ball.velocity.setZero();
    this.ballMesh.visible = false;
    this.aimArrow.visible = false;
  }

  /** Kamera folgt dem Ball eines Mitspielers (null = eigener Ball) */
  spectate(id: string | null) {
    this.spectateId = id;
  }

  setBallColor(color: string) {
    (this.ballMesh.material as THREE.MeshStandardMaterial).color.set(color);
  }

  /** Bahn als langsam umkreiste Kulisse hinter dem Menü zeigen */
  showcase(def: HoleDef) {
    this.loadHole(def);
    this.menuMode = true;
    this.ballMesh.visible = false;
    this.aimArrow.visible = false;
    this.menuCenter.set((def.start[0] + def.cup[0]) / 2, 0, (def.start[2] + def.cup[2]) / 2);
    this.ball.position.set(0, -50, 0);
  }

  loadHole(def: HoleDef) {
    this.menuMode = false;
    this.hole = def;
    for (const b of this.holeBodies) this.world.removeBody(b);
    this.holeBodies = [];
    this.spinners = [];
    this.holeGroup.clear();

    const built = buildHole(def, this.surfaceMats);
    for (const b of built.bodies) this.world.addBody(b);
    this.holeBodies = built.bodies;
    this.spinners = built.spinners;
    this.surfaceOf = built.surfaceOf;
    this.bouncy = built.bouncy;
    this.realCup = built.realCup;
    this.holeGroup.add(built.group);
    this.cup.set(...def.cup);

    // Ball auf den Start
    this.strokes = 0;
    this.sunk = false;
    this.sinkAnim = 0;
    this.spectateId = null;
    this.ballMesh.visible = true;
    this.placeBall(new CANNON.Vec3(def.start[0], def.start[1] + BALL_R + 0.01, def.start[2]));
    const dx = def.cup[0] - def.start[0];
    const dz = def.cup[2] - def.start[2];
    this.yaw = def.startYaw ?? Math.atan2(-dx, -dz);
    this.aimYaw = this.yaw;
    this.cancelCharge();
    for (const g of this.ghosts.values()) g.mesh.visible = false;
  }

  private placeBall(p: CANNON.Vec3) {
    this.ball.position.copy(p);
    this.ball.velocity.setZero();
    this.ball.angularVelocity.setZero();
    this.lastRest.copy(p);
    this.moving = false;
  }

  // ---------- Mitspieler ----------

  setGhost(id: string, color: string, pos: [number, number, number] | null) {
    let g = this.ghosts.get(id);
    if (!g) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(BALL_R, 20, 14),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4, transparent: true, opacity: 0.75 }),
      );
      mesh.castShadow = true;
      this.scene.add(mesh);
      g = { mesh, target: new THREE.Vector3() };
      this.ghosts.set(id, g);
    }
    if (!pos) {
      g.mesh.visible = false;
      return;
    }
    if (!g.mesh.visible) g.mesh.position.set(...pos);
    g.mesh.visible = true;
    g.target.set(...pos);
  }

  removeGhost(id: string) {
    const g = this.ghosts.get(id);
    if (g) {
      this.scene.remove(g.mesh);
      this.ghosts.delete(id);
    }
  }

  // ---------- Eingabe ----------

  private canShoot() {
    return !!this.hole && !this.menuMode && !this.moving && !this.sunk;
  }

  /** Aufladen abbrechen. Gibt true zurück, wenn gerade aufgeladen wurde. */
  cancelCharge(): boolean {
    const was = this.drag === 'charge';
    if (was) this.drag = 'none';
    this.power = 0;
    this.ev.onPower(0);
    return was;
  }

  /** Bildschirmposition des Balls (für Touch: Ball antippen = aufladen) */
  private ballOnScreen(): { x: number; y: number } {
    const v = this.ballMesh.position.clone().project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  private bindInput() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (this.paused || this.menuMode) return;
      // Während des Aufladens bricht ein Rechtsklick den Schuss ab
      if (this.drag === 'charge') {
        if (e.button === 2) this.cancelCharge();
        return;
      }
      if (this.drag !== 'none') return;

      let mode: 'look' | 'charge' | null = null;
      if (e.pointerType === 'touch') {
        const b = this.ballOnScreen();
        mode = Math.hypot(e.clientX - b.x, e.clientY - b.y) < 90 && this.canShoot() ? 'charge' : 'look';
      } else if (e.button === 2) mode = 'look';
      else if (e.button === 0 && this.canShoot()) mode = 'charge';
      if (!mode) return;

      el.setPointerCapture(e.pointerId);
      this.dragPointer = e.pointerId;
      this.drag = mode;
      this.pointerStart = { x: e.clientX, y: e.clientY, yaw: mode === 'charge' ? this.yaw : this.yaw, pitch: this.pitch };
      if (mode === 'charge') {
        this.aimYaw = this.yaw;
        this.power = 0;
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.dragPointer || this.drag === 'none') return;
      // Rechte Taste zusätzlich gedrückt (Akkord-Klick) → Aufladen abbrechen
      if (this.drag === 'charge' && e.pointerType === 'mouse' && e.buttons & 2) {
        this.cancelCharge();
        return;
      }
      const dx = e.clientX - this.pointerStart.x;
      const dy = e.clientY - this.pointerStart.y;
      if (this.drag === 'look') {
        this.yaw = this.pointerStart.yaw - dx * 0.006;
        this.pitch = Math.max(0.12, Math.min(1.35, this.pointerStart.pitch + dy * 0.005));
      } else {
        // Nur die Schussrichtung dreht sich, die Kamera bleibt stehen
        this.aimYaw = this.pointerStart.yaw - dx * 0.004;
        this.power = Math.max(0, Math.min(1, dy / 170));
        this.ev.onPower(this.power);
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.dragPointer) return;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      this.dragPointer = -1;
      if (this.drag === 'charge' && this.power > 0.03 && this.canShoot()) this.shoot(this.power);
      this.drag = 'none';
      this.power = 0;
      this.ev.onPower(0);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      this.camDist = Math.max(1.5, Math.min(9, this.camDist + e.deltaY * 0.003));
    });
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private shoot(power: number) {
    // Leichter Ball: schon wenig Kraft bringt ihn gut ins Rollen
    const speed = (power * 8 + power * power * MAX_SPEED * 0.55) * 0.8;
    const dir = new THREE.Vector3(-Math.sin(this.aimYaw), 0, -Math.cos(this.aimYaw));
    // Kamera schaut nach dem Schlag in Schussrichtung
    this.yaw = this.aimYaw;
    this.ball.velocity.set(dir.x * speed, 0, dir.z * speed);
    // Ball startet direkt rollend (statt rutschend), so geht keine Energie durchs Anrutschen verloren
    this.ball.angularVelocity.set((dir.z * speed) / BALL_R, 0, (-dir.x * speed) / BALL_R);
    this.lastRest.copy(this.ball.position);
    this.moving = true;
    this.slowTime = 0;
    this.strokes++;
    this.ev.onStroke(this.strokes);
  }

  // ---------- Spielschleife ----------

  private tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (!this.paused) {
      const turn = (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0) - (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0);
      if (this.drag === 'charge') this.aimYaw += turn * dt * 1.2;
      else this.yaw += turn * dt * 1.8;
    }
    if (this.drag !== 'charge') this.aimYaw = this.yaw;

    if (this.menuMode) {
      this.menuAngle += dt * 0.12;
      for (const s of this.spinners) s.body.quaternion.setFromEuler(0, (this.menuAngle * 10) % (Math.PI * 2), 0);
      const c = this.menuCenter;
      this.camera.position.set(c.x + Math.sin(this.menuAngle) * 15, 8, c.z + Math.cos(this.menuAngle) * 15);
      this.camera.lookAt(c.x, 0, c.z);
      for (const s of this.spinners) {
        s.mesh.position.copy(s.body.position as unknown as THREE.Vector3);
        s.mesh.quaternion.copy(s.body.quaternion as unknown as THREE.Quaternion);
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.hole && !this.sunk) {
      const before = this.ball.velocity.clone();
      this.world.step(1 / 120, dt, 8);
      this.applyBounce(before);
      this.updateBall(dt);
    } else if (this.sunk) {
      this.sinkAnim = Math.min(1, this.sinkAnim + dt * 3);
      this.ballMesh.position.lerp(new THREE.Vector3(this.cup.x, this.cup.y - CUP_DEPTH + BALL_R, this.cup.z), this.sinkAnim);
    }

    for (const s of this.spinners) {
      s.mesh.position.copy(s.body.position as unknown as THREE.Vector3);
      s.mesh.quaternion.copy(s.body.quaternion as unknown as THREE.Quaternion);
    }
    for (const g of this.ghosts.values()) g.mesh.position.lerp(g.target, Math.min(1, dt * 12));

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private updateBall(dt: number) {
    const p = this.ball.position;
    const v = this.ball.velocity;
    this.ballMesh.position.set(p.x, p.y, p.z);
    this.ballMesh.quaternion.set(this.ball.quaternion.x, this.ball.quaternion.y, this.ball.quaternion.z, this.ball.quaternion.w);

    // Ins Aus gefallen → zurück zur letzten Ruheposition (+1 Strafschlag)
    if (p.y < -1) {
      this.placeBall(this.lastRest.clone());
      this.strokes++;
      this.ev.onStroke(this.strokes);
      return;
    }

    // Im Loch? Mit echtem Loch muss der Ball wirklich hineinfallen.
    const dx = p.x - this.cup.x;
    const dz = p.z - this.cup.z;
    const dist = Math.hypot(dx, dz);
    const horiz = Math.hypot(v.x, v.z);
    const inCup = this.realCup
      ? dist < CUP_R && p.y < this.cup.y - BALL_R * 0.4
      : dist < CUP_R - BALL_R * 0.3 && Math.abs(p.y - (this.cup.y + BALL_R)) < 0.2 && horiz < 5;
    if (inCup) {
      this.sunk = true;
      this.moving = false;
      this.aimArrow.visible = false;
      this.ev.onSunk(this.strokes);
      return;
    }
    // Ganz leichter Sog am Lochrand, damit knappe, langsame Putts fallen
    if (dist < CUP_R * 1.3 && dist > 0.001 && horiz < 1.2 && Math.abs(p.y - this.cup.y - BALL_R) < 0.05) {
      v.x -= (dx / dist) * dt * 1.5;
      v.z -= (dz / dist) * dt * 1.5;
    }

    // Untergrund unter dem Ball bestimmt den Rollwiderstand (in der Luft: keiner)
    const ground = this.groundSurface();
    const speed = v.length();
    if (ground && this.moving && speed > 0.001) {
      const k = Math.max(0, speed - ground.rollDecel * dt) / speed;
      v.x *= k;
      v.z *= k;
      if (v.y > 0) v.y *= k;
    }
    // Auf dem Boden rollt der Ball immer sauber (kein Rutschen). So behält er nach Banden
    // seinen Schwung, statt dass alter Drall ihn abbremst.
    if (ground) this.ball.angularVelocity.set(v.z / BALL_R, 0, -v.x / BALL_R);

    // Liegt der Ball still und wird wieder bewegt (Hang, Mühle), zählt er wieder als rollend
    if (!this.moving && speed > 0.4) {
      this.moving = true;
      this.slowTime = 0;
      this.cancelCharge();
    }

    if (this.moving) {
      this.slowTime = speed < STOP_SPEED ? this.slowTime + dt : 0;
      if (this.slowTime > 0.35) {
        v.setZero();
        this.ball.angularVelocity.setZero();
        this.moving = false;
        this.lastRest.copy(p);
        const max = this.hole?.maxStrokes ?? MAX_STROKES;
        if (this.strokes >= max) {
          this.sunk = true;
          this.ev.onSunk(max);
        }
      }
    }

    const now = performance.now();
    if (now - this.lastSend > 80) {
      this.lastSend = now;
      this.ev.onBallMove([+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]);
    }

    // Zielpfeil
    const showArrow = this.canShoot();
    this.aimArrow.visible = showArrow;
    if (showArrow) {
      this.aimArrow.position.set(p.x, p.y, p.z);
      this.aimArrow.rotation.set(0, this.aimYaw, 0);
      const len = 0.4 + this.power * 2.2;
      this.aimArrow.scale.set(1, 1, len);
      (this.aimArrow.material as THREE.MeshBasicMaterial).color.setHSL(0.33 - this.power * 0.33, 1, 0.55);
    }
  }

  /**
   * Abprall an Banden selbst berechnen: Die Physik-Engine schluckt bei so leichten Bällen
   * viel Energie. Hier wird die Geschwindigkeit sauber an der Bande gespiegelt.
   */
  private applyBounce(before: CANNON.Vec3) {
    for (const c of this.world.contacts) {
      let other: CANNON.Body;
      let n: CANNON.Vec3; // zeigt von der Bande zum Ball
      if (c.bi === this.ball) {
        other = c.bj;
        n = c.ni.negate();
      } else if (c.bj === this.ball) {
        other = c.bi;
        n = c.ni.clone();
      } else continue;
      if (Math.abs(n.y) > 0.5 || !this.bouncy.has(other)) continue; // nur Banden, kein Boden
      const surf = this.surfaceOf.get(other);
      if (!surf) continue;
      n.y = 0;
      n.normalize();
      const vn = before.dot(n);
      if (vn > -0.2) continue; // bewegt sich nicht auf die Bande zu
      // v' = v - (1 + e) * (v·n) * n, Höhe bleibt wie von der Physik berechnet
      const e = surf.restitution;
      const vy = this.ball.velocity.y;
      const v = this.ball.velocity.set(before.x - (1 + e) * vn * n.x, vy, before.z - (1 + e) * vn * n.z);
      // Drall passend zur neuen Richtung, sonst bremst der alte Drall den Ball am Boden ab
      this.ball.angularVelocity.set(v.z / BALL_R, 0, -v.x / BALL_R);
      return;
    }
  }

  /** Untergrund, auf dem der Ball gerade liegt (Kontakt mit nach oben zeigender Normale) */
  private groundSurface(): Surface | null {
    let best: Surface | null = null;
    for (const c of this.world.contacts) {
      let other: CANNON.Body;
      let ny: number;
      if (c.bi === this.ball) {
        other = c.bj;
        ny = -c.ni.y; // ni zeigt von bi nach bj
      } else if (c.bj === this.ball) {
        other = c.bi;
        ny = c.ni.y;
      } else continue;
      if (ny < 0.35) continue;
      const s = this.surfaceOf.get(other);
      if (s && (!best || s.rollDecel > best.rollDecel)) best = s;
    }
    return best;
  }

  private updateCamera(dt: number) {
    const ghost = this.spectateId ? this.ghosts.get(this.spectateId) : undefined;
    const target = ghost && ghost.mesh.visible ? ghost.mesh.position : this.ballMesh.position;
    const desired = new THREE.Vector3(
      target.x + Math.sin(this.yaw) * this.camDist * Math.cos(this.pitch),
      target.y + this.camDist * Math.sin(this.pitch) + 0.3,
      target.z + Math.cos(this.yaw) * this.camDist * Math.cos(this.pitch),
    );
    this.camera.position.lerp(desired, Math.min(1, dt * 8));
    this.camera.lookAt(target.x, target.y + 0.2, target.z);
    // Sonne (und Schatten) wandern mit, damit auch lange Bahnen Schatten haben
    this.sun.position.set(target.x + 6, target.y + 12, target.z + 4);
    this.sun.target.position.copy(target);
  }

  private resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
