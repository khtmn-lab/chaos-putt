// Wasser: Wellen, Spiegelung des Himmels, Schaum am Ufer. Teiche und Meer nutzen denselben Shader.
import * as THREE from 'three';
import { patch } from '../gfx/glow';
import { blob, join, part, type Geo } from './geo';
import type { Theme } from './themes';

const NOISE = `
float wHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/** Attribut shore: Teich = Meter bis zum Ufer, Meer = Wassertiefe */
function water(m: THREE.MeshPhongMaterial, wind: { value: number }, sky: Theme['sky'], sea: boolean) {
  return patch(m, sea ? 'sea' : 'pond', (s) => {
    s.uniforms.wind = wind;
    s.uniforms.skyLow = { value: new THREE.Color(sky.horizon) };
    s.uniforms.skyTop = { value: new THREE.Color(sky.top) };
    s.vertexShader = `attribute float shore;\nvarying float vShore;\nvarying vec2 vPond;\n${s.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvShore = shore;\nvPond = (modelMatrix * vec4(transformed, 1.0)).xz;',
    );
    s.fragmentShader = `uniform float wind;\nuniform vec3 skyLow, skyTop;\nvarying float vShore;\nvarying vec2 vPond;\n${NOISE}\n${s.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wPx = length(fwidth(vPond));
        float foam;
        {
          float n = wNoise(vPond * ${sea ? '1.3' : '4.0'} + wind * 0.25), fine = wNoise(vPond * ${sea ? '6.0' : '11.0'} - wind * 0.3);
          ${
            sea
              ? `float deep = max(0.0, vShore + sin(wind * 0.7) * 0.05);
          diffuseColor.rgb = mix(vec3(0.24, 0.74, 0.68), diffuseColor.rgb, smoothstep(0.0, 2.6, deep));
          diffuseColor.a = mix(0.42, 0.95, smoothstep(0.0, 2.4, deep));
          // Brandung: Schaumkämme laufen auf den Strand zu
          float run = fract(deep * 0.9 + wind * 0.13 + n * 0.22);
          float crest = smoothstep(0.72, 0.97, run) * (1.0 - smoothstep(0.97, 1.0, run)) * (1.0 - smoothstep(0.7, 2.0, deep));
          foam = max(1.0 - smoothstep(0.03, 0.16 + n * 0.14, deep), crest * smoothstep(0.25, 0.6, fine));
          // kleine Schaumkronen weiter draußen
          foam = max(foam, smoothstep(0.8, 0.9, wNoise(vPond * vec2(0.35, 0.9) + vec2(wind * 0.35, 0.0))) * smoothstep(0.45, 0.8, fine) * smoothstep(3.0, 5.0, deep) * 0.6 * (1.0 - smoothstep(0.1, 0.5, wPx)));`
              : `float edge = vShore;
          diffuseColor.rgb *= mix(1.28, 0.78, smoothstep(0.0, 1.5, edge));
          // Ringe laufen vom Ufer weg und verlieren sich
          float ring = smoothstep(0.86, 1.0, sin(edge * 15.0 - wind * 1.5 + n * 3.0)) * (1.0 - smoothstep(0.1, 0.75, edge)) * 0.5;
          foam = max((1.0 - smoothstep(0.02, 0.1 + n * 0.12, edge)) * 0.85, ring * smoothstep(0.2, 0.6, fine));`
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 1.0), foam);
          diffuseColor.a = mix(diffuseColor.a, 1.0, foam);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec2 q = vPond * ${sea ? '0.9' : '3.2'}, g = vec2(0.0);
          float t = wind * ${sea ? '1.0' : '0.8'};
          vec2 bend = vec2(wNoise(q * 0.7 + t * 0.2), wNoise(q * 0.7 + 9.0 - t * 0.17)) * 2.4;
          g += vec2(0.8, 0.6) * cos(dot(q + bend, vec2(0.8, 0.6)) * 2.0 + t * 1.7);
          g += vec2(-0.5, 0.86) * cos(dot(q - bend, vec2(-0.5, 0.86)) * 3.1 + t * 2.1) * 0.8;
          g += vec2(0.95, -0.3) * cos(dot(q + bend.yx, vec2(0.95, -0.3)) * 5.3 + t * 2.9) * 0.5;
          // in der Ferne glatt, sonst flimmert es
          g *= ${sea ? '0.1' : '0.07'} * (1.0 - smoothstep(0.15, 0.9, wPx * ${sea ? '1.0' : '3.0'}));
          normal = normalize((viewMatrix * vec4(-g.x, 1.0, -g.y, 0.0)).xyz);
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 eye = normalize(vViewPosition);
          float up = max(0.0, dot(eye, normal)), fres = 0.04 + 0.96 * pow(1.0 - up, 4.0);
          float high = max(0.0, (vec4(reflect(-eye, normal), 0.0) * viewMatrix).y);
          outgoingLight = mix(outgoingLight, mix(skyLow, skyTop, sqrt(high)), min(0.7, fres) * (1.0 - foam));
          diffuseColor.a = mix(diffuseColor.a, 1.0, fres);
        }
        #include <opaque_fragment>`,
      );
  });
}

