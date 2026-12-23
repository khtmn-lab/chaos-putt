import * as THREE from 'three';
import { spread } from './spread';

export interface TagTarget {
  id: string;
  name: string;
  color: string;
  pos: THREE.Vector3;
}

/** Schild schwebt so weit über der Ballmitte (Meter) */
const LIFT = 0.2;
/** Abstand übereinander liegender Schilder in Pixeln */
const ROW = 25;

/** Namensschilder über den Bällen der Mitspieler: HTML über dem Spielbild, dadurch immer scharf und gut lesbar */
export class NameTags {
  /** Größe der Anzeige aus den Einstellungen */
  static size = 1;
  private root = document.createElement('div');
  private tags = new Map<string, { el: HTMLElement; dot: HTMLElement; text: HTMLElement; width: number }>();
  private v = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.root.className = 'nametags';
    container.appendChild(this.root);
  }

  hide() {
    this.root.hidden = true;
  }

  remove(id: string) {
    this.tags.get(id)?.el.remove();
    this.tags.delete(id);
  }

  /** maxDist = Sichtweite (bei Nebel verschwinden auch die Namen) */
  update(targets: TagTarget[], camera: THREE.PerspectiveCamera, width: number, height: number, maxDist: number) {
    this.root.hidden = false;
    const seen: { tag: HTMLElement; x: number; y: number; w: number; scale: number }[] = [];
    const shown = new Set<string>();
    camera.updateMatrixWorld();
    for (const t of targets) {
      const dist = camera.position.distanceTo(t.pos);
      this.v.set(t.pos.x, t.pos.y + LIFT, t.pos.z).project(camera);
      if (dist > maxDist || this.v.z > 1 || Math.abs(this.v.x) > 0.97 || Math.abs(this.v.y) > 0.95) continue;
      const tag = this.tag(t);
      shown.add(t.id);
      // weit entfernte Schilder kleiner, aber immer lesbar
      const scale = THREE.MathUtils.clamp(1.08 - dist / 90, 0.76, 1);
      seen.push({ tag: tag.el, x: ((this.v.x + 1) / 2) * width, y: ((1 - this.v.y) / 2) * height, w: tag.width * NameTags.size, scale: scale * NameTags.size });
    }
    for (const [id, tag] of this.tags) tag.el.hidden = !shown.has(id);
    // Schilder, die sich überdecken würden, stapeln sich nach oben
    for (const group of overlapGroups(seen)) {
      group.sort((a, b) => b.y - a.y);
      const ys = spread(group.map((g) => -g.y), ROW * NameTags.size, -Infinity, Infinity);
      group.forEach((g, i) => {
        g.tag.style.transform = `translate(${g.x.toFixed(1)}px, ${(-ys[i]).toFixed(1)}px) translate(-50%, -100%) scale(${g.scale.toFixed(2)})`;
      });
    }
  }

  private tag(t: TagTarget) {
    let tag = this.tags.get(t.id);
    if (!tag) {
      const el = document.createElement('div');
      const dot = document.createElement('span');
      const text = document.createElement('span');
      el.className = 'nametag';
      dot.className = 'dot';
      el.append(dot, text);
      this.root.appendChild(el);
      tag = { el, dot, text, width: 0 };
      this.tags.set(t.id, tag);
    }
    if (tag.text.textContent !== t.name || !tag.width) {
      tag.text.textContent = t.name;
      tag.el.hidden = false;
      tag.width = tag.el.offsetWidth;
    }
    if (tag.dot.dataset.color !== t.color) {
      tag.dot.dataset.color = t.color;
      tag.dot.style.background = t.color;
    }
    return tag;
  }
}

/** Schilder zusammenfassen, die waagrecht und senkrecht nah beieinander liegen */
function overlapGroups<T extends { x: number; y: number; w: number }>(items: T[]): T[][] {
  const groups: T[][] = [];
  for (const it of items) {
    const near = groups.filter((g) => g.some((o) => Math.abs(o.x - it.x) < (o.w + it.w) / 2 && Math.abs(o.y - it.y) < ROW * NameTags.size * g.length));
    const merged = [it, ...near.flat()];
    for (const g of near) groups.splice(groups.indexOf(g), 1);
    groups.push(merged);
  }
  return groups;
}
