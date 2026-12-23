// Nachbearbeitung des Bildes: weicher Schein um Leuchtendes, Schatten in Ecken, Farbstimmung der Landschaft
// und (Siegerehrung) unscharfer Hintergrund. Aus = das Bild wird direkt gezeichnet, wie ohne diese Datei.
import * as THREE from 'three';
import { GLOW, glowBoost } from './glow';
import { mood } from './mood';

const VERT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Entfernung zur Kamera aus dem Tiefenbild */
const DEPTH = `
uniform sampler2D tDepth; uniform vec2 clip;
float dist(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).r; return clip.x * clip.y / (clip.y - z * (clip.y - clip.x)); }`;
const LEVELS = 5;
type Uniforms = Record<string, THREE.IUniform>;

export class Post {
  enabled = true;
  /** Entfernung, ab der der Hintergrund verschwimmt; 0 = alles scharf */
  focus = 0;
  private size = new THREE.Vector2();
  private scene = new THREE.Scene();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private cam = new THREE.Camera();
  private main: THREE.WebGLRenderTarget | null = null;
  private half: { ao: THREE.WebGLRenderTarget; aoBlur: THREE.WebGLRenderTarget; soft: THREE.WebGLRenderTarget } | null = null;
  private mips: THREE.WebGLRenderTarget[] = [];
  private clip = { value: new THREE.Vector2() };
  private depth = { value: null as THREE.Texture | null };

