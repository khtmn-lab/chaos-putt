// Bahn-Definitionen. Einheiten ≈ Meter, Boden-Oberkante liegt bei y = 0.

export type Vec3 = [number, number, number];

export interface BoxDef {
  pos: Vec3;
  size: Vec3;
  rot?: Vec3; // Euler-Winkel in Radiant
  kind: 'floor' | 'wall';
}

export interface CylinderDef {
  pos: Vec3;
  radius: number;
  height: number;
}

export interface SpinnerDef {
  pos: Vec3;
  length: number;
  speed: number; // rad/s
}

export interface HoleDef {
  name: string;
  par: number;
  start: Vec3;
  cup: Vec3;
  boxes: BoxDef[];
  bumpers: CylinderDef[];
  spinners: SpinnerDef[];
}

const FLOOR_T = 0.5;
const WALL_T = 0.2;

/** Rechteckiger Boden zwischen x1..x2 / z1..z2, Oberkante auf Höhe y. */
function floor(x1: number, z1: number, x2: number, z2: number, y = 0): BoxDef {
  const w = Math.abs(x2 - x1);
  const d = Math.abs(z2 - z1);
  return { kind: 'floor', pos: [(x1 + x2) / 2, y - FLOOR_T / 2, (z1 + z2) / 2], size: [w, FLOOR_T, d] };
}

/** Wände entlang eines geschlossenen Umrisses (Punkte in x/z). */
function walls(points: [number, number][], height = 0.4, base = 0): BoxDef[] {
  const out: BoxDef[] = [];
  for (let i = 0; i < points.length; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[(i + 1) % points.length];
    const len = Math.hypot(bx - ax, bz - az) + WALL_T;
    const ang = Math.atan2(bx - ax, bz - az);
    out.push({
      kind: 'wall',
      pos: [(ax + bx) / 2, base + height / 2, (az + bz) / 2],
      size: [WALL_T, height, len],
      rot: [0, ang, 0],
    });
  }
  return out;
}

/** Einzelne Wand von (ax, az) nach (bx, bz). */
function wall(ax: number, az: number, bx: number, bz: number, height = 0.4, base = 0): BoxDef {
  return walls([[ax, az], [bx, bz]], height, base)[0];
}

/** Rampe in z-Richtung von (z1, y1) nach (z2, y2), Breite x1..x2. */
function ramp(x1: number, x2: number, z1: number, y1: number, z2: number, y2: number): BoxDef {
  const dz = z2 - z1;
  const dy = y2 - y1;
  const len = Math.hypot(dz, dy);
  const angle = Math.atan2(dy, -dz); // Kippung um die x-Achse
  const cy = (y1 + y2) / 2 - (FLOOR_T / 2) * Math.cos(angle);
  return {
    kind: 'floor',
    pos: [(x1 + x2) / 2, cy, (z1 + z2) / 2],
    size: [Math.abs(x2 - x1), FLOOR_T, len],
    rot: [angle, 0, 0],
  };
}

export const COURSE: HoleDef[] = [
  {
    name: 'Aufwärmen',
    par: 2,
    start: [0, 0, 5],
    cup: [0, 0, -5],
    boxes: [floor(-1.5, -6.5, 1.5, 6.5), ...walls([[-1.5, 6.5], [1.5, 6.5], [1.5, -6.5], [-1.5, -6.5]])],
    bumpers: [],
    spinners: [],
  },
  {
    name: 'Um die Ecke',
    par: 3,
    start: [0, 0, 4.5],
    cup: [7.5, 0, -4.5],
    boxes: [
      floor(-1.5, -6, 1.5, 6),
      floor(1.5, -6, 9, -3),
      ...walls([[-1.5, 6], [1.5, 6], [1.5, -3], [9, -3], [9, -6], [-1.5, -6]]),
    ],
    bumpers: [{ pos: [1.5, 0, -4.5], radius: 0.35, height: 0.4 }],
    spinners: [],
  },
  {
    name: 'Die Mühle',
    par: 3,
    start: [0, 0, 8],
    cup: [0, 0, -8],
    boxes: [floor(-1.5, -9.5, 1.5, 9.5), ...walls([[-1.5, 9.5], [1.5, 9.5], [1.5, -9.5], [-1.5, -9.5]])],
    bumpers: [],
    spinners: [
      { pos: [0, 0, 0], length: 2.7, speed: 1.4 },
      { pos: [0, 0, -4.5], length: 2.7, speed: -2.0 },
    ],
  },
  {
    name: 'Bergauf',
    par: 3,
    start: [0, 0, 6.5],
    cup: [0, 0.9, -7.5],
    boxes: [
      floor(-1.75, 0, 1.75, 8),
      ramp(-1.75, 1.75, 0, 0, -3, 0.9),
      floor(-1.75, -9, 1.75, -3, 0.9),
      // niedrige Wände unten, hohe Seitenwände an der Rampe, normale Wände oben
      ...walls([[-1.75, 0], [-1.75, 8], [1.75, 8], [1.75, 0]], 0.4).slice(0, 3),
      wall(-1.75, 0, -1.75, -3, 1.3),
      wall(1.75, 0, 1.75, -3, 1.3),
      ...walls([[1.75, -3], [1.75, -9], [-1.75, -9], [-1.75, -3]], 0.4, 0.9).slice(0, 3),
    ],
    bumpers: [],
    spinners: [],
  },
  {
    name: 'Flipper',
    par: 3,
    start: [0, 0, 5],
    cup: [0, 0, -4.8],
    boxes: [floor(-4, -6, 4, 6), ...walls([[-4, 6], [4, 6], [4, -6], [-4, -6]])],
    bumpers: [
      { pos: [0, 0, 1.5], radius: 0.45, height: 0.4 },
      { pos: [-1.6, 0, -0.5], radius: 0.45, height: 0.4 },
      { pos: [1.6, 0, -0.5], radius: 0.45, height: 0.4 },
      { pos: [0, 0, -2.6], radius: 0.45, height: 0.4 },
      { pos: [-2.6, 0, -3.5], radius: 0.35, height: 0.4 },
      { pos: [2.6, 0, -3.5], radius: 0.35, height: 0.4 },
    ],
    spinners: [],
  },
];
