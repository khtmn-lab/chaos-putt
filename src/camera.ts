// Hilfen für die Kamera: Hindernissen ausweichen und die ganze Bahn von oben ins Bild setzen.
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import type { Obstacle } from './scenery';

/** So nah kommt die Kamera dem Ball höchstens, wenn etwas im Weg steht */
const MIN_DIST = 0.9;
const GROUND_GAP = 0.3;

const ray = new CANNON.Ray();
const result = new CANNON.RaycastResult();

/** Freier Weg vom Ball zur Kamera als Anteil 0..1 (1 = nichts im Weg) */
export function freePath(from: THREE.Vector3, to: THREE.Vector3, bodies: CANNON.Body[], obstacles: Obstacle[], minDist = MIN_DIST): number {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < minDist) return 1;
  let free = 1;
  // Bäume und große Einzelstücke als Zylinder
  const a = dx * dx + dz * dz;
  for (const o of obstacles) {
    const ox = from.x - o.x, oz = from.z - o.z;
    const c = ox * ox + oz * oz - o.r * o.r;
    if (c <= 0 || a < 1e-6) continue; // Ball steht selbst darin
    const b = ox * dx + oz * dz;
    const disc = b * b - a * c;
    if (b >= 0 || disc <= 0) continue;
    const t = (-b - Math.sqrt(disc)) / a;
    if (t < free && from.y + dy * t < o.top) free = t;
  }
  // Boden (Hügel, Brücken) und aufgestellte Gegenstände
  result.reset();
  ray.from.set(from.x, from.y, from.z);
  ray.to.set(to.x, to.y, to.z);
  ray.mode = CANNON.RAY_MODES.CLOSEST;
  ray.skipBackfaces = false;
  ray.checkCollisionResponse = false;
  ray.result = result;
  (ray as unknown as { updateDirection(): void }).updateDirection();
  ray.intersectBodies(bodies, result);
  if (result.hasHit) free = Math.min(free, result.distance / len);
  if (free >= 1) return 1;
  // kleiner Abstand, damit die Kamera nicht in der Oberfläche steckt
  return Math.max(minDist / len, free - 0.2 / len);
}

/** Kamera nie unter dem Gelände */
export function liftAboveGround(p: THREE.Vector3, heightAt: (x: number, z: number) => number) {
  p.y = Math.max(p.y, heightAt(p.x, p.z) + GROUND_GAP);
}

/** Blick von oben, bei dem alle Punkte ins Bild passen; die lange Seite der Bahn liegt quer */
export function overview(points: THREE.Vector3[], fov: number, aspect: number): { center: THREE.Vector3; height: number; up: THREE.Vector3 } {
  const box = new THREE.Box3().setFromPoints(points);
  const size = box.getSize(new THREE.Vector3());
  const wide = size.x >= size.z === aspect >= 1;
  const [w, h] = wide ? [size.x, size.z] : [size.z, size.x];
  const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  // Rand für Banden und die Anzeige am Bildschirmrand
  const height = Math.max((h / 2 + 4) / tan, (w / 2 + 4) / (tan * aspect)) * 1.12;
  return { center: box.getCenter(new THREE.Vector3()), height, up: wide ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0) };
}
