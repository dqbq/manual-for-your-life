import {
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { FONT_SERIF, FONT_UI, makeCanvas, toTexture } from "./textures";

export type V3 = [number, number, number];

export const std = (color: string, roughness = 0.82, metalness = 0, extra: Record<string, unknown> = {}) =>
  new MeshStandardMaterial({ color, roughness, metalness, ...extra });

export const add = (
  parent: Object3D,
  geo: BoxGeometry | CylinderGeometry | SphereGeometry | CapsuleGeometry | TorusGeometry | PlaneGeometry | CircleGeometry,
  material: Material,
  p: V3,
  r: V3 = [0, 0, 0],
  cast = true,
  receive = true
) => {
  const m = new Mesh(geo, material);
  m.position.set(p[0], p[1], p[2]);
  m.rotation.set(r[0], r[1], r[2]);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
};

export const box = (
  parent: Object3D,
  w: number,
  h: number,
  d: number,
  material: Material,
  p: V3,
  r: V3 = [0, 0, 0],
  cast = true,
  receive = true
) => add(parent, new BoxGeometry(w, h, d), material, p, r, cast, receive);

export const cyl = (
  parent: Object3D,
  rTop: number,
  rBottom: number,
  h: number,
  material: Material,
  p: V3,
  seg = 24,
  r: V3 = [0, 0, 0],
  cast = true,
  receive = true
) => add(parent, new CylinderGeometry(rTop, rBottom, h, seg), material, p, r, cast, receive);

export const sphere = (
  parent: Object3D,
  radius: number,
  material: Material,
  p: V3,
  opts: { seg?: number; sx?: number; sy?: number; sz?: number; r?: V3; cast?: boolean; receive?: boolean } = {}
) => {
  const m = add(
    parent,
    new SphereGeometry(radius, opts.seg ?? 20, Math.max(8, Math.round((opts.seg ?? 20) * 0.7))),
    material,
    p,
    opts.r ?? [0, 0, 0],
    opts.cast ?? true,
    opts.receive ?? true
  );
  m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  return m;
};

export const capsule = (
  parent: Object3D,
  radius: number,
  length: number,
  material: Material,
  p: V3,
  r: V3 = [0, 0, 0],
  cast = true
) => add(parent, new CapsuleGeometry(radius, length, 5, 12), material, p, r, cast, true);

export const torus = (
  parent: Object3D,
  radius: number,
  tube: number,
  material: Material,
  p: V3,
  r: V3 = [0, 0, 0],
  cast = true,
  arc = Math.PI * 2
) => add(parent, new TorusGeometry(radius, tube, 10, 32, arc), material, p, r, cast, true);

export const plane = (
  parent: Object3D,
  w: number,
  h: number,
  material: Material,
  p: V3,
  r: V3 = [0, 0, 0],
  receive = false
) => add(parent, new PlaneGeometry(w, h), material, p, r, false, receive);

export const disc = (parent: Object3D, r: number, material: Material, p: V3, rot: V3 = [-Math.PI / 2, 0, 0], seg = 32) =>
  add(parent, new CircleGeometry(r, seg), material, p, rot, false, true);

export const labelTexture = (text: string, opts: { bg?: string; fg?: string; border?: string; w?: number; h?: number; font?: number; sub?: string } = {}) => {
  const w = opts.w ?? 512;
  const h = opts.h ?? 160;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = opts.bg ?? "#20302d";
  ctx.fillRect(0, 0, w, h);
  if (opts.border !== "none") {
    ctx.strokeStyle = opts.border ?? "#d8b06a";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
  }
  ctx.fillStyle = opts.fg ?? "#f2e5cc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const size = opts.font ?? Math.round(h * 0.42);
  ctx.font = `600 ${size}px ${FONT_SERIF}`;
  ctx.fillText(text, w / 2, opts.sub ? h * 0.42 : h * 0.52);
  if (opts.sub) {
    ctx.font = `500 ${Math.round(h * 0.14)}px ${FONT_UI}`;
    ctx.fillStyle = opts.fg ?? "#e4c58e";
    ctx.globalAlpha = 0.78;
    ctx.fillText(opts.sub, w / 2, h * 0.72);
    ctx.globalAlpha = 1;
  }
  return toTexture(canvas, { wrap: false });
};

export const makeClockFace = () => {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);
  ctx.fillStyle = "#efe3cc";
  ctx.beginPath();
  ctx.arc(256, 256, 250, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3a2c1e";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const big = i % 5 === 0;
    const r0 = big ? 200 : 222;
    const r1 = 236;
    ctx.strokeStyle = "#382a1d";
    ctx.lineWidth = big ? 7 : 2.4;
    ctx.beginPath();
    ctx.moveTo(256 + Math.sin(a) * r0, 256 - Math.cos(a) * r0);
    ctx.lineTo(256 + Math.sin(a) * r1, 256 - Math.cos(a) * r1);
    ctx.stroke();
  }
  ctx.fillStyle = "#382a1d";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 54px ${FONT_SERIF}`;
  [["12", 0], ["3", 90], ["6", 180], ["9", 270]].forEach(([txt, deg]) => {
    const a = ((deg as number) / 180) * Math.PI;
    ctx.save();
    ctx.translate(256 + Math.sin(a) * 160, 256 - Math.cos(a) * 160);
    ctx.fillText(txt as string, 0, 2);
    ctx.restore();
  });
  ctx.font = `500 19px ${FONT_UI}`;
  ctx.fillStyle = "rgba(56,42,29,0.6)";
  ctx.fillText("TEMPUS · FUGIT", 256, 340);
  return toTexture(canvas, { wrap: false });
};

export const makeGlowTexture = () => {
  const { canvas, ctx } = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,245,220,0.75)");
  g.addColorStop(0.6, "rgba(255,220,160,0.22)");
  g.addColorStop(1, "rgba(255,200,130,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return toTexture(canvas, { wrap: false });
};

export const glowSprite = (tex: CanvasTexture, size: number, color = "#ffd9a0") => {
  const m = new Mesh(
    new PlaneGeometry(size, size),
    new MeshBasicMaterial({ map: tex, color: new Color(color), transparent: true, depthWrite: false, blending: 2 })
  );
  m.renderOrder = 4;
  void DoubleSide;
  void RepeatWrapping;
  return m;
};

/** A bentwood-style café/dining chair. Origin at floor under the sitter, facing +Z. Seat top at 0.46. */
export const buildChair = (wood: Material, seat: Material) => {
  const g = new Group();
  // seat
  cyl(g, 0.205, 0.2, 0.042, seat, [0, 0.437, 0], 26);
  cyl(g, 0.19, 0.19, 0.02, wood, [0, 0.412, 0], 24);
  // legs with a gentle splay
  const legPos: [number, number][] = [[0.15, 0.14], [-0.15, 0.14], [0.15, -0.13], [-0.15, -0.13]];
  legPos.forEach(([x, z]) => {
    const leg = capsule(g, 0.018, 0.39, wood, [x * 1.08, 0.215, z * 1.08], [0, 0, 0]);
    leg.rotation.x = -z * 0.26;
    leg.rotation.z = x * 0.26;
  });
  // stretcher ring
  torus(g, 0.145, 0.011, wood, [0, 0.17, 0], [Math.PI / 2, 0, 0]);
  // back posts, swept back
  for (const s of [1, -1]) {
    const post = capsule(g, 0.018, 0.5, wood, [s * 0.165, 0.71, -0.2], [0.12, 0, 0]);
    post.scale.set(1, 1, 1);
  }
  // curved back rails
  const rail = torus(g, 0.19, 0.022, wood, [0, 0.955, -0.235], [Math.PI / 2 + 0.12, 0, 0], true, Math.PI * 0.72);
  rail.rotation.z = Math.PI * 0.64;
  torus(g, 0.18, 0.015, wood, [0, 0.74, -0.21], [Math.PI / 2 + 0.12, 0, 0], true, Math.PI * 0.64).rotation.z = Math.PI * 0.68;
  capsule(g, 0.016, 0.25, wood, [0.0, 0.85, -0.222], [0.12, 0, 0]);
  capsule(g, 0.014, 0.22, wood, [0.09, 0.84, -0.22], [0.12, 0, 0]);
  capsule(g, 0.014, 0.22, wood, [-0.09, 0.84, -0.22], [0.12, 0, 0]);
  g.traverse((o) => {
    if ((o as Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
};

/** Round pedestal table; origin at floor, tabletop surface at `height`. */
export const buildRoundTable = (topMat: Material, baseMat: Material, radius = 0.5, height = 0.74) => {
  const g = new Group();
  cyl(g, radius, radius, 0.045, topMat, [0, height - 0.0225, 0], 40).receiveShadow = true;
  // bevelled edge
  torus(g, radius - 0.008, 0.018, topMat, [0, height - 0.03, 0], [Math.PI / 2, 0, 0]);
  cyl(g, 0.045, 0.055, height - 0.06, baseMat, [0, (height - 0.06) / 2 + 0.015, 0], 20);
  cyl(g, 0.28, 0.31, 0.035, baseMat, [0, 0.018, 0], 28);
  cyl(g, 0.07, 0.1, 0.07, baseMat, [0, 0.05, 0], 20);
  return g;
};

export const foliageMat = (color: string) => std(color, 0.7, 0.02, { side: DoubleSide });

/** A simple leafy plant in a ceramic pot. */
export const buildPlant = (height: number, leafColor: string, potColor = "#b5674a", potRadius = 0.19) => {
  const g = new Group();
  const pot = cyl(g, potRadius, potRadius * 0.74, potRadius * 1.25, std(potColor, 0.72), [0, potRadius * 0.62, 0], 20);
  pot.castShadow = true;
  cyl(g, potRadius * 0.82, potRadius * 0.82, 0.02, std("#3b2a1e", 0.95), [0, potRadius * 1.23, 0], 18, [0, 0, 0], false);
  const leafMat = foliageMat(leafColor);
  const leafGeo = new SphereGeometry(1, 12, 8);
  const stemMat = std("#3c5a35", 0.8);
  const stems = 6;
  for (let s = 0; s < stems; s++) {
    const ang = (s / stems) * Math.PI * 2 + s * 0.4;
    const lean = 0.18 + (s % 3) * 0.08;
    const h = height * (0.62 + ((s * 37) % 10) / 40);
    const top = [Math.cos(ang) * h * lean, potRadius * 1.2 + h * 0.82, Math.sin(ang) * h * lean];
    const stem = cyl(g, 0.012, 0.017, h * 0.82, stemMat, [top[0] * 0.5, potRadius * 1.2 + h * 0.42, top[2] * 0.5], 6);
    stem.rotation.z = -Math.cos(ang) * lean * 0.9;
    stem.rotation.x = Math.sin(ang) * lean * 0.9;
    for (let l = 0; l < 3; l++) {
      const leaf = new Mesh(leafGeo, leafMat);
      leaf.scale.set(0.22 - l * 0.035, 0.018, 0.11 - l * 0.012);
      leaf.position.set(top[0] * (0.8 + l * 0.16), potRadius * 1.2 + h * (0.68 + l * 0.13), top[2] * (0.8 + l * 0.16));
      leaf.rotation.set(0.35 + l * 0.22, -ang + l * 1.1, 0.35 * Math.cos(ang + l));
      leaf.castShadow = true;
      g.add(leaf);
    }
  }
  return g;
};
