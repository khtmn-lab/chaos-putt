// Feinzeichnung des Geländes: Grasbüschel, Sandrippel, Schneeglitzern, Aschekrümel. Nur im Shader, kostet keine Dreiecke.
import * as THREE from 'three';

/** Stärke der groben Flecken, der feinen Körnung, der Streifen (Sandrippel) und des Glitzerns; tint = Farbe der Flecken */
interface Detail {
  patch: number;
  grain: number;
  ripple?: number;
  sparkle?: number;
  tint: number;
}
const DETAIL: Record<string, Detail> = {
  meadow: { patch: 0.2, grain: 0.2, tint: 0xa9c25a },
  autumn: { patch: 0.28, grain: 0.22, tint: 0xb8743a },
  winter: { patch: 0.12, grain: 0.05, sparkle: 0.5, tint: 0xb4cfe6 },
  island: { patch: 0.16, grain: 0.09, ripple: 0.07, tint: 0xf8ecc8 },
  desert: { patch: 0.2, grain: 0.1, ripple: 0.09, tint: 0xb8703c },
  sakura: { patch: 0.24, grain: 0.18, tint: 0xf2b8cc },
  night: { patch: 0.22, grain: 0.2, tint: 0x2f7f86 },
  volcano: { patch: 0.25, grain: 0.22, tint: 0x6a4038 },
  reef: { patch: 0.14, grain: 0.08, ripple: 0.1, tint: 0xb0b48a },
};

export function groundDetail(m: THREE.Material, themeId: string, wind: { value: number }, underwater: boolean) {
  const d = DETAIL[themeId] ?? DETAIL.meadow;
  const f = (n = 0) => n.toFixed(3);
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind;
    s.uniforms.groundTint = { value: new THREE.Color(d.tint) };
    s.vertexShader = `varying vec2 vGround;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    s.fragmentShader = `uniform float wind;
uniform vec3 groundTint;
varying vec2 vGround;
float gHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
${s.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        // was kleiner als ein Bildpunkt wird, blendet aus (sonst flimmert es in der Ferne)
        float px = length(fwidth(vGround));
        float big = gNoise(vGround * 0.35) * 0.6 + gNoise(vGround * 1.1 + 7.0) * 0.4;
        diffuseColor.rgb = mix(diffuseColor.rgb, groundTint, ${f(d.patch)} * smoothstep(0.45, 0.8, big));
        float fine = (gNoise(vGround * vec2(9.0, 7.0)) - 0.5) * (1.0 - smoothstep(0.04, 0.12, px)) + (gNoise(vGround * vec2(23.0, 19.0) + 3.0) - 0.5) * (1.0 - smoothstep(0.015, 0.05, px));
        diffuseColor.rgb *= 1.0 + ${f(d.grain)} * fine;
        ${d.ripple ? `diffuseColor.rgb *= 1.0 + ${f(d.ripple)} * sin(vGround.x * 5.0 + vGround.y * 2.2 + gNoise(vGround * 0.6) * 9.0) * (1.0 - smoothstep(0.1, 0.35, px));` : ''}
        ${d.sparkle ? `diffuseColor.rgb += ${f(d.sparkle)} * step(0.985, gHash(floor(vGround * 45.0))) * (1.0 - smoothstep(0.012, 0.04, px)) * (0.5 + 0.5 * sin(wind * 2.0 + gHash(floor(vGround * 45.0) + 5.0) * 40.0));` : ''}
        ${
          underwater
            ? `// tanzendes Lichtnetz auf dem Meeresboden
        vec2 q = vGround * 1.1;
        for (int i = 0; i < 3; i++) q += 0.55 * sin(q.yx * 1.6 + vec2(wind * 0.5, -wind * 0.4) + float(i) * 1.7);
        float net = 1.0 - min(abs(sin(q.x)), abs(sin(q.y)));
        diffuseColor.rgb *= 0.94 + 0.3 * pow(net, 6.0);`
            : ''
        }
      }`,
    );
  };
  m.customProgramCacheKey = () => `ground-${themeId}`;
}
