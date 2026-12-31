import { chromium } from 'playwright';
import fs from 'fs';

const url = process.env.URL || 'http://127.0.0.1:4173/?quality=low';
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
try {
  await page.waitForFunction(() => !!window.__film && window.__film.state?.ready, null, { timeout: 120000 });
} catch (e) {
  logs.push('WAIT FAILED: ' + e.message);
}
await page.waitForTimeout(Number(process.env.WAIT || 6000));
const info = await page.evaluate(() => {
  const f = window.__film;
  const c = document.querySelector('canvas');
  let gl = null;
  try { gl = c.getContext('webgl2'); } catch {}
  return {
    hasEngine: !!f,
    state: f ? { ready: f.state.ready, poster: f.state.poster, playing: f.state.playing, shotIndex: f.state.shotIndex, quality: f.state.quality } : null,
    canvas: c ? { w: c.width, h: c.height, clientW: c.clientWidth, clientH: c.clientHeight } : null,
    renderer: gl ? gl.getParameter(gl.RENDERER) : null,
  };
});
console.log(JSON.stringify(info, null, 2));
fs.writeFileSync('shots/poster.png', await page.screenshot());
console.log('LOGS:\n' + logs.slice(0, 40).join('\n'));
await browser.close();
