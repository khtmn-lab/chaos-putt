import * as THREE from 'three';
import { isOwn, ownSkin, type OwnId } from './own-ball';

// Ball-Skins: schlichte Muster im Golf-Stil, alle in der Farbe des Spielers.
// Jeder Skin ist eine Textur (Kugel-Abwicklung 256×128) plus Materialwerte.
// Welche Skins erst freigespielt werden müssen, steht in medals.ts.

export type SkinId =
  | 'classic' | 'range' | 'twotone' | 'seam' | 'dots' | 'pearl' | 'metal'
  | 'ladybug' | 'leaves' | 'snow' | 'beach' | 'canyon' | 'blossom' | 'stars' | 'lava' | 'clownfish'
  | 'silver' | 'gold' | 'champion'
  | OwnId;

export interface SkinDef {
  id: SkinId;
  name: string;
  /** Farbtextur zeichnen; null = einfarbig in Spielerfarbe */
  paint: ((g: CanvasRenderingContext2D, color: string) => void) | null;
  /** Leuchtende Teile auf schwarzem Grund, gleiche Abwicklung */
  glow?: (g: CanvasRenderingContext2D, color: string) => void;
  roughness: number;
  metalness: number;
  clearcoat: number;
  iridescence?: number;
}

const W = 256;
const H = 128;
const WHITE = '#f7f6f1';

type Ctx = CanvasRenderingContext2D;

function fill(g: Ctx, color: string) {
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
}

/** Motiv auf die Kugel setzen: gegen die Verzerrung zu den Polen gestreckt und über die Naht hinweg */
function stamp(g: Ctx, x: number, y: number, size: number, turn: number, draw: () => void) {
  const stretch = 1 / Math.max(0.25, Math.sin((y / H) * Math.PI));
  for (const dx of [-W, 0, W]) {
    g.save();
    g.translate(x + dx, y);
    g.scale(size * stretch, size);
    g.rotate(turn);
    draw();
    g.restore();
  }
}

/** Gleichmäßig verteilte Punkte auf der Kugel: [x, y, laufende Nummer] */
function spots(count: number): [number, number, number][] {
  return Array.from({ length: count }, (_, i) => [
    ((i * 0.618034) % 1) * W,
    (Math.acos(1 - (2 * (i + 0.5)) / count) / Math.PI) * H,
    i,
  ]);
}

/** Waagerechtes Band mit welligem Rand; ganze Wellenzahl, damit die Naht passt */
function wavyBand(g: Ctx, color: string, y: number, height: number, amp: number, waves: number, phase = 0) {
  const edge = (x: number) => Math.sin((x / W) * Math.PI * 2 * waves + phase) * amp;
  g.fillStyle = color;
  g.beginPath();
  for (let x = 0; x <= W; x += 4) g.lineTo(x, y - height / 2 + edge(x));
  for (let x = W; x >= 0; x -= 4) g.lineTo(x, y + height / 2 + edge(x + 9));
  g.fill();
}

function star(g: Ctx) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.42 : 1;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}

function paintStars(g: Ctx, c: string) {
  for (const [x, y, i] of spots(34)) {
    g.fillStyle = i % 3 ? c : '#fff6cf';
    stamp(g, x, y, i % 3 === 0 ? 3 : i % 2 ? 7.5 : 5, i, () => star(g));
  }
}

