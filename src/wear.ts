// Aufgestellte Gegenstände altern: Jeder Ball, der sie trifft, hinterlässt einen Kratzer oder eine Beule.
import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash, mulberry } from './scenery/geo';

/** Mehr Spuren bekommt ein Gegenstand nicht */
const MAX_MARKS = 10;

let material: THREE.Material | null = null;
/** Vier Bilder in einem: drei Kratzer, eine Beule. Helle und dunkle Linien, damit man sie auf jeder Farbe sieht */
function marks() {
  if (material) return material;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const rnd = mulberry(5);
  g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const ox = (k % 2) * 256, oy = Math.floor(k / 2) * 256;
    for (let i = 0; i < 5 + k * 2; i++) {
      const a = 0.5 + k * 0.9 + (rnd() - 0.5) * 0.5, l = 40 + rnd() * 65, x = ox + 128 + (rnd() - 0.5) * 80, y = oy + 128 + (rnd() - 0.5) * 80;
      const dx = Math.cos(a) * l, dy = Math.sin(a) * l, bend = (rnd() - 0.5) * 18, w = 2 + rnd() * 5;
      for (const [off, style] of [[0, 'rgba(38,28,20,0.7)'], [w * 0.8, 'rgba(255,250,238,0.7)']] as const) {
        g.strokeStyle = style;
        g.lineWidth = off ? w * 0.5 : w;
        g.beginPath();
        g.moveTo(x - dx + off, y - dy + off);
        g.quadraticCurveTo(x + bend + off, y - bend + off, x + dx + off, y + dy + off);
        g.stroke();
      }
    }
  }
  // Beule: oben Schatten, unten Licht
  const spot = (x: number, y: number, r: number, color: string) => {
    const grad = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    grad.addColorStop(0, `rgba(${color},0.5)`);
    grad.addColorStop(0.55, `rgba(${color},0.3)`);
    grad.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  spot(384, 372, 62, '30,22,16');
  spot(392, 410, 46, '255,250,238');
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return (material = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -90 }));
}

export class Wear {
  private hits = new Map<string, number>();
  /** Noch zu zeichnende Spuren, eine pro Bild, damit nichts stockt */
  private queue: { id: string; n: number; group: THREE.Object3D }[] = [];
  private groups = new Map<string, THREE.Object3D>();

  clear() {
    this.hits.clear();
    this.queue = [];
  }

  of(id: string) {
    return this.hits.get(id) ?? 0;
  }

  /** Ein Ball hat den Gegenstand getroffen */
  add(id: string) {
    const n = this.of(id) + 1;
    this.hits.set(id, n);
    const group = this.groups.get(id);
    if (group && n <= MAX_MARKS) this.queue.push({ id, n, group });
  }

  /** Stand für den Wiedereinstieg */
  all(ids: string[]): Record<string, number> {
    return Object.fromEntries(ids.filter((id) => this.hits.has(id)).map((id) => [id, this.of(id)]));
  }

  /** Stand übernehmen (vor setItems) */
  load(all: Record<string, number>) {
    for (const [id, n] of Object.entries(all)) {
      for (let k = this.of(id); k < n; k++) this.add(id);
    }
  }

  /** Gegenstand (neu) gebaut: alte Spuren wieder auftragen */
  built(id: string, group: THREE.Object3D) {
    this.groups.set(id, group);
    for (let n = 1; n <= Math.min(MAX_MARKS, this.of(id)); n++) this.queue.push({ id, n, group });
  }

  removed(id: string) {
    this.groups.delete(id);
    this.queue = this.queue.filter((q) => q.id !== id);
  }

  /** Einmal pro Bild */
  update() {
    const next = this.queue.shift();
    if (next) mark(next.id, next.n, next.group);
  }
}

/** Spur Nr. n an einer zufälligen, aber festen Stelle auftragen */
function mark(id: string, n: number, group: THREE.Object3D) {
  const rand = mulberry(hash(n, ...[...id].slice(0, 12).map((c) => c.charCodeAt(0))));
  group.updateWorldMatrix(true, true);
  const solid: THREE.Mesh[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial;
    if (m.isMesh && m.visible && mat.isMeshStandardMaterial && !mat.transparent && !m.userData.noWear) solid.push(m);
  });
  if (!solid.length) return;
  const box = new THREE.Box3();
  const ray = new THREE.Raycaster();
  for (let tries = 0; tries < 8; tries++) {
    box.setFromObject(solid[Math.floor(rand() * solid.length)]);
    const size = box.getSize(new THREE.Vector3());
    const aim = new THREE.Vector3(box.min.x + rand() * size.x, box.min.y + (0.15 + rand() * 0.75) * size.y, box.min.z + rand() * size.z);
    const a = rand() * Math.PI * 2, up = 0.2 + rand() * 0.7;
    const from = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
    ray.set(aim.clone().addScaledVector(from, size.length() + 2), from.clone().negate());
    const hit = ray.intersectObjects(solid, false)[0];
    if (!hit?.face) continue;
    const mesh = hit.object as THREE.Mesh;
    const normal = hit.face.normal.clone().transformDirection(mesh.matrixWorld);
    // nur Stellen, die man sieht
    if (normal.dot(from) < 0.25) continue;
    const s = THREE.MathUtils.clamp(size.length() * 0.24, 0.24, 0.85) * (0.8 + rand() * 0.5);
    const look = new THREE.Matrix4().lookAt(new THREE.Vector3(), normal.clone().negate(), Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    const turn = new THREE.Euler().setFromRotationMatrix(look.multiply(new THREE.Matrix4().makeRotationZ(rand() * 6.28)));
    const geo = new DecalGeometry(mesh, hit.point, turn, new THREE.Vector3(s, s, Math.min(s, 0.4)));
    if (!geo.attributes.position?.count) continue;
    geo.applyMatrix4(mesh.matrixWorld.clone().invert());
    // jede dritte Spur ist eine Beule
    const v = n % 3 === 0 ? 3 : Math.floor(rand() * 3), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + (v % 2)) / 2, (uv.getY(i) + (v < 2 ? 1 : 0)) / 2);
    const old = mesh.children.find((o) => o.userData.wear) as THREE.Mesh | undefined;
    if (old) {
      const both = mergeGeometries([old.geometry, geo]);
      old.geometry.dispose();
      geo.dispose();
      old.geometry = both;
    } else {
      const decal = new THREE.Mesh(geo, marks());
      decal.userData.wear = true;
      decal.receiveShadow = true;
      decal.renderOrder = 200;
      mesh.add(decal);
    }
    return;
  }
}
