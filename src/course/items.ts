// Gegenstände, die Spieler im Party-Modus auf die Strecke stellen.
// Neuer Gegenstand: Eintrag in ITEMS + Fall in itemPieces().
import * as THREE from 'three';
import { bombModel, boosterModel, bumperModel, fanModel, kickerModel, launchpadModel, magnetModel, spinnerArm, spinnerBase, trampolineModel, wallModel, wreckerBall, wreckerFrame } from './models';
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
  fan: { name: 'Ventilator', description: 'Riesiger Ventilator, bläst den Ball von sich weg wie ein leichter Booster', solid: true },
};

/**
 * Untergründe: bedecken ein Stück der Strecke in voller Breite, etwa 1/5 des Abschnitts lang,
 * mittig um den Punkt, an dem sie abgestellt werden (Länge siehe TERRAIN_LENGTH)
 */
export const TERRAIN_LENGTH = { share: 1 / 5, min: 2.5, max: 8 };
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
      const radius = 1.9, hub = radius + 0.55, reach = 12, width = 5, legX = radius + 0.3;
      const ring = radius + 0.22;
      return [
        { type: 'box', role: 'wall', pos: at((hub + 0.2) / 2, 0.35, -legX), size: [0.32, hub + 0.2, 0.55], quat, visual: null },
        { type: 'box', role: 'wall', pos: at((hub + 0.2) / 2, 0.35, legX), size: [0.32, hub + 0.2, 0.55], quat, visual: null },
        // Gehäuse: unten ist Platz, der Ball rollt darunter durch
        { type: 'box', role: 'wall', pos: at(hub + 0.25, 0.35), size: [ring * 2, ring * 2 - 0.5, 0.7], quat, visual: null },
        { type: 'zone', effect: 'wind', pos: at(0, -reach / 2), normal: item.normal, yaw: item.yaw, size: [width, reach], color: 0, strength: 9, visual: null },
        deco(fanModel(radius, hub, reach, width)),
      ];
    }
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
