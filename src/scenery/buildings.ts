// Detaillierte Bauwerke. Vorderseite zeigt nach +z (Richtung Bahn), Boden bei y = 0.
import * as THREE from 'three';
import { blob, box, cone, cyl, join, part, tube, type Geo } from './geo';
import { boards, crate, firewood, gable, gableRoof, hayBale, keg, Kit, lit, move, quad, slope, sweptRoof, thatch, tone, wagonWheel } from './kit';
import type { Landmark } from './landmarks';

const WOOD = 0xa97c50, DARK = 0x4a3527, STONE = 0x9aa0a3, SNOW = 0xf6fafd, WHITE = 0xf2ede1, IRON = 0x2f3336;
type P3 = [number, number, number];

const done = (k: Kit, r: number, more: Partial<Landmark> = {}): Landmark => {
  const glow = [...k.glow, ...k.outsideGlow];
  return { r, body: join(k.body, k.outside), glow: glow.length ? join(glow) : undefined, core: { body: join(k.body), glow: k.glow.length ? join(k.glow) : undefined }, smoke: k.smoke, ...more };
};

/** Geländer im Kreis */
const railing = (r: number, y: number, h: number, n: number, color: number, from = 0, to = Math.PI * 2) => {
  const p = (i: number, dy: number): P3 => { const a = from + (i / n) * (to - from); return [Math.sin(a) * r, y + dy, Math.cos(a) * r]; };
  return join(
    Array.from({ length: n + 1 }, (_, i) => part(cyl(0.03, 0.035, h, p(i, 0)[0], y, p(i, 0)[2], 5), color)),
    [h * 0.5, h].map((dy) => part(tube(Array.from({ length: n + 1 }, (_, i) => p(i, dy)), 0.028, 0.028, 4), lit(color, 1.15))),
  );
};

