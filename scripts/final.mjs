import { chromium } from 'playwright';
import fs from 'fs';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const logs = [];
// --- desktop: stage centered 9:16 ---
let page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, acceptDownloads: true });
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:4173/?quality=performance', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => !!window.__film && window.__film.state?.ready, null, { timeout: 120000 });
await page.waitForTimeout(2500);
const stage = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  const r = c.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), aspect: +(r.width / r.height).toFixed(4) };
});
console.log('stage', JSON.stringify(stage));
fs.writeFileSync('shots/v-desktop.png', await page.screenshot());
// --- end card ---
await page.evaluate(() => { window.__film.seek(80.6); window.__film.play(); });
await page.waitForTimeout(5000);
console.log('ended?', await page.evaluate(() => window.__film.state.ended));
fs.writeFileSync('shots/v-end.png', await page.screenshot());
// --- recording: start, let it run 4s, stop via Escape, expect download ---
await page.evaluate(() => window.__film.restart());
await page.waitForTimeout(600);
await page.keyboard.press('c');
await page.waitForTimeout(700);
const dlPromise = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
await page.getByRole('button', { name: /Record WebM/i }).click();
await page.waitForTimeout(4000);
await page.keyboard.press('Escape');
const dl = await dlPromise;
if (dl) {
  const path = 'shots/v-recording.webm';
  await dl.saveAs(path);
  const size = fs.statSync(path).size;
  console.log('download OK', dl.suggestedFilename(), 'bytes=', size);
} else {
  console.log('download: NONE (recorder may still be running or unsupported)');
}
console.log('LOGS:', [...new Set(logs)].slice(0, 12).join('\n') || 'none');
await browser.close();
