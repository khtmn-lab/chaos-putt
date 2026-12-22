// Materialien mit Mustern direkt im Shader (Ringel, Holz, Karo, Waben, ...). Das Muster hängt an der
// Position im Modell, dadurch läuft es ohne Nähte über alle Teile und bleibt aus jeder Nähe scharf.
import * as THREE from 'three';

export const PATTERNS = ['none', 'stripes', 'bands', 'wood', 'planks', 'checker', 'dots', 'honey', 'plaid', 'nordic', 'zigzag', 'scales', 'bricks', 'crackle', 'speck', 'stars', 'runes', 'leaves', 'rake', 'rope', 'bamboo', 'bambooX', 'wedges'] as const;
export type Pattern = (typeof PATTERNS)[number];

/** Beschreibung eines Materials. c = Grundfarbe, c2/c3 = Farben des Musters, s = Dichte des Musters */
export interface Mat {
  c: number;
  p?: Pattern;
  c2?: number;
  c3?: number;
  s?: number;
  rough?: number;
  metal?: number;
  /** Leuchtfarbe des Musters (stars, runes) */
  glow?: number;
  /** Ganze Fläche leuchtet leicht in der eigenen Farbe (0..1) */
  shine?: number;
  /** Belag auf allen Flächen, die nach oben zeigen (Schnee, Moos, Blüten) */
  top?: number;
}

