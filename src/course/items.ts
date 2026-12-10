// Gegenstände, die Spieler im Party-Modus auf die Strecke stellen.
// Neuer Gegenstand: Eintrag in ITEMS + Fall in itemPieces().
import * as THREE from 'three';
import { bananaModel, conveyorModel, beerBarrelModel, bombModel, boosterModel, bumperModel, fanModel, kickerModel, launchpadModel, magnetModel, mineModel, movingWallBlock, movingWallRails, spinnerArm, spinnerBase, trampolineModel, wallModel, wreckerBall, wreckerFrame } from './models';
import type { ItemType, Piece, PlacedItem, Quat, SurfaceId, Vec3 } from './types';

export interface ItemInfo {
  name: string;
  description: string;
  /** Kollidiert der Gegenstand (sonst Fläche/Effekt) */
  solid: boolean;
}

export const ITEMS: Record<ItemType, ItemInfo> = {
  block: { name: 'Mauer', description: 'Ein Stück Mauer quer auf die Strecke', solid: true },
  bumper: { name: 'Bumper', description: 'Federt den Ball kräftig zurück', solid: true },
  spinner: { name: 'Drehmühle', description: 'Dreht sich und schlägt Bälle weg', solid: true },
  kicker: { name: 'Schanze', description: 'Rampe, schickt den Ball in die Luft', solid: true },
  ice: { name: 'Eisfläche', description: 'Ein Stück Strecke in voller Breite wird spiegelglatt', solid: false },
  sand: { name: 'Sandfalle', description: 'Ein Stück Strecke in voller Breite wird zur Sandfalle', solid: false },
  booster: { name: 'Booster', description: 'Beschleunigt in Pfeilrichtung', solid: false },
  bomb: { name: 'Bombe', description: 'Räumt alles im Umkreis weg', solid: false },
  trampoline: { name: 'Trampolin', description: 'Schleudert den Ball hoch in die Luft', solid: false },
  magnet: { name: 'Magnet', description: 'Zieht Bälle in der Nähe zu sich heran', solid: true },
  wrecker: { name: 'Abrissbirne', description: 'Riesige Stahlkugel, schwingt quer über die Strecke', solid: true },
  launchpad: { name: 'Launchpad', description: 'Schießt den Ball in Pfeilrichtung in die Luft', solid: false },
  fan: { name: 'Ventilator', description: 'Riesiger Ventilator, darf auch neben der Strecke stehen und pustet Bälle runter', solid: true },
  movingwall: { name: 'Bewegliche Mauer', description: 'Fährt hin und her, mal schnell, mal langsam', solid: true },
  sticky: { name: 'Klebefläche', description: 'Klebriger Schleim, der Ball bleibt fast stecken', solid: false },
  oil: { name: 'Ölfläche', description: 'Beschleunigt, danach rutscht der Ball mit Ölspur weiter', solid: false },
  mine: { name: 'Mine', description: 'Einmalig: schießt den Ball in die Stratosphäre', solid: false },
  beer: { name: 'Bierfass', description: 'Wer durchrollt, hat 3 Schläge lang gespiegelte Steuerung', solid: true },
  conveyor: { name: 'Förderband', description: 'Wer drauf landet, wird weggeschoben. Drüberrollen gibt einen kleinen Schub', solid: false },
  tanks: { name: 'Hole of Tanks', description: 'Ein Stück Wiese mit kleinen Panzern, die auf jeden Ball schießen, den sie sehen', solid: false },
  banana: { name: 'Bananenschale', description: 'Wer drüberrollt, rutscht weg', solid: false },
};

/** Gegenstände, die nicht in der Bau-Phase angeboten werden (kommen aus Power-Ups) */
export const HIDDEN_ITEMS: ItemType[] = ['banana'];

/**
 * Untergründe: bedecken ein Stück der Strecke in voller Breite, etwa 1/5 des Abschnitts lang,
 * mittig um den Punkt, an dem sie abgestellt werden (Länge siehe TERRAIN_LENGTH)
 */
