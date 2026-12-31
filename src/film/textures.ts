import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import { hash } from "./core";

export const FONT_SERIF = '"Instrument Serif", "Cormorant Garamond", Georgia, "Times New Roman", serif';
export const FONT_UI = '"Inter", "Helvetica Neue", Arial, sans-serif';
export const FONT_HAND = '"Caveat", "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive';
export const FONT_MONO = '"Courier New", Courier, monospace';

export type C2D = CanvasRenderingContext2D;

export const makeCanvas = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  return { canvas, ctx };
};

export const toTexture = (canvas: HTMLCanvasElement, opts: { repeat?: [number, number]; wrap?: boolean; srgb?: boolean } = {}) => {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? "" : SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  if (opts.wrap !== false) {
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
  }
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  return tex;
};

const grain = (ctx: C2D, w: number, h: number, amount: number, seed = 1, dark = true) => {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (hash(i * 0.013 + seed) - 0.5) * amount * 255;
    const v = dark ? -Math.abs(n) : n;
    d[i] = Math.max(0, Math.min(255, d[i] + v));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v));
  }
  ctx.putImageData(img, 0, 0);
};

const roundRect = (ctx: C2D, x: number, y: number, w: number, h: number, r: number) => {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
};

const trackedText = (ctx: C2D, text: string, x: number, y: number, spacing: number, align: "left" | "center" | "right" = "left") => {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  let cx = align === "left" ? x : align === "center" ? x - total / 2 : x - total;
  ctx.textAlign = "left";
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i];
  });
};

/* ------------------------------------------------------------------ */
/*  Shared textures                                                    */
/* ------------------------------------------------------------------ */

export const makeWoodFloorTexture = () => {
  const { canvas, ctx } = makeCanvas(1024, 1024);
  const cols = 6;
  const pw = 1024 / cols;
  ctx.fillStyle = "#8a5f3b";
  ctx.fillRect(0, 0, 1024, 1024);
  for (let c = 0; c < cols; c++) {
    const shades = ["#8e6039", "#986a41", "#835633", "#a17046", "#8a5a35", "#95653d"];
    ctx.fillStyle = shades[c % shades.length];
    ctx.fillRect(c * pw, 0, pw, 1024);
    for (let i = 0; i < 90; i++) {
      const x = c * pw + hash(c * 71 + i) * pw;
      const y0 = hash(c * 13 + i * 7) * 1024;
      const len = 60 + hash(i * 3 + c) * 240;
      ctx.strokeStyle = `rgba(${60 + hash(i) * 40}, ${36 + hash(i) * 24}, 18, ${0.05 + hash(i * 2) * 0.1})`;
      ctx.lineWidth = 1 + hash(i + c) * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x + 5, y0 + len * 0.3, x - 4, y0 + len * 0.6, x + 2, y0 + len);
      ctx.stroke();
    }
    // board end seams
    for (let k = 0; k < 2; k++) {
      const y = ((k + (c % 2) * 0.5) / 2) * 1024 + 40;
      ctx.strokeStyle = "rgba(35, 20, 10, 0.35)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c * pw, y);
      ctx.lineTo((c + 1) * pw, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(30, 17, 8, 0.5)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(c * pw, 0);
    ctx.lineTo(c * pw, 1024);
    ctx.stroke();
  }
  grain(ctx, 1024, 1024, 0.07, 3);
  return toTexture(canvas, { repeat: [4, 3] });
};

export const makeRugTexture = () => {
  const { canvas, ctx } = makeCanvas(768, 512);
  ctx.fillStyle = "#7c3f32";
  ctx.fillRect(0, 0, 768, 512);
  // border
  ctx.strokeStyle = "#e5d3b3";
  ctx.lineWidth = 16;
  ctx.strokeRect(22, 22, 724, 468);
  ctx.strokeStyle = "#2c4d4a";
  ctx.lineWidth = 7;
  ctx.strokeRect(44, 44, 680, 424);
  // pattern field
  const n = 5;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      const cx = 130 + i * 128;
      const cy = 128 + j * 128;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = (i + j) % 2 === 0 ? "#d9a45b" : "#dfd0b4";
      ctx.fillRect(-42, -42, 84, 84);
      ctx.fillStyle = "#2c4d4a";
      ctx.fillRect(-22, -22, 44, 44);
      ctx.fillStyle = "#b95a3e";
      ctx.fillRect(-9, -9, 18, 18);
      ctx.restore();
    }
  }
  // dye wear
  for (let i = 0; i < 24; i++) {
    const x = hash(i * 7 + 2) * 768;
    const y = hash(i * 11 + 5) * 512;
    const r = 40 + hash(i) * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(40, 24, 18, 0.16)");
    g.addColorStop(1, "rgba(40, 24, 18, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  grain(ctx, 768, 512, 0.08, 8);
  return toTexture(canvas);
};

export const makeTerrazzoTexture = () => {
  const { canvas, ctx } = makeCanvas(1024, 1024);
  const tiles = 4;
  const s = 1024 / tiles;
  const cols = ["#d8c3a5", "#a8583e", "#dcc9ad", "#2f4b45"];
  // teal / ochre checker with cream accents in a diamond pattern
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const even = (x + y) % 2 === 0;
      ctx.fillStyle = even ? "#e3d3b8" : "#b7634a";
      if (x === 1 && y === 1) ctx.fillStyle = "#2f4b45";
      if (x === 2 && y === 2) ctx.fillStyle = "#d5a44a";
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  // speckles
  for (let i = 0; i < 5200; i++) {
    const x = hash(i * 3.1) * 1024;
    const y = hash(i * 7.7 + 4) * 1024;
    ctx.fillStyle = cols[Math.floor(hash(i + 5) * cols.length)];
    ctx.globalAlpha = 0.2 + hash(i) * 0.35;
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + hash(i + 1) * 4, 1 + hash(i + 2) * 3, hash(i) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // grout
  ctx.strokeStyle = "rgba(70, 54, 42, 0.42)";
  ctx.lineWidth = 5;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * s, 0);
    ctx.lineTo(i * s, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * s);
    ctx.lineTo(1024, i * s);
    ctx.stroke();
  }
  grain(ctx, 1024, 1024, 0.06, 12);
  return toTexture(canvas, { repeat: [2, 2] });
};

