// Baukasten für detaillierte Bauwerke: Bretterwände, Schindeldächer, Fenster, Türen, Schornsteine, Kleinkram.
import * as THREE from 'three';
import { blob, box, cone, cyl, join, mulberry, part, tube, type Geo } from './geo';

/** Farbe heller (k > 1) oder dunkler */
export const lit = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
/** Leichte Abweichung von Brett zu Brett, Stein zu Stein */
export const tone = (c: number, i: number) => lit(c, [1, 0.84, 1.12, 0.92, 1.05, 0.78, 1.08][Math.abs(i * 5 + (i >> 2)) % 7]);
export const move = (g: Geo, x: number, y: number, z: number, ry = 0) => g.rotateY(ry).translate(x, y, z);

/** Fläche aus vier Ecken */
export function quad(...p: [number, number, number][]): Geo {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([p[0], p[1], p[2], p[0], p[2], p[3]].flat(), 3));
  return g;
}

/** Stehende Bretter in der Ebene z = 0, oben entlang top(x) abgeschnitten */
export function boards(w: number, y0: number, top: (x: number) => number, n: number, color: number, thick = 0.08): Geo {
  return join(
    Array.from({ length: n }, (_, i) => {
      const b = w / n, x = -w / 2 + (i + 0.5) * b;
      const g = new THREE.BoxGeometry(b * 0.94, 1, thick);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) > 0 ? top(x + Math.sign(p.getX(k)) * b * 0.5) : y0);
      return part(g.translate(x, 0, 0), lit(tone(color, i), 0.82), tone(color, i));
    }),
  );
}

/** Eine Dachfläche mit einzelnen Schindeln, von der Traufe a zum First b (Querschnitt in x/y), Tiefe d */
export function slope(a: [number, number], b: [number, number], d: number, rows: number, cols: number, color: number, thick = 0.07): Geo {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), th = Math.atan2(dy, dx), s = Math.sign(Math.cos(th)) || 1;
  const nx = -Math.sin(th) * s, ny = Math.cos(th) * s;
  const out = [part(new THREE.BoxGeometry(len, thick, d).rotateZ(th).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), lit(color, 0.6))];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const t = (r + 0.5) / rows, i = r * 3 + c * 5 + ((r * c) % 4);
      out.push(
        part(
          // unten etwas dicker aufliegend: jede Reihe wirft eine Kante
          new THREE.BoxGeometry((len / rows) * 1.16, thick * 0.8, (d / cols) * 0.95).rotateZ(th - s * 0.07 * (rows > 3 ? 1 : 0.5)).translate(a[0] + dx * t + nx * thick * 0.9, a[1] + dy * t + ny * thick * 0.9, -d / 2 + (c + 0.5) * (d / cols)),
          tone(color, i),
          lit(tone(color, i), 1.12),
        ),
      );
    }
  return join(out);
}

/** Satteldach aus Schindeln: Wandbreite w, First um rise über y, Überstand over */
export function gableRoof(w: number, rise: number, d: number, y: number, over: number, rows: number, cols: number, color: number, ridge = lit(color, 0.75)): Geo {
  const e = w / 2 + over, ey = y - (over * rise) / (w / 2);
  return join(slope([-e, ey], [0, y + rise], d, rows, cols, color), slope([e, ey], [0, y + rise], d, rows, cols, color), part(box(0.2, 0.12, d + 0.06, 0, y + rise + 0.03, 0), ridge));
}

/** Oberkante einer Giebelwand */
export const gable = (w: number, rise: number, y: number) => (x: number) => y + rise * (1 - Math.min(1, Math.abs(x) / (w / 2)));

