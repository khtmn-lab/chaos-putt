// Power-Up „Schild“: Die nächste Falle hat keine Wirkung. Sie bleibt bis zum Ende des Schlags wirkungslos,
// der Ball rollt oder fliegt einfach hindurch.
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import type { ItemType, PlacedItem } from './course/types';

/** Was einem hilft oder den Ball nur trägt, verbraucht den Schild nicht */
const HARMLESS: ItemType[] = ['booster', 'kicker', 'pipe', 'fogger', 'wave', 'bomb'];

export class Shield {
  active = false;
  /** Durchsichtige Hülle um den Ball */
  readonly bubble: THREE.Mesh;
  /** Gegenstände ohne Wirkung und ihre Körper */
  private passed = new Map<string, CANNON.Body[]>();
  /** Gerade erst durchlässig geworden: der Stoß dieses Teilschritts muss zurückgenommen werden */
  private undo = false;

  constructor(ballR: number, private hooks: { bodies: (id: string) => CANNON.Body[]; onUse: () => void }) {
    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(ballR * 1.5, 24, 16),
      new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x9fd8ff, transparent: true, opacity: 0.42, shininess: 120, depthWrite: false }),
    );
    this.bubble.visible = false;
  }

  /** Hat dieser Gegenstand keine Wirkung auf den eigenen Ball? Der erste, der ihn erwischt, verbraucht den Schild */
  blocks(item: PlacedItem | undefined): boolean {
    if (!item) return false;
    if (this.passed.has(item.id)) return true;
    if (!this.active || HARMLESS.includes(item.type)) return false;
    this.active = false;
    const bodies = this.hooks.bodies(item.id);
    for (const b of bodies) b.collisionResponse = false;
    this.passed.set(item.id, bodies);
    this.undo = bodies.length > 0;
    this.hooks.onUse();
    return true;
  }

  /** Rollt oder fliegt der Ball gerade durch diesen Körper hindurch? */
  through(body: CANNON.Body): boolean {
    for (const bodies of this.passed.values()) if (bodies.includes(body)) return true;
    return false;
  }

  /** Hülle nur zeigen, solange der Schild etwas abhält */
  update() {
    this.bubble.visible = this.active || this.passed.size > 0;
  }

  /** Nach jedem Teilschritt: true, wenn das Tempo von vorher wieder gelten soll */
  takeUndo() {
    const u = this.undo;
    this.undo = false;
    return u;
  }

  /** Schlag zu Ende. Liegt der Ball noch in einem Gegenstand oder seinem Wirkungsbereich, bleibt der wirkungslos */
  settle(ball: CANNON.Body, contacts: CANNON.ContactEquation[], inside: (id: string) => boolean) {
    for (const [id, bodies] of this.passed) {
      if (inside(id)) continue;
      if (contacts.some((c) => (c.bi === ball && bodies.includes(c.bj)) || (c.bj === ball && bodies.includes(c.bi)))) continue;
      for (const b of bodies) b.collisionResponse = true;
      this.passed.delete(id);
    }
  }

  /** Ball liegt woanders: nichts ist mehr durchlässig */
  release() {
    for (const bodies of this.passed.values()) for (const b of bodies) b.collisionResponse = true;
    this.passed.clear();
    this.undo = false;
  }
}
