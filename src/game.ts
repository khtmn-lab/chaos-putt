import * as THREE from 'three';
import { HiddenBall } from './hidden';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as CANNON from 'cannon-es';
import type { HoleDef, SurfaceId } from './course';
import { buildHole, buildPieces, CUP_DEPTH, CUP_R, GROUND_Y, updateMovers, type BuiltHole, type BuiltTrack, type Mover, type SurfaceMaterials, type Zone } from './course/build';
import { ANYWHERE_ITEMS, isTerrain, itemPieces, itemQuat, KEEP_FREE, previewPieces, SECRET_ITEMS, TERRAIN_ITEMS, TERRAIN_LENGTH } from './course/items';
import { Effects } from './effects';
import { sfx } from './sound';
import { ballMaterial, DEFAULT_SKIN } from './skins';
import { edgeTexture, locateOnTrack, patchOverlay, trackFrameAt, trackPointAt } from './course/terrain';
import type { ActiveEffect } from './hud-effects';
import { setDesign } from './course/designs';
import { catModel, mysteryBoxModel, setReflections, type PowerKind } from './course/models';
import { TANK_R, TankField } from './tanks';
import { Backdrop, buildScenery, EDITOR_SCENERY, pickScenery, type Scenery, type SceneryPick } from './scenery';
import type { ItemType, PlacedItem, Vec3 } from './course/types';
import { SURFACES, type Surface } from './course/surfaces';
import { longRoute, type Route } from './course/route';
import { NameTags } from './nametags';
import { itemModel, itemThumb } from './item-thumbs';
import { BallBroadphase } from './broadphase';
import { Recorder, roundClock, type ShotFx } from './referee/tape';
import { Preload, type Ready } from './preload';
import { SlowMo } from './slowmo';
import { GhostMotion } from './online/motion';
import { colorTexture, ownerRing, spinBall, TubeRide } from './gadgets';
import { HammerBeats, HammerHits } from './hammer';
import { FakeFall } from './fake-hole';
import { punchBall, trigger } from './glove';
import { Lid } from './lid';
import { Shield } from './shield';
import { inJet, sprayBall } from './sprinkler';
import { WAVE_LENGTH, WAVE_MAX, WaveField, waveFits } from './wave';
import { Wear } from './wear';
import { Holds, type Hold } from './holds';
import { ambience } from './ambience';
import { Crossfade } from './crossfade';
import { Crowd } from './crowd';
import { playFriendSunk, playSunk } from './cup-sounds';
import { spaceOf } from './reverb';
import { wallSound } from './wall-sounds';
import { music } from './music';
import { groundSpray, type SprayKind, wallSpray } from './spray';
import { Post } from './gfx/post';
import { teeSign, type TeeLabel } from './scenery/teesign';
import { keyOf } from './keys';
import { AimArrow, Club, LandingRing } from './aiming';
import { BallDirt, RollMarks, WetTrail } from './marks';
import { RimRide, tryRim } from './rim';
import { Shake } from './shake';
import { freePath, liftAboveGround, overview } from './camera';
import { Podium, type PodiumPlayer } from './podium';
import { emitTrail, playCupEffect, trailSpeed, type BallStyle } from './ball-effects';

const BALL_R = 0.09;
/** Gemeinsame Uhr für bewegte Hindernisse: gleiche Stellung auf allen Geräten */
const now = () => Date.now() / 1000;
const MAX_SPEED = 14;
const STOP_SPEED = 0.09;
const PHYS_STEP = 1 / 240;
/**
 * Spieltakt: Ballregeln (Rollwiderstand, Zonen, Drall) laufen immer 60-mal pro Sekunde, egal wie schnell der
 * Bildschirm ist. Sonst rollt derselbe Schlag auf 144 Hz deutlich weiter als auf 60 Hz.
 */
const TICK = 1 / 60;
const STEPS_PER_TICK = Math.round(TICK / PHYS_STEP);
/** So viele Takte höchstens pro Bild nachholen */
const MAX_TICKS = 4;
/** Eine Mühle schlägt den Ball mit so viel mal dem Tempo ihres Flügels an der Trefferstelle weg */
const MILL_PUNCH = 4;
/** Ein Flipperhebel gibt nur sein eigenes Tempo weiter (er ist schon schnell genug) */
const FLIP_PUNCH = 1;
/** Schatten rasten auf ganzen Schattenpixeln ein, sonst flimmern ihre Kanten, wenn der Ball rollt */
const SHADOW_HALF = 14;
const SHADOW_SIZE = 2048;
const SUN_DIR = new THREE.Vector3(6, 12, 4);
export const MAX_STROKES = 10;
/** Nach dem Einlochen fährt die Kamera so lange einmal um die Fahne (Sekunden) */
export const CUP_LAP = 4;
/** Eine Fahrt durchs Rohr dauert mindestens so lange, damit man aus Sicht des Balls etwas sieht (Sekunden) */
const TUBE_VIEW = 1.3;
/** So nah an der Sichtlinie verdeckt ein anderer Ball die Sicht (Meter) */
const IN_THE_WAY = 0.24;

/** Strecken-Editor: Linksklicks und Mausbewegungen gehen an den Editor */
export interface EditHooks {
  /** true = Editor übernimmt das Ziehen (move/up folgen) */
  down: (e: PointerEvent) => boolean;
  move: (e: PointerEvent, dragging: boolean) => void;
  up: (e: PointerEvent) => void;
}

export interface GameEvents {
  onStroke: (strokes: number) => void;
  /** Loch beendet. inCup = false: Höchstzahl erreicht, ohne einzulochen */
  onSunk: (strokes: number, inCup: boolean) => void;
  onBallMove: (pos: [number, number, number]) => void;
  /** hidden = der Spieler soll nicht sehen, wie fest er schlägt */
  onPower: (power: number, hidden?: boolean) => void;
  /** Eigenes Zielen für Zuschauer (höchstens 8-mal pro Sekunde), power -1 = geschlagen */
  onAim?: (yaw: number, power: number) => void;
  /** Einmal-Gegenstand ausgelöst (Mine): für alle entfernen */
  onItemUsed?: (id: string) => void;
  /** Gespiegelte Steuerung: verbleibende Schläge (0 = vorbei) */
  onMirror?: (shots: number) => void;
  /** Lustiges Ereignis für eine Einblendung */
  onFun?: (text: string) => void;
  /** Eigener Ball hat einen Mitspieler getroffen: dieser bekommt dv als Rückstoß */
  onHit?: (id: string, dv: [number, number, number]) => void;
  /** Power-Up in der Hand und ob Katzi hinter einem her ist */
  onPowerup?: (effects: ActiveEffect[]) => void;
  /** Bananenschale ablegen (für alle als Gegenstand) */
  onDropBanana?: (pos: Vec3, normal: Vec3) => void;
  onFreecam?: (on: boolean) => void;
  /** Bau-Phase: wo der eigene Gegenstand gerade steht, null = keiner in der Hand */
  onHold?: (hold: Hold | null) => void;
  /** Zähler für die Ehrungen am Spielende */
  onStat?: (key: StatKey, amount?: number) => void;
  /** Eigener Ball ist von der Bahn geflogen, nachdem dieser Gegenstand ihn im selben Schlag erwischt hat */
  onTrap?: (item: PlacedItem) => void;
  /** Eigener Ball hat einen aufgestellten Gegenstand berührt, höchstens einmal pro Schlag und Gegenstand */
  onWear?: (item: PlacedItem) => void;
  /** Zeitlupe am Loch beginnt oder endet */
  onSlowmo?: (on: boolean) => void;
  /** Eigener Schlag ist zu Ende (Ball liegt, ist drin oder im Aus) */
  onShotEnd?: (shot: ShotRecord) => void;
}

export type StatKey = 'oob' | 'wall' | 'bumpGiven' | 'bumpTaken' | 'powerup' | 'antiup' | 'mine' | 'beer' | 'mover' | 'tank' | 'trap' | 'air' | 'distance' | 'longest';

/** Aufgezeichneter Schlag für die Wiederholung (Positionen als flache Liste x,y,z,...) */
export interface ShotRecord {
  path: number[];
  /** Zeit zwischen zwei Positionen in Sekunden */
  dt: number;
  sunk: boolean;
  walls: number;
  air: number;
  /** gerollte/geflogene Strecke in Metern */
  length: number;
  /** Abstand zum Loch beim Schlag */
  from: number;
  /** Schlagnummer im Loch */
  stroke: number;
  score: number;
}

const REC_DT = 1 / 30;
const REC_MAX = 900;
/** Wiederholungen dauern höchstens so lange (Sekunden), längere laufen schneller */
export const REPLAY_MAX = 7;

/** 8 Power-Ups und 5 Anti-Ups, jedes gleich wahrscheinlich */
const POWER_KINDS: PowerKind[] = ['power', 'banana', 'lob', 'angel', 'shield', 'cat', 'shaky', 'fog', 'bouncy', 'lid', 'blind'];
const ANTI_KINDS: PowerKind[] = ['cat', 'shaky', 'fog', 'bouncy', 'lid', 'blind'];
/** Flummi: so oft pro Schlag, so stark und höchstens so schnell springt der Ball von der Bande */
const SPRINGS = 5, SPRING = 1.6, SPRING_MAX = 13
const RESPAWN = 25;
/** Zonen, die auch auf einen fliegenden Ball wirken */
const AIR_ZONES = new Set<Zone['effect']>(['wind', 'magnet', 'beer', 'mine', 'pipe', 'fakebox', 'glove', 'spray']);

interface Pickup {
  idx: number;
  gen: number;
  kind: PowerKind;
  pos: THREE.Vector3;
  up: THREE.Vector3;
  model: THREE.Object3D;
  respawnAt: number;
}

interface Ghost {
  mesh: THREE.Mesh;
  target: THREE.Vector3;
  vel: THREE.Vector3;
  hitAt: number;
  /** Zusammenstoßen erst, wenn sich die Bälle einmal getrennt haben (kein Glitch beim gemeinsamen Start) */
  armed: boolean;
  /** Wartet noch am Start (steht nur zur Ansicht neben dem Abschlag) */
  waiting: boolean;
  /** Farbe und Skin, mit denen das Material gebaut wurde */
  look: string;
  color: string;
  name: string;
  /** Gepufferte Bewegung, siehe src/online/motion.ts */
  motion: GhostMotion;
  /** Letzte Meldung, wohin der Mitspieler zielt */
  aim: { yaw: number; power: number; at: number } | null;
  /** 0 = normal, 1 = durchsichtig, weil er beim Zielen im Weg ist */
  fade: number;
}

/** Aufgestellter Gegenstand mit allem, was für ihn gebaut wurde */
interface Placed {
  item: PlacedItem;
  /** Inhalt des Gegenstands: ändert er sich, wird neu gebaut */
  key: string;
  built: BuiltHole;
  patch: { track: number; d0: number; d1: number; surface: Surface; item: PlacedItem } | null;
  field: TankField | null;
  wave: WaveField | null;
  /** Belag-Netze, deren Reihenfolge von der Liste abhängt (neuere oben) */
  overlays: { mesh: THREE.Mesh; units: number }[];
}

/** Weicher runder Punkt mit weißem Rand */
function dotTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fill();
  return new THREE.CanvasTexture(c);
}

function boxCorners(o: THREE.Object3D): THREE.Vector3[] {
  const b = o.userData.bounds ?? (o.userData.bounds = new THREE.Box3().setFromObject(o));
  return [b.min, b.max];
}

/** Netze im Grafikspeicher freigeben (Materialien sind geteilt und bleiben) */
function freeGeometry(o: THREE.Object3D) {
  o.traverse((c) => (c as THREE.Mesh).geometry?.dispose());
}

