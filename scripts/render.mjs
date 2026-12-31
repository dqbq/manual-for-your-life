// Deterministic CI frame capture for the film render.
// Usage: node scripts/render.mjs <startFrame> <endFrameExclusive> <outDir>
// Env: URL (default http://127.0.0.1:4173), FPS (24), QUALITY (balanced)
// Frame 0..N-1 map to film time frame/FPS. Title/end cards are captured
// separately when CAPTURE_CARDS=1 (writes title.png / end.png in outDir).
import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const startFrame = Number(process.argv[2] || 0);
const endFrame = Number(process.argv[3] || 1968);
const outDir = process.argv[4] || "frames";
const fps = Number(process.env.FPS || 24);
const quality = process.env.QUALITY || "performance"; // SwiftShader CI: balanced (GTAO+Bokeh at 2MP) times out
const base = process.env.URL || "http://127.0.0.1:4173";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--disable-dev-shm-usage",
    "--force-color-profile=srgb",
  ],
});
const page = await browser.newPage({
  viewport: { width: 540, height: 960 },
  deviceScaleFactor: 2, // screenshot = 1080x1920
});
const logs = [];
page.on("console", (m) => { if (m.type() === "error") logs.push(m.text()); });
page.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));

await page.goto(`${base}/?quality=${quality}&render=1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => !!window.__film && window.__film.state?.ready, null, { timeout: 180000 });
await page.evaluate(async () => {
  await document.fonts.ready;
  window.__film.setFixedRenderSize({ width: 720, height: 1280 }); // internal render; screenshot upscales to 1080x1920
});
await page.waitForTimeout(3000); // sets, textures, fonts settle

const settle = async () => {
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  );
  await page.waitForTimeout(40);
};

if (process.env.CAPTURE_CARDS === "1") {
  await settle();
  fs.writeFileSync(path.join(outDir, "title.png"), await page.screenshot({ timeout: 180000 }));
  console.log("card title.png");
}

let done = 0;
for (let f = startFrame; f < endFrame; f++) {
  const t = f / fps;
  await page.evaluate((tt) => window.__film.seek(tt), t);
  await settle();
  const name = `frame_${String(f).padStart(5, "0")}.jpg`;
  fs.writeFileSync(path.join(outDir, name), await page.screenshot({ type: "jpeg", quality: 93, timeout: 180000 }));
  done++;
  if (done === 1 || done % 48 === 0) console.log(`frames ${startFrame}..${f} done`);
}

if (process.env.CAPTURE_CARDS === "1") {
  await page.evaluate(() => window.__film.showEndCard());
  await page.waitForTimeout(600);
  await settle();
  fs.writeFileSync(path.join(outDir, "end.png"), await page.screenshot({ timeout: 180000 }));
  console.log("card end.png");
}

console.log(`rendered ${done} frames (${startFrame}..${endFrame - 1}) quality=${quality}`);
if (logs.length) console.log("PAGE ERRORS:\n" + [...new Set(logs)].slice(0, 10).join("\n"));
await browser.close();
if (logs.some((l) => l.startsWith("PAGEERROR"))) process.exit(1);