export const TERRAIN_LENGTH = { share: 1 / 5, min: 2.5, max: 8 };
export const TERRAIN_ITEMS: Partial<Record<ItemType, SurfaceId>> = { ice: 'ice', sand: 'sand', sticky: 'sticky', oil: 'oil', tanks: 'grass' };

/** Gegenstände, die auch neben der Strecke (auf dem Gelände) stehen dürfen */
export const ANYWHERE_ITEMS: ItemType[] = ['fan'];
export const isTerrain = (t: ItemType) => t in TERRAIN_ITEMS;

export const BOMB_RADIUS = 3.5;

/** Mindestabstände, damit Start und Loch frei bleiben */
export const KEEP_FREE = { start: 4, cup: 2.5 };

/**
 * Zufällige Auswahl für eine Bau-Phase. Gezogen wird aus einem gemischten Stapel aller Gegenstände:
 * Erst wenn jeder Gegenstand einmal dran war, wird neu gemischt. So kommt jeder gleich oft,
 * und direkt hintereinander gibt es keine Wiederholungen.
 */
let bag: ItemType[] = [];
let lastOffer: ItemType[] = [];
function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  const rnd = new Uint32Array(a.length);
  crypto.getRandomValues(rnd);
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd[i] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function randomOffer(n = 3): ItemType[] {
  const all = (Object.keys(ITEMS) as ItemType[]).filter((t) => !HIDDEN_ITEMS.includes(t));
  const out: ItemType[] = [];
  while (out.length < n) {
    if (!bag.length) {
      // neu mischen, Gegenstände aus der letzten Auswahl ans Ende
      const fresh = shuffled(all.filter((t) => !out.includes(t)));
      bag = [...fresh.filter((t) => !lastOffer.includes(t)), ...fresh.filter((t) => lastOffer.includes(t))];
    }
    const t = bag.shift()!;
    if (!out.includes(t)) out.push(t);
  }
  lastOffer = out;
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

/** Wandelt einen platzierten Gegenstand in normale Bahn-Bauteile um (Physik + Modell) */
export function itemPieces(item: Pick<PlacedItem, 'type' | 'pos' | 'normal' | 'yaw'> & { id?: string }): Piece[] {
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
          freq: 0.26 * (Math.floor(Math.abs(item.yaw) * 100) % 2 ? 1 : -1),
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
      // Untergründe baut game.ts über den ganzen Streckenabschnitt
      return [];
    case 'booster':
      return [{ type: 'zone', effect: 'boost', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.6, 2.6], color: 0xffb703, visual: null }, deco(boosterModel())];
    case 'bomb':
      return [];
    case 'trampoline':
      return [
        { type: 'zone', effect: 'launch', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.7, 1.7], color: 0, strength: 6.5, visual: null },
        deco(trampolineModel()),
      ];
    case 'magnet': {
      const R = 3.4;
      return [
        { type: 'zone', effect: 'magnet', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [R * 2, R * 2], color: 0, strength: 6, height: [-0.1, 1], visual: null },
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
          freq: 0.18,
          phase,
          surface: 'bumper',
          visual: wreckerBall(R, arm),
        },
      ];
    }
    case 'launchpad':
      return [
        { type: 'zone', effect: 'launchpad', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.5, 1.5], color: 0, strength: 6.5, visual: null },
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
        { type: 'zone', effect: 'wind', pos: fat(0, -reach / 2), normal: [0, 1, 0], yaw: item.yaw, size: [width, reach], color: 0, strength: 12.8, height: [-3.5, 6], visual: null },
        { type: 'deco', visual: model },
      ];
    }
    case 'movingwall': {
      const amp = 1.7, w = 1.6, h = 0.5, d = 0.3;
      // manche schneller, manche langsamer (aus der Position abgeleitet, auf allen Geräten gleich)
      const freq = 0.15 + (phase / (Math.PI * 2)) * 0.4;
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
        { type: 'zone', effect: 'conveyor', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [w, l], color: 0, height: [-0.1, 0.5], visual: null },
        deco(conveyorModel(w, l)),
      ];
    }
    case 'banana':
      return [
        { type: 'zone', effect: 'banana', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [0.6, 0.6], color: 0, height: [-0.1, 0.4], tag: item.id, visual: null },
        deco(bananaModel()),
      ];
  }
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
