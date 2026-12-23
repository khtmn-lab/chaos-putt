// Leuchten: helle Teile werden über Weiß hinaus gezeichnet (daraus macht post.ts den weichen Schein) und
// werfen ihr Licht als Flecken auf alles in ihrer Umgebung. Die Flecken liegen in einer kleinen Karte von oben,
// deshalb kosten auch hundert Laternen nur einen Texturzugriff je Bildpunkt.
import * as THREE from 'three';

/** So viel heller leuchten Lampen, solange die Nachbearbeitung läuft (sonst 1) */
export const glowBoost = { value: 1 };
export const GLOW = 2.1;

/** Leuchtendes MeshBasicMaterial an den Schein anschließen */
export function glowing<T extends THREE.Material>(m: T): T {
  return patch(m, 'glow', (s) => {
    s.uniforms.glowBoost = glowBoost;
    s.fragmentShader = `uniform float glowBoost;\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= glowBoost;');
  });
}

type Shader = THREE.WebGLProgramParametersWithUniforms;
/** Shader-Zusatz hinter einen vorhandenen hängen */
export function patch<T extends THREE.Material>(m: T, key: string, fn: (s: Shader) => void): T {
  const before = m.onBeforeCompile, keyBefore = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    fn(s);
  };
  m.customProgramCacheKey = () => `${keyBefore}|${key}`;
  return m;
}

export interface LightSpot {
  x: number;
  z: number;
  r: number;
  color: THREE.Color;
}

const SIZE = 256;
const field = {
  lightMap: { value: null as THREE.Texture | null },
  /** Ecke und Kehrwert der Kantenlänge */
  lightBox: { value: new THREE.Vector4(0, 0, 0, 0) },
  lightGain: { value: 0 },
};

/** Karte der Lichtflecken neu malen. gain = Stärke (nachts kräftig, am Tag nur ein Hauch) */
export function paintLights(spots: LightSpot[], gain: number) {
  field.lightGain.value = spots.length ? gain : 0;
  if (!spots.length) return;
  const box = new THREE.Box2();
  for (const s of spots) box.expandByPoint(new THREE.Vector2(s.x - s.r, s.z - s.r)).expandByPoint(new THREE.Vector2(s.x + s.r, s.z + s.r));
  const size = box.getSize(new THREE.Vector2());
  field.lightBox.value.set(box.min.x, box.min.y, 1 / size.x, 1 / size.y);
  let tex = field.lightMap.value as THREE.CanvasTexture | null;
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE * 2;
    tex = field.lightMap.value = new THREE.CanvasTexture(c);
    tex.flipY = false;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  const n = SIZE * 2, g = (tex.image as HTMLCanvasElement).getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#000';
  g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'lighter';
  g.setTransform(n / size.x, 0, 0, n / size.y, (-box.min.x * n) / size.x, (-box.min.y * n) / size.y);
  for (const s of spots) {
    const grad = g.createRadialGradient(s.x, s.z, 0, s.x, s.z, s.r);
    // Farbe liegt schon linear vor
    const c = (k: number) => `rgb(${[s.color.r, s.color.g, s.color.b].map((v) => Math.round(Math.min(1, v) * k * 255)).join()})`;
    for (const [at, k] of [[0, 0.8], [0.2, 0.55], [0.45, 0.24], [0.7, 0.07], [1, 0]]) grad.addColorStop(at, c(k));
    g.fillStyle = grad;
    g.fillRect(s.x - s.r, s.z - s.r, s.r * 2, s.r * 2);
  }
  tex.needsUpdate = true;
}

/** Material nimmt das Licht der Lampen, Pilze und Lava in seiner Nähe an */
export function lit<T extends THREE.Material>(m: T): T {
  return patch(m, 'lit', (s) => {
    Object.assign(s.uniforms, field);
    s.vertexShader = `varying vec3 vLit;\n${s.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 litAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        litAt = instanceMatrix * litAt;
      #endif
      vLit = (modelMatrix * litAt).xyz;`,
    );
    s.fragmentShader = `varying vec3 vLit;\nuniform sampler2D lightMap;\nuniform vec4 lightBox;\nuniform float lightGain;\n${s.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      if (lightGain > 0.0) {
        vec2 luv = (vLit.xz - lightBox.xy) * lightBox.zw;
        if (luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0)
          totalEmissiveRadiance += (diffuseColor.rgb * 0.85 + 0.05) * textureLod(lightMap, luv, 0.0).rgb * lightGain * (1.0 - smoothstep(0.3, 3.0, vLit.y));
      }`,
    );
  });
}