/** Geschwungenes Dach mit hochgezogenen Ecken (Pagode, Teehaus), oben abgeflacht auf top-fache Breite */
export function sweptRoof(w: number, d: number, over: number, h: number, y: number, top: number, color: number, cols = 9, lift = 0.32): Geo {
  const out: Geo[] = [], R = 4;
  for (let side = 0; side < 4; side++) {
    const W = side % 2 ? d : w, D = side % 2 ? w : d;
    const at = (u: number, v: number): [number, number, number] => {
      const hw = THREE.MathUtils.lerp(W / 2 + over, (W / 2) * top, v), hd = THREE.MathUtils.lerp(D / 2 + over, (D / 2) * top, v);
      return [u * hw, y + h * v ** 1.45 + lift * Math.abs(u) ** 4 * (1 - v) ** 2, hd];
    };
    for (let c = 0; c < cols; c++) {
      const u0 = -1 + (2 * c) / cols, u1 = -1 + (2 * (c + 1)) / cols;
      const strip = join(Array.from({ length: R }, (_, r) => part(quad(at(u0, r / R), at(u1, r / R), at(u1, (r + 1) / R), at(u0, (r + 1) / R)), c % 2 ? lit(color, 0.85) : color, c % 2 ? color : lit(color, 1.25))));
      out.push(strip.rotateY((side * Math.PI) / 2));
      // Traufkante
      const [ax, ay, az] = at(u0, 0), [bx, by, bz] = at(u1, 0);
      out.push(part(quad([ax, ay - 0.09, az], [bx, by - 0.09, bz], [bx, by, bz], [ax, ay, az]), lit(color, 0.55)).rotateY((side * Math.PI) / 2));
    }
    // Grat über die Ecke
    out.push(part(tube([0, 0.25, 0.5, 0.75, 1].map((v) => at(1, v)), 0.055, 0.045, 5), lit(color, 0.6)).rotateY((side * Math.PI) / 2));
  }
  return join(out);
}

/** Strohdach: ausgefranste Lagen übereinander */
export function thatch(r: number, h: number, y: number, dark = 0xa8873f, light = 0xdcc07a, layers = 4): Geo {
  const out: Geo[] = [];
  for (let i = 0; i < layers; i++) {
    const k = 1 - i / layers, r0 = r * k + 0.08, r1 = Math.max(0.03, r * (k - 1.25 / layers)), y0 = y + (h * i) / layers;
    const n = 26, g = new THREE.CylinderGeometry(r1, r0, (h / layers) * 1.3, n, 1, true), p = g.attributes.position;
    // unten abwechselnd länger und kürzer
    for (let q = 0; q < p.count; q++) if (p.getY(q) < 0 && Math.round((Math.atan2(p.getX(q), p.getZ(q)) / (Math.PI * 2)) * n + n) % 2) p.setY(q, p.getY(q) - 0.13);
    out.push(part(g.translate(0, y0 + (h / layers) * 0.65, 0), tone(dark, i), tone(light, i + 2)));
  }
  return join(out, part(cyl(0.09, 0.16, 0.22, 0, y + h * 0.99, 0, 8), dark, light));
}

export interface WindowStyle {
  frame?: number;
  /** Klappläden */
  shutters?: number;
  /** Blumenkasten mit Blüten in dieser Farbe */
  flowers?: number;
  /** Leuchtet von innen */
  lit?: boolean;
  snow?: boolean;
}

/** Sammelt die Teile eines Bauwerks */
export class Kit {
  readonly body: Geo[] = [];
  readonly glow: Geo[] = [];
  /** Kleinkram drumherum, fehlt beim Finale (dort läuft die Bahn mitten durchs Haus) */
  readonly outside: Geo[] = [];
  readonly outsideGlow: Geo[] = [];
  readonly smoke: [number, number, number][] = [];
  private rand: () => number;

  constructor(seed = 1) {
    this.rand = mulberry(seed);
  }

