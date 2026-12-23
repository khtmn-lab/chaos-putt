// Gegenstände, die Spieler im Party-Modus auf die Strecke stellen.
// Neuer Gegenstand: Eintrag in ITEMS + Fall in itemPieces().
import * as THREE from 'three';
import { bananaModel, conveyorModel, beerBarrelModel, bombModel, boosterModel, bumperModel, fanModel, kickerModel, launchpadModel, magnetModel, mineModel, movingWallBlock, movingWallRails, mysteryBoxModel, spinnerArm, spinnerBase, trampolineModel, wallModel, wreckerBall, wreckerFrame } from './models';
import { GLOVE_REACH, GLOVE_WIDTH, newPunch } from '../glove';
import { HAMMER_R } from '../hammer';
import { SPRAY_R } from '../sprinkler';
import { CUP_DEPTH, CUP_R, flagModel } from './build';
import { fakeHoleModel, gloveModel, sprinklerModel } from './new-models';
import { flipperArm, flipperBase, foggerModel, hammerModel, pipeModel, turntableModel } from './party-models';
import type { ItemType, Piece, PlacedItem, Quat, SurfaceId, Vec3 } from './types';

export interface ItemInfo {
  name: string;
  description: string;
  /** Kollidiert der Gegenstand (sonst Fläche/Effekt) */
  solid: boolean;
}

export const ITEMS: Record<ItemType, ItemInfo> = {
  block: { name: 'Mauer', description: 'Versperrt den Weg', solid: true },
  bumper: { name: 'Bumper', description: 'Federt Bälle zurück', solid: true },
  spinner: { name: 'Drehmühle', description: 'Schlägt Bälle weg', solid: true },
  kicker: { name: 'Schanze', description: 'Rampe nach oben', solid: true },
  ice: { name: 'Eisfläche', description: 'Spiegelglatt', solid: false },
  sand: { name: 'Sandfalle', description: 'Bremst stark', solid: false },
  booster: { name: 'Booster', description: 'Schub in Pfeilrichtung', solid: false },
  bomb: { name: 'Bombe', description: 'Räumt alles im Umkreis weg', solid: false },
  trampoline: { name: 'Trampolin', description: 'Schleudert hoch', solid: false },
  magnet: { name: 'Magnet', description: 'Zieht Bälle an', solid: true },
  wrecker: { name: 'Abrissbirne', description: 'Schwingt quer über die Strecke', solid: true },
  launchpad: { name: 'Launchpad', description: 'Schießt in Pfeilrichtung hoch', solid: false },
  fan: { name: 'Ventilator', description: 'Pustet, auch neben der Strecke', solid: true },
  movingwall: { name: 'Bewegliche Mauer', description: 'Fährt hin und her', solid: true },
  sticky: { name: 'Klebefläche', description: 'Ball bleibt fast stecken', solid: false },
  oil: { name: 'Ölfläche', description: 'Schnell und rutschig', solid: false },
  mine: { name: 'Mine', description: 'Explodiert einmal', solid: false },
  beer: { name: 'Bierfass', description: '3 Schläge gespiegelte Steuerung', solid: true },
  conveyor: { name: 'Förderband', description: 'Schiebt Bälle weg', solid: false },
  tanks: { name: 'Hole of Tanks', description: 'Panzer schießen auf Bälle', solid: false },
  hammer: { name: 'Riesenhammer', description: 'Schlägt im Takt auf die Bahn', solid: true },
  wave: { name: 'Wellenboden', description: 'Die Bahn wogt auf und ab', solid: false },
  turntable: { name: 'Drehscheibe', description: 'Lenkt Bälle ab', solid: false },
  flipper: { name: 'Flipperhebel', description: 'Schlägt im Takt zu', solid: true },
  pipe: { name: 'Rohr', description: 'Schickt Bälle um die Ecke', solid: true },
  fogger: { name: 'Nebelmaschine', description: 'Hüllt alles in Dampf', solid: true },
  fakebox: { name: 'Falsche Kiste', description: 'Kiste mit böser Überraschung', solid: false },
  fakehole: { name: 'Falsches Loch', description: 'Spuckt den Ball wieder aus', solid: false },
  glove: { name: 'Boxhandschuh', description: 'Schlägt zu, wenn ein Ball vorbeirollt', solid: true },
  sprinkler: { name: 'Rasensprenger', description: 'Der Strahl drückt Bälle weg', solid: true },
  banana: { name: 'Bananenschale', description: 'Wer drüberrollt, rutscht weg', solid: false },
};

