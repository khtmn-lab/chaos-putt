// Gegenstände, die Spieler im Party-Modus auf die Strecke stellen.
// Neuer Gegenstand: Eintrag in ITEMS + Fall in itemPieces().
import * as THREE from 'three';
import { bombModel, boosterModel, bumperModel, fanModel, kickerModel, magnetModel, pendulumArm, pendulumFrame, sliderRails, sliderWall, spinnerArm, spinnerBase, terrainMarker, trampolineModel, wallModel } from './models';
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
  ice: { name: 'Eisfläche', description: 'Macht einen ganzen Abschnitt spiegelglatt', solid: false },
  sand: { name: 'Sandfalle', description: 'Ein ganzer Abschnitt wird zur Sandfalle', solid: false },
  booster: { name: 'Booster', description: 'Beschleunigt in Pfeilrichtung', solid: false },
  bomb: { name: 'Bombe', description: 'Räumt alles im Umkreis weg, auch Eis und Sand im Abschnitt', solid: false },
  trampoline: { name: 'Trampolin', description: 'Schleudert den Ball hoch in die Luft', solid: false },
  magnet: { name: 'Magnet', description: 'Zieht Bälle in der Nähe zu sich heran', solid: true },
  pendulum: { name: 'Pendel', description: 'Schwingt quer über die Strecke', solid: true },
  slider: { name: 'Schiebewand', description: 'Fährt hin und her und versperrt den Weg', solid: true },
  fan: { name: 'Ventilator', description: 'Bläst den Ball in Pfeilrichtung weg', solid: true },
};

/** Untergründe: bedecken immer den ganzen Streckenabschnitt, in dem sie abgestellt werden */
export const TERRAIN_ITEMS: Partial<Record<ItemType, SurfaceId>> = { ice: 'ice', sand: 'sand' };
export const isTerrain = (t: ItemType) => t in TERRAIN_ITEMS;

export const BOMB_RADIUS = 3.5;

/** Mindestabstände, damit Start und Loch frei bleiben */
export const KEEP_FREE = { start: 4, cup: 2.5 };

/** Zufällige Auswahl an Gegenständen für eine Bau-Phase */
export function randomOffer(n = 3): ItemType[] {
  const all = Object.keys(ITEMS) as ItemType[];
  const out: ItemType[] = [];
  while (out.length < n) {
    const t = all[Math.floor(Math.random() * all.length)];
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

/** Wandelt einen platzierten Gegenstand in normale Bahn-Bauteile um (Physik + Modell) */
export function itemPieces(item: Pick<PlacedItem, 'type' | 'pos' | 'normal' | 'yaw'>): Piece[] {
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
        { type: 'zone', effect: 'magnet', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [R * 2, R * 2], color: 0, strength: 6, visual: null },
        { type: 'bumper', pos: at(-0.05), radius: 0.36, height: 0.9, surface: 'wall', visual: null },
        deco(magnetModel(R)),
      ];
    }
    case 'pendulum': {
      const postX = 2.1, height = 2.6, arm = 2.3;
      return [
        { type: 'bumper', pos: at(-0.05, 0, -postX), radius: 0.11, height: height, surface: 'wall', visual: null },
        { type: 'bumper', pos: at(-0.05, 0, postX), radius: 0.11, height: height, surface: 'wall', visual: null },
        deco(pendulumFrame(postX, height)),
        {
          type: 'mover',
          motion: 'swing',
          pos: at(height),
          quat,
          size: [0.5, 0.52, 0.46],
          offset: [0, -arm, 0],
          amp: 0.75,
          freq: 0.42,
          phase,
          visual: pendulumArm(arm),
        },
      ];
    }
    case 'slider': {
      const amp = 1.6, w = 1.6, h = 0.5, d = 0.3;
      return [
        deco(sliderRails(amp * 2 + w + 0.3)),
        { type: 'mover', motion: 'slide', pos: at(h / 2 + 0.02), quat, size: [w, h, d], offset: [0, 0, 0], amp, freq: 0.3, phase, visual: sliderWall(w, h, d) },
      ];
    }
    case 'fan': {
      const reach = 6, width = 2.4;
      return [
        { type: 'box', role: 'wall', pos: at(0.55, 0.1), size: [1.3, 1.1, 0.5], quat, visual: null },
        { type: 'zone', effect: 'wind', pos: at(0, -0.4 - reach / 2), normal: item.normal, yaw: item.yaw, size: [width, reach], color: 0, strength: 3.2, visual: null },
        deco(fanModel(reach, width)),
      ];
    }
  }
}

/** Vorschau-Modell beim Aufstellen */
export function previewPieces(type: ItemType): Piece[] {
  if (type === 'bomb') return [{ type: 'deco', visual: bombModel() }];
  const terrain = TERRAIN_ITEMS[type];
  if (terrain) return [{ type: 'deco', visual: terrainMarker(terrain === 'ice' ? 0xa8e6ff : 0xe9cf8a) }];
  return itemPieces({ type, pos: [0, 0, 0], normal: [0, 1, 0], yaw: 0 });
}

/**
 * Gegenstand zur Liste hinzufügen. Bombe: entfernt alles im Umkreis und Eis/Sand im selben Abschnitt.
 * segmentOf liefert den Streckenabschnitt einer Position (null = nicht auf einer Strecke).
 */
export function applyItem(list: PlacedItem[], item: PlacedItem, segmentOf: (p: Vec3) => number | null = () => null): PlacedItem[] {
  const seg = segmentOf(item.pos);
  const sameSeg = (i: PlacedItem) => isTerrain(i.type) && seg !== null && segmentOf(i.pos) === seg;
  if (item.type !== 'bomb') {
    // Neuer Untergrund ersetzt den alten im selben Abschnitt
    return [...list.filter((i) => !(isTerrain(item.type) && sameSeg(i))), item];
  }
  const c = new THREE.Vector3(...item.pos);
  return list.filter((i) => !sameSeg(i) && (isTerrain(i.type) || new THREE.Vector3(...i.pos).distanceTo(c) > BOMB_RADIUS));
}
