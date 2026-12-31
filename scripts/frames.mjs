import { chromium } from 'playwright';
import fs from 'fs';

const url = process.env.URL || 'http://127.0.0.1:4173/?quality=performance';
const times = (process.env.TIMES || '').split(',').filter(Boolean).map(Number);
const label = process.env.LABEL || 'f';
const W = Number(process.env.W || 1120), H = Number(process.env.H || 700);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message + '\n' + e.stack));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => !!window.__film && window.__film.state?.ready, null, { timeout: 120000 });
await page.waitForTimeout(2500);
for (const t of times) {
  await page.evaluate((t) => { window.__film.seek(t); }, t);
  await page.waitForTimeout(Number(process.env.SETTLE || 1600));
  const name = `shots/${label}-${String(t).replace('.', '_')}.png`;
  fs.writeFileSync(name, await page.screenshot());
  console.log('shot', name);
}
console.log('LOGS:\n' + [...new Set(logs)].slice(0, 25).join('\n'));
await browser.close();
