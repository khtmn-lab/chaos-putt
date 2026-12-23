// Pokalzimmer: ein kleiner Raum mit den Pokalen der Kampagnen, den Lieblingsbällen und dem Glas für gefundene Golfbälle.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CAMPAIGNS, HARD_CAMPAIGNS } from '../course';
import { mulberry } from '../scenery/geo';
import { ballMaterial } from '../skins';
import { disposeTree, onDrag, openView, type View3D } from '../view3d';
import { ALL_BALLS, medalIn, type Save } from './standing';

export interface Room {
  save: Save;
  color: string;
  /** Der gewählte Ball steht in der Mitte */
  skin: string;
  /** Weitere Bälle fürs Regal */
  balls: string[];
}

const METAL = [null, { color: 0xb8693a, rough: 0.32 }, { color: 0xd5dde2, rough: 0.22 }, { color: 0xf0b83a, rough: 0.2 }] as const;
const SIZE = [0.86, 0.86, 0.95, 1.05];
const GAP = 0.74;
const TOP = 2.08, MID = 1.18;

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Holz mit Brettern und Maserung */
function wood(base: string, dark: string, boards: number) {
  const t = canvasTexture(512, 512, (g) => {
    const rand = mulberry(7);
    const w = 512 / boards;
    for (let i = 0; i < boards; i++) {
      g.fillStyle = base;
      g.fillRect(i * w, 0, w, 512);
      g.globalAlpha = 0.05 + rand() * 0.16;
      g.fillStyle = dark;
      g.fillRect(i * w, 0, w, 512);
      for (let k = 0; k < 14; k++) {
        g.globalAlpha = 0.05 + rand() * 0.12;
        g.fillRect((i + rand()) * w, 0, 1 + rand() * 2, 512);
      }
      g.globalAlpha = 0.55;
      g.fillRect(i * w, 0, 2, 512);
      if (boards > 1) g.fillRect(i * w, rand() * 512, w, 2);
      g.globalAlpha = 1;
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Messingschild mit Text */
function label(text: string, width: number, height = 0.115) {
  const px = 640;
  const map = canvasTexture(Math.round(px * width), Math.round(px * height), (g) => {
    const w = g.canvas.width, h = g.canvas.height;
    g.fillStyle = '#e3c47e';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a6a2a';
    g.lineWidth = 4;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#2a2210';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = h * 0.6;
    do g.font = `600 ${size}px Fredoka, sans-serif`;
    while (g.measureText(text).width > w - 28 && (size -= 2) > 10);
    g.fillText(text, w / 2, h / 2 + 3);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
}

const PROFILE = [[0, 0], [0.13, 0], [0.13, 0.025], [0.05, 0.05], [0.028, 0.09], [0.028, 0.14], [0.055, 0.16], [0.028, 0.18], [0.06, 0.205], [0.13, 0.27], [0.155, 0.36], [0.165, 0.44], [0.152, 0.44], [0.14, 0.36], [0.1, 0.27], [0, 0.24]];

function trophy(medal: 0 | 1 | 2 | 3, hard: 0 | 1 | 2 | 3) {
  const g = new THREE.Group();
  const metal = METAL[medal];
  const stone = new THREE.MeshStandardMaterial({ color: hard ? 0x16191c : 0x4a2c18, roughness: hard ? 0.25 : 0.6 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.11, 32), stone);
  plinth.position.y = 0.055;
  g.add(plinth);
  const mat = metal
    ? new THREE.MeshStandardMaterial({ color: metal.color, roughness: metal.rough, metalness: 1, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, roughness: 1 });
  const cup = new THREE.Group();
  cup.position.y = 0.11;
  cup.add(new THREE.Mesh(new THREE.LatheGeometry(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), 40), mat));
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.013, 10, 28, Math.PI * 1.15), mat);
    handle.position.set(side * 0.145, 0.345, 0);
    handle.rotation.z = side > 0 ? -Math.PI * 0.55 : Math.PI * 0.4;
    cup.add(handle);
  }
  g.add(cup);
  if (hard && metal) {
    // Schwere Fassung geschafft: Golfball aus deren Medaille obendrauf
    const m = METAL[hard]!;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.105, 28, 20), new THREE.MeshStandardMaterial({ color: m.color, roughness: m.rough, metalness: 1 }));
    ball.position.y = 0.11 + 0.48;
    g.add(ball);
  }
  g.scale.setScalar(SIZE[medal]);
  return g;
}

