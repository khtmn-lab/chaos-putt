// Hafenbecken: Wasserfläche mit gemauerter Kaikante, über der eine Bahn auf Stegen liegt.
import * as THREE from 'three';
import { GROUND_Y } from '../course/build';
import { box, join, part, type Geo } from './geo';

/** Wasser steht knapp über dem flachen Gelände, die Kaikante verdeckt den Rand */
export const BASIN_Y = GROUND_Y + 0.06;

export class Basin {
  constructor(private outline: [number, number][]) {}

  /** Abstand zum Ufer, negativ = im Wasser */
  distance(x: number, z: number): number {
    let best = Infinity, inside = false;
    this.edges((ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az;
      const k = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(ax + dx * k - x, az + dz * k - z));
      if (az > z !== bz > z && x < ax + (dx * (z - az)) / dz) inside = !inside;
    });
    return inside ? -best : best;
  }

  private edges(fn: (ax: number, az: number, bx: number, bz: number) => void) {
    this.outline.forEach(([x, z], i) => fn(x, z, ...this.outline[(i + 1) % this.outline.length]));
  }

  water(): THREE.BufferGeometry {
    return new THREE.ShapeGeometry(new THREE.Shape(this.outline.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, BASIN_Y, 0);
  }

  /** Kaikante aus Steinplatten mit Pollern */
  quay(stone: number): Geo {
    const parts: Geo[] = [];
    const dark = new THREE.Color(stone).multiplyScalar(0.78).getHex(), light = new THREE.Color(stone).multiplyScalar(1.08).getHex();
    this.edges((ax, az, bx, bz) => {
      const l = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), n = Math.round(l / 2.4);
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
        parts.push(part(box(1.1, 0.34, l / n - 0.05, x, GROUND_Y - 0.1, z, ry), [stone, light, dark][(i * 7) % 3]));
        if (i % 3 === 1) parts.push(part(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 10).translate(x, GROUND_Y + 0.42, z), 0x39424a, 0x59646e));
      }
      parts.push(part(box(1.3, 0.4, 1.3, ax, GROUND_Y - 0.1, az), dark));
    });
    return join(parts);
  }
}
