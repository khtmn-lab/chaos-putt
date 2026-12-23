// Welliges Grün: ein Platz mit Hügeln und Mulden. Aus der Beschreibung wird ein Höhenraster,
// rund ums Loch bleibt eine kleine ebene Platte, in der das echte Loch ausgespart ist.
import { smoothstep } from 'three/src/math/MathUtils.js';
import type { MoundPiece } from './types';

/** Hügel (high > 0) oder Mulde (high < 0): Mitte in Metern ab Eingang und nach rechts, r = Radius bis zum Fuß */
export interface Hill {
  at: number;
  side: number;
  r: number;
  high: number;
  /** Länge quer zur Fahrt im Verhältnis zu r, z.B. 3 = Welle über die ganze Breite */
  wide?: number;
}

/** Halbe Kantenlänge der ebenen Platte ums Loch */
export const CUP_PLATE = 0.45;
/** Bis hier ist es eben, ab dem zweiten Wert gelten die Hügel ganz */
const FLAT = [0.66, 1.5] as const;
/** Am Rand läuft alles auf die Höhe der Bahn aus, damit Banden und Eingang passen */
const EDGE = 0.9;
const STEP = 0.24;

export interface Area {
  /** Tiefe ab Eingang, Seiten links und rechts */
  d: number;
  s1: number;
  s2: number;
}

const bump = (k: number) => (k >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * k));

/** Höhe über der Bahn. cup = Lage des Lochs (null = Platz ohne Loch), crown = Höhe der Platte ums Loch */
export function hillHeight(hills: Hill[], area: Area, cup: [at: number, side: number] | null, crown: number) {
  return (at: number, side: number) => {
    let y = 0;
    for (const h of hills) y += h.high * bump(Math.hypot((at - h.at) / h.r, (side - h.side) / (h.r * (h.wide ?? 1))));
    if (cup) y = crown + (y - crown) * smoothstep(Math.hypot(at - cup[0], side - cup[1]), ...FLAT);
    return y * smoothstep(Math.min(at, area.d - at, side - area.s1, area.s2 - side), 0, EDGE);
  };
}

/** Rasterlinien von a bis b, die genau durch die Kanten der Lochplatte gehen */
function lines(a: number, b: number, cup: number | undefined): number[] {
  const out: number[] = [];
  const stops = cup === undefined ? [a, b] : [a, cup - CUP_PLATE, cup + CUP_PLATE, b];
  for (let i = 0; i < stops.length - 1; i++) {
    const n = Math.max(1, Math.ceil((stops[i + 1] - stops[i]) / STEP));
    for (let k = 0; k < n; k++) out.push(stops[i] + ((stops[i + 1] - stops[i]) * k) / n);
  }
  return [...out, b];
}

/** place rechnet Meter ab Eingang / nach rechts in Weltkoordinaten um */
export function mound(height: (at: number, side: number) => number, area: Area, cup: [number, number] | null, y: number, place: (at: number, side: number) => [number, number]): MoundPiece {
  const ats = lines(0, area.d, cup?.[0]);
  const sides = lines(area.s1, area.s2, cup?.[1]);
  const positions: number[] = [];
  const heights: number[] = [];
  const pattern: number[] = [];
  for (const at of ats)
    for (const side of sides) {
      const [x, z] = place(at, side);
      const h = height(at, side);
      positions.push(x, y + h, z);
      // an der Lochplatte im Farbton des Belags, sonst sähe man ihre Kanten
      heights.push(cup ? h * smoothstep(Math.hypot(at - cup[0], side - cup[1]), CUP_PLATE * 1.45, 1.7) : h);
      pattern.push(side, 0, at);
    }
  const indices: number[] = [];
  const n = sides.length;
  const mid = (list: number[], i: number) => (list[i] + list[i + 1]) / 2;
  for (let i = 0; i < ats.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      if (cup && Math.abs(mid(ats, i) - cup[0]) < CUP_PLATE && Math.abs(mid(sides, j) - cup[1]) < CUP_PLATE) continue;
      const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  return { type: 'mound', y, positions, heights, pattern, indices, row: (n - 1) * 2 };
}
