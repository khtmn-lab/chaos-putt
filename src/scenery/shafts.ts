// Sichtbare Lichtstrahlen, die schräg durch die Bäume fallen (nachts Mondlicht).
import * as THREE from 'three';
import type { Obstacle } from './index';
import type { Theme } from './themes';

/** Richtung zur Sonne, passend zu den Schatten (SUN_DIR in game.ts) */
const TO_SUN = new THREE.Vector3(6, 12, 4).normalize();
const LENGTH = 8.5;

export function buildShafts(theme: Theme, trees: Obstacle[], clearance: (x: number, z: number) => number, ground: (x: number, z: number) => number, rand: () => number, strength: number, wind: { value: number }) {
  const at: number[] = [], look: number[] = [];
  for (const t of trees) {
    if (at.length >= 60 * 3) break;
    if (rand() < 0.35) continue;
    // streift die Krone auf der Sonnenseite
    const a = rand() * Math.PI * 2, off = t.r * (0.5 + rand() * 0.8);
    const x = t.x + Math.cos(a) * off - TO_SUN.x * 1.6, z = t.z + Math.sin(a) * off - TO_SUN.z * 1.6;
    if (clearance(x, z) < 0.8) continue;
    at.push(x, ground(x, z) - 0.1, z);
    look.push(0.28 + rand() * 0.55, rand() * 40, 0.55 + rand() * 0.45);
  }
  if (!at.length) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
  g.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(look), 3));
  g.instanceCount = at.length / 3;
  const color = new THREE.Color(theme.sun.color).lerp(new THREE.Color(theme.id === 'night' ? 0x7fb0ff : theme.underwater ? 0x9ff4ff : 0xffe2a0), 0.6);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), wind, sun: { value: TO_SUN }, tint: { value: color.multiplyScalar(0.34 * strength) } },
    vertexShader: `
      attribute vec3 at, look;
      uniform vec3 sun; uniform float wind;
      varying vec2 vAt; varying float vK;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = at + sun * position.y * ${LENGTH.toFixed(1)};
        // dreht sich um die eigene Achse zur Kamera
        vec3 side = normalize(cross(sun, cameraPosition - p));
        p += side * position.x * look.x * (1.0 + position.y * 0.25);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vAt = position.xy;
        // nah an der Kamera ausblenden, langsam auf- und abschwellen
        vK = look.z * smoothstep(1.5, 5.0, length(cameraPosition - p)) * (0.7 + 0.3 * sin(wind * 0.35 + look.y));
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying vec2 vAt; varying float vK;
      #include <fog_pars_fragment>
      void main() {
        float edge = 1.0 - vAt.x * vAt.x;
        float k = edge * edge * smoothstep(0.0, 0.18, vAt.y) * (1.0 - smoothstep(0.45, 1.0, vAt.y)) * vK;
        #ifdef USE_FOG
          k *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor = vec4(tint * k, 1.0);
        #include <colorspace_fragment>
      }`,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  mesh.raycast = () => {};
  return mesh;
}
