import * as THREE from 'three';

// Ball-Skins: schlichte Muster im Golf-Stil, alle in der Farbe des Spielers.
// Jeder Skin ist eine Textur (Kugel-Abwicklung 256×128) plus Materialwerte.

export type SkinId = 'classic' | 'range' | 'twotone' | 'seam' | 'dots' | 'pearl' | 'metal';

export interface SkinDef {
  id: SkinId;
  name: string;
  /** Farbtextur zeichnen; null = einfarbig in Spielerfarbe */
  paint: ((g: CanvasRenderingContext2D, color: string) => void) | null;
  roughness: number;
  metalness: number;
  clearcoat: number;
  iridescence?: number;
}

const W = 256;
const H = 128;
const WHITE = '#f7f6f1';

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
];

export const DEFAULT_SKIN: SkinId = 'classic';

export function getSkin(id: string | undefined | null): SkinDef {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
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

function paintCanvas(skin: SkinDef, color: string, w = W, h = H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.scale(w / W, h / H);
  if (skin.paint) skin.paint(g, color);
  else {
    g.fillStyle = color;
    g.fillRect(0, 0, W, H);
  }
  return c;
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
    const tex = new THREE.CanvasTexture(paintCanvas(skin, color));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    mat.map = tex;
    mat.color.set('#ffffff');
  } else mat.color.set(color);
  return mat;
}

/** Kleines Vorschaubild (Kreis mit Schattierung) für die Auswahl im Menü */
export function skinPreview(skinId: SkinId, color: string, size = 64): string {
  const skin = getSkin(skinId);
  const src = paintCanvas(skin, color);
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
    const sy = (lat / Math.PI) * H;
    g.drawImage(src, W * 0.25, sy, W * 0.5, 1, r - half, y, half * 2, 1);
  }
  // Licht und Schatten
  const shade = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
  if (skin.id === 'metal') {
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