export const BUILDINGS = {
  windmill(): Landmark {
    const k = new Kit(3);
    const r = (y: number) => 1.6 - 0.11 * (y - 0.3);
    k.add(
      part(cyl(1.7, 1.95, 0.6, 0, -0.3, 0, 12), 0x7f8684, STONE),
      part(cyl(1.05, 1.6, 5, 0, 0.3, 0, 14), 0xe2dccd, WHITE),
      part(cyl(1.24, 1.12, 0.14, 0, 5.16, 0, 14), WOOD),
    );
    // Umlauf auf Streben
    k.yard(
      part(cyl(1.95, 1.95, 0.09, 0, 1.95, 0, 14), WOOD, 0xc79a68),
      railing(1.88, 2.04, 0.5, 14, 0x8a6038),
      Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + 0.3; return part(tube([[Math.sin(a) * 1.44, 1.35, Math.cos(a) * 1.44], [Math.sin(a) * 1.85, 1.95, Math.cos(a) * 1.85]], 0.05, 0.05, 4), 0x7d5637); }),
    );
    k.stones((y) => r(y) - 0.02, 0.4, 1.8, 34, 0xb9b3a5, 0.42).stones((y) => r(y) - 0.03, 2.2, 5, 26, 0xd6cfbf, 0);
    // Haube aus Schindelringen
    for (let i = 0; i < 5; i++) {
      const n = 14 - i * 2, a = 1.38 * (1 - i / 5.4), b = 1.38 * (1 - (i + 1) / 5.4);
      for (let j = 0; j < n; j++) k.add(part(quad([Math.sin(((j + 0.04) / n) * 6.283) * a, 5.28 + i * 0.3, Math.cos(((j + 0.04) / n) * 6.283) * a], [Math.sin(((j + 0.96) / n) * 6.283) * a, 5.28 + i * 0.3, Math.cos(((j + 0.96) / n) * 6.283) * a], [Math.sin(((j + 0.96) / n) * 6.283) * b, 5.64 + i * 0.3, Math.cos(((j + 0.96) / n) * 6.283) * b], [Math.sin(((j + 0.04) / n) * 6.283) * b, 5.64 + i * 0.3, Math.cos(((j + 0.04) / n) * 6.283) * b]), tone(0xa8453a, i * 3 + j), tone(0xc65b4c, i * 3 + j)));
    }
    k.add(part(cone(1.3, 1.5, 0, 5.28, 0, 14), 0x6b2c26), part(blob(0.12, 0, 6.95, 0, 1, 0), 0xd9b24a));
    k.door(0, 0.3, 1.58, 0, 0.72, 1.25, 0x5f7f56).window(0, 2.75, 1.33, 0, 0.42, 0.52, { shutters: 0x5f7f56, flowers: 0xe9606b });
    k.window(1.33, 2.75, 0, Math.PI / 2, 0.42, 0.52, { shutters: 0x5f7f56 }).window(-1.33, 2.75, 0, -Math.PI / 2, 0.42, 0.52, { shutters: 0x5f7f56 });
    k.yard(part(box(1.1, 0.22, 0.5, 0, -0.05, 1.85), STONE), part(box(1.4, 0.16, 0.8, 0, -0.1, 2), 0x868d8b));
    // Mehlsäcke, Mühlstein, Fass
    k.yard([[1.25, 1.55, 0], [1.6, 1.3, 1], [1.42, 1.48, 2]].map(([x, z, i]) => part(blob(0.25, x, (i === 2 ? 0.55 : 0.2), z, 1, 0.12, 1.15), 0xcdb98f, 0xeadfc2)), keg(-1.35, 1.5, 0.66), move(join(part(new THREE.CylinderGeometry(0.52, 0.52, 0.18, 16).rotateX(Math.PI / 2 - 0.25), 0x8f9695, 0xb4baba), part(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 8).rotateX(Math.PI / 2 - 0.25), DARK)), 1.95, 0.5, 0.35, 1.1));
    k.add(part(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8).rotateX(Math.PI / 2).translate(0, 4.7, 1.3), DARK));
    k.path(0, 2.6, 3).lantern(0.62, 1.45, 1.42);
    const sail = join(
      part(box(0.1, 3, 0.09), DARK, WOOD),
      // Gitter mit gespanntem Tuch
      [0.16, 0.44, 0.7].map((x) => part(box(0.035, 2.2, 0.035, x, 0.7, 0.02), WOOD)),
      Array.from({ length: 8 }, (_, i) => part(box(0.7, 0.035, 0.04, 0.36, 0.7 + i * 0.31, 0.03), WOOD)),
      part(box(0.52, 1.45, 0.02, 0.43, 1.4, -0.01), 0xe9e1cd, 0xfbf6e8),
      part(box(0.52, 0.09, 0.07, 0.43, 1.36, 0), 0xc65b4c),
    );
    return done(k, 3, { spin: { at: [0, 4.7, 1.85], speed: 0.07, geo: join(part(blob(0.24, 0, 0, 0.02, 1, 0), DARK, WOOD), [0, 1, 2, 3].map((i) => sail.clone().rotateZ((i * Math.PI) / 2))) } });
  },

  barn(): Landmark {
    const k = new Kit(7), RED = 0xb0402f, W = 4, D = 4.8, H = 2.3;
    // Mansarddach-Querschnitt
    const knee: [number, number] = [1.45, H + 1.15], peak = H + 1.85;
    const top = (x: number) => { const a = Math.abs(x); return (a > knee[0] ? H + ((W / 2 - a) / (W / 2 - knee[0])) * (knee[1] - H) : knee[1] + ((knee[0] - a) / knee[0]) * (peak - knee[1])) - 0.03; };
    k.footing(W + 0.1, D + 0.1, -0.3, 0.5, STONE).walls(W, D, 0.15, H, top, RED, 0.29);
    for (const s of [-1, 1]) {
      k.add(slope([s * (W / 2 + 0.22), H - 0.42], [s * knee[0], knee[1]], D + 0.7, 5, 12, 0x6d5a50), slope([s * (knee[0] + 0.05), knee[1] + 0.02], [0, peak + 0.04], D + 0.7, 4, 12, 0x7d6a5e));
      // weiße Ortgänge und Eckbretter
      for (const z of [D / 2 + 0.33, -D / 2 - 0.33]) k.add([[[W / 2 + 0.24, H - 0.42], knee], [knee, [0, peak + 0.04]]].map(([a, b]) => part(tube([[s * a[0], a[1], z], [s * b[0], b[1], z]], 0.075, 0.075, 4), WHITE)));
      for (const z of [D / 2, -D / 2]) k.add(part(box(0.16, H - 0.1, 0.16, (s * W) / 2, 0.12, z), WHITE));
      for (const z of [-1.3, 0.2]) k.window((s * W) / 2 + s * 0.04, 1.05, z, (s * Math.PI) / 2, 0.55, 0.6, { frame: WHITE });
    }
    k.add(part(box(0.24, 0.14, D + 0.74, 0, peak + 0.08, 0), 0x4e413a));
    // Tor: dunkles Innere mit Heu, ein Flügel zu, einer offen
    k.add(part(box(1.9, 1.9, 0.05, 0, 0.12, D / 2 + 0.05), 0x2a1c18), [-0.98, 0.98].map((x) => part(box(0.12, 2, 0.12, x, 0.1, D / 2 + 0.07), WHITE)), part(box(2.2, 0.14, 0.14, 0, 2.03, D / 2 + 0.07), WHITE), part(box(2.9, 0.06, 0.06, -0.3, 2.22, D / 2 + 0.12), IRON));
    const leaf = () => join(boards(0.94, 0, () => 1.86, 4, 0x9a3427, 0.06), [0.04, 0.9, 1.74].map((y) => part(box(0.94, 0.1, 0.05, 0, y, 0.05), WHITE)), [0.62, -0.62].map((a, i) => part(new THREE.BoxGeometry(0.09, 1.12, 0.04).rotateZ(a).translate(0, i ? 0.5 : 1.37, 0.055), WHITE)));
    k.yard(move(leaf(), -0.47, 0.13, D / 2 + 0.1), move(leaf(), 1.32, 0.13, D / 2 + 0.42, -1.05));
    k.yard([0, 1, 2].map((i) => hayBale(0.48, 0.14 + i * 0.43, D / 2 - 0.12 + (i % 2) * 0.05, i * 0.1)));
    // Heuluke mit Kranbalken
    k.add(part(box(0.8, 0.72, 0.06, 0, H + 0.42, D / 2 + 0.04), 0x2a1c18), part(blob(0.3, 0, H + 0.58, D / 2 + 0.05, 1, 0.2, 0.65), 0xc69a45, 0xecd080), [-0.44, 0.44].map((x) => part(box(0.08, 0.8, 0.09, x, H + 0.38, D / 2 + 0.06), WHITE)), part(box(0.98, 0.08, 0.1, 0, H + 1.16, D / 2 + 0.06), WHITE), part(box(0.12, 0.12, 0.95, 0, peak - 0.3, D / 2 + 0.4), DARK), part(cyl(0.015, 0.015, 0.75, 0, peak - 1.03, D / 2 + 0.76, 4), 0xd8c69a), part(new THREE.TorusGeometry(0.07, 0.02, 4, 8).translate(0, peak - 1.1, D / 2 + 0.76), IRON));
    // Silo
    k.yard(part(cyl(0.82, 0.86, 4.1, 2.95, -0.2, -1, 14), 0x9fa8aa, 0xd3d9d8), [0.5, 1.2, 1.9, 2.6, 3.3].map((y) => part(cyl(0.87, 0.87, 0.06, 2.95, y, -1, 14), 0x7d8789)), part(new THREE.SphereGeometry(0.86, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(2.95, 3.88, -1), 0xa8453a, 0xcf6656), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => part(box(0.3, 0.04, 0.05, 2.95, 0.2 + i * 0.37, -0.1), IRON)), [-0.15, 0.15].map((x) => part(box(0.04, 3.9, 0.05, 2.95 + x, 0, -0.12), IRON)));
    // Wetterhahn, Dachreiter
    k.add(part(box(0.6, 0.55, 0.6, 0, peak, -0.6), WHITE), [0.1, 0.22, 0.34].map((y) => part(box(0.63, 0.04, 0.42, 0, peak + y + 0.08, -0.6), 0xb9b3a5)), part(new THREE.ConeGeometry(0.55, 0.42, 4).rotateY(Math.PI / 4).translate(0, peak + 0.76, -0.6), 0x5b4a42), part(cyl(0.02, 0.02, 0.6, 0, peak + 0.9, -0.6, 4), IRON), part(box(0.5, 0.03, 0.03, 0, peak + 1.2, -0.6), IRON), part(blob(0.12, 0.05, peak + 1.48, -0.6, 0, 0, 0.9), 0xd9b24a), part(cone(0.08, 0.2, -0.08, peak + 1.5, -0.6, 4), 0xc8372d));
    // Hof: Heu, Milchkannen, Karrenrad, Mistgabel
    k.yard(hayBale(2.55, 0, 1.6, 0.4), hayBale(2.7, 0, 2.2, 1.2), hayBale(2.62, 0.45, 1.9, 0.8), [[-1.75, 2.85], [-2.1, 2.7]].map(([x, z]) => join(part(cyl(0.15, 0.17, 0.42, x, 0, z, 10), 0xaeb7ba, 0xdfe5e6), part(cyl(0.09, 0.15, 0.12, x, 0.42, z, 10), 0xc3cbcd), part(cyl(0.12, 0.12, 0.05, x, 0.54, z, 10), 0x8d979a))), wagonWheel(0.5).rotateX(-0.2).translate(-1.42, 0.48, D / 2 + 0.24), part(tube([[1.85, 0, 2.9], [1.96, 1.35, 2.5]], 0.025, 0.025, 4), WOOD), [-0.09, 0, 0.09].map((x) => part(tube([[1.96 + x, 1.3, 2.52], [1.99 + x, 1.65, 2.42]], 0.015, 0.01, 3), IRON)));
    k.lantern(-1.35, 1.65, D / 2 + 0.05);
    return done(k, 4);
  },

  /** Fachwerkhaus mit Gemüsegarten und Wäscheleine */
  farmhouse(): Landmark {
    const k = new Kit(11), W = 3.6, D = 3.4, H = 2.1, RISE = 1.75, B = 0x5a3b28;
    k.footing(W + 0.08, D + 0.08, -0.3, 0.55, STONE);
    const g = gable(W, RISE, H);
    k.walls(W, D, 0.2, H, (x) => g(x) - 0.04, 0xf1e6cf, 0.9);
    const beam = (a: [number, number], b: [number, number], z: number) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return part(new THREE.BoxGeometry(l, 0.12, 0.07).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z), tone(B, Math.round(l * 9))); };
    const frame = (w: number, tall: boolean) => join(
      beam([-w / 2, 0.28], [w / 2, 0.28], 0), beam([-w / 2, H], [w / 2, H], 0),
      [-w / 2 + 0.05, -w / 6, w / 6, w / 2 - 0.05].map((x) => beam([x, 0.25], [x, H], 0)),
      beam([-w / 2, 0.35], [-w / 6, H - 0.05], 0), beam([w / 2, 0.35], [w / 6, H - 0.05], 0),
      tall ? [beam([-0.9, H + 0.75], [0.9, H + 0.75], 0), beam([-0.62, H], [-0.62, H + 0.78], 0), beam([0.62, H], [0.62, H + 0.78], 0), beam([0, H + 0.75], [0, H + RISE - 0.1], 0), beam([-1.2, H], [-0.62, H + 0.75], 0), beam([1.2, H], [0.62, H + 0.75], 0)] : [],
    );
    k.add(move(frame(W, true), 0, 0, D / 2 + 0.05), move(frame(W, true), 0, 0, -D / 2 - 0.05, Math.PI), move(frame(D, false), W / 2 + 0.05, 0, 0, Math.PI / 2), move(frame(D, false), -W / 2 - 0.05, 0, 0, -Math.PI / 2));
    k.add(gableRoof(W, RISE, D + 0.8, H, 0.38, 7, 13, 0xb65238));
    k.door(0, 0.18, D / 2 + 0.07, 0, 0.78, 1.5, 0x3f7f6a);
    k.window(-1.18, 0.95, D / 2 + 0.07, 0, 0.55, 0.62, { shutters: 0x3f7f6a, flowers: 0xe8453a }).window(1.18, 0.95, D / 2 + 0.07, 0, 0.55, 0.62, { shutters: 0x3f7f6a, flowers: 0xe8453a }).window(0, H + 0.12, D / 2 + 0.07, 0, 0.6, 0.55, { flowers: 0xf59cc0 });
    for (const s of [-1, 1]) k.window(s * (W / 2 + 0.07), 0.95, 0, (s * Math.PI) / 2, 0.6, 0.62, { shutters: 0x3f7f6a, flowers: 0xffd34d });
    k.chimney(1, H + 0.5, -0.7, 1.75);
    // Vordach, Stufen, Bank
    k.add(move(slope([-0.62, 0], [0, 0.32], 1.4, 3, 6, 0xb65238), 0, 1.86, D / 2 + 0.05, Math.PI / 2), [-0.62, 0.62].map((x) => part(tube([[x, 1.35, D / 2 + 0.05], [x, 1.84, D / 2 + 0.52]], 0.04, 0.04, 4), B)), part(box(1.3, 0.2, 0.5, 0, -0.04, D / 2 + 0.35), 0xb3b8b8), part(box(1.6, 0.14, 0.8, 0, -0.12, D / 2 + 0.55), STONE));
    k.path(0, D / 2 + 1.2, 3).ivy(1.62, 0.2, D / 2 + 0.08, 0, 0.5, 2.1, 16, 0x2f6b3a, 0x6aa84f, 0xf6b0c8);
    // Gemüsegarten mit Lattenzaun
    const gx = -2.55, gz = 1.2;
    k.add(part(box(1.3, 0.12, 2, gx, -0.05, gz), 0x5a4030, 0x6e4f3a), [0, 1, 2].flatMap((r) => Array.from({ length: 5 }, (_, i) => { const x = gx - 0.42 + r * 0.42, z = gz - 0.8 + i * 0.4; return r === 0 ? part(blob(0.15, x, 0.16, z, 0, 0.1, 0.8), 0x4f9a45, 0xa6d877) : r === 1 ? [part(cone(0.1, 0.28, x, 0.08, z, 5), 0x4c9440, 0x7fc45a), part(cone(0.05, 0.08, x, 0.05, z, 5), 0xf08030)] : [part(cyl(0.015, 0.015, 0.7, x, 0, z, 4), WOOD), part(blob(0.14, x, 0.42, z, 0, 0.2, 1.7), 0x3f8a45, 0x74b95f), part(blob(0.06, x + 0.1, 0.4, z + 0.05, 0, 0), 0xe0392f)]; }).flat()));
    const picket = (len: number) => join(Array.from({ length: Math.round(len / 0.2) }, (_, i) => { const x = -len / 2 + 0.1 + i * 0.2; return [part(box(0.1, 0.45, 0.03, x, -0.05, 0), 0xe9e4d8, WHITE), part(cone(0.07, 0.09, x, 0.4, 0, 4), WHITE)]; }).flat(), [0.12, 0.3].map((y) => part(box(len, 0.05, 0.03, 0, y, -0.03), WHITE)));
    k.add(move(picket(1.4), gx, 0, gz + 1.08), move(picket(2.15), gx - 0.72, 0, gz, -Math.PI / 2));
    // Wäscheleine
    k.add([[2.4, 1.6], [2.9, -1]].map(([x, z]) => join(part(cyl(0.04, 0.05, 1.5, x, -0.1, z, 6), WOOD), part(box(0.05, 0.05, 0.5, x, 1.3, z), WOOD))), part(tube([[2.4, 1.36, 1.6], [2.65, 1.28, 0.3], [2.9, 1.36, -1]], 0.012, 0.012, 3), 0xf0ead8), [[0xffffff, 0.55, 0.6], [0x6fa3d8, 0.38, 0.45], [0xf0c052, 0.38, 0.5], [0xffffff, 0.5, 0.62], [0xd8655a, 0.3, 0.4]].map(([c, w, h], i) => move(part(box(0.02, h, w, 0, -h, 0), lit(c, 0.88), c), 2.47 + i * 0.095, 1.33 - Math.sin(((i + 1) / 6) * Math.PI) * 0.05, 1.18 - i * 0.48, -0.19)));
    return done(k, 3.9);
  },

  cabin(): Landmark {
    const k = new Kit(5), W = 3.7, D = 3.1, L = 0.3, LOG = 0x8f653f;
    // Blockhaus: runde Stämme mit überstehenden Enden
    for (let i = 0; i < 8; i++) {
      const y = 0.02 + i * L * 0.92;
      for (const s of [-1, 1]) {
        const c = tone(LOG, i + s);
        k.add(part(new THREE.CylinderGeometry(L / 2, L / 2, W + 0.5, 8).rotateZ(Math.PI / 2).translate(0, y + 0.13, (s * D) / 2), lit(c, 0.75), c), part(new THREE.CylinderGeometry(L * 0.4, L * 0.4, W + 0.52, 8).rotateZ(Math.PI / 2).translate(0, y + 0.13, (s * D) / 2), 0xd6ac78));
        k.add(part(new THREE.CylinderGeometry(L / 2, L / 2, D + 0.5, 8).rotateX(Math.PI / 2).translate((s * W) / 2, y, 0), lit(c, 0.75), c), part(new THREE.CylinderGeometry(L * 0.4, L * 0.4, D + 0.52, 8).rotateX(Math.PI / 2).translate((s * W) / 2, y, 0), 0xd6ac78));
      }
    }
    const H = 2.3, RISE = 1.35, g = gable(W, RISE, H - 0.05);
    k.add(boards(W, H - 0.25, g, 12, 0x7d5637).translate(0, 0, D / 2 - 0.02), boards(W, H - 0.25, g, 12, 0x7d5637).translate(0, 0, -D / 2 + 0.02));
    k.add(gableRoof(W, RISE, D + 1.1, H, 0.5, 4, 8, 0x5a4334));
    // dicke Schneedecke mit runder Kante und Eiszapfen
    for (const s of [-1, 1]) {
      const a: [number, number] = [s * (W / 2 + 0.56), H - 0.3], b: [number, number] = [0, H + RISE + 0.16];
      k.add(slope(a, b, D + 1.2, 1, 1, SNOW, 0.2));
      for (let i = 0; i < 9; i++) k.add(part(blob(0.17, a[0], a[1] + 0.06, -D / 2 - 0.5 + (i / 8) * (D + 1), 1, 0.15, 0.8), 0xe3edf5, 0xffffff), part(new THREE.ConeGeometry(0.035, 0.16 + ((i * 7) % 5) * 0.06, 5).rotateX(Math.PI).translate(a[0], a[1] - 0.14 - ((i * 7) % 5) * 0.03, -D / 2 - 0.4 + (i / 8) * (D + 0.8)), 0xbfe0f2, 0xeaf7ff));
    }
    k.door(-0.75, 0.02, D / 2 + 0.16, 0, 0.8, 1.55, 0x9c3f36, 0x5a4334).window(0.85, 0.72, D / 2 + 0.16, 0, 0.85, 0.75, { lit: true, shutters: 0x3f7f5a, snow: true, frame: WHITE }).window(0, H + 0.2, D / 2 + 0.03, 0, 0.45, 0.42, { lit: true, snow: true, frame: WHITE });
    for (const s of [-1, 1]) k.window(s * (W / 2 + 0.16), 0.72, 0, (s * Math.PI) / 2, 0.7, 0.7, { lit: true, snow: true, shutters: 0x3f7f5a });
    // Kranz an der Tür
    k.add(Array.from({ length: 10 }, (_, i) => part(blob(0.08, -0.75 + Math.cos(i * 0.628) * 0.17, 1.12 + Math.sin(i * 0.628) * 0.17, D / 2 + 0.3, 0, 0.1), 0x2f6b4a, 0x4f9a6a)), part(blob(0.07, -0.75, 0.94, D / 2 + 0.36, 0, 0), 0xd0342c));
    k.chimney(1, H + 0.35, -0.7, 1.5, 0.55, 0x8d9497).add(part(blob(0.36, 1, H + 1.94, -0.7, 1, 0.1, 0.25), SNOW));
    // Feuerholz, Schlitten, Skier, Schneeschaufel
    k.yard(firewood(1.05, D / 2 + 0.55, 6, 4), part(box(1.5, 0.08, 0.66, 1.08, 0.74, D / 2 + 0.55), SNOW));
    k.yard([-0.12, 0.1].map((x, i) => part(tube([[-1.72 + x, -0.05, D / 2 + 0.62], [-1.68 + x, 1.45, D / 2 + 0.24], [-1.68 + x, 1.62, D / 2 + 0.3]], 0.04, 0.03, 4), i ? 0xd0342c : 0xe8a33a)));
    k.yard(move(join([-0.2, 0.2].map((x) => part(tube([[x, 0.3, 0.55], [x, 0.06, 0.42], [x, 0.04, -0.5]], 0.03, 0.03, 4), 0xb5342c)), [-0.36, -0.12, 0.12, 0.36].map((z) => part(box(0.48, 0.04, 0.16, 0, 0.2, z), 0xc79a68)), [-0.3, 0.25].flatMap((z) => [-0.2, 0.2].map((x) => part(box(0.04, 0.16, 0.04, x, 0.05, z), 0xb5342c)))), -2.3, 0, 1.6, 0.6));
    // Lichterkette am Giebel
    for (let i = 0; i <= 14; i++) { const x = -2.15 + (i / 14) * 4.3; k.light(part(blob(0.06, x, g(x) - 0.12 - (Math.abs(x) > W / 2 ? 0.22 : 0), D / 2 + 0.58, 0, 0), [0xffd35c, 0xff5b4d, 0x63c7ff, 0x7be08a][i % 4])); }
    k.path(-0.75, D / 2 + 0.7, 3, 0xaab6bf).lantern(-0.12, 1.3, D / 2 + 0.12);
    return done(k, 3.2);
  },

  /** Kleine Kapelle mit Glockenturm */
  chapel(): Landmark {
    const k = new Kit(13), W = 2.8, D = 4, H = 2.2, RISE = 1.7, g = gable(W, RISE, H), WALL = 0xe9e2d2;
    k.footing(W + 0.1, D + 0.1, -0.3, 0.6, 0x7f8b94).walls(W, D, 0.2, H, (x) => g(x) - 0.04, WALL, 0.7);
    k.add(gableRoof(W, RISE, D + 0.5, H, 0.3, 6, 11, 0x4f5f70));
    for (const s of [-1, 1]) {
      k.add(slope([s * 1.25, H + 0.42], [0, H + RISE + 0.17], D + 0.56, 1, 1, SNOW, 0.13));
      for (const z of [-1.2, 0, 1.2]) {
        // Spitzbogenfenster
        k.window(s * (W / 2 + 0.05), 0.9, z, (s * Math.PI) / 2, 0.42, 0.75, { lit: true, snow: false });
        k.light(move(part(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 12).rotateX(Math.PI / 2), 0xff8a5a, 0xffd27a), s * (W / 2 + 0.05), 1.72, z, (s * Math.PI) / 2));
      }
      for (const z of [-0.6, 0.6, 1.9]) k.add(part(box(0.3, 1.7, 0.24, s * (W / 2 + 0.14), -0.1, z), 0x9aa6ae, STONE), part(box(0.34, 0.09, 0.28, s * (W / 2 + 0.14), 1.6, z), SNOW));
    }
    // Turm
    const z = D / 2 + 0.35, T = 1.35;
    k.add(part(box(T, 4.4, T, 0, -0.2, z), 0xd6cfc0, WALL), [1.1, 2.7, 4.1].map((y) => part(box(T + 0.14, 0.1, T + 0.14, 0, y, z), 0x9aa6ae)));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.add(Array.from({ length: 11 }, (_, i) => part(box(i % 2 ? 0.26 : 0.18, 0.26, i % 2 ? 0.18 : 0.26, (sx * T) / 2, 0.1 + i * 0.36, z + (sz * T) / 2), tone(0xa7b0b5, i))), part(box(0.14, 0.85, 0.14, sx * (T / 2 - 0.08), 4.2, z + sz * (T / 2 - 0.08)), WHITE));
    k.add(part(new THREE.CylinderGeometry(0.1, 0.3, 0.42, 10, 1).translate(0, 4.68, z), 0xc9983a, 0xf0cc66), part(box(T, 0.08, 0.1, 0, 4.92, z), DARK));
    k.add(part(box(T + 0.2, 0.1, T + 0.2, 0, 5.05, z), 0x3f4c5a), part(new THREE.ConeGeometry(1.08, 2.2, 4).rotateY(Math.PI / 4).translate(0, 6.25, z), 0x4f5f70, 0x7d8fa0), part(new THREE.ConeGeometry(0.72, 1.45, 4).rotateY(Math.PI / 4).translate(0, 6.7, z), 0xe3edf5, 0xffffff), part(box(0.05, 0.6, 0.05, 0, 7.3, z), 0xd9b24a), part(box(0.3, 0.05, 0.05, 0, 7.65, z), 0xd9b24a));
    k.door(0, 0.12, z + T / 2 + 0.03, 0, 0.7, 1.35, 0x7a4a30, 0xaab4ba).light(part(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 14).rotateX(Math.PI / 2).translate(0, 2.05, z + T / 2), 0xff8a5a, 0xffe39a)).add(part(new THREE.TorusGeometry(0.27, 0.05, 5, 14).translate(0, 2.05, z + T / 2 + 0.02), WHITE), [0, 1, 2].map((i) => part(new THREE.BoxGeometry(0.5, 0.035, 0.05).rotateZ((i * Math.PI) / 3).translate(0, 2.05, z + T / 2 + 0.04), WHITE)));
    k.add(part(box(1.3, 0.22, 0.5, 0, -0.06, z + T / 2 + 0.2), 0xaab4ba), part(box(1.7, 0.14, 0.85, 0, -0.12, z + T / 2 + 0.35), 0x8d999f));
    k.path(0, z + T / 2 + 1, 2, 0xaab6bf).lantern(-0.55, 1.35, z + T / 2);
    // Tännchen am Eingang
    for (const s of [-1, 1]) k.add([0, 1, 2].map((i) => part(cone(0.42 - i * 0.11, 0.5, s * 1.35, 0.1 + i * 0.3, z + 0.5, 8), 0x1f4f45, i === 2 ? SNOW : 0x4f8a78)));
    return done(k, 3.4);
  },

  xmasTree(): Landmark {
    const k = new Kit(17);
    k.add(part(cyl(0.2, 0.28, 0.9, 0, -0.2, 0, 8), DARK));
    for (let i = 0; i < 6; i++) {
      const r = 1.75 - i * 0.27, y = 0.5 + i * 0.78, n = 16;
      const g = new THREE.ConeGeometry(r, 1.5, n), p = g.attributes.position;
      // gezackte Zweige
      for (let q = 0; q < p.count; q++) if (p.getY(q) < 0 && Math.round((Math.atan2(p.getX(q), p.getZ(q)) / (Math.PI * 2)) * n + n) % 2) { p.setX(q, p.getX(q) * 0.82); p.setZ(q, p.getZ(q) * 0.82); p.setY(q, p.getY(q) + 0.14); }
      k.add(part(g.rotateY(i).translate(0, y + 0.75, 0), 0x1e5a41, 0x3a8a5c));
      for (let j = 0; j < 8; j++) { const a = j * 0.785 + i, q = 0.93; k.add(part(blob(0.15 - i * 0.012, Math.sin(a) * r * q, y + 0.09, Math.cos(a) * r * q, 0, 0.1, 0.5), 0xdfeaf2, 0xffffff)); }
    }
    const R = (y: number) => 1.62 * (1 - (y - 0.6) / 5.1) + 0.08;
    // Girlande, Kugeln, Lichter, Stern
    k.add(part(tube(Array.from({ length: 70 }, (_, i) => { const y = 0.9 + (i / 69) * 4.2, a = i * 0.42; return [Math.cos(a) * R(y), y + Math.sin(i * 1.4) * 0.03, Math.sin(a) * R(y)] as P3; }), 0.035, 0.03, 4), 0xd9a83a, 0xffe08a));
    for (let i = 0; i < 36; i++) { const y = 0.8 + (i / 36) * 3.9, a = i * 2.4; k.add(part(blob(0.12, Math.cos(a) * R(y), y - 0.04, Math.sin(a) * R(y), 1, 0), [0xc8262b, 0xd9a83a, 0x2f6fb0, 0xe9e4ea][i % 4], [0xff6a60, 0xffe08a, 0x7ac0f5, 0xffffff][i % 4])); }
    for (let i = 0; i < 50; i++) { const y = 0.95 + (i / 50) * 4.4, a = i * 1.05; k.light(part(blob(0.065, Math.cos(a) * (R(y) + 0.05), y, Math.sin(a) * (R(y) + 0.05), 0, 0), [0xffd35c, 0xff5b4d, 0x63c7ff, 0xfff4d0][i % 4])); }
    const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.17 : 0.4, a = (i / 10) * Math.PI * 2; return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r); }));
    k.light(part(new THREE.ExtrudeGeometry(star, { depth: 0.1, bevelEnabled: false }).translate(0, 6.25, -0.05), 0xffc83a, 0xfff2ae));
    // Geschenke
    [[1.7, 0.6, 0.5, 0xc8262b, 0xffe08a], [1.25, 1.35, 0.42, 0x2f7d4f, 0xffffff], [0.4, 1.85, 0.36, 0x2f6fb0, 0xffe08a], [-0.5, 1.75, 0.55, 0xf0f0f0, 0xc8262b], [-1.4, 1.2, 0.4, 0x7a4f9a, 0xffe08a], [-1.8, 0.3, 0.46, 0xe0a030, 0xc8262b]].forEach(([x, z, s, c, b], i) => k.add(move(join(part(box(s, s * 0.8, s), lit(c, 0.85), c), part(box(s * 1.03, s * 0.82, s * 0.18), b), part(box(s * 0.18, s * 0.82, s * 1.03), b), [-1, 1].map((q) => part(blob(s * 0.17, q * s * 0.16, s * 0.9, 0, 0, 0, 0.6), b))), x, -0.03, z, i * 0.7)));
    return done(k, 2.4);
  },

  lighthouse(): Landmark {
    const k = new Kit(19), r = (y: number) => 1.15 - 0.0925 * (y - 0.4);
    k.add(part(blob(2.3, 0, -0.5, 0, 2, 0.2, 0.55), 0x857d70, 0xb5ac9a));
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.8, d = 1.75 + (i % 3) * 0.25; k.yard(part(blob(0.3 + (i % 4) * 0.09, Math.sin(a) * d, 0.12, Math.cos(a) * d, 1, 0.3, 0.75), tone(0x857d70, i), tone(0xc4bba8, i))); }
    for (let i = 0; i < 5; i++) k.add(part(cyl(1.15 - (i + 1) * 0.12, 1.15 - i * 0.12, 1.3, 0, 0.4 + i * 1.3, 0, 20), i % 2 ? 0xb83a32 : 0xe2ddd0, i % 2 ? 0xdb564b : 0xfdfaf2), part(cyl(1.18 - i * 0.12, 1.18 - i * 0.12, 0.06, 0, 0.4 + i * 1.3, 0, 20), i % 2 ? 0x8f2a24 : 0xc9c2b2));
    // Galerie auf Konsolen, Laterne mit Streben
    k.add(part(cyl(0.98, 0.72, 0.2, 0, 6.78, 0, 18), 0x34403f), railing(0.93, 6.98, 0.42, 14, 0x55625f), Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return part(cyl(0.025, 0.025, 0.86, Math.sin(a) * 0.47, 6.98, Math.cos(a) * 0.47, 4), 0x34403f); }), part(cyl(0.62, 0.62, 0.07, 0, 7.82, 0, 16), 0x34403f), part(new THREE.SphereGeometry(0.58, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 7.88, 0), 0xb83a32, 0xe8685c), part(blob(0.1, 0, 8.5, 0, 1, 0), 0xd9b24a), part(cyl(0.02, 0.02, 0.45, 0, 8.5, 0, 4), 0x34403f));
    k.light(part(cyl(0.42, 0.42, 0.84, 0, 6.98, 0, 16), 0xffd98a, 0xfff6cf));
    k.door(0, 0.55, r(0.9) - 0.03, 0, 0.55, 1.05, 0x2f6f8f, 0xf7f3ea);
    [[0.6, 2.5], [-0.5, 3.8], [0.2, 5.1]].forEach(([a, y]) => k.window(Math.sin(a) * (r(y) - 0.02), y, Math.cos(a) * (r(y) - 0.02), a, 0.26, 0.4, { frame: 0xf7f3ea }));
    // Stufen im Fels, Rettungsring, Kisten, Boje
    k.yard([0, 1, 2, 3].map((i) => part(box(0.85, 0.16, 0.34, 0, 0.42 - i * 0.16, 1.32 + i * 0.3), tone(0xc4bba8, i))), part(new THREE.TorusGeometry(0.19, 0.06, 6, 14).translate(0.62, 1.15, 0.98).rotateY(0.1), 0xf07040), [0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(0.15, 0.06, 0.14).translate(0.19, 0, 0).rotateZ((i * Math.PI) / 2 + 0.4).translate(0.62, 1.15, 0.98).rotateY(0.1), 0xffffff)), crate(1.15, 1.15, 0.45, 0.5, 0xb48552, 0.28), keg(1.62, 0.75, 0.55, 0x9a7448, 0.18), move(join(part(blob(0.28, 0, 0.3, 0, 1, 0), 0xb83a32, 0xe8685c), part(cyl(0.29, 0.29, 0.08, 0, 0.26, 0, 12), 0xffffff), part(cyl(0.03, 0.06, 0.4, 0, 0.5, 0, 5), 0x34403f)), -1.35, 0.25, 1.15));
    return done(k, 2.6);
  },

  beachHut(): Landmark {
    const k = new Kit(23), BAM = 0xc7a05a;
    const pole = (x: number, z: number) => join(part(cyl(0.08, 0.09, 2.5, x, -0.2, z, 7), 0x9a7747, 0xd8b684), [0.3, 0.85, 1.4, 1.95].map((y) => part(cyl(0.1, 0.1, 0.04, x, y, z, 7), 0x7a5a34)));
    k.add([[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]].map(([x, z]) => pole(x, z)), part(box(3.1, 0.12, 2.6, 0, -0.08, 0), 0x9a7448, 0xc79c66), Array.from({ length: 10 }, (_, i) => part(box(0.29, 0.04, 2.62, -1.4 + i * 0.31, 0.04, 0), tone(0xc79c66, i))));
    // Tresen aus Bambusrohren mit Bastrock
    k.add(Array.from({ length: 19 }, (_, i) => part(cyl(0.07, 0.07, 0.88, -1.26 + i * 0.14, 0.06, 0.98, 6), lit(tone(BAM, i), 0.85), tone(BAM, i))), part(box(3.1, 0.09, 0.55, 0, 0.95, 1.05), 0xb98a52, 0xe2c08a), Array.from({ length: 26 }, (_, i) => part(new THREE.ConeGeometry(0.05, 0.3 + (i % 3) * 0.05, 3).rotateX(Math.PI).translate(-1.45 + i * 0.116, 0.8, 1.3), 0xb0903f, tone(0xe6cc80, i))));
    // Rückwand mit Regalen, Flaschen
    k.add(boards(2.6, 0, () => 1.95, 16, 0xa57d4d).translate(0, 0, -1), [0.85, 1.35].map((y) => part(box(2.1, 0.05, 0.28, 0, y, -0.82), 0x7a5a34)), Array.from({ length: 16 }, (_, i) => { const x = -0.9 + (i % 8) * 0.26, y = i < 8 ? 0.9 : 1.4, c = [0xe0564a, 0x3aa6b9, 0xf3c14b, 0x5fae5a, 0xe88ab0][(i * 3) % 5]; return [part(cyl(0.05, 0.055, 0.17, x, y, -0.82, 7), c), part(cyl(0.02, 0.03, 0.09, x, y + 0.17, -0.82, 5), lit(c, 1.3))]; }).flat());
    k.add(thatch(2.6, 1.55, 1.95));
    // Drinks, Obstschale, Hocker
    k.add([[-1.1, 0xf08a30], [-0.35, 0xe85d8a], [0.95, 0x3ac0a0]].map(([x, c]) => join(part(cyl(0.075, 0.05, 0.19, x, 1.04, 1.15, 8), c), part(cyl(0.01, 0.01, 0.16, x + 0.03, 1.18, 1.15, 3), 0xffffff), part(cone(0.1, 0.05, x - 0.03, 1.28, 1.15, 7), 0xffd23f))), part(cyl(0.22, 0.12, 0.1, 0.35, 1.04, 1.05, 10), 0x7a4f30), [[0, 0xf08a30], [0.12, 0xffd23f], [-0.12, 0x7ab84a]].map(([x, c]) => part(blob(0.09, 0.35 + x, 1.17, 1.05, 1, 0), c)), [-1, 0, 1].map((x, i) => join(part(cyl(0.21, 0.21, 0.08, x, 0.55, 1.75, 10), [0xe0564a, 0xffd23f, 0x3aa6b9][i]), [0, 1, 2].map((j) => part(tube([[x, 0.55, 1.75], [x + Math.sin(j * 2.1) * 0.2, 0, 1.75 + Math.cos(j * 2.1) * 0.2]], 0.03, 0.03, 4), 0x7a5a34)))));
    // Lichterkette, Surfbretter, Schild mit Ananas
    for (let i = 0; i <= 12; i++) { const x = -1.6 + (i / 12) * 3.2; k.light(part(blob(0.07, x, 1.78 - Math.sin((i / 12) * Math.PI * 3) ** 2 * 0.16, 1.7, 0, 0), [0xffe08a, 0xff9a6a, 0x8af0e0][i % 3])); }
    k.add([[1.85, 0xe85d8a, 0xffffff], [2.15, 0x2fb3c4, 0xffd23f]].map(([x, a, b], i) => join(part(blob(0.24, 0, 0, 0, 2, 0).scale(1, 4.3, 0.2).rotateX(-0.16).rotateZ(-0.05 * i).translate(x, 0.95, 0.1 - i * 0.35), a), part(blob(0.12, 0, 0, 0, 1, 0).scale(0.6, 8, 0.5).rotateX(-0.16).rotateZ(-0.05 * i).translate(x, 0.95, 0.12 - i * 0.35), b))));
    k.add(part(cyl(0.05, 0.06, 1.5, -2.1, -0.1, 1.2, 6), 0x7a5a34), part(box(0.75, 0.4, 0.06, -2.1, 1.05, 1.26), 0xc79c66, 0xe2c08a), part(blob(0.12, -2.1, 1.22, 1.32, 1, 0, 1.2), 0xf0b63c, 0xffd96a), [-0.05, 0, 0.05].map((x) => part(cone(0.03, 0.12, -2.1 + x, 1.33, 1.32, 4), 0x3f8a45)));
    return done(k, 2.8);
  },

  /** Bungalow auf Stelzen mit Veranda und Hängematte */
  stiltHouse(): Landmark {
    const k = new Kit(29), F = 1.15, W = 2.9, D = 2.3;
    k.add([-1.6, 0, 1.6].flatMap((x) => [-1.3, 0.2, 1.9].map((z) => part(cyl(0.09, 0.12, F + 0.4, x, -0.3, z, 7), 0x7a5a3a, 0xa8814f))), [-1, 1].map((s) => part(tube([[s * 1.6, 0.1, 1.9], [0, F - 0.1, 1.9]], 0.04, 0.04, 4), 0x7a5a3a)));
    k.add(part(box(3.7, 0.1, 3.7, 0, F - 0.1, 0.3), 0x7a5a3a), Array.from({ length: 12 }, (_, i) => part(box(3.72, 0.05, 0.29, 0, F, -1.4 + i * 0.31), tone(0xc79c66, i))));
    const h = new Kit(31);
    h.walls(W, D, 0.03, 1.75, () => 1.75, 0xe8d3a0, 0.24);
    h.door(-0.6, 0.05, D / 2 + 0.04, 0, 0.7, 1.35, 0x2f9aa8).window(0.7, 0.55, D / 2 + 0.05, 0, 0.7, 0.65, { shutters: 0x2f9aa8, flowers: 0xf0506a });
    for (const s of [-1, 1]) h.window(s * (W / 2 + 0.05), 0.55, 0, (s * Math.PI) / 2, 0.6, 0.6, { shutters: 0x2f9aa8 });
    h.lantern(0.02, 1.2, D / 2 + 0.04).shift(0, F, -0.35);
    k.absorb(h);
    k.add(thatch(2.5, 1.5, F + 1.65).scale(1.02, 1, 0.94).translate(0, 0, -0.05));
    // Geländer, Leiter, Hängematte, Palmtöpfe
    const post = (x: number, z: number) => part(cyl(0.045, 0.05, 0.62, x, F, z, 6), 0x8d6a41);
    k.add([-1.75, -1, 0.95, 1.75].map((x) => post(x, 2.05)), [-1.75, 1.75].flatMap((x) => [0.9, 1.5].map((z) => post(x, z))), [[-1.75, -1], [0.95, 1.75]].flatMap(([a, b]) => [0.35, 0.62].map((y) => part(tube([[a, F + y, 2.05], [(a + b) / 2, F + y - 0.05, 2.05], [b, F + y, 2.05]], 0.025, 0.025, 4), 0xe6cf9a))), [-1.75, 1.75].flatMap((x) => [0.35, 0.62].map((y) => part(tube([[x, F + y, 0.9], [x, F + y - 0.05, 1.5], [x, F + y, 2.05]], 0.025, 0.025, 4), 0xe6cf9a))));
    k.add([0, 1, 2, 3, 4].map((i) => part(box(1.3, 0.06, 0.26, 0, F - 0.2 - i * 0.23, 2.28 + i * 0.22), tone(0xc79c66, i))), [-0.62, 0.62].map((x) => part(tube([[x, F, 2.15], [x, -0.1, 3.35]], 0.05, 0.05, 4), 0x7a5a3a)));
    k.add(Array.from({ length: 9 }, (_, i) => { const a = i / 9, b = (i + 1) / 9, y = (t: number) => 0.95 - Math.sin(t * Math.PI) * 0.5, z = (t: number) => -1.2 + t * 2.7; return part(quad([1.95, y(a), z(a)], [1.95, y(b), z(b)], [2.5, y(b) + 0.03, z(b)], [2.5, y(a) + 0.03, z(a)]), [0xe85d8a, 0xffd23f, 0x2fb3c4][i % 3]); }), part(cyl(0.06, 0.08, 1.4, 2.22, -0.2, 1.65, 6), 0x7a5a3a), part(cyl(0.06, 0.08, 1.4, 2.22, -0.2, -1.35, 6), 0x7a5a3a), part(tube([[2.22, 1, -1.35], [2.22, 0.95, -1.2]], 0.02, 0.02, 3), WHITE));
    k.add(crate(-1.5, 1.2, 0.4, 0.2, 0xb48552, F + 0.05), [0, 1, 2, 3, 4, 5].map((i) => part(tube([[-1.5, F + 0.45, 1.2], [-1.5 + Math.sin(i) * 0.18, F + 0.8, 1.2 + Math.cos(i) * 0.18], [-1.5 + Math.sin(i) * 0.36, F + 0.75, 1.2 + Math.cos(i) * 0.36]], 0.04, 0.015, 3), 0x2f8a4a, 0x79c75c)));
    return done(k, 3.2);
  },

  /** Tafelberg mit Schichten und altem Minenstollen */
  mesa(): Landmark {
    const k = new Kit(37);
    const layer = (r0: number, r1: number, h: number, y: number, a: number, b: number, s: number, x = 0, z = 0, n = 17) => {
      const g = new THREE.CylinderGeometry(r1, r0, h, n, 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const q = Math.atan2(p.getZ(i), p.getX(i)), v = 1 + Math.sin(q * 3 + s) * 0.05 + Math.sin(q * 7 + s * 2) * 0.05 + (Math.abs(p.getY(i)) < 0.01 ? -0.03 : 0); p.setX(i, p.getX(i) * v); p.setZ(i, p.getZ(i) * v); }
      return part(g.translate(x, y + h / 2, z), a, b);
    };
    k.add(
      part(blob(4.6, 0, 0.3, 0, 2, 0.12, 0.35), 0xc98352, 0xb8683f),
      layer(4, 3.65, 1.3, 0.6, 0x9c4a29, 0xb86338, 1), layer(3.72, 3.66, 0.28, 1.9, 0xe0a06a, 0xefb986, 1.2), layer(3.6, 3.35, 1.25, 2.18, 0xa8522e, 0xc56f41, 1.4), layer(3.45, 3.3, 0.35, 3.43, 0xe7ad78, 0xd98f5c, 1.6),
      layer(3.15, 2.85, 1.1, 3.78, 0xb35c34, 0xc97244, 1.9), layer(2.95, 2.9, 0.2, 4.88, 0xf0c090, 0xe0a06a, 2), layer(2.8, 2.6, 1.15, 5.08, 0xa8522e, 0xd2804c, 2.2), layer(2.72, 2.5, 0.35, 6.23, 0xeab27a, 0xf3c793, 2.3),
      layer(1.05, 0.8, 2.6, 0, 0xa8522e, 0xc56f41, 0.4, 4.4, 1.2, 9), layer(0.85, 0.84, 0.2, 2.6, 0xe7ad78, 0xefb986, 0.5, 4.4, 1.2, 9), layer(0.78, 0.62, 1.2, 2.8, 0xb35c34, 0xdc9058, 0.6, 4.4, 1.2, 9), part(blob(0.62, 4.4, 4.25, 1.2, 1, 0.15, 0.5), 0xe0a06a, 0xf0c090),
      Array.from({ length: 13 }, (_, i) => { const a = i * 0.5 + 0.5, d = 3.9 + (i % 3) * 0.45; return part(blob(0.24 + (i % 4) * 0.13, Math.sin(a) * d, 0.75 - (d - 3.9) * 0.7, Math.cos(a) * d, 1, 0.25, 0.8), tone(0xa8522e, i), tone(0xe0935c, i)); }),
      // Büsche und Kakteen auf dem Plateau
      [[1, 0.8], [-1.2, 0.4], [0.2, -1.2], [-0.4, 1.5]].map(([x, z], i) => i % 2 ? part(blob(0.28, x, 6.7, z, 0, 0.2, 0.7), 0x7a8a3f, 0xb0b860) : join(part(cyl(0.1, 0.12, 0.8, x, 6.5, z, 6), 0x3f7f4a, 0x6aa85a), part(tube([[x, 6.85, z], [x + 0.25, 6.85, z], [x + 0.25, 7.15, z]], 0.07, 0.07, 5), 0x3f7f4a, 0x6aa85a))),
    );
    // Stollen
    const z = 3.85;
    k.yard(part(box(1.5, 1.6, 0.9, 0, 0.5, z - 0.35), 0x160c08), [-0.8, 0.8].map((x) => part(box(0.22, 1.7, 0.24, x, 0.45, z + 0.12), 0x6b4527, 0x93653c)), part(box(2.2, 0.26, 0.3, 0, 2.1, z + 0.12), 0x7a5030, 0x9a6b45), [-1, 1].map((s) => part(tube([[s * 0.8, 1.6, z + 0.14], [s * 0.35, 2.1, z + 0.14]], 0.07, 0.07, 4), 0x6b4527)), [-0.24, 0.24].map((x) => part(tube([[x, 0.62, z], [x, 0.1, z + 2]], 0.03, 0.03, 4), 0x7d8789)), [0, 1, 2, 3, 4].map((i) => part(new THREE.BoxGeometry(0.8, 0.07, 0.14).rotateX(0.25).translate(0, 0.52 - i * 0.115, z + 0.25 + i * 0.42), tone(0x7a5030, i))));
    k.lantern(1, 1.45, z + 0.2).yard(keg(1.5, z + 0.75, 0.6, 0x8a5a33, 0.15), crate(-1.45, z + 0.7, 0.5, 0.4, 0xb48552, 0.15), part(tube([[-0.95, 0.45, z + 0.6], [-0.85, 1.3, z + 0.3]], 0.03, 0.03, 4), WOOD), part(tube([[-1.15, 1.2, z + 0.32], [-0.85, 1.33, z + 0.3], [-0.55, 1.2, z + 0.28]], 0.03, 0.03, 4), 0x7d8789));
    return done(k, 6);
  },

  windpump(): Landmark {
    const k = new Kit(41);
    const leg = (x: number, z: number, y: number): P3 => { const s = 0.9 - 0.152 * y; return [x * s, y, z * s]; };
    k.add([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(tube([leg(x, z, -0.2), leg(x, z, 5)], 0.06, 0.045, 5), 0x6f7674, 0xa7aeac)), [0.4, 1.4, 2.4, 3.3, 4.1].flatMap((y, i, all) => [0, 1, 2, 3].flatMap((q) => { const [a, b] = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map((_, n, l) => [l[(q + n) % 4]]).slice(0, 2).map((n) => n[0]); const out = [part(tube([leg(a[0], a[1], y), leg(b[0], b[1], y)], 0.028, 0.028, 4), STONE)]; if (i < all.length - 1) out.push(part(tube([leg(a[0], a[1], y), leg(b[0], b[1], all[i + 1])], 0.018, 0.018, 3), 0x7f8684)); return out; })));
    k.add(part(box(0.9, 0.08, 0.9, 0, 4.55, 0), 0x7a5030, WOOD), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => part(box(0.3, 0.035, 0.05, 0, 0.35 + i * 0.44, 0.88 - i * 0.066), 0x6f7674)), part(box(0.05, 0.05, 1.5, 0, 5.05, -0.5), 0x6f7674), part(box(0.04, 0.75, 0.9, 0, 4.7, -1.5), 0xb8453a, 0xd8655a), part(box(0.05, 0.12, 0.92, 0, 5.02, -1.5), WHITE), part(cyl(0.035, 0.035, 4.8, 0, -0.1, 0, 6), 0x55625f), part(blob(0.17, 0, 5.1, 0.1, 1, 0, 1), 0x55625f));
    // Wassertank mit Brettern, Rohr, Tränke
    k.add(Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return part(new THREE.BoxGeometry(0.3, 0.8, 0.07).translate(0, 0.3, 0.86).rotateY(a).translate(1.7, 0, 0.6), lit(tone(WOOD, i), 0.75), tone(WOOD, i)); }), [0.12, 0.5].map((y) => part(new THREE.TorusGeometry(0.9, 0.025, 4, 20).rotateX(Math.PI / 2).translate(1.7, y, 0.6), IRON)), part(cyl(0.82, 0.82, 0.05, 1.7, 0.56, 0.6, 18), 0x3f9ab0, 0x7fd0dc), part(tube([[0, 0.9, 0], [0.6, 0.95, 0.2], [1.2, 0.95, 0.42], [1.25, 0.72, 0.44]], 0.05, 0.05, 6), 0x55625f), part(box(1.1, 0.3, 0.42, -0.9, 0, 1.25), 0x7a5030, WOOD), part(box(0.98, 0.03, 0.3, -0.9, 0.29, 1.25), 0x5bb0c4), keg(1.1, -0.6, 0.6));
    return done(k, 2.2, {
      spin: {
        at: [0, 5.1, 0.42], speed: 0.16,
        geo: join(part(blob(0.14, 0, 0, 0, 1, 0), DARK), part(new THREE.TorusGeometry(0.62, 0.02, 4, 24), 0x7f8684), part(new THREE.TorusGeometry(1.02, 0.02, 4, 24), 0x7f8684), Array.from({ length: 16 }, (_, i) => part(new THREE.BoxGeometry(0.24, 0.72, 0.025).rotateY(0.45).translate(0, 0.78, 0).rotateZ((i * Math.PI) / 8), i % 4 ? 0xdfe3e2 : 0xc8564a))),
      },
    });
  },

  /** Saloon mit Balkon, Schwingtür und Pferdebalken */
  saloon(): Landmark {
    const k = new Kit(43), W = 4, D = 3.2, H = 3.1, C = 0xc48a56;
    k.footing(W, D, -0.3, 0.4, 0xa8623c).walls(W, D, 0.05, H, () => H, C, 0.27);
    k.add(part(box(W + 0.2, 0.12, D + 0.1, 0, H, 0), 0x6b4527));
    // Scheinfassade mit Stern
    const front = (x: number) => H + (Math.abs(x) < 0.95 ? 1.35 : Math.abs(x) < 1.5 ? 1.0 : 0.7);
    const z = D / 2 + 0.08;
    k.add(boards(W + 0.3, H - 0.1, front, 16, 0xa84a34).translate(0, 0, z), [[0, 1.9, 1.35], [-1.22, 0.62, 1], [1.22, 0.62, 1], [-1.82, 0.72, 0.7], [1.82, 0.72, 0.7]].map(([x, w, y]) => part(box(w + 0.12, 0.12, 0.24, x, H + y, z), WHITE)), part(box(2.5, 0.6, 0.08, 0, H + 0.36, z + 0.07), 0x5a3322, 0x6b4030), [[0, 0.6], [0, -0.02]].map(([x, y]) => part(box(2.6, 0.06, 0.12, x, H + 0.36 + y, z + 0.08), 0xe0b45a)));
    const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.1 : 0.23, a = (i / 10) * Math.PI * 2; return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r); }));
    k.add([-0.75, 0, 0.75].map((x) => part(new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: false }).translate(x, H + 0.67, z + 0.1), 0xe0b45a, 0xffe08a)));
    // Veranda und Balkon
    const P = 1.15;
    k.add(Array.from({ length: 5 }, (_, i) => part(box(W + 0.3, 0.12, 0.23, 0, 0, z + 0.16 + i * 0.24), tone(0x9a6b45, i))), part(box(W + 0.3, 0.1, P + 0.1, 0, 1.78, z + P / 2), 0x7a5030, 0x9a6b45), [-2.05, -0.75, 0.75, 2.05].map((x) => join(part(cyl(0.065, 0.075, 1.75, x, 0.08, z + P, 7), WHITE), part(box(0.2, 0.1, 0.2, x, 1.68, z + P), WHITE), [-1, 1].map((s) => part(tube([[x, 1.4, z + P], [x + s * 0.25, 1.76, z + P]], 0.03, 0.03, 4), WHITE)), part(box(0.1, 0.65, 0.1, x, 1.86, z + P), WHITE))), part(box(W + 0.25, 0.07, 0.1, 0, 2.45, z + P), WHITE), Array.from({ length: 21 }, (_, i) => part(cyl(0.025, 0.035, 0.52, -2 + i * 0.2, 1.9, z + P, 5), i % 2 ? WHITE : 0xd8cfba)));
    // Türen und Fenster
    k.add(part(box(0.95, 1.5, 0.06, 0, 0.1, z - 0.02), 0x1f120c), [-1, 1].map((s) => move(join(part(box(0.44, 0.75, 0.05, 0, 0, 0), 0x7a3a22, 0x9c5230), [0.12, 0.26, 0.4, 0.54].map((y) => part(box(0.34, 0.04, 0.07, 0, y, 0), 0xc48a56))), s * 0.24, 0.5, z + 0.06, s * 0.35)), [-0.54, 0.54].map((x) => part(box(0.1, 1.6, 0.12, x, 0.08, z + 0.02), WHITE)), part(box(1.2, 0.1, 0.14, 0, 1.64, z + 0.02), WHITE));
    for (const x of [-1.35, 1.35]) k.window(x, 0.6, z, 0, 0.65, 0.8, { lit: true }).window(x, 2.05, z, 0, 0.5, 0.75, { shutters: 0x4f7f7a });
    k.window(0, 2.05, z, 0, 0.5, 0.75, { shutters: 0x4f7f7a });
    for (const s of [-1, 1]) k.window(s * (W / 2 + 0.05), 1.9, 0, (s * Math.PI) / 2, 0.5, 0.7, { shutters: 0x4f7f7a });
    // Fässer, Pferdebalken, Rad, Bank
    k.add(keg(-1.85, z + 0.45, 0.62, 0x8a5a33, 0.12), keg(1.9, z + 0.4, 0.55, 0x8a5a33, 0.12), crate(1.45, z + 0.4, 0.38, 0.3, 0xb48552, 0.12), [-1.7, -0.9].map((x) => part(cyl(0.05, 0.06, 0.85, x, -0.1, z + 1.75, 6), 0x6b4527)), part(tube([[-1.85, 0.68, z + 1.75], [-0.75, 0.68, z + 1.75]], 0.045, 0.045, 5), 0x8a5a33), wagonWheel(0.48).rotateX(-0.25).translate(1.55, 0.42, z + 1.42), part(box(1.1, 0.12, 0.35, 0, -0.03, z + 1.42), 0x7a5030));
    k.lantern(-0.75, 1.15, z + 0.03).lantern(0.75, 1.15, z + 0.03).chimney(-1.2, H, -0.8, 0.9, 0.4, 0x8d6a5a);
    return done(k, 3.9);
  },

  torii(): Landmark {
    const k = new Kit(47), RED = 0xd8492f;
    k.add(
      [-1.4, 1.4].map((x) => join(part(tube([[x * 1.05, -0.3, 0], [x, 1.6, 0], [x * 0.97, 3.4, 0]], 0.2, 0.16, 12), 0xb93426, RED), part(cyl(0.27, 0.3, 0.42, x * 1.04, -0.1, 0, 12), 0x2e2a29, 0x4a4442), part(cyl(0.24, 0.24, 0.1, x, 3.28, 0, 12), 0x2e2a29))),
      part(box(3.9, 0.24, 0.2, 0, 2.62, 0), 0xb93426, RED), [-1.95, 1.95].map((x) => part(box(0.05, 0.27, 0.23, x, 2.6, 0), 0xd9b24a)), [-1.65, -1.15, 1.15, 1.65].map((x) => part(box(0.1, 0.12, 0.34, x, 2.68, 0), 0x2e2a29)),
      part(box(0.52, 0.56, 0.1, 0, 2.86, 0.08), 0x2e2a29), part(box(0.42, 0.46, 0.06, 0, 2.91, 0.12), 0xd9b24a), part(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14).rotateX(Math.PI / 2).translate(0, 3.14, 0.16), 0xb93426),
      // geschwungener Dachbalken
      ([[3.42, 0.2, 0.32, RED], [3.6, 0.1, 0.46, 0x2e2a29], [3.69, 0.09, 0.56, 0x4a5a60]] as const).map(([y, h, d, c]) => { const g = new THREE.BoxGeometry(4.7 + (y - 3.4), h, d, 10, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (p.getX(i) / 2.4) ** 2 * 0.2); return part(g.translate(0, y + h / 2, 0), c); }),
      // Strohseil mit Papierstreifen und Quasten
      part(tube(Array.from({ length: 13 }, (_, i) => [-1.3 + i * 0.2167, 2.45 - Math.sin((i / 12) * Math.PI) * 0.3, 0.1] as P3), 0.075, 0.075, 6), 0xc9a658, 0xf0d890),
      [-0.85, -0.3, 0.3, 0.85].map((x) => { const y = 2.38 - Math.sin(((x + 1.3) / 2.6) * Math.PI) * 0.3; return [0, 1, 2].map((i) => part(box(0.13, 0.15, 0.015, x + (i % 2 ? 0.05 : -0.02), y - 0.16 - i * 0.13, 0.12 + i * 0.01), 0xffffff)); }).flat(),
      [-0.57, 0, 0.57].map((x) => part(cone(0.08, 0.28, x, 2.0 - (x ? 0 : 0.08), 0.1, 7), 0xc9a658, 0xe6cc80)),
      Array.from({ length: 9 }, (_, i) => part(box(1.5 - (i % 2) * 0.12, 0.16, 0.42, (i % 2) * 0.06, -0.09, -1.8 + i * 0.46), tone(0xa9b0ad, i))),
    );
    // Steinlaternen links und rechts
    for (const s of [-1, 1]) {
      const x = s * 1.75, z = 1.5;
      k.add(part(box(0.5, 0.14, 0.5, x, -0.04, z), 0x868d8b, STONE), part(cyl(0.12, 0.15, 0.55, x, 0.1, z, 8), 0x868d8b, STONE), part(box(0.42, 0.09, 0.42, x, 0.64, z), STONE), [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => part(box(0.07, 0.26, 0.07, x + a * 0.13, 0.73, z + b * 0.13), STONE)), sweptRoof(0.4, 0.4, 0.12, 0.2, 0.99, 0.2, 0x9aa0a3, 3, 0.07).translate(x, 0, z), part(blob(0.06, x, 1.24, z, 0, 0), STONE), part(blob(0.12, x + s * 0.15, 0.13, z + 0.2, 0, 0.2, 0.6), 0x5f8f45, 0x86b45c));
      k.light(part(box(0.2, 0.24, 0.2, x, 0.74, z), 0xffc466, 0xffe9b0));
    }
    return done(k, 2.8);
  },

  pagoda(): Landmark {
    const k = new Kit(53), RED = 0xb93426, TILE = 0x46697a;
    k.footing(4.2, 4.2, -0.2, 0.5, STONE).add(part(box(4.1, 0.46, 4.1, 0, -0.2, 0), 0x9aa0a3, 0xb7bcba));
    k.yard([0, 1, 2].map((i) => part(box(1.4, 0.17, 0.3, 0, 0.13 - i * 0.17, 2.2 + i * 0.27), tone(0xb0b6b4, i))), [-0.8, 0.8].map((x) => part(box(0.16, 0.42, 1, x, -0.15, 2.45), 0x868d8b, STONE)));
    for (let i = 0; i < 4; i++) {
      const w = 2.7 - i * 0.45, y = 0.3 + i * 1.65, h = 1.1;
      k.add(part(box(w, h, w, 0, y, 0), 0xe6dccb, 0xf8f2e6));
      for (let s = 0; s < 4; s++) {
        const face: Geo[] = [], shine: Geo[] = [], a = (s * Math.PI) / 2, n = 4;
        for (let j = 0; j <= n; j++) face.push(part(box(0.11, h, 0.12, (j / n - 0.5) * w, y, w / 2 + 0.01), 0xa02c20, RED));
        face.push(part(box(w, 0.1, 0.13, 0, y, w / 2 + 0.01), RED), part(box(w, 0.1, 0.13, 0, y + h - 0.12, w / 2 + 0.01), RED));
        // Papierfenster mit Gitter
        shine.push(part(box(w * 0.46, h * 0.62, 0.04, 0, y + 0.2, w / 2 + 0.01), 0xffc97a, 0xffe9bf));
        for (const t of [-0.12, 0, 0.12]) face.push(part(box(0.025, h * 0.62, 0.05, t * w, y + 0.2, w / 2 + 0.03), 0x5a2a20));
        for (const t of [0.36, 0.6]) face.push(part(box(w * 0.46, 0.025, 0.05, 0, y + h * t, w / 2 + 0.03), 0x5a2a20));
        // Kragbalken unter dem Dach
        for (let j = 0; j < 5; j++) face.push(part(box(0.09, 0.1, 0.5, (j / 4 - 0.5) * w, y + h - 0.02, w / 2 + 0.2), 0x8a2a20));
        // umlaufende Brüstung in den oberen Stockwerken
        if (i) face.push(part(box(w + 0.42, 0.05, 0.05, 0, y + 0.32, w / 2 + 0.2), RED), part(box(w + 0.42, 0.06, 0.26, 0, y, w / 2 + 0.12), 0x8a2a20), ...Array.from({ length: 6 }, (_, j) => part(box(0.04, 0.32, 0.04, (j / 5 - 0.5) * (w + 0.36), y, w / 2 + 0.2), RED)));
        k.add(join(face).rotateY(a)).light(join(shine).rotateY(a));
        // Glöckchen an den Dachecken
        const c = w / 2 + 0.6;
        k.add(join(part(cyl(0.01, 0.01, 0.18, c, y + 1.14, c, 3), IRON), part(cyl(0.03, 0.075, 0.13, c, y + 1.02, c, 7), 0xd9b24a)).rotateY(a));
      }
      k.add(sweptRoof(w, w, 0.68, 0.62, y + h - 0.02, i === 3 ? 0.08 : 0.72, TILE, 11, 0.3));
    }
    k.add(part(cyl(0.05, 0.08, 1.5, 0, 6.8, 0, 6), 0xc79a3c), [0, 1, 2, 3, 4].map((i) => part(cyl(0.2 - i * 0.03, 0.2 - i * 0.03, 0.04, 0, 7.05 + i * 0.19, 0, 10), 0xe0b450)), part(blob(0.12, 0, 8.2, 0, 1, 0, 1.3), 0xf5d47a));
    k.door(0, 0.3, 1.38, 0, 0.7, 0.92, 0x7a2a20, RED);
    return done(k, 3.2);
  },

  /** Teehaus mit Schiebetüren, Bambusbrunnen und Bonsai */
  teahouse(): Landmark {
    const k = new Kit(59), W = 3.6, D = 2.6, F = 0.5, H = 1.75, B = 0x5f3a28;
    k.add([-1.9, -0.65, 0.65, 1.9].flatMap((x) => [-1.4, 1.75].map((z) => join(part(cyl(0.18, 0.22, 0.3, x, -0.15, z, 7), STONE), part(box(0.14, F, 0.14, x, 0, z), B)))), part(box(4.4, 0.12, 3.8, 0, F - 0.12, 0.2), B), Array.from({ length: 13 }, (_, i) => part(box(4.42, 0.04, 0.28, 0, F, -1.6 + i * 0.3), tone(0xb98a5a, i))));
    k.add(part(box(W, H, 0.1, 0, F, -D / 2), 0xe9dfc8, 0xf8f2e2), [-1, 1].map((s) => part(box(0.1, H, D, (s * W) / 2, F, 0), 0xe9dfc8, 0xf8f2e2)));
    for (const x of [-1.8, -0.6, 0.6, 1.8]) k.add(part(box(0.13, H, 0.13, x, F, D / 2), B), part(box(0.13, H, 0.13, x, F, -D / 2), B));
    k.add(part(box(W + 0.1, 0.12, 0.14, 0, F + H - 0.12, D / 2), B), part(box(W + 0.1, 0.09, 0.14, 0, F + 0.02, D / 2), B), part(box(W, 0.32, 0.05, 0, F + H - 0.44, D / 2), 0xf8f2e2), part(box(W, 0.06, 0.1, 0, F + H - 0.47, D / 2), B));
    // Schiebetüren aus Papier, mittlere halb offen
    [-1.2, 0.35, 1.2].forEach((x, i) => {
      const z = D / 2 - (i === 1 ? 0.05 : 0);
      k.light(part(box(1.05, 1.22, 0.03, x, F + 0.1, z), 0xffd08a, 0xfff0cf)).add([-0.52, -0.17, 0.17, 0.52].map((d) => part(box(0.035, 1.22, 0.06, x + d, F + 0.1, z), B)), [0, 0.3, 0.6, 0.9, 1.19].map((y) => part(box(1.05, 0.03, 0.06, x, F + 0.1 + y, z), B)));
    });
    k.add(part(box(0.6, 1.2, 0.04, -0.4, F + 0.1, D / 2 - 0.12), 0x3a2820));
    for (const s of [-1, 1]) k.light(move(part(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20).rotateX(Math.PI / 2), 0xffd08a, 0xfff0cf), s * (W / 2 + 0.05), F + 0.95, 0, (s * Math.PI) / 2)).add(move(join(part(new THREE.TorusGeometry(0.44, 0.05, 5, 20), B), [-0.15, 0.15].flatMap((t) => [part(box(0.03, 0.8, 0.04, t, -0.4, 0.02), B), part(box(0.8, 0.03, 0.04, 0, t, 0.02), B)])), s * (W / 2 + 0.06), F + 0.95, 0, (s * Math.PI) / 2));
    k.add(sweptRoof(W, D, 0.95, 1.05, F + H - 0.05, 0.42, 0x5a6b78, 15, 0.26), part(box(W * 0.46, 0.2, 0.3, 0, F + H + 0.95, 0), 0x3f4c57), [-1, 1].map((s) => part(blob(0.14, s * W * 0.23, F + H + 1.2, 0, 0, 0, 1.2), 0x3f4c57)), part(box(W * 0.42, 0.1, D * 0.42, 0, F + H + 0.93, 0), 0x4c5b67));
    // rote Lampions, Kissen, Teetisch
    for (const x of [-1.75, 1.75]) { k.add(part(cyl(0.01, 0.01, 0.2, x, F + H - 0.25, 1.95, 3), IRON), [0, 0.36].map((y) => part(cyl(0.09, 0.09, 0.04, x, F + H - 0.66 + y, 1.95, 8), IRON))); k.light(part(blob(0.19, x, F + H - 0.45, 1.95, 1, 0, 0.95), 0xe8402c, 0xff8a5a)); }
    k.add(part(box(0.75, 0.06, 0.45, 0.95, F + 0.26, 1.65), 0x7a2f24), [-0.3, 0.3].map((x) => part(box(0.06, 0.24, 0.4, 0.95 + x, F + 0.03, 1.65), 0x5a2018)), part(blob(0.09, 0.9, F + 0.4, 1.65, 1, 0, 0.8), 0x3f7f7a), [0.7, 1.15].map((x) => part(cyl(0.04, 0.03, 0.07, x, F + 0.32, 1.7, 7), 0xf8f2e2)), [0.35, 1.55].map((x) => part(box(0.36, 0.07, 0.36, x, F + 0.03, 1.65), 0xc9546a)));
    // Trittsteine, Bambusbrunnen, Bonsai
    k.add(part(box(0.9, 0.26, 0.42, -0.4, -0.08, 2.35), 0xa9b0ad)).path(-0.4, 2.85, 3, 0xa9b0ad);
    k.add(part(cyl(0.34, 0.28, 0.36, 1.9, -0.08, 2.5, 9), 0x868d8b, STONE), part(cyl(0.27, 0.27, 0.03, 1.9, 0.26, 2.5, 9), 0x5fb0b5), part(cyl(0.05, 0.05, 0.75, 2.45, -0.1, 2.5, 6), 0x6f9a45, 0xa8c46a), part(tube([[2.5, 0.68, 2.5], [2.0, 0.52, 2.5]], 0.045, 0.04, 6), 0x7faa50, 0xb8d07a), part(tube([[2.0, 0.5, 2.5], [1.95, 0.27, 2.5]], 0.02, 0.025, 4), 0xbfeaf0));
    k.add(part(box(0.44, 0.14, 0.3, -1.85, F + 0.04, 1.75), 0x3f5f8a), part(tube([[-1.85, F + 0.15, 1.75], [-1.95, F + 0.4, 1.75], [-1.75, F + 0.6, 1.75]], 0.04, 0.025, 5), 0x5a4030), [[-2, 0.52, 0.13], [-1.72, 0.68, 0.15], [-1.88, 0.76, 0.11]].map(([x, y, r]) => part(blob(r, x, F + y, 1.75, 1, 0.1, 0.55), 0x3a7a4a, 0x74b567)));
    return done(k, 3.6);
  },

  stoneCircle(): Landmark {
    const k = new Kit(61), A = 0x3d4d6c, B = 0x7188aa;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39, h = 2 + ((i * 7) % 4) * 0.2, x = Math.cos(a) * 2.5, z = Math.sin(a) * 2.5, ry = -a + Math.PI / 2, pair = i % 4 < 2;
      const H = pair ? 2.25 : h;
      const g = new THREE.BoxGeometry(0.72, H, 0.42, 2, 5, 1), p = g.attributes.position;
      for (let q = 0; q < p.count; q++) { const t = p.getY(q) / H + 0.5, n = 1 - t * 0.2 + Math.sin(t * 9 + i * 2) * 0.05; p.setX(q, p.getX(q) * n + (pair ? 0 : (t - 0.4) * 0.12 * (i % 2 ? 1 : -1))); p.setZ(q, p.getZ(q) * (n + Math.sin(t * 5 + i) * 0.08)); }
      k.add(part(g.translate(0, H / 2 - 0.2, 0).rotateY(ry).translate(x, 0, z), A, B));
      // Runen auf beiden Seiten
      for (const s of [-1, 1]) k.light(join([0, 1, 2].map((r) => join(part(box(0.045, 0.24, 0.03, -0.06, 0.45 + r * 0.42, s * 0.22), 0x55d8e0, 0xb5fff2), part(new THREE.BoxGeometry(0.04, 0.17, 0.03).rotateZ(((r + i) % 3 - 1) * 0.8).translate(0.04, 0.62 + r * 0.42 - (i % 2) * 0.08, s * 0.22), 0x55d8e0, 0xb5fff2)))).rotateY(ry).translate(x, 0, z));
      k.add([0, 1, 2].map((m) => part(blob(0.17 + m * 0.03, x + Math.cos(i + m * 2) * 0.35, 0.02 + (m === 2 ? H - 0.24 : 0), z + Math.sin(i + m * 2) * (m === 2 ? 0.05 : 0.35), 0, 0.2, 0.5), 0x2f6b60, 0x5fa88a)));
      if (i % 4 === 0) { const b = a + Math.PI / 8; k.add(part(box(2.45, 0.34, 0.5, 0, 2.02, 0).rotateY(-b + Math.PI / 2).translate(Math.cos(b) * 2.35, 0, Math.sin(b) * 2.35), A, B)); }
    }
    k.add(part(cyl(1.35, 1.5, 0.18, 0, -0.08, 0, 14), 0x35445f, 0x4a5b7c), part(cyl(0.6, 0.72, 0.6, 0, 0.1, 0, 8), 0x3d4d6c, 0x5d7296), part(cyl(0.75, 0.68, 0.12, 0, 0.7, 0, 8), B), Array.from({ length: 10 }, (_, i) => { const a = i * 0.628; return part(box(0.5, 0.1, 0.36, 0, -0.05, 1.85).rotateY(a), tone(0x4a5b7c, i)); }));
    k.light(part(new THREE.TorusGeometry(1.05, 0.03, 4, 28).rotateX(Math.PI / 2).translate(0, 0.12, 0), 0x55d8e0), [0, 1, 2, 3].map((i) => part(box(0.05, 0.03, 0.4, 0, 0.1, 0.95).rotateY((i * Math.PI) / 2), 0x9ff5e9)));
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.2, x = Math.cos(a) * 3.05, z = Math.sin(a) * 3.05; k.add(part(cyl(0.03, 0.045, 0.2, x, -0.05, z, 5), 0xbfd0d8)).light(part(cone(0.12, 0.1, x, 0.14, z, 7), 0x2fb9c9, 0x9ff5e9)); }
    // schwebender Kristall
    return done(k, 3.3, { spin: { at: [0, 1.65, 0], speed: 0.08, axis: 'y', glow: true, geo: join(part(new THREE.OctahedronGeometry(0.34).scale(1, 1.7, 1), 0x4fd8e0, 0xe4fffb), [0, 1, 2, 3].map((i) => part(new THREE.OctahedronGeometry(0.09).scale(1, 1.6, 1).translate(0.75, Math.sin(i * 2) * 0.22, 0).rotateY((i * Math.PI) / 2), 0xb8a0ff, 0xf0e4ff))) } });
  },

  treehouse(): Landmark {
    const k = new Kit(67), D1 = 0x2f2a3c, D2 = 0x5b4a58, PL = 0x9a7058;
    k.add(part(tube([[0, -0.3, 0], [0.1, 1.6, 0], [0, 3.2, -0.2], [0.1, 5.2, -0.3]], 0.75, 0.4, 11), D1, D2), [0, 1, 2, 3, 4, 5, 6].map((i) => part(tube([[Math.sin(i * 0.9) * 0.45, 0.7, Math.cos(i * 0.9) * 0.45], [Math.sin(i * 0.9) * 0.95, 0.15, Math.cos(i * 0.9) * 0.95], [Math.sin(i * 0.9 + 0.2) * 1.6, -0.12, Math.cos(i * 0.9 + 0.2) * 1.6]], 0.2, 0.07, 6), D1, D2)));
    // runde Plattform auf Streben
    k.add(part(cyl(2, 2, 0.1, 0, 2.28, 0, 16), 0x5a4038), Array.from({ length: 13 }, (_, i) => { const x = -1.8 + i * 0.3; return part(box(0.28, 0.06, 2 * Math.sqrt(Math.max(0.1, 3.9 - x * x)), x, 2.37, 0), tone(PL, i)); }), Array.from({ length: 7 }, (_, i) => { const a = i * 0.9 + 0.4; return part(tube([[Math.sin(a) * 0.55, 1.3, Math.cos(a) * 0.55], [Math.sin(a) * 1.7, 2.28, Math.cos(a) * 1.7]], 0.08, 0.06, 5), 0x7d5a45); }), railing(1.9, 2.43, 0.55, 17, 0x7d5a45, 0.25, Math.PI * 2 - 0.25));
    // Hütte
    const h = new Kit(71), W = 1.9, D = 1.6, H = 1.35, g = gable(W, 0.95, H);
    h.walls(W, D, 0, H, (x) => g(x) - 0.03, 0xa87a58, 0.24).add(gableRoof(W, 0.95, D + 0.6, H, 0.3, 5, 9, 0x5e5590)).door(-0.42, 0, D / 2 + 0.04, 0, 0.55, 1.1, 0x4f8a80, 0xd8c0a0).window(0.45, 0.45, D / 2 + 0.05, 0, 0.45, 0.5, { lit: true, frame: 0xd8c0a0, shutters: 0x4f8a80, flowers: 0xb8a0ff });
    for (const s of [-1, 1]) h.window(s * (W / 2 + 0.05), 0.45, 0, (s * Math.PI) / 2, 0.45, 0.5, { lit: true, frame: 0xd8c0a0 });
    h.light(part(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12).rotateX(Math.PI / 2).translate(0, H + 0.4, D / 2 + 0.05), 0xffb84e, 0xffe3a0)).add(part(new THREE.TorusGeometry(0.17, 0.035, 5, 12).translate(0, H + 0.4, D / 2 + 0.07), 0xd8c0a0)).lantern(-0.02, 0.85, D / 2 + 0.03).shift(0, 2.43, 0.35);
    k.absorb(h).chimney(0.6, 4, 0.2, 0.9, 0.26, 0x6a6f8a);
    k.add([[-1.2, 5.3, -0.7, 1.45, 0], [1.25, 5.5, -0.5, 1.4, 0], [0.1, 6.35, -0.3, 1.45, 1], [-0.7, 5.9, 0.6, 0.85, 1], [0.9, 6, 0.5, 0.8, 0], [0, 5.2, -1.5, 1.2, 1]].map(([x, y, z, r, c]) => part(blob(r, x, y, z, 2, 0.16, 0.8), c ? 0x3a3470 : 0x243f6b, c ? 0x7a68b0 : 0x4f7fa5)));
    // Strickleiter, Schaukel, Lampions, Eimer am Seil
    k.add(Array.from({ length: 8 }, (_, i) => part(box(0.55, 0.05, 0.08, 0, 0.1 + i * 0.3, 2.15 - i * 0.03), tone(0xb98a68, i))), [-0.27, 0.27].map((x) => part(tube([[x, -0.05, 2.18], [x, 1.2, 2.06], [x, 2.6, 1.92]], 0.025, 0.025, 4), 0xd8c0a0)), [-0.22, 0.22].map((z) => part(tube([[1.75, 2.3, z], [1.75, 0.6, z]], 0.018, 0.018, 3), 0xd8c0a0)), part(box(0.24, 0.05, 0.6, 1.75, 0.56, 0), PL), part(tube([[-1.85, 2.4, 0.5], [-1.85, 1.1, 0.5]], 0.015, 0.015, 3), 0xd8c0a0), part(cyl(0.14, 0.1, 0.2, -1.85, 0.9, 0.5, 8), 0x7d5a45));
    for (let i = 0; i < 9; i++) { const a = 0.4 + i * 0.68, x = Math.sin(a) * 1.9, z = Math.cos(a) * 1.9; k.light(part(blob(0.085, x, 2.86 - (i % 2) * 0.04, z, 0, 0, 1.2), [0xffd27a, 0x9ff5e9, 0xd0b0ff][i % 3])); }
    return done(k, 3);
  },

  /** Schiefer Zauberturm */
  wizardTower(): Landmark {
    const k = new Kit(73), A = 0x4a5478, B = 0x7f8db5;
    // Biegung nach oben hin
    const bend = (y: number) => 0.035 * Math.max(0, y - 1) ** 1.6;
    const ring = (r1: number, r0: number, h: number, y: number, a: number, b: number, n = 14) => part(cyl(r1, r0, h, 0, y, 0, n), a, b);
    k.add(ring(1.45, 1.65, 0.5, -0.25, 0x3d4666, A), ring(1.05, 1.4, 4, 0.25, A, B), ring(1.45, 1.05, 0.5, 4.2, 0x5f4a45, 0x8a6a58), ring(1.4, 1.4, 1.25, 4.7, 0x6a75a0, 0x95a2c8));
    k.stones((y) => 1.4 - 0.0875 * (y - 0.25) - 0.02, 0.4, 4.1, 60, 0x8492b8, 0.35);
    k.add(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return part(box(0.12, 1.25, 0.1, 0, 4.7, 1.41).rotateY(a), 0x5a4038, 0x7d5a45); }), Array.from({ length: 12 }, (_, i) => part(new THREE.BoxGeometry(0.14, 0.16, 0.4).translate(0, 4.6, 1.25).rotateY((i / 12) * Math.PI * 2), 0x5a4038)));
    // geknickter Hut als Dach
    for (let i = 0; i < 7; i++) {
      const n = 14, r0 = 1.75 * (1 - i / 7) ** 1.15 + 0.03, r1 = 1.75 * (1 - (i + 1) / 7) ** 1.15 + 0.02, ox = (i / 7) ** 2 * 0.7, ox1 = ((i + 1) / 7) ** 2 * 0.7, y = 5.9 + i * 0.44;
      for (let j = 0; j < n; j++) { const a = (j / n) * 6.283, b = ((j + 0.95) / n) * 6.283; k.add(part(quad([Math.sin(a) * r0 * 1.05 + ox, y - 0.05, Math.cos(a) * r0 * 1.05], [Math.sin(b) * r0 * 1.05 + ox, y - 0.05, Math.cos(b) * r0 * 1.05], [Math.sin(b) * r1 + ox1, y + 0.44, Math.cos(b) * r1], [Math.sin(a) * r1 + ox1, y + 0.44, Math.cos(a) * r1]), tone(0x4b3d94, i * 3 + j), tone(0x7a68d0, i * 3 + j))); }
    }
    k.light(part(blob(0.16, 0.72, 9.05, 0, 1, 0), 0xffd35c, 0xfff2ae));
    k.door(0, 0.2, 1.4, 0, 0.75, 1.35, 0x7a4a8a, 0xb8a890);
    for (const a of [0, 1.57, 3.14, -1.57]) k.window(Math.sin(a) * 1.44, 5, Math.cos(a) * 1.44, a, 0.45, 0.65, { lit: true, frame: 0xd8c8a8 });
    [[0.5, 2.3], [-0.6, 3.1], [2.2, 2.6]].forEach(([a, y]) => { const r = 1.4 - 0.0875 * y; k.window(Math.sin(a) * r, y, Math.cos(a) * r, a, 0.28, 0.5, { lit: true, frame: 0xd8c8a8 }); });
    // Wendeltreppe außen, Kletterranken, Fernrohr
    for (let i = 0; i < 15; i++) { const a = -0.7 - i * 0.3, y = 0.1 + i * 0.25, r = 1.65 - 0.0875 * y; k.add(part(new THREE.BoxGeometry(0.42, 0.1, 0.55).translate(0, y, r).rotateY(a), tone(0x7d5a45, i)), part(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4).translate(0, y + 0.3, r + 0.24).rotateY(a), 0xb8a890)); }
    k.ivy(0.85, 0.2, 1.2, 0.62, 0.9, 2.2, 26, 0x2a5f60, 0x5fae98, 0xc9a0ff);
    k.add(move(join(part(new THREE.CylinderGeometry(0.1, 0.07, 0.75, 8).rotateX(1).translate(0, 0.35, 0.15), 0xc9983a, 0xf0cc66), part(cyl(0.02, 0.02, 0.35, 0, 0, 0, 4), IRON)), 1.15, 4.72, 1.15, 0.78));
    // Kessel und Bücher vor der Tür
    k.add(part(blob(0.3, 1.1, 0.32, 1.95, 1, 0, 0.85), 0x22262f, 0x3a4252), [0, 1, 2].map((i) => part(cyl(0.03, 0.03, 0.2, 1.1 + Math.sin(i * 2.1) * 0.2, -0.05, 1.95 + Math.cos(i * 2.1) * 0.2, 4), 0x22262f)), [0, 1, 2, 3].map((i) => move(part(box(0.38, 0.08, 0.28), [0x9c3f56, 0x3f6f9a, 0xb0883a, 0x4f8a5a][i]), -1.05, i * 0.08, 1.85, i * 0.35)));
    k.light(part(cyl(0.25, 0.25, 0.04, 1.1, 0.52, 1.95, 10), 0x7dff9a, 0xd0ffb0), part(blob(0.08, 1.05, 0.6, 1.98, 0, 0), 0xc0ffb0), part(blob(0.05, 1.2, 0.68, 1.9, 0, 0), 0xc0ffb0));
    k.path(0, 1.95, 3, 0x7f8db5).lantern(-0.62, 1.2, 1.25);
    const all = done(k, 3);
    for (const g of [all.body, all.glow!]) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bend(p.getY(i))); g.computeBoundingBox(); }
    return all;
  },

  /** Zwergenschmiede im Fels */
  forge(): Landmark {
    const k = new Kit(79), A = 0x3f3a42, B = 0x776c72, z = 1.1;
    k.add([[-1.7, 0.9, -0.9, 1.9], [1.6, 1, -1, 2], [0, 2.1, -1.2, 2.1], [-2.5, 0.2, -0.2, 1.1], [2.5, 0.3, -0.2, 1.2], [0.8, 3.4, -1.3, 1.1]].map(([x, y, q, r]) => part(blob(r, x, y, q, 2, 0.22, 0.95), 0x2b262b, 0x5d5055)));
    // Portal aus Quadern
    const block = (x: number, y: number, w: number, h: number, i: number, d = 0.7) => part(box(w * 0.97, h * 0.96, d, x, y, z), lit(tone(A, i), 0.9), tone(B, i));
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.add(block(s * 1.4 + (i % 2 ? 0.05 : -0.05), i * 0.42 - 0.1, 0.85, 0.42, i * 3 + s, 0.8 + (i % 2) * 0.1));
    k.add([-1.4, -0.7, 0, 0.7, 1.4].map((x, i) => block(x, 2.42 + (2 - Math.abs(i - 2)) * 0.08, 0.72, 0.52, i, 0.95)), part(box(3.9, 0.2, 1.1, 0, 3.05, z), 0x4a4248, B), [-1.4, 1.4].map((x) => join(part(cone(0.36, 0.7, x, 3.25, z, 4), A, B), part(box(0.5, 0.55, 0.1, x, 1.2, z + 0.48), 0x5a4f55), part(box(0.1, 0.4, 0.06, x, 1.27, z + 0.54), 0xd9983a), part(box(0.32, 0.16, 0.08, x, 1.56, z + 0.54), 0xd9983a))));
    // Glut im Inneren
    k.add(part(box(2, 2.4, 0.2, 0, 0, z - 0.4), 0x1a0f10), part(box(1.3, 0.75, 0.7, 0, 0, z - 0.05), 0x4a3a3a, 0x6b5550), part(box(1.5, 0.12, 0.8, 0, 0.75, z - 0.05), 0x5d5055));
    k.light(part(box(0.95, 0.5, 0.06, 0, 0.12, z + 0.29), 0xff5a1c, 0xffb040), [-0.35, 0, 0.32].map((x, i) => part(cone(0.17, 0.5 + (i % 2) * 0.25, x, 0.86, z - 0.05, 6), 0xff7a22, 0xffe08a)), [-0.4, -0.15, 0.1, 0.35].map((x) => part(blob(0.12, x, 0.9, z + 0.1, 0, 0.2, 0.7), 0xff4a14, 0xffa040)));
    k.add([-0.3, -0.1, 0.1, 0.3].map((x) => part(box(0.05, 0.5, 0.05, x, 0.12, z + 0.33), IRON)));
    k.chimney(1.1, 2.9, -0.5, 1.7, 0.6, 0x5d5055);
    // Amboss, Hammer, Wasserfass, Schildständer, Erz
    k.add(part(cyl(0.24, 0.28, 0.4, 0.55, -0.05, z + 1.35, 9), 0x5a3f33, 0x7a5a45), part(box(0.24, 0.16, 0.2, 0.55, 0.35, z + 1.35), 0x4a5055), part(box(0.6, 0.14, 0.26, 0.55, 0.5, z + 1.35), 0x5f676c, 0x9aa3a8), part(new THREE.ConeGeometry(0.1, 0.28, 6).rotateZ(Math.PI / 2).translate(0.13, 0.58, z + 1.35), 0x8a9398), part(tube([[0.5, 0.68, z + 1.3], [0.95, 0.75, z + 1.45]], 0.025, 0.025, 4), WOOD), part(box(0.14, 0.13, 0.26, 0.5, 0.63, z + 1.3), IRON), keg(1.55, z + 1.1, 0.6, 0x6b4a3a), part(cyl(0.2, 0.2, 0.02, 1.55, 0.58, z + 1.1, 10), 0x3f7a90));
    k.light(part(box(0.3, 0.04, 0.07, 0.65, 0.64, z + 1.4, 0.3), 0xff8a26, 0xffe08a));
    k.add([-1.25, -2.05].map((x) => part(cyl(0.04, 0.05, 1.2, x, -0.1, z + 1, 5), 0x6b4a3a)), part(box(1, 0.06, 0.08, -1.65, 0.85, z + 1), 0x7a5a45), [[-1.45, 0xb8482a], [-1.88, 0x4f6f7f]].map(([x, c]) => join(part(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12).rotateX(Math.PI / 2 - 0.12).translate(x, 0.6, z + 1.08), c), part(new THREE.TorusGeometry(0.23, 0.03, 4, 12).rotateX(-0.12).translate(x, 0.6, z + 1.09), 0xd9983a), part(blob(0.071, x, 0.6, z + 1.12, 1, 0), 0xd9983a))), [0, 1, 2, 3, 4].map((i) => part(blob(0.16, 2.2 + Math.sin(i * 2) * 0.22, 0.06 + (i === 4 ? 0.2 : 0), z + 0.75 + Math.cos(i * 2) * 0.2, 0, 0.25), i % 2 ? 0xc9983a : 0x5d5055, i % 2 ? 0xffd76a : 0x8a7d82)));
    k.path(0, z + 0.9, 3, 0x6b5f65);
    for (const s of [-1, 1]) k.add(part(cyl(0.14, 0.08, 0.2, s * 1.4, 1.95, z + 0.62, 7), IRON)).light(part(cone(0.12, 0.34, s * 1.4, 2.12, z + 0.62, 6), 0xff7a22, 0xffe08a));
    return done(k, 3.4);
  },

  /** Kleines Forschungs-U-Boot, auf dem Sand gelandet */
  submarine(): Landmark {
    const k = new Kit(83), Y = 0xf2bc2a, y0 = 1.35;
    const hull = new THREE.LatheGeometry([[0, -2.5], [0.42, -2.35], [0.8, -1.8], [1.02, -0.9], [1.08, 0.2], [1.02, 1.2], [0.8, 1.95], [0.42, 2.35], [0, 2.48]].map(([r, t]) => new THREE.Vector2(r, t)), 20).rotateZ(-Math.PI / 2);
    k.add(part(hull.translate(0, y0, 0), 0xc98a18, 0xffd84f), [-1.3, 0.1, 1.45].map((x) => part(new THREE.TorusGeometry(x === 0.1 ? 1.08 : 0.98, 0.04, 5, 22).rotateY(Math.PI / 2).translate(x, y0, 0), 0xb87c18)));
    k.add(part(cyl(0.45, 0.52, 0.7, 0.25, y0 + 0.9, 0, 14), 0xd99a1e, 0xffd84f), part(cyl(0.5, 0.5, 0.08, 0.25, y0 + 1.6, 0, 14), 0xb8453a), part(cyl(0.3, 0.34, 0.12, 0.25, y0 + 1.68, 0, 12), 0xd8655a), part(tube([[0.05, y0 + 1.6, 0], [0.05, y0 + 2.35, 0], [0.3, y0 + 2.4, 0]], 0.05, 0.05, 6), 0x7f8b8d), part(cyl(0.015, 0.015, 0.9, 0.5, y0 + 1.6, -0.15, 4), 0x7f8b8d));
    // Bullaugen auf beiden Seiten, große Kuppel vorn
    for (const s of [-1, 1]) for (const x of [-0.85, 0.05, 0.95]) {
      k.add(part(new THREE.TorusGeometry(0.27, 0.06, 6, 16).translate(x, y0 + 0.12, s * 1.06), 0xc79a4a, 0xf0cc7a), Array.from({ length: 8 }, (_, i) => part(blob(0.03, x + Math.cos(i * 0.785) * 0.27, y0 + 0.12 + Math.sin(i * 0.785) * 0.27, s * 1.13, 0, 0), 0x8a6a2f)));
      k.light(part(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16).rotateX(Math.PI / 2).translate(x, y0 + 0.12, s * 1.06), 0xffd98a, 0xfff4c9));
    }
    k.add(part(new THREE.TorusGeometry(0.62, 0.08, 6, 18).rotateY(Math.PI / 2).translate(2.12, y0, 0), 0xc79a4a, 0xf0cc7a)).light(part(new THREE.SphereGeometry(0.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2).translate(2.12, y0, 0), 0x9fe8f0, 0xe8ffff));
    // Kufen, Ruder, Scheinwerfer, Greifarm
    k.add([-0.75, 0.75].map((z) => join(part(tube([[-1.7, 0.25, z], [-1.4, 0.06, z], [1.5, 0.06, z], [1.8, 0.25, z]], 0.075, 0.075, 6), 0x5f6d70), [-0.9, 0.9].map((x) => part(tube([[x, 0.06, z], [x, 0.6, z * 0.8]], 0.05, 0.05, 5), 0x5f6d70)))), part(box(0.6, 1.5, 0.07, -2.15, y0 - 0.75, 0), 0xb8453a, 0xe0665a), part(box(0.6, 0.07, 1.6, -2.15, y0 - 0.03, 0), 0xb8453a), [-0.4, 0.4].map((z) => part(new THREE.CylinderGeometry(0.15, 0.09, 0.22, 9).rotateZ(-Math.PI / 2).translate(1.75, y0 + 0.92, z), 0x5f6d70)), part(tube([[1.6, y0 - 0.6, 0.5], [2.3, y0 - 0.75, 0.75], [2.75, 0.45, 0.6]], 0.06, 0.045, 6), 0x7f8b8d), [-1, 1].map((s) => part(tube([[2.75, 0.45, 0.6], [2.9, 0.32, 0.6 + s * 0.13], [2.95, 0.15, 0.6 + s * 0.04]], 0.035, 0.02, 4), 0x5f6d70)));
    k.light([-0.4, 0.4].map((z) => part(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 9).rotateZ(-Math.PI / 2).translate(1.87, y0 + 0.92, z), 0xfff4c9)));
    k.add([[-1.6, 1.4, 0xe0566f, 0xffc0c4], [1.2, 1.5, 0x7a5ad0, 0xd9c4ff]].map(([x, z, a, b]) => [0, 1, 2, 3].map((i) => part(tube([[x, -0.1, z], [x + Math.cos(i * 1.7) * 0.28, 0.4, z + Math.sin(i * 1.7) * 0.28], [x + Math.cos(i * 1.7) * 0.36, 0.75, z + Math.sin(i * 1.7) * 0.36]], 0.08, 0.05, 5), a, b))).flat());
    k.smoke.push([0.05, y0 + 2.5, 0]);
    return done(k, 3.1, { spin: { at: [-2.62, y0, 0], speed: 0.35, axis: 'x', geo: join(part(blob(0.13, 0, 0, 0, 1, 0), 0xc79a4a), [0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(0.05, 0.55, 0.22).rotateY(0.6).translate(0, 0.35, 0).rotateX((i * Math.PI) / 2), 0xc79a4a, 0xf0cc7a))) } });
  },
} satisfies Record<string, () => Landmark>;