/** Gibt es in Chaos-Runden nicht mehr. Kampagnen und eigene Strecken benutzen sie weiter. */
const RETIRED: ItemType[] = ['ice', 'sticky', 'trampoline', 'wrecker', 'fan', 'tanks'];

/** Gegenstände, die nicht in der Bau-Phase angeboten werden (die Bananenschale kommt aus einem Power-Up) */
export const HIDDEN_ITEMS: ItemType[] = ['banana', ...RETIRED];

/** Fallen, die sich tarnen: Nur wer sie aufgestellt hat, erkennt sie */
export const SECRET_ITEMS: ItemType[] = ['fakebox', 'fakehole'];

/**
 * Untergründe: bedecken ein Stück der Strecke in voller Breite, etwa 1/5 des Abschnitts lang,
 * mittig um den Punkt, an dem sie abgestellt werden (Länge siehe TERRAIN_LENGTH)
 */
export const TERRAIN_LENGTH = { share: 1 / 5, min: 2.5, max: 8 };
export const TERRAIN_ITEMS: Partial<Record<ItemType, SurfaceId>> = { ice: 'ice', sand: 'sand', sticky: 'sticky', oil: 'oil', tanks: 'grass', wave: 'grass' };

/** Gegenstände, die auch neben der Strecke (auf dem Gelände) stehen dürfen */
export const ANYWHERE_ITEMS: ItemType[] = ['fan'];
export const isTerrain = (t: ItemType) => t in TERRAIN_ITEMS;

/** Was sich im Strecken-Editor an einem Hindernis regeln lässt (Faktor `power`, 1 = normal) */
export const TUNABLE: Partial<Record<ItemType, 'Tempo' | 'Stärke'>> = {
  spinner: 'Tempo',
  movingwall: 'Tempo',
  wrecker: 'Tempo',
  booster: 'Stärke',
  fan: 'Stärke',
  magnet: 'Stärke',
  trampoline: 'Stärke',
  launchpad: 'Stärke',
  conveyor: 'Stärke',
};
export const POWER_RANGE = { min: 0.5, max: 1.5, step: 0.1 };

export const BOMB_RADIUS = 3.5;

/** Mindestabstände, damit Start und Loch frei bleiben */
export const KEEP_FREE = { start: 4, cup: 2.5 };

/** So viele Gegenstände bietet eine Bau-Phase an; weniger darf der Host nicht übrig lassen */
export const MIN_ITEMS = 3;

/** Bauzeit in Sekunden, wählbar in der Lobby */
export const BUILD_TIMES = [20, 40, 60];
export const BUILD_TIME = 40;

/** Zufällige Auswahl für eine Bau-Phase: verschiedene Gegenstände, jeder gleich wahrscheinlich. off = vom Host abgewählt, not = diesmal möglichst nicht */
export function randomOffer(off: ItemType[] = [], not: ItemType[] = [], n = MIN_ITEMS): ItemType[] {
  const every = (Object.keys(ITEMS) as ItemType[]).filter((t) => !HIDDEN_ITEMS.includes(t));
  let allowed = every.filter((t) => !off.includes(t));
  if (allowed.length < n) allowed = every;
  let all = allowed.filter((t) => !not.includes(t));
  if (all.length < n) all = allowed;
  const out: ItemType[] = [];
  const rnd = new Uint32Array(1);
  while (out.length < n) {
    crypto.getRandomValues(rnd);
    const t = all[rnd[0] % all.length];
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** Ausrichtung: Gegenstand steht senkrecht auf der Fläche und ist um yaw gedreht */
export function itemQuat(normal: Vec3, yaw: number): THREE.Quaternion {
  return new THREE.Quaternion()
    .setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...normal).normalize())
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
}