/** Risse in der Lavakruste: Kanten eines unregelmäßigen Netzes */
function paintCracks(g: Ctx, c: string) {
  const rows = 5;
  const cols = 8;
  const node = (r: number, k: number): [number, number] => {
    const n = ((k % cols) + cols) % cols;
    const j = Math.sin(r * 12.9 + n * 78.2) * 43758.5;
    const f = j - Math.floor(j);
    return [(k + (r % 2) * 0.5 + (f - 0.5) * 0.55) * (W / cols), ((r + 0.5 + (((f * 7) % 1) - 0.5) * 0.6) / rows) * H];
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [width, color] of [[8, c], [3, '#fff3d0']] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.globalAlpha = width > 5 ? 1 : 0.75;
    g.beginPath();
    for (let r = 0; r < rows; r++)
      for (let k = -1; k <= cols; k++) {
        const a = node(r, k);
        if ((r + k + cols) % 3) {
          g.moveTo(...a);
          g.lineTo(...node(r, k + 1));
        }
        if (r + 1 < rows) {
          g.moveTo(...a);
          g.lineTo(...node(r + 1, k));
        }
      }
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** Edelmetall mit Band in Spielerfarbe */
const trophy = (metal: string, edge: string) => (g: Ctx, c: string) => {
  fill(g, metal);
  g.fillStyle = edge;
  g.fillRect(0, H * 0.39, W, H * 0.22);
  g.fillStyle = c;
  g.fillRect(0, H * 0.42, W, H * 0.16);
};

export const SKINS: SkinDef[] = [
  { id: 'classic', name: 'Klassisch', paint: null, roughness: 0.4, metalness: 0, clearcoat: 0.8 },
  {
    id: 'range',
    name: 'Range-Ball',
    // weißer Ball mit breitem Farbband um den Äquator, wie auf der Driving Range
    paint: (g, c) => {
      g.fillStyle = WHITE;
      g.fillRect(0, 0, W, H);
      g.fillStyle = c;
      g.fillRect(0, H * 0.42, W, H * 0.16);
    },
    roughness: 0.45,
    metalness: 0,
    clearcoat: 0.6,
  },
  {
    id: 'twotone',
    name: 'Zweiton',
    // obere Hälfte Farbe, untere weiß
    paint: (g, c) => {
      g.fillStyle = WHITE;
      g.fillRect(0, 0, W, H);
      g.fillStyle = c;
      g.fillRect(0, 0, W, H / 2);
    },
    roughness: 0.4,
    metalness: 0,
    clearcoat: 0.8,
  },
  {
    id: 'seam',
    name: 'Schwung',
    // weiß mit geschwungener Farblinie einmal um den Ball
    paint: (g, c) => {
      g.fillStyle = WHITE;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = c;
      g.lineWidth = 9;
      g.beginPath();
      for (let x = -4; x <= W + 4; x += 2) {
        const y = H / 2 + Math.sin((x / W) * Math.PI * 4) * H * 0.22;
        if (x === -4) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    },
    roughness: 0.45,
    metalness: 0,
    clearcoat: 0.6,
  },
  {
    id: 'dots',
    name: 'Tupfen',
    // weiß mit gleichmäßig verteilten Farbtupfen
    paint: (g, c) => {
      g.fillStyle = WHITE;
      g.fillRect(0, 0, W, H);
      g.fillStyle = c;
      for (let row = 0; row < 5; row++) {
        const lat = ((row + 0.5) / 5) * Math.PI;
        const count = Math.max(2, Math.round(Math.sin(lat) * 8));
        for (let i = 0; i < count; i++) {
          const x = ((i + (row % 2) * 0.5) / count) * W;
          const y = (row + 0.5) * (H / 5);
          const rx = 9 / Math.max(0.35, Math.sin(lat));
          g.beginPath();
          g.ellipse(x, y, rx, 9, 0, 0, Math.PI * 2);
          g.ellipse(x + W, y, rx, 9, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    },
    roughness: 0.45,
    metalness: 0,
    clearcoat: 0.6,
  },
  { id: 'pearl', name: 'Perlmutt', paint: null, roughness: 0.18, metalness: 0.1, clearcoat: 1, iridescence: 1 },
  { id: 'metal', name: 'Metallic', paint: null, roughness: 0.22, metalness: 0.85, clearcoat: 0.5 },
  {
    id: 'ladybug',
    name: 'Käfer',
    paint: (g, c) => {
      fill(g, c);
      g.fillStyle = '#1d1f22';
      // Kopf oben, zwei Flügelnähte von Pol zu Pol
      g.fillRect(0, 0, W, H * 0.2);
      for (const x of [0, W / 2, W]) g.fillRect(x - 2.5, 0, 5, H);
      for (const side of [0, W / 2])
        for (const [x, y, r] of [[30, 48, 9], [64, 40, 7], [98, 48, 9], [46, 78, 10], [82, 78, 10], [64, 106, 8]])
          stamp(g, side + x, y, r, 0, () => {
            g.beginPath();
            g.arc(0, 0, 1, 0, Math.PI * 2);
            g.fill();
          });
      g.fillStyle = WHITE;
      for (const side of [0, W / 2])
        for (const x of [40, 88])
          stamp(g, side + x, 16, 4, 0, () => {
            g.beginPath();
            g.arc(0, 0, 1, 0, Math.PI * 2);
            g.fill();
          });
    },
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
  },
  {
    id: 'leaves',
    name: 'Laub',
    paint: (g, c) => {
      fill(g, '#f3e6cd');
      const tones = [c, '#b5541f', c, '#d99a2b'];
      for (const [x, y, i] of spots(26))
        stamp(g, x, y, 13, i * 2.4, () => {
          g.fillStyle = tones[i % 4];
          g.beginPath();
          g.moveTo(0, -1);
          g.quadraticCurveTo(0.85, -0.1, 0, 0.8);
          g.quadraticCurveTo(-0.85, -0.1, 0, -1);
          g.fill();
          g.strokeStyle = '#5b3115';
          g.lineWidth = 0.1;
          g.beginPath();
          g.moveTo(0, -0.7);
          g.lineTo(0, 1.1);
          g.stroke();
        });
    },
    roughness: 0.55,
    metalness: 0,
    clearcoat: 0.4,
  },
  {
    id: 'snow',
    name: 'Schnee',
    paint: (g, c) => {
      fill(g, c);
      wavyBand(g, c === '#ffffff' ? '#bfe0f3' : '#eef7fc', 0, H * 0.5, 4, 5);
      // auf dem weißen Ball wären weiße Flocken unsichtbar
      g.strokeStyle = c === '#ffffff' ? '#7fbce3' : '#ffffff';
      g.lineCap = 'round';
      for (const [x, y, i] of spots(20)) {
        if (y < H * 0.36) continue;
        stamp(g, x, y, i % 2 ? 13 : 9, i, () => {
          g.lineWidth = 0.17;
          g.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            const at = (r: number, off = 0): [number, number] => [Math.cos(a + off) * r, Math.sin(a + off) * r];
            g.moveTo(0, 0);
            g.lineTo(...at(1));
            g.moveTo(...at(0.85, 0.35));
            g.lineTo(...at(0.55));
            g.lineTo(...at(0.85, -0.35));
          }
          g.stroke();
        });
      }
    },
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
  },
  {
    id: 'beach',
    name: 'Strandball',
    paint: (g, c) => {
      const tones = [c, WHITE, '#ffd45c', WHITE, c, WHITE, '#39b8c9', WHITE];
      tones.forEach((t, i) => {
        g.fillStyle = t;
        g.fillRect((i * W) / 8, 0, W / 8, H);
      });
      g.fillStyle = WHITE;
      g.fillRect(0, 0, W, H * 0.1);
      g.fillRect(0, H * 0.9, W, H * 0.1);
    },
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
  },
  {
    id: 'canyon',
    name: 'Canyon',
    paint: (g, c) => {
      fill(g, '#e2b27a');
      wavyBand(g, '#a9552f', 14, 26, 3, 2);
      wavyBand(g, '#f0d3a2', 36, 9, 4, 3, 1);
      wavyBand(g, c, 60, 24, 4, 2, 2);
      wavyBand(g, '#8c4024', 80, 7, 4, 2, 2.4);
      wavyBand(g, '#c9743f', 98, 14, 3, 3, 4);
      wavyBand(g, '#7b3820', 122, 18, 3, 2, 1);
    },
    roughness: 0.75,
    metalness: 0,
    clearcoat: 0.15,
  },
  {
    id: 'blossom',
    name: 'Blüte',
    paint: (g, c) => {
      fill(g, c);
      for (const [x, y, i] of spots(22))
        stamp(g, x, y, i % 3 ? 12 : 8, i, () => {
          g.fillStyle = i % 2 ? '#fff4f7' : '#ffc4d6';
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2;
            g.beginPath();
            g.ellipse(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.46, 0.34, a, 0, Math.PI * 2);
            g.fill();
          }
          g.fillStyle = '#d8527c';
          g.beginPath();
          g.arc(0, 0, 0.2, 0, Math.PI * 2);
          g.fill();
        });
    },
    roughness: 0.4,
    metalness: 0,
    clearcoat: 0.8,
  },
  {
    id: 'stars',
    name: 'Sterne',
    paint: (g, c) => {
      fill(g, '#1b2148');
      paintStars(g, c);
    },
    glow: paintStars,
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
  },
  {
    id: 'lava',
    name: 'Lava',
    paint: (g, c) => {
      fill(g, '#2b2523');
      paintCracks(g, c);
    },
    glow: paintCracks,
    roughness: 0.8,
    metalness: 0,
    clearcoat: 0.1,
  },
  {
    id: 'clownfish',
    name: 'Clownfisch',
    paint: (g, c) => {
      fill(g, c);
      for (const [y, h] of [[26, 17], [66, 22], [105, 15]]) {
        wavyBand(g, '#1d1f22', y, h + 7, 5, 3, y);
        wavyBand(g, WHITE, y, h, 5, 3, y);
      }
    },
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
  },
  { id: 'silver', name: 'Silber', paint: trophy('#f1f5f8', '#8b979f'), roughness: 0.25, metalness: 0.3, clearcoat: 0.8 },
  { id: 'gold', name: 'Gold', paint: trophy('#ffc93a', '#a8780f'), roughness: 0.25, metalness: 0.3, clearcoat: 0.8 },
  {
    id: 'champion',
    name: 'Champion',
    paint: (g, c) => {
      fill(g, '#17191d');
      g.fillStyle = '#f2bf3a';
      g.fillRect(0, H * 0.3, W, H * 0.4);
      g.fillStyle = c;
      g.fillRect(0, H * 0.33, W, H * 0.34);
      g.fillStyle = '#f2bf3a';
      for (let i = 0; i < 6; i++) stamp(g, ((i + 0.5) / 6) * W, H / 2, 15, 0, () => star(g));
      for (let i = 0; i < 5; i++) for (const y of [H * 0.17, H * 0.83]) stamp(g, ((i + 0.5) / 5) * W, y, 6, 0, () => star(g));
    },
    roughness: 0.22,
    metalness: 0.45,
    clearcoat: 1,
  },
];

export const DEFAULT_SKIN: SkinId = 'classic';

export function getSkin(id: string | undefined | null): SkinDef {
  return (isOwn(id) ? ownSkin(id) : SKINS.find((s) => s.id === id)) ?? SKINS[0];
}

/** Dellen eines Golfballs als Bump-Map (für alle Skins gleich) */
let dimples: THREE.Texture | null = null;
function dimpleTexture() {
  if (dimples) return dimples;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  for (let row = 0; row < 16; row++)
    for (let col = 0; col < 32; col++) {
      const x = col * 8 + (row % 2) * 4 + 4,
        y = row * 8 + 4;
      const grad = g.createRadialGradient(x, y, 0, x, y, 3.6);
      grad.addColorStop(0, '#888');
      grad.addColorStop(1, '#fff');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, 3.6, 0, Math.PI * 2);
      g.fill();
    }
  dimples = new THREE.CanvasTexture(c);
  dimples.wrapS = THREE.RepeatWrapping;
  return dimples;
}

function paintCanvas(paint: SkinDef['paint'], color: string, scale = 1) {
  const c = document.createElement('canvas');
  c.width = W * scale;
  c.height = H * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  if (paint) paint(g, color);
  else fill(g, color);
  return c;
}

function skinTexture(paint: NonNullable<SkinDef['paint']>, color: string) {
  const tex = new THREE.CanvasTexture(paintCanvas(paint, color, 2));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Material für einen Ball mit Skin und Farbe */
export function ballMaterial(color: string, skinId: string | undefined | null, opacity = 1): THREE.MeshPhysicalMaterial {
  const skin = getSkin(skinId);
  const mat = new THREE.MeshPhysicalMaterial({
    roughness: skin.roughness,
    metalness: skin.metalness,
    clearcoat: skin.clearcoat,
    clearcoatRoughness: 0.15,
    bumpMap: dimpleTexture(),
    bumpScale: 0.6,
    transparent: opacity < 1,
    opacity,
  });
  if (skin.iridescence) {
    mat.iridescence = skin.iridescence;
    mat.iridescenceIOR = 1.6;
    mat.sheen = 0.6;
    mat.sheenColor = new THREE.Color('#ffffff');
  }
  if (skin.paint) {
    mat.map = skinTexture(skin.paint, color);
    mat.color.set('#ffffff');
  } else mat.color.set(color);
  if (skin.glow) {
    mat.emissiveMap = skinTexture(skin.glow, color);
    mat.emissive.set('#ffffff');
    mat.emissiveIntensity = 0.7;
  }
  // beim Wechsel des Designs die eigenen Texturen mit freigeben (die Dellen teilen sich alle Bälle)
  mat.addEventListener('dispose', () => {
    mat.map?.dispose();
    mat.emissiveMap?.dispose();
  });
  return mat;
}

/** Kleines Vorschaubild (Kreis mit Schattierung) für die Auswahl im Menü */
export function skinPreview(skinId: SkinId, color: string, size = 64): string {
  const skin = getSkin(skinId);
  const src = paintCanvas(skin.paint, color, 2);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = size / 2;
  g.save();
  g.beginPath();
  g.arc(r, r, r - 1, 0, Math.PI * 2);
  g.clip();
  // vordere Hälfte der Abwicklung grob als Kugel zeichnen: Zeile für Zeile gestaucht
  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5) / size;
    const lat = Math.acos(1 - 2 * ny);
    const half = Math.sin(lat) * r;
    const sy = Math.min(H * 2 - 1, (lat / Math.PI) * H * 2);
    g.drawImage(src, W * 0.5, sy, W, 1, r - half, y, half * 2, 1);
  }
  // Licht und Schatten
  const shade = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
  if (skin.metalness >= 0.3) {
    shade.addColorStop(0, 'rgba(255,255,255,0.75)');
    shade.addColorStop(0.35, 'rgba(255,255,255,0.05)');
    shade.addColorStop(1, 'rgba(0,0,0,0.55)');
  } else {
    shade.addColorStop(0, 'rgba(255,255,255,0.45)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.35)');
  }
  g.fillStyle = shade;
  g.fillRect(0, 0, size, size);
  if (skin.id === 'pearl') {
    const sheen = g.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0, 'rgba(180,220,255,0.35)');
    sheen.addColorStop(0.5, 'rgba(255,200,240,0.2)');
    sheen.addColorStop(1, 'rgba(255,240,180,0.3)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, size, size);
  }
  g.restore();
  return c.toDataURL();
}