export class Game {
  renderer: THREE.WebGLRenderer;
  private post: Post;
  private plants = 1;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });

  private holeGroup = new THREE.Group();
  private holeBodies: CANNON.Body[] = [];
  private movers: Mover[] = [];
  private tracks: BuiltTrack[] = [];
  /** Eis/Sand-Stücke auf Strecken (spätere liegen oben) */
  private patches: NonNullable<Placed['patch']>[] = [];
  /** Animierte Teile der Gegenstände */
  private anims: ((t: number) => void)[] = [];
  /** Animationen der Bahn selbst (Fahne) */
  private holeAnims: ((t: number) => void)[] = [];
  /** Fahnenstange wackeln lassen */
  private shakeFlag: ((x: number, z: number, strength: number) => void) | null = null;
  /** Bauwerke, die durchsichtig werden, wenn sie den Ball verdecken */
  private fades: ((ball: THREE.Vector3, camera: THREE.Vector3, dt: number) => void)[] = [];
  /** Prüft je Tunnel der Bahn, ob der Ball darin ist (Hall) */
  private inTunnel: ((ball: THREE.Vector3) => boolean)[] = [];
  private trailAt = 0;
  private podium: Podium | null = null;
  private ghostTrailAt = 0;
  /** Schweif und Einloch-Effekt eines Spielers, null = eigener Ball */
  styleOf: (id: string | null) => BallStyle = () => ({});
  /** Freie Kamera (Taste C): Blickpunkt frei bewegen, Schlagen solange aus */
  private freecam: THREE.Vector3 | null = null;
  private backdrop = new Backdrop();
  private look: SceneryPick = pickScenery(1, 0);
  /** Landschaft im Strecken-Editor (vor editLoad setzen) */
  editLook: SceneryPick = EDITOR_SCENERY;
  private scenery: { key: string; def: HoleDef; built: Scenery } | null = null;
  private hemi = new THREE.HemisphereLight();
  private terrain: THREE.Object3D | null = null;
  /** Das nächste Loch, schon im Voraus gebaut */
  private next = new Preload({
    build: (def, look) => {
      const now = this.look.theme.id;
      setDesign(look.theme.id);
      const built = buildHole(def, this.surfaceMats);
      setDesign(now);
      return built;
    },
    done: ({ built, scenery }) => {
      for (const g of [built.group, scenery.group]) void this.renderer.compileAsync(g, this.camera, this.scene).catch(() => {});
    },
  });
  private hidden = new HiddenBall(this.scene);
  private fx = new Effects();
  /** gespiegelte Steuerung für so viele Schläge */
  private mirror = 0;
  /** Zonen, in denen der Ball im letzten Bild war (für einmalige Effekte und Töne) */
  private zonesIn = new Set<string | Zone>();
  private usedTags = new Set<string>();
  private oilTimer = 0;
  private lastOilAt = new THREE.Vector3();
  private rocketTimer = 0;
  private tankFields: TankField[] = [];
  /** Zeit in der Luft (Förderband: Landung erkennen) */
  private airTime = 0;
  /** Vom Wind gegen ein Hindernis gedrückt: Ort und wie lange er sich dort nicht mehr bewegt */
  private pinned = { at: new THREE.Vector3(), time: 0 };
  // Power-Ups auf der Strecke
  private pickups: Pickup[] = [];
  private pickupGroup = new THREE.Group();
  private puSeed = 0;
  private held: PowerKind | null = null;
  private bananaReady = false;
  /** Schutzengel: das nächste Aus kostet nichts */
  private angel = false;
  /** Schild: die nächste Falle wirkt nicht */
  private shield = new Shield(BALL_R, {
    bodies: (id) => this.placed.get(id)?.built.bodies ?? [],
    onUse: () => {
      this.emitPowerups();
      sfx.play('sparkle');
      this.ev.onFun?.('Schild! Keine Wirkung');
    },
  });
  private hammerHits = new HammerHits();
  private hammerBeats = new HammerBeats();
  /** Wellenböden, Zeit darauf im laufenden Schlag und Neigung unter dem Ball (null = nicht auf einer Welle) */
  private waves: { field: WaveField; item: PlacedItem }[] = [];
  private waveTime = 0;
  private onWave: { normal: THREE.Vector3; item: PlacedItem } | null = null;
  /** Kratzer und Beulen an aufgestellten Gegenständen */
  readonly wear = new Wear();
  /** Gegenstände, die im laufenden Schlag schon einen Kratzer bekommen haben */
  private scratched = new Set<string>();
  /** Fahrt durch ein Rohr */
  private tube: TubeRide | null = null;
  /** Zeit auf Drehscheiben im laufenden Schlag */
  private spinTime = 0;
  private catOn = false;
  /** Anti-Ups: verbleibende Schläge */
  private shaky = 0;
  private bouncyShots = 0;
  private lidShots = 0;
  private blind = 0;
  /** War beim letzten Schlag die Kraft verdeckt? */
  lastBlind = false;
  private lid: Lid;
  private fogShots = 0;
  /** Wirkung des aktuellen Schlags, endet wenn der Ball liegt */
  private shotFx: ShotFx[] = [];
  /** Flummi: so oft springt er in diesem Schlag noch */
  private springs = 0;
  /** Ball steckt im falschen Loch */
  private fake: FakeFall | null = null;
  private sprayedAt = 0;
  private fogApplied = false;
  private idle = 0;
  private cat: { model: THREE.Object3D; t: number; dir: THREE.Vector3; pushed: boolean } | null = null;
  private lastGround: Surface | null = null;
  /** Aufnahme des laufenden Schlags und bester Schlag des Lochs */
  private shot: (Omit<ShotRecord, 'score'> & { acc: number; oob: boolean }) | null = null;
  private bestShot: ShotRecord | null = null;
  private replay: {
    mesh: THREE.Mesh;
    path: number[];
    dt: number;
    t: number;
    sunk: boolean;
    stroke: number;
    speed: number;
    dir: THREE.Vector3;
    color: THREE.Color;
    style: BallStyle;
    cupDone: boolean;
    saved: { yaw: number; pitch: number; camDist: number; spectate: string | null };
    onDone: () => void;
  } | null = null;
  private moverContacts = new Set<CANNON.Body>();
  private moverBodies = new Set<CANNON.Body>();
  /** Mühlen und Flipperhebel mit der Wucht ihres Schlags */
  private millBodies = new Map<CANNON.Body, number>();
  private surfaceOf = new Map<CANNON.Body, Surface>();
  private bouncy = new Set<CANNON.Body>();
  private realCup = false;
  private zones: Zone[] = [];
  private placeable: THREE.Object3D[] = [];
  /** Platzierte Gegenstände (eigene Körper, damit sie getrennt neu gebaut werden können) */
  private placed = new Map<string, Placed>();
  private itemOfBody = new Map<CANNON.Body, PlacedItem>();
  private itemOfZone = new Map<Zone, PlacedItem>();
  /** Letzter Gegenstand, der den Ball im laufenden Schlag erwischt hat */
  private trap: PlacedItem | null = null;
  private itemsGroup = new THREE.Group();
  private baseZones: Zone[] = [];
  private baseSurfaces = new Map<CANNON.Body, Surface>();
  private baseBouncy = new Set<CANNON.Body>();
  private baseMovers: Mover[] = [];
  // Bau-Phase
  private build: {
    type: ItemType;
    yaw: number;
    preview: THREE.Object3D;
    valid: boolean;
    hit: { pos: Vec3; normal: Vec3 } | null;
    /** Vorschau für Untergründe: ganzer Abschnitt */
    patchKey: string | null;
    patchPreview: THREE.Object3D | null;
    onPlace: (p: { pos: Vec3; normal: Vec3; yaw: number }) => void } | null = null;
  private buildTarget = new THREE.Vector3();
  /** Was die Mitspieler in der Bau-Phase gerade in der Hand halten */
  readonly holds = new Holds({
    scene: this.scene,
    model: (type) => this.makePreview(type),
    patch: (type, pos, yaw) => {
      const p = isTerrain(type) ? this.patchAt(pos, type) : null;
      return p ? { key: this.patchKey(type, p, yaw), make: () => this.patchPreview(type, p, yaw) } : null;
    },
    turn: (type, normal, yaw) => itemQuat(ANYWHERE_ITEMS.includes(type) ? [0, 1, 0] : normal, yaw),
    free: freeGeometry,
  });
  /** Strecken-Editor aktiv */
  private edit: EditHooks | null = null;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private sun: THREE.DirectionalLight;
  private surfaceMats: SurfaceMaterials;

  private ball: CANNON.Body;
  private ballMesh: THREE.Mesh;
  private ballHint: THREE.Mesh;
  private aimArrow = new AimArrow();
  private club = new Club(BALL_R);
  /** Pfeil und Schläger des Mitspielers, dem man zuschaut */
  private ghostArrow = new AimArrow();
  private ghostClub = new Club(BALL_R);
  private landing = new LandingRing();
  private marks = new RollMarks();
  private dirt = new BallDirt(BALL_R);
  private wet = new WetTrail();
  /** Ball kreist gerade am Lochrand; höchstens einmal pro Schlag */
  private rim: RimRide | null = null;
  private rimUsed = false;
  readonly shake = new Shake();
  /** Zeit seit dem Einlochen, für die Runde um die Fahne */
  private lap = 0;
  /** Taste G: 0 = normal, 1 = Kamera dicht über dem Boden */
  private low = 0;
  private sentAim = { yaw: 0, power: 0, at: 0 };
  /** Kraft des letzten Schlags (0..1) */
  lastPower = 0;
  /** Blick zum Loch (Taste V): 0 = beim Ball, 1 = an der Fahne */
  private peek = 0;
  /** Abstand der Kamera, wenn etwas im Weg steht (Anteil) */
  private camFree = 1;
  /** Körper, durch die die Kamera nicht fahren soll */
  private camBodies: CANNON.Body[] = [];
  /** Zuschauen von oben */
  private topView = false;
  private dots: THREE.Points;
  private ghosts = new Map<string, Ghost>();
  private tags: NameTags;
  private fade: Crossfade;
  private crowd = new Crowd((mood) => this.scenery?.built.people?.react(mood));
  /** Schild am Abschlag */
  private sign: ReturnType<typeof teeSign> | null = null;
  private sprayAt = 0;
  private slowmo = new SlowMo((on) => {
    if (on) sfx.play('suspense');
    this.ev.onSlowmo?.(on);
  });
  /** Weg zum Loch auf langen Strecken (für die Fortschrittsleiste) */
  private route: Route | null = null;

  private hole: HoleDef | null = null;
  private cup = new THREE.Vector3();
  private lastRest = new CANNON.Vec3();
  private strokes = 0;
  private sunk = false;
  /** Liegt der Ball wirklich im Loch? (sunk gilt auch, wenn die Schläge aufgebraucht sind) */
  private inCup = false;
  private sinkAnim = 0;
  private moving = false;
  private slowTime = 0;
  /** Richtungswechsel durch Schwerkraft (Hin- und Herrollen in Mulden/Halfpipe) */
  private reversals = 0;
  private lastDir: THREE.Vector2 | null = null;
  private bouncedNow = false;

  private menuMode = false;
  private spectateId: string | null = null;
  private menuAngle = 0;
  private menuCenter = new THREE.Vector3();
  /** Blickrichtung der Kamera */
  private yaw = 0;
  private pitch = 0.5;
  /** Schussrichtung (nur beim Aufladen unabhängig von der Kamera) */
  private aimYaw = 0;
  private drag: 'none' | 'look' | 'charge' | 'edit' = 'none';
  private dragPointer = -1;
  paused = false;
  /** Stoßen Bälle zusammen? (Einstellung der Lobby) */
  bumps = true;
  /** Empfindlichkeit aus den Einstellungen (1 = normal) */
  lookSpeed = 1;
  aimSpeed = 1;
  private camDist = 3.2;
  private charging = false;
  private power = 0;
  private pointerStart = { x: 0, y: 0, yaw: 0, pitch: 0 };
  private keys = new Set<string>();
  private lastSend = 0;
  private lastTick = performance.now();
  /** Bau-Phase: der Ball liegt still, nichts darf ihn treffen oder bewegen */
  private buildPhase = false;

  constructor(
    private container: HTMLElement,
    ballColor: string,
    private ev: GameEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.post = new Post(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.fade = new Crossfade(container);
    this.tags = new NameTags(container);

    // Spiegelungen nur für die Gegenstände (als scene.environment würde die Wiese ausbleichen)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    setReflections(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
    pmrem.dispose();

    this.scene.background = new THREE.Color();
    this.scene.fog = new THREE.Fog(0xffffff);
    this.scene.add(this.backdrop.sky, this.backdrop.weather, this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight());
    sun.position.copy(SUN_DIR);
    this.scene.add(sun.target);
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    // gegen Streifen/Flimmern auf doppelseitigen Flächen (Banden, Strecke)
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    const s = SHADOW_HALF;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
    this.scene.add(sun);

    this.scene.add(this.holeGroup);
    this.scene.add(this.fx.group);
    this.scene.add(this.itemsGroup);
    this.scene.add(this.pickupGroup);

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

    this.lid = new Lid(this.world, this.surfaceMats.grass);
    this.scene.add(this.lid.group);

    this.ball = new CANNON.Body({
      mass: 0.05,
      shape: new CANNON.Sphere(BALL_R),
      material: ballMat,
      linearDamping: 0.04,
      angularDamping: 0.5,
    });
    this.world.addBody(this.ball);
    this.world.broadphase = new BallBroadphase(this.ball, BALL_R);
    // Bandenklang bei jedem Aufprall (auch wenn er in einem frühen Teilschritt passiert)
    this.ball.addEventListener('collide', (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      const item = this.itemOfBody.get(e.body);
      if (this.shield.blocks(item)) return;
      this.touched(item);
      if (!this.bouncy.has(e.body) || this.moverBodies.has(e.body)) return;
      const hit = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (hit < 0.4) return;
      const surf = this.surfaceOf.get(e.body);
      sfx.play(surf === SURFACES.bumper ? 'bonk' : wallSound(this.themeId), Math.min(1, hit / 5));
    });

    this.ballColor = ballColor;
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), ballMaterial(ballColor, this.ballSkin));
    this.ballMesh.castShadow = true;
    // Umriss, der nur dort erscheint, wo etwas den Ball verdeckt (Bande, Gegenstand)
    this.ballHint = new THREE.Mesh(
      this.ballMesh.geometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false }),
    );
    this.ballMesh.add(this.ballHint);
    this.scene.add(this.ballMesh);

    this.ballMesh.add(this.dirt.mesh, this.shield.bubble);
    this.scene.add(this.aimArrow.mesh, this.club.group, this.ghostArrow.mesh, this.ghostClub.group, this.landing.mesh, this.marks.mesh, this.wet.marks.mesh);
    // Farbige Punkte für die Ansicht von oben, dort sind die Bälle selbst zu klein
    this.dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 16, sizeAttenuation: false, vertexColors: true, map: dotTexture(), transparent: true, depthTest: false, fog: false }));
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 60;
    this.dots.visible = false;
    this.scene.add(this.dots);

    this.bindInput();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop((t) => this.tick(t));
  }


  // ---------- Bahn laden ----------

  // ---------- Gegenstände ----------

  private removePlaced(id: string) {
    const p = this.placed.get(id);
    if (!p) return;
    this.placed.delete(id);
    for (const b of p.built.bodies) this.world.removeBody(b);
    this.itemsGroup.remove(p.built.group);
    freeGeometry(p.built.group);
    this.wear.removed(id);
  }

  private clearItems() {
    for (const id of [...this.placed.keys()]) this.removePlaced(id);
  }

  /**
   * Eis/Sand-Stück für einen Punkt: volle Breite, etwa 1/5 des Abschnitts lang, mittig um den Punkt.
   * null = Punkt liegt auf keiner Strecke.
   */
  patchAt(pos: Vec3, type?: ItemType): { track: number; d0: number; d1: number } | null {
    const loc = locateOnTrack(this.tracks, new THREE.Vector3(...pos));
    if (!loc) return null;
    const samples = this.tracks[loc.track].samples;
    const inSeg = samples.filter((x) => x.seg === loc.sample.seg);
    const segLen = inSeg[inSeg.length - 1].dist - inSeg[0].dist;
    const L = type === 'wave' ? WAVE_LENGTH : THREE.MathUtils.clamp(segLen * TERRAIN_LENGTH.share, TERRAIN_LENGTH.min, TERRAIN_LENGTH.max);
    const total = samples[samples.length - 1].dist;
    const c = THREE.MathUtils.clamp(loc.sample.dist, L / 2, total - L / 2);
    const patch = { track: loc.track, d0: c - L / 2, d1: c + L / 2 };
    return type === 'wave' && !this.waveFits(patch) ? null : patch;
  }

  /** Wellen nur auf flachen Stücken, Abschlag und Loch bleiben frei */
  private waveFits({ track, d0, d1 }: { track: number; d0: number; d1: number }) {
    if (d0 < 0 || !waveFits(this.tracks[track], d0, d1)) return false;
    return ![this.hole?.start, this.hole?.cup].some((p) => {
      const loc = p && locateOnTrack(this.tracks, new THREE.Vector3(...p));
      return loc && loc.track === track && loc.sample.dist > d0 - 1 && loc.sample.dist < d1 + 1;
    });
  }

  /** Läuft eine Welle, die mit yaw aufgestellt wurde, Richtung Loch (1) oder zurück (-1)? */
  private waveDir(patch: { track: number; d0: number; d1: number }, yaw: number): 1 | -1 {
    const { fwd } = trackFrameAt(this.tracks[patch.track], (patch.d0 + patch.d1) / 2);
    return -Math.sin(yaw) * fwd.x - Math.cos(yaw) * fwd.z >= 0 ? 1 : -1;
  }

  private patchKey(type: ItemType, p: { track: number; d0: number; d1: number }, yaw: number) {
    return `${p.track}:${p.d0.toFixed(1)}${type === 'wave' ? this.waveDir(p, yaw) : ''}`;
  }

  /** Vorschau eines Untergrunds beim Aufstellen */
  private patchPreview(type: ItemType, p: { track: number; d0: number; d1: number }, yaw: number): THREE.Object3D {
    const track = this.tracks[p.track];
    return type === 'wave' ? new WaveField(track, p.d0, p.d1, this.waveDir(p, yaw), 0).group : patchOverlay(track, p.d0, p.d1, TERRAIN_ITEMS[type]!, 0.75);
  }

  /** Farbe des Spielers, der einen Gegenstand gebaut hat (null = keinen Ring zeigen) */
  ownerColor: (owner: string) => string | null = () => null;
  /** Eigene Kennung: fremde getarnte Fallen verraten sich beim Bauen nicht */
  playerId = '';

  /** Gegenstände auf den Stand der Liste bringen: nur Neues bauen, nur Fehlendes entfernen (sonst ruckelt es) */
  setItems(items: PlacedItem[]) {
    const keys = new Map(items.map((i) => [i.id, JSON.stringify(i)]));
    for (const [id, p] of [...this.placed]) if (keys.get(id) !== p.key) this.removePlaced(id);
    const next = new Map<string, Placed>();
    for (const item of items) next.set(item.id, this.placed.get(item.id) ?? this.buildItem(item, keys.get(item.id)!));
    this.placed = next;
    this.indexItems();
  }

  /** Ein Ball hat den Gegenstand getroffen: eine Spur mehr */
  wearItem(id: string) {
    const p = this.placed.get(id);
    if (!p) return;
    this.wear.add(id);
    p.wave?.setWorn(this.wear.of(id));
  }

  /** Spuren von einem Mitspieler übernehmen (Wiedereinstieg) */
  loadWear(all: Record<string, number>) {
    this.wear.load(all);
    for (const [id, p] of this.placed) p.wave?.setWorn(this.wear.of(id));
  }

  /** Der Gegenstand hat den eigenen Ball erwischt. contact = false: nur von Weitem (Wind, Magnet) */
  private touched(item: PlacedItem | undefined, contact = true) {
    if (!item) return;
    this.trap = item;
    if (!contact || this.scratched.has(item.id)) return;
    this.scratched.add(item.id);
    this.ev.onWear?.(item);
  }

  private buildItem(item: PlacedItem, key: string): Placed {
    const built = buildPieces(itemPieces({ ...item, final: !!this.hole?.final }), this.surfaceMats);
    for (const b of built.bodies) this.world.addBody(b);
    this.itemsGroup.add(built.group);
    const out: Placed = { item, key, built, patch: null, field: null, wave: null, overlays: [] };
    // Eis/Sand: Stück der Strecke in voller Breite
    const surface = TERRAIN_ITEMS[item.type];
    const patch = surface ? this.patchAt(item.pos, item.type) : null;
    // Getarnte Fallen erkennt nur, wer sie aufgestellt hat
    const color = SECRET_ITEMS.includes(item.type) && item.owner !== this.playerId ? null : this.ownerColor(item.owner);
    if (!surface) this.wear.built(item.id, built.group);
    if (color && !surface) built.group.add(ownerRing(item, color));
    if (!surface || !patch) return out;
    out.patch = { ...patch, surface: SURFACES[surface], item };
    const tr = this.tracks[patch.track];
    const add = (mesh: THREE.Mesh, units: number) => {
      out.overlays.push({ mesh, units });
      built.group.add(mesh);
    };
    if (item.type === 'wave') {
      const wave = (out.wave = new WaveField(tr, patch.d0, patch.d1, this.waveDir(patch, item.yaw), item.pos[0] * 3.1 + item.pos[2] * 1.7));
      wave.setWorn(this.wear.of(item.id));
      built.group.add(wave.group);
    } else {
      add(patchOverlay(tr, patch.d0, patch.d1, surface), -4);
      this.wear.built(item.id, built.group);
    }
    // Markierungsstreifen an beiden Enden
    for (const [a, b] of [[patch.d0, patch.d0 + 0.3], [patch.d1 - 0.3, patch.d1]]) add(patchOverlay(tr, a, b, 'grass', 1, edgeTexture(item.type === 'tanks')), -5);
    if (color) for (const [a, b] of [[patch.d0 + 0.35, patch.d0 + 0.45], [patch.d1 - 0.45, patch.d1 - 0.35]]) add(patchOverlay(tr, a, b, 'grass', 1, colorTexture(color)), -5);
    if (item.type === 'tanks') {
      const field = (out.field = new TankField(tr, patch.d0, patch.d1, item.pos[0] * 13.1 + item.pos[2] * 7.7));
      field.onShot = () => sfx.play('pew', 0.7);
      built.group.add(field.group);
    }
    return out;
  }

  /** Nachschlagelisten aus Bahn und aufgestellten Gegenständen zusammensetzen */
  private indexItems() {
    this.surfaceOf = new Map(this.baseSurfaces);
    this.bouncy = new Set(this.baseBouncy);
    this.movers = [...this.baseMovers];
    this.zones = [...this.baseZones];
    this.patches = [];
    this.waves = [];
    this.tankFields = [];
    this.itemOfBody.clear();
    this.itemOfZone.clear();
    let i = 0;
    for (const { item, built, patch, field, wave, overlays } of this.placed.values()) {
      for (const [b, s] of built.surfaceOf) this.surfaceOf.set(b, s);
      for (const b of built.bouncy) this.bouncy.add(b);
      for (const b of built.bodies) this.itemOfBody.set(b, item);
      for (const z of built.zones) this.itemOfZone.set(z, item);
      this.movers.push(...built.movers);
      this.zones.push(...built.zones);
      if (patch) this.patches.push(patch);
      if (field) this.tankFields.push(field);
      if (wave) this.waves.push({ field: wave, item });
      // überlappende Stücke: neueres oben
      for (const o of overlays) {
        o.mesh.renderOrder = i;
        (o.mesh.material as THREE.Material).polygonOffsetUnits = o.units - i;
      }
      i++;
    }
    this.hammerBeats.set(this.zones);
    this.moverBodies = new Set(this.movers.map((m) => m.body));
    this.millBodies = new Map();
    for (const m of this.movers) if (m.piece.motion === 'spin' || m.piece.motion === 'flip') this.millBodies.set(m.body, m.piece.motion === 'spin' ? MILL_PUNCH : FLIP_PUNCH);
    for (const { item, built } of this.placed.values()) if (SECRET_ITEMS.includes(item.type)) built.group.visible = !this.buildPhase || item.owner === this.playerId;
    this.collectAnims();
    this.collectCamBodies();
  }

  private collectAnims() {
    this.anims = [];
    this.itemsGroup.traverse((o) => {
      if (typeof o.userData.update === 'function') this.anims.push(o.userData.update);
    });
    for (const g of [this.build?.preview, this.build?.patchPreview])
      g?.traverse((o) => {
        if (typeof o.userData.update === 'function') this.anims.push(o.userData.update);
      });
  }

  /** Bau-Phase: Gegenstand mit der Maus auf die Strecke stellen. null beendet die Bau-Phase. */
  startBuild(type: ItemType | null, onPlace: (p: { pos: Vec3; normal: Vec3; yaw: number }) => void = () => {}) {
    if (this.build) {
      this.scene.remove(this.build.preview);
      freeGeometry(this.build.preview);
      this.setPatchPreview(null);
      this.ev.onHold?.(null);
    }
    this.build = null;
    this.setFogFar(this.edit ? 260 : 0);
    this.collectAnims();
    if (!type) return;
    this.cancelCharge();
    const preview = this.makePreview(type);
    this.scene.add(preview);
    this.build = { type, yaw: this.yaw, preview, valid: false, hit: null, patchKey: null, patchPreview: null, onPlace };
    this.collectAnims();
    if (this.edit) return;
    this.buildTarget.copy(this.ballMesh.position);
    this.camDist = 14;
    this.pitch = 0.9;
    this.setFogFar(200);
  }

  // ---------- Strecken-Editor ----------

  /** Editor-Modus an (Kamera frei, kein Ball) oder aus */
  setEditMode(hooks: EditHooks | null) {
    this.startBuild(null);
    sfx.setRoll(0, null);
    this.edit = hooks;
    this.menuMode = false;
    this.cancelCharge();
    if (hooks) {
      this.camDist = 28;
      this.pitch = 1.0;
    }
    this.setFogFar(hooks ? 260 : 0);
  }

  get editing() {
    return !!this.edit;
  }

  /** Böden und Strecken, auf denen Gegenstände stehen können */
  get floorObjects(): THREE.Object3D[] {
    return this.placeable;
  }

  /** Bahn im Editor anzeigen, ohne die Kamera zu verstellen */
  editLoad(def: HoleDef) {
    const keep = { yaw: this.yaw, pitch: this.pitch, dist: this.camDist };
    this.loadHole(def);
    Object.assign(this, { yaw: keep.yaw, pitch: keep.pitch, camDist: keep.dist });
    this.ballMesh.visible = false;
    this.aimArrow.hide();
    this.ball.position.set(0, -50, 0);
    this.sunk = true;
    this.sinkAnim = 1;
  }

  // Prüf-Ball: Probeschläge mit der echten Physik, ohne Ton, Effekte und Ereignisse (Suche in editor/solver.ts)
  private quietFx = new Effects();
  private quietMarks = new RollMarks();
  private quiet<T>(fn: () => T): T {
    const { ev, fx, marks, yaw, aimYaw, lastPower } = this;
    const none = () => {};
    this.ev = { onStroke: none, onSunk: none, onPower: none, onBallMove: none };
    this.fx = this.quietFx;
    this.marks = this.quietMarks;
    sfx.silent = true;
    try {
      return fn();
    } finally {
      sfx.silent = false;
      Object.assign(this, { ev, fx, marks, yaw, aimYaw, lastPower });
      this.ballMesh.visible = false;
      this.aimArrow.hide();
      this.club.hide();
    }
  }

  /** Probeschlag vorbereiten, danach probeRun aufrufen, bis er fertig ist */
  probeShot(from: Vec3, yaw: number, power: number) {
    this.quiet(() => {
      this.quietFx.clear();
      this.usedTags.clear();
      this.mirror = 0;
      this.sunk = this.inCup = false;
      this.strokes = 0;
      this.placeBall(new CANNON.Vec3(...from));
      this.aimYaw = yaw;
      this.shoot(power);
    });
  }

  /** Einen Takt des Probeschlags rechnen. out = im Aus oder auf eine Mine gerollt */
  probeStep(t: number): 'rolling' | 'rest' | 'sunk' | 'out' {
    return this.quiet(() => {
      this.step(t);
      if (this.inCup) return 'sunk';
      if (this.strokes > 1 || this.usedTags.size) return 'out';
      return this.moving ? 'rolling' : 'rest';
    });
  }

  get probeBall(): Vec3 {
    const p = this.ball.position;
    return [p.x, p.y, p.z];
  }

  /** Ball nach dem Prüfen wieder aus dem Weg räumen */
  probeEnd() {
    this.shot = this.bestShot = null;
    this.moving = false;
    this.sunk = true;
    this.ball.position.set(0, -50, 0);
    this.ball.velocity.setZero();
  }

  /** Kamera auf einen Punkt richten (Editor) */
  focus(p: Vec3, dist?: number, yaw?: number) {
    this.buildTarget.set(...p);
    if (dist !== undefined) this.camDist = dist;
    if (yaw !== undefined) this.yaw = yaw;
  }

  /** Gelände neben der Bahn (Deko setzen) */
  get ground(): THREE.Object3D | null {
    return this.terrain;
  }

  groundHeight(x: number, z: number): number {
    return this.scenery?.built.heightAt(x, z) ?? GROUND_Y;
  }

  /** Abstand eines Punkts zum Rand der Bahn in Metern (negativ = auf der Bahn) */
  clearance(x: number, z: number): number {
    return this.scenery?.built.clearance(x, z) ?? 0;
  }

  get focusPoint(): Vec3 {
    return [this.buildTarget.x, this.buildTarget.y, this.buildTarget.z];
  }

  /** Strahl von der Maus: Treffer auf Objekten (Standard: Strecke und Böden) */
  pick(clientX: number, clientY: number, objects?: THREE.Object3D[]): THREE.Intersection | null {
    this.setRay(clientX, clientY);
    return this.raycaster.intersectObjects(objects ?? this.placeable, true)[0] ?? null;
  }

  /** Strahl von der Maus: Schnittpunkt mit einer waagrechten Ebene auf Höhe y */
  pickPlane(clientX: number, clientY: number, y: number): THREE.Vector3 | null {
    this.setRay(clientX, clientY);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), out);
  }

  private setRay(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.mouse.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.mouse, this.camera);
  }

  /** 3D-Bild eines Gegenstands im Design der aktuellen Landschaft */
  itemModel(type: ItemType) {
    return itemModel(this.surfaceMats, type);
  }

  thumb(type: ItemType): string {
    return itemThumb(this.renderer, this.surfaceMats, type);
  }

  get building() {
    return !!this.build;
  }

  private makePreview(type: ItemType): THREE.Object3D {
    const g = new THREE.Group();
    const built = buildPieces(previewPieces(type), this.surfaceMats);
    updateMovers(built.movers, 0);
    built.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const src = m.material as THREE.Material;
        m.material = src.clone();
        // clone() lässt eigene Shader (Muster der Designs) weg
        m.material.onBeforeCompile = src.onBeforeCompile;
        m.material.customProgramCacheKey = src.customProgramCacheKey;
        const mat = m.material as THREE.Material & { opacity: number };
        Object.assign(mat, { transparent: true, opacity: Math.min(mat.opacity, 0.7), depthWrite: false });
        m.castShadow = false;
      }
    });
    g.add(built.group);
    return g;
  }

  /** Mausposition → Punkt auf der Strecke */
  private updateBuildHit(clientX: number, clientY: number) {
    if (!this.build) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.mouse.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    // Ventilator & Co. dürfen auch aufs Gelände neben der Strecke
    const targets = ANYWHERE_ITEMS.includes(this.build.type) && this.terrain ? [...this.placeable, this.terrain] : this.placeable;
    const hits = this.raycaster.intersectObjects(targets, false);
    const h = hits[0];
    if (!h || !h.face) {
      this.build.hit = null;
      this.build.preview.visible = false;
      this.setPatchPreview(null);
      return;
    }
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    if (n.y < 0) n.negate();
    this.build.hit = { pos: [h.point.x, h.point.y, h.point.z], normal: [n.x, n.y, n.z] };
    this.build.preview.visible = true;
    // Untergründe nur auf Strecken
    this.setPatchPreview(isTerrain(this.build.type) && h.object.userData.track !== undefined ? this.patchAt(this.build.hit.pos, this.build.type) : null);
    this.refreshPreview();
  }

  /** Bei Eis/Sand das betroffene Stück halbdurchsichtig anzeigen (wandert mit der Maus) */
  private setPatchPreview(patch: { track: number; d0: number; d1: number } | null) {
    const b = this.build;
    const key = b && patch ? this.patchKey(b.type, patch, b.yaw) : null;
    if (!b || b.patchKey === key) return;
    if (b.patchPreview) {
      this.scene.remove(b.patchPreview);
      freeGeometry(b.patchPreview);
    }
    b.patchPreview = null;
    b.patchKey = key;
    if (patch) {
      b.patchPreview = this.patchPreview(b.type, patch, b.yaw);
      b.patchPreview.renderOrder = 100;
      this.scene.add(b.patchPreview);
    }
    this.collectAnims();
  }

  private refreshPreview() {
    const b = this.build;
    if (!b || !b.hit) return;
    const p = new THREE.Vector3(...b.hit.pos);
    const n = new THREE.Vector3(...b.hit.normal);
    const start = new THREE.Vector3(...(this.hole?.start ?? [0, 0, 0]));
    const cup = this.cup;
    b.valid =
      b.type === 'bomb' ||
      (isTerrain(b.type)
        ? b.patchKey !== null
        : n.y > (ANYWHERE_ITEMS.includes(b.type) ? 0.5 : 0.75) && p.distanceTo(start) > KEEP_FREE.start && p.distanceTo(cup) > KEEP_FREE.cup);
    if (!this.edit) this.ev.onHold?.({ type: b.type, pos: b.hit.pos, normal: b.hit.normal, yaw: b.yaw });
    b.preview.position.copy(p);
    b.preview.quaternion
      .setFromUnitVectors(new THREE.Vector3(0, 1, 0), ANYWHERE_ITEMS.includes(b.type) ? new THREE.Vector3(0, 1, 0) : n)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw));
    b.preview.traverse((o) => {
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (m.isMesh && b.type !== 'bomb' && mat.emissive) {
        mat.userData.emissive ??= mat.emissive.getHex();
        mat.emissive.setHex(b.valid ? mat.userData.emissive : 0x990000);
      }
    });
  }

  /** Loch beenden, ohne eingelocht zu haben (z.B. Zeit abgelaufen) */
  forceFinish() {
    this.slowmo.stop();
    this.endShot(false);
    this.cancelCharge();
    this.sunk = true;
    this.moving = false;
    this.ball.velocity.setZero();
    this.ballMesh.visible = false;
    this.aimArrow.hide();
  }

  /** Eigener Ball für den Wiedereinstieg: letzte Ruheposition und Schläge */
  get rest(): { p: Vec3; strokes: number } {
    const r = this.lastRest;
    return { p: [+r.x.toFixed(3), +r.y.toFixed(3), +r.z.toFixed(3)], strokes: this.strokes };
  }

  /** Im laufenden Loch von hier weiterspielen (nach loadHole), auf Wunsch mit Blick zum Loch */
  resume(p: Vec3, strokes: number, faceCup = false) {
    this.tape.drop();
    this.strokes = strokes;
    this.sunk = false;
    this.inCup = false;
    this.sinkAnim = 0;
    this.shot = null;
    this.ballMesh.visible = true;
    this.placeBall(new CANNON.Vec3(...p));
    if (faceCup) this.yaw = this.aimYaw = Math.atan2(p[0] - this.cup.x, p[2] - this.cup.z);
    this.ev.onStroke(strokes);
  }

  /** Kamera folgt dem Ball eines Mitspielers (null = eigener Ball) */
  spectate(id: string | null) {
    this.spectateId = id;
    if (!id) this.setTopView(false);
  }

  private setTopView(on: boolean) {
    if (this.topView && !on) this.setFogFar(0);
    this.topView = on;
  }

  /** Beim Zuschauen zwischen Verfolgerkamera und Blick von oben wechseln */
  toggleTopView(): boolean {
    this.setTopView(!this.topView && !!this.spectateId);
    return this.topView;
  }

  get isTopView() {
    return this.topView;
  }

  /** Ein Mitspieler zielt (nur zur Ansicht) */
  setAim(id: string, yaw: number, power: number) {
    const g = this.ghosts.get(id);
    if (!g) return;
    if (power < 0) {
      if (id === this.spectateId) this.ghostClub.hit();
      g.aim = null;
    } else g.aim = { yaw, power, at: performance.now() };
  }

  private ballColor = '#ffffff';
  private ballSkin: string = DEFAULT_SKIN;
  setBallColor(color: string, skin: string = this.ballSkin) {
    if (color === this.ballColor && skin === this.ballSkin) return;
    this.ballColor = color;
    this.ballSkin = skin;
    (this.ballMesh.material as THREE.Material).dispose();
    this.ballMesh.material = ballMaterial(color, skin);
  }

  /** Bahn als langsam umkreiste Kulisse hinter dem Menü zeigen */
  showcase(def: HoleDef) {
    this.startBuild(null);
    this.loadHole(def);
    sfx.setRoll(0, null);
    this.menuMode = true;
    this.ballMesh.visible = false;
    this.aimArrow.hide();
    this.menuCenter.set((def.start[0] + def.cup[0]) / 2, 0, (def.start[2] + def.cup[2]) / 2);
    this.ball.position.set(0, -50, 0);
  }

  /** Siegerehrung über dem letzten Loch zeigen; endet mit der nächsten Bahn */
  showPodium(players: PodiumPlayer[]) {
    this.removePodium();
    this.stopReplay();
    // über allem, was in der Nähe steht
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    let top = this.cup.y;
    for (const [x, z] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [0, 4.5], [2, 4.5], [-2, 4.5]]) {
      ray.set(new THREE.Vector3(this.cup.x + x, 60, this.cup.z + z), down);
      const hit = ray.intersectObject(this.holeGroup)[0];
      if (hit) top = Math.max(top, hit.point.y);
    }
    this.podium = new Podium(players, this.look.theme.ground[0], new THREE.Vector3(this.cup.x, top + 4.5, this.cup.z));
    this.scene.add(this.podium.group);
    this.placeSun(this.podium.group.position);
    this.ballMesh.visible = false;
    this.setTopView(false);
    for (const o of [this.aimArrow.mesh, this.ghostArrow.mesh, this.ghostClub.group]) o.visible = false;
    this.club.hide();
    this.landing.hide();
    for (const g of this.ghosts.values()) g.mesh.visible = false;
  }

  private removePodium() {
    if (!this.podium) return;
    this.podium.dispose();
    this.podium = null;
    this.tags.hide();
  }

  /** label = Aufschrift für das Schild am Abschlag */
  loadHole(def: HoleDef, label?: TeeLabel) {
    // altes Loch stehen lassen, bis das neue fertig ist, dann weich überblenden
    if (this.hole && !this.edit) {
      this.draw();
      this.fade.hold(this.renderer.domElement);
    }
    this.hidden.clear();
    this.holds.clear();
    this.removePodium();
    this.menuMode = false;
    this.buildPhase = false;
    this.clockOffset = 0;
    this.camDist = 3.2;
    this.pitch = 0.5;
    // Gleiche Strecke wie eben (Chaos-Modus): aufgestellte Gegenstände stehen lassen
    if (this.hole !== def) this.clearItems();
    // Neue Landschaft = neues Design: aufgestellte Gegenstände darin neu bauen (unten, sobald die Strecke steht)
    const rebuild = setDesign((this.edit ? this.editLook : this.look).theme.id) ? [...this.placed.values()].map((p) => p.item) : [];
    if (rebuild.length) this.clearItems();
    this.hole = def;
    for (const b of this.holeBodies) this.world.removeBody(b);
    this.holeBodies = [];
    this.movers = [];
    // Netze der alten Bahn im Grafikspeicher freigeben (die Landschaft räumt showScenery auf)
    if (this.scenery) this.holeGroup.remove(this.scenery.built.group);
    this.holeGroup.traverse((o) => {
      (o as THREE.Mesh).geometry?.dispose();
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    this.holeGroup.clear();

    const ready = this.edit ? null : this.next.take(def, this.look);
    const built = ready?.built ?? buildHole(def, this.surfaceMats);
    for (const b of built.bodies) this.world.addBody(b);
    this.holeBodies = built.bodies;
    this.baseSurfaces = new Map(built.surfaceOf).set(this.lid.body, SURFACES.grass);
    this.baseBouncy = built.bouncy;
    this.baseMovers = built.movers;
    this.baseZones = built.zones;
    this.placeable = built.placeable;
    this.tracks = built.tracks;
    if (rebuild.length) this.setItems(rebuild);
    else this.indexItems();
    this.realCup = built.realCup;
    this.lid.place({ x: def.cup[0], y: def.cup[1], z: def.cup[2] });
    this.holeGroup.add(built.group);
    this.showScenery(def, built, ready);
    this.showSign(def, label);
    this.holeAnims = [];
    this.fades = [];
    this.inTunnel = [];
    built.group.traverse((o) => {
      if (typeof o.userData.fade === 'function') this.fades.push(o.userData.fade);
      if (typeof o.userData.shake === 'function') this.shakeFlag = o.userData.shake;
      if (typeof o.userData.inside === 'function') this.inTunnel.push(o.userData.inside);
      if (typeof o.userData.update === 'function') this.holeAnims.push(o.userData.update);
    });
    this.fx.clear();
    this.mirror = 0;
    this.ev.onMirror?.(0);
    this.usedTags.clear();
    this.setPowerups(null);
    this.held = null;
    this.bananaReady = false;
    this.angel = false;
    this.shield.active = false;
    this.shield.release();
    this.catOn = false;
    this.removeCat();
    this.shaky = 0;
    this.fogShots = 0;
    this.bouncyShots = 0;
    this.lidShots = 0;
    this.blind = 0;
    this.lastBlind = false;
    this.setShotFx([]);
    if (this.freecam) {
      this.freecam = null;
      this.ev.onFreecam?.(false);
    }
    this.emitPowerups();
    for (const g of this.ghosts.values()) {
      g.armed = false;
      g.aim = null;
    }
    this.marks.clear();
    this.dirt.clear();
    this.groundNormal.set(0, 1, 0);
    this.wet.clear();
    this.shake.reset();
    this.peek = 0;
    this.low = 0;
    this.lap = 0;
    this.camFree = 1;
    this.setTopView(false);
    this.ghostArrow.hide();
    this.ghostClub.hide();
    this.club.hide();
    this.landing.hide();
    this.dots.visible = false;
    this.cup.set(...def.cup);
    this.stopReplay();
    this.shot = null;
    this.bestShot = null;
    this.slowmo.reset();
    this.tags.hide();
    this.route = longRoute(def, built.tracks);
    this.tape.begin();

    // Ball auf den Start
    this.strokes = 0;
    this.sunk = false;
    this.inCup = false;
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
    // Kamera gleich an den Abschlag stellen, statt vom alten Loch herüberzufliegen
    if (!this.edit) this.updateCamera(1);
  }

  /** Aufschrift am Abschlag erneuern, z.B. wenn die Rekorde geladen sind */
  relabel(label: TeeLabel) {
    if (this.hole) this.showSign(this.hole, label);
  }

  private showSign(def: HoleDef, label?: TeeLabel) {
    this.sign?.group.removeFromParent();
    this.sign?.dispose();
    this.sign = null;
    const at = this.scenery?.built.sign;
    if (!label || !at) return;
    this.sign = teeSign(label, Math.max(0.5, def.start[1] + 0.35 - at.y));
    this.sign.group.position.set(at.x, at.y, at.z);
    this.sign.group.rotation.y = at.yaw;
    this.holeGroup.add(this.sign.group);
  }

  /** Versteckten Golfball in die Landschaft legen (nach loadHole) */
  hideBall(seed: number, onFound: () => void, place?: [number, number]) {
    if (this.scenery && this.terrain && this.hole) this.hidden.hide(this.hole, this.tracks, this.scenery.built.group, this.terrain, seed, onFound, place);
  }

  /** Bau-Phase (nach loadHole): Ball ruht, Panzer schießen nicht, niemand kann schlagen. Endet mit loadHole. */
  startBuildPhase() {
    this.buildPhase = true;
    this.aimArrow.hide();
  }

  // ---------- Landschaft ----------

  /** Landschaft für die nächsten Bahnen festlegen (vor loadHole aufrufen) */
  setScenery(look: SceneryPick) {
    this.look = look;
    music.setLandscape(look.theme.id);
    ambience.setLandscape(look.theme.id);
  }

  /** Landschaft, in der gerade gespielt wird */
  get themeId() {
    return this.look.theme.id;
  }

  /** Dieses Loch kommt als Nächstes: schon bauen, während noch gespielt wird (nach loadHole) */
  preload(def: HoleDef, look: SceneryPick) {
    this.next.start(def, look);
  }

  private showScenery(def: HoleDef, built: BuiltHole, ready: Ready | null) {
    const look = this.edit ? this.editLook : this.look;
    const key = `${look.theme.id}|${look.seed}|${!!look.light}`;
    // Bau-Phase und Runde danach nutzen dieselbe Landschaft: nicht neu bauen
    const old = this.scenery;
    if (!old || old.key !== key) this.applyLook(look);
    if (!old || old.key !== key || old.def !== def) {
      old?.built.dispose();
      this.scenery = { key, def, built: ready?.scenery ?? buildScenery(def, built, look) };
      this.scenery.built.enter();
      this.scenery.built.setDensity(this.plants);
    } else ready?.scenery.dispose();
    this.holeGroup.add(this.scenery!.built.group);
    this.terrain = this.scenery!.built.terrain;
  }

  private applyLook(look: SceneryPick) {
    const t = look.theme;
    this.backdrop.set(look);
    this.post.setTheme(t.id);
    (this.scene.background as THREE.Color).setHex(t.sky.horizon);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(t.sky.horizon);
    fog.near = t.fog[0];
    if (!this.edit) fog.far = t.fog[1];
    this.fogApplied = false;
    this.hemi.color.setHex(t.hemi.sky);
    this.hemi.groundColor.setHex(t.hemi.ground);
    this.hemi.intensity = t.hemi.intensity;
    this.sun.color.setHex(t.sun.color);
    this.sun.intensity = t.sun.intensity;
  }

  /** Sichtweite, 0 = Standard der Landschaft */
  private setFogFar(far: number) {
    (this.scene.fog as THREE.Fog).far = far || this.look.theme.fog[1];
  }

  /** Boden und feste Gegenstände, um die die Kamera herum muss (Banden sind niedrig genug) */
  private collectCamBodies() {
    this.camBodies = this.holeBodies.filter((b) => !this.baseBouncy.has(b) && !this.moverBodies.has(b));
    for (const p of this.placed.values()) this.camBodies.push(...p.built.bodies.filter((b) => !this.moverBodies.has(b)));
  }

  private updateBackdrop(t: number) {
    this.scenery?.built.update(t, this.replay?.mesh.position ?? this.ballMesh.position);
    this.backdrop.update(t, this.camera.position, !this.fogApplied);
  }

  private placeBall(p: CANNON.Vec3) {
    this.ball.position.copy(p);
    this.ball.velocity.setZero();
    this.ball.angularVelocity.setZero();
    this.lastRest.copy(p);
    this.prevPos.copy(p);
    this.ballMesh.position.set(p.x, p.y, p.z);
    this.trap = null;
    this.shield.release();
    this.scratched.clear();
    this.moving = false;
    this.tube = null;
    this.rim = null;
    this.fake = null;
    if (this.shotFx.length || this.lid.shut) {
      this.setShotFx([]);
      this.emitPowerups();
    }
    this.spinTime = 0;
    this.waveTime = 0;
    this.onWave = null;
    this.dirt.clear();
    // nichts vom letzten Flug mitnehmen (Ölspur, Raketenrauch, Zonen)
    this.physAcc = 0;
    this.oilTimer = 0;
    this.rocketTimer = 0;
    this.airTime = 0;
    this.slowTime = 0;
    this.reversals = 0;
    this.lastDir = null;
    this.zonesIn.clear();
  }

  // ---------- Mitspieler ----------

  /** sentAt = Uhr des Absenders in Sekunden */
  setGhost(id: string, color: string, pos: [number, number, number] | null, skin?: string, name?: string, sentAt?: number) {
    let g = this.ghosts.get(id);
    if (!g) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 14), ballMaterial(color, skin, 0.9));
      mesh.castShadow = true;
      this.scene.add(mesh);
      g = { mesh, target: new THREE.Vector3(), vel: new THREE.Vector3(), hitAt: 0, armed: false, waiting: false, look: `${color}|${skin}`, color, name: '', aim: null, motion: new GhostMotion(), fade: 0 };
      this.ghosts.set(id, g);
    } else if (pos && g.look !== `${color}|${skin}`) {
      g.look = `${color}|${skin}`;
      g.color = color;
      (g.mesh.material as THREE.Material).dispose();
      g.mesh.material = ballMaterial(color, skin, 0.9);
    }
    if (name) g.name = name;
    if (!pos) {
      g.mesh.visible = false;
      return;
    }
    // liegt noch auf dem Startpunkt: weiter neben dem Abschlag zeigen
    if (g.waiting && this.hole && Math.hypot(pos[0] - this.hole.start[0], pos[2] - this.hole.start[2]) < 0.15) return;
    if (!g.mesh.visible || g.waiting) {
      g.waiting = false;
      g.mesh.position.set(...pos);
      g.vel.set(0, 0, 0);
      g.motion.reset(pos);
      g.armed = false;
    } else g.motion.push(pos, now(), sentAt);
    g.mesh.visible = true;
    g.target.set(...pos);
  }

  /**
   * Zu Beginn eines Lochs (nach loadHole): Mitspieler warten nebeneinander am Abschlag, bis ihr erster Schlag
   * eintrifft. Ihr Ball liegt in Wirklichkeit auf demselben Startpunkt wie der eigene.
   */
  lineUp(others: { id: string; color: string; skin?: string; name: string }[]) {
    if (!this.hole) return;
    const [x, y, z] = this.hole.start;
    const right = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
    others.forEach((p, i) => {
      // abwechselnd rechts und links: 0.3, -0.3, 0.6, -0.6 ...
      const d = 0.3 * (Math.floor(i / 2) + 1) * (i % 2 ? -1 : 1);
      this.setGhost(p.id, p.color, [x + right.x * d, y + BALL_R, z + right.z * d], p.skin, p.name);
      this.ghosts.get(p.id)!.waiting = true;
    });
  }

  /**
   * Zusammenstöße mit Mitspielern. Wer schneller ist, rechnet den Stoß aus: der eigene Ball gibt sein
   * Tempo ab, der getroffene Ball bekommt es per Nachricht (onHit). Erst scharf, wenn sich die Bälle
   * einmal getrennt haben (gemeinsamer Start), und ohne Physik-Körper, damit nichts auseinander drückt.
   */
  private collideGhosts() {
    if (!this.bumps) return;
    const me = this.ball.position;
    const v = this.ball.velocity;
    const now = performance.now();
    for (const [id, g] of this.ghosts) {
      if (!g.mesh.visible || g.waiting || !this.hole || this.sunk || this.menuMode) continue;
      const p = g.mesh.position;
      const dx = me.x - p.x, dy = me.y - p.y, dz = me.z - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (!g.armed) {
        if (d > BALL_R * 2 + 0.05) g.armed = true;
        continue;
      }
      if (d >= BALL_R * 2 || d < 1e-4 || now - g.hitAt < 250) continue;
      const n = new THREE.Vector3(dx, 0, dz);
      if (n.lengthSq() < 1e-8) continue;
      n.normalize();
      const vrel = (v.x - g.vel.x) * n.x + (v.z - g.vel.z) * n.z;
      if (vrel > -0.05) continue;
      // nur der schnellere Ball rechnet, sonst würde der Stoß doppelt gezählt
      if (Math.hypot(v.x, v.z) + 0.05 < Math.hypot(g.vel.x, g.vel.z)) continue;
      g.hitAt = now;
      const k = ((1 + 0.9) / 2) * vrel;
      v.x -= k * n.x;
      v.z -= k * n.z;
      this.ball.angularVelocity.set(v.z / BALL_R, 0, -v.x / BALL_R);
      // aus dem anderen Ball herausschieben
      const push = BALL_R * 2 - d + 0.002;
      me.x += n.x * push;
      me.z += n.z * push;
      this.tape.mark();
      this.moving = true;
      this.slowTime = 0;
      this.ev.onHit?.(id, [+(k * n.x).toFixed(3), 0, +(k * n.z).toFixed(3)]);
      this.ev.onStat?.('bumpGiven');
      sfx.play('bonk', Math.min(1, -vrel / 5));
    }
  }

  /** Beim Zielen werden Bälle durchsichtig, die zwischen Kamera und Ball oder in Schussrichtung liegen */
  private fadeGhosts(dt: number) {
    const aiming = this.canShoot() && !this.spectateId && !this.build && !this.edit;
    const ball = this.ballMesh.position;
    const ahead = new THREE.Vector3(ball.x - Math.sin(this.aimYaw) * 2.5, ball.y, ball.z - Math.cos(this.aimYaw) * 2.5);
    const views = [new THREE.Line3(this.camera.position, ball), new THREE.Line3(ball, ahead)];
    const near = new THREE.Vector3();
    for (const g of this.ghosts.values()) {
      if (!g.mesh.visible) continue;
      const p = g.mesh.position;
      const blocks = aiming && views.some((l) => l.closestPointToPoint(p, true, near).distanceTo(p) < IN_THE_WAY);
      g.fade += ((blocks ? 1 : 0) - g.fade) * Math.min(1, dt * 9);
      const mat = g.mesh.material as THREE.Material;
      mat.opacity = 0.9 - 0.72 * g.fade;
      mat.depthWrite = g.fade < 0.3;
    }
  }

  /** Schweife der Mitspieler */
  private ghostTrails(dt: number) {
    this.ghostTrailAt += dt;
    if (this.ghostTrailAt < 0.03) return;
    this.ghostTrailAt = 0;
    for (const [id, g] of this.ghosts) {
      if (!g.mesh.visible || g.waiting) continue;
      const { trail } = this.styleOf(id);
      if (g.vel.length() > trailSpeed(trail)) emitTrail(this.fx, trail, g.mesh.position, new THREE.Color(g.color));
    }
  }

  /** Von einem Mitspieler getroffen: Rückstoß übernehmen */
  receiveHit(dv: [number, number, number]) {
    if (!this.bumps || !this.hole || this.sunk || this.buildPhase) return;
    const v = this.ball.velocity;
    v.x += dv[0];
    v.y += Math.max(0, dv[1]);
    v.z += dv[2];
    this.ball.angularVelocity.set(v.z / BALL_R, 0, -v.x / BALL_R);
    this.moving = true;
    this.slowTime = 0;
    this.reversals = 0;
    this.lastDir = null;
    this.cancelCharge();
    this.ev.onStat?.('bumpTaken');
    sfx.play('bonk', Math.min(1, Math.hypot(dv[0], dv[2]) / 5));
  }

  removeGhost(id: string) {
    const g = this.ghosts.get(id);
    if (g) {
      this.scene.remove(g.mesh);
      this.ghosts.delete(id);
      this.tags.remove(id);
    }
  }

  // ---------- Fortschritt ----------

  /** Länge des Wegs bis zum Loch, null auf kurzen Bahnen */
  get routeLength(): number | null {
    return this.route?.length ?? null;
  }

  /** Meter bis zum Loch für einen Mitspieler (ohne id: eigener Ball). Wer noch nicht geschlagen hat, steht am Start. */
  distanceLeft(id?: string): number {
    if (!this.route) return 0;
    if (!id) return this.route.remaining(this.ballMesh.position);
    const g = this.ghosts.get(id);
    return g?.mesh.visible ? this.route.remaining(g.target) : this.route.length;
  }

  /** Namen über den Bällen der Mitspieler */
  private updateTags() {
    const el = this.renderer.domElement;
    if (this.buildPhase) return this.tags.update(this.holds.tags(), this.camera, el.clientWidth, el.clientHeight, (this.scene.fog as THREE.Fog).far);
    if (this.build || this.replay) return this.tags.hide();
    const targets = [...this.ghosts].filter(([, g]) => g.mesh.visible && g.name && g.fade < 0.5).map(([id, g]) => ({ id, name: g.name, color: g.color, pos: g.mesh.position }));
    this.tags.update(targets, this.camera, el.clientWidth, el.clientHeight, (this.scene.fog as THREE.Fog).far);
  }

  /** Rollt der eigene Ball gleich knapp ans Loch? Dann Zeitlupe */
  private checkSlowmo() {
    const p = this.ball.position;
    const v = this.ball.velocity;
    const dx = this.cup.x - p.x;
    const dz = this.cup.z - p.z;
    if (this.slowmo.active) {
      // vorbei gerollt oder liegen geblieben
      if (!this.moving || (dx * v.x + dz * v.z < 0 && Math.hypot(dx, dz) > 0.5)) this.slowmo.stop();
      return;
    }
    if (!this.shot || !this.moving || this.airTime > 0 || Math.abs(p.y - this.cup.y) > 0.3) return;
    // dazu kommt die Dämpfung der Physik, die mit dem Tempo wächst
    const decel = (this.lastGround ?? SURFACES.grass).rollDecel + 0.2 * Math.hypot(v.x, v.z);
    this.slowmo.tryStart({ dx, dz, vx: v.x, vz: v.z, decel, from: this.shot.from });
  }

  // ---------- Eingabe ----------

  private canShoot() {
    return !!this.hole && !this.menuMode && !this.moving && !this.sunk && !this.freecam && !this.replay && !this.buildPhase;
  }

  /** Was der Spieler gerade tun kann (für die Tipps im Spiel) */
  get situation(): 'aim' | 'charge' | 'banana' | 'freecam' | null {
    if (this.paused || this.build || this.edit || this.menuMode || this.replay) return null;
    if (this.freecam) return 'freecam';
    if (this.drag === 'charge') return 'charge';
    if (this.moving && !this.sunk && this.held === 'banana' && this.bananaReady) return 'banana';
    return this.canShoot() ? 'aim' : null;
  }

  /** Bild zeichnen, samt Leuchten, Schatten in Ecken und Farbstimmung */
  private draw() {
    this.post.focus = this.podium ? this.camera.position.distanceTo(this.podium.group.position) + 2 : 0;
    this.post.render(this.scene, this.camera, (this.scene.fog as THREE.Fog).far);
  }

  setEffects(on: boolean) {
    this.post.setEnabled(on);
  }

  /** Pflanzendichte, 1 = normal */
  setPlants(k: number) {
    this.plants = k;
    this.scenery?.built.setDensity(k);
  }

  setShadows(on: boolean) {
    this.sun.castShadow = on;
  }

  /** Anteil der vollen Bildschirmauflösung (1 = scharf) */
  setResolution(scale: number) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * scale);
  }

  /** Freecam an/aus */
  toggleFreecam() {
    if (this.build || this.edit || this.menuMode || !this.hole) return;
    if (this.freecam) {
      this.freecam = null;
      this.camDist = 3.2;
    } else {
      this.cancelCharge();
      this.freecam = this.ballMesh.position.clone();
      this.camDist = 6;
    }
    this.ev.onFreecam?.(!!this.freecam);
  }

  /** Aufladen abbrechen. Gibt true zurück, wenn gerade aufgeladen wurde. */
  cancelCharge(): boolean {
    const was = this.drag === 'charge';
    if (was) this.drag = 'none';
    this.club.hide();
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
      this.idle = 0;
      if (this.paused || this.menuMode) return;
      // Bau-Phase: Linksklick (oder Tippen) stellt den Gegenstand ab
      if (this.build && (e.button === 0 || e.pointerType === 'touch')) {
        this.updateBuildHit(e.clientX, e.clientY);
        const b = this.build;
        if (b.hit && b.valid) {
          const placed = { pos: b.hit.pos, normal: b.hit.normal, yaw: b.yaw };
          this.startBuild(null);
          b.onPlace(placed);
        }
        return;
      }
      // Während des Aufladens bricht ein Rechtsklick den Schuss ab
      if (this.drag === 'charge') {
        if (e.button === 2) this.cancelCharge();
        return;
      }
      if (this.drag !== 'none') return;
      // Editor: Linksklick gehört dem Editor
      if (this.edit && e.button === 0 && e.pointerType !== 'touch') {
        if (this.edit.down(e)) {
          el.setPointerCapture(e.pointerId);
          this.dragPointer = e.pointerId;
          this.drag = 'edit';
        }
        return;
      }

      if (e.button === 0 && !this.edit) {
        this.setRay(e.clientX, e.clientY);
        if (this.hidden.take(this.raycaster.ray, this.time())) return;
      }

      let mode: 'look' | 'charge' | null = null;
      if (e.pointerType === 'touch') {
        const b = this.ballOnScreen();
        const near = Math.hypot(e.clientX - b.x, e.clientY - b.y) < 90;
        if (near && !this.build && !this.edit && this.moving) this.dropBanana();
        mode = near && this.canShoot() ? 'charge' : 'look';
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
      if (this.build && this.drag !== 'look') this.updateBuildHit(e.clientX, e.clientY);
      if (this.edit && !this.build && this.drag !== 'look') this.edit.move(e, this.drag === 'edit' && e.pointerId === this.dragPointer);
      if (e.pointerId !== this.dragPointer || this.drag === 'none' || this.drag === 'edit') return;
      // Rechte Taste zusätzlich gedrückt (Akkord-Klick) → Aufladen abbrechen
      if (this.drag === 'charge' && e.pointerType === 'mouse' && e.buttons & 2) {
        this.cancelCharge();
        return;
      }
      const dx = e.clientX - this.pointerStart.x;
      const dy = e.clientY - this.pointerStart.y;
      if (this.drag === 'look') {
        this.yaw = this.pointerStart.yaw - dx * 0.006 * this.lookSpeed * this.mirrorSign;
        this.pitch = Math.max(0.12, Math.min(1.35, this.pointerStart.pitch + dy * 0.005 * this.lookSpeed));
      } else {
        // Nur die Schussrichtung dreht sich, die Kamera bleibt stehen
        this.aimYaw = this.pointerStart.yaw - dx * 0.004 * this.aimSpeed * this.mirrorSign;
        this.power = Math.max(0, Math.min(1, dy / 170));
        this.ev.onPower(this.power, this.blind > 0);
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.dragPointer) return;
      // vom System unterbrochen (z.B. Wischgeste): kein Schlag
      if (e.type === 'pointercancel') this.cancelCharge();
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      this.dragPointer = -1;
      if (this.drag === 'edit') this.edit?.up(e);
      if (this.drag === 'charge' && this.power > 0.03 && this.canShoot()) this.shoot(this.power);
      this.club.hide();
      this.drag = 'none';
      this.power = 0;
      this.ev.onPower(0);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      const max = this.edit ? 90 : this.build || this.freecam ? 45 : 9;
      this.camDist = Math.max(1.5, Math.min(max, this.camDist * (1 + e.deltaY * 0.001)));
    });
    window.addEventListener('keydown', (e) => {
      const key = keyOf(e);
      this.keys.add(key);
      this.idle = 0;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (key === 'f' && !this.build && !this.edit && !this.paused) this.dropBanana();
      if (key === ' ' && this.freecam) e.preventDefault();
      if (key === 'c' && !this.paused && !(e.target instanceof HTMLInputElement)) this.toggleFreecam();
      // Gegenstand drehen
      if (this.build && ['q', 'e', 'r'].includes(key)) {
        this.build.yaw += (key === 'q' ? 1 : -1) * (Math.PI / 8);
        this.refreshPreview();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(keyOf(e)));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private shoot(power: number) {
    this.lastPower = power;
    this.rimUsed = false;
    this.club.hit();
    this.ev.onAim?.(this.aimYaw, -1);
    // Leichter Ball: schon wenig Kraft bringt ihn gut ins Rollen
    let speed = (power * 8 + power * power * MAX_SPEED * 0.55) * 0.8;
    const aim = this.aimYaw + this.aimWobble;
    const dir = new THREE.Vector3(-Math.sin(aim), 0, -Math.cos(aim));
    // Kamera schaut nach dem Schlag in Schussrichtung
    this.yaw = aim;
    const held = this.held;
    if (this.shaky > 0) this.shaky--;
    this.lastBlind = this.blind > 0;
    if (this.blind > 0) this.blind--;
    if (held === 'power') {
      // POWER Schlag: deutlich mehr als das normale Maximum
      speed = speed * 1.6 + 1.5;
      sfx.play('power');
      this.ev.onFun?.('POWER Schlag!');
    }
    if (this.fogShots > 0) this.fogShots--;
    const fx: ShotFx[] = [];
    if (this.bouncyShots > 0) {
      this.bouncyShots--;
      fx.push('bouncy');
    }
    if (this.lidShots > 0) {
      this.lidShots--;
      fx.push('lid');
    }
    this.setShotFx(fx);
    if (held === 'lob') {
      // Lupfer: gleiche Stärke, aber schräg nach oben
      const a = THREE.MathUtils.degToRad(42);
      this.ball.velocity.set(dir.x * speed * Math.cos(a), speed * Math.sin(a), dir.z * speed * Math.cos(a));
      this.ball.angularVelocity.set(0, 0, 0);
      sfx.play('whoosh', 0.6);
    } else {
      this.ball.velocity.set(dir.x * speed, 0, dir.z * speed);
      // Ball startet direkt rollend (statt rutschend), so geht keine Energie durchs Anrutschen verloren
      this.ball.angularVelocity.set((dir.z * speed) / BALL_R, 0, (-dir.x * speed) / BALL_R);
    }
    this.bananaReady = held === 'banana';
    this.spinTime = 0;
    this.waveTime = 0;
    this.scratched.clear();
    if (held && !this.bananaReady) this.held = null;
    this.emitPowerups();
    this.idle = 0;
    this.slowmo.arm();
    this.crowd.arm(Math.hypot(this.ball.position.x - this.cup.x, this.ball.position.z - this.cup.z));
    this.pinned.time = 0;
    this.trap = null;
    this.lastRest.copy(this.ball.position);
    this.moving = true;
    this.slowTime = 0;
    this.reversals = 0;
    this.lastDir = null;
    if (!sfx.silent) this.tape.shot(this.ball, this.shotFx);
    this.strokes++;
    this.ev.onStroke(this.strokes);
    this.endShot(false);
    {
      const bp = this.ball.position;
      this.shot = { path: [+bp.x.toFixed(2), +bp.y.toFixed(2), +bp.z.toFixed(2)], dt: REC_DT, sunk: false, walls: 0, air: 0, length: 0, from: Math.hypot(bp.x - this.cup.x, bp.z - this.cup.z), stroke: this.strokes, acc: 0, oob: false };
    }
    sfx.play('putt', 0.4 + power * 0.6);
    {
      const bp = this.ball.position;
      this.fx.hit(new THREE.Vector3(bp.x, bp.y - BALL_R + 0.01, bp.z), dir, power);
    }
    // Bierfass: gespiegelte Steuerung zählt Schläge herunter
    if (this.mirror > 0) {
      this.mirror--;
      this.ev.onMirror?.(this.mirror);
    }
  }

  // ---------- Schlag-Aufnahme und Wiederholung ----------

  private recordShot(dt: number) {
    const sh = this.shot;
    if (!sh) return;
    const p = this.ball.position;
    if (this.airTime > 0) sh.air += dt;
    sh.acc += dt;
    if (sh.acc < REC_DT) return;
    sh.acc -= REC_DT;
    const n = sh.path.length;
    sh.length += Math.hypot(p.x - sh.path[n - 3], p.y - sh.path[n - 2], p.z - sh.path[n - 1]);
    if (n / 3 < REC_MAX) sh.path.push(+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2));
  }

  /** Schlag beenden und bewerten: eingelocht und lang zählt viel, Banden und Flugzeit geben Extrapunkte */
  private endShot(sunk: boolean) {
    const sh = this.shot;
    if (!sh) return;
    this.shot = null;
    const p = this.ball.position;
    sh.sunk = sunk;
    if (sunk) sh.path.push(+this.cup.x.toFixed(2), +p.y.toFixed(2), +this.cup.z.toFixed(2));
    else if (!sh.oob) sh.path.push(+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2));
    // lange Schläge ausdünnen, damit die Nachricht klein bleibt
    while (sh.path.length / 3 > 360) {
      const thin: number[] = [];
      for (let i = 0; i < sh.path.length; i += 6) thin.push(sh.path[i], sh.path[i + 1], sh.path[i + 2]);
      const last = sh.path.length - 3;
      if (last % 6 !== 0) thin.push(sh.path[last], sh.path[last + 1], sh.path[last + 2]);
      sh.path = thin;
      sh.dt *= 2;
    }
    if (sh.path.length < 6) return;
    let score = sh.length + sh.walls * 1.5 + sh.air * 3;
    if (sunk) score += 15 + sh.from * 4 + (sh.stroke === 1 ? 40 : 0);
    if (sh.oob) score *= 0.4;
    const rec: ShotRecord = { path: sh.path, dt: sh.dt, sunk, walls: sh.walls, air: +sh.air.toFixed(2), length: +sh.length.toFixed(1), from: +sh.from.toFixed(1), stroke: sh.stroke, score: +score.toFixed(1) };
    this.ev.onShotEnd?.(rec);
    this.ev.onStat?.('distance', rec.length);
    this.ev.onStat?.('longest', rec.length);
    if (rec.air > 0) this.ev.onStat?.('air', rec.air);
    if (!this.bestShot || rec.score > this.bestShot.score) this.bestShot = rec;
  }

  /** Bester Schlag des aktuellen Lochs (oder null) */
  getBestShot(): ShotRecord | null {
    return this.bestShot;
  }

  get replaying() {
    return !!this.replay;
  }

  /** Schlag als Wiederholung abspielen; Kamera fährt hinter dem Ball her */
  playReplay(shot: ShotRecord, color: string, skin: string | undefined, onDone: () => void, style: BallStyle = {}) {
    this.stopReplay();
    if (!this.hole || shot.path.length < 6) return onDone();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), ballMaterial(color, skin));
    mesh.castShadow = true;
    mesh.position.set(shot.path[0], shot.path[1], shot.path[2]);
    this.scene.add(mesh);
    const frames = shot.path.length / 3;
    const dur = frames * shot.dt;
    // lange Schläge schneller abspielen, damit niemand ewig wartet
    const speed = dur > REPLAY_MAX ? dur / REPLAY_MAX : 1;
    const dx = shot.path[3 * Math.min(frames - 1, 8)] - shot.path[0];
    const dz = shot.path[3 * Math.min(frames - 1, 8) + 2] - shot.path[2];
    const dir = new THREE.Vector3(dx, 0, dz);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    this.replay = { mesh, path: shot.path, dt: shot.dt, t: -0.6, sunk: shot.sunk, stroke: shot.stroke, speed, dir, color: new THREE.Color(color), style, cupDone: false, saved: { yaw: this.yaw, pitch: this.pitch, camDist: this.camDist, spectate: this.spectateId }, onDone };
    this.spectateId = null;
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.pitch = 0.42;
    this.camDist = 2.8;
    this.camera.position.set(mesh.position.x - dir.x * 3, mesh.position.y + 1.4, mesh.position.z - dir.z * 3);
    this.cancelCharge();
  }

  stopReplay() {
    const r = this.replay;
    if (!r) return;
    this.replay = null;
    this.scene.remove(r.mesh);
    (r.mesh.material as THREE.Material).dispose();
    r.mesh.geometry.dispose();
    this.yaw = r.saved.yaw;
    this.pitch = r.saved.pitch;
    this.camDist = r.saved.camDist;
    this.spectateId = r.saved.spectate;
    r.onDone();
  }

  /** Wiederholung ein Bild weiter; gibt die Position für die Kamera zurück */
  private updateReplay(dt: number) {
    const r = this.replay!;
    r.t += dt * (r.t < 0 ? 1 : r.speed);
    const frames = r.path.length / 3;
    const end = (frames - 1) * r.dt;
    const at = Math.max(0, Math.min(end, r.t));
    const f = at / r.dt;
    const i = Math.min(frames - 2, Math.floor(f));
    const k = f - i;
    const P = r.path;
    const prev = r.mesh.position.clone();
    r.mesh.position.set(P[3 * i] + (P[3 * i + 3] - P[3 * i]) * k, P[3 * i + 1] + (P[3 * i + 4] - P[3 * i + 1]) * k, P[3 * i + 2] + (P[3 * i + 5] - P[3 * i + 2]) * k);
    const move = r.mesh.position.clone().sub(prev);
    const horiz = Math.hypot(move.x, move.z);
    if (horiz > 1e-4) {
      // Ball rollt sichtbar
      const axis = new THREE.Vector3(move.z, 0, -move.x).normalize();
      r.mesh.rotateOnWorldAxis(axis, horiz / BALL_R);
      const d = new THREE.Vector3(move.x, 0, move.z).normalize();
      r.dir.lerp(d, Math.min(1, dt * 2.5)).normalize();
      if (horiz / dt > trailSpeed(r.style.trail) && (this.trailAt += dt) > 0.02) {
        this.trailAt = 0;
        emitTrail(this.fx, r.style.trail, r.mesh.position, r.color);
      }
    }
    // Kamera schwenkt langsam hinter den Ball
    const want = Math.atan2(-r.dir.x, -r.dir.z);
    let diff = want - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.yaw += diff * Math.min(1, dt * 2);
    if (r.t > end) {
      if (r.sunk) {
        const sink = Math.min(1, (r.t - end) * 3);
        r.mesh.position.lerp(new THREE.Vector3(this.cup.x, this.cup.y - CUP_DEPTH + BALL_R, this.cup.z), sink);
        if (!r.cupDone) {
          r.cupDone = true;
          if (this.hole) {
            playSunk(r.style.tone, r.stroke, this.hole.par);
            this.crowd.sunk(r.stroke, this.hole.par, 0.6);
          }
          playCupEffect(this.fx, r.style.cup, new THREE.Vector3(this.cup.x, this.cup.y + 0.1, this.cup.z));
        }
      }
      if (r.t > end + 1.6) this.stopReplay();
    }
    return r.mesh.position;
  }

  /** -1 = Steuerung links/rechts vertauscht (Bierfass) */
  private get mirrorSign() {
    return this.mirror > 0 ? -1 : 1;
  }

  /** Explosion an einer Stelle zeigen (z.B. Mine eines Mitspielers, Bombe) */
  explodeAt(pos: Vec3, scale = 1) {
    this.fx.explode(new THREE.Vector3(...pos), scale);
    this.rattle(new THREE.Vector3(...pos), scale);
    sfx.play('boom', scale);
  }

  /** Kamera wackelt, je näher die Explosion, desto mehr */
  private rattle(at: THREE.Vector3, strength: number) {
    if (!sfx.silent) this.shake.add(strength, this.camera.position.distanceTo(at));
  }

  // ---------- Spielschleife ----------

  /** time = Zeitstempel des Bildes: gleichmäßiger als die Uhrzeit beim Aufruf */
  private tick(time = performance.now()) {
    const dt = this.frozenAt !== null ? 0 : THREE.MathUtils.clamp((time - this.lastTick) / 1000, 0, 0.05);
    this.lastTick = time;

    if ((this.build || this.freecam || this.edit) && !this.paused) {
      // Kamera frei über die Strecke bewegen (Bau-Phase, Editor und Freecam)
      const target = this.build || this.edit ? this.buildTarget : this.freecam!;
      const k = (n: string, m: string) => (this.keys.has(n) || this.keys.has(m) ? 1 : 0);
      const fwd = k('w', 'arrowup') - k('s', 'arrowdown');
      const side = k('d', 'arrowright') - k('a', 'arrowleft');
      const speed = (6 + this.camDist) * dt * (this.keys.has('shift') && (this.build || this.edit) ? 2 : 1);
      target.x += (-Math.sin(this.yaw) * fwd + Math.cos(this.yaw) * side) * speed;
      target.z += (-Math.cos(this.yaw) * fwd - Math.sin(this.yaw) * side) * speed;
      if (this.freecam) target.y += (k(' ', 'e') - k('shift', 'q')) * speed * 0.7;
    } else if (!this.paused) {
      const turn = ((this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0) - (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0)) * this.mirrorSign;
      if (this.drag === 'charge') this.aimYaw += turn * dt * 1.2;
      else this.yaw += turn * dt * 1.8;
    }
    if (this.drag !== 'charge') this.aimYaw = this.yaw;

    if (this.menuMode) {
      this.menuAngle += dt * 0.12;
      updateMovers(this.movers, now());
      for (const a of this.holeAnims) a(now());
      const c = this.menuCenter;
      this.camera.position.set(c.x + Math.sin(this.menuAngle) * 15, 8, c.z + Math.cos(this.menuAngle) * 15);
      this.camera.lookAt(c.x, 0, c.z);
      this.updateBackdrop(now());
      this.draw();
      return;
    }

    if (this.podium) {
      const t = now();
      this.podium.update(dt, this.camera, this.fx);
      this.fx.update(dt);
      for (const a of this.holeAnims) a(t);
      updateMovers(this.movers, t);
      const el = this.renderer.domElement;
      this.tags.update(this.podium.tags, this.camera, el.clientWidth, el.clientHeight, Infinity);
      this.updateBackdrop(t);
      this.draw();
      return;
    }

    if (this.edit) {
      const t = now();
      this.fx.update(dt);
      for (const a of this.anims) a(t);
      for (const a of this.holeAnims) a(t);
      updateMovers(this.movers, t);
      this.updateCamera(dt);
      this.updateBackdrop(now());
      this.draw();
      return;
    }

    const t = this.time();
    // Zeitlupe betrifft nur den eigenen Ball und Effekte; Hindernisse laufen nach der gemeinsamen Uhr weiter
    const slow = this.slowmo.update(dt);
    this.fx.update(dt * slow);
    for (const a of this.anims) a(t);
    for (const a of this.holeAnims) a(t);
    this.holds.update(t, dt);
    this.updateTanks(t, dt);
    this.wear.update();
    this.shield.update();
    this.hammerBeats.update(t, (at) => {
      const far = this.ballMesh.position.distanceTo(at);
      if (far > 16) return;
      sfx.play('thud', 1 - far / 18);
      this.fx.spray.burst(at.clone(), groundSpray(this.look.theme.id), 1.3);
    });
    this.wakeGloves(t);
    this.updatePickups(t);
    if (!this.hole || this.sunk || this.buildPhase) updateMovers(this.movers, t);
    if (this.replay) {
      this.ballMesh.visible = false;
      this.aimArrow.hide();
      for (const g of this.ghosts.values()) g.mesh.visible = false;
      this.updateReplay(dt);
    } else if (this.hole && !this.sunk && !this.buildPhase) {
      // im Rohr läuft der eigene Ball langsamer, damit die Fahrt nicht nur aufblitzt
      this.simulate(dt * slow * (this.tube ? Math.min(1, this.tube.duration / TUBE_VIEW) : 1), t);
      if (!this.sunk) {
        this.checkSlowmo();
        // Zwischen den letzten beiden Takten anzeigen: ein Bild fällt fast nie genau auf einen
        // Takt, sonst ruckelt der Ball auf schnellen Bildschirmen und in der Zeitlupe
        const p = this.ball.position;
        this.ballMesh.position.set(this.prevPos.x, this.prevPos.y, this.prevPos.z).lerp(new THREE.Vector3(p.x, p.y, p.z), this.physAcc / TICK);
        const q = this.ball.quaternion;
        this.ballMesh.quaternion.copy(this.prevQuat).slerp(new THREE.Quaternion(q.x, q.y, q.z, q.w), this.physAcc / TICK);
      }
    } else if (this.inCup) {
      this.sinkAnim = Math.min(1, this.sinkAnim + dt * slow * 3);
      this.ballMesh.position.lerp(new THREE.Vector3(this.cup.x, this.cup.y - CUP_DEPTH + BALL_R, this.cup.z), this.sinkAnim);
    }

    for (const g of this.ghosts.values()) g.motion.apply(g.mesh.position, g.vel, now());
    if (!this.replay) this.ghostTrails(dt);
    this.fadeGhosts(dt);
    if (this.wet.update(dt * slow) && this.ballMesh.visible && !this.sunk) this.fx.spray.burst(this.ballMesh.position.clone(), 'drops', 0.06);
    // Nebelbank: dichter Nebel, Himmel verschwindet
    const fogOn = this.fogShots > 0 && !this.build && !this.sunk;
    if (fogOn !== this.fogApplied) {
      this.fogApplied = fogOn;
      const fog = this.scene.fog as THREE.Fog;
      const theme = this.look.theme;
      const col = fogOn ? 0xdfe5ea : theme.sky.horizon;
      fog.color.setHex(col);
      (this.scene.background as THREE.Color).setHex(col);
      fog.near = fogOn ? 0.5 : theme.fog[0];
      fog.far = fogOn ? 7 : theme.fog[1];
    }
    // Rollgeräusch
    {
      const v = this.ball.velocity;
      const rolling = !!this.hole && !this.sunk && !this.menuMode && !this.paused && this.moving && this.airTime === 0;
      const gid = this.lastGround ? (Object.keys(SURFACES) as SurfaceId[]).find((k) => SURFACES[k] === this.lastGround) ?? 'grass' : 'grass';
      sfx.setRoll(rolling ? Math.hypot(v.x, v.z) : 0, rolling ? gid : null);
      const tunnel = !!this.tube || this.inTunnel.some((inside) => inside(this.ballMesh.position));
      sfx.setSpace(!this.hole || this.menuMode ? 'open' : tunnel ? 'tunnel' : spaceOf(this.themeId));
    }
    this.lid.group.visible = !this.sunk && (this.lid.shut || (this.lidShots > 0 && !this.moving));
    // Flummi: Ball federt
    if (this.shotFx.includes('bouncy')) {
      const w = Math.sin(performance.now() / 1000 * 13) * 0.13;
      this.ballMesh.scale.set(1 + w, 1 - w, 1 + w);
    } else this.ballMesh.scale.setScalar(1);

    this.ballHint.visible = !this.sunk;
    this.club.update(dt);
    this.ghostClub.update(dt);
    this.updateGhostAim();
    this.updateLanding();
    this.updateDots();
    this.updateCamera(dt);
    this.hidden.update(t, this.sunk || this.menuMode || this.paused || this.replay ? null : this.ballMesh.position);
    for (const f of this.fades) f(this.replay?.mesh.position ?? this.ballMesh.position, this.camera.position, dt);
    this.updateTags();
    this.updateBackdrop(t);
    this.draw();
    if ((!this.moving || this.sunk) && this.drag === 'none') this.next.work();
  }

  /** Aufzeichnung des Lochs, damit der Server einen Rekord nachrechnen kann */
  readonly tape = new Recorder();
  /** Noch nicht gerechnete Zeit, immer kleiner als ein Takt */
  private physAcc = 0;
  /** Ball vor dem letzten Takt */
  private prevPos = new CANNON.Vec3();
  private prevQuat = new THREE.Quaternion();

  /** Angehalten seit (Uhrzeit), null = läuft */
  private frozenAt: number | null = null;
  /** So weit hängt die Spieluhr nach Pausen hinterher (nur allein, sonst gilt die gemeinsame Uhr) */
  private clockOffset = 0;

  /** Uhr für bewegte Hindernisse (Tests können sie ersetzen) */
  time = () => (this.frozenAt ?? now()) - this.clockOffset;

  /** Spiel ganz anhalten (Pause allein): Ball, Hindernisse und Effekte stehen still */
  freeze(on: boolean) {
    if (on === (this.frozenAt !== null)) return;
    if (on) {
      this.frozenAt = now();
      sfx.setRoll(0, null);
    } else {
      this.clockOffset += now() - this.frozenAt!;
      this.frozenAt = null;
    }
  }

  /** Zeit weiterlaufen lassen: rechnet so viele feste Takte, wie in dt passen */
  simulate(dt: number, t = this.time()) {
    this.physAcc += dt;
    for (let n = 0; this.physAcc > TICK - 1e-6 && !this.sunk; n++) {
      if (n >= MAX_TICKS) {
        this.physAcc = 0;
        break;
      }
      this.physAcc = Math.max(0, this.physAcc - TICK);
      const at = roundClock(t - this.physAcc);
      this.tape.before(this.ball, this.moving, this.movers.length ? at : null);
      this.step(at);
      this.tape.after(this.ball, this.moving);
    }
  }

  /** Ein Takt: Hindernisse bewegen, Welt rechnen, eigene Ball-Regeln anwenden */
  private step(t: number) {
    updateMovers(this.movers, t);
    const q = this.ball.quaternion;
    this.prevPos.copy(this.ball.position);
    this.prevQuat.set(q.x, q.y, q.z, q.w);
    if (this.tube) return this.rideTube(this.tube);
    if (this.rim) return this.rideRim(this.rim);
    if (this.fake) return this.rideFake(this.fake);
    const touching = new Set<CANNON.Body>();
    const start = this.ball.velocity.clone();
    // Eigene feste Teilschritte: cannon bricht sonst bei langsamen Rechnern Teilschritte ab
    // und die Physik läuft langsamer als die echte Zeit (der Ball wirkt dann träge).
    for (let i = 0; i < STEPS_PER_TICK; i++) {
      const before = this.ball.velocity.clone(), spin = this.ball.angularVelocity.clone();
      this.world.step(PHYS_STEP);
      if (this.shield.takeUndo()) {
        this.ball.velocity.copy(before);
        this.ball.angularVelocity.copy(spin);
      }
      // Nach jedem Teilschritt prüfen: Eine Bande berührt der Ball oft nur für einen einzigen
      this.applyBounce(before, false);
      this.applyLanding(before);
      for (const c of this.world.contacts) {
        const other = c.bi === this.ball ? c.bj : c.bj === this.ball ? c.bi : null;
        if (other && this.moverBodies.has(other) && !this.shield.through(other)) touching.add(other);
      }
    }
    // Bewegte Hindernisse stoßen mehrere Teilschritte lang, ihr Schwung wird erst danach ausgewertet
    this.applyBounce(start, true);
    // Treffer durch bewegte Hindernisse (Abrissbirne, Mauer, Mühle): Klang beim ersten Kontakt
    for (const other of touching) {
      if (this.moverContacts.has(other)) continue;
      sfx.play('clang', 0.8);
      this.ev.onStat?.('mover');
    }
    this.moverContacts = touching;
    this.collideGhosts();
    this.rideWaves(t);
    this.updateBall(TICK, t);
    this.updateCat(TICK);
  }

  /** Wellenboden: die Oberfläche hebt den Ball an und schiebt ihn mit */
  private rideWaves(t: number) {
    this.onWave = null;
    const p = this.ball.position, v = this.ball.velocity;
    for (const { field, item } of this.waves) {
      const c = field.contact(p, t);
      // liegt der Ball, bleibt er auf der Oberfläche; rollt er, darf er über einen Kamm springen
      if (!c || c.gap > BALL_R + (this.moving ? 0.02 : 0.2)) continue;
      const n = c.normal;
      const rest = !this.moving || this.waveTime > WAVE_MAX;
      if (c.gap < BALL_R || rest) {
        const push = BALL_R - c.gap;
        p.set(p.x + n.x * push, p.y + n.y * push, p.z + n.z * push);
        // Tempo auf die Oberfläche zu
        const hit = c.speed - (v.x * n.x + v.y * n.y + v.z * n.z);
        if (rest) v.setZero();
        else if (hit > 0) {
          const k = hit * (hit > 2.2 ? 1.42 : 1);
          if (hit > 2.2) sfx.play('thud', Math.min(1, hit / 10));
          v.set(v.x + n.x * k, v.y + n.y * k, v.z + n.z * k);
        }
      }
      this.onWave = { normal: n, item };
      if (rest) continue;
      this.waveTime += TICK;
      this.slowTime = 0;
      this.reversals = 0;
      // langsame Bälle nimmt die Welle mit, damit niemand in einem Tal hängen bleibt
      if (v.x * c.along.x + v.z * c.along.z < 1) {
        v.x += c.along.x * 1.2 * TICK;
        v.z += c.along.z * 1.2 * TICK;
      }
    }
  }

  /** Ball rollt durch ein Rohr: keine Stöße, bis er am anderen Ende herauskommt */
  private rideTube(ride: TubeRide) {
    const { pos, vel, done } = ride.step(TICK);
    this.ball.velocity.set(vel.x, vel.y, vel.z);
    this.ball.angularVelocity.set(vel.z / BALL_R, 0, -vel.x / BALL_R);
    if (done) {
      this.tube = null;
      this.ballMesh.visible = !this.edit;
      // Boden kann hier höher liegen als am Eingang (Rampe, Halfpipe): nie darunter herauskommen
      this.raycaster.set(pos.clone().add(new THREE.Vector3(0, 0.7, 0)), new THREE.Vector3(0, -1, 0));
      const floor = this.raycaster.intersectObjects(this.placeable, false)[0];
      if (floor && floor.distance < 0.8) pos.y = Math.max(pos.y, floor.point.y + BALL_R + 0.01);
      sfx.play('pop', 0.6);
    }
    this.ball.position.set(pos.x, pos.y, pos.z);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(vel.z, 0, -vel.x).normalize(), (ride.speed * TICK) / BALL_R).multiply(this.prevQuat);
    this.ball.quaternion.set(q.x, q.y, q.z, q.w);
    this.airTime = 0;
    this.recordShot(TICK);
    if (performance.now() - this.lastSend > 80) this.sendBall();
  }

  /** Ball steckt im falschen Loch, bis es ihn wieder ausspuckt */
  private rideFake(fall: FakeFall) {
    const { pos, vel } = fall.step(TICK);
    this.ball.position.set(pos.x, pos.y, pos.z);
    this.ball.velocity.set(vel?.x ?? 0, vel?.y ?? 0, vel?.z ?? 0);
    this.ball.angularVelocity.setZero();
    this.recordShot(TICK);
    if (performance.now() - this.lastSend > 80) this.sendBall();
    if (!vel) return;
    this.fake = null;
    this.slowTime = this.airTime = this.reversals = 0;
    this.lastDir = null;
    this.tape.mark();
    sfx.play('pop');
    sfx.play('boing', 0.6);
    this.ev.onFun?.('Falsches Loch!');
    this.ev.onStat?.('mover');
  }

  /** Was in diesem Schlag gilt (Flummi, Lochdeckel). Benutzt auch die Nachrechnung in referee/judge.ts */
  private setShotFx(fx: ShotFx[]) {
    this.shotFx = fx;
    this.springs = fx.includes('bouncy') ? SPRINGS : 0;
    this.lid.set(fx.includes('lid'));
  }

  /** Auch Bälle der Mitspieler lösen Boxhandschuhe aus, hier nur fürs Auge: getroffen wird jeder bei sich selbst */
  private wakeGloves(t: number) {
    const local = new THREE.Vector3();
    for (const z of this.zones) {
      if (!z.punch) continue;
      for (const g of this.ghosts.values()) {
        if (!g.mesh.visible) continue;
        local.copy(g.mesh.position).sub(z.center).applyQuaternion(z.inv);
        if (Math.abs(local.x) > z.halfW || Math.abs(local.z) > z.halfD || local.y < z.height[0] || local.y > z.height[1]) continue;
        if (trigger(z.punch, g.mesh.position.distanceTo(g.target) * 10, t, true)) sfx.play('bonk', 0.5);
      }
    }
  }

  /** Ball kreist am Lochrand, danach fällt er oder springt heraus */
  private rideRim(rim: RimRide) {
    const s = rim.step(TICK);
    this.ball.position.set(s.x, s.y, s.z);
    this.ball.velocity.set(s.vx, 0, s.vz);
    this.ball.angularVelocity.set(s.vz / BALL_R, 0, -s.vx / BALL_R);
    const speed = Math.hypot(s.vx, s.vz);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(s.vz, 0, -s.vx).divideScalar(speed), (speed * TICK) / BALL_R).multiply(this.prevQuat);
    this.ball.quaternion.set(q.x, q.y, q.z, q.w);
    this.airTime = 0;
    this.recordShot(TICK);
    if (performance.now() - this.lastSend > 80) this.sendBall();
    if (!s.end) return;
    this.rim = null;
    if (s.end === 'drop') this.sinkBall();
    else {
      // auf den Rand gehoben und weggerollt, mit dem Tempo, das nach der Runde übrig ist
      const d = Math.hypot(s.x - this.cup.x, s.z - this.cup.z);
      const k = (CUP_R + 0.02) / d;
      this.ball.position.set(this.cup.x + (s.x - this.cup.x) * k, this.cup.y + BALL_R + 0.005, this.cup.z + (s.z - this.cup.z) * k);
      this.ball.velocity.set(s.vx * 0.75, 0.35, s.vz * 0.75);
    }
  }

  // ---------- Panzer ----------

  /** Panzer bewegen; eigener Ball wird beschossen, solange er im Spiel ist */
  updateTanks(t: number, dt: number) {
    if (!this.tankFields.length) return;
    const p = this.ball.position;
    const ball = this.hole && !this.sunk && !this.menuMode && !this.buildPhase ? new THREE.Vector3(p.x, p.y, p.z) : null;
    for (const f of this.tankFields) {
      const hit = f.update(t, dt, ball);
      if (hit && ball) {
        const item = this.itemOfField(f);
        if (this.shield.blocks(item)) continue;
        this.touched(item);
        const v = this.ball.velocity;
        v.x += hit.x * 5;
        v.z += hit.z * 5;
        v.y = Math.max(0, v.y) + 2.5;
        this.moving = true;
        this.slowTime = 0;
        this.reversals = 0;
        this.lastDir = null;
        this.cancelCharge();
        this.fx.explode(ball, 0.35);
        this.rattle(ball, 0.6);
        sfx.play('boom', 0.45);
        this.ev.onFun?.('Volltreffer!');
        this.ev.onStat?.('tank');
      }
    }
  }

  private itemOfField(f: TankField): PlacedItem | undefined {
    for (const p of this.placed.values()) if (p.field === f) return p.item;
  }

  /** Panzer sind feste Hindernisse (sie fahren aber herum) */
  private collideTanks() {
    const p = this.ball.position;
    const v = this.ball.velocity;
    for (const f of this.tankFields)
      for (const tank of f.tanks) {
        const d = new THREE.Vector3(p.x - tank.pos.x, p.y - tank.pos.y, p.z - tank.pos.z);
        const h = d.dot(tank.up);
        if (h > 0.45 || h < -0.1) continue;
        d.addScaledVector(tank.up, -h);
        const dist = d.length();
        if (dist >= TANK_R + BALL_R || dist < 1e-4) continue;
        const item = this.itemOfField(f);
        if (this.shield.blocks(item)) continue;
        this.touched(item);
        this.tape.mark();
        const n = d.divideScalar(dist);
        const vn = v.x * n.x + v.y * n.y + v.z * n.z;
        if (vn < 0) {
          v.x -= 1.6 * vn * n.x;
          v.y -= 1.6 * vn * n.y;
          v.z -= 1.6 * vn * n.z;
          sfx.play('clang', Math.min(1, -vn / 4));
        }
        const push = TANK_R + BALL_R - dist;
        p.x += n.x * push;
        p.z += n.z * push;
        if (Math.hypot(v.x, v.z) < 0.5) {
          v.x += n.x * 0.8;
          v.z += n.z * 0.8;
        }
        this.moving = true;
        this.slowTime = 0;
        this.reversals = 0;
        this.lastDir = null;
      }
  }

  // ---------- Power-Ups ----------

  /** Inhalt der Kiste: wird erst beim Einsammeln komplett zufällig gezogen */
  private kindFor(_idx: number, _gen: number): PowerKind {
    return POWER_KINDS[crypto.getRandomValues(new Uint32Array(1))[0] % POWER_KINDS.length];
  }

  /** Power-Ups zufällig (aber auf allen Geräten gleich) auf den Strecken verteilen. null = keine. */
  setPowerups(seed: number | null) {
    freeGeometry(this.pickupGroup);
    this.pickupGroup.clear();
    this.pickups = [];
    if (seed === null || !this.tracks.length || this.hole?.powerups === false) return;
    this.puSeed = seed;
    let idx = 0;
    const rnd = (k: number) => {
      const x = Math.sin(seed * 31.7 + k * 17.13) * 43758.5453;
      return x - Math.floor(x);
    };
    for (const track of this.tracks) {
      const total = track.samples[track.samples.length - 1].dist;
      const from = 7, to = total - 5;
      if (to <= from) continue;
      const count = THREE.MathUtils.clamp(Math.round((to - from) / 50), 1, 5);
      for (let i = 0; i < count; i++, idx++) {
        const d = from + ((i + 0.2 + rnd(idx * 3) * 0.6) / count) * (to - from);
        // auf der Oberfläche (auch in der Halfpipe), nicht zu nah an den Rand
        const f = trackPointAt(track, d, (rnd(idx * 3 + 1) * 2 - 1) * 0.6);
        const pos = f.pos;
        // nicht über einer Lücke schweben
        if (track.piece.segments[locateOnTrack([track], pos)?.sample.seg ?? 0]?.gap) continue;
        const pk: Pickup = { idx, gen: 0, kind: this.kindFor(idx, 0), pos, up: f.up, model: new THREE.Group(), respawnAt: 0 };
        this.showPickup(pk);
        this.pickups.push(pk);
      }
    }
  }

  private showPickup(pk: Pickup) {
    this.pickupGroup.remove(pk.model);
    freeGeometry(pk.model);
    pk.model = mysteryBoxModel();
    pk.model.position.copy(pk.pos);
    pk.model.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pk.up);
    this.pickupGroup.add(pk.model);
  }

  private updatePickups(t: number) {
    for (const pk of this.pickups) {
      if (pk.model.visible) pk.model.userData.update?.(t);
      else if (t >= pk.respawnAt) {
        pk.gen++;
        pk.kind = this.kindFor(pk.idx, pk.gen);
        this.showPickup(pk);
      }
    }
  }

  /** Von einem Mitspieler eingesammelt (oder Gegenstand verbraucht) */
  markUsed(id: string) {
    this.usedTags.add(id);
    const m = /^pu:(\d+):(\d+)$/.exec(id);
    if (!m) return;
    const pk = this.pickups.find((x) => x.idx === +m[1]);
    if (!pk || pk.gen !== +m[2] || !pk.model.visible) return;
    pk.model.visible = false;
    pk.respawnAt = this.time() + RESPAWN;
  }

  /** Wie oft jede Kiste schon neu erschienen ist und in wie vielen Sekunden sie wiederkommt (0 = steht da) */
  get boxes(): [number, number][] {
    return this.pickups.map((pk) => [pk.gen, pk.model.visible ? 0 : Math.max(0.1, pk.respawnAt - this.time())]);
  }

  /** Stand der Kisten von einem Mitspieler übernehmen (nach setPowerups) */
  setBoxes(boxes: [number, number][]) {
    this.pickups.forEach((pk, i) => {
      if (!boxes[i]) return;
      const [gen, wait] = boxes[i];
      pk.gen = gen;
      pk.model.visible = !wait;
      pk.respawnAt = this.time() + wait;
    });
  }

  /** Nächste Überraschungskiste vor dem eigenen Ball: Meter bis zum Loch, null = keine */
  get nextBox(): number | null {
    if (!this.route || this.sunk) return null;
    const mine = this.distanceLeft();
    let best: number | null = null;
    for (const pk of this.pickups) {
      const left = pk.model.visible ? this.route.remaining(pk.pos) : Infinity;
      if (left < mine && left > (best ?? 0)) best = left;
    }
    return best;
  }

  private collectPickups() {
    if (this.sunk || !this.hole) return;
    const p = this.ball.position;
    for (const pk of this.pickups) {
      if (!pk.model.visible) continue;
      const dx = p.x - pk.pos.x, dy = p.y - pk.pos.y, dz = p.z - pk.pos.z;
      if (Math.hypot(dx, dz) > 0.38 || dy < -0.3 || dy > 0.9) continue;
      const id = `pu:${pk.idx}:${pk.gen}`;
      this.markUsed(id);
      this.ev.onItemUsed?.(id);
      sfx.play('pickup');
      sfx.play('sparkle', 0.7);
      const anti = ANTI_KINDS.includes(pk.kind);
      this.ev.onStat?.(anti ? 'antiup' : 'powerup');
      if (pk.kind === 'cat') {
        this.catOn = true;
        this.idle = 0;
        this.ev.onFun?.('Oh nein, Katzi!');
        sfx.play('meow', 0.6);
      } else if (pk.kind === 'angel') {
        this.angel = true;
        this.ev.onFun?.('Schutzengel eingesammelt');
      } else if (pk.kind === 'shield') {
        this.shield.active = true;
        this.ev.onFun?.('Schild eingesammelt');
      } else if (pk.kind === 'shaky') {
        this.shaky = 3;
        this.ev.onFun?.('Zitterhand! 3 Schläge');
        sfx.play('wobble');
      } else if (pk.kind === 'fog') {
        this.fogShots = 2;
        this.ev.onFun?.('Nebelbank! 2 Schläge');
        sfx.play('whoosh', 0.8);
      } else if (pk.kind === 'bouncy') {
        this.bouncyShots = 2;
        this.ev.onFun?.('Flummi! 2 Schläge');
        sfx.play('boing');
      } else if (pk.kind === 'lid') {
        this.lidShots = 1;
        this.ev.onFun?.('Lochdeckel! 1 Schlag');
        sfx.play('thud', 1);
      } else if (pk.kind === 'blind') {
        this.blind = 2;
        this.ev.onFun?.('Kraft verdeckt! 2 Schläge');
        sfx.play('wobble');
      } else {
        this.held = pk.kind;
        this.bananaReady = false;
        const names: Partial<Record<PowerKind, string>> = { power: 'POWER Schlag', lob: 'Lupfer', banana: 'Bananenschale' };
        this.ev.onFun?.(`${names[pk.kind]} eingesammelt`);
      }
      this.emitPowerups();
    }
  }

  private emitPowerups() {
    const active: ActiveEffect[] = [];
    if (this.held) active.push({ kind: this.held });
    if (this.angel) active.push({ kind: 'angel' });
    if (this.shield.active) active.push({ kind: 'shield' });
    if (this.catOn) active.push({ kind: 'cat' });
    if (this.shaky > 0) active.push({ kind: 'shaky', shots: this.shaky });
    if (this.fogShots > 0) active.push({ kind: 'fog', shots: this.fogShots });
    if (this.bouncyShots > 0 || this.shotFx.includes('bouncy')) active.push({ kind: 'bouncy', shots: this.bouncyShots });
    if (this.lidShots > 0 || this.lid.shut) active.push({ kind: 'lid', shots: this.lidShots });
    if (this.blind > 0) active.push({ kind: 'blind', shots: this.blind });
    this.ev.onPowerup?.(active);
  }

  /** Zitterhand: Zielrichtung wackelt beim Aufladen */
  private get aimWobble() {
    if (this.shaky <= 0 || this.drag !== 'charge') return 0;
    const t = performance.now() / 1000;
    return Math.sin(t * 4.3) * 0.2 + Math.sin(t * 10.7) * 0.07;
  }

  /** Bananenschale hinter dem rollenden Ball ablegen (Taste F nach dem Schlag) */
  private dropBanana() {
    if (this.held !== 'banana' || !this.bananaReady || !this.moving || this.sunk) return;
    const v = this.ball.velocity;
    const hs = Math.hypot(v.x, v.z);
    if (hs < 0.3 || !this.groundSurface()) return;
    const p = this.ball.position;
    const n = this.groundNormal;
    const pos: Vec3 = [p.x - (v.x / hs) * 0.6 - n.x * BALL_R, p.y - n.y * BALL_R, p.z - (v.z / hs) * 0.6 - n.z * BALL_R];
    this.held = null;
    this.bananaReady = false;
    this.emitPowerups();
    this.ev.onDropBanana?.(pos, [n.x, n.y, n.z]);
  }

  /** Katzi: steht der Ball eine Weile still, kommt die Katze und stupst ihn an */
  private updateCat(dt: number) {
    const c = this.cat;
    if (c) {
      c.t += dt;
      const s = c.t < 0.25 ? c.t / 0.25 : c.t > 1.9 ? Math.max(0, 1 - (c.t - 1.9) / 0.3) : 1;
      c.model.scale.setScalar(Math.max(0.001, s));
      const paw = c.model.getObjectByName('paw');
      const tail = c.model.getObjectByName('tail');
      const head = c.model.getObjectByName('head');
      if (paw) paw.rotation.x = c.t > 0.5 && c.t < 0.9 ? -Math.sin(((c.t - 0.5) / 0.4) * Math.PI) * 1.4 : 0;
      if (tail) tail.rotation.z = Math.sin(c.t * 9) * 0.5;
      if (head) head.rotation.z = Math.sin(c.t * 4) * 0.15;
      if (!c.pushed && c.t > 0.72) {
        c.pushed = true;
        const v = this.ball.velocity;
        const k = 1.3 + Math.random() * 0.8;
        v.x += c.dir.x * k;
        v.z += c.dir.z * k;
        this.moving = true;
        this.slowTime = 0;
        this.reversals = 0;
        this.lastDir = null;
        this.cancelCharge();
        sfx.play('bonk', 0.4);
      }
      if (c.t > 2.2) this.removeCat();
    }
    if (!this.catOn || this.sunk || !this.hole || this.moving || this.drag !== 'none' || this.paused || this.build) {
      this.idle = 0;
      return;
    }
    this.idle += dt;
    if (this.idle > 4 && !this.cat) {
      this.idle = 0;
      const a = Math.random() * Math.PI * 2;
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const p = this.ball.position;
      const at = new THREE.Vector3(p.x, p.y - BALL_R, p.z).addScaledVector(dir, -0.42);
      const model = catModel();
      model.position.copy(at);
      model.lookAt(at.clone().sub(dir));
      model.scale.setScalar(0.001);
      this.scene.add(model);
      this.cat = { model, t: 0, dir, pushed: false };
      sfx.play('meow');
    }
  }

  private removeCat() {
    if (this.cat) {
      this.scene.remove(this.cat.model);
      freeGeometry(this.cat.model);
    }
    this.cat = null;
  }

  /** Ball ist drin */
  private sinkBall() {
    this.sunk = true;
    this.inCup = true;
    this.lap = 0;
    this.slowmo.sunk();
    this.moving = false;
    this.aimArrow.hide();
    this.endShot(true);
    this.ev.onSunk(this.strokes, true);
    const par = this.hole?.par ?? this.strokes;
    playSunk(this.styleOf(null).tone, this.strokes, par);
    this.crowd.sunk(this.strokes, par);
    playCupEffect(this.fx, this.styleOf(null).cup, new THREE.Vector3(this.cup.x, this.cup.y + 0.1, this.cup.z));
  }

  private updateBall(dt: number, t: number) {
    const p = this.ball.position;
    const v = this.ball.velocity;
    this.ballMesh.position.set(p.x, p.y, p.z);
    this.ballMesh.quaternion.set(this.ball.quaternion.x, this.ball.quaternion.y, this.ball.quaternion.z, this.ball.quaternion.w);
    // Leuchtspur bei hohem Tempo
    const spd = v.length();
    this.trailAt += dt;
    const { trail } = this.styleOf(null);
    if (spd > trailSpeed(trail) && this.trailAt > 0.025) {
      this.trailAt = 0;
      emitTrail(this.fx, trail, this.ballMesh.position, new THREE.Color(this.ballColor));
    }

    // Ins Aus gefallen → zurück zur letzten Ruheposition (+1 Strafschlag)
    if (p.y < -1) {
      if (this.shot) this.shot.oob = true;
      const wet = this.splashDown() === 'water';
      this.endShot(false);
      this.ev.onStat?.('oob');
      if (this.trap) this.ev.onTrap?.(this.trap);
      this.placeBall(this.lastRest.clone());
      if (wet && !sfx.silent) this.wet.soak();
      if (this.angel) {
        this.angel = false;
        this.tape.saved();
        this.emitPowerups();
        sfx.play('sparkle');
        this.ev.onFun?.('Schutzengel! Kein Strafschlag');
      } else {
        this.strokes++;
        this.ev.onStroke(this.strokes);
      }
      this.sendBall();
      this.checkMaxStrokes();
      return;
    }

    // Im Loch? Mit echtem Loch muss der Ball wirklich hineinfallen.
    const dx = p.x - this.cup.x;
    const dz = p.z - this.cup.z;
    const dist = Math.hypot(dx, dz);
    const horiz = Math.hypot(v.x, v.z);
    const inCup = this.lid.shut
      ? false
      : this.realCup
      ? dist < CUP_R && p.y < this.cup.y - BALL_R * 0.4
      : dist < CUP_R - BALL_R * 0.3 && Math.abs(p.y - (this.cup.y + BALL_R)) < 0.2 && horiz < 5;
    if (inCup) return this.sinkBall();
    if (this.realCup && !this.rimUsed && !this.lid.shut && this.moving) {
      this.rim = tryRim(this.cup, p, v, BALL_R);
      if (this.rim) {
        this.rimUsed = true;
        sfx.play('rim');
        return;
      }
    }
    // Fahnenstange: schnelle oder fliegende Bälle prallen ab, langsame Putts fallen daneben ins Loch
    {
      const POLE_R = 0.02;
      const top = this.cup.y + 1.7 - 0.1;
      if (dist < POLE_R + BALL_R && dist > 1e-4 && p.y < top && (horiz > 1.2 || p.y > this.cup.y + BALL_R + 0.05)) {
        const nx = dx / dist, nz = dz / dist;
        const vn = v.x * nx + v.z * nz;
        if (vn < 0) {
          v.x -= 1.45 * vn * nx;
          v.z -= 1.45 * vn * nz;
          this.rimUsed = true;
          sfx.play('pole', Math.min(1, -vn / 5));
          if (!sfx.silent) this.shakeFlag?.(-nx, -nz, THREE.MathUtils.clamp(-vn / 4, 0.25, 1));
        }
        p.x = this.cup.x + nx * (POLE_R + BALL_R + 0.002);
        p.z = this.cup.z + nz * (POLE_R + BALL_R + 0.002);
      }
    }
    // Ganz leichter Sog am Lochrand, damit knappe, langsame Putts fallen
    if (!this.lid.shut && dist < CUP_R * 1.3 && dist > 0.001 && horiz < 1.2 && Math.abs(p.y - this.cup.y - BALL_R) < 0.05) {
      v.x -= (dx / dist) * dt * 1.5;
      v.z -= (dz / dist) * dt * 1.5;
    }

    // Untergrund unter dem Ball bestimmt den Rollwiderstand (in der Luft: keiner)
    let ground = this.groundSurface();
    // Zonen (Eis, Sand, Booster, Trampolin, Magnet, Wind)
    const local = new THREE.Vector3();
    let zoneActive = false;
    const inNow = new Set<string | Zone>();
    // Drückt der Wind den Ball an eine Bande, zählt er nach kurzer Zeit als liegend (sonst könnte man nie wieder schlagen)
    if (this.pinned.at.distanceTo(local.set(p.x, p.y, p.z)) > 0.05) {
      this.pinned.at.copy(local);
      this.pinned.time = 0;
    } else this.pinned.time += dt;
    const isPinned = this.pinned.time > 0.8;
    const kick = () => {
      this.moving = true;
      this.slowTime = 0;
    };
    for (const z of this.zones) {
      local.set(p.x - z.center.x, p.y - z.center.y, p.z - z.center.z).applyQuaternion(z.inv);
      if (Math.abs(local.x) > z.halfW || Math.abs(local.z) > z.halfD || local.y < z.height[0] || local.y > z.height[1]) continue;
      const key = z.tag ?? z;
      const entered = !this.zonesIn.has(key);
      inNow.add(key);
      const item = this.itemOfZone.get(z);
      const caught = (contact = true) => this.touched(item, contact);
      if (z.effect === 'hammer') {
        const hit = this.hammerHits.apply(z, p, v, BALL_R, t, () => this.shield.blocks(item));
        if (!hit) continue;
        caught();
        kick();
        if (hit === 'slam') {
          this.cancelCharge();
          this.ev.onFun?.('Zack!');
          this.ev.onStat?.('mover');
        } else sfx.play('wall', 0.6);
        continue;
      }
      // Schild: nur wenn die Zone jetzt wirklich wirken würde
      const works = (ground || AIR_ZONES.has(z.effect)) && !(z.tag && this.usedTags.has(z.tag)) && !(z.effect === 'magnet' && Math.hypot(local.x, local.z) > z.halfW);
      if (z.effect === 'glove') {
        // Er merkt schon, dass jemand kommt, der Schild zählt erst beim Treffer
        if (!z.punch) continue;
        if (trigger(z.punch, Math.hypot(v.x, v.z), t)) sfx.play('whoosh', 0.7);
        if (!punchBall(z, z.punch, v, z.halfD - local.z, t, () => this.shield.blocks(item))) continue;
        caught();
        kick();
        this.cancelCharge();
        this.reversals = 0;
        this.lastDir = null;
        sfx.play('bonk');
        this.fx.explode(new THREE.Vector3(p.x, p.y, p.z), 0.25);
        this.ev.onFun?.('Volltreffer!');
        this.ev.onStat?.('mover');
        continue;
      }
      if (z.effect === 'spray') {
        if (!inJet(local.x, local.z, t, z.strength ?? 0) || this.shield.blocks(item)) continue;
        caught(false);
        sprayBall(z, p, v, dt);
        // auch einen Ball, der schon lange liegt; der Strahl ist gleich vorbei, er kann ihn also nicht festhalten
        kick();
        this.cancelCharge();
        if (this.sprayedAt < t - 1 || this.sprayedAt > t) {
          sfx.play('splash', 0.5);
          this.fx.spray.burst(new THREE.Vector3(p.x, p.y, p.z), 'drops', 0.8);
        }
        this.sprayedAt = t;
        continue;
      }
      if (z.effect === 'fakehole') {
        // wie beim echten Loch: zu schnelle und fliegende Bälle kommen darüber hinweg
        if (!ground || horiz > 5 || Math.hypot(local.x, local.z) > CUP_R - BALL_R * 0.3 || this.shield.blocks(item)) continue;
        caught();
        kick();
        this.cancelCharge();
        this.fake = new FakeFall(new THREE.Vector3(p.x, p.y, p.z), z, BALL_R);
        sfx.play('thud', 0.7);
        return;
      }
      if (works && this.shield.blocks(item)) continue;
      if (z.effect === 'wind') {
        caught(false);
        // wie ein Booster vom Ventilator weg, wirkt auch in der Luft: kann Bälle von der Strecke pusten
        const along = v.x * z.dir.x + v.z * z.dir.z;
        if (along < 8.8 * z.gain) {
          const a = (z.strength ?? 16) * z.gain * dt;
          v.x += z.dir.x * a;
          v.z += z.dir.z * a;
          if (!isPinned) kick();
        }
        if (entered) sfx.play('whoosh');
        continue;
      }
      if (z.effect === 'magnet') {
        const d = Math.hypot(local.x, local.z);
        if (d > z.halfW || d < 0.4) continue;
        zoneActive = true;
        caught(false);
        if (entered) sfx.play('magnet', 0.7);
        const a = ((z.strength ?? 6) * (1 - d / z.halfW) * dt) / d;
        v.x -= (p.x - z.center.x) * a;
        v.z -= (p.z - z.center.z) * a;
        if (v.length() > 0.25) kick();
        continue;
      }
      if (z.effect === 'beer') {
        caught();
        if (entered) {
          this.mirror = 3;
          this.ev.onMirror?.(this.mirror);
          this.ev.onFun?.('Prost! Steuerung gespiegelt');
          this.ev.onStat?.('beer');
          sfx.play('hiccup');
        }
        continue;
      }
      if (z.effect === 'mine') {
        if (z.tag && !this.usedTags.has(z.tag)) {
          this.usedTags.add(z.tag);
          caught();
          // ab in die Stratosphäre
          v.set((Math.random() - 0.5) * 1.5, 34, (Math.random() - 0.5) * 1.5);
          this.tape.mark();
          kick();
          this.reversals = 0;
          this.lastDir = null;
          this.rocketTimer = 2.2;
          this.fx.explode(z.center.clone(), 1);
          this.rattle(z.center, 1);
          sfx.play('boom');
          if (!sfx.silent) setTimeout(() => sfx.play('rocket'), 120);
          this.ev.onFun?.('Ab in die Stratosphäre!');
          this.ev.onStat?.('mine');
          this.ev.onItemUsed?.(z.tag);
        }
        continue;
      }
      if (z.effect === 'pipe') {
        // nur wer in die Öffnung hineinrollt, wird mitgenommen
        const along = v.x * z.dir.x + v.y * z.dir.y + v.z * z.dir.z;
        if (along < 0.15 || !z.path) continue;
        caught();
        this.tube = new TubeRide(z.path, v.length());
        kick();
        sfx.play('tube');
        break;
      }
      if (z.effect === 'fakebox') {
        if (!z.tag || this.usedTags.has(z.tag)) continue;
        this.usedTags.add(z.tag);
        caught();
        const a = Math.random() * Math.PI * 2;
        v.set(Math.cos(a) * 4.5, 5, Math.sin(a) * 4.5);
        this.tape.mark();
        kick();
        this.fx.explode(z.center.clone(), 0.6);
        this.rattle(z.center, 0.7);
        sfx.play('boom', 0.7);
        this.ev.onFun?.('Falsche Kiste!');
        this.ev.onStat?.('mine');
        this.ev.onItemUsed?.(z.tag);
        continue;
      }
      if (!ground) continue;
      if (z.effect === 'turn') {
        if (!spinBall(z, p, v, dt, this.spinTime)) continue;
        this.spinTime += dt;
        caught();
        kick();
        if (entered) sfx.play('belt');
        continue;
      }
      caught();
      if (z.effect === 'conveyor') {
        const along = v.x * z.dir.x + v.z * z.dir.z;
        if (entered) sfx.play('belt');
        if (this.airTime > 0.12) {
          // Landung auf dem Band: kräftig weggeschoben
          const side = { x: v.x - along * z.dir.x, z: v.z - along * z.dir.z };
          const push = Math.max(along, 6 * z.gain);
          v.x = z.dir.x * push + side.x * 0.5;
          v.z = z.dir.z * push + side.z * 0.5;
          sfx.play('whoosh', 0.7);
          kick();
        } else if (along < 4 * z.gain) {
          // drüberrollen: sehr schwacher Booster
          v.x += z.dir.x * 2.5 * z.gain * dt;
          v.z += z.dir.z * 2.5 * z.gain * dt;
          kick();
        }
        continue;
      }
      if (z.effect === 'banana') {
        if (z.tag && !this.usedTags.has(z.tag) && Math.hypot(v.x, v.z) > 0.2) {
          this.usedTags.add(z.tag);
          // ausrutschen: zur Seite weg und schneller
          const ang = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 0.8);
          const c = Math.cos(ang), sn = Math.sin(ang);
          const vx = v.x * c - v.z * sn, vz = v.x * sn + v.z * c;
          const hs = Math.hypot(vx, vz) || 1;
          const sp = Math.max(2.5, hs * 1.4);
          v.x = (vx / hs) * sp;
          v.z = (vz / hs) * sp;
          this.tape.mark();
          kick();
          sfx.play('slip');
          this.ev.onFun?.('Ausgerutscht!');
          this.ev.onItemUsed?.(z.tag);
        }
        continue;
      }
      if (z.effect === 'surface' && z.surface) ground = z.surface;
      if (z.effect === 'launch' && Math.hypot(v.x, v.z) > 0.5) {
        v.y = Math.max(v.y, z.strength ?? 6.5);
        sfx.play('boing');
        kick();
      }
      if (z.effect === 'launchpad') {
        // schräg nach oben in Pfeilrichtung schießen
        const h = Math.hypot(z.dir.x, z.dir.z) || 1;
        v.set((z.dir.x / h) * 6 * z.gain, (z.strength ?? 6.5) * z.gain, (z.dir.z / h) * 6 * z.gain);
        sfx.play('whoosh');
        sfx.play('boing', 0.5);
        kick();
      }
      if (z.effect === 'boost') {
        const along = v.x * z.dir.x + v.y * z.dir.y + v.z * z.dir.z;
        if (entered) sfx.play('zap');
        if (along < 13 * z.gain) {
          const a = 28 * z.gain * dt;
          v.x += z.dir.x * a;
          v.y += z.dir.y * a;
          v.z += z.dir.z * a;
          kick();
        }
      }
    }
    this.zonesIn = inNow;
    this.airTime = ground ? 0 : this.airTime + dt;
    this.collideTanks();
    this.collectPickups();

    // Untergrund-Töne beim Wechsel
    if (ground && ground !== this.lastGround && this.moving) {
      if (ground === SURFACES.sand || ground === SURFACES.sticky) sfx.play('squish', 0.8);
      if (ground === SURFACES.ice || ground === SURFACES.oil) sfx.play('slip', 0.8);
    }
    if (ground) this.lastGround = ground;

    this.updateMarks(ground, p, Math.hypot(v.x, v.z) * dt);

    // Öl: beschleunigt etwas, solange der Ball drauf ist, danach rutscht er mit Ölspur weiter
    if (ground === SURFACES.oil && this.moving) {
      const hs0 = Math.hypot(v.x, v.z);
      if (hs0 > 0.2 && hs0 < 11) {
        v.x += (v.x / hs0) * 5 * dt;
        v.z += (v.z / hs0) * 5 * dt;
      }
      this.oilTimer = 2.5;
    }
    if (this.oilTimer > 0) {
      this.oilTimer -= dt;
      if (ground && ground !== SURFACES.oil) ground = { ...ground, rollDecel: Math.min(ground.rollDecel, 0.15) };
      const here = new THREE.Vector3(p.x, p.y, p.z);
      if (ground && here.distanceTo(this.lastOilAt) > 0.14) {
        this.lastOilAt.copy(here);
        const n = this.groundNormal;
        this.fx.oil(here.addScaledVector(new THREE.Vector3(n.x, n.y, n.z), -BALL_R + 0.005), new THREE.Vector3(n.x, n.y, n.z));
      }
    }
    // Raketen-Rauch nach der Mine
    if (this.rocketTimer > 0) {
      this.rocketTimer -= dt;
      const at = new THREE.Vector3(p.x, p.y, p.z);
      this.fx.flame(at);
      if (Math.random() < 0.6) this.fx.smoke(at, 0.12, 1.4);
    }

    const speed = v.length();
    const gentle = !!ground && this.groundNormal.y > 0.97;
    // Hin- und Herrollen erkennen: Richtung kehrt sich ohne Bande um
    const hs = Math.hypot(v.x, v.z);
    if (ground && this.moving && hs > 0.03) {
      const dir = new THREE.Vector2(v.x / hs, v.z / hs);
      if (this.lastDir && !this.bouncedNow && dir.dot(this.lastDir) < -0.2) this.reversals++;
      this.lastDir = dir;
    }
    this.bouncedNow = false;
    // Liegt der Ball auf (fast) ebenem Boden still, bleibt er liegen statt langsam wegzukriechen
    if (!this.moving && gentle && speed < 0.3 && !zoneActive) {
      v.setZero();
      this.ball.angularVelocity.setZero();
      return this.updateArrow(p);
    }
    if (ground && this.moving && speed > 0.001) {
      // nach dem zweiten Umkehren deutlich stärker bremsen, damit der Ball zur Ruhe kommt
      const extra = this.reversals >= 2 ? Math.min(4, 1.8 + 0.6 * (this.reversals - 2)) : 0;
      const k = Math.max(0, speed - (ground.rollDecel + extra) * dt) / speed;
      v.x *= k;
      v.z *= k;
      if (v.y > 0) v.y *= k;
    }
    // Auf dem Boden rollt der Ball immer sauber (kein Rutschen). So behält er nach Banden
    // seinen Schwung, statt dass alter Drall ihn abbremst.
    // Drall = Normale × Geschwindigkeit / Radius (passt auch auf Schrägen und in der Halfpipe)
    if (ground) {
      const n = this.groundNormal;
      this.ball.angularVelocity.set((n.y * v.z - n.z * v.y) / BALL_R, (n.z * v.x - n.x * v.z) / BALL_R, (n.x * v.y - n.y * v.x) / BALL_R);
    }

    // Liegt der Ball still und wird wieder bewegt (Hang, Mühle), zählt er wieder als rollend
    if (!this.moving && speed > 0.4) {
      this.moving = true;
      this.slowTime = 0;
      this.cancelCharge();
    }

    if (this.moving) {
      this.slowTime = isPinned || speed < (gentle ? 0.15 : STOP_SPEED) ? this.slowTime + dt : 0;
      if (this.slowTime > 0.35) {
        v.setZero();
        this.ball.angularVelocity.setZero();
        this.moving = false;
        this.reversals = 0;
        this.lastDir = null;
        this.trap = null;
        this.shield.settle(this.ball, this.world.contacts, (id) => this.lyingIn(id));
        this.lastRest.copy(p);
        this.endShot(false);
        // Auf dem Deckel gelandet: der bleibt zu, bis der Ball woanders liegt
        if (this.lid.shut && this.lid.under(p, BALL_R)) this.lidShots = 1;
        const lasting = this.shotFx.length > 0;
        this.setShotFx(this.lidShots && this.lid.shut ? ['lid'] : []);
        if (lasting || this.lidShots) this.emitPowerups();
        this.sendBall();
        this.checkMaxStrokes();
      }
    }

    this.recordShot(dt);
    this.crowd.track(Math.abs(p.y - this.cup.y) < 0.5 ? dist : Infinity, this.moving);
    this.sprayRolling(ground, dt);

    if (performance.now() - this.lastSend > 80) this.sendBall();

    this.updateArrow(p);
  }

  /** Liegt der eigene Ball im Wirkungsbereich eines Gegenstands? */
  private lyingIn(id: string): boolean {
    const p = this.placed.get(id);
    if (!p) return false;
    if (p.built.zones.some((z) => this.zonesIn.has(z.tag ?? z))) return true;
    const loc = p.patch && locateOnTrack(this.tracks, this.ballMesh.position);
    return !!loc && loc.track === p.patch!.track && loc.sample.dist >= p.patch!.d0 && loc.sample.dist <= p.patch!.d1;
  }

  /** Mitspieler hat eingelocht: sein Ton, und das Publikum reagiert */
  friendSunk(strokes: number, id: string) {
    playFriendSunk(this.styleOf(id).tone);
    if (this.hole) this.crowd.sunk(strokes, this.hole.par, 0.5);
  }

  /** Was der Untergrund hergibt: Belag unter dem Ball, sonst passend zur Landschaft */
  private sprayKind(ground: Surface | null): SprayKind {
    if (ground === SURFACES.ice) return 'ice';
    if (ground === SURFACES.sand) return 'sand';
    if (ground === SURFACES.oil) return 'oil';
    if (ground === SURFACES.sticky) return 'sticky';
    return groundSpray(this.look.theme.id);
  }

  /** Beim Rollen über Sand, Eis und Co. spritzt es hinter dem Ball */
  private sprayRolling(ground: Surface | null, dt: number) {
    const v = this.ball.velocity;
    const speed = Math.hypot(v.x, v.z);
    this.sprayAt -= dt;
    if (!ground || !this.moving || speed < 0.8 || this.sprayAt > 0) return;
    if (ground !== SURFACES.sand && ground !== SURFACES.ice && ground !== SURFACES.oil && ground !== SURFACES.sticky) return;
    this.sprayAt = 0.05;
    this.fx.spray.burst(this.ballFoot(), this.sprayKind(ground), Math.min(0.35, speed * 0.05), v);
  }

  /** Punkt, an dem der Ball den Boden berührt */
  private ballFoot() {
    const p = this.ball.position, n = this.groundNormal;
    return new THREE.Vector3(p.x - n.x * BALL_R, p.y - n.y * BALL_R + 0.01, p.z - n.z * BALL_R);
  }

  /** Ball landet neben der Bahn: platscht in Teich, Meer oder Lava, sonst staubt der Boden */
  private splashDown(): SprayKind | undefined {
    const p = this.ball.position;
    const liquid = this.scenery?.built.liquidAt(p.x, p.z);
    this.fx.spray.burst(new THREE.Vector3(p.x, liquid?.y ?? GROUND_Y + 0.05, p.z), liquid?.kind ?? groundSpray(this.look.theme.id), 1.4);
    if (liquid) sfx.play('splash');
    else sfx.play('thud', 0.6);
    return liquid?.kind;
  }

  private sendBall() {
    const p = this.ball.position;
    this.lastSend = performance.now();
    this.ev.onBallMove([+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]);
  }

  /** Alle Schläge verbraucht: Loch beenden, der Ball bleibt liegen */
  private checkMaxStrokes() {
    const max = this.hole?.maxStrokes ?? MAX_STROKES;
    if (this.sunk || this.strokes < max) return;
    this.sunk = true;
    this.aimArrow.hide();
    this.ev.onSunk(max, false);
  }

  private updateArrow(p: CANNON.Vec3) {
    if (!this.canShoot()) return this.aimArrow.hide();
    const at = new THREE.Vector3(p.x, p.y, p.z);
    const yaw = this.aimYaw + this.aimWobble;
    const n = this.groundNormal;
    // Kraft verdeckt: Pfeil und Schläger verraten sie auch nicht
    const power = this.blind > 0 && this.drag === 'charge' ? 0.4 : this.power;
    this.aimArrow.show(at, yaw, power, new THREE.Vector3(n.x, n.y, n.z));
    this.club.setStyle(this.styleOf(null).club);
    if (this.drag === 'charge') this.club.aim(at, yaw, power);
    this.sendAim(yaw);
  }

  /** Zielen melden, aber nur wenn sich etwas geändert hat */
  private sendAim(yaw: number) {
    const s = this.sentAim;
    const t = performance.now();
    if (t - s.at < 125 || (Math.abs(yaw - s.yaw) < 0.01 && Math.abs(this.power - s.power) < 0.02)) return;
    this.sentAim = { yaw, power: this.power, at: t };
    this.ev.onAim?.(+yaw.toFixed(3), +this.power.toFixed(2));
  }

  /** Pfeil und Schläger des Mitspielers, dem man gerade zuschaut */
  private updateGhostAim() {
    const g = this.spectateId ? this.ghosts.get(this.spectateId) : undefined;
    const a = g?.aim;
    // Rollt sein Ball oder kommt lange nichts mehr, ist die Meldung veraltet
    if (!g || !a || !g.mesh.visible || this.replay || this.topView || performance.now() - a.at > 20000 || g.mesh.position.distanceTo(g.target) > 0.05) {
      this.ghostArrow.hide();
      this.ghostClub.hide();
      return;
    }
    this.ghostArrow.show(g.mesh.position, a.yaw, a.power);
    this.ghostClub.setStyle(this.styleOf(this.spectateId).club);
    if (a.power > 0) this.ghostClub.aim(g.mesh.position, a.yaw, a.power);
    else this.ghostClub.hide();
  }

  /** Ring unter dem fliegenden Ball */
  private updateLanding() {
    if (!this.hole || this.sunk || this.replay || this.buildPhase || !this.moving || this.airTime < 0.08) return this.landing.hide();
    this.landing.show(this.ballMesh.position, this.placeable, (x, z) => this.scenery!.built.heightAt(x, z));
  }

  /** Rollspur und Schmutz, einmal pro Takt */
  private updateMarks(ground: Surface | null, p: CANNON.Vec3, moved: number) {
    const id = ground && this.moving ? (Object.keys(SURFACES) as SurfaceId[]).find((k) => SURFACES[k] === ground) ?? 'grass' : null;
    const n = new THREE.Vector3(this.groundNormal.x, this.groundNormal.y, this.groundNormal.z);
    this.marks.roll(id, new THREE.Vector3(p.x, p.y, p.z).addScaledVector(n, -BALL_R), n);
    if (id) this.dirt.roll(id, moved);
    if (this.moving && !sfx.silent) this.wet.roll(moved, new THREE.Vector3(p.x, p.y, p.z).addScaledVector(n, -BALL_R), n, !!id);
  }

  /** Punkte in Spielerfarbe für die Ansicht von oben */
  private updateDots() {
    this.dots.visible = this.topView && !this.replay;
    if (!this.dots.visible) return;
    const seen = [...this.ghosts.values()].filter((g) => g.mesh.visible);
    const geo = this.dots.geometry;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(seen.flatMap((g) => g.mesh.position.toArray()), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(seen.flatMap((g) => new THREE.Color(g.color).toArray()), 3));
  }

  /**
   * Abprall an Banden selbst berechnen: Die Physik-Engine schluckt bei so leichten Bällen
   * viel Energie. Hier wird die Geschwindigkeit sauber an der Bande gespiegelt.
   * movers: nur schwingende und fahrende Hindernisse (true) oder nur Banden und Mühlen (false).
   */
  private applyBounce(before: CANNON.Vec3, movers: boolean) {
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
      if (Math.abs(n.y) > 0.5 || this.shield.through(other) || !this.bouncy.has(other) || (this.moverBodies.has(other) && !this.millBodies.has(other)) !== movers) continue; // nur Banden, kein Boden
      const surf = this.surfaceOf.get(other);
      if (!surf) continue;
      n.y = 0;
      n.normalize();
      const punch = this.millBodies.get(other) ?? 0;
      const mill = punch > 0;
      // Tempo des Mühlenflügels an der Trefferstelle, positiv = auf den Ball zu
      const wing = mill ? Math.max(0, other.getVelocityAtWorldPoint(this.ball.position, new CANNON.Vec3()).dot(n)) : 0;
      const vn = before.dot(n) - wing;
      if (vn > -0.2) continue; // bewegt sich nicht auf die Bande zu
      // Tempo zur Bande hin umkehren und mit e dämpfen, Höhe bleibt wie von der Physik berechnet
      const spring = !movers && !mill && this.springs > 0;
      const e = spring ? SPRING : surf.restitution;
      const vy = this.ball.velocity.y;
      // Harter Aufprall lässt den Ball etwas hochspringen
      const hop = -vn > 4 ? Math.min(1.6, (-vn - 4) * 0.25) : 0;
      // so schnell verlässt der Ball die Bande; Mühlen legen immer gleich viel Schwung drauf
      let out = wing - e * vn + Math.max(0, punch - 1 - e) * wing;
      if (spring) {
        // schon schnelle Bälle verlieren nichts, werden aber nicht immer schneller
        out = Math.min(out, Math.max(SPRING_MAX, -vn * surf.restitution));
        this.springs--;
        sfx.play('boing', 0.6);
      }
      const k = out - before.dot(n);
      const v = this.ball.velocity.set(before.x + k * n.x, Math.max(vy, 0) + hop, before.z + k * n.z);
      // Drall passend zur neuen Richtung, sonst bremst der alte Drall den Ball am Boden ab
      this.ball.angularVelocity.set(v.z / BALL_R, 0, -v.x / BALL_R);
      this.bouncedNow = true;
      if (this.shot) this.shot.walls++;
      this.ev.onStat?.('wall');
      const loud = Math.min(1, -vn / 6);
      // harter Treffer: Späne, Eis oder Funken fliegen von der Bande weg
      if (-vn > 2.6) {
        const at = new THREE.Vector3(this.ball.position.x - n.x * BALL_R, this.ball.position.y, this.ball.position.z - n.z * BALL_R);
        this.fx.spray.burst(at, movers || mill ? 'sparks' : wallSpray(this.look.theme.id), THREE.MathUtils.clamp((-vn - 1.6) / 6, 0.2, 1.1), { x: -n.x * 5, z: -n.z * 5 });
      }
      if (movers || mill) sfx.play('clang', loud);
      else if (surf === SURFACES.bumper) sfx.play('bonk', loud);
      else sfx.play(wallSound(this.themeId), loud);
      return;
    }
  }

  /** Landung aus dem Flug: Ball springt sichtbar wieder hoch (statt wie ein Sandsack liegen zu bleiben) */
  private applyLanding(before: CANNON.Vec3) {
    if (before.y > -2.2) return;
    for (const c of this.world.contacts) {
      const isBall = c.bi === this.ball || c.bj === this.ball;
      if (!isBall || this.shield.through(c.bi) || this.shield.through(c.bj)) continue;
      const ny = c.bi === this.ball ? -c.ni.y : c.ni.y;
      if (ny < 0.5) continue;
      // Geschwindigkeit entlang der Normale umkehren und dämpfen
      this.ball.velocity.y = Math.max(this.ball.velocity.y, -before.y * 0.42);
      sfx.play('thud', Math.min(1, -before.y / 10));
      this.fx.spray.burst(this.ballFoot(), this.sprayKind(this.lastGround), Math.min(1.5, -before.y / 6));
      return;
    }
  }

  /** Untergrund, auf dem der Ball gerade liegt (Kontakt mit nach oben zeigender Normale) */
  private groundNormal = new CANNON.Vec3(0, 1, 0);
  private groundSurface(): Surface | null {
    let best: Surface | null = null;
    if (this.onWave) {
      const n = this.onWave.normal;
      this.groundNormal.set(n.x, n.y, n.z);
      this.touched(this.onWave.item);
      return SURFACES.grass;
    }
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
      if (ny < 0.35 || this.shield.through(other)) continue;
      let s = this.surfaceOf.get(other);
      // Eis/Sand-Stücke auf der Strecke
      if (s && this.patches.length && this.tracks.some((t) => t.floorBodies.has(other))) {
        const loc = locateOnTrack(this.tracks, new THREE.Vector3(this.ball.position.x, this.ball.position.y, this.ball.position.z));
        if (loc)
          for (const p of this.patches)
            if (p.track === loc.track && loc.sample.dist >= p.d0 && loc.sample.dist <= p.d1) {
              if (this.shield.blocks(p.item)) continue;
              s = p.surface;
              this.touched(p.item);
            }
      }
      if (s && (!best || s.rollDecel > best.rollDecel)) {
        best = s;
        if (c.bi === this.ball) this.groundNormal.set(-c.ni.x, -c.ni.y, -c.ni.z);
        else this.groundNormal.copy(c.ni);
      }
    }
    return best;
  }

  private updateCamera(dt: number) {
    const ghost = this.spectateId ? this.ghosts.get(this.spectateId) : undefined;
    if (this.topView && !this.replay && !this.freecam && !this.build) return this.updateTopView(dt);
    if (this.tube && !this.replay && !this.freecam && !ghost && !this.edit) return this.updateTubeView(dt);
    let target = this.replay ? this.replay.mesh.position : this.build || this.edit ? this.buildTarget : this.freecam ? this.freecam : ghost && ghost.mesh.visible ? ghost.mesh.position : this.ballMesh.position;
    // Selbst fertig gebaut: den anderen dabei zusehen
    const watched = this.buildPhase && !this.build && !this.freecam ? this.holds.focus() : null;
    if (watched) {
      target = watched;
      this.camDist = Math.max(this.camDist, 9);
      this.pitch = Math.max(this.pitch, 0.6);
    }
    const own = target === this.ballMesh.position;
    const eased = this.updatePeek(dt, own);
    if (eased) target = target.clone().lerp(this.cup, eased);
    const low = this.updateLow(dt, own);
    // eingelocht: eine ruhige Runde um die Fahne
    const lap = own && this.inCup && !this.build && !this.edit;
    if (lap) {
      this.lap += dt;
      target = this.cup;
    }
    const round = lap ? THREE.MathUtils.smootherstep(this.lap / CUP_LAP, 0, 1) : 0;
    const yaw = this.yaw + round * Math.PI * 2;
    const pitch = lap ? THREE.MathUtils.lerp(this.pitch, 0.42, Math.min(1, this.lap)) : this.pitch;
    // Zeitlupe: näher heran
    const zoom = own ? this.slowmo.amount : 0;
    let dist = this.camDist * (1 - 0.35 * zoom);
    // Fahne im Blick: feste Entfernung, unterwegs etwas höher
    if (eased) dist = THREE.MathUtils.lerp(dist, 3.6, eased) + Math.sin(eased * Math.PI) * Math.min(14, this.ballMesh.position.distanceTo(this.cup) * 0.25);
    if (lap) dist = THREE.MathUtils.lerp(dist, 2.9, Math.min(1, this.lap));
    const fov = 60 - 14 * zoom;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const desired = new THREE.Vector3(
      target.x + Math.sin(yaw) * dist * Math.cos(pitch),
      target.y + dist * Math.sin(pitch) + 0.3,
      target.z + Math.cos(yaw) * dist * Math.cos(pitch),
    );
    if (low) desired.lerp(this.lowSpot(target), low);
    if (!this.build && !this.edit && !this.freecam) {
      // Weg versperrt: näher an den Ball. Schnell heran, langsam wieder zurück
      const eye = new THREE.Vector3(target.x, target.y + 0.2, target.z);
      const free = freePath(eye, desired, this.camBodies, this.scenery?.built.obstacles ?? []);
      this.camFree += (free - this.camFree) * Math.min(1, dt * (free < this.camFree ? 14 : 3));
      if (this.camFree < 0.999) desired.lerpVectors(eye, desired, this.camFree);
      liftAboveGround(desired, (x, z) => this.scenery!.built.heightAt(x, z));
    }
    this.camera.position.lerp(desired, Math.min(1, dt * (eased || low ? 14 : 8)));
    this.camera.lookAt(target.x, target.y + 0.2 - 0.12 * low, target.z);
    // nach dem Bierfass schwankt die Kamera ein wenig
    if (this.mirror > 0) this.camera.rotateZ(Math.sin(performance.now() / 600) * 0.06);
    this.shake.apply(this.camera, dt);
    // Sonne (und Schatten) wandern mit, damit auch lange Bahnen Schatten haben
    this.placeSun(target);
  }

  /** Taste V gehalten: Kamera fährt zur Fahne und beim Loslassen zurück. Gibt den weichen Fortschritt zurück. */
  private updatePeek(dt: number, own: boolean): number {
    const on = own && this.keys.has('v') && this.drag !== 'charge' && !this.paused && !this.sunk && !this.buildPhase && !this.menuMode;
    this.peek = own ? THREE.MathUtils.clamp(this.peek + (on ? dt : -dt) / 0.6, 0, 1) : 0;
    return THREE.MathUtils.smoothstep(this.peek, 0, 1);
  }

  /** Taste G gehalten: Kamera geht hinter dem Ball in die Hocke, so sieht man das Gefälle */
  private updateLow(dt: number, own: boolean): number {
    const on = own && this.keys.has('g') && this.canShoot() && this.drag !== 'charge' && !this.paused;
    this.low = own ? THREE.MathUtils.clamp(this.low + (on ? dt : -dt) / 0.4, 0, 1) : 0;
    return THREE.MathUtils.smoothstep(this.low, 0, 1);
  }

  /** Platz dicht über der Bahn hinter dem Ball. Ist dahinter eine Bande, bleibt die Kamera davor */
  private lowSpot(ball: THREE.Vector3): THREE.Vector3 {
    const n = this.groundNormal;
    const back = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (n.y > 0.3) back.y = -(back.x * n.x + back.z * n.z) / n.y;
    const eye = ball.clone().setY(ball.y + 0.07);
    const to = eye.clone().addScaledVector(back, 1.25);
    const free = freePath(eye, to, this.holeBodies, [], 0.35);
    return eye.lerp(to, free).setY(ball.y + back.y * 1.25 * free + 0.07);
  }

  /** Fahrt durchs Rohr aus der Sicht des Balls */
  private updateTubeView(dt: number) {
    const v = this.ball.velocity;
    const ahead = new THREE.Vector3(v.x, v.y, v.z).normalize();
    this.ballMesh.visible = false;
    if (this.camera.fov !== 88) {
      this.camera.fov = 88;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this.ballMesh.position).addScaledVector(ahead, -0.05);
    this.camera.lookAt(this.ballMesh.position.clone().addScaledVector(ahead, 1));
    // beim Herauskommen schaut die Kamera schon in Fahrtrichtung
    this.yaw = Math.atan2(-v.x, -v.z);
    this.shake.apply(this.camera, dt);
    this.placeSun(this.ballMesh.position);
  }

  /** Ganze Bahn von oben */
  private updateTopView(dt: number) {
    const o = overview(this.outline(), this.camera.fov, this.camera.aspect);
    const at = o.center.clone();
    at.y += o.height;
    this.camera.position.lerp(at, Math.min(1, dt * 6));
    this.camera.up.copy(o.up);
    this.camera.lookAt(this.camera.position.x, 0, this.camera.position.z);
    this.camera.up.set(0, 1, 0);
    this.setFogFar(o.height * 4);
    this.placeSun(o.center);
  }

  /** Alles, was von oben zu sehen sein muss: Bahn, Loch und Bodenplatten */
  private outline(): THREE.Vector3[] {
    const points = [this.cup, new THREE.Vector3(...this.hole!.start), ...this.tracks.flatMap((t) => t.samples.map((s) => s.center))];
    for (const o of this.placeable) points.push(...boxCorners(o));
    return points;
  }

  /** Foto der ganzen Bahn von oben, ohne Bälle und Himmel */
  aerial(width: number, height: number): { picture: HTMLCanvasElement; camera: THREE.PerspectiveCamera } {
    const camera = new THREE.PerspectiveCamera(28, width / height, 10, 2000);
    const o = overview(this.outline(), camera.fov, camera.aspect);
    camera.position.copy(o.center).y += o.height;
    camera.up.copy(o.up);
    camera.lookAt(o.center);
    camera.updateMatrixWorld();
    const hide = [this.backdrop.sky, this.backdrop.weather, this.fx.group, this.pickupGroup, this.ballMesh, this.aimArrow.mesh, this.club.group, this.landing.mesh, this.dots, ...[...this.ghosts.values()].map((x) => x.mesh)].filter((x) => x.visible);
    for (const x of hide) x.visible = false;
    const fog = this.scene.fog as THREE.Fog;
    const old = { near: fog.near, far: fog.far, ratio: this.renderer.getPixelRatio() };
    fog.near = o.height * 4;
    fog.far = o.height * 8;
    // Schatten für die ganze Bahn statt nur um den Ball
    const shadow = this.sun.shadow.camera;
    const half = o.height * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const far = shadow.far;
    this.placeSun(o.center);
    this.sun.position.addScaledVector(SUN_DIR.clone().normalize(), half);
    Object.assign(shadow, { left: -half, right: half, top: half, bottom: -half, far: half * 3 });
    shadow.updateProjectionMatrix();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.render(this.scene, camera);
    const picture = document.createElement('canvas');
    picture.width = width;
    picture.height = height;
    picture.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0, width, height);
    // alles wieder wie vorher
    this.renderer.setPixelRatio(old.ratio);
    this.resize();
    const s = SHADOW_HALF;
    Object.assign(shadow, { left: -s, right: s, top: s, bottom: -s, far });
    shadow.updateProjectionMatrix();
    fog.near = old.near;
    fog.far = old.far;
    for (const x of hide) x.visible = true;
    return { picture, camera };
  }

  /** Licht folgt dem Ziel, aber nur in ganzen Schattenpixeln */
  private placeSun(target: THREE.Vector3) {
    const back = SUN_DIR.clone().normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
    const up = back.clone().cross(right);
    const px = (SHADOW_HALF * 2) / SHADOW_SIZE;
    const snap = (axis: THREE.Vector3) => {
      const d = target.dot(axis);
      return Math.round(d / px) * px - d;
    };
    this.sun.target.position.copy(target).addScaledVector(right, snap(right)).addScaledVector(up, snap(up));
    this.sun.position.copy(this.sun.target.position).add(SUN_DIR);
  }

  private resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
