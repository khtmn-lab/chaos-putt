// Gegenstände, die Spieler im Party-Modus auf die Strecke stellen.
// Neuer Gegenstand: Eintrag in ITEMS + Fall in itemPieces().
import * as THREE from 'three';
import type { ItemType, Piece, PlacedItem, Quat, Vec3 } from './types';

export interface ItemInfo {
  name: string;
  description: string;
  /** Kollidiert der Gegenstand (sonst Fläche/Effekt) */
  solid: boolean;
}

export const ITEMS: Record<ItemType, ItemInfo> = {
  block: { name: 'Mauer', description: 'Ein Stück Bande quer auf die Strecke', solid: true },
  bumper: { name: 'Bumper', description: 'Federt den Ball kräftig zurück', solid: true },
  spinner: { name: 'Drehmühle', description: 'Dreht sich und schlägt Bälle weg', solid: true },
  kicker: { name: 'Schanze', description: 'Kleine Rampe, schickt den Ball in die Luft', solid: true },
  ice: { name: 'Eisfläche', description: 'Rutschig, der Ball bremst kaum', solid: false },
  sand: { name: 'Sandfalle', description: 'Bremst den Ball stark ab', solid: false },
  booster: { name: 'Booster', description: 'Beschleunigt in Pfeilrichtung', solid: false },
  bomb: { name: 'Bombe', description: 'Räumt alle Gegenstände im Umkreis weg', solid: false },
};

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

/** Wandelt einen platzierten Gegenstand in normale Bahn-Bauteile um */
export function itemPieces(item: Pick<PlacedItem, 'type' | 'pos' | 'normal' | 'yaw'>): Piece[] {
  const q = itemQuat(item.normal, item.yaw);
  const quat: Quat = [q.x, q.y, q.z, q.w];
  const base = new THREE.Vector3(...item.pos);
  const up = new THREE.Vector3(...item.normal).normalize();
  const at = (h: number, fwd = 0): Vec3 => {
    const v = base.clone().addScaledVector(up, h).add(new THREE.Vector3(0, 0, fwd).applyQuaternion(q));
    return [v.x, v.y, v.z];
  };
  switch (item.type) {
    case 'block':
      return [{ type: 'box', role: 'wall', pos: at(0.2), size: [2.2, 0.55, 0.3], quat, color: 0xff7a59 }];
    case 'bumper':
      return [{ type: 'bumper', pos: at(-0.05), radius: 0.5, height: 0.5, surface: 'bumper' }];
    case 'spinner':
      // Drehrichtung aus der Ausrichtung ableiten, damit sie auf allen Geräten gleich ist
      return [{ type: 'spinner', pos: at(-0.02), length: 3, speed: 1.6 * (Math.floor(Math.abs(item.yaw) * 100) % 2 ? 1 : -1) }];
    case 'kicker': {
      // Keil: geneigte Platte, vordere Kante knapp unter der Oberfläche
      const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(16));
      const kq = q.clone().multiply(tilt);
      return [{ type: 'box', role: 'floor', pos: at(0.06, -0.1), size: [2.2, 0.3, 1.8], quat: [kq.x, kq.y, kq.z, kq.w], surface: 'grass', color: 0x9b5de5 }];
    }
    case 'ice':
      return [{ type: 'zone', effect: 'surface', surface: 'ice', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [3.2, 3.2], color: 0xbfefff }];
    case 'sand':
      return [{ type: 'zone', effect: 'surface', surface: 'sand', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [3, 3], color: 0xe9cf8a }];
    case 'booster':
      return [{ type: 'zone', effect: 'boost', pos: item.pos, normal: item.normal, yaw: item.yaw, size: [1.6, 2.6], color: 0xffb703 }];
    case 'bomb':
      return [];
  }
}

/** Bombe anwenden: entfernt alle Gegenstände im Umkreis */
export function applyItem(list: PlacedItem[], item: PlacedItem): PlacedItem[] {
  if (item.type !== 'bomb') return [...list, item];
  const c = new THREE.Vector3(...item.pos);
  return list.filter((i) => new THREE.Vector3(...i.pos).distanceTo(c) > BOMB_RADIUS);
}
