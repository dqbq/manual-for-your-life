import { chromium } from 'playwright';
import fs from 'fs';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:4173/?quality=performance', { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => !!window.__film && window.__film.state?.ready, null, { timeout: 120000 });
await page.waitForTimeout(2500);
fs.writeFileSync('shots/v-title.png', await page.screenshot());
console.log('title ok');
// scarf finale
await page.evaluate(() => window.__film.seek(77.4));
await page.waitForTimeout(1800);
fs.writeFileSync('shots/v-scarf.png', await page.screenshot());
console.log('scarf ok');
// craft panel
await page.keyboard.press('c');
await page.waitForTimeout(900);
fs.writeFileSync('shots/v-craft.png', await page.screenshot());
console.log('craft ok');
// capture mode via button inside panel: click Capture mode
const btn = page.getByRole('button', { name: /Capture mode/i });
await btn.click();
await page.waitForTimeout(1200);
const cap = await page.evaluate(() => ({ captureMode: window.__film.state.captureMode, aspect: window.__film.state.aspect, rw: window.__film.state.renderWidth, rh: window.__film.state.renderHeight }));
console.log('capture state', JSON.stringify(cap));
fs.writeFileSync('shots/v-capture.png', await page.screenshot());
// exit capture with Escape? capture mode hides panels; use evaluate to toggle off via engine
await page.evaluate(() => window.__film.setCaptureMode(false));
await page.waitForTimeout(600);
// snapshot test
const snap = await page.evaluate(() => { const d = window.__film.snapshotPNG(); return d.slice(0, 30) + ' len=' + d.length; });
console.log('snapshot', snap);
// recording support check
const rec = await page.evaluate(() => ({ hasMR: typeof MediaRecorder !== 'undefined', canvas: !!window.__film.getCanvas(), stream: !!window.__film.getCanvas().captureStream }));
console.log('recorder', JSON.stringify(rec));
console.log('LOGS:', [...new Set(logs)].slice(0, 15).join('\n') || 'none');
await browser.close();