export type SkyKind = "night" | "morning" | "golden" | "blue";

export const makeSkyTexture = (kind: SkyKind) => {
  const { canvas, ctx } = makeCanvas(768, 768);
  if (kind === "night") {
    const g = ctx.createLinearGradient(0, 0, 0, 768);
    g.addColorStop(0, "#060b1d");
    g.addColorStop(0.55, "#142443");
    g.addColorStop(1, "#4a3a4a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 768, 768);
    for (let i = 0; i < 260; i++) {
      const x = hash(i * 4.7) * 768;
      const y = hash(i * 9.3 + 2) * 560;
      ctx.fillStyle = `rgba(230, 235, 255, ${0.25 + hash(i) * 0.7})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.5 + hash(i + 4) * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    // moon
    const mg = ctx.createRadialGradient(540, 170, 8, 540, 170, 150);
    mg.addColorStop(0, "rgba(235, 230, 210, 0.95)");
    mg.addColorStop(0.14, "rgba(220, 226, 245, 0.9)");
    mg.addColorStop(0.3, "rgba(140, 170, 230, 0.25)");
    mg.addColorStop(1, "rgba(80, 110, 180, 0)");
    ctx.fillStyle = mg;
    ctx.fillRect(360, 0, 408, 380);
    ctx.fillStyle = "#e9e4d2";
    ctx.beginPath();
    ctx.arc(540, 170, 34, 0, Math.PI * 2);
    ctx.fill();
    // skyline
    ctx.fillStyle = "#070c16";
    for (let i = 0; i < 18; i++) {
      const w = 30 + hash(i * 5.1) * 70;
      const h = 80 + hash(i * 2.7 + 1) * 190;
      const x = i * 44 - 10;
      ctx.fillRect(x, 768 - h, w, h);
      ctx.fillStyle = "rgba(255, 190, 110, 0.8)";
      for (let k = 0; k < 5; k++) {
        if (hash(i * 13 + k) > 0.55) ctx.fillRect(x + 8 + (k % 3) * 16, 768 - h + 18 + Math.floor(k / 3) * 26, 7, 10);
      }
      ctx.fillStyle = "#070c16";
    }
  } else if (kind === "golden") {
    const g = ctx.createLinearGradient(0, 0, 0, 768);
    g.addColorStop(0, "#7fa6c8");
    g.addColorStop(0.35, "#f0c48f");
    g.addColorStop(0.68, "#f6a55c");
    g.addColorStop(1, "#d97a48");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 768, 768);
    // sun
    const sg = ctx.createRadialGradient(560, 470, 4, 560, 470, 260);
    sg.addColorStop(0, "rgba(255, 249, 220, 1)");
    sg.addColorStop(0.12, "rgba(255, 224, 150, 0.95)");
    sg.addColorStop(0.45, "rgba(255, 170, 90, 0.35)");
    sg.addColorStop(1, "rgba(255, 150, 80, 0)");
    ctx.fillStyle = sg;
    ctx.fillRect(280, 190, 488, 578);
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath();
    ctx.arc(560, 470, 34, 0, Math.PI * 2);
    ctx.fill();
    // clouds
    for (let i = 0; i < 16; i++) {
      const x = hash(i * 3.3) * 768;
      const y = 60 + hash(i * 8.1 + 2) * 280;
      const r = 30 + hash(i) * 70;
      const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
      cg.addColorStop(0, "rgba(255, 238, 220, 0.35)");
      cg.addColorStop(1, "rgba(255, 220, 190, 0)");
      ctx.fillStyle = cg;
      ctx.fillRect(x - r, y - r * 0.6, r * 2, r * 1.2);
    }
    // city silhouette
    ctx.fillStyle = "rgba(96, 60, 44, 0.9)";
    for (let i = 0; i < 14; i++) {
      const w = 40 + hash(i * 6.2) * 80;
      const h = 110 + hash(i * 3.9 + 3) * 170;
      const x = i * 58 - 20;
      ctx.fillRect(x, 768 - h, w, h);
      ctx.fillStyle = "rgba(255, 210, 140, 0.75)";
      for (let k = 0; k < 6; k++) if (hash(i * 17 + k * 3) > 0.5) ctx.fillRect(x + 10 + (k % 2) * 22, 768 - h + 20 + Math.floor(k / 2) * 28, 9, 14);
      ctx.fillStyle = "rgba(96, 60, 44, 0.9)";
    }
  } else {
    // bright morning / blue sky
    const warm = kind === "morning";
    const g = ctx.createLinearGradient(0, 0, 0, 768);
    if (warm) {
      g.addColorStop(0, "#8db7e2");
      g.addColorStop(0.5, "#c4d9ea");
      g.addColorStop(0.8, "#f3d9b5");
      g.addColorStop(1, "#e6b184");
    } else {
      g.addColorStop(0, "#4c8dc9");
      g.addColorStop(0.55, "#7fb2de");
      g.addColorStop(1, "#c6dfea");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 768, 768);
    if (warm) {
      const sg = ctx.createRadialGradient(600, 200, 6, 600, 200, 260);
      sg.addColorStop(0, "rgba(255, 248, 226, 0.98)");
      sg.addColorStop(0.18, "rgba(255, 228, 170, 0.7)");
      sg.addColorStop(1, "rgba(255, 200, 140, 0)");
      ctx.fillStyle = sg;
      ctx.fillRect(340, 0, 428, 470);
    }
    for (let i = 0; i < 22; i++) {
      const x = hash(i * 4.1 + (warm ? 2 : 9)) * 768;
      const y = 70 + hash(i * 7.9 + 3) * 330;
      const r = 40 + hash(i + 1) * 90;
      const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
      const a = warm ? 0.34 : 0.42;
      cg.addColorStop(0, `rgba(255, 252, 246, ${a})`);
      cg.addColorStop(1, "rgba(255, 250, 244, 0)");
      ctx.fillStyle = cg;
      ctx.fillRect(x - r, y - r * 0.55, r * 2, r * 1.1);
    }
    // soft skyline far away
    ctx.fillStyle = warm ? "rgba(110, 92, 84, 0.72)" : "rgba(98, 118, 138, 0.55)";
    for (let i = 0; i < 16; i++) {
      const w = 34 + hash(i * 5.6) * 70;
      const h = 70 + hash(i * 2.2 + 7) * 150;
      ctx.fillRect(i * 50 - 12, 768 - h, w, h);
    }
  }
  return toTexture(canvas, { wrap: false });
};

export const makeMenuTexture = () => {
  const { canvas, ctx } = makeCanvas(640, 800);
  ctx.fillStyle = "#c7b08d";
  ctx.fillRect(0, 0, 640, 800);
  roundRect(ctx, 22, 22, 596, 756, 12);
  ctx.fillStyle = "#1e2b28";
  ctx.fill();
  // chalk dust
  for (let i = 0; i < 900; i++) {
    const x = 30 + hash(i * 2.2) * 580;
    const y = 30 + hash(i * 5.4 + 2) * 740;
    ctx.fillStyle = `rgba(230, 238, 228, ${hash(i) * 0.06})`;
    ctx.fillRect(x, y, 3 + hash(i + 2) * 10, 1.5);
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#f0e7d2";
  ctx.font = `600 68px ${FONT_SERIF}`;
  ctx.fillText("Today's little joys", 320, 128);
  ctx.font = `500 28px ${FONT_UI}`;
  ctx.fillStyle = "#d9a35a";
  ctx.fillText("— COFFEE &  THINGS —", 320, 172);
  const items: [string, string][] = [
    ["filter coffee", "3"],
    ["flat white", "4"],
    ["cortado", "3.5"],
    ["cardamom chai", "4"],
    ["hot chocolate", "4.5"],
    ["butter croissant", "3"],
    ["almond cake", "4"],
    ["cheese toastie", "6"],
  ];
  ctx.font = `500 38px ${FONT_HAND}`;
  items.forEach(([name, price], i) => {
    const y = 252 + i * 62;
    ctx.textAlign = "left";
    ctx.fillStyle = "#efe6d1";
    ctx.fillText(name, 88, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#e0b467";
    ctx.fillText(price, 556, y);
    ctx.strokeStyle = "rgba(240, 232, 210, 0.2)";
    ctx.setLineDash([3, 9]);
    ctx.beginPath();
    ctx.moveTo(110 + ctx.measureText(name).width, y - 8);
    ctx.lineTo(520, y - 8);
    ctx.stroke();
    ctx.setLineDash([]);
  });
  ctx.textAlign = "center";
  ctx.font = `500 32px ${FONT_HAND}`;
  ctx.fillStyle = "#e2c08d";
  ctx.fillText("stay a while, the rain isn't due till four", 320, 742);
  return toTexture(canvas, { wrap: false });
};

export const makePosterTexture = (kind: number) => {
  const { canvas, ctx } = makeCanvas(512, 680);
  const bgs = ["#e4d1ad", "#1f3f3b", "#d5a044"];
  ctx.fillStyle = bgs[kind % 3];
  ctx.fillRect(0, 0, 512, 680);
  if (kind % 3 === 0) {
    ctx.fillStyle = "#b5583a";
    ctx.beginPath();
    ctx.arc(256, 280, 150, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#1f3f3b";
    ctx.beginPath();
    ctx.arc(256, 280, 92, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#1c1917";
    for (let i = 0; i < 5; i++) ctx.fillRect(176 + i * 40, 300, 12, 170);
    ctx.textAlign = "center";
    ctx.font = `italic 500 56px ${FONT_SERIF}`;
    ctx.fillText("Ritual", 256, 590);
    ctx.font = `500 20px ${FONT_UI}`;
    ctx.fillText("Nº 04 — THE MORNING ISSUE", 256, 628);
  } else if (kind % 3 === 1) {
    ctx.strokeStyle = "#e0b467";
    ctx.lineWidth = 6;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(256 + i * 14, 360, 80 + i * 32, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    ctx.fillStyle = "#f0e2c8";
    ctx.beginPath();
    ctx.arc(256, 430, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.font = `600 46px ${FONT_SERIF}`;
    ctx.fillText("Slow", 256, 130);
    ctx.font = `italic 400 30px ${FONT_SERIF}`;
    ctx.fillText("mornings, long evenings", 256, 610);
  } else {
    ctx.fillStyle = "#1f3f3b";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(190 + i * 44, 300 + (i % 2) * 50, 46, 150, (i - 1.5) * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#1c1917";
    ctx.font = `500 58px ${FONT_SERIF}`;
    ctx.fillText("Grow", 256, 600);
  }
  return toTexture(canvas, { wrap: false });
};

export const makeStainTexture = (kind: "shirt" | "shoes" = "shirt") => {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);
  const blobs = kind === "shirt" ? 26 : 34;
  for (let i = 0; i < blobs; i++) {
    const a = hash(i * 3.1 + 1) * Math.PI * 2;
    const rr = Math.pow(hash(i * 7.7), 0.7) * (kind === "shirt" ? 150 : 180);
    const x = 256 + Math.cos(a) * rr * (kind === "shirt" ? 0.8 : 1.2);
    const y = 290 + Math.sin(a) * rr * (kind === "shirt" ? 1.1 : 0.55);
    const r = 14 + hash(i * 2.3) * 46;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, "rgba(72, 38, 20, 0.96)");
    g.addColorStop(0.6, "rgba(99, 55, 28, 0.82)");
    g.addColorStop(1, "rgba(120, 70, 36, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (kind === "shirt") {
    // central soak
    const g = ctx.createRadialGradient(256, 250, 10, 256, 250, 160);
    g.addColorStop(0, "rgba(88, 47, 24, 0.9)");
    g.addColorStop(0.7, "rgba(112, 64, 34, 0.5)");
    g.addColorStop(1, "rgba(112, 64, 34, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(40, 20, 432, 472);
    for (let i = 0; i < 9; i++) {
      ctx.strokeStyle = "rgba(84, 44, 22, 0.72)";
      ctx.lineWidth = 8 + hash(i) * 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      const x = 170 + hash(i * 2.1) * 180;
      ctx.moveTo(x, 330 + hash(i) * 60);
      ctx.quadraticCurveTo(x + 10, 400 + hash(i + 3) * 50, x - 6, 430 + hash(i + 5) * 55);
      ctx.stroke();
    }
  }
  return toTexture(canvas, { wrap: false });
};

/* ------------------------------------------------------------------ */
/*  Manual: cover and page spreads                                     */
/* ------------------------------------------------------------------ */

export const PAGE_W = 720;
export const PAGE_H = 960;

export type SpreadId =
  | "closed"
  | "night"
  | "today"
  | "stairs"
  | "umbrella"
  | "index"
  | "cafeWords"
  | "blank";

export interface SpreadState {
  spread: SpreadId;
  smudge?: number;
  erase?: number;
  hello?: number;
}

const paperCache = new Map<string, HTMLCanvasElement>();

const paintPaper = (ctx: C2D, side: "L" | "R", seed: number, blank: boolean) => {
  const g = ctx.createLinearGradient(0, 0, PAGE_W, PAGE_H);
  g.addColorStop(0, side === "L" ? "#e4d7bd" : "#e8dcc5");
  g.addColorStop(0.55, "#e6dac3");
  g.addColorStop(1, side === "L" ? "#dccdaf" : "#e2d4ba");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  // paper fibres & mottling
  for (let i = 0; i < 140; i++) {
    const x = hash(i * 3.2 + seed) * PAGE_W;
    const y = hash(i * 7.1 + seed * 2) * PAGE_H;
    const r = 30 + hash(i) * 160;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(160, 128, 86, ${0.025 + hash(i + 3) * 0.035})`);
    rg.addColorStop(1, "rgba(160, 128, 86, 0)");
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  grain(ctx, PAGE_W, PAGE_H, 0.05, seed + 4);
  // binding shadow at the gutter, fading across the page
  const inner = side === "L" ? PAGE_W : 0;
  const gg = ctx.createLinearGradient(inner, 0, inner + (side === "L" ? -150 : 150), 0);
  gg.addColorStop(0, "rgba(70, 45, 24, 0.34)");
  gg.addColorStop(1, "rgba(70, 45, 24, 0)");
  ctx.fillStyle = gg;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  // deckled edge
  ctx.strokeStyle = "rgba(120, 92, 58, 0.25)";
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, PAGE_W - 28, PAGE_H - 28);
  if (blank) {
    // faint show-through of the other side
    for (let i = 0; i < 26; i++) {
      const y = 130 + i * 26;
      ctx.fillStyle = `rgba(120, 96, 68, ${0.012 + (i % 3) * 0.006})`;
      ctx.fillRect(100, y, 420 + hash(i) * 100, 5 + hash(i + 1) * 4);
    }
  }
};

const paper = (ctx: C2D, side: "L" | "R", seed: number, blank = false) => {
  const key = `${side}-${seed}-${blank ? 1 : 0}`;
  let base = paperCache.get(key);
  if (!base) {
    const made = makeCanvas(PAGE_W, PAGE_H);
    paintPaper(made.ctx, side, seed, blank);
    base = made.canvas;
    paperCache.set(key, base);
  }
  ctx.drawImage(base, 0, 0);
};

const printedHead = (ctx: C2D, text: string, left: number, y = 146) => {
  ctx.fillStyle = "#43382c";
  ctx.font = `600 24px ${FONT_UI}`;
  trackedText(ctx, text, left, y, 5);
  ctx.strokeStyle = "rgba(67, 56, 44, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, y + 24);
  ctx.lineTo(left + 480, y + 24);
  ctx.stroke();
};

const printed = (ctx: C2D, text: string, x: number, y: number, size = 42, opts: { italic?: boolean; alpha?: number } = {}) => {
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 0.94;
  ctx.fillStyle = "#3b3227";
  ctx.textAlign = "left";
  ctx.font = `${opts.italic ? "italic " : ""}500 ${size}px ${FONT_SERIF}`;
  ctx.fillText(text, x, y);
  ctx.restore();
};

const smallPrinted = (ctx: C2D, text: string, x: number, y: number, size = 24, alpha = 0.72) => {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#4a3d2f";
  ctx.textAlign = "left";
  ctx.font = `500 ${size}px ${FONT_UI}`;
  ctx.fillText(text, x, y);
  ctx.restore();
};

export const handWidth = (ctx: C2D, text: string, size: number) => {
  ctx.save();
  ctx.font = `600 ${size}px ${FONT_HAND}`;
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width * 1.01;
  ctx.restore();
  return w;
};

/** pencil / handwriting with gentle per-letter jitter */
const hand = (
  ctx: C2D,
  text: string,
  x: number,
  y: number,
  size: number,
  opts: { angle?: number; alpha?: number; color?: string; seed?: number; align?: "left" | "center"; jitter?: number } = {}
) => {
  const angle = opts.angle ?? -0.03;
  const alpha = opts.alpha ?? 0.86;
  const seed = opts.seed ?? 1;
  const jitter = opts.jitter ?? 1;
  ctx.save();
  ctx.font = `600 ${size}px ${FONT_HAND}`;
  ctx.textBaseline = "alphabetic";
  const total = handWidth(ctx, text, size);
  let cx = opts.align === "center" ? x - total / 2 : x;
  ctx.translate(0, 0);
  ctx.rotate(angle);
  let idx = 0;
  for (const ch of text) {
    ctx.save();
    const w = ctx.measureText(ch).width * 1.01;
    const dy = (hash(seed * 3.7 + idx * 5.1) - 0.5) * size * 0.055 * jitter;
    const rot = (hash(seed * 9.1 + idx * 2.3) - 0.5) * 0.09 * jitter;
    ctx.translate(cx + w / 2, y + dy);
    ctx.rotate(rot);
    ctx.fillStyle = opts.color ?? "#4b4b4e";
    ctx.globalAlpha = alpha * (0.86 + hash(seed + idx) * 0.14);
    ctx.shadowColor = "rgba(70, 68, 66, 0.35)";
    ctx.shadowBlur = size * 0.03;
    ctx.textAlign = "center";
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    cx += w;
    idx++;
  }
  ctx.restore();
  return total;
};

const doodleMoon = (ctx: C2D, x: number, y: number, r: number) => {
  ctx.save();
  ctx.strokeStyle = "rgba(75, 75, 78, 0.6)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, 0.4, Math.PI * 1.75);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + r * 0.55, y - r * 0.15, r * 0.72, 1.7, 4.7);
  ctx.stroke();
  ctx.restore();
};

const doodleUmbrella = (ctx: C2D, cx: number, cy: number, s: number) => {
  ctx.save();
  ctx.strokeStyle = "rgba(66, 56, 44, 0.8)";
  ctx.lineWidth = s * 0.035;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.52, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy + s * 0.8);
  ctx.quadraticCurveTo(cx, cy + s * 0.94, cx + s * 0.14, cy + s * 0.9);
  ctx.stroke();
  for (let i = 1; i < 4; i++) {
    const a = Math.PI + (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * s * 0.52, cy + Math.sin(a) * s * 0.52);
    ctx.stroke();
  }
  for (let i = 0; i < 11; i++) {
    const x = cx - s * 0.75 + hash(i * 3.3) * s * 1.5;
    const y = cy + s * (0.95 + hash(i + 4) * 0.25);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - s * 0.06, y + s * 0.14);
    ctx.stroke();
  }
  ctx.restore();
};