  add(...g: (Geo | Geo[])[]) {
    this.body.push(...g.flat());
    return this;
  }
  light(...g: (Geo | Geo[])[]) {
    this.glow.push(...g.flat());
    return this;
  }
  yard(...g: (Geo | Geo[])[]) {
    this.outside.push(...g.flat());
    return this;
  }
  /** Alles Bisherige verschieben (z. B. Anbau drehen) */
  shift(x: number, y: number, z: number, ry = 0) {
    for (const g of [...this.body, ...this.glow, ...this.outside, ...this.outsideGlow]) move(g, x, y, z, ry);
    return this;
  }
  /** Teile eines anderen Baukastens übernehmen */
  absorb(o: Kit) {
    this.outsideGlow.push(...o.outsideGlow);
    return this.add(o.body).light(o.glow).yard(o.outside);
  }

  /** Vier Bretterwände, vorne und hinten mit Giebel */
  walls(w: number, d: number, y0: number, y1: number, top: (x: number) => number, color: number, per = 0.3) {
    const nw = Math.round(w / per), nd = Math.round(d / per);
    return this.add(
      boards(w, y0, top, nw, color).translate(0, 0, d / 2),
      boards(w, y0, top, nw, color).translate(0, 0, -d / 2),
      ...[-1, 1].map((s) => move(boards(d, y0, () => y1, nd, color), (s * w) / 2, 0, 0, Math.PI / 2)),
    );
  }

  /** Fenster, (x, y, z) = Mitte unten, schaut nach ry */
  window(x: number, y: number, z: number, ry: number, w: number, h: number, o: WindowStyle = {}) {
    const f = o.frame ?? 0xf2ede1;
    const parts = [
      part(box(w + 0.14, 0.07, 0.1, 0, h, 0.03), f),
      part(box(w + 0.22, 0.07, 0.2, 0, -0.07, 0.06), f),
      ...[-1, 1].map((s) => part(box(0.07, h, 0.1, (s * (w + 0.07)) / 2, 0, 0.03), f)),
      part(box(0.04, h, 0.06, 0, 0, 0.04), f),
      part(box(w, 0.04, 0.06, 0, h * 0.52, 0.04), f),
    ];
    const pane = part(box(w, h, 0.04, 0, 0, 0.01), o.lit ? 0xffb84e : 0x35566b, o.lit ? 0xffe3a0 : 0x9cc4d6);
    if (o.shutters !== undefined)
      for (const s of [-1, 1]) {
        const sx = s * (w * 0.75 + 0.1);
        parts.push(part(box(w * 0.46, h + 0.06, 0.05, sx, -0.02, 0.05), lit(o.shutters, 0.85), o.shutters));
        for (const k of [0.2, 0.42, 0.64, 0.86]) parts.push(part(box(w * 0.34, 0.035, 0.03, sx, h * k - 0.02, 0.08), lit(o.shutters, 0.7)));
      }
    if (o.flowers !== undefined) {
      parts.push(part(box(w + 0.1, 0.13, 0.17, 0, -0.2, 0.14), 0x7a5133, 0x9a6b45));
      for (let i = 0; i < 6; i++) {
        const fx = (i / 5 - 0.5) * w;
        parts.push(part(blob(0.09, fx, -0.05, 0.15 + (i % 2) * 0.03, 0, 0.1), 0x3f7f45, 0x6cab55), part(blob(0.055, fx, 0.03, 0.2 + (i % 2) * 0.03, 0, 0), tone(o.flowers, i)));
      }
    }
    if (o.snow) parts.push(part(box(w + 0.24, 0.07, 0.2, 0, h + 0.06, 0.07), 0xe9f1f7, 0xffffff), part(box(w + 0.2, 0.05, 0.16, 0, 0, 0.09), 0xf6fafd));
    this.add(move(join(parts), x, y, z, ry));
    (o.lit ? this.glow : this.body).push(move(pane, x, y, z, ry));
    return this;
  }

