import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 520 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:4173/?quality=performance', { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__film && window.__film.state?.ready, null, { timeout: 120000 });
await page.waitForTimeout(1500);
await page.evaluate(() => window.__film.seek(77.4));
await page.waitForTimeout(2500);
const out = await page.evaluate(() => {
  const f = window.__film; const d = f.director.d; const w = d.woman; const sim = w.scarfSim;
  const fmt = (v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
  return {
    simVisible: sim.visible, meshVisible: sim.mesh.visible, loopVisible: w.scarfLoop?.visible,
    anchors: sim.anchorsLocal.map(fmt),
    anchorWorld: w.scarfAnchors.map(fmt),
    chest: w.bones.Chest.getWorldPosition(new (Object.getPrototypeOf(w.root.position).constructor)()).toArray().map((n) => +n.toFixed(3)),
    chain0: sim.chains[0].points.map(fmt),
    chain1: sim.chains[1].points.map(fmt),
    widthList: sim.mesh.geometry.getAttribute('position').count,
  };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