const doodleStairs = (ctx: C2D, x: number, y: number, s: number) => {
  ctx.save();
  ctx.strokeStyle = "rgba(66, 56, 44, 0.65)";
  ctx.lineWidth = s * 0.04;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * s * 0.22, y + i * s * 0.2);
    ctx.lineTo(x + i * s * 0.22, y + (i + 1) * s * 0.2);
    ctx.lineTo(x + (i + 1) * s * 0.22, y + (i + 1) * s * 0.2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - s * 0.1, y);
  ctx.lineTo(x + s * 1.5, y + s * 1.2);
  ctx.stroke();
  ctx.restore();
};

const renderCafeRight = (ctx: C2D, st: SpreadState) => {
  const size = 96;
  const erase = st.erase ?? 0;
  const hello = st.hello ?? 0;
  const smudge = st.smudge ?? 0;
  const baseline = 498;
  const full = "he says nothing.";
  const prefix = "he says ";
  const word = "nothing.";
  const fullW = handWidth(ctx, full, size);
  const startX = (PAGE_W - fullW) / 2 + 4;
  const preW = handWidth(ctx, prefix, size);
  const wordW = handWidth(ctx, word, size);

  // a couple of faint erased-pencil ghosts below
  ctx.save();
  ctx.globalAlpha = 0.05;
  hand(ctx, "what if you did.", startX + 6, 800, 58, { seed: 21, angle: -0.05, align: "left", jitter: 1.4 });
  ctx.restore();

  if (erase < 1) {
    hand(ctx, prefix, startX, baseline, size, { seed: 3, angle: -0.04, align: "left" });
    // clip word for partial erase
    ctx.save();
    ctx.beginPath();
    ctx.rect(startX + preW - 4, baseline - 140, wordW + 8, 240);
    ctx.clip();
    hand(ctx, word, startX + preW, baseline + 3, size, { seed: 8, angle: -0.035, align: "left" });
    ctx.restore();
    if (erase > 0) {
      // eraser covering from the left across "nothing"
      ctx.save();
      ctx.beginPath();
      ctx.rect(startX + preW - 10, baseline - 110, wordW + 20, 190);
      ctx.clip();
      const p = erase;
      const x0 = startX + preW - 24;
      const span = (wordW + 58) * p;
      for (let i = 0; i < 8; i++) {
        const yy = baseline - 84 + i * 22;
        const sw = 26 + (i % 2) * 10;
        ctx.strokeStyle = `rgba(244, 236, 220, ${0.94})`;
        ctx.lineWidth = sw;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, yy + Math.sin(i * 1.7) * 7);
        ctx.bezierCurveTo(x0 + span * 0.3, yy - 12, x0 + span * 0.66, yy + 14, x0 + span, yy + (i % 2 ? 8 : -6));
        ctx.stroke();
      }
      // graphite dust left in the paper
      ctx.globalAlpha = 0.16 * (1 - p);
      hand(ctx, word, startX + preW - 6, baseline + 4, size, { seed: 9, angle: -0.035, align: "left", jitter: 1.6, alpha: 0.5 });
      ctx.restore();
    }
  } else {
    hand(ctx, prefix, startX, baseline, size, { seed: 3, angle: -0.04, align: "left" });
    if (hello > 0) {
      const target = "hello.";
      const count = Math.min(target.length, Math.ceil(hello));
      const partial = target.slice(0, count);
      hand(ctx, partial, startX + preW + 2, baseline + 2, size * 1.04, {
        seed: 17,
        angle: -0.06,
        align: "left",
        jitter: 1.25,
        alpha: 0.95,
      });
      // resting pencil point dot beneath the last letter
      if (count < target.length) {
        const w = handWidth(ctx, partial, size * 1.04);
        ctx.fillStyle = "rgba(70, 68, 66, 0.7)";
        ctx.beginPath();
        ctx.arc(startX + preW + 4 + w + 5, baseline - 6, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // soft eraser crumb shadow
    ctx.fillStyle = "rgba(120, 102, 82, 0.07)";
    ctx.beginPath();
    ctx.ellipse(startX + preW + wordW * 0.45, baseline - 14, wordW * 0.5, 56, -0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // smudge (thumb) reveals left → right
  if (smudge > 0.001 && erase < 0.05) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(startX + preW - 20, baseline - 120, (wordW + 44) * Math.min(1, smudge * 1.15), 210);
    ctx.clip();
    for (let pass = 0; pass < 7; pass++) {
      ctx.globalAlpha = 0.08 + smudge * 0.08;
      ctx.fillStyle = "#6d6a66";
      const yy = baseline - 44 + pass * 11;
      ctx.beginPath();
      ctx.ellipse(startX + preW + wordW * 0.5 + (pass - 3) * 12, yy, wordW * 0.62, 12 + pass * 1.5, -0.035, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.22 * smudge;
    hand(ctx, word, startX + preW + 14 * smudge, baseline + 4, size, { seed: 8, angle: -0.035, align: "left", alpha: 0.4 });
    ctx.globalAlpha = 0.14 * smudge;
    hand(ctx, word, startX + preW - 18 * smudge, baseline + 7, size, { seed: 8, angle: -0.035, align: "left", alpha: 0.4 });
    ctx.restore();
  }
};

export const drawManualPage = (ctx: C2D, side: "L" | "R", st: SpreadState) => {
  const { spread } = st;
  paper(ctx, side, spread === "night" ? 3 : spread === "today" ? 7 : spread === "index" ? 11 : 5, spread === "blank");
  ctx.save();
  // page clipping
  ctx.beginPath();
  ctx.rect(24, 24, PAGE_W - 48, PAGE_H - 48);
  ctx.clip();

  if (spread === "night") {
    if (side === "L") {
      printedHead(ctx, "PAGE ONE", 100, 152);
      printed(ctx, "Makes loud noises", 96, 352, 58);
      printed(ctx, "at night.", 96, 424, 58);
      printed(ctx, "You will think the house is talking.", 100, 494, 27, { italic: true, alpha: 0.7 });
      hand(ctx, "This is normal.", 112, 640, 104, { seed: 12, angle: -0.045, align: "left" });
      // underline swoosh
      ctx.strokeStyle = "rgba(76, 76, 80, 0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(118, 666);
      ctx.quadraticCurveTo(280, 690, 470, 656);
      ctx.stroke();
      printed(ctx, "Do not adjust the volume.", 100, 852, 30, { italic: true, alpha: 0.66 });
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  2  ·", 520, 910);
    } else {
      printedHead(ctx, "NOTES", 88, 152);
      printed(ctx, "For the hours when the pipes sing", 88, 242, 34, { italic: true });
      hand(ctx, "(it is only the building", 92, 400, 76, { seed: 31, align: "left" });
      hand(ctx, "breathing.)", 132, 482, 76, { seed: 33, align: "left", angle: -0.02 });
      doodleMoon(ctx, 520, 610, 74);
      hand(ctx, "join in, quietly.", 110, 760, 62, { seed: 41, align: "left", angle: -0.03 });
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  3  ·", 600, 910);
    }
  } else if (spread === "today") {
    if (side === "L") {
      printedHead(ctx, "TODAY", 100, 152);
      ctx.fillStyle = "#3b3227";
      ctx.font = `500 136px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.fillText("08:10", 360, 380);
      ctx.font = `500 24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.fillText("TEN PAST EIGHT · IN THE MORNING", 360, 424);
      printed(ctx, "spills coffee", 104, 548, 62);
      printed(ctx, "on his shirt.", 104, 620, 62);
      printed(ctx, "He will laugh about it later.", 104, 718, 30, { italic: true, alpha: 0.7 });
    } else {
      printedHead(ctx, "WHAT TO EXPECT", 88, 152);
      const rows = [
        ["07:56", "the kettle sings"],
        ["08:03", "you answer "],
        ["08:10", "the cup has other ideas"],
        ["08:11", "you laugh. loudly."],
      ];
      rows.forEach(([time, text], i) => {
        const y = 268 + i * 92;
        smallPrinted(ctx, time, 88, y, 26, 0.9);
        printed(ctx, text, 88, y + 44, 36, { italic: i === 3 });
      });
      printed(ctx, "It is only a shirt.", 90, 790, 34, { italic: true, alpha: 0.68 });
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  5  ·", 600, 910);
    }
  } else if (spread === "stairs") {
    if (side === "L") {
      printedHead(ctx, "IF IN DOUBT", 100, 152);
      printed(ctx, "Take the stairs.", 96, 360, 64);
      printed(ctx, "The lift has other plans.", 100, 432, 30, { italic: true, alpha: 0.72 });
      doodleStairs(ctx, 190, 560, 150);
      printed(ctx, "Count them. There are none.", 100, 850, 27, { italic: true, alpha: 0.68 });
    } else {
      printedHead(ctx, "ALSO TODAY", 88, 152);
      printed(ctx, "The stairs are slower.", 88, 300, 46);
      printed(ctx, "Slower is the point.", 88, 366, 46, { italic: true });
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  7  ·", 600, 910);
    }
  } else if (spread === "umbrella") {
    if (side === "L") {
      printedHead(ctx, "WEATHER", 100, 152);
      printed(ctx, "Even under", 96, 336, 62);
      printed(ctx, "a blue sky:", 96, 404, 62);
      printed(ctx, "carry an umbrella.", 96, 520, 62);
      printed(ctx, "By noon the whole street is wet.", 96, 602, 29, { italic: true, alpha: 0.72 });
      printed(ctx, "You will be the only dry thing in it.", 96, 644, 29, { italic: true, alpha: 0.72 });
    } else {
      printedHead(ctx, "WHY", 88, 152);
      doodleUmbrella(ctx, 360, 360, 300);
      printed(ctx, "Someone has to stand out.", 88, 820, 34, { italic: true, alpha: 0.7 });
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  9  ·", 600, 910);
    }
  } else if (spread === "index") {
    if (side === "L") {
      printedHead(ctx, "INDEX", 100, 152);
      const rows: [string, string][] = [
        ["Socks, left", "14"],
        ["Socks, right", "15"],
        ["Tuesday's shirt", "22"],
        ["A reasonable hour", "31"],
        ["What to say", "44"],
        ["What not to say", "45"],
        ["Rain, carried for", "52"],
        ["Coffee, distance from", "61"],
      ];
      rows.forEach(([a, b], i) => {
        const y = 250 + i * 68;
        printed(ctx, a, 96, y, 34);
        ctx.fillStyle = "rgba(67,56,44,0.5)";
        ctx.font = `24px ${FONT_UI}`;
        ctx.textAlign = "right";
        ctx.fillText(b, 562, y);
        ctx.strokeStyle = "rgba(67,56,44,0.26)";
        ctx.setLineDash([2, 8]);
        ctx.beginPath();
        ctx.moveTo(290, y - 8);
        ctx.lineTo(508, y - 8);
        ctx.stroke();
        ctx.setLineDash([]);
      });
      printed(ctx, "For everything else, see today.", 98, 872, 26, { italic: true, alpha: 0.66 });
    } else {
      printedHead(ctx, "SOCKS", 88, 152);
      printed(ctx, "Monday — charcoal", 88, 252, 38);
      printed(ctx, "Tuesday — charcoal", 88, 312, 38);
      printed(ctx, "Wednesday — charcoal", 88, 372, 38);
      printed(ctx, "Thursday — a small rebellion", 88, 432, 38, { italic: true });
      printed(ctx, "Friday — charcoal", 88, 492, 38);
      hand(ctx, "two greys are not a pair.", 96, 660, 72, { seed: 27, align: "left", angle: -0.04 });
      hand(ctx, "check the index.", 132, 742, 72, { seed: 29, align: "left", angle: -0.025 });
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  15  ·", 600, 910);
    }
  } else if (spread === "cafeWords") {
    if (side === "L") {
      printedHead(ctx, "08:14  ·  THE CAFÉ", 100, 152);
      printed(ctx, "A window seat.", 96, 330, 52);
      printed(ctx, "A cup of coffee.", 96, 394, 52);
      printed(ctx, "A woman in a", 96, 502, 52);
      printed(ctx, "yellow scarf", 96, 566, 52, { italic: true });
      printed(ctx, "smiles at you.", 96, 636, 52);
      ctx.strokeStyle = "rgba(76, 76, 80, 0.45)";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(100, 660);
      ctx.quadraticCurveTo(250, 672, 392, 654);
      ctx.stroke();
      smallPrinted(ctx, "What happens next is up to you.", 100, 806, 27, 0.68);
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  86  ·", 520, 910);
    } else {
      printedHead(ctx, "WHAT HE SAYS", 88, 152);
      smallPrinted(ctx, "(written in pencil, in a hurry)", 88, 192, 22, 0.55);
      renderCafeRight(ctx, st);
      ctx.font = `24px ${FONT_UI}`;
      ctx.fillStyle = "rgba(67,56,44,0.65)";
      ctx.textAlign = "center";
      ctx.fillText("·  87  ·", 600, 910);
    }
  } else if (spread === "blank") {
    // genuinely blank, with a faint embossed corner
    ctx.strokeStyle = "rgba(120, 100, 74, 0.07)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(540, 60);
    ctx.quadraticCurveTo(620, 80, 660, 150);
    ctx.stroke();
    ctx.font = `22px ${FONT_UI}`;
    ctx.fillStyle = "rgba(67,56,44,0.36)";
    ctx.textAlign = "center";
    ctx.fillText(side === "L" ? "·  88  ·" : "·  89  ·", side === "L" ? 520 : 600, 910);
  }
  ctx.restore();
};

export const drawManualCover = (ctx: C2D) => {
  const w = PAGE_W;
  const h = PAGE_H;
  ctx.fillStyle = "#c59446";
  ctx.fillRect(0, 0, w, h);
  // cloth weave
  for (let i = 0; i < 2200; i++) {
    const x = hash(i * 1.7) * w;
    const y = hash(i * 3.9 + 2) * h;
    ctx.fillStyle = `rgba(${hash(i) > 0.5 ? 255 : 60}, ${hash(i + 1) > 0.5 ? 210 : 45}, 120, 0.045)`;
    ctx.fillRect(x, y, 2, 8);
    ctx.fillRect(x, y, 8, 2);
  }
  grain(ctx, w, h, 0.08, 22);
  // spine
  const sp = ctx.createLinearGradient(0, 0, 78, 0);
  sp.addColorStop(0, "rgba(50, 28, 10, 0.55)");
  sp.addColorStop(0.55, "rgba(70, 40, 14, 0.25)");
  sp.addColorStop(1, "rgba(70, 40, 14, 0)");
  ctx.fillStyle = sp;
  ctx.fillRect(0, 0, 78, h);
  // embossed double frame
  ctx.strokeStyle = "rgba(30, 18, 6, 0.92)";
  ctx.lineWidth = 7;
  roundRect(ctx, 70, 62, w - 122, h - 124, 14);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 226, 160, 0.32)";
  ctx.lineWidth = 3;
  roundRect(ctx, 82, 74, w - 146, h - 148, 10);
  ctx.stroke();
  ctx.strokeStyle = "rgba(52, 34, 14, 0.5)";
  ctx.lineWidth = 2.5;
  roundRect(ctx, 100, 92, w - 182, h - 184, 8);
  ctx.stroke();
  // corner ornaments
  const corner = (x: number, y: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = "rgba(52, 34, 14, 0.65)";
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(38, 38, 16 + i * 14, 0, Math.PI / 2);
      ctx.stroke();
    }
    ctx.restore();
  };
  corner(100, 92, 1, 1);
  corner(w - 100, 92, -1, 1);
  corner(100, h - 92, 1, -1);
  corner(w - 100, h - 92, -1, -1);
  // text block
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(26, 16, 6, 0.96)";
  ctx.font = `600 30px ${FONT_UI}`;
  trackedText(ctx, "INSTRUCTION MANUAL", 392, 214, 7, "center");
  ctx.font = `italic 400 40px ${FONT_SERIF}`;
  ctx.fillStyle = "rgba(26, 16, 6, 0.92)";
  ctx.fillText("for the life of", 392, 300);
  // name
  ctx.save();
  ctx.shadowColor = "rgba(30, 18, 6, 0.35)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "rgba(20, 11, 3, 1)";
  ctx.font = `600 158px ${FONT_SERIF}`;
  ctx.fillText("ARIF", 392, 498);
  ctx.restore();
  // rule with dot
  ctx.strokeStyle = "rgba(42, 28, 12, 0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(176, 556);
  ctx.lineTo(340, 556);
  ctx.moveTo(444, 556);
  ctx.lineTo(608, 556);
  ctx.stroke();
  ctx.fillStyle = "rgba(42, 28, 12, 0.8)";
  ctx.beginPath();
  ctx.arc(392, 556, 6, 0, Math.PI * 2);
  ctx.fill();
  // serial
  ctx.font = `500 22px ${FONT_UI}`;
  ctx.fillStyle = "rgba(52, 34, 14, 0.72)";
  trackedText(ctx, "DATE OF BIRTH  ·  SERIAL NUMBER", 392, 614, 3.4, "center");
  ctx.font = `500 54px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(20, 11, 3, 1)";
  ctx.fillText("14 · 08 · 1994", 392, 676);
  // compass motif
  ctx.save();
  ctx.translate(392, 780);
  ctx.strokeStyle = "rgba(42, 28, 12, 0.6)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -52);
  ctx.lineTo(10, 0);
  ctx.lineTo(0, 52);
  ctx.lineTo(-10, 0);
  ctx.closePath();
  ctx.fillStyle = "rgba(42, 28, 12, 0.8)";
  ctx.fill();
  ctx.restore();
  ctx.font = `italic 400 34px ${FONT_SERIF}`;
  ctx.fillStyle = "rgba(42, 28, 12, 0.82)";
  ctx.fillText("Read only as far as today.", 392, 882);
  ctx.font = `500 17px ${FONT_UI}`;
  ctx.fillStyle = "rgba(52, 34, 14, 0.58)";
  trackedText(ctx, "KEEP THIS CLOSE", 392, 920, 4, "center");
};

export const makeBookCoverCanvas = () => makeCanvas(PAGE_W, PAGE_H);
export const makeManualPageCanvases = () => ({
  L: makeCanvas(PAGE_W, PAGE_H),
  R: makeCanvas(PAGE_W, PAGE_H),
});
