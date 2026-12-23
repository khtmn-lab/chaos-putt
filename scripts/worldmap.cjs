// Zeichnet die Weltkarte der Kampagnen aus den Modellen des Spiels: src/worldmap/karte.webp und die Lage der Landschaften.
// Nach Änderungen an Landschaften oder Reihenfolge ausführen:
//   npx vite --port 5199
//   node scripts/worldmap.cjs     (braucht Playwright mit Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SIZE = { width: 1600, height: 1060 };
const OUT = path.join(__dirname, '../src/worldmap');

async function draw({ width, height }) {
  const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => import('/src/three.ts'));
  const { THEMES } = await import('/src/scenery/themes.ts');
  const { prop } = await import('/src/scenery/plants.ts');
  const { landmark } = await import('/src/scenery/landmarks.ts');
  const { mulberry } = await import('/src/scenery/geo.ts');
  const rand = mulberry(77);
  const PLACES = {
    meadow: [-33, -21], autumn: [-2, -25], winter: [31, -22],
    island: [38, 2], desert: [5, 1], sakura: [-31, 3],
    night: [-34, 26], volcano: [-3, 26], reef: [32, 28],
  };
  const SEA = ['island', 'reef'];
  const noise = (x, z) => Math.sin(x * 0.31 + z * 0.13) * 0.5 + Math.sin(z * 0.37 - x * 0.17 + 2) * 0.35 + Math.sin((x + z) * 0.71) * 0.15;
  const smooth = THREE.MathUtils.smoothstep;
  const dist = (id, x, z) => Math.hypot(x - PLACES[id][0], (z - PLACES[id][1]) * 1.15);
  /** Abstand zur Küste, positiv = Land */
  const land = (x, z) => {
    let d = -99;
    for (const id in PLACES) if (!SEA.includes(id)) d = Math.max(d, 18.5 - dist(id, x, z));
    d = Math.max(d, 10.5 - dist('island', x, z));
    return d + noise(x, z) * 2.4;
  };
  const near = (x, z) => {
    const list = Object.keys(PLACES).map((id) => [id, dist(id, x + noise(z, x) * 3, z + noise(x, z) * 3) - (id === 'island' ? -4 : 0)]);
    return list.sort((a, b) => a[1] - b[1]);
  };
  const reef = (x, z) => smooth(15 - dist('reef', x, z) + noise(x, z) * 3, 0, 5);
  const ground = (x, z) => {
    const l = land(x, z);
    const h = l > 0 ? smooth(l, 0, 2.2) * 1.5 + smooth(l, 2, 8) * (0.5 + noise(x * 0.8, z * 0.8) * 0.5) : Math.max(-3, l * 0.7);
    return l > 0 ? h : Math.max(h, -3 + reef(x, z) * 2.6);
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2b9fbe);
  const group = new THREE.Group();
  scene.add(group);
  const geo = new THREE.PlaneGeometry(220, 170, 440, 340).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), b = new THREE.Color();
  const theme = (id) => THEMES.find((t) => t.id === id);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, ground(x, z));
    const [[a, da], [o, dob]] = near(x, z);
    const n = noise(x * 1.7, z * 1.7);
    const tone = (id, out) => out.setHex(theme(id).ground[n > 0.25 ? 1 : n < -0.25 ? 2 : 0]);
    tone(a, c).lerp(tone(o, b), 0.5 * (1 - smooth(dob - da, 0, 3)));
    const l = land(x, z);
    if (l < 1.3) c.lerp(b.setHex(0xead9a4), 1 - smooth(l, 0.6, 1.3));
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.receiveShadow = true;
  group.add(terrain);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 300).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2f9fc4, transparent: true, opacity: 0.62 }));
  sea.receiveShadow = true;
  group.add(sea);

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const put = (g, m, x, z, s, yaw, y = ground(x, z)) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y - 0.05, z);
    mesh.scale.setScalar(s);
    mesh.rotation.y = yaw;
    mesh.castShadow = m === mat;
    mesh.receiveShadow = m === mat;
    group.add(mesh);
    return mesh;
  };
  const taken = [];
  const free = (x, z, r) => taken.every((t) => Math.hypot(t[0] - x, t[1] - z) > t[2] + r);
  const ids = Object.keys(PLACES);
  // Platz für die Schilder und den Weg dazwischen freihalten
  for (const id of ids) taken.push([...PLACES[id], 3.6]);
  ids.slice(1).forEach((id, i) => {
    const [p, q] = [PLACES[ids[i]], PLACES[id]];
    for (let k = 0.1; k < 1; k += 0.05) taken.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, 1.1]);
  });
  const pick = (mix) => {
    let k = rand() * mix.reduce((a, [, w]) => a + w, 0);
    for (const [kind, w] of mix) if ((k -= w) <= 0) return kind;
    return mix[0][0];
  };
  for (const id of ids) {
    const t = theme(id);
    const [px, pz] = PLACES[id];
    const mine = (x, z) => near(x, z)[0][0] === id && (id === 'reef' ? reef(x, z) > 0.7 && land(x, z) < -1 : land(x, z) > 1.4);
    const spot = (r, tries, max = 17) => {
      for (let i = 0; i < tries; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * max;
        const x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
        if (mine(x, z) && free(x, z, r)) return [x, z];
      }
      return null;
    };
    // Wahrzeichen hinter dem Schild
    const marks = id === 'volcano' ? ['volcano', ...t.landmarks.filter((k) => k !== 'volcano')] : t.landmarks;
    marks.slice(0, id === 'island' ? 2 : 3).forEach((kind, i) => {
      const lm = landmark(kind);
      const s = Math.min(1.15, 5 / lm.r) * (i ? 0.8 : 1.1);
      for (let k = 0; k < 200; k++) {
        const x = px + (rand() - 0.5) * 22, z = pz - 3 - rand() * 9 + (i ? rand() * 16 : 0);
        if (!mine(x, z) || !free(x, z, lm.r * s * 0.8)) continue;
        taken.push([x, z, lm.r * s * 0.8]);
        const yaw = (rand() - 0.5) * 1.2;
        const body = put(lm.body, mat, x, z, s, yaw);
        if (lm.glow) put(lm.glow, glow, x, z, s, yaw);
        if (lm.spin) {
          const rotor = new THREE.Mesh(lm.spin.geo, lm.spin.glow ? glow : mat);
          rotor.position.set(...lm.spin.at);
          rotor.rotation[lm.spin.axis ?? 'z'] = 0.4;
          body.add(rotor);
        }
        break;
      }
    });
    const add = (kind, r, scale) => {
      const s = spot(r, 40);
      if (!s) return;
      taken.push([...s, r]);
      const model = prop(kind);
      const k = scale * (0.85 + rand() * 0.35), yaw = rand() * Math.PI * 2;
      put(model.variants[Math.floor(rand() * model.variants.length)], mat, ...s, k, yaw);
      if (model.glow) put(model.glow, glow, ...s, k, yaw);
    };
    const size = (t.treeScale ?? 1) * 0.85;
    for (let i = 0; i < 5; i++) add(t.wayside[i % t.wayside.length], 1, 1.5);
    for (let i = 0; i < (id === 'desert' ? 22 : 60); i++) add(pick(t.trees), 0.95, size);
    for (let i = 0; i < 30; i++) add(pick(t.under), 0.45, 1);
  }

  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a8a70, 1.5));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
  sun.position.set(-45, 75, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 65, bottom: -65, far: 220 });
  sun.shadow.normalBias = 0.1;
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(22.8, width / height, 10, 600);
  camera.position.set(0, 150, 122);
  camera.lookAt(0, 0, 3.6);
  camera.updateMatrixWorld();
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.render(scene, camera);
  const at = {};
  for (const id of ids) {
    const v = new THREE.Vector3(PLACES[id][0], Math.max(0, ground(...PLACES[id])), PLACES[id][1]).project(camera);
    at[id] = [+((v.x + 1) * 50).toFixed(1), +((1 - v.y) * 50).toFixed(1)];
  }
  return { url: renderer.domElement.toDataURL('image/webp', 0.82), at };
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', (e) => console.error(e.message));
  await page.addInitScript(() => (window.requestAnimationFrame = () => 0));
  await page.goto('http://127.0.0.1:5199/?debug');
  await page.waitForFunction(() => window.cp);
  // dieselbe three-Fassung wie das Spiel, sonst passen die Modelle nicht dazu
  const three = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => /deps\/three\.js/.test(n)));
  const { url, at } = await page.evaluate(`(${draw.toString().replace("import('/node_modules/.vite/deps/three.js').catch(() => import('/src/three.ts'))", `import(${JSON.stringify(three)})`)})(${JSON.stringify(SIZE)})`);
  fs.writeFileSync(path.join(OUT, 'karte.webp'), Buffer.from(url.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(OUT, 'orte.json'), `${JSON.stringify(at)}\n`);
  console.log(Math.round(fs.statSync(path.join(OUT, 'karte.webp')).size / 1024), 'KB', at);
  await browser.close();
})();
