// Strecken-Editor: Punkte setzen und ziehen, Abschnitte einstellen, Hindernisse aufstellen, Bahn testen.
import * as THREE from 'three';
import { ITEMS, POWER_RANGE, TUNABLE } from '../course/items';
import { sampleTrack } from '../course/track';
import type { DecoSpot, ItemType, Vec3 } from '../course/types';
import type { Game } from '../game';
import { editorScenery, THEMES } from '../scenery';
import { DECO, DECO_SIZE, decoFits, decoPreview } from '../scenery/deco';
import { sfx } from '../sound';
import { EDITOR_ITEMS, EDITOR_SURFACES, greenInfo, holeToDef, LIMITS, newHole, tidyHole, trackPiece, type CustomCourse, type EdHole } from './format';
import { appendPiece, PIECES } from './pieces';
import { solve, type Solution } from './solver';
import { publish, saveLocal } from './store';
import './editor.css';

type Selection = { kind: 'point'; i: number } | { kind: 'seg'; i: number } | { kind: 'item'; i: number } | { kind: 'deco'; i: number } | null;

export interface EditorHooks {
  exit: () => void;
  test: (c: CustomCourse, hole: number) => void;
  toast: (msg: string) => void;
}

const HEIGHT_STEP = 0.25;
/** Ohne Raster rasten Punkte trotzdem auf Viertelmeter ein */
const FINE = 0.25;
const GRID_KEY = 'cp-editor-grid';
const COLORS = { start: 0x2f9e5b, point: 0xffffff, sel: 0xe3c47e, line: 0xffffff, seg: 0xe3c47e, item: 0xe3c47e, ghost: 0xffffff, bad: 0xd2433f };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const percent = (x: number) => `${Math.round(x * 100)} %`;
/** Der Prüf-Ball sucht lange, Menschen brauchen im Schnitt einen Schlag mehr */
const suggestedPar = (r: Solution) => THREE.MathUtils.clamp(r.strokes + 1, 2, 9);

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
  /** Rasterweite in Metern, 0 = aus */
  private grid = [0, 1, 2].includes(Number(localStorage.getItem(GRID_KEY) ?? 1)) ? Number(localStorage.getItem(GRID_KEY) ?? 1) : 1;
  private tab: 'pieces' | 'items' | 'deco' = 'pieces';
  /** Deko, die gerade aufgestellt wird */
  private deco: { kind: string; v: number; yaw: number; at: { x: number; z: number } | null } | null = null;
  /** Höhe des Geländes unter jedem Deko-Stück der Bahn */
  private decoY: number[] = [];
  /** Prüf-Ball: läuft (run) oder Ergebnis */
  private check: { run: { cancelled: boolean } | null; stroke: number; result: Solution | null } | null = null;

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
    this.deco = null;
    this.undoStack = [];
    this.redoStack = [];
    this.status = c.remoteId ? 'Geteilt' : 'Gespeichert';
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
    this.stopCheck();
    this.startDeco(null);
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
    this.status = this.c.remoteId ? 'Geändert' : 'Gespeichert';
    this.c.dirty = !!this.c.remoteId;
    tidyHole(this.hole, this.hi + 1);
    if (rebuild) {
      this.rebuild();
      // beim Aufbau setzen sich Hindernisse auf die neue Bahn
      tidyHole(this.hole, this.hi + 1);
    }
    saveLocal(this.c);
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
    this.stopCheck();
    this.game.editLook = editorScenery(this.c.theme);
    this.game.editLoad(holeToDef(this.hole, this.hi, this.c.powerups));
    this.snapItems();
    this.decoY = this.hole.deco.map((d) => this.groundY(d.x, d.z));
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
      // unter einer Brücke nicht auf die Bahn darüber springen
      const h = ray.intersectObjects(floors, false).sort((a, b) => Math.abs(a.point.y - it.pos[1]) - Math.abs(b.point.y - it.pos[1]))[0];
      if (!h || !h.face || Math.abs(h.point.y - it.pos[1]) < 0.002 || Math.abs(h.point.y - it.pos[1]) > 4) continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.y < 0) n.negate();
      it.pos = [h.point.x, h.point.y, h.point.z];
      it.normal = [n.x, n.y, n.z];
      moved = true;
    }
    if (moved) this.game.editLoad(holeToDef(this.hole, this.hi, this.c.powerups));
  }

  private groundY(x: number, z: number): number {
    const ground = this.game.ground;
    if (!ground) return -1.5;
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(ground, false)[0]?.point.y ?? -1.5;
  }

  /** Auf das Raster (oder Viertelmeter) runden */
  private snap(v: number) {
    const s = this.grid || FINE;
    return THREE.MathUtils.clamp(Math.round(v / s) * s, -LIMITS.xz, LIMITS.xz);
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
    if (this.grid) this.helpers.add(this.gridLines());
    if (this.check?.result) this.drawSolution(this.check.result);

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

    // Deko: Auswahl, und rot, was nicht mehr passt, weil jetzt die Bahn dort liegt (wird nicht angezeigt)
    h.deco.forEach((d, i) => {
      const selected = this.sel?.kind === 'deco' && this.sel.i === i;
      const info = DECO[d.kind];
      const fits = decoFits(info, d.size, this.game.clearance(d.x, d.z));
      if (!selected && fits) return;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.7, info.r * d.size), 0.06, 8, 48), onTop(new THREE.MeshBasicMaterial({ color: fits ? COLORS.item : COLORS.bad, opacity: 0.95 })));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(d.x, (this.decoY[i] ?? -1.5) + 0.1, d.z);
      ring.renderOrder = 999;
      this.helpers.add(ring);
    });
  }

  /** Rasterlinien rund um die Bahn, auf Höhe des Punkts, an dem gebaut wird */
  private gridLines(): THREE.Object3D {
    const pts = this.hole.points;
    const box = new THREE.Box3().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3());
    const cells = Math.ceil((Math.max(s.x, s.z) / 2 + 16) / this.grid) * 2;
    const g = new THREE.GridHelper(cells * this.grid, cells, 0xffffff, 0xffffff);
    Object.assign(g.material as THREE.Material, { transparent: true, opacity: 0.16, depthWrite: false });
    const y = this.sel?.kind === 'point' ? pts[this.sel.i][1] : pts[pts.length - 1][1];
    g.position.set(Math.round(c.x / this.grid) * this.grid, y - 0.02, Math.round(c.z / this.grid) * this.grid);
    return g;
  }

  /** Schläge des Prüf-Balls als Linien, roter Ring = hier ging es nicht weiter */
  private drawSolution(r: Solution) {
    r.shots.forEach((path, i) => {
      const color = i % 2 ? COLORS.sel : 0x4cc9ff;
      // stehende Punkte weglassen, sonst entartet der Schlauch
      const pts = path.map((p) => new THREE.Vector3(...p)).filter((p, k, all) => k === 0 || p.distanceTo(all[k - 1]) > 0.02);
      if (pts.length < 2) return;
      const line = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.min(400, pts.length * 2), 0.06, 5),
        new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }),
      );
      line.renderOrder = 1001;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
      dot.position.set(...path[path.length - 1]);
      dot.renderOrder = 1002;
      this.helpers.add(line, dot);
    });
    if (r.ok) return;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: COLORS.bad, depthTest: false, transparent: true }));
    ring.position.set(...r.stuck);
    ring.renderOrder = 1002;
    this.helpers.add(ring);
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
    if (this.deco) {
      this.moveDeco(e);
      this.placeDeco();
      return false;
    }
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
    const di = this.nearest(h.deco.map((d, i): Vec3 => [d.x, this.decoY[i] ?? -1.5, d.z]), e, 0.6, 24);
    if (di >= 0) {
      this.select({ kind: 'deco', i: di });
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
    const gap = this.gapAt(e);
    if (gap >= 0) {
      this.select({ kind: 'seg', i: gap });
      return false;
    }
    // 4. Ins Leere: neuen Punkt anhängen
    this.addPoint(e);
    return false;
  }

  /** Lücke unter der Maus (dort gibt es keine Fläche zum Anklicken), -1 = keine */
  private gapAt(e: PointerEvent): number {
    const h = this.hole;
    if (!h.segments.some((s) => s.kind === 'gap')) return -1;
    for (const s of sampleTrack(trackPiece(h))) {
      if (h.segments[s.seg]?.kind !== 'gap') continue;
      const p = this.game.pickPlane(e.clientX, e.clientY, s.center.y);
      if (p && Math.hypot(p.x - s.center.x, p.z - s.center.z) < h.width / 2) return s.seg;
    }
    return -1;
  }

  private onMove(e: PointerEvent, dragging: boolean) {
    const h = this.hole;
    if (this.deco) {
      this.moveDeco(e);
      return;
    }
    if (dragging && this.drag) {
      if (!this.drag.moved && Math.hypot(e.clientX - this.drag.x0, e.clientY - this.drag.y0) < 4) return;
      const p = this.game.pickPlane(e.clientX, e.clientY, this.drag.y);
      if (!p) return;
      if (!this.drag.moved) this.snapshot();
      this.drag.moved = true;
      const pt = h.points[this.drag.i];
      pt[0] = this.snap(p.x);
      pt[2] = this.snap(p.z);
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
    if (this.placing || this.nearest(h.points, e, 0.6, 20) >= 0 || this.game.pick(e.clientX, e.clientY) || this.gapAt(e) >= 0) {
      this.drawGhost(null);
      return;
    }
    const from = this.appendAtStart() ? h.points[0] : h.points[h.points.length - 1];
    const p = this.game.pickPlane(e.clientX, e.clientY, from[1]);
    if (p) p.set(this.snap(p.x), p.y, this.snap(p.z));
    this.drawGhost(p);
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
    const np: Vec3 = [this.snap(p.x), from[1], this.snap(p.z)];
    if (Math.hypot(np[0] - from[0], np[2] - from[2]) < LIMITS.minGap) {
      this.hooks.toast('Zu nah am letzten Punkt');
      return;
    }
    this.snapshot();
    const seg = { ...(atStart ? h.segments[0] : h.segments[h.segments.length - 1]) };
    if (seg.kind === 'gap') seg.kind = 'flat';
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

  /** Fertiges Stück ans Ende hängen */
  private addPiece(id: string) {
    const before = JSON.stringify(this.c.holes);
    const err = appendPiece(this.hole, id);
    if (err) {
      this.hooks.toast(err);
      return;
    }
    this.undoStack.push(before);
    this.redoStack = [];
    this.sel = null;
    sfx.play('pop', 0.5);
    this.changed();
    this.game.focus(this.hole.points[this.hole.points.length - 1]);
  }

  // ---------- Deko ----------

  private startDeco(kind: string | null) {
    this.ghost.clear();
    this.deco = kind ? { kind, v: Math.floor(Math.random() * 12), yaw: this.deco?.yaw ?? 0, at: null } : null;
  }

  /** Vorschau unter die Maus setzen, rot = passt hier nicht */
  private moveDeco(e: PointerEvent) {
    const d = this.deco!;
    const ground = this.game.ground;
    const hit = ground && this.game.pick(e.clientX, e.clientY, [...this.game.floorObjects, ground]);
    this.ghost.clear();
    d.at = null;
    if (!hit) return;
    const ok = hit.object === ground && decoFits(DECO[d.kind], 1, this.game.clearance(hit.point.x, hit.point.z));
    const model = decoPreview(d.kind, d.v, ok);
    model.position.copy(hit.point);
    model.rotation.y = d.yaw;
    this.ghost.add(model);
    if (ok) d.at = { x: hit.point.x, z: hit.point.z };
  }

  private placeDeco() {
    const d = this.deco!;
    if (!d.at) return;
    if (this.hole.deco.length >= LIMITS.deco) {
      this.hooks.toast(`Maximal ${LIMITS.deco} Deko-Stücke pro Bahn`);
      return;
    }
    this.snapshot();
    this.hole.deco.push({ kind: d.kind, ...d.at, yaw: d.yaw, size: 1, v: d.v });
    sfx.play('pop');
    this.startDeco(d.kind);
    this.changed();
  }

  private setDeco(patch: Partial<DecoSpot>) {
    if (this.sel?.kind !== 'deco') return;
    this.snapshot();
    Object.assign(this.hole.deco[this.sel.i], patch);
    this.changed();
  }

  private deleteDeco() {
    if (this.sel?.kind !== 'deco') return;
    this.snapshot();
    this.hole.deco.splice(this.sel.i, 1);
    this.sel = null;
    this.changed();
  }

  // ---------- Prüf-Ball ----------

  private stopCheck() {
    if (this.check?.run) {
      this.check.run.cancelled = true;
      this.game.probeEnd();
    }
    this.check = null;
  }

  private async startCheck() {
    this.stopCheck();
    const run = { cancelled: false };
    const check = (this.check = { run, stroke: 1, result: null } as NonNullable<Editor['check']>);
    this.drawHelpers();
    this.render();
    const result = await solve(this.game, holeToDef(this.hole, this.hi, this.c.powerups), () => run.cancelled, (n) => {
      check.stroke = n;
      const el = this.root.querySelector('[data-check]');
      if (el) el.textContent = `Prüf-Ball: Schlag ${n} …`;
    });
    if (!result || this.check !== check) return;
    check.run = null;
    check.result = result;
    sfx.play(result.ok ? 'cup' : 'thud');
    this.drawHelpers();
    this.render();
  }

  private rotateItem(dir: number) {
    if (this.sel?.kind === 'deco') {
      this.setDeco({ yaw: this.hole.deco[this.sel.i].yaw + dir * (Math.PI / 8) });
      return;
    }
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
    this.startDeco(null);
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

  /** Kopie direkt hinter die aktuelle Bahn stellen */
  private copyHole() {
    if (this.c.holes.length >= LIMITS.holes) return;
    this.snapshot();
    const copy = structuredClone(this.hole);
    if (copy.name === `Bahn ${this.hi + 1}`) copy.name = `Bahn ${this.hi + 2}`;
    this.c.holes.splice(this.hi + 1, 0, copy);
    this.changed(false);
    this.setHole(this.hi + 1);
  }

  private deleteHole() {
    if (this.c.holes.length <= 1) return;
    this.snapshot();
    this.c.holes.splice(this.hi, 1);
    this.hi = Math.max(0, this.hi - 1);
    this.changed(false);
    this.setHole(this.hi);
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
      this.status = 'Geteilt';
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
      else if (this.deco) {
        this.startDeco(null);
        this.render();
      } else this.select(null);
      return;
    }
    if (k === 'delete' || k === 'backspace') {
      if (this.sel?.kind === 'point') this.deletePoint();
      if (this.sel?.kind === 'item') this.deleteItem();
      if (this.sel?.kind === 'deco') this.deleteDeco();
      return;
    }
    if (k === 'r') this.setHeight(HEIGHT_STEP);
    if (k === 'f') this.setHeight(-HEIGHT_STEP);
    if (k === 'q' || k === 'e') {
      const dir = k === 'q' ? 1 : -1;
      if (this.deco) {
        this.deco.yaw += dir * (Math.PI / 8);
        if (this.ghost.children[0]) this.ghost.children[0].rotation.y = this.deco.yaw;
      } else if (!this.placing && (this.sel?.kind === 'item' || this.sel?.kind === 'deco')) this.rotateItem(dir);
    }
  }

  // ---------- Oberfläche ----------

  private helpOpen = false;

  private render() {
    if (!this.active) return;
    const c = this.c;
    const h = this.hole;
    const s = this.sel;
    const seg = s?.kind === 'seg' ? h.segments[s.i] : null;
    const btn = (act: string, label: string, cls = '', extra = '') => `<button class="ed-btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
    const seg3 = (act: string, opts: [string, string][], cur: string) =>
      `<div class="ed-seg">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;

    const slider = (field: string, label: string, r: { min: number; max: number; step: number }, value: number) =>
      `<div class="ed-row"><span class="ed-key">${label}</span><input type="range" data-field="${field}" aria-label="${label}" min="${r.min}" max="${r.max}" step="${r.step}" value="${value}" /><span class="ed-val">${percent(value)}</span></div>`;
    const grid = (act: string, list: { id: string; name: string; title?: string }[], on?: string | null) =>
      `<div class="ed-items">${list.map((x) => `<button data-act="${act}" data-v="${x.id}" class="${x.id === on ? 'on' : ''}" title="${esc(x.title ?? '')}">${esc(x.name)}</button>`).join('')}</div>`;
    const palette =
      this.tab === 'pieces'
        ? grid('piece', PIECES)
        : this.tab === 'items'
          ? grid('place', EDITOR_ITEMS.map((t) => ({ id: t, name: ITEMS[t].name, title: ITEMS[t].description })), this.placing)
          : grid('deco', Object.entries(DECO).map(([id, d]) => ({ id, name: d.name })), this.deco?.kind);

    let ctx = '';
    if (this.placing) {
      ctx = `<div class="ed-ctx"><b>${esc(ITEMS[this.placing].name)} aufstellen</b>${btn('stop-place', 'Fertig')}</div>`;
    } else if (this.deco) {
      ctx = `<div class="ed-ctx"><b>${esc(DECO[this.deco.kind].name)} aufstellen</b>${btn('stop-place', 'Fertig')}</div>`;
    } else if (s?.kind === 'point') {
      const p = h.points[s.i];
      const label = s.i === 0 ? 'Start' : s.i === h.points.length - 1 ? 'Ende' : `Punkt ${s.i + 1} von ${h.points.length}`;
      ctx = `<div class="ed-ctx"><b>${label}</b>
        <div class="ed-row"><span class="ed-key">Höhe</span><span class="ed-val">${p[1].toFixed(2)} m</span>${btn('down', 'Tiefer')}${btn('up', 'Höher')}</div>
        ${btn('del-point', 'Punkt löschen', 'danger')}</div>`;
    } else if (seg && s?.kind === 'seg') {
      ctx = `<div class="ed-ctx"><b>Abschnitt ${s.i + 1} von ${h.segments.length}</b>
        <span class="ed-label">Form</span>${seg3('kind', [['flat', 'Flach'], ['pipe', 'Halfpipe'], ...(s.i > 0 ? [['gap', 'Lücke'] as [string, string]] : [])], seg.kind)}
        ${seg.kind === 'flat' ? `<span class="ed-label">Unterbau</span>${seg3('bridge', [['0', 'Erde'], ['1', 'Brücke']], seg.bridge ? '1' : '0')}` : ''}
        ${seg.kind === 'flat' ? `<span class="ed-label">Banden</span>${seg3('walls', [['1', 'Mit Banden'], ['0', 'Ohne']], seg.walls ? '1' : '0')}` : ''}
        ${seg.kind === 'gap' ? '' : `<span class="ed-label">Untergrund</span>${seg3('surface', EDITOR_SURFACES.map((x) => [x.id, x.name]), seg.surface)}`}
        <div class="ed-row">${btn('insert', 'Punkt einfügen')}${seg.kind === 'gap' ? '' : btn('apply-all', 'Für alle')}</div></div>`;
    } else if (s?.kind === 'item') {
      const it = h.items[s.i];
      const tune = TUNABLE[it.type];
      ctx = `<div class="ed-ctx"><b>${esc(ITEMS[it.type].name)}</b>
        ${tune ? slider('power', tune, POWER_RANGE, it.power ?? 1) : ''}
        <div class="ed-row">${btn('rot-l', 'Drehen (Q)')}${btn('rot-r', 'Drehen (E)')}</div>${btn('del-item', 'Entfernen', 'danger')}</div>`;
    } else if (s?.kind === 'deco') {
      const d = h.deco[s.i];
      ctx = `<div class="ed-ctx"><b>${esc(DECO[d.kind].name)}</b>
        ${slider('size', 'Größe', DECO_SIZE, d.size)}
        <div class="ed-row">${btn('rot-l', 'Drehen (Q)')}${btn('rot-r', 'Drehen (E)')}</div>${btn('del-deco', 'Entfernen', 'danger')}</div>`;
    } else {
      // Kurze Hilfe nur, solange die Bahn noch kaum gebaut ist
      ctx = h.points.length <= 3 ? '<div class="ed-ctx muted"><p>Klick ins Leere: Strecke verlängern</p></div>' : '';
    }

    const scroll = this.root.querySelector('.ed-panel')?.scrollTop ?? 0;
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
          <div class="ed-row"><span class="ed-key">Par</span>${btn('par-', '&minus;', 'sq')}<span class="ed-val">${h.par}</span>${btn('par+', '+', 'sq')}${this.check?.run ? '' : btn('check', 'Prüfen')}</div>
          ${this.checkHtml(btn)}
          <div class="ed-row"><span class="ed-key">Breite</span><input type="range" data-field="width" min="${LIMITS.minW}" max="${LIMITS.maxW}" step="0.5" value="${h.width}" /><span class="ed-val">${h.width} m</span></div>
        </div>
        ${ctx}
        ${seg3('tab', [['pieces', 'Stücke'], ['items', 'Hindernisse'], ['deco', 'Deko']], this.tab)}
        ${palette}
        <div class="ed-box">
          <span class="ed-label">Raster</span>
          ${seg3('grid', [['0', 'Aus'], ['1', '1 m'], ['2', '2 m']], String(this.grid))}
        </div>
        <div class="ed-box">
          <span class="ed-label">Landschaft</span>
          <select class="mode-select" data-field="theme" aria-label="Landschaft"><option value="">Zufällig</option>${THEMES.map((t) => `<option value="${t.id}" ${t.id === c.theme ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
          <span class="ed-label">Spielmodus</span>
          ${seg3('party', [['0', 'Normal'], ['3', 'Party 3'], ['5', 'Party 5'], ['9', 'Party 9']], String(c.party))}
          <span class="ed-label">Überraschungskisten</span>
          ${seg3('powerups', [['1', 'An'], ['0', 'Aus']], c.powerups ? '1' : '0')}
        </div>
        <div class="ed-row">${btn('undo', 'Rückgängig', '', this.undoStack.length ? '' : 'disabled')}${btn('redo', 'Wiederholen', '', this.redoStack.length ? '' : 'disabled')}</div>
        <div class="ed-row">${c.holes.length < LIMITS.holes ? btn('copy-hole', 'Bahn verdoppeln') : ''}${c.holes.length > 1 ? btn('del-hole', 'Bahn löschen', 'danger') : ''}</div>
        <div class="ed-foot">
          <button class="btn btn-primary" data-act="test">Bahn ${this.hi + 1} testen</button>
          <button class="btn" data-act="share" ${this.busy ? 'disabled' : ''}>${c.remoteId ? 'Online aktualisieren' : 'Online teilen'}</button>
          ${c.remoteId ? '<button class="btn" data-act="copy-link">Link zur Strecke kopieren</button>' : ''}
          <p class="ed-note">${esc(this.status)}</p>
        </div>
      </div>
      <details class="ed-help" ${this.helpOpen ? 'open' : ''}>
        <summary aria-label="Steuerung">?</summary>
        <dl class="keys">
          <dt>Klick ins Leere</dt><dd>Strecke verlängern</dd>
          <dt>Punkt ziehen</dt><dd>Verschieben</dd>
          <dt>Klick auf Strecke</dt><dd>Abschnitt ändern</dd>
          <dt>R, F</dt><dd>Höhe</dd>
          <dt>Q, E</dt><dd>Drehen</dd>
          <dt>Entf</dt><dd>Löschen</dd>
          <dt>Strg+Z</dt><dd>Rückgängig</dd>
          <dt>WASD</dt><dd>Kamera bewegen</dd>
          <dt>Rechte Maustaste</dt><dd>Kamera drehen</dd>
          <dt>Mausrad</dt><dd>Zoom</dd>
        </dl>
      </details>`;
    this.root.querySelector('.ed-panel')!.scrollTop = scroll;
    this.bindUi();
  }

  private checkHtml(btn: (act: string, label: string) => string): string {
    const k = this.check;
    if (!k) return '';
    if (k.run) return `<div class="ed-row"><span class="ed-check" data-check>Prüf-Ball: Schlag ${k.stroke} …</span>${btn('stop-check', 'Abbrechen')}</div>`;
    if (!k.result?.ok) return '<p class="ed-note">Prüf-Ball kommt nicht ins Loch</p>';
    const par = suggestedPar(k.result);
    return `<p class="ed-note">Geschafft mit ${k.result.strokes} ${k.result.strokes === 1 ? 'Schlag' : 'Schlägen'}</p>${par === this.hole.par ? '' : btn('take-par', `Par ${par} übernehmen`)}`;
  }

  private bindUi() {
    const r = this.root;
    const help = r.querySelector('details')!;
    help.ontoggle = () => (this.helpOpen = help.open);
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
    const theme = r.querySelector<HTMLSelectElement>('[data-field="theme"]')!;
    theme.onchange = () => {
      this.c.theme = theme.value || undefined;
      this.changed();
    };
    for (const field of ['power', 'size'] as const) {
      const el = r.querySelector<HTMLInputElement>(`[data-field="${field}"]`);
      if (!el) continue;
      el.oninput = () => (el.nextElementSibling!.textContent = percent(Number(el.value)));
      el.onchange = () => {
        if (field === 'size') this.setDeco({ size: Number(el.value) });
        else if (this.sel?.kind === 'item') {
          this.snapshot();
          this.hole.items[this.sel.i].power = Number(el.value);
          this.changed();
        }
      };
    }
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
        this.setSeg({ kind: v as 'flat' | 'pipe' | 'gap' });
        return;
      case 'bridge':
        this.setSeg({ bridge: v === '1' });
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
      case 'del-deco':
        this.deleteDeco();
        return;
      case 'tab':
        this.startPlacing(null);
        this.startDeco(null);
        this.tab = v as typeof this.tab;
        this.render();
        return;
      case 'piece':
        this.addPiece(v!);
        return;
      case 'deco':
        this.sel = null;
        this.drawHelpers();
        this.startDeco(this.deco?.kind === v ? null : v!);
        this.render();
        return;
      case 'grid':
        this.grid = Number(v);
        localStorage.setItem(GRID_KEY, String(this.grid));
        this.drawHelpers();
        this.render();
        return;
      case 'check':
        this.startCheck();
        return;
      case 'stop-check':
        this.stopCheck();
        this.render();
        return;
      case 'take-par':
        if (!this.check?.result) return;
        this.snapshot();
        h.par = suggestedPar(this.check.result);
        this.changed(false);
        return;
      case 'copy-hole':
        this.copyHole();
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
        this.startDeco(null);
        this.render();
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
