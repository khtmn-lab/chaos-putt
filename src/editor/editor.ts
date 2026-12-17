// Strecken-Editor: Punkte setzen und ziehen, Abschnitte einstellen, Hindernisse aufstellen, Bahn testen.
import * as THREE from 'three';
import { ITEMS } from '../course/items';
import { sampleTrack } from '../course/track';
import type { ItemType, Vec3 } from '../course/types';
import type { Game } from '../game';
import { sfx } from '../sound';
import { EDITOR_ITEMS, EDITOR_SURFACES, greenInfo, holeToDef, LIMITS, newHole, trackPiece, type CustomCourse, type EdHole } from './format';
import { publish, saveLocal } from './store';
import './editor.css';

type Selection = { kind: 'point'; i: number } | { kind: 'seg'; i: number } | { kind: 'item'; i: number } | null;

export interface EditorHooks {
  exit: () => void;
  test: (c: CustomCourse, hole: number) => void;
  toast: (msg: string) => void;
}

const HEIGHT_STEP = 0.25;
const COLORS = { start: 0x2f9e5b, point: 0xffffff, sel: 0xe3c47e, line: 0xffffff, seg: 0xe3c47e, item: 0xe3c47e, ghost: 0xffffff };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export class Editor {
  private c!: CustomCourse;
  private hi = 0;
  private sel: Selection = null;
  private placing: ItemType | null = null;
  private helpers = new THREE.Group();
  private ghost = new THREE.Group();
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private drag: { i: number; y: number; moved: boolean; x0: number; y0: number } | null = null;
  private lastLive = 0;
  private active = false;
  private status = '';
  private busy = false;

  constructor(
    private game: Game,
    private root: HTMLElement,
    private hooks: EditorHooks,
  ) {
    this.helpers.renderOrder = 999;
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  get isOpen() {
    return this.active;
  }

  private get hole(): EdHole {
    return this.c.holes[this.hi];
  }

  open(c: CustomCourse, hole = 0) {
    this.c = c;
    this.hi = Math.min(hole, c.holes.length - 1);
    this.sel = null;
    this.placing = null;
    this.undoStack = [];
    this.redoStack = [];
    this.status = c.remoteId ? 'Online geteilt' : 'Nur auf diesem Gerät gespeichert';
    this.resume(true);
  }

  /** Editor (wieder) anzeigen, z.B. nach dem Testen */
  resume(refocus = false) {
    this.active = true;
    this.game.setEditMode({ down: (e) => this.onDown(e), move: (e, d) => this.onMove(e, d), up: () => this.onUp() });
    this.game.scene.add(this.helpers, this.ghost);
    this.rebuild();
    if (refocus) this.focusHole();
    this.render();
  }

  close() {
    this.active = false;
    this.game.startBuild(null);
    this.game.setEditMode(null);
    this.game.scene.remove(this.helpers, this.ghost);
  }

  private focusHole() {
    const pts = this.hole.points;
    const box = new THREE.Box3();
    for (const p of pts) box.expandByPoint(new THREE.Vector3(...p));
    box.expandByPoint(new THREE.Vector3(...greenInfo(this.hole).cup));
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const [a, b] = pts;
    this.game.focus([c.x, c.y, c.z], THREE.MathUtils.clamp(Math.max(size.x, size.z) * 0.9 + 8, 14, 85), Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])));
  }

  // ---------- Daten ändern ----------

  /** Vor jeder Änderung aufrufen (Rückgängig) */
  private snapshot() {
    this.undoStack.push(JSON.stringify(this.c.holes));
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack = [];
  }

  private changed(rebuild = true) {
    saveLocal(this.c);
    this.status = this.c.remoteId ? 'Geändert, noch nicht online aktualisiert' : 'Nur auf diesem Gerät gespeichert';
    this.c.dirty = !!this.c.remoteId;
    if (rebuild) this.rebuild();
    this.render();
  }

  private undo(redo = false) {
    const from = redo ? this.redoStack : this.undoStack;
    const to = redo ? this.undoStack : this.redoStack;
    const s = from.pop();
    if (!s) return;
    to.push(JSON.stringify(this.c.holes));
    this.c.holes = JSON.parse(s);
    this.hi = Math.min(this.hi, this.c.holes.length - 1);
    this.sel = null;
    this.changed();
  }

  private rebuild() {
    this.game.editLoad(holeToDef(this.hole, this.hi, this.c.powerups));
    this.snapItems();
    this.drawHelpers();
    if (this.placing) this.startPlacing(this.placing);
  }

  /** Hindernisse nach dem Umbauen wieder auf die Strecke setzen */
  private snapItems() {
    const ray = new THREE.Raycaster();
    const floors = this.game.floorObjects;
    let moved = false;
    for (const it of this.hole.items) {
      if (it.type === 'fan') continue;
      ray.set(new THREE.Vector3(it.pos[0], it.pos[1] + 3, it.pos[2]), new THREE.Vector3(0, -1, 0));
      const h = ray.intersectObjects(floors, false)[0];
      if (!h || !h.face || Math.abs(h.point.y - it.pos[1]) < 0.002 || Math.abs(h.point.y - it.pos[1]) > 4) continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.y < 0) n.negate();
      it.pos = [h.point.x, h.point.y, h.point.z];
      it.normal = [n.x, n.y, n.z];
      moved = true;
    }
    if (moved) this.game.editLoad(holeToDef(this.hole, this.hi, this.c.powerups));
  }

  // ---------- Hilfsgrafik (Punkte, Linie, Auswahl) ----------

  private drawHelpers() {
    this.helpers.clear();
    const h = this.hole;
    const onTop = (m: THREE.Material) => Object.assign(m, { depthTest: false, transparent: true });
    const tp = trackPiece(h);
    const curve = new THREE.CatmullRomCurve3(tp.points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(curve.getPoints(Math.max(60, tp.points.length * 24)).map((p) => p.add(new THREE.Vector3(0, 0.08, 0)))),
      onTop(new THREE.LineBasicMaterial({ color: COLORS.line, opacity: 0.55 })),
    );
    line.renderOrder = 998;
    this.helpers.add(line);

    // Ausgewählter Abschnitt
    if (this.sel?.kind === 'seg') {
      const n = tp.points.length - 1;
      const k = this.sel.i;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 24; j++) pts.push(curve.getPoint((k + j / 24) / n).add(new THREE.Vector3(0, 0.1, 0)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.12, 8), onTop(new THREE.MeshBasicMaterial({ color: COLORS.seg, opacity: 0.9 })));
      tube.renderOrder = 999;
      this.helpers.add(tube);
    }

    // Punkte mit Höhenstab
    h.points.forEach((p, i) => {
      const selected = this.sel?.kind === 'point' && this.sel.i === i;
      const color = selected ? COLORS.sel : i === 0 ? COLORS.start : COLORS.point;
      const m = new THREE.Mesh(new THREE.SphereGeometry(i === 0 ? 0.42 : 0.34, 20, 14), onTop(new THREE.MeshBasicMaterial({ color, opacity: 0.95 })));
      m.position.set(p[0], p[1] + 0.6, p[2]);
      m.renderOrder = 1000;
      m.userData.point = i;
      this.helpers.add(m);
      const stick = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p[0], p[1] + 0.6, p[2]), new THREE.Vector3(p[0], -1.5, p[2])]),
        onTop(new THREE.LineBasicMaterial({ color, opacity: 0.35 })),
      );
      stick.renderOrder = 997;
      this.helpers.add(stick);
    });

    // Ausgewähltes Hindernis
    if (this.sel?.kind === 'item') {
      const it = h.items[this.sel.i];
      if (it) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.06, 8, 48), onTop(new THREE.MeshBasicMaterial({ color: COLORS.item, opacity: 0.95 })));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(it.pos[0], it.pos[1] + 0.08, it.pos[2]);
        ring.renderOrder = 999;
        this.helpers.add(ring);
      }
    }
  }

  /** Vorschau für einen neuen Punkt (gestrichelte Linie zur Maus) */
  private drawGhost(at: THREE.Vector3 | null) {
    this.ghost.clear();
    if (!at) return;
    const h = this.hole;
    const from = this.appendAtStart() ? h.points[0] : h.points[h.points.length - 1];
    const a = new THREE.Vector3(from[0], from[1] + 0.08, from[2]);
    const b = new THREE.Vector3(at.x, from[1] + 0.08, at.z);
    const ok = a.distanceTo(b) >= LIMITS.minGap;
    const mat = new THREE.LineDashedMaterial({ color: ok ? COLORS.ghost : 0xd2433f, dashSize: 0.4, gapSize: 0.25, depthTest: false, transparent: true, opacity: 0.8 });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat);
    line.computeLineDistances();
    line.renderOrder = 998;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), new THREE.MeshBasicMaterial({ color: ok ? COLORS.ghost : 0xd2433f, depthTest: false, transparent: true, opacity: 0.45 }));
    dot.position.set(b.x, from[1] + 0.6, b.z);
    dot.renderOrder = 999;
    this.ghost.add(line, dot);
  }

  private appendAtStart() {
    return this.sel?.kind === 'point' && this.sel.i === 0 && this.hole.points.length > 1;
  }

  // ---------- Maus ----------

  private screenOf(p: Vec3, lift = 0): { x: number; y: number; behind: boolean } {
    const v = new THREE.Vector3(p[0], p[1] + lift, p[2]).project(this.game.camera);
    const r = this.game.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, behind: v.z > 1 };
  }

  private nearest(list: Vec3[], e: PointerEvent, lift: number, maxPx: number): number {
    let best = -1;
    let bestD = maxPx;
    list.forEach((p, i) => {
      const s = this.screenOf(p, lift);
      if (s.behind) return;
      const d = Math.hypot(s.x - e.clientX, s.y - e.clientY);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  private onDown(e: PointerEvent): boolean {
    const h = this.hole;
    // 1. Punkt anklicken (und ziehen)
    const pi = this.nearest(h.points, e, 0.6, 20);
    if (pi >= 0) {
      this.select({ kind: 'point', i: pi });
      this.drag = { i: pi, y: h.points[pi][1], moved: false, x0: e.clientX, y0: e.clientY };
      return true;
    }
    // 2. Hindernis anklicken
    const ii = this.nearest(h.items.map((it) => it.pos), e, 0.3, 28);
    if (ii >= 0) {
      this.select({ kind: 'item', i: ii });
      return false;
    }
    // 3. Strecke anklicken: Abschnitt wählen
    const hit = this.game.pick(e.clientX, e.clientY);
    if (hit) {
      if (hit.object.userData.track !== undefined) {
        const samples = sampleTrack(trackPiece(h));
        let best = samples[0];
        let bd = Infinity;
        for (const s of samples) {
          const d = s.center.distanceToSquared(hit.point);
          if (d < bd) {
            bd = d;
            best = s;
          }
        }
        this.select(best.seg < h.segments.length ? { kind: 'seg', i: best.seg } : null);
      } else this.select(null);
      return false;
    }
    // 4. Ins Leere: neuen Punkt anhängen
    this.addPoint(e);
    return false;
  }

  private onMove(e: PointerEvent, dragging: boolean) {
    const h = this.hole;
    if (dragging && this.drag) {
      if (!this.drag.moved && Math.hypot(e.clientX - this.drag.x0, e.clientY - this.drag.y0) < 4) return;
      const p = this.game.pickPlane(e.clientX, e.clientY, this.drag.y);
      if (!p) return;
      if (!this.drag.moved) this.snapshot();
      this.drag.moved = true;
      const lim = LIMITS.xz;
      const pt = h.points[this.drag.i];
      pt[0] = THREE.MathUtils.clamp(Math.round(p.x * 4) / 4, -lim, lim);
      pt[2] = THREE.MathUtils.clamp(Math.round(p.z * 4) / 4, -lim, lim);
      // Live-Vorschau, aber nicht zu oft neu bauen
      const t = performance.now();
      if (t - this.lastLive > 90) {
        this.lastLive = t;
        this.game.editLoad(holeToDef(h, this.hi, this.c.powerups));
      }
      this.drawHelpers();
      return;
    }
    // Vorschau für neuen Punkt, wenn die Maus über freiem Gelände ist
    if (this.placing || this.nearest(h.points, e, 0.6, 20) >= 0 || this.game.pick(e.clientX, e.clientY)) {
      this.drawGhost(null);
      return;
    }
    const from = this.appendAtStart() ? h.points[0] : h.points[h.points.length - 1];
    this.drawGhost(this.game.pickPlane(e.clientX, e.clientY, from[1]));
  }

  private onUp() {
    const d = this.drag;
    this.drag = null;
    if (d?.moved) this.changed();
  }

  private addPoint(e: PointerEvent) {
    const h = this.hole;
    if (h.points.length >= LIMITS.points) {
      this.hooks.toast(`Maximal ${LIMITS.points} Punkte pro Bahn`);
      return;
    }
    const atStart = this.appendAtStart();
    const from = atStart ? h.points[0] : h.points[h.points.length - 1];
    const p = this.game.pickPlane(e.clientX, e.clientY, from[1]);
    if (!p) return;
    const np: Vec3 = [Math.round(p.x * 4) / 4, from[1], Math.round(p.z * 4) / 4];
    if (Math.hypot(np[0] - from[0], np[2] - from[2]) < LIMITS.minGap) {
      this.hooks.toast('Zu nah am letzten Punkt');
      return;
    }
    this.snapshot();
    const seg = { ...(atStart ? h.segments[0] : h.segments[h.segments.length - 1]) };
    if (atStart) {
      h.points.unshift(np);
      h.segments.unshift(seg);
      this.sel = { kind: 'point', i: 0 };
    } else {
      h.points.push(np);
      h.segments.push(seg);
      this.sel = { kind: 'point', i: h.points.length - 1 };
    }
    sfx.play('pop', 0.5);
    this.drawGhost(null);
    this.changed();
  }

  private select(s: Selection) {
    this.sel = s;
    this.drawHelpers();
    this.render();
  }

  // ---------- Aktionen ----------

  private setHeight(delta: number) {
    if (this.sel?.kind !== 'point') return;
    const p = this.hole.points[this.sel.i];
    const y = THREE.MathUtils.clamp(Math.round((p[1] + delta) * 100) / 100, LIMITS.minY, LIMITS.maxY);
    if (y === p[1]) return;
    this.snapshot();
    p[1] = y;
    this.changed();
  }

  private deletePoint() {
    if (this.sel?.kind !== 'point') return;
    const h = this.hole;
    if (h.points.length <= 2) {
      this.hooks.toast('Eine Bahn braucht mindestens 2 Punkte');
      return;
    }
    this.snapshot();
    const i = this.sel.i;
    h.points.splice(i, 1);
    h.segments.splice(Math.min(i, h.segments.length - 1), 1);
    this.sel = null;
    this.changed();
  }

  private insertPoint() {
    if (this.sel?.kind !== 'seg') return;
    const h = this.hole;
    if (h.points.length >= LIMITS.points) return;
    const k = this.sel.i;
    const tp = trackPiece(h);
    const curve = new THREE.CatmullRomCurve3(tp.points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const m = curve.getPoint((k + 0.5) / (tp.points.length - 1));
    this.snapshot();
    h.points.splice(k + 1, 0, [Math.round(m.x * 4) / 4, Math.round(m.y * 100) / 100, Math.round(m.z * 4) / 4]);
    h.segments.splice(k + 1, 0, { ...h.segments[k] });
    this.sel = { kind: 'point', i: k + 1 };
    this.changed();
  }

  private setSeg(patch: Partial<EdHole['segments'][number]>, all = false) {
    if (this.sel?.kind !== 'seg') return;
    this.snapshot();
    const segs = all ? this.hole.segments : [this.hole.segments[this.sel.i]];
    for (const s of segs) Object.assign(s, patch);
    this.changed();
  }

  private rotateItem(dir: number) {
    if (this.sel?.kind !== 'item') return;
    this.snapshot();
    this.hole.items[this.sel.i].yaw += dir * (Math.PI / 8);
    this.changed();
  }

  private deleteItem() {
    if (this.sel?.kind !== 'item') return;
    this.snapshot();
    this.hole.items.splice(this.sel.i, 1);
    this.sel = null;
    this.changed();
  }

  private startPlacing(type: ItemType | null) {
    this.placing = type;
    this.drawGhost(null);
    if (!type) {
      this.game.startBuild(null);
      this.render();
      return;
    }
    this.game.startBuild(type, ({ pos, normal, yaw }) => {
      if (this.hole.items.length >= LIMITS.items) {
        this.hooks.toast(`Maximal ${LIMITS.items} Hindernisse pro Bahn`);
        return;
      }
      this.snapshot();
      this.hole.items.push({ type, pos, normal, yaw });
      this.sel = { kind: 'item', i: this.hole.items.length - 1 };
      sfx.play('pop');
      this.changed(); // baut neu und stellt wieder auf "Aufstellen", bis Esc
    });
  }

  private setHole(i: number) {
    this.startPlacing(null);
    this.hi = i;
    this.sel = null;
    this.rebuild();
    this.focusHole();
    this.render();
  }

  private addHole() {
    if (this.c.holes.length >= LIMITS.holes) return;
    this.snapshot();
    this.c.holes.push(newHole(this.c.holes.length + 1));
    this.changed(false);
    this.setHole(this.c.holes.length - 1);
  }

  private deleteHole() {
    if (this.c.holes.length <= 1) return;
    this.snapshot();
    this.c.holes.splice(this.hi, 1);
    this.changed(false);
    this.setHole(Math.max(0, this.hi - 1));
  }

  private async share() {
    if (this.busy) return;
    this.busy = true;
    this.status = 'Wird hochgeladen …';
    this.render();
    try {
      await publish(this.c);
      this.c.dirty = false;
      saveLocal(this.c);
      this.status = 'Online geteilt. Freunde finden die Strecke unter „Strecken“.';
      this.hooks.toast('Strecke geteilt');
    } catch (err) {
      this.status = `Hochladen fehlgeschlagen: ${(err as Error).message}`;
    }
    this.busy = false;
    this.render();
  }

  private onKey(e: KeyboardEvent) {
    if (!this.active || this.root.classList.contains('hidden')) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') {
      e.preventDefault();
      this.undo(e.shiftKey);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'y') {
      e.preventDefault();
      this.undo(true);
      return;
    }
    if (e.key === 'Escape') {
      if (this.placing) this.startPlacing(null);
      else this.select(null);
      return;
    }
    if (k === 'delete' || k === 'backspace') {
      if (this.sel?.kind === 'point') this.deletePoint();
      if (this.sel?.kind === 'item') this.deleteItem();
      return;
    }
    if (k === 'r') this.setHeight(HEIGHT_STEP);
    if (k === 'f') this.setHeight(-HEIGHT_STEP);
    if (!this.placing && this.sel?.kind === 'item' && (k === 'q' || k === 'e')) this.rotateItem(k === 'q' ? 1 : -1);
  }

  // ---------- Oberfläche ----------

  private render() {
    if (!this.active) return;
    const c = this.c;
    const h = this.hole;
    const s = this.sel;
    const seg = s?.kind === 'seg' ? h.segments[s.i] : null;
    const btn = (act: string, label: string, cls = '', extra = '') => `<button class="ed-btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
    const seg3 = (act: string, opts: [string, string][], cur: string) =>
      `<div class="ed-seg">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;

    let ctx = '';
    if (this.placing) {
      ctx = `<div class="ed-ctx"><b>${esc(ITEMS[this.placing].name)} aufstellen</b>
        <p>Linksklick auf die Strecke stellt ab, Q/E dreht. Esc beendet.</p>${btn('stop-place', 'Fertig')}</div>`;
    } else if (s?.kind === 'point') {
      const p = h.points[s.i];
      const label = s.i === 0 ? 'Start' : s.i === h.points.length - 1 ? 'Letzter Punkt (danach kommt das Grün)' : `Punkt ${s.i + 1} von ${h.points.length}`;
      ctx = `<div class="ed-ctx"><b>${label}</b>
        <div class="ed-row"><span class="ed-key">Höhe</span><span class="ed-val">${p[1].toFixed(2)} m</span>${btn('down', 'Tiefer')}${btn('up', 'Höher')}</div>
        <p>Ziehen verschiebt den Punkt. R/F ändert die Höhe.${s.i === 0 ? ' Klick ins Leere setzt einen neuen Startpunkt davor.' : ''}</p>
        ${btn('del-point', 'Punkt löschen', 'danger')}</div>`;
    } else if (seg && s?.kind === 'seg') {
      ctx = `<div class="ed-ctx"><b>Abschnitt ${s.i + 1} von ${h.segments.length}</b>
        <span class="ed-label">Form</span>${seg3('kind', [['flat', 'Flach'], ['pipe', 'Halfpipe']], seg.kind)}
        ${seg.kind === 'flat' ? `<span class="ed-label">Banden</span>${seg3('walls', [['1', 'Mit Banden'], ['0', 'Ohne']], seg.walls ? '1' : '0')}` : ''}
        <span class="ed-label">Untergrund</span>${seg3('surface', EDITOR_SURFACES.map((x) => [x.id, x.name]), seg.surface)}
        <div class="ed-row">${btn('insert', 'Punkt in der Mitte einfügen')}${btn('apply-all', 'Für alle Abschnitte')}</div></div>`;
    } else if (s?.kind === 'item') {
      const it = h.items[s.i];
      ctx = `<div class="ed-ctx"><b>${esc(ITEMS[it.type].name)}</b>
        <div class="ed-row">${btn('rot-l', 'Drehen (Q)')}${btn('rot-r', 'Drehen (E)')}</div>${btn('del-item', 'Entfernen', 'danger')}</div>`;
    } else {
      ctx = `<div class="ed-ctx muted"><p><b>Klick ins Leere</b> hängt einen Punkt an die Strecke. <b>Punkt ziehen</b> verschiebt ihn. <b>Klick auf die Strecke</b> wählt einen Abschnitt (Halfpipe, Banden, Untergrund).</p><p>Start ist der grüne Punkt, das Grün mit dem Loch kommt automatisch ans Ende.</p></div>`;
    }

    this.root.innerHTML = `
      <div class="ed-panel">
        <div class="ed-head">
          <button class="back" data-act="exit" aria-label="Zurück">&larr;</button>
          <input class="ed-name" data-field="name" maxlength="32" value="${esc(c.name)}" aria-label="Name der Strecke" />
        </div>
        <div class="ed-holes">
          ${c.holes.map((_, i) => `<button data-act="hole" data-v="${i}" class="${i === this.hi ? 'on' : ''}">${i + 1}</button>`).join('')}
          ${c.holes.length < LIMITS.holes ? '<button data-act="add-hole" title="Bahn hinzufügen">+</button>' : ''}
        </div>
        <div class="ed-box">
          <div class="ed-row"><input data-field="hole-name" maxlength="24" value="${esc(h.name)}" aria-label="Name der Bahn" /></div>
          <div class="ed-row"><span class="ed-key">Par</span>${btn('par-', '&minus;', 'sq')}<span class="ed-val">${h.par}</span>${btn('par+', '+', 'sq')}</div>
          <div class="ed-row"><span class="ed-key">Breite</span><input type="range" data-field="width" min="${LIMITS.minW}" max="${LIMITS.maxW}" step="0.5" value="${h.width}" /><span class="ed-val">${h.width} m</span></div>
        </div>
        ${ctx}
        <span class="ed-label">Hindernisse</span>
        <div class="ed-items">
          ${EDITOR_ITEMS.map((t) => `<button data-act="place" data-v="${t}" class="${this.placing === t ? 'on' : ''}" title="${esc(ITEMS[t].description)}">${esc(ITEMS[t].name)}</button>`).join('')}
        </div>
        <div class="ed-box">
          <span class="ed-label">Spielmodus</span>
          ${seg3('party', [['0', 'Normal'], ['3', 'Party 3'], ['5', 'Party 5'], ['9', 'Party 9']], String(c.party))}
          <p class="ed-note">${c.party ? `Party: Bahn 1 wird ${c.party} Runden gespielt, vor jeder Runde stellt jeder einen Gegenstand auf.` : 'Alle Bahnen nacheinander.'}</p>
          <span class="ed-label">Überraschungskisten</span>
          ${seg3('powerups', [['1', 'An'], ['0', 'Aus']], c.powerups ? '1' : '0')}
        </div>
        <div class="ed-row">${btn('undo', 'Rückgängig', '', this.undoStack.length ? '' : 'disabled')}${btn('redo', 'Wiederholen', '', this.redoStack.length ? '' : 'disabled')}</div>
        ${c.holes.length > 1 ? btn('del-hole', `Bahn ${this.hi + 1} löschen`, 'danger') : ''}
        <div class="ed-foot">
          <button class="btn btn-primary" data-act="test">Bahn ${this.hi + 1} testen</button>
          <button class="btn" data-act="share" ${this.busy ? 'disabled' : ''}>${c.remoteId ? 'Online aktualisieren' : 'Online teilen'}</button>
          ${c.remoteId ? '<button class="btn" data-act="copy-link">Link zur Strecke kopieren</button>' : ''}
          <p class="ed-note">${esc(this.status)}</p>
        </div>
      </div>
      <div class="ed-help">WASD: Kamera bewegen &middot; Rechte Maustaste: drehen &middot; Mausrad: Zoom &middot; R/F: Höhe &middot; Entf: löschen &middot; Strg+Z: rückgängig</div>`;
    this.bindUi();
  }

  private bindUi() {
    const r = this.root;
    r.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => (el.onclick = () => this.act(el.dataset.act!, el.dataset.v)));
    const name = r.querySelector<HTMLInputElement>('[data-field="name"]')!;
    name.onchange = () => {
      this.c.name = name.value.trim().slice(0, 32) || 'Eigene Strecke';
      this.changed(false);
    };
    const hn = r.querySelector<HTMLInputElement>('[data-field="hole-name"]')!;
    hn.onchange = () => {
      this.snapshot();
      this.hole.name = hn.value.trim().slice(0, 24) || `Bahn ${this.hi + 1}`;
      this.changed(false);
    };
    const w = r.querySelector<HTMLInputElement>('[data-field="width"]')!;
    w.oninput = () => (w.nextElementSibling!.textContent = `${w.value} m`);
    w.onchange = () => {
      this.snapshot();
      this.hole.width = Number(w.value);
      this.changed();
    };
    for (const input of r.querySelectorAll('input')) input.addEventListener('keydown', (e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur());
  }

  private act(a: string, v?: string) {
    const h = this.hole;
    switch (a) {
      case 'exit':
        this.close();
        this.hooks.exit();
        return;
      case 'hole':
        this.setHole(Number(v));
        return;
      case 'add-hole':
        this.addHole();
        return;
      case 'del-hole':
        this.deleteHole();
        return;
      case 'par-':
      case 'par+':
        this.snapshot();
        h.par = THREE.MathUtils.clamp(h.par + (a === 'par+' ? 1 : -1), 1, 9);
        this.changed(false);
        return;
      case 'up':
      case 'down':
        this.setHeight(a === 'up' ? HEIGHT_STEP : -HEIGHT_STEP);
        return;
      case 'del-point':
        this.deletePoint();
        return;
      case 'insert':
        this.insertPoint();
        return;
      case 'kind':
        this.setSeg({ kind: v as 'flat' | 'pipe' });
        return;
      case 'walls':
        this.setSeg({ walls: v === '1' });
        return;
      case 'surface':
        this.setSeg({ surface: v as EdHole['segments'][number]['surface'] });
        return;
      case 'apply-all':
        if (this.sel?.kind === 'seg') this.setSeg({ ...h.segments[this.sel.i] }, true);
        return;
      case 'rot-l':
      case 'rot-r':
        this.rotateItem(a === 'rot-l' ? 1 : -1);
        return;
      case 'del-item':
        this.deleteItem();
        return;
      case 'place':
        this.sel = null;
        this.drawHelpers();
        this.startPlacing(this.placing === v ? null : (v as ItemType));
        this.render();
        return;
      case 'stop-place':
        this.startPlacing(null);
        return;
      case 'party':
        this.c.party = Number(v);
        this.changed(false);
        return;
      case 'powerups':
        this.c.powerups = v === '1';
        this.changed();
        return;
      case 'undo':
        this.undo();
        return;
      case 'redo':
        this.undo(true);
        return;
      case 'test':
        this.startPlacing(null);
        this.close();
        this.hooks.test(this.c, this.hi);
        return;
      case 'share':
        this.share();
        return;
      case 'copy-link':
        if (this.c.remoteId)
          navigator.clipboard.writeText(`${location.origin}${location.pathname}?course=${this.c.remoteId}`).then(() => this.hooks.toast('Link kopiert'));
        return;
    }
  }
}
