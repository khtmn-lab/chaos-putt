// Deko, die man im Strecken-Editor selbst neben die Bahn setzt. Neues Stück = Eintrag in DECO.
import * as THREE from 'three';
import { landmark, type LandmarkKind } from './landmarks';
import { prop, type PropKind } from './plants';

export interface DecoInfo {
  name: string;
  prop?: PropKind;
  landmark?: LandmarkKind;
  /** Hoch genug, dass die Kamera ausweichen muss */
  tree?: boolean;
  /** Platzbedarf bei Größe 1, so weit bleibt es vom Rand der Bahn weg */
  r: number;
}

const p = (name: string, kind: PropKind, r: number): DecoInfo => ({ name, prop: kind, r });
const tree = (name: string, kind: PropKind, r = 0.8): DecoInfo => ({ ...p(name, kind, r), tree: true });
const l = (name: string, kind: LandmarkKind): DecoInfo => ({
  name,
  landmark: kind,
  get r() {
    return landmark(kind).r;
  },
});

/** Die Kürzel stehen in gespeicherten Strecken: nicht umbenennen */
export const DECO: Record<string, DecoInfo> = {
  oak: tree('Laubbaum', 'oak'),
  pine: tree('Tanne', 'pine'),
  birch: tree('Birke', 'birch'),
  cherry: tree('Kirschbaum', 'cherry'),
  autumnOak: tree('Herbstbaum', 'autumnOak'),
  snowPine: tree('Schneetanne', 'snowPine'),
  palm: tree('Palme', 'palm'),
  cactus: tree('Kaktus', 'cactus', 0.6),
  bamboo: tree('Bambus', 'bamboo', 0.7),
  bush: p('Busch', 'bush', 0.6),
  flowers: p('Blumen', 'flowers', 0.3),
  rock: p('Fels', 'rock', 0.7),
  lamp: p('Laterne', 'lamp', 0.4),
  stoneLantern: p('Steinlaterne', 'stoneLantern', 0.5),
  torch: p('Fackel', 'torch', 0.4),
  sign: p('Schild', 'sign', 0.5),
  bench: p('Bank', 'bench', 0.9),
  fence: p('Zaun', 'fence', 0.9),
  bale: p('Heuballen', 'bale', 0.8),
  pumpkins: p('Kürbisse', 'pumpkins', 0.7),
  snowman: p('Schneemann', 'snowman', 0.7),
  windmill: l('Windmühle', 'windmill'),
  cabin: l('Hütte', 'cabin'),
  lighthouse: l('Leuchtturm', 'lighthouse'),
};

export const DECO_SIZE = { min: 0.6, max: 1.6, step: 0.1 };
/** Weiter weg unterscheidet sich das Gelände je nach Landschaft (siehe relief), dort könnte Deko im Meer stehen */
const MAX_DIST = 18;

/** Passt das Stück bei diesem Abstand zum Rand der Bahn? */
export const decoFits = (info: DecoInfo, size: number, clearance: number) => clearance >= info.r * size && clearance <= MAX_DIST;

/** Halbdurchsichtige Vorschau beim Aufstellen */
export function decoPreview(kind: string, v: number, ok: boolean): THREE.Object3D {
  const g = new THREE.Group();
  const info = DECO[kind];
  if (!info) return g;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.7, color: ok ? 0xffffff : 0xff5a50 });
  const add = (geo: THREE.BufferGeometry, at: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...at);
    g.add(m);
  };
  if (info.landmark) {
    const lm = landmark(info.landmark);
    add(lm.body);
    if (lm.glow) add(lm.glow);
    if (lm.spin) add(lm.spin.geo, lm.spin.at);
  } else if (info.prop) {
    const model = prop(info.prop);
    add(model.variants[v % model.variants.length]);
    if (model.glow) add(model.glow);
  }
  return g;
}