/** Zugefrorener Teich: Risse und Reif am Rand */
function ice(m: THREE.MeshPhongMaterial) {
  return patch(m, 'ice', (s) => {
    s.vertexShader = `attribute float shore;\nvarying float vShore;\nvarying vec2 vPond;\n${s.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvShore = shore;\nvPond = (modelMatrix * vec4(transformed, 1.0)).xz;',
    );
    s.fragmentShader = `varying float vShore;\nvarying vec2 vPond;\n${NOISE}\n${s.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 q = vPond * 1.3;
        float px = length(fwidth(q)), a = abs(wNoise(q) - 0.5), b = abs(wNoise(q * 2.3 + 5.0) - 0.5);
        float crack = max(1.0 - smoothstep(0.0, 0.012 + px, a), (1.0 - smoothstep(0.0, 0.015 + px, b)) * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.82, smoothstep(0.2, 1.4, vShore)), vec3(0.96, 0.99, 1.0), max(crack * 0.7, 1.0 - smoothstep(0.05, 0.55, vShore + (wNoise(q * 4.0) - 0.5) * 0.35)));
      }`,
    );
  });
}

export function pondMaterial(theme: Theme, wind: { value: number }) {
  const m = new THREE.MeshPhongMaterial({ color: theme.pond!.water, shininess: 140, specular: 0xaabbcc });
  return theme.pond!.life === 'skater' ? ice(m) : water(m, wind, theme.sky, false);
}

/** Teichfläche mit Umriss edge(Winkel) */
export function pondGeometry(edge: (a: number) => number): THREE.BufferGeometry {
  const N = 40, rings = [0, 0.45, 0.75, 0.9, 1];
  const pos: number[] = [], shore: number[] = [], idx: number[] = [];
  rings.forEach((k, j) => {
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, e = edge(a);
      pos.push(Math.cos(a) * e * k, 0, Math.sin(a) * e * k);
      shore.push(e * (1 - k));
      if (i < N && j) {
        const o = (j - 1) * (N + 1) + i;
        idx.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1));
  g.setIndex(idx);
  return g;
}

/** Meer mit demselben Raster wie das Gelände, dadurch liegt der Schaum genau auf der Uferlinie */
export function buildSea(terrain: THREE.BufferGeometry, y: number, center: THREE.Vector2, theme: Theme, wind: { value: number }): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const g = terrain.clone();
  g.deleteAttribute('color');
  const p = g.attributes.position, shore = new Float32Array(p.count);
  const n = Math.sqrt(p.count);
  for (let i = 0; i < p.count; i++) {
    shore[i] = y - p.getY(i);
    // Randpunkte bis zum Horizont hinausziehen
    const col = i % n, row = Math.floor(i / n), out = col === 0 || row === 0 || col === n - 1 || row === n - 1;
    let dx = p.getX(i) - center.x, dz = p.getZ(i) - center.y;
    if (out) {
      const k = 470 / Math.hypot(dx, dz);
      dx *= k;
      dz *= k;
    }
    p.setXYZ(i, center.x + dx, 0, center.y + dz);
  }
  g.setAttribute('shore', new THREE.BufferAttribute(shore, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = water(new THREE.MeshPhongMaterial({ color: 0x1c9fbb, transparent: true, shininess: 160, specular: 0xaabbcc }), wind, theme.sky, true);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = y;
  return mesh;
}

/** Seerose: zwei Kränze spitzer Blütenblätter */
export function waterLily(petal: number, tip: number): Geo {
  const ring = (n: number, r: number, tilt: number, len: number, off: number) =>
    Array.from({ length: n }, (_, i) => part(blob(0.075, 0, 0, 0, 0, 0).scale(0.62, 0.3, len).translate(0, 0, 0.075 * len).rotateX(-tilt).translate(0, 0.02, r).rotateY((i / n) * Math.PI * 2 + off), petal, tip));
  return join(ring(8, 0.02, 0.35, 1.25, 0), ring(6, 0.01, 0.95, 1.05, 0.4), part(blob(0.045, 0, 0.055, 0, 0, 0), 0xf5c542));
}