  private down = this.pass(
    { tMap: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } },
    `uniform sampler2D tMap; uniform vec2 px; uniform float first;
    vec3 tap(vec2 o) {
      vec3 c = min(textureLod(tMap, vUv + o * px, 0.0).rgb, vec3(4.0));
      if (first > 0.5) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(1.15, 1.7, m); }
      return c;
    }
    void main() {
      gl_FragColor = vec4(tap(vec2(0.0)) * 0.25 + (tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0))) * 0.125
        + (tap(vec2(2.0, 0.0)) + tap(vec2(-2.0, 0.0)) + tap(vec2(0.0, 2.0)) + tap(vec2(0.0, -2.0))) * 0.0625, 1.0);
    }`,
  );
  private up = this.pass(
    { tMap: { value: null }, px: { value: new THREE.Vector2() } },
    `uniform sampler2D tMap; uniform vec2 px;
    vec3 tap(float x, float y) { return textureLod(tMap, vUv + vec2(x, y) * px, 0.0).rgb; }
    void main() {
      gl_FragColor = vec4((tap(0.0, 0.0) * 4.0 + (tap(1.0, 0.0) + tap(-1.0, 0.0) + tap(0.0, 1.0) + tap(0.0, -1.0)) * 2.0
        + tap(1.0, 1.0) + tap(-1.0, 1.0) + tap(1.0, -1.0) + tap(-1.0, -1.0)) / 16.0, 1.0);
    }`,
    { blending: THREE.AdditiveBlending, transparent: true },
  );
  private ao = this.pass(
    { tDepth: this.depth, clip: this.clip, px: { value: new THREE.Vector2() }, full: { value: this.size }, ray: { value: new THREE.Vector2() }, reach: { value: 40 } },
    `${DEPTH}
    uniform vec2 px, ray, full; uniform float reach;
    // genau auf Bildpunkte einrasten, sonst passen Tiefe und Ort nicht zusammen (Streifen)
    vec3 at(vec2 uv) { uv = (floor(uv * full) + 0.5) / full; float d = dist(uv); return vec3((uv * 2.0 - 1.0) * ray * d, -d); }
    void main() {
      vec3 p = at(vUv);
      float fade = 1.0 - smoothstep(reach * 0.45, reach, -p.z);
      if (fade <= 0.0) { gl_FragColor = vec4(1.0); return; }
      // Normale aus der jeweils näheren Nachbartiefe, sonst entstehen Säume an Kanten
      vec3 l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, px.y)), t = at(vUv + vec2(0.0, px.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
      float R = 0.5, turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
      vec2 step2 = min(R / (-p.z * ray), vec2(0.12));
      float sum = 0.0;
      for (int i = 0; i < 9; i++) {
        float a = turn + float(i) * 2.399963, k = sqrt((float(i) + 0.5) / 9.0);
        vec3 v = at(vUv + vec2(cos(a), sin(a)) * k * step2) - p;
        float d2 = dot(v, v);
        sum += max(0.0, dot(v, n) - 0.012 + 0.004 * p.z) / (sqrt(d2) + 0.02) * (1.0 - smoothstep(R * R * 0.5, R * R * 2.0, d2));
      }
      gl_FragColor = vec4(1.0 - clamp(sum / 9.0 * 1.9, 0.0, 0.75) * fade);
    }`,
  );
  private aoBlur = this.pass(
    { tMap: { value: null }, tDepth: this.depth, clip: this.clip, px: { value: new THREE.Vector2() } },
    `${DEPTH}
    uniform sampler2D tMap; uniform vec2 px;
    void main() {
      float d = dist(vUv), sum = 0.0, w = 0.0;
      for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
        vec2 uv = vUv + (vec2(x, y) + 0.5) * px;
        float k = 1.0 / (0.02 + abs(dist(uv) - d) / d);
        sum += textureLod(tMap, uv, 0.0).r * k; w += k;
      }
      gl_FragColor = vec4(sum / w);
    }`,
  );
  /** Runde Unschärfe wie bei einer Kamera; der scharfe Vordergrund färbt nicht ab */
  private soft = this.pass(
    { tMap: { value: null }, tDepth: this.depth, clip: this.clip, px: { value: new THREE.Vector2() }, focus: { value: 0 } },
    `${DEPTH}
    uniform sampler2D tMap; uniform vec2 px; uniform float focus;
    void main() {
      vec3 sum = vec3(0.0); float w = 0.0001;
      for (int i = 0; i < 40; i++) {
        float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 40.0);
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * px;
        float k = smoothstep(focus, focus * 1.6, dist(uv));
        vec3 c = min(textureLod(tMap, uv, 0.0).rgb, vec3(2.5));
        k *= 1.0 + dot(c, vec3(0.6));
        sum += c * k; w += k;
      }
      gl_FragColor = vec4(sum / w, 1.0);
    }`,
  );
  private final = this.pass(
    {
      tMap: { value: null }, tBloom: { value: null }, tAo: { value: null }, tSoft: { value: null }, tDepth: this.depth, clip: this.clip, halfPx: { value: new THREE.Vector2() },
      focus: { value: 0 }, shadow: { value: new THREE.Vector3() }, light: { value: new THREE.Vector3() }, tone: { value: new THREE.Vector3() }, aspect: { value: 1 },
    },
    `${DEPTH}
    uniform sampler2D tMap, tBloom, tAo, tSoft; uniform vec2 halfPx; uniform float focus, aspect; uniform vec3 shadow, light, tone;
    void main() {
      vec3 c = textureLod(tMap, vUv, 0.0).rgb;
      float d = dist(vUv);
      // Schatten liegen in halber Auflösung vor: den Nachbarn mit passender Tiefe mehr glauben
      float ao = 0.0, w = 0.0;
      for (int i = 0; i < 4; i++) {
        vec2 uv = vUv + (vec2(i & 1, i >> 1) - 0.5) * halfPx;
        float k = 1.0 / (0.01 + abs(dist(uv) - d) / d);
        ao += textureLod(tAo, uv, 0.0).r * k; w += k;
      }
      // Leuchtendes bleibt hell
      float top = max(c.r, max(c.g, c.b));
      c *= mix(ao / w, 1.0, smoothstep(1.1, 1.5, top));
      if (focus > 0.0) c = mix(c, textureLod(tSoft, vUv, 0.0).rgb, smoothstep(focus, focus * 1.6, d));
      c += textureLod(tBloom, vUv, 0.0).rgb * 0.36;
      // über Weiß hinaus: Farbton behalten, nur der Kern wird heller
      top = max(c.r, max(c.g, c.b));
      if (top > 1.0) c = mix(c / top, vec3(1.0), min(0.45, (top - 1.0) * 0.12));
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), k = sqrt(l);
      c *= mix(shadow, light, smoothstep(0.1, 0.8, k));
      c = max(vec3(0.0), mix(vec3(l), c, tone.x));
      // Kontrast um ein mittleres Grau
      c = pow(c / 0.2, vec3(tone.y)) * 0.2;
      vec2 v = (vUv - 0.5) * vec2(min(1.0, aspect), min(1.0, 1.0 / aspect)) * 2.0;
      c *= 1.0 - tone.z * smoothstep(0.35, 1.3, dot(v, v));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      #include <colorspace_fragment>
      // gegen Stufen in weichen Verläufen
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    }`,
  );

  constructor(private renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.setTheme('meadow');
  }

  setTheme(id: string) {
    const m = mood(id), u = this.final.uniforms;
    (u.shadow.value as THREE.Vector3).set(...m.shadow);
    (u.light.value as THREE.Vector3).set(...m.light);
    (u.tone.value as THREE.Vector3).set(m.sat, m.contrast, m.vignette);
  }

  /** sight = Sichtweite im Dunst, dahinter braucht es keine Schatten in Ecken */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, sight: number) {
    if (!this.enabled) return this.renderer.render(scene, camera);
    this.fit();
    const main = this.main!, half = this.half!, m = this.mips;
    glowBoost.value = GLOW;
    this.renderer.setRenderTarget(main);
    this.renderer.render(scene, camera);
    glowBoost.value = 1;

    this.clip.value.set(camera.near, camera.far);
    this.depth.value = main.depthTexture;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), hx = 1 / half.ao.width, hy = 1 / half.ao.height;
    this.ao.uniforms.px.value.set(hx, hy);
    this.ao.uniforms.ray.value.set(tan * camera.aspect, tan);
    this.ao.uniforms.reach.value = Math.min(40, sight * 0.8);
    this.draw(this.ao, half.ao);
    this.aoBlur.uniforms.tMap.value = half.ao.texture;
    this.aoBlur.uniforms.px.value.set(hx, hy);
    this.draw(this.aoBlur, half.aoBlur);

    for (let i = 0; i < LEVELS; i++) {
      const from = i ? m[i - 1] : main;
      this.down.uniforms.tMap.value = from.texture;
      this.down.uniforms.px.value.set(1 / from.width, 1 / from.height);
      this.down.uniforms.first.value = i ? 0 : 1;
      this.draw(this.down, m[i]);
    }
    for (let i = LEVELS - 1; i > 0; i--) {
      this.up.uniforms.tMap.value = m[i].texture;
      this.up.uniforms.px.value.set(1 / m[i].width, 1 / m[i].height);
      this.draw(this.up, m[i - 1]);
    }
    if (this.focus) {
      this.soft.uniforms.tMap.value = main.texture;
      this.soft.uniforms.focus.value = this.focus;
      // Größe der Unschärfe richtet sich nach der Bildhöhe
      this.soft.uniforms.px.value.set(0.016 / camera.aspect, 0.016);
      this.draw(this.soft, half.soft);
    }
    const u = this.final.uniforms;
    u.tMap.value = main.texture;
    u.tBloom.value = m[0].texture;
    u.tAo.value = half.aoBlur.texture;
    u.tSoft.value = half.soft.texture;
    u.halfPx.value.set(hx, hy);
    u.focus.value = this.focus;
    u.aspect.value = camera.aspect;
    this.draw(this.final, null);
  }

  private pass(uniforms: Uniforms, frag: string, o: THREE.ShaderMaterialParameters = {}) {
    return new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    const r = this.renderer, clear = r.autoClear;
    this.quad.material = m;
    r.autoClear = false;
    r.setRenderTarget(to);
    r.render(this.scene, this.cam);
    r.autoClear = clear;
  }

  /** Zwischenbilder an die Größe der Spielfläche anpassen */
  private fit() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.main && s.equals(this.size)) return;
    this.release();
    this.size.copy(s);
    const target = (k: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(s.x / k)), Math.max(1, Math.round(s.y / k)), { depthBuffer: false, type: THREE.HalfFloatType, ...o });
    // auf sehr feinen Bildschirmen reicht weniger Kantenglättung
    this.main = target(1, { depthBuffer: true, samples: this.renderer.getPixelRatio() > 1.4 ? 2 : 4, depthTexture: new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType) });
    const gray = { type: THREE.UnsignedByteType, format: THREE.RedFormat };
    this.half = { ao: target(2, gray), aoBlur: target(2, gray), soft: target(2) };
    this.mips = Array.from({ length: LEVELS }, (_, i) => target(2 ** (i + 1)));
  }

  private release() {
    this.main?.depthTexture?.dispose();
    for (const t of [this.main, ...Object.values(this.half ?? {}), ...this.mips]) t?.dispose();
    this.main = this.half = null;
    this.mips = [];
  }

  /** Ausschalten gibt auch den Grafikspeicher frei */
  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.release();
  }
}
