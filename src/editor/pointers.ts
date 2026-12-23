// Mauszeiger der anderen beim gemeinsamen Bauen: farbiger Kegel mit Namen über der Stelle, auf die jemand zeigt.
import * as THREE from 'three';
import type { Builder, CursorMsg } from './cobuild';

interface Pointer {
  group: THREE.Group;
  to: THREE.Vector3;
  hole: number;
}

function label(name: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = "600 40px 'Fredoka', sans-serif";
  g.font = font;
  c.width = Math.ceil(g.measureText(name).width) + 40;
  c.height = 60;
  g.fillStyle = 'rgba(12, 30, 22, 0.85)';
  g.roundRect(0, 0, c.width, c.height, 18);
  g.fill();
  g.font = font;
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(name, 20, 32);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  // gleich groß, egal wie weit die Kamera weg ist
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, sizeAttenuation: false }));
  s.scale.set((0.045 * c.width) / c.height, 0.045, 1);
  s.center.set(0.5, -0.9);
  s.renderOrder = 1003;
  return s;
}

export class Pointers {
  readonly group = new THREE.Group();
  private list = new Map<string, Pointer>();
  private frame = 0;

  /** hole = Bahn, die gerade zu sehen ist */
  constructor(private hole: () => number) {}

  move(m: CursorMsg, who: Builder) {
    let p = this.list.get(m.id);
    if (!p) {
      const group = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 16).rotateX(Math.PI).translate(0, 0.4, 0), new THREE.MeshBasicMaterial({ color: who.color, depthTest: false, transparent: true }));
      cone.renderOrder = 1003;
      group.add(cone, label(who.name, who.color));
      group.position.set(...m.p);
      this.group.add(group);
      this.list.set(m.id, (p = { group, to: new THREE.Vector3(), hole: m.hole }));
    }
    if (p.hole !== m.hole) p.group.position.set(...m.p);
    p.hole = m.hole;
    p.to.set(...m.p);
    this.frame ||= requestAnimationFrame(() => this.glide());
  }

  private glide() {
    this.frame = 0;
    for (const p of this.list.values()) {
      p.group.visible = p.hole === this.hole();
      p.group.position.lerp(p.to, 0.25);
    }
    if (this.list.size) this.frame = requestAnimationFrame(() => this.glide());
  }

  /** Wer nicht mehr dabei ist, verschwindet */
  keep(ids: string[]) {
    for (const [id, p] of this.list) {
      if (ids.includes(id)) continue;
      this.group.remove(p.group);
      p.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
        const mat = m.material as THREE.SpriteMaterial | undefined;
        mat?.map?.dispose();
        mat?.dispose();
      });
      this.list.delete(id);
    }
  }
}
