// Untergründe (Eis, Sand) als Belag über ein Stück der Strecke in voller Breite.
import * as THREE from 'three';
import type { BuiltTrack } from './build';
import { design } from './designs';
import { K, profile, type TrackSample } from './track';
import type { SurfaceId } from './types';

const texCache = new Map<string, THREE.Texture>();

function noiseTex(key: string, base: string, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void, wrap = false) {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // wrap: alles 9x versetzt zeichnen, damit die Kachel nahtlos wiederholt
  const offs = wrap ? [-256, 0, 256] : [0];
  for (const ox of offs)
    for (const oy of offs) {
      seed = 7;
      g.save();
      g.translate(ox, oy);
      draw(g, rnd);
      g.restore();
    }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

function terrainTexture(surface: SurfaceId) {
  if (surface === 'sticky')
    return noiseTex('sticky', '#f4a62a', (g, rnd) => {
      // Honig-Schleim: helle Schlieren, Blasen und Fäden
      for (let i = 0; i < 30; i++) {
        g.fillStyle = `rgba(255,${200 + Math.floor(rnd() * 40)},90,${0.25 + rnd() * 0.3})`;
        g.beginPath();
        g.ellipse(rnd() * 256, rnd() * 256, 18 + rnd() * 40, 8 + rnd() * 16, rnd() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 70; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 2 + rnd() * 7;
        g.fillStyle = 'rgba(190,100,10,0.35)';
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255,250,220,0.85)';
        g.beginPath();
        g.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(255,235,170,0.5)';
      g.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        g.beginPath();
        let x = rnd() * 256, y = rnd() * 256;
        g.moveTo(x, y);
        for (let k = 0; k < 4; k++) g.quadraticCurveTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60, (x += (rnd() - 0.5) * 50), (y += (rnd() - 0.5) * 50));
        g.stroke();
      }
    });
  if (surface === 'oil')
    return noiseTex('oil', '#24222e', (g, rnd) => {
      // Dickes, glänzendes Öl: dunkle Lachen, weiche Wellen, ein dezenter kühler Schimmer und Tropfen
      for (let i = 0; i < 18; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 30 + rnd() * 50;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(12,11,18,0.75)');
        grad.addColorStop(1, 'rgba(12,11,18,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // dezenter kühler Glanz, großflächig und weich
      for (let i = 0; i < 6; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 40 + rnd() * 40;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(110,125,190,0.14)');
        grad.addColorStop(1, 'rgba(110,125,190,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        let x = rnd() * 256, y = rnd() * 256;
        g.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.08})`;
        g.lineWidth = 2 + rnd() * 5;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 15 + rnd() * 20, y + (rnd() - 0.5) * 14, (x += 30 + rnd() * 30), (y += (rnd() - 0.5) * 10));
        g.stroke();
      }
      for (let i = 0; i < 40; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 1.5 + rnd() * 4;
        g.fillStyle = 'rgba(8,8,12,0.8)';
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.beginPath();
        g.arc(x - r * 0.3, y - r * 0.35, r * 0.28, 0, Math.PI * 2);
        g.fill();
      }
    }, true);
  if (surface === 'grass')
    return noiseTex('tanks', '#5f9e57', (g, rnd) => {
      // Übungsplatz: Wiese mit Kettenspuren und kleinen Kratern
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(130,190,100,0.5)' : 'rgba(60,110,55,0.45)';
        g.fillRect(rnd() * 256, rnd() * 256, 2, 4);
      }
      g.strokeStyle = 'rgba(70,60,40,0.35)';
      g.lineWidth = 7;
      g.setLineDash([5, 4]);
      for (let i = 0; i < 4; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 40 + rnd() * 70;
        for (const o of [-9, 9]) {
          g.beginPath();
          g.arc(x, y, r + o, rnd() * 6, rnd() * 6 + 2);
          g.stroke();
        }
      }
      g.setLineDash([]);
      for (let i = 0; i < 6; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 6 + rnd() * 8;
        const grad = g.createRadialGradient(x, y, 0, x, y, r * 1.6);
        grad.addColorStop(0, 'rgba(60,45,30,0.8)');
        grad.addColorStop(0.6, 'rgba(110,85,55,0.5)');
        grad.addColorStop(1, 'rgba(110,85,55,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(x, y, r * 1.6, 0, Math.PI * 2);
        g.fill();
      }
    });
  if (surface === 'sand')
    return noiseTex('sand', '#e9cf8a', (g, rnd) => {
      // Rippel und Körner
      g.strokeStyle = 'rgba(180,140,70,0.35)';
      g.lineWidth = 3;
      for (let y = 8; y < 256; y += 22) {
        g.beginPath();
        for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin((x / 256) * Math.PI * 4 + y) * 4);
        g.stroke();
      }
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(255,240,200,0.6)' : 'rgba(160,120,60,0.45)';
        g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
      }
    });
  return noiseTex('ice', '#bfeaff', (g, rnd) => {
    // Schimmer und Risse
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,255,255,${0.08 + rnd() * 0.15})`;
      g.beginPath();
      g.ellipse(rnd() * 256, rnd() * 256, 20 + rnd() * 40, 6 + rnd() * 10, rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      let x = rnd() * 256, y = rnd() * 256;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (rnd() - 0.5) * 50;
        y += (rnd() - 0.5) * 50;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
}

/** Belag über das Streckenstück von d0 bis d1 (Meter entlang der Strecke), volle Breite */
export function patchOverlay(track: BuiltTrack, d0: number, d1: number, surface: SurfaceId, opacity = 1, texture?: THREE.Texture): THREE.Mesh {
  const { samples, piece } = track;
  let from = samples.findIndex((s) => s.dist >= d0);
  if (from < 0) from = samples.length - 2;
  let to = from;
  while (to < samples.length - 1 && samples[to].dist < d1) to++;
  if (to <= from) to = Math.min(samples.length - 1, from + 1);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = from; i <= to; i++) {
    const s = samples[i];
    for (let j = 0; j < K; j++) {
      const v = profile(s, j, piece.width).addScaledVector(s.up, 0.008);
      positions.push(v.x, v.y, v.z);
      uvs.push(((j / (K - 1)) * piece.width) / 3, s.dist / 3);
    }
  }
  const rows = to - from + 1;
  for (let r = 0; r < rows - 1; r++)
    for (let j = 0; j < K - 1; j++) {
      const a = r * K + j, b = a + 1, c = a + K, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const shiny = surface === 'ice' || surface === 'oil' || surface === 'sticky';
  const oil = surface === 'oil';
  const mat = new THREE.MeshPhysicalMaterial({
    map: texture ?? terrainTexture(surface),
    roughness: oil ? 0.22 : shiny ? 0.2 : 0.95,
    metalness: 0,
    clearcoat: oil ? 1 : surface === 'ice' ? 0.6 : 0,
    clearcoatRoughness: 0.05,
    sheen: oil ? 0.6 : 0,
    sheenColor: new THREE.Color(0x6a7bd0),
    sheenRoughness: 0.4,
    transparent: opacity < 1,
    opacity,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/** Wo auf der Strecke liegt ein Punkt: Probe, Abschnitt und zurückgelegte Meter */
export function locateOnTrack(tracks: BuiltTrack[], pos: THREE.Vector3): { track: number; sample: TrackSample } | null {
  let best: { track: number; sample: TrackSample } | null = null;
  let bd = Infinity;
  tracks.forEach((t, ti) => {
    const lim = (t.piece.width / 2 + 1.5) ** 2;
    for (const s of t.samples) {
      const d = s.center.distanceToSquared(pos);
      if (d < bd && d < lim) {
        bd = d;
        best = { track: ti, sample: s };
      }
    }
  });
  return best;
}

/** Markierungsstreifen an den Enden aller Untergründe: Clubgrün/Weiß, bei Gefahr (Panzer) Rot/Weiß */
export function edgeTexture(danger: boolean) {
  const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
  const d = design(), color = danger ? '#d2433f' : hex(d.accent.c), base = hex(d.sign);
  return noiseTex(`edge${color}${base}`, base, (g) => {
    g.fillStyle = color;
    for (let x = -256; x < 512; x += 64) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 32, 0);
      g.lineTo(x + 32 + 256, 256);
      g.lineTo(x + 256, 256);
      g.closePath();
      g.fill();
    }
  });
}

/** Lage auf der Strecke bei d Metern: Mitte, Richtung, rechts, oben */
export function trackFrameAt(track: BuiltTrack, d: number) {
  const s = track.samples;
  let i = s.findIndex((x) => x.dist >= d);
  if (i <= 0) i = 1;
  const a = s[i - 1], b = s[i];
  const k = THREE.MathUtils.clamp((d - a.dist) / Math.max(1e-6, b.dist - a.dist), 0, 1);
  const center = a.center.clone().lerp(b.center, k);
  const fwd = b.center.clone().sub(a.center).normalize();
  const right = a.right.clone().lerp(b.right, k).normalize();
  const up = a.up.clone().lerp(b.up, k).normalize();
  return { center, fwd, right, up };
}

/**
 * Punkt auf der Fahrbahn-Oberfläche bei d Metern und seitlichem Anteil lat (-1 = linker Rand, 1 = rechter Rand).
 * Folgt auch der Rundung der Halfpipe. Gibt Punkt und Flächennormale zurück.
 */
export function trackPointAt(track: BuiltTrack, d: number, lat: number) {
  const s = track.samples;
  let i = s.findIndex((x) => x.dist >= d);
  if (i < 0) i = s.length - 1;
  const sample = s[Math.max(0, i)];
  const j = ((THREE.MathUtils.clamp(lat, -1, 1) + 1) / 2) * (K - 1);
  const w = track.piece.width;
  const pos = profile(sample, j, w);
  const a = profile(sample, Math.max(0, j - 0.3), w);
  const b = profile(sample, Math.min(K - 1, j + 0.3), w);
  const next = s[Math.min(s.length - 1, Math.max(0, i) + 1)];
  const prev = s[Math.max(0, Math.max(0, i) - 1)];
  const fwd = next.center.clone().sub(prev.center).normalize();
  const across = b.sub(a).normalize();
  const up = new THREE.Vector3().crossVectors(across, fwd).normalize();
  if (up.dot(sample.up) < 0) up.negate();
  return { pos, up, fwd };
}
