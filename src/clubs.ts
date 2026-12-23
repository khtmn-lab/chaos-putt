// Schläger zum Aussuchen: Farben und Form des Kopfs. Neuer Schläger = Eintrag in CLUBS (id nie ändern, sie wird gespeichert).
export type ClubHead = 'blade' | 'mallet' | 'hammer';

export interface ClubDef {
  id: string;
  name: string;
  head: ClubHead;
  /** Kopf, Schaft, Griff, Zierstreifen */
  colors: [head: number, shaft: number, grip: number, trim: number];
  metal: number;
  rough: number;
  /** leuchtet ein wenig von selbst */
  glow?: number;
  /** durchsichtiger Kopf (Eis) */
  opacity?: number;
}

export const CLUBS: ClubDef[] = [
  { id: 'steel', name: 'Stahl', head: 'blade', colors: [0xd5dbdf, 0xd5dbdf, 0x22352b, 0xd9b566], metal: 0.35, rough: 0.3 },
  { id: 'wood', name: 'Holz', head: 'mallet', colors: [0x8a4f2a, 0xc99a63, 0x3d2616, 0xe9d3a4], metal: 0, rough: 0.55 },
  { id: 'brass', name: 'Messing', head: 'blade', colors: [0xe0b04a, 0xe8c677, 0x5a1f24, 0xffffff], metal: 0.55, rough: 0.25 },
  { id: 'ice', name: 'Eis', head: 'hammer', colors: [0xa9e4fb, 0xe4f7ff, 0x2f6f9c, 0xffffff], metal: 0.1, rough: 0.08, glow: 0.18, opacity: 0.8 },
  { id: 'lava', name: 'Lava', head: 'hammer', colors: [0xff6a24, 0x3b2f36, 0x1c1719, 0xffd05a], metal: 0.1, rough: 0.5, glow: 0.55 },
  { id: 'blossom', name: 'Kirschblüte', head: 'mallet', colors: [0xf59dbb, 0xfff1f5, 0xa8323a, 0xffffff], metal: 0.05, rough: 0.35 },
];

export const clubOf = (id: string | undefined | null): ClubDef => CLUBS.find((c) => c.id === id) ?? CLUBS[0];

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Kleines Bild für die Auswahl */
export function clubImage(def: ClubDef): string {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 68;
  const g = c.getContext('2d')!;
  g.scale(2, 2);
  const [head, shaft, grip, trim] = def.colors.map(hex);
  g.lineCap = 'round';
  const line = (x1: number, y1: number, x2: number, y2: number, w: number, color: string) => {
    g.lineWidth = w;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  line(30, 25, 50, 3, 2, shaft);
  line(42, 12, 50, 3, 4, grip);
  g.fillStyle = head;
  g.beginPath();
  if (def.head === 'mallet') g.ellipse(26, 27, 14, 6, 0, Math.PI, 0);
  else if (def.head === 'hammer') g.roundRect(13, 19, 25, 11, 3);
  else g.roundRect(10, 23, 30, 7, 2.5);
  if (def.head === 'mallet') g.roundRect(12, 26, 28, 4, 1.5);
  g.fill();
  g.fillStyle = trim;
  g.fillRect(24, def.head === 'hammer' ? 19 : 23, 3, 3);
  return c.toDataURL();
}