  /** Brettertür mit Rahmen, Beschlägen und Klinke */
  door(x: number, y: number, z: number, ry: number, w: number, h: number, color: number, frame = 0xf2ede1) {
    const parts = [
      ...[-1, 1].map((s) => part(box(0.1, h + 0.05, 0.14, s * (w / 2 + 0.05), 0, 0.02), frame)),
      part(box(w + 0.3, 0.12, 0.16, 0, h, 0.03), frame),
      ...Array.from({ length: 4 }, (_, i) => part(box((w / 4) * 0.93, h, 0.07, -w / 2 + (i + 0.5) * (w / 4), 0, 0.03), lit(tone(color, i), 0.85), tone(color, i))),
      ...[0.18, 0.76].map((k) => part(box(w * 0.82, 0.06, 0.03, 0, h * k, 0.08), 0x2f3336)),
      part(blob(0.05, w * 0.34, h * 0.48, 0.11, 0, 0), 0xd9b24a),
    ];
    return this.add(move(join(parts), x, y, z, ry));
  }

  /** Gemauerter Schornstein, raucht */
  chimney(x: number, y0: number, z: number, h: number, w = 0.5, color = 0x9a5f4a) {
    const rows = Math.round(h / 0.17);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < 4; c++) {
        const a = (c * Math.PI) / 2, off = r % 2 ? 0.04 : -0.04;
        this.add(part(new THREE.BoxGeometry(w * 0.86, 0.15, w * 0.2).translate(off, y0 + (r + 0.5) * (h / rows), w * 0.42).rotateY(a).translate(x, 0, z), tone(color, r * 4 + c)));
      }
    this.add(part(box(w + 0.16, 0.1, w + 0.16, x, y0 + h, z), lit(color, 0.7)), part(cyl(w * 0.2, w * 0.25, 0.22, x, y0 + h + 0.1, z, 8), 0xb5674a));
    this.smoke.push([x, y0 + h + 0.4, z]);
    return this;
  }

  /** Einzelne Steine an einer runden Wand mit Radius r(y) */
  stones(r: (y: number) => number, y0: number, y1: number, n: number, color: number, keepFree = 0.32) {
    for (let i = 0; i < n; i++) {
      const y = y0 + this.rand() * (y1 - y0), a = keepFree + this.rand() * (Math.PI * 2 - 2 * keepFree), w = 0.24 + this.rand() * 0.22;
      this.add(part(new THREE.BoxGeometry(w, w * 0.55, 0.12).translate(0, y, r(y)).rotateY(a), tone(color, i)));
    }
    return this;
  }

  /** Reihe unregelmäßiger Steine als Sockel rund um ein Rechteck */
  footing(w: number, d: number, y: number, h: number, color: number) {
    for (const [len, off, ry] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]]) {
      const n = Math.round(len / 0.45);
      for (let i = 0; i < n; i++) this.add(part(new THREE.BoxGeometry((len / n) * 0.96, h * (0.88 + this.rand() * 0.2), 0.24).translate(-len / 2 + (i + 0.5) * (len / n), y + h / 2, off + 0.02).rotateY(ry), lit(tone(color, i), 0.85), tone(color, i + 2)));
    }
    return this;
  }

  /** Trittsteine vor der Tür */
  path(x: number, z0: number, n: number, color = 0x9aa0a3) {
    for (let i = 0; i < n; i++) this.yard(part(new THREE.CylinderGeometry(0.3, 0.32, 0.3, 7).scale(1.15, 1, 0.8).rotateY(i * 1.3).translate(x + (i % 2 ? 0.12 : -0.1), -0.06, z0 + i * 0.56), tone(color, i)));
    return this;
  }

  /** Kletterpflanze an der Wand: Blätter um (x, y, z), Fläche w × h */
  ivy(x: number, y: number, z: number, ry: number, w: number, h: number, n: number, dark = 0x2f6b3a, light = 0x6aa84f, bloom?: number) {
    const leaves: Geo[] = [];
    for (let i = 0; i < n; i++) {
      const v = this.rand(), u = (this.rand() - 0.5) * (1 - v * 0.6);
      leaves.push(part(blob(0.1 + this.rand() * 0.07, u * w, v * h, 0.05, 0, 0.2), dark, tone(light, i)));
      if (bloom !== undefined && i % 4 === 0) leaves.push(part(blob(0.05, u * w, v * h + 0.05, 0.16, 0, 0), bloom));
    }
    return this.add(move(join(leaves), x, y, z, ry));
  }

  /** Hängelaterne an einem Arm */
  lantern(x: number, y: number, z: number, ry = 0) {
    this.yard(move(join(part(box(0.05, 0.05, 0.34, 0, 0.3, 0.14), 0x2f3336), part(cone(0.13, 0.1, 0, 0.2, 0.28, 4), 0x2f3336), part(box(0.17, 0.03, 0.17, 0, 0, 0.28), 0x2f3336)), x, y, z, ry));
    this.outsideGlow.push(move(part(box(0.12, 0.16, 0.12, 0, 0.03, 0.28), 0xffd27a, 0xfff0bd), x, y, z, ry));
    return this;
  }
}