const GLSL = /* glsl */ `
varying vec3 vPP; varying vec3 vPN;
uniform vec3 pc2, pc3, pglow, ptop; uniform float ps, ptopOn;
float ph1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float pvn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(ph1(i),ph1(i+vec3(1,0,0)),f.x),mix(ph1(i+vec3(0,1,0)),ph1(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(ph1(i+vec3(0,0,1)),ph1(i+vec3(1,0,1)),f.x),mix(ph1(i+vec3(0,1,1)),ph1(i+vec3(1,1,1)),f.x),f.y),f.z); }
// Streifen mit Anteil w, in der Ferne weich ausgeblendet
float pst(float x, float w){ float e = clamp(fwidth(x)*1.5, .001, 1.); float f = abs(fract(x)-.5)*2.;
  return mix(smoothstep(1.-w-e, 1.-w+e, f), w, clamp(e*1.6-.5, 0., 1.)); }
float pin(float d){ float e = max(fwidth(d), .0005); return 1. - smoothstep(-e, e, d); }
float pin(float d, float e){ e = max(e, .0005); return 1. - smoothstep(-e, e, d); }
vec2 pq(vec3 p, vec3 n){
#ifdef PP
  return p.xy + vec2(0., p.z);
#endif
  n = abs(n); return n.y > .6 ? p.xz : n.x > n.z ? p.zy : p.xy; }
// x = Anteil c2, y = Anteil c3, z = Leuchten, w = Helligkeit
vec4 ppat(vec3 p, vec3 n){
  vec2 q = pq(p, n) * ps; vec3 P = p * ps; float qe = max(fwidth(q.x), fwidth(q.y));
#if PAT == 1
  return vec4(pst(dot(P, vec3(1.)), .5), 0., 0., 1.);
#elif PAT == 2
  return vec4(pst(P.y, .5), 0., 0., 1.);
#elif PAT == 3
  float g = pvn(P * vec3(1.3, 17., 17.)) * .6 + pvn(P * vec3(3., 46., 46.)) * .4;
  return vec4(smoothstep(.42, .72, g) * .75, 0., 0., 1.);
#elif PAT == 4
  float b = floor(q.x), r = ph1(vec3(b, 7., 3.)); float g = pvn(vec3(q.x * 9., q.y * .55 + b * 13., 1.));
  float seam = max(1. - pst(q.x + .5, .94) , 1. - pst(q.y * .22 + r + .5, .985));
  return vec4(smoothstep(.35, .8, g) * .55 + (r - .5) * .4, clamp(1. - pst(q.x, .93) + 1. - pst(q.y * .2 + r, .985), 0., 1.), 0., .92 + r * .16);
#elif PAT == 5
  vec2 f = q * .5; float e = clamp(max(fwidth(f.x), fwidth(f.y)) * 2., 0., 1.);
  return vec4(mix(abs(pst(f.x, .5) - pst(f.y, .5)), .5, e), 0., 0., 1.);
#elif PAT == 6
  q.x += .5 * floor(mod(floor(q.y), 2.)); return vec4(pin(length(fract(q) - .5) - .26), 0., 0., 1.);
#elif PAT == 7
  vec2 r = vec2(1., 1.7320508), h = r * .5; vec2 a = mod(q, r) - h, b = mod(q - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b;
  g = abs(g); float d = .5 - max(g.x, dot(g, normalize(r))); vec2 id = q - g; 
  return vec4(pin(d - .055), 0., 0., 1.);
#elif PAT == 8
  float a = pst(q.x, .5), b = pst(q.y, .5); float t = max(pst(q.x + .5, .06), pst(q.y + .5, .06));
  return vec4((a + b) * .5, t * .8, 0., 1.);
#elif PAT == 9
  float row = mod(floor(q.y), 4.); vec2 f = fract(q); float m;
  if (row < 1.) m = pin(abs(f.x - .5) + abs(f.y - .5) - .4) - pin(abs(f.x - .5) + abs(f.y - .5) - .16);
  else if (row < 2.) m = pin(abs(f.y - .5) - .1);
  else if (row < 3.) m = pin(abs(f.y - .5 - (abs(fract(q.x) - .5) - .25) * 1.2) - .16);
  else m = pin(max(abs(fract(q.x * 2.) - .5), abs(f.y - .5)) - .2);
  return vec4(m, 0., 0., 1.);
#elif PAT == 10
  float z = q.y + abs(fract(q.x) - .5) * .9; float k = fract(z * .5) * 1.;
  return vec4(pst(z * .5, .36), pst(z * .5 + .5, .22), 0., 1.);
#elif PAT == 11
  float m = 0.; vec2 g = vec2(q.x, q.y * 2.); float y0 = floor(g.y);
  for (int i = 2; i >= 0; i--) { float y = y0 - float(i) + 1.; vec2 c = vec2(q.x - .5 * mod(y, 2.), g.y - y); c.x = fract(c.x) - .5; c.y *= .5;
    float d = length(c); if (d < .5) { m = max(pin(abs(d - .42) - .045), max(pin(abs(d - .27) - .04), pin(d - .12))); } }
  return vec4(m, 0., 0., 1.);
#elif PAT == 12
  float row = floor(q.y * 2.); float x = q.x + .5 * mod(row, 2.); float tone = ph1(vec3(floor(x), row, 5.));
  return vec4(max(1. - pst(q.y * 2., .93), 1. - pst(x, .965)), 0., 0., .9 + tone * .2);
#elif PAT == 13
  float a = abs(pvn(P * 1.6) - .5), b = abs(pvn(P * 3.7 + 9.) - .5); float e = clamp(fwidth(P.x) + fwidth(P.y) + fwidth(P.z), 0., 1.);
  return vec4((1. - smoothstep(.0, .035 + e * .2, a)) * .85 * (1. - e * .7) + pvn(P * .6) * .35 + (1. - smoothstep(0., .03 + e * .2, b)) * .3 * (1. - e), 0., 0., 1.);
#elif PAT == 14
  float a = pvn(P * 14.), b = pvn(P * 5. + 4.); return vec4(smoothstep(.62, .74, a), smoothstep(.55, .8, b) * .5, 0., .94 + b * .12);
#elif PAT == 15
  vec2 i = floor(q); vec2 o = vec2(ph1(vec3(i, 1.)), ph1(vec3(i, 2.))) * .7 + .15; float k = ph1(vec3(i, 3.)); vec2 f = abs(fract(q) - o);
  float r = .03 + k * .07; float s4 = pin(sqrt(f.x) + sqrt(f.y) - sqrt(r) * 1.7, qe * 1.5) + pin(length(f) - r * .4, qe); s4 = min(s4, 1.) * step(.25, k);
  return vec4(s4, 0., s4, 1.);
#elif PAT == 16
  float a = abs(pvn(P * .8) - .5), e = clamp(fwidth(P.x) + fwidth(P.y) + fwidth(P.z), 0., 1.); float l = 1. - smoothstep(.006, .022 + e * .12, a);
  return vec4(l, (1. - smoothstep(0., .16, a)) * .45, l, 1.);
#elif PAT == 17
  float a = 0., b = 0.;
  for (int k = 0; k < 2; k++) { vec2 w = q * (k == 0 ? 1. : 1.37) + float(k) * 5.3; vec2 i = floor(w); float t = ph1(vec3(i, 4. + float(k))); float an = t * 40.;
    vec2 f = fract(w) - .5 - (vec2(ph1(vec3(i, 6.)), ph1(vec3(i, 8.))) - .5) * .5; f = mat2(cos(an), -sin(an), sin(an), cos(an)) * f;
    float d = pin(length(vec2(f.x, f.y * (1.9 + abs(f.x) * 5.))) - .17, qe * 1.4) * step(.42, t); if (t > .71) b = max(b, d); else a = max(a, d); }
  return vec4(a, b, 0., 1.);
#elif PAT == 18
  float w = q.y + sin(q.x * .55) * .8 + sin(q.x * .21 + 2.) * 1.2; return vec4(pst(w, .38), 0., 0., 1.);
#elif PAT == 19
  return vec4(pst(P.x + (P.y + P.z) * .55, .22), 0., 0., 1.);
#elif PAT == 20
  float y = P.y; return vec4(1. - pst(y, .92), pvn(P * vec3(16., 1.2, 16.)) * .5, 0., 1.);
#elif PAT == 21
  float y = P.x; return vec4(1. - pst(y, .955), pvn(P * vec3(1.2, 16., 16.)) * .5, 0., 1.);
#elif PAT == 22
  float an = atan(p.z, p.x) / 6.2831853 * ps; return vec4(pst(an, .5), 0., 0., 1.);
#else
  return vec4(0., 0., 0., 1.);
#endif
}`;

