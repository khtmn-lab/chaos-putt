// Selbst gestalteter Ball: Muster, zweite Farbe und bis zu drei Zeichen. Alles steckt in der Design-Kennung
// (own:<muster>:<farbe>:<zeichen>), dadurch kommt es ohne neue Nachricht bei den Mitspielern an.
import type { SkinDef } from './skins';

export type OwnId = `own:${string}`;

export interface OwnBall {
  pattern: string;
  /** Zweite Farbe als #rrggbb; die erste ist immer die Spielerfarbe */
  color: string;
  text: string;
}

const W = 256;
const H = 128;
type Ctx = CanvasRenderingContext2D;

function star(g: Ctx, x: number, y: number, r: number, squash: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * k * squash, y + Math.sin(a) * k);
  }
  g.fill();
}

/** Zeichnet mit fillStyle = zweite Farbe auf die Spielerfarbe */
export const PATTERNS: { id: string; name: string; paint: (g: Ctx) => void }[] = [
  { id: 'half', name: 'Halb', paint: (g) => g.fillRect(0, H / 2, W, H / 2) },
  { id: 'band', name: 'Band', paint: (g) => g.fillRect(0, H * 0.34, W, H * 0.32) },
  { id: 'rings', name: 'Ringe', paint: (g) => [0.12, 0.44, 0.76].forEach((y) => g.fillRect(0, H * y, W, H * 0.13)) },
  { id: 'stripes', name: 'Streifen', paint: (g) => { for (let i = 0; i < 6; i++) g.fillRect((i * W) / 6, 0, W / 12, H); } },
  {
    id: 'check', name: 'Karo',
    paint: (g) => { for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) g.fillRect(((c * 2 + (r % 2)) * W) / 16, (r * H) / 8, W / 16, H / 8); },
  },
  {
    id: 'zigzag', name: 'Zickzack',
    paint: (g) => {
      for (const y of [0.3, 0.7]) {
        g.beginPath();
        for (let i = 0; i <= 16; i++) g.lineTo((i * W) / 16, H * (y + (i % 2 ? 0.09 : -0.09)) - 8);
        for (let i = 16; i >= 0; i--) g.lineTo((i * W) / 16, H * (y + (i % 2 ? 0.09 : -0.09)) + 8);
        g.fill();
      }
    },
  },
  {
    id: 'swirl', name: 'Wirbel',
    paint: (g) => {
      for (let i = -3; i < 4; i++) {
        g.beginPath();
        g.moveTo((i * W) / 4, 0);
        g.lineTo((i * W) / 4 + W / 8, 0);
        g.lineTo((i * W) / 4 + W / 8 + W * 0.75, H);
        g.lineTo((i * W) / 4 + W * 0.75, H);
        g.fill();
      }
    },
  },
  {
    id: 'stars', name: 'Sterne',
    paint: (g) => {
      for (const [y, count] of [[0.2, 5], [0.5, 7], [0.8, 5]])
        for (let i = 0; i < count; i++) star(g, ((i + (y === 0.5 ? 0.5 : 0.25)) / count) * W, y * H, 11, 1 / Math.sin(y * Math.PI));
    },
  },
];

const FORMAT = /^own:([a-z]{1,12}):([0-9a-f]{6}):([A-Z0-9]{0,3})$/;

export const DEFAULT_OWN: OwnBall = { pattern: 'stripes', color: '#ffffff', text: '' };
export const isOwn = (id: string | null | undefined): id is OwnId => !!id && FORMAT.test(id);
export const cleanLetters = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);

export const ownId = (o: OwnBall): OwnId => `own:${o.pattern}:${o.color.slice(1)}:${cleanLetters(o.text)}`;

export function parseOwn(id: string | null | undefined): OwnBall | null {
  const m = FORMAT.exec(id ?? '');
  return m && { pattern: m[1], color: `#${m[2]}`, text: m[3] };
}

/** Dunkle oder helle Schrift, je nachdem was man auf der Farbe besser liest */
function ink(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.21 * r + 0.72 * g + 0.07 * b > 0.3 ? '#17231c' : '#ffffff';
}

export function ownSkin(id: OwnId): SkinDef | null {
  const o = parseOwn(id);
  if (!o) return null;
  const pattern = PATTERNS.find((p) => p.id === o.pattern) ?? PATTERNS[0];
  return {
    id,
    name: 'Eigener',
    paint: (g, main) => {
      g.fillStyle = main;
      g.fillRect(0, 0, W, H);
      g.fillStyle = o.color;
      pattern.paint(g);
      if (!o.text) return;
      // Zeichen auf einem runden Feld, vorne und hinten (über die Naht hinweg)
      for (const x of [0, W / 2, W]) {
        g.fillStyle = main;
        g.beginPath();
        g.arc(x, H / 2, 31, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = o.color;
        g.beginPath();
        g.arc(x, H / 2, 27, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = ink(o.color);
        g.font = `700 ${[0, 40, 32, 24][o.text.length]}px Fredoka, Nunito, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(o.text, x, H / 2 + 2);
      }
    },
    roughness: 0.4,
    metalness: 0,
    clearcoat: 0.8,
  };
}