/** Gleiche Phase auf allen Geräten, aber verschieden für verschiedene Gegenstände */
function phaseOf(pos: Vec3) {
  const x = Math.sin(pos[0] * 12.9898 + pos[2] * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * Math.PI * 2;
}

/** Wandelt einen platzierten Gegenstand in normale Bahn-Bauteile um (Physik + Modell). power = Regler aus dem Editor, final = große Finalrunde */
export function itemPieces(item: Pick<PlacedItem, 'type' | 'pos' | 'normal' | 'yaw'> & { id?: string; power?: number; final?: boolean }): Piece[] {
  const power = item.power ?? 1;
  const q = itemQuat(item.normal, item.yaw);
  const quat: Quat = [q.x, q.y, q.z, q.w];
  const base = new THREE.Vector3(...item.pos);
  const up = new THREE.Vector3(...item.normal).normalize();
  const at = (h: number, fwd = 0, side = 0): Vec3 => {
    const v = base.clone().addScaledVector(up, h).add(new THREE.Vector3(side, 0, fwd).applyQuaternion(q));
    return [v.x, v.y, v.z];
  };
  /** Modell an die Stelle des Gegenstands setzen */
  const deco = (model: THREE.Object3D): Piece => {
    model.position.copy(base);
    model.quaternion.copy(q);
    return { type: 'deco', visual: model };
  };
  const phase = phaseOf(item.pos);
  switch (item.type) {
    case 'block':
      return [{ type: 'box', role: 'wall', pos: at(0.2), size: [2.2, 0.55, 0.3], quat, visual: null }, deco(wallModel())];
    case 'bumper':
      return [{ type: 'bumper', pos: at(-0.05), radius: 0.5, height: 0.5, surface: 'bumper', visual: null }, deco(bumperModel())];
    case 'spinner':
      return [
        deco(spinnerBase()),
        {
          type: 'mover',
          motion: 'spin',
          pos: at(0.15),
          quat,
          size: [3, 0.26, 0.16],
          offset: [0, 0, 0],
          amp: 0,
          // Drehrichtung aus der Ausrichtung ableiten, damit sie auf allen Geräten gleich ist
          freq: 0.26 * power * (Math.floor(Math.abs(item.yaw) * 100) % 2 ? 1 : -1),
          phase,
          visual: spinnerArm(3),
        },
      ];
    case 'kicker': {
      // Keil: geneigte Platte, vordere Kante knapp unter der Oberfläche
      const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(16));
      const kq = q.clone().multiply(tilt);
      return [
        { type: 'box', role: 'floor', pos: at(0.06, -0.1), size: [2.2, 0.3, 1.8], quat: [kq.x, kq.y, kq.z, kq.w], surface: 'grass', visual: null },
        deco(kickerModel()),
      ];
    }
    case 'ice':
    case 'sand':
    case 'sticky':
    case 'oil':
    case 'tanks':
    case 'wave':
      // Untergründe baut game.ts über den ganzen Streckenabschnitt
      return [];
    case 'booster':
      return [{ type: 'zone', effect: 'boost', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.6, 2.6], color: 0xffb703, gain: power, visual: null }, deco(boosterModel())];
    case 'bomb':
      return [];
    case 'trampoline':
      return [
        { type: 'zone', effect: 'launch', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.7, 1.7], color: 0, strength: 6.5 * power, visual: null },
        deco(trampolineModel()),
      ];
    case 'magnet': {
      const R = 3.4;
      return [
        { type: 'zone', effect: 'magnet', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [R * 2, R * 2], color: 0, strength: 6 * power, height: [-0.1, 1], visual: null },
        { type: 'bumper', pos: at(-0.05), radius: 0.36, height: 0.9, surface: 'wall', visual: null },
        deco(magnetModel(R)),
      ];
    }
    case 'wrecker': {
      const legX = 4.2, height = 9.5, R = 0.9;
      const arm = height - R - 0.03;
      return [
        { type: 'bumper', pos: at(-0.05, 0, -legX), radius: 0.3, height, surface: 'wall', visual: null },
        { type: 'bumper', pos: at(-0.05, 0, legX), radius: 0.3, height, surface: 'wall', visual: null },
        deco(wreckerFrame(legX, height)),
        {
          type: 'mover',
          motion: 'swing',
          shape: 'sphere',
          pos: at(height),
          quat,
          size: [R, R, R],
          offset: [0, -arm, 0],
          amp: 0.35,
          freq: 0.18 * power,
          phase,
          surface: 'bumper',
          visual: wreckerBall(R, arm),
        },
      ];
    }
    case 'launchpad':
      return [
        { type: 'zone', effect: 'launchpad', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.5, 1.5], color: 0, strength: 6.5, gain: power, visual: null },
        deco(launchpadModel()),
      ];
    case 'fan': {
      // steht immer aufrecht (auch am Hang neben der Strecke)
      const fq = itemQuat([0, 1, 0], item.yaw);
      const fquat: Quat = [fq.x, fq.y, fq.z, fq.w];
      const fat = (h: number, fwd = 0, side = 0): Vec3 => {
        const v = base.clone().add(new THREE.Vector3(side, h, fwd).applyQuaternion(fq));
        return [v.x, v.y, v.z];
      };
      const radius = 1.9, hub = radius + 0.55, reach = 14, width = 5, legX = radius + 0.3;
      const ring = radius + 0.22;
      const model = fanModel(radius, hub, reach, width);
      model.position.copy(base);
      model.quaternion.copy(fq);
      return [
        { type: 'box', role: 'wall', pos: fat((hub + 0.2) / 2, 0.35, -legX), size: [0.32, hub + 0.2, 0.55], quat: fquat, visual: null },
        { type: 'box', role: 'wall', pos: fat((hub + 0.2) / 2, 0.35, legX), size: [0.32, hub + 0.2, 0.55], quat: fquat, visual: null },
        // Gehäuse: unten ist Platz, der Ball rollt darunter durch
        { type: 'box', role: 'wall', pos: fat(hub + 0.25, 0.35), size: [ring * 2, ring * 2 - 0.5, 0.7], quat: fquat, visual: null },
        // Wind wirkt auch weit oberhalb/unterhalb (Ventilator neben einer höheren oder tieferen Strecke)
        { type: 'zone', effect: 'wind', pos: fat(0, -reach / 2), normal: [0, 1, 0], yaw: item.yaw, size: [width, reach], color: 0, strength: 12.8, gain: power, height: [-3.5, 6], visual: null },
        { type: 'deco', visual: model },
      ];
    }
    case 'movingwall': {
      const amp = 1.7, w = 1.6, h = 0.5, d = 0.3;
      // manche schneller, manche langsamer (aus der Position abgeleitet, auf allen Geräten gleich)
      const freq = (0.15 + (phase / (Math.PI * 2)) * 0.4) * power;
      return [
        deco(movingWallRails(amp * 2 + w)),
        { type: 'mover', motion: 'slide', pos: at(h / 2 + 0.08), quat, size: [w, h, d], offset: [0, 0, 0], amp, freq, phase, visual: movingWallBlock(w, h, d) },
      ];
    }
    case 'mine':
      return [
        { type: 'zone', effect: 'mine', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [0.9, 0.9], color: 0, height: [-0.1, 0.4], tag: item.id, visual: null },
        deco(mineModel()),
      ];
    case 'beer': {
      const R = 0.7, L = 1.8;
      return [
        { type: 'box', role: 'wall', pos: at(0.35, 0, -0.62), size: [0.14, 0.7, L], quat, visual: null },
        { type: 'box', role: 'wall', pos: at(0.35, 0, 0.62), size: [0.14, 0.7, L], quat, visual: null },
        { type: 'zone', effect: 'beer', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.0, L], color: 0, height: [-0.1, 0.6], tag: item.id, visual: null },
        deco(beerBarrelModel(R, L)),
      ];
    }
    case 'conveyor': {
      const w = 1.8, l = 3.2;
      return [
        { type: 'zone', effect: 'conveyor', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [w, l], color: 0, gain: power, height: [-0.1, 0.5], visual: null },
        deco(conveyorModel(w, l)),
      ];
    }
    case 'hammer':
      // Kopf und Stiel sind nicht fest: der Schlag ist eine Ballregel (hammer.ts)
      return [
        { type: 'box', role: 'wall', pos: at(0.4, HAMMER_ARM), size: [0.6, 0.9, 0.5], quat, visual: null },
        { type: 'zone', effect: 'hammer', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [HAMMER_R * 2 + 0.4, HAMMER_R * 2 + 0.4], color: 0, strength: phase, height: [-0.1, 0.65], visual: null },
        deco(hammerModel(HAMMER_R, HAMMER_ARM, phase)),
      ];
    case 'turntable': {
      const speed = 2.4 * (Math.floor(Math.abs(item.yaw) * 100) % 2 ? 1 : -1);
      return [
        { type: 'zone', effect: 'turn', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [TURNTABLE_R * 2, TURNTABLE_R * 2], color: 0, strength: speed, height: [-0.1, 0.3], visual: null },
        deco(turntableModel(TURNTABLE_R, speed)),
      ];
    }
    case 'flipper': {
      const l = 1.6;
      return [
        deco(flipperBase()),
        { type: 'mover', motion: 'flip', pos: at(0.18), quat, size: [l, 0.28, 0.22], offset: [l / 2 - 0.05, 0, 0], amp: 0.55, freq: 1 / 2.2, phase, visual: flipperArm(l) },
      ];
    }
    case 'pipe':
      return pipePieces(item, at, q, deco);
    case 'fogger':
      return [{ type: 'box', role: 'wall', pos: at(0.25), size: [0.55, 0.6, 0.75], quat, visual: null }, deco(foggerModel(2.9))];
    case 'fakebox':
      return [
        { type: 'zone', effect: 'fakebox', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [0.7, 0.7], color: 0, height: [-0.1, 0.9], tag: item.id, visual: null },
        deco(mysteryBoxModel()),
      ];
    case 'fakehole':
      return [
        { type: 'zone', effect: 'fakehole', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [CUP_R * 2, CUP_R * 2], color: 0, height: [-0.1, 0.25], visual: null },
        // so hoch wie die echte Fahne, die unten im Loch steht
        deco(fakeHoleModel(CUP_R, flagModel(1.7 - CUP_DEPTH, item.final))),
      ];
    case 'glove': {
      const punch = newPunch();
      return [
        { type: 'box', role: 'wall', pos: at(0.28, 0.3), size: [0.62, 0.56, 0.5], quat, visual: null },
        { type: 'zone', effect: 'glove', pos: at(0, -GLOVE_REACH / 2), normal: item.normal, yaw: item.yaw, size: [GLOVE_WIDTH, GLOVE_REACH], color: 0, height: [-0.1, 0.6], punch, visual: null },
        deco(gloveModel(punch)),
      ];
    }
    case 'sprinkler':
      return [
        { type: 'bumper', pos: at(-0.05), radius: 0.18, height: 0.5, surface: 'wall', visual: null },
        { type: 'zone', effect: 'spray', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [SPRAY_R * 2, SPRAY_R * 2], color: 0, strength: phase, height: [-0.1, 0.8], visual: null },
        deco(sprinklerModel(phase)),
      ];
    case 'banana':
      return [
        { type: 'zone', effect: 'banana', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [0.6, 0.6], color: 0, height: [-0.1, 0.4], tag: item.id, visual: null },
        deco(bananaModel()),
      ];
  }
}