/** Glas, das sich mit den gefundenen Golfbällen füllt */
function jar(found: number) {
  const g = new THREE.Group();
  const r = 0.056, R = 0.29;
  const full = found >= ALL_BALLS;
  const balls = new THREE.InstancedMesh(
    new THREE.SphereGeometry(r, 16, 12),
    new THREE.MeshStandardMaterial(full ? { color: 0xf0b83a, metalness: 1, roughness: 0.25 } : { color: 0xf6f4ec, roughness: 0.45 }),
    Math.max(1, found),
  );
  const m = new THREE.Matrix4();
  // Lagen aus 12 Bällen: 1 in der Mitte, Rest im Ring, jede zweite Lage gedreht
  for (let i = 0; i < found; i++) {
    const layer = Math.floor(i / 12), k = i % 12;
    const ring = k < 9 ? R - r - 0.012 : 0.09;
    const a = (k < 9 ? k / 9 : (k - 9) / 3) * Math.PI * 2 + layer * 0.35;
    balls.setMatrixAt(i, m.makeTranslation(Math.cos(a) * ring, r + 0.02 + layer * r * 1.72, Math.sin(a) * ring));
  }
  balls.count = found;
  const glass = new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0], [R, 0], [R + 0.01, 0.03], [R + 0.01, 0.74], [R - 0.05, 0.82], [R - 0.05, 0.87]].map(([x, y]) => new THREE.Vector2(x, y)), 48),
    new THREE.MeshPhysicalMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.2, roughness: 0.03, metalness: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  g.add(balls, glass);
  return g;
}

function build(room: Room) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14241c);
  const group = new THREE.Group();
  scene.add(group);
  const add = (mesh: THREE.Object3D, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z) as THREE.Mesh;
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  // Raum
  const floor = wood('#8a5a36', '#2c1608', 8);
  floor.repeat.set(2.4, 1.6);
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshStandardMaterial({ map: floor, roughness: 0.42 })), 0, 0, 3) as THREE.Mesh;
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const wall = new THREE.MeshStandardMaterial({ color: 0x2c5540, roughness: 0.95 });
  box(14, 4.4, 0.1, wall, 0, 2.2, -0.05);
  const panel = new THREE.MeshStandardMaterial({ map: wood('#6b4327', '#22110a', 1), roughness: 0.6 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.5 });
  box(14, 0.86, 0.05, panel, 0, 0.43, 0.02);
  box(14, 0.06, 0.1, trim, 0, 0.88, 0.05);
  box(14, 0.14, 0.09, trim, 0, 0.07, 0.05);
  for (let i = -9; i <= 9; i++) box(0.07, 0.8, 0.075, trim, i * 0.74 + 0.37, 0.46, 0.035);
  const rug = add(new THREE.Mesh(new THREE.CircleGeometry(1.25, 64), new THREE.MeshStandardMaterial({ color: 0x9c2f36, roughness: 1 })), 0, 0.008, 1.75) as THREE.Mesh;
  const hem = add(new THREE.Mesh(new THREE.RingGeometry(1.1, 1.16, 64), new THREE.MeshStandardMaterial({ color: 0xe3c47e, roughness: 1 })), 0, 0.012, 1.75) as THREE.Mesh;
  for (const m of [rug, hem]) {
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
  }

  // Regale mit Pokalen und Bällen
  const plank = new THREE.MeshStandardMaterial({ map: wood('#94613a', '#33190b', 1), roughness: 0.5 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc99a45, metalness: 1, roughness: 0.35 });
  for (const y of [TOP, MID]) {
    box(GAP * 9 + 0.2, 0.06, 0.46, plank, 0, y - 0.03, 0.23);
    for (const x of [-3, -1, 1, 3]) box(0.04, 0.2, 0.32, brass, x, y - 0.16, 0.16);
  }
  CAMPAIGNS.forEach((c, i) => {
    const x = (i - 4) * GAP;
    const t = add(trophy(medalIn(room.save, c), medalIn(room.save, HARD_CAMPAIGNS[i])), x, TOP, 0.22);
    t.traverse((o) => (o.castShadow = medalIn(room.save, c) > 0));
    add(label(c.name, 0.62), x, TOP - 0.03 - 0.075, 0.465);
  });
  const shelf = [...new Set(room.balls)].slice(0, 11);
  shelf.forEach((skin, i) => {
    const x = (i - (shelf.length - 1) / 2) * 0.58;
    box(0.2, 0.05, 0.2, trim, x, MID + 0.025, 0.24);
    const ball = add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 40, 28), ballMaterial(room.color, skin)), x, MID + 0.21, 0.24);
    ball.rotation.set(0.15, -Math.PI / 2, 0);
    ball.castShadow = true;
  });

  // Vorne: gewählter Ball unter dem Strahler, daneben das Glas
  const column = (x: number, z: number, h: number, r: number) => {
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.12, h, 40), new THREE.MeshStandardMaterial({ color: 0xece6d8, roughness: 0.55 })), x, h / 2, z);
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(r * 1.03, 0.018, 10, 48), brass), x, h, z);
    ring.rotation.x = Math.PI / 2;
    for (const o of [m, ring]) o.castShadow = o.receiveShadow = true;
  };
  column(0, 1.75, 0.55, 0.3);
  const hero = add(new THREE.Mesh(new THREE.SphereGeometry(0.33, 56, 36), ballMaterial(room.color, room.skin)), 0, 0.55 + 0.33, 1.75);
  hero.rotation.set(0.15, -Math.PI / 2, 0);
  hero.castShadow = true;
  column(2.15, 1.25, 0.34, 0.36);
  add(jar(room.save.found), 2.15, 0.35, 1.25);
  // Schild zeigt schräg zur Kamera in der Mitte
  add(label(`${room.save.found}/${ALL_BALLS}`, 0.42, 0.13), 2.15 - 0.17, 0.2, 1.25 + 0.38).rotation.y = -0.42;

  // Licht
  scene.add(new THREE.HemisphereLight(0xfff3dc, 0x3a2a1c, 0.5));
  const spot = (x: number, z: number, tx: number, ty: number, tz: number, power: number, angle: number, shadow = false) => {
    const l = new THREE.SpotLight(0xffe2b5, power, 0, angle, 0.7, 1.4);
    l.position.set(x, 4.1, z);
    l.target.position.set(tx, ty, tz);
    if (shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(2048, 2048);
      l.shadow.bias = -0.0004;
      l.shadow.radius = 5;
    }
    scene.add(l, l.target);
  };
  spot(0, 4.2, 0, 1.3, 0, 26, 0.85, true);
  spot(-2.4, 2, -2.4, 1.8, 0, 9, 0.7);
  spot(2.4, 2, 2.4, 1.8, 0, 9, 0.7);
  return { scene, hero };
}

