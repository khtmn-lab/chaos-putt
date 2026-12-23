// Kleine 3D-Bilder der Gegenstände für die Auswahl in der Bau-Phase, im Design der aktuellen Landschaft.
import * as THREE from 'three';
import { buildPieces, updateMovers, type SurfaceMaterials } from './course/build';
import { design } from './course/designs';
import { previewPieces, TERRAIN_ITEMS } from './course/items';
import { edgeTexture, patchOverlay } from './course/terrain';
import { sampleTrack } from './course/track';
import type { ItemType, TrackPiece } from './course/types';
import { tankModel } from './course/models';
import { WaveField } from './wave';

const W = 300, H = 180;
const cache = new Map<string, string>();

/** Bildausschnitt: [Radius, Höhe der Mitte] für Gegenstände, deren Wirkungsbereich viel größer ist als sie selbst */
const FRAME: Partial<Record<ItemType, [number, number]>> = { bomb: [0.75, 0.5], magnet: [1, 0.6], fan: [3.3, 2.3], fogger: [2.1, 0.5], mine: [0.75, 0.3], wrecker: [6, 4.5], hammer: [2.7, 1.1], glove: [1.35, 0.35], sprinkler: [1.15, 0.35] };

/** Eis, Sand & Co.: ein kurzes Stück Strecke mit dem Belag */
function patchModel(type: ItemType) {
  const half = type === 'wave' ? 3 : 1.2;
  const piece: TrackPiece = { type: 'track', width: 3, points: [[0, 0, half], [0, 0, 0], [0, 0, -half]], segments: [{ kind: 'flat' }, { kind: 'flat' }] };
  const track = { piece, samples: sampleTrack(piece), floorBodies: new Set<never>() };
  const g = new THREE.Group();
  if (type === 'wave') {
    g.add(new WaveField(track, 0, half * 2, 1, 0).group, patchOverlay(track, 0.15, 0.45, 'grass', 1, edgeTexture(false)), patchOverlay(track, half * 2 - 0.45, half * 2 - 0.15, 'grass', 1, edgeTexture(false)));
    return g;
  }
  const edge = edgeTexture(type === 'tanks');
  g.add(patchOverlay(track, 0.3, 2.1, TERRAIN_ITEMS[type]!), patchOverlay(track, 0, 0.3, 'grass', 1, edge), patchOverlay(track, 2.1, 2.4, 'grass', 1, edge));
  if (type === 'tanks') {
    const tank = tankModel();
    tank.scale.setScalar(1.7);
    tank.rotation.y = -2.4;
    g.add(tank);
  }
  return g;
}

let stage: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;
function getStage() {
  if (stage) return stage;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x35594a);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(3, 6, 5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7d9a86, 2), sun);
  return (stage = { scene, camera: new THREE.PerspectiveCamera(30, W / H, 0.1, 100) });
}

export interface ItemModel {
  model: THREE.Object3D;
  /** Bewegung, t in Sekunden */
  tick: (t: number) => void;
  /** Bildausschnitt */
  center: THREE.Vector3;
  radius: number;
}

export function itemModel(mats: SurfaceMaterials, type: ItemType): ItemModel {
  let model: THREE.Object3D;
  let tick = (_t: number) => {};
  if (TERRAIN_ITEMS[type]) model = patchModel(type);
  else {
    const built = buildPieces(previewPieces(type), mats);
    model = built.group;
    // Der Boxhandschuh wartet sonst auf einen Ball: hier schlägt er von selbst zu
    const punch = built.zones.find((z) => z.punch)?.punch;
    tick = (t) => {
      updateMovers(built.movers, t);
      if (punch) punch.at = Math.floor(t / 2.4) * 2.4;
    };
  }
  const move = (t: number) => {
    tick(t);
    model.traverse((o) => o.userData.update?.(t));
    // Dampf dünner, sonst sieht man die Maschine nicht
    model.traverse((o) => o instanceof THREE.Sprite && (o.material.opacity *= 0.3));
  };
  move(0.35);
  const box = new THREE.Box3().setFromObject(model);
  const frame = FRAME[type];
  return {
    model,
    tick: move,
    center: frame ? new THREE.Vector3(0, frame[1], 0) : box.getCenter(new THREE.Vector3()),
    radius: frame?.[0] ?? box.getSize(new THREE.Vector3()).length() / 2,
  };
}

/** Bild eines Gegenstands als Data-URL. Zeichnet kurz in eine Ecke der Spielfläche, das nächste Bild überdeckt sie wieder. */
export function itemThumb(renderer: THREE.WebGLRenderer, mats: SurfaceMaterials, type: ItemType): string {
  const key = `${design().name}/${type}`;
  const known = cache.get(key);
  if (known) return known;
  const { scene, camera } = getStage();
  const { model, center: c, radius: r } = itemModel(mats, type);
  scene.add(model);
  const dist = (r / Math.sin(THREE.MathUtils.degToRad(15))) * 0.86;
  camera.position.copy(c).add(new THREE.Vector3(0.62, 0.62, 0.9).normalize().multiplyScalar(dist));
  camera.lookAt(c);

  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const w = Math.min(W, size.x), h = Math.min(H, size.y);
  const ratio = renderer.getPixelRatio();
  renderer.setViewport(0, 0, w / ratio, h / ratio);
  renderer.setScissor(0, 0, w / ratio, h / ratio);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  // Ursprung der Grafikkarte ist unten links
  out.getContext('2d')!.drawImage(renderer.domElement, 0, size.y - h, w, h, 0, 0, W, H);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, size.x / ratio, size.y / ratio);

  scene.remove(model);
  model.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  const url = out.toDataURL('image/webp', 0.85);
  cache.set(key, url);
  return url;
}