const TURNTABLE_R = 1.3;
/** So weit steht der Sockel des Hammers hinter der Stelle, auf die er schlägt */
const HAMMER_ARM = 1.9;

/** Rohr mit 90-Grad-Bogen: vorne (+z) hinein, rechts (+x) heraus, und umgekehrt */
function pipePieces(item: Pick<PlacedItem, 'normal' | 'pos'>, at: (h: number, fwd?: number, side?: number) => Vec3, q: THREE.Quaternion, deco: (m: THREE.Object3D) => Piece): Piece[] {
  const R = 0.9, r = 0.3, left = -0.6, back = 1, turn = 0.2, right = 1.1;
  // Mittellinie: gerade, Viertelbogen, gerade
  const line: { x: number; z: number; a: number }[] = [{ x: left, z: back, a: 0 }];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    line.push({ x: left + R - Math.cos(a) * R, z: turn - Math.sin(a) * R, a });
  }
  line.push({ x: right, z: turn - R, a: Math.PI / 2 });
  const ring = (i: number, end: boolean) => ({ at: new THREE.Vector3(line[i].x, r, line[i].z), dir: new THREE.Vector3(Math.sin(line[i].a), 0, -Math.cos(line[i].a)), end });
  const out: Piece[] = [deco(pipeModel(line.map((p) => new THREE.Vector3(p.x, r, p.z)), r, [ring(0, true), ring(1, false), ring(9, false), ring(10, true)]))];
  // Außen feste Wände, an den Öffnungen etwas zurückgesetzt
  const solid = [{ x: left, z: back - 0.12 }, line[1], line[3], line[5], line[7], line[9], { x: right - 0.12, z: turn - R }];
  for (let i = 1; i < solid.length; i++) {
    const a = solid[i - 1], b = solid[i];
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const bq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
    out.push({ type: 'box', role: 'wall', pos: at(r, (a.z + b.z) / 2, (a.x + b.x) / 2), size: [r * 2, r * 2, Math.hypot(b.x - a.x, b.z - a.z)], quat: [bq.x, bq.y, bq.z, bq.w], visual: null });
  }
  const path = line.map((p) => at(0.1, p.z, p.x));
  // yaw 0 heißt: Ball rollt in Richtung -z hinein
  for (const [i, turnBy, way] of [[0, 0, path], [10, Math.PI / 2, [...path].reverse()]] as const) {
    const zq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turnBy));
    const e = new THREE.Vector3(0, 0, -1).applyQuaternion(zq);
    const [x, y, z] = path[i];
    // Fangbereich reicht vor die Öffnung, damit auch schnelle Bälle nicht am Rand abprallen
    const pos: Vec3 = [x - e.x * 0.1, y - e.y * 0.1, z - e.z * 0.1];
    out.push({ type: 'zone', effect: 'pipe', pos, normal: item.normal, yaw: yawIn(item.normal, zq), size: [0.5, 0.44], color: 0, height: [-0.2, 0.45], path: [...way], visual: null });
  }
  return out;
}

