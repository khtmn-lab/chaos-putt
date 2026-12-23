// Erzeugt die Vorschaubilder in src/previews neu. Nach Änderungen an Bahnen ausführen:
//   npm run build && npx vite preview --port 4173
//   node scripts/previews.cjs [kurs-id ...]     (braucht Playwright mit Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SIZE = { width: 480, height: 300 };
/** Loch, das am besten zeigt, worum es geht (sonst das erste) */
const HOLE = { classic: 2, wellen: 5 };

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: SIZE });
  await page.goto('http://localhost:4173/?debug');
  const ids = process.argv.length > 2 ? process.argv.slice(2) : await page.evaluate(() => cp.courseIds);
  for (const id of ids) {
    const url = await page.evaluate(
      ([id, hole]) => {
        const { game } = cp;
        const course = cp.getCourse(id);
        const i = hole ?? 0;
        const def = course.holes[i];
        game.renderer.setAnimationLoop(null);
        game.setScenery(course.theme ? cp.campaignScenery(course.theme, i) : { ...cp.pickScenery(1, 0), theme: cp.THEMES[0] });
        game.showcase(def);
        // Schräg von hinten oben über den Abschlag Richtung Loch
        const [sx, , sz] = def.start;
        const dx = def.cup[0] - sx;
        const dz = def.cup[2] - sz;
        const len = Math.hypot(dx, dz);
        const near = Math.min(len, 24);
        const ux = dx / len;
        const uz = dz / len;
        game.tick();
        const cam = game.camera;
        cam.position.set(sx - ux * near * 0.3 + uz * near * 0.28, def.start[1] + near * 0.42 + 1.5, sz - uz * near * 0.3 - ux * near * 0.28);
        cam.lookAt(sx + ux * near * 0.5, def.start[1], sz + uz * near * 0.5);
        game.placeSun(cam.position.clone().set(sx + ux * near * 0.45, 0, sz + uz * near * 0.45));
        game.renderer.render(game.scene, cam);
        return game.renderer.domElement.toDataURL('image/webp', 0.8);
      },
      [id, HOLE[id]],
    );
    const file = path.join(__dirname, '../src/previews', `${id.replace(':', '-')}.webp`);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log(id, Math.round(fs.statSync(file).size / 1024), 'KB');
  }
  await browser.close();
})();
