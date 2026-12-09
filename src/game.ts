import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { HoleDef } from './courses';

const BALL_R = 0.12;
const CUP_R = 0.27;
const MAX_SPEED = 14;
const STOP_SPEED = 0.09;
export const MAX_STROKES = 10;
const ROLL_DECEL = 1.1; // konstanter Rollwiderstand (m/s²)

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
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(6, 12, 4);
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
    const floorMat = new CANNON.Material('floor');
    const wallMat = new CANNON.Material('wall');
    this.world.addContactMaterial(new CANNON.ContactMaterial(ballMat, floorMat, { friction: 0.08, restitution: 0.15 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(ballMat, wallMat, { friction: 0.02, restitution: 0.75 }));
    this.materials = { floor: floorMat, wall: wallMat };

    this.ball = new CANNON.Body({
      mass: 0.05,
      shape: new CANNON.Sphere(BALL_R),
      material: ballMat,
      linearDamping: 0.12,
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

  private materials: { floor: CANNON.Material; wall: CANNON.Material };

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
  }

  loadHole(def: HoleDef) {
    this.menuMode = false;
    this.hole = def;
    for (const b of this.holeBodies) this.world.removeBody(b);
    this.holeBodies = [];
    this.spinners = [];
    this.holeGroup.clear();

    const floorMat = new THREE.MeshLambertMaterial({ color: 0x3fbf5f });
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xf2a541 });
    const bumperMat = new THREE.MeshLambertMaterial({ color: 0xe8465a });
    const spinMat = new THREE.MeshLambertMaterial({ color: 0x7a5cff });

    for (const b of def.boxes) {
      const [w, h, d] = b.size;
      const body = new CANNON.Body({
        mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
        material: b.kind === 'floor' ? this.materials.floor : this.materials.wall,
      });
      body.position.set(...b.pos);
      if (b.rot) body.quaternion.setFromEuler(...b.rot);
      this.addBody(body);

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), b.kind === 'floor' ? floorMat : wallMat);
      mesh.position.set(...b.pos);
      if (b.rot) mesh.rotation.set(...b.rot);
      mesh.receiveShadow = true;
      mesh.castShadow = b.kind === 'wall';
      this.holeGroup.add(mesh);
    }

    for (const c of def.bumpers) {
      const body = new CANNON.Body({
        mass: 0,
        shape: new CANNON.Cylinder(c.radius, c.radius, c.height, 16),
        material: this.materials.wall,
      });
      body.position.set(c.pos[0], c.pos[1] + c.height / 2, c.pos[2]);
      this.addBody(body);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(c.radius, c.radius, c.height, 24), bumperMat);
      mesh.position.copy(body.position as unknown as THREE.Vector3);
      mesh.castShadow = true;
      this.holeGroup.add(mesh);
    }

    for (const s of def.spinners) {
      const body = new CANNON.Body({
        type: CANNON.Body.KINEMATIC,
        mass: 0,
        material: this.materials.wall,
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(s.length / 2, 0.15, 0.08)));
      body.position.set(s.pos[0], s.pos[1] + 0.15, s.pos[2]);
      body.angularVelocity.set(0, s.speed, 0);
      this.addBody(body);
      const mesh = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(s.length, 0.3, 0.16), spinMat);
      bar.castShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 16), spinMat);
      mesh.add(bar, hub);
      this.holeGroup.add(mesh);
      this.spinners.push({ body, mesh });
    }

    // Loch + Fahne
    this.cup.set(...def.cup);
    const cupMesh = new THREE.Mesh(
      new THREE.CircleGeometry(CUP_R, 32),
      new THREE.MeshBasicMaterial({ color: 0x111111 }),
    );
    cupMesh.rotation.x = -Math.PI / 2;
    cupMesh.position.set(def.cup[0], def.cup[1] + 0.003, def.cup[2]);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
    );
    pole.position.set(def.cup[0], def.cup[1] + 0.7, def.cup[2]);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.45, 0.28),
      new THREE.MeshLambertMaterial({ color: 0xff3355, side: THREE.DoubleSide }),
    );
    flag.position.set(def.cup[0] + 0.23, def.cup[1] + 1.25, def.cup[2]);
    this.holeGroup.add(cupMesh, pole, flag);

    // Ball auf den Start
    this.strokes = 0;
    this.sunk = false;
    this.sinkAnim = 0;
    this.spectateId = null;
    this.ballMesh.visible = true;
    this.placeBall(new CANNON.Vec3(def.start[0], def.start[1] + BALL_R + 0.01, def.start[2]));
    const dx = def.cup[0] - def.start[0];
    const dz = def.cup[2] - def.start[2];
    this.yaw = Math.atan2(-dx, -dz);
    this.aimYaw = this.yaw;
    this.cancelCharge();
    for (const g of this.ghosts.values()) g.mesh.visible = false;
  }

  private addBody(b: CANNON.Body) {
    this.world.addBody(b);
    this.holeBodies.push(b);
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
    const speed = power * 8 + power * power * MAX_SPEED * 0.55;
    const dir = new THREE.Vector3(-Math.sin(this.aimYaw), 0, -Math.cos(this.aimYaw));
    // Kamera schaut nach dem Schlag in Schussrichtung
    this.yaw = this.aimYaw;
    this.ball.velocity.set(dir.x * speed, 0, dir.z * speed);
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
      this.world.step(1 / 120, dt, 8);
      this.updateBall(dt);
    } else if (this.sunk) {
      this.sinkAnim = Math.min(1, this.sinkAnim + dt * 3);
      this.ballMesh.position.lerp(new THREE.Vector3(this.cup.x, this.cup.y - BALL_R * 2, this.cup.z), this.sinkAnim);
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

    // Im Loch?
    const dx = p.x - this.cup.x;
    const dz = p.z - this.cup.z;
    const horiz = Math.hypot(v.x, v.z);
    if (Math.hypot(dx, dz) < CUP_R - BALL_R * 0.3 && Math.abs(p.y - (this.cup.y + BALL_R)) < 0.2 && horiz < 5) {
      this.sunk = true;
      this.moving = false;
      this.ev.onSunk(this.strokes);
      return;
    }
    // Leichter Sog zum Loch, damit knappe Putts fallen
    const dist = Math.hypot(dx, dz);
    if (dist < CUP_R * 1.6 && horiz < 2.5) {
      v.x -= (dx / dist) * dt * 2.5;
      v.z -= (dz / dist) * dt * 2.5;
    }

    if (this.moving) {
      const speed = v.length();
      if (speed > 0.001) {
        const k = Math.max(0, speed - ROLL_DECEL * dt) / speed;
        v.x *= k;
        v.z *= k;
      }
      this.slowTime = speed < STOP_SPEED ? this.slowTime + dt : 0;
      if (this.slowTime > 0.35) {
        v.setZero();
        this.ball.angularVelocity.setZero();
        this.moving = false;
        this.lastRest.copy(p);
        if (this.strokes >= MAX_STROKES) {
          this.sunk = true;
          this.ev.onSunk(MAX_STROKES);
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
  }

  private resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