/** Drehung um die Normale, die zusammen mit itemQuat wieder q ergibt */
function yawIn(normal: Vec3, q: THREE.Quaternion) {
  const rest = itemQuat(normal, 0).invert().multiply(q);
  return 2 * Math.atan2(rest.y, rest.w);
}

/** Vorschau-Modell beim Aufstellen */
export function previewPieces(type: ItemType): Piece[] {
  if (type === 'bomb') return [{ type: 'deco', visual: bombModel() }];
  // Eis/Sand: Vorschau zeigt game.ts direkt als Belag auf der Strecke
  if (TERRAIN_ITEMS[type]) return [];
  return itemPieces({ type, pos: [0, 0, 0], normal: [0, 1, 0], yaw: 0 });
}

/** Gegenstand zur Liste hinzufügen. Bombe: entfernt alles im Umkreis (Eis/Sand, wenn ihre Mitte nah genug ist). */
export function applyItem(list: PlacedItem[], item: PlacedItem): PlacedItem[] {
  if (item.type !== 'bomb') return [...list, item];
  const c = new THREE.Vector3(...item.pos);
  return list.filter((i) => new THREE.Vector3(...i.pos).distanceTo(c) > BOMB_RADIUS + (isTerrain(i.type) ? TERRAIN_LENGTH.max / 4 : 0));
}
