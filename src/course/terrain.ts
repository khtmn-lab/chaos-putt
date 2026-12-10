// Untergründe (Eis, Sand) als Belag über ein Stück der Strecke in voller Breite.
import * as THREE from 'three';
import type { BuiltTrack } from './build';
import { K, profile, type TrackSample } from './track';
import type { SurfaceId } from './types';

const texCache = new Map<string, THREE.Texture>();

function noiseTex(key: string, base: string, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void) {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  draw(g, rnd);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

function terrainTexture(surface: SurfaceId) {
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
export function patchOverlay(track: BuiltTrack, d0: number, d1: number, surface: SurfaceId, opacity = 1): THREE.Mesh {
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
  const ice = surface === 'ice';
  const mat = new THREE.MeshStandardMaterial({
    map: terrainTexture(surface),
    roughness: ice ? 0.15 : 0.95,
    metalness: ice ? 0.1 : 0,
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