/** Muster in ein Standard- oder Lambert-Material einbauen. pp = Attribut "pp" statt Modellposition benutzen (Strecke) */
export function applyPattern<T extends THREE.Material>(m: T, d: Mat, pp = false): T {
  if (!d.p && d.top === undefined) return m;
  const idx = PATTERNS.indexOf(d.p ?? 'none');
  const col = (c?: number) => ({ value: new THREE.Color(c ?? d.c) });
  const uni = { pc2: col(d.c2), pc3: col(d.c3 ?? d.c2), pglow: col(d.glow ?? 0), ptop: col(d.top), ps: { value: d.s ?? 1 }, ptopOn: { value: d.top === undefined ? 0 : 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = `varying vec3 vPP; varying vec3 vPN;\n${pp ? 'attribute vec3 pp;\n' : ''}${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n vPP = ${pp ? 'pp' : 'position'}; vPN = normal;`,
    );
    s.fragmentShader = `#define PAT ${idx}\n${pp ? '#define PP\n' : ''}${s.fragmentShader}`
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 pv = ppat(vPP, normalize(vPN));
        vec3 pmul = vec3(1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, pc2 * pmul, clamp(pv.x, 0., 1.));
        diffuseColor.rgb = mix(diffuseColor.rgb, pc3 * pmul, clamp(pv.y, 0., 1.)) * pv.w;
        float ptm = ptopOn * smoothstep(.35, .6, normalize(vPN).y + pvn(vPP * 7.) * .35 - .17);
        diffuseColor.rgb = mix(diffuseColor.rgb, ptop, ptm);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += pglow * pv.z * (1. - ptm);');
  };
  m.customProgramCacheKey = () => `pat${idx}${pp}`;
  return m;
}
