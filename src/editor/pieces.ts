// Fertige Streckenstücke: hängen sich in Fahrtrichtung ans Ende der Bahn.
import type { Vec3 } from '../course/types';
import { LIMITS, type EdHole, type EdSegment } from './format';

/** Nächster Punkt, von Ende der Bahn aus gesehen: Meter vorwärts, Meter nach rechts, Höhe; dazu der Abschnitt bis dorthin */
type Step = [fwd: number, right: number, up: number, seg?: Partial<EdSegment>];

/** Bogen ab (fwd, right) mit Blick in Richtung `from` Grad (rechts herum positiv), danach ein kurzes gerades Stück */
function arc(start: [number, number], from: number, deg: number, r: number, height: (k: number) => number, seg?: Partial<EdSegment>, out = 2): Step[] {
  const rad = Math.PI / 180;
  const sg = Math.sign(deg);
  const n = Math.ceil(Math.abs(deg) / 24);
  // Mittelpunkt liegt rechts bzw. links der Fahrtrichtung
  const cf = start[0] - Math.sin(from * rad) * r * sg;
  const cr = start[1] + Math.cos(from * rad) * r * sg;
  const steps: Step[] = [];
  let a = 0;
  for (let i = 1; i <= n; i++) {
    a = (from + (deg * i) / n) * rad;
    steps.push([cf + Math.sin(a) * r * sg, cr - Math.cos(a) * r * sg, height(i / n), seg]);
  }
  const [f, s] = steps[steps.length - 1];
  if (out > 0) steps.push([f + Math.cos(a) * out, s + Math.sin(a) * out, height(1), seg]);
  return steps;
}

const flat = () => 0;
const end = (s: Step[]): [number, number] => [s[s.length - 1][0], s[s.length - 1][1]];

function sCurve(r: number): Step[] {
  const a = arc([2, 0], 0, -60, r, flat, undefined, 0);
  const b = arc(end(a), -60, 120, r, flat, undefined, 0);
  const c = arc(end(b), 60, -60, r, flat, undefined, 0);
  // endet auf einem ganzen Meter, damit das Raster weiter passt
  return [[2, 0, 0], ...a, ...b, ...c, [Math.ceil(end(c)[0] + 1.5), 0, 0]];
}

/** Linksschleife, die ansteigt und als Brücke über den eigenen Anfang führt */
function loop(r: number, width: number): Step[] {
  const H = 2.6;
  const bridge = { bridge: true };
  const turn = arc([r * 2, 0], 0, -270, r, (k) => H * k, undefined, 0);
  const [f, s] = end(turn);
  // rechts wieder heraus, quer über den Anfang
  const half = width / 2 + 0.8;
  return [
    [r, 0, 0],
    [r * 2, 0, 0],
    ...turn.map((t, i): Step => (i > turn.length * 0.6 ? [t[0], t[1], t[2], bridge] : t)),
    [f, Math.max(s + 1.5, -half), H, bridge],
    [f, half, H, bridge],
    [f, Math.ceil(half + 2), H],
  ];
}

export const PIECES: { id: string; name: string; steps: (width: number) => Step[] }[] = [
  { id: 'straight', name: 'Gerade', steps: () => [[8, 0, 0]] },
  { id: 'left', name: 'Linkskurve', steps: (w) => [[2, 0, 0], ...arc([2, 0], 0, -90, radius(w), flat)] },
  { id: 'right', name: 'Rechtskurve', steps: (w) => [[2, 0, 0], ...arc([2, 0], 0, 90, radius(w), flat)] },
  { id: 's', name: 'S-Kurve', steps: (w) => sCurve(radius(w)) },
  {
    id: 'jump',
    name: 'Sprung',
    // Stützpunkte vor und nach der Kante halten Rampe und Landung eben
    steps: () => {
      const gap = { kind: 'gap' as const };
      return [[2, 0, 0], [4.3, 0, 0.6], [5.5, 0, 0.9], [6.3, 0, 1.1, gap], [7.9, 0, 0.2, gap], [8.7, 0, 0.2, gap], [10.2, 0, 0.2], [15, 0, 0]];
    },
  },
  { id: 'pipe', name: 'Halfpipe', steps: () => [[4, 0, 0], [9, 0, 0, { kind: 'pipe' }], [14, 0, 0, { kind: 'pipe' }], [18, 0, 0]] },
  { id: 'hill', name: 'Hügel', steps: () => [[2, 0, 0], [5, 0, 0.8], [7, 0, 1.1], [9, 0, 0.8], [12, 0, 0], [14, 0, 0]] },
  { id: 'loop', name: 'Brücke', steps: (w) => loop(radius(w) + 1, w) },
];

const radius = (width: number) => Math.max(4, Math.ceil(width / 2 + 2));

/** Stück anhängen. Gibt eine Meldung zurück, wenn es nicht passt (dann bleibt die Bahn unverändert). */
export function appendPiece(h: EdHole, id: string): string | null {
  const piece = PIECES.find((p) => p.id === id);
  if (!piece) return null;
  const last = h.points[h.points.length - 1];
  const prev = h.points[h.points.length - 2];
  let dir = Math.atan2(last[2] - prev[2], last[0] - prev[0]);
  // Rundungsfehler nicht von Stück zu Stück mitschleppen
  const snapped = Math.round(dir / (Math.PI / 4)) * (Math.PI / 4);
  if (Math.abs(dir - snapped) < 0.05) dir = snapped;
  const [fx, fz] = [Math.cos(dir), Math.sin(dir)];
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const steps = piece.steps(h.width);
  const points = steps.map(([f, s, up]): Vec3 => [r2(last[0] + fx * f - fz * s), r2(last[1] + up), r2(last[2] + fz * f + fx * s)]);
  if (h.points.length + points.length > LIMITS.points) return `Maximal ${LIMITS.points} Punkte pro Bahn`;
  if (points.some((p) => p[1] > LIMITS.maxY)) return 'Zu hoch für dieses Stück';
  if (points.some((p) => Math.abs(p[0]) > LIMITS.xz || Math.abs(p[2]) > LIMITS.xz)) return 'Kein Platz mehr in dieser Richtung';
  const walls = h.segments[h.segments.length - 1].walls;
  h.points.push(...points);
  h.segments.push(...steps.map(([, , , seg]): EdSegment => ({ kind: 'flat', walls, surface: 'grass', ...seg })));
  return null;
}