export class TrophyRoom {
  private view: View3D | null = null;
  private scene: THREE.Scene | null = null;
  private pan = 0;
  private turn = 0;
  private tilt = 0;

  constructor(private box: HTMLElement) {
    onDrag(box, (x, y) => {
      this.turn = THREE.MathUtils.clamp(this.turn - x * 0.0022, -0.42, 0.42);
      this.pan = THREE.MathUtils.clamp(this.pan - x * 0.006, -3, 3);
      this.tilt = THREE.MathUtils.clamp(this.tilt + y * 0.002, -0.22, 0.3);
    });
  }

  close() {
    this.view?.close();
    this.view = null;
    if (this.scene) {
      this.scene.environment?.dispose();
      disposeTree(this.scene);
    }
    this.scene = null;
  }

  show(room: Room) {
    this.close();
    this.pan = this.turn = this.tilt = 0;
    const { scene, hero } = build(room);
    this.scene = scene;
    let dist = 6;
    let reach = 1;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const eye = new THREE.Vector3(0, 1.75, dist);
    const look = new THREE.Vector3(0, 1.32, 0);
    const view = (this.view = openView(
      this.box,
      scene,
      38,
      (dt) => {
        if (!calm) hero.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), dt * 0.45);
        const pan = this.pan * reach;
        look.set(pan, 1.32, 0);
        eye.set(pan + Math.sin(this.turn) * dist, 1.75 + this.tilt * dist * 0.6, 0.2 + Math.cos(this.turn) * dist);
        const cam = this.view?.camera;
        if (!cam) return;
        cam.position.lerp(eye, dt ? Math.min(1, dt * 9) : 1);
        cam.lookAt(look.x + (cam.position.x - eye.x) * 0.5, look.y, look.z);
      },
      (cam) => {
        // Breites Bild zeigt das ganze Regal, im Hochformat wandert man beim Ziehen daran entlang
        const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect;
        dist = THREE.MathUtils.clamp(3.75 / half, 5.4, 7.6);
        reach = THREE.MathUtils.clamp(1.25 - (half * dist) / 3.75, 0, 1);
      },
    ));
    view.renderer.shadowMap.enabled = true;
    view.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    view.renderer.toneMappingExposure = 0.95;
    const pmrem = new THREE.PMREMGenerator(view.renderer);
    const env = new RoomEnvironment();
    scene.environment = pmrem.fromScene(env, 0.04).texture;
    scene.environmentIntensity = 0.45;
    disposeTree(env);
    pmrem.dispose();
  }
}