// ---------- Kleinkram, der vor den Häusern steht ----------

export const keg = (x: number, z: number, h = 0.62, color = 0x8a5a33, y = 0) =>
  join(
    Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return part(tube([[0.8, 0, 0], [1, 0.5, 0], [0.8, 1, 0]].map(([r, t]) => [x + Math.cos(a) * r * h * 0.37, y + t * h, z + Math.sin(a) * r * h * 0.37] as [number, number, number]), h * 0.13, h * 0.13, 4), tone(color, i)); }),
    [0.2, 0.8].map((k) => part(cyl(h * 0.46, h * 0.46, h * 0.07, x, y + k * h - h * 0.035, z, 12), 0x3a3f42)),
    part(cyl(h * 0.3, h * 0.3, 0.03, x, y + h * 0.95, z, 10), lit(color, 1.2)),
  );

export const crate = (x: number, z: number, s = 0.5, ry = 0, color = 0xb48552, y = 0) =>
  move(join(part(box(s * 0.94, s * 0.94, s * 0.94, 0, 0.02, 0), lit(color, 0.7)), [0, 1, 2, 3].flatMap((k) => [0, 0.36, 0.72].map((t, i) => part(new THREE.BoxGeometry(s, s * 0.24, 0.03).translate(0, s * (t + 0.13), s / 2).rotateY((k * Math.PI) / 2), tone(color, i + k))))), x, y, z, ry);

export const hayBale = (x: number, y: number, z: number, ry = 0) =>
  move(join(part(box(0.9, 0.45, 0.5), 0xc69a45, 0xe6c26c), [-0.22, 0.22].map((d) => part(box(0.04, 0.47, 0.52, d, -0.005, 0), 0x8a5a33)), Array.from({ length: 9 }, (_, i) => part(box(0.2, 0.02, 0.03, Math.sin(i * 7) * 0.4, 0.08 + ((i * 5) % 4) * 0.1, 0.26, i), 0xf2d68c))), x, y, z, ry);

export const firewood = (x: number, z: number, cols: number, rows: number, ry = 0, y = 0) =>
  move(join(Array.from({ length: cols * rows }, (_, i) => { const c = i % cols, r = Math.floor(i / cols), X = (c - (cols - 1) / 2 + (r % 2) * 0.25) * 0.2, Y = 0.1 + r * 0.17; return [part(new THREE.CylinderGeometry(0.095, 0.095, 0.6, 6).rotateX(Math.PI / 2).translate(X, Y, 0), tone(0x6b4a33, i)), part(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 6).rotateX(Math.PI / 2).translate(X, Y, 0), tone(0xd6ac78, i))]; }).flat()), x, y, z, ry);

export const wagonWheel = (r: number, color = 0x7a4f30) =>
  join(part(new THREE.TorusGeometry(r, r * 0.09, 5, 16), color), [0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(r * 1.95, r * 0.09, r * 0.07).rotateZ((i * Math.PI) / 4), lit(color, 1.25))), part(new THREE.CylinderGeometry(r * 0.17, r * 0.17, r * 0.24, 8).rotateX(Math.PI / 2), lit(color, 0.7)));
