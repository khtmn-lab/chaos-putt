// Kamera wackelt bei Explosionen. Abschaltbar in den Einstellungen.
import type * as THREE from 'three';

export class Shake {
  enabled = true;
  private left = 0;
  private t = 0;

  /** strength 0..1, weit entfernte Explosionen rütteln weniger */
  add(strength: number, distance: number) {
    this.left = Math.min(1, Math.max(this.left, strength / (1 + distance / 7)));
  }

  reset() {
    this.left = 0;
  }

  /** Nach dem Ausrichten der Kamera aufrufen: dreht sie nur, die Position bleibt */
  apply(camera: THREE.Camera, dt: number) {
    if (this.left <= 0) return;
    this.t += dt;
    if (this.enabled) {
      const a = this.left * this.left * 0.045;
      camera.rotateX(Math.sin(this.t * 47) * a);
      camera.rotateY(Math.sin(this.t * 39 + 1) * a);
      camera.rotateZ(Math.sin(this.t * 31 + 2) * a * 0.8);
    }
    this.left = Math.max(0, this.left - dt * 1.7);
  }
}
