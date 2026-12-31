import {
  AdditiveBlending,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PointLight,
  Vector3,
} from "three";
import { stage } from "./core";
import { makeShaftMesh, placeShaft, updateShaftTime } from "./props";
import type { LookId } from "./story";
import {
  box,
  capsule,
  cyl,
  glowSprite,
  labelTexture,
  makeGlowTexture,
  plane,
  sphere,
  std,
  torus,
  type V3,
} from "./setkit";
import { FONT_UI, makeCanvas, makeSkyTexture, toTexture } from "./textures";

const makePavers = () => {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = "#8d8b86";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 3; x++) {
      const off = y % 2 ? 85 : 0;
      const px = x * 171 - off;
      const shade = 118 + ((x * 7 + y * 13) % 22);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 9})`;
      ctx.fillRect(px + 5, y * 128 + 5, 161, 118);
    }
  }
  ctx.strokeStyle = "rgba(50,46,42,0.5)";
  ctx.lineWidth = 5;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 128);
    ctx.lineTo(512, i * 128);
    ctx.stroke();
  }
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = `rgba(${40 + (i % 50)}, ${40 + (i % 40)}, 38, 0.05)`;
    ctx.fillRect((i * 37) % 512, (i * 91) % 512, 6 + (i % 11), 3);
  }
  return toTexture(canvas, { repeat: [5, 6] });
};

const makeAsphalt = () => {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = "#55585c";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    const a = 40 + ((i * 13) % 60);
    ctx.fillStyle = `rgba(${a}, ${a + 2}, ${a + 5}, 0.1)`;
    ctx.fillRect((i * 71) % 512, (i * 173) % 512, 2 + (i % 3), 2 + (i % 4));
  }
  return toTexture(canvas, { repeat: [4, 4] });
};

const skyBar: V3 = [0, 0, 0];

export class StreetSet {
  group = new Group();
  private s1 = new Group();
  private s2 = new Group();
  private liftCar = new Group();
  private liftDoorL!: Mesh;
  private liftDoorR!: Mesh;
  private liftLight!: PointLight;
  private liftDisplayCtx!: CanvasRenderingContext2D;
  private liftDisplayTex!: ReturnType<typeof toTexture>;
  private liftSign!: MeshBasicMaterial;
  private indicatorLight!: PointLight;
  private lastDisplay = "";
  private shafts: Mesh[] = [];
  private skyMat!: MeshBasicMaterial;
  private blueSky = makeSkyTexture("blue");
  private morningSky = makeSkyTexture("morning");
  private sun2!: DirectionalLight;
  private sun1!: DirectionalLight;

  constructor() {
    this.group.name = "street";
    this.group.position.x = stage.street;
    this.s1.name = "street-lift";
    this.s2.name = "street-rain";
    this.s2.position.x = 14;
    this.group.add(this.s1, this.s2);
    this.buildLiftCorner();
    this.buildAvenue();
    this.applyLook("streetDay");
  }

  /* ------------------------------------------------------------------ */
  /*  Set 1 — stairs and a lift with other plans                         */
  /* ------------------------------------------------------------------ */
  private buildLiftCorner() {
    const G = this.s1;
    const brick = std("#9a5b45", 0.95);
    const brickDark = std("#7e4938", 0.95);
    const stone = std("#d9cbb5", 0.86);
    const teal = std("#25443f", 0.82);
    const brass = std("#c1964e", 0.32, 0.85);
    const brassDark = std("#87683a", 0.38, 0.75);
    const glass = new MeshPhysicalMaterial({ color: "#b8cdd2", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false });
    const dark = std("#1f2426", 0.6, 0.2);
    const paverMat = new MeshStandardMaterial({ map: makePavers(), roughness: 0.86, metalness: 0.02 });

    // ---- sidewalk slabs around the stairwell ---------------------------
    box(G, 5.78, 0.2, 8.9, paverMat, [3.51, -0.1, 1.75], [0, 0, 0], false, true);
    box(G, 3.32, 0.2, 8.9, paverMat, [-4.74, -0.1, 1.75], [0, 0, 0], false, true);
    box(G, 3.7, 0.2, 7.32, paverMat, [-1.23, -0.1, 2.38], [0, 0, 0], false, true);
    // kerb line
    box(G, 12.8, 0.06, 0.16, stone, [0, 0.01, 5.4], [0, 0, 0], false, true);

    // ---- facade right of the stair opening ------------------------------
    box(G, 5.78, 6.6, 0.26, brick, [3.51, 3.3, -2.86], [0, 0, 0], true, true);
    box(G, 5.78, 0.7, 0.32, stone, [3.51, 0.35, -2.82], [0, 0, 0], true, true);
    box(G, 5.9, 0.2, 0.36, stone, [3.51, 6.62, -2.82]);
    // ground floor shopfront
    box(G, 2.1, 1.85, 0.08, stone, [4.2, 1.55, -2.71]);
    const shopGlass = std("#243c40", 0.16, 0.55);
    plane(G, 1.86, 1.6, shopGlass, [4.2, 1.55, -2.665]);
    box(G, 0.06, 1.65, 0.05, stone, [4.2, 1.55, -2.64]);
    torus(G, 0.2, 0.02, brass, [4.2, 2.1, -2.64], [0, 0, 0], false).scale.set(1, 0.4, 0.4);
    plane(G, 1.7, 0.36, new MeshBasicMaterial({ map: labelTexture("BLOOM & CO.", { w: 640, h: 136, bg: "#243f3b", fg: "#ecd9b2", sub: "FLOWERS  ·  SUNDRIES" }) }), [4.2, 2.95, -2.7]);
    // striped awning
    for (let i = 0; i < 7; i++) {
      box(G, 0.29, 0.03, 0.8, i % 2 ? stone : std("#b7593f", 0.9), [3.35 + i * 0.29, 2.55, -2.38], [0.22, 0, 0], true, false);
    }
    // upper windows
    const glassDark = std("#38505b", 0.18, 0.5);
    const win = (x: number, y: number, w = 0.95, h = 1.35) => {
      box(G, w + 0.16, h + 0.16, 0.07, stone, [x, y, -2.72]);
      plane(G, w, h, glassDark, [x, y, -2.68]);
      box(G, 0.045, h, 0.04, stone, [x, y, -2.665]);
      box(G, w, 0.045, 0.04, stone, [x, y, -2.665]);
      box(G, w + 0.26, 0.09, 0.16, stone, [x, y - h / 2 - 0.1, -2.64]);
    };
    win(4.05, 4.15);
    win(5.35, 4.15);
    win(0.98, 4.55, 0.5, 1.0);
    // drainpipe
    cyl(G, 0.045, 0.045, 6.4, std("#3e4e4c", 0.5, 0.4), [5.95, 3.2, -2.7], 12);

    // ---- facade left of the stair opening --------------------------------
    box(G, 3.32, 6.6, 0.26, brickDark, [-4.74, 3.3, -2.86]);
    box(G, 3.32, 0.7, 0.32, stone, [-4.74, 0.35, -2.82]);
    box(G, 3.44, 0.2, 0.36, stone, [-4.74, 6.62, -2.82]);
    win(-4.85, 4.2, 1.0, 1.4);
    box(G, 1.45, 1.85, 0.08, stone, [-4.8, 1.55, -2.71]);
    plane(G, 1.22, 1.6, glassDark, [-4.8, 1.55, -2.665]);
    box(G, 0.06, 1.65, 0.05, stone, [-4.8, 1.55, -2.64]);
    plane(G, 1.4, 0.3, new MeshBasicMaterial({ map: labelTexture("ATELIER", { w: 560, h: 120, bg: "#1f3238", fg: "#d8b06a", border: "none", font: 46 }) }), [-4.8, 2.82, -2.7]);

    // ---- upper wall above stair opening ----------------------------------
    box(G, 3.7, 3.78, 0.26, brick, [-1.23, 4.71, -2.86]);
    box(G, 3.85, 0.2, 0.36, stone, [-1.23, 6.62, -2.82]);
    for (const x of [-2.3, -0.55]) {
      box(G, 0.95, 1.3, 0.06, stone, [x, 4.95, -2.72]);
      plane(G, 0.8, 1.12, glassDark, [x, 4.95, -2.68]);
      box(G, 0.04, 1.12, 0.04, stone, [x, 4.95, -2.665]);
    }
    box(G, 3.95, 0.22, 0.42, stone, [-1.23, 3.02, -2.78]);

    // ---- stairwell interior ------------------------------------------------
    const backMat = std("#cdc2af", 0.92);
    plane(G, 3.7, 4.55, backMat, [-1.23, 0.55, -2.74]);
    plane(G, 3.7, 1.15, std("#2e4d48", 0.86), [-1.23, -0.4, -2.732]);
    // vertical panelling on the stairwell back wall
    for (let i = 0; i < 6; i++) box(G, 0.03, 2.5, 0.03, std("#b5a88f", 0.8), [-2.85 + i * 0.68, 1.55, -2.72], [0, 0, 0], false, false);
    box(G, 3.7, 0.12, 1.1, std("#2c2622", 0.7), [-1.23, -1.62, -2.2], [0, 0, 0], false, false);
    box(G, 0.14, 4.4, 1.12, teal, [0.62, 0.6, -2.2], [0, 0, 0], false, true);
    box(G, 0.14, 4.4, 1.12, teal, [-3.08, 0.6, -2.2], [0, 0, 0], false, true);
    // steps: solid, descending to the left
    const stepMat = new MeshStandardMaterial({ map: makePavers(), color: "#cdbfa8", roughness: 0.8 });
    const stepMatRiser = std("#b8a487", 0.88);
    const landingMat = new MeshStandardMaterial({ map: makePavers(), roughness: 0.86 });
    box(G, 0.6, 0.2, 1.1, landingMat, [0.33, -0.1, -2.07], [0, 0, 0], true, true);
    for (let i = 0; i < 8; i++) {
      const top = -(i + 1) * 0.185;
      const x0 = 0.05 - i * 0.36;
      const cx = x0 - 0.18;
      const h = top + 1.62;
      const step = box(G, 0.36, h, 0.98, i % 2 ? stepMatRiser : stepMat, [cx, top - h / 2, -2.05], [0, 0, 0], true, true);
      step.receiveShadow = true;
      // brass nosing strip
      box(G, 0.03, 0.022, 0.97, brass, [x0 + 0.008, top + 0.004, -2.05], [0, 0, 0], false, false);
    }
    // handrail along the stairwell edge
    const railMat = brass;
    capsule(G, 0.026, 2.9, railMat, [-1.15, 0.5, -1.5], [0, 0, Math.PI / 2 - 0.47]);
    capsule(G, 0.016, 2.9, railMat, [-1.15, 0.14, -1.5], [0, 0, Math.PI / 2 - 0.47]);
    for (const x of [0.36, -0.52, -1.4, -2.28, -2.82]) {
      const hgt = 0.92 - Math.max(0, 0.4 - x) * 0.512 - 0.05;
      const topY = x < 0.05 ? 0.95 + (x - 0.4) * 0.512 : 0.95;
      const baseY = x < 0.05 ? topY - 0.92 : 0;
      cyl(G, 0.018, 0.018, topY - baseY, railMat, [x, (topY + baseY) / 2, -1.5], 10);
      void hgt;
    }
    // a warm sconce and sign inside the stairwell
    sphere(G, 0.09, new MeshStandardMaterial({ color: "#ffe0a8", emissive: new Color("#ffb760"), emissiveIntensity: 2.4, roughness: 0.4 }), [-1.1, 2.25, -2.62], { seg: 16, cast: false });
    torus(G, 0.11, 0.017, brassDark, [-1.1, 2.25, -2.63], [0, 0, 0], false);
    plane(G, 1.05, 0.36, new MeshBasicMaterial({ map: labelTexture("↓  STAIRS", { w: 640, h: 190, bg: "#f1e4cb", fg: "#2e2a24", border: "#b48a4c", font: 74, sub: "LIFT OR STAIRS?  TAKE THE STAIRS." }) }), [-1.2, 1.35, -2.7]);
    const innerLight = new PointLight("#ffb878", 4.2, 6.5, 2);
    innerLight.position.set(-1.3, 1.5, -2.2);
    G.add(innerLight);

    // ---- the lift ----------------------------------------------------------
    const liftX = 1.95;
    const shaftZ = -2.36;
    box(G, 1.3, 0.42, 0.7, teal, [liftX, 4.86, -2.3]);
    box(G, 1.38, 0.1, 0.76, brassDark, [liftX, 5.1, -2.3]);
    for (const x of [1.34, 2.56]) {
      for (const z of [-2.62, -2.08]) box(G, 0.075, 4.7, 0.075, brass, [x, 2.35, z]);
      box(G, 0.045, 4.6, 0.5, glass, [x, 2.32, -2.35], [0, 0, 0], false, false);
      // lattice bracing on the glass flanks
      for (let i = 0; i < 6; i++) {
        box(G, 0.03, 0.62, 0.03, brass, [x, 0.5 + i * 0.76, -2.35], [0.62, 0, 0], false, false);
        box(G, 0.03, 0.62, 0.03, brass, [x, 0.5 + i * 0.76, -2.35], [-0.62, 0, 0], false, false);
      }
    }
    box(G, 1.3, 0.06, 0.55, brassDark, [liftX, 0.04, -2.35]);
    box(G, 1.3, 0.08, 0.55, brassDark, [liftX, 4.58, -2.35]);

    // car (local origin at its bottom centre)
    this.liftCar.position.set(liftX, 0.06, shaftZ);
    G.add(this.liftCar);
    const car = this.liftCar;
    const cabin = std("#6e4e35", 0.55, 0.05);
    box(car, 1.04, 1.95, 0.05, cabin, [0, 0.98, -0.27]);
    box(car, 0.05, 1.95, 0.54, cabin, [-0.52, 0.98, 0]);
    box(car, 0.05, 1.95, 0.54, cabin, [0.52, 0.98, 0]);
    box(car, 1.04, 0.06, 0.54, brassDark, [0, 0.03, 0]);
    box(car, 1.04, 0.08, 0.54, brassDark, [0, 1.94, 0]);
    box(car, 0.86, 1.78, 0.02, new MeshBasicMaterial({ color: new Color(1.25, 1.05, 0.74) }), [0, 0.98, -0.235], [0, 0, 0], false, false);
    cyl(car, 0.018, 0.018, 0.86, brassDark, [0, 0.92, -0.18], 10, [0, 0, Math.PI / 2], false);
    this.liftDoorL = box(car, 0.505, 1.74, 0.035, glass, [-0.255, 0.99, 0.25], [0, 0, 0], false, false);
    this.liftDoorR = box(car, 0.505, 1.74, 0.035, glass, [0.255, 0.99, 0.25], [0, 0, 0], false, false);
    for (const door of [this.liftDoorL, this.liftDoorR]) {
      box(door, 0.505, 0.05, 0.045, brass, [0, 0.83, 0], [0, 0, 0], false, false);
      box(door, 0.505, 0.05, 0.045, brass, [0, -0.83, 0], [0, 0, 0], false, false);
    }
    this.liftLight = new PointLight("#ffbf7c", 3.0, 3.2, 2);
    this.liftLight.position.set(0, 1.55, 0.05);
    car.add(this.liftLight);

    // landing sill + call button
    box(G, 1.16, 0.055, 0.26, brassDark, [liftX, 0.028, -2.02], [0, 0, 0], false, true);
    cyl(G, 0.036, 0.036, 0.025, brass, [0.86, 1.12, -2.68], 16, [Math.PI / 2, 0, 0]);
    sphere(G, 0.017, new MeshStandardMaterial({ color: "#ffd28a", emissive: new Color("#ff9d3a"), emissiveIntensity: 1.5 }), [0.86, 1.12, -2.655], { seg: 10, cast: false });

    // lift display panel on the wall between the stairs and the shaft
    const display = makeCanvas(512, 168);
    this.liftDisplayCtx = display.ctx;
    this.liftDisplayTex = toTexture(display.canvas, { wrap: false });
    box(G, 0.8, 0.42, 0.07, std("#1d1c1b", 0.5, 0.3), [0.99, 2.25, -2.68]);
    box(G, 0.86, 0.48, 0.025, brassDark, [0.99, 2.25, -2.7]);
    this.liftSign = new MeshBasicMaterial({ map: this.liftDisplayTex });
    plane(G, 0.7, 0.29, this.liftSign, [0.99, 2.25, -2.64]);
    this.drawDisplay("▲  1", "#ffc06a");
    this.indicatorLight = new PointLight("#ff4b3a", 0, 2.2, 2);
    this.indicatorLight.position.set(0.99, 2.25, -2.4);
    G.add(this.indicatorLight);

    // ---- small street dressing --------------------------------------------
    // tree pit and a bicycle rack
    box(G, 1.7, 0.12, 0.6, std("#86786a", 0.92), [-4.6, 0.06, -0.3], [0, 0, 0], false, true);
    cyl(G, 0.07, 0.1, 2.4, std("#5a4633", 0.9), [-4.8, 1.32, -0.3], 12);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      sphere(G, 0.5, std("#4f6b3c", 0.85), [-4.8 + Math.cos(a) * 0.35, 2.65 + (i % 3) * 0.22, -0.3 + Math.sin(a) * 0.3], { seg: 14, sx: 1, sy: 0.7, sz: 0.9 });
    }
    // bollards near the kerb
    for (const x of [-5.6, -2.6, 0.8, 3.6]) {
      cyl(G, 0.07, 0.09, 0.75, teal, [x, 0.375, 4.55], 14);
      sphere(G, 0.085, brassDark, [x, 0.77, 4.55], { seg: 12 });
    }
    // bench near the shop
    box(G, 1.5, 0.08, 0.45, std("#7c5a3c", 0.7), [4.9, 0.46, -1.25]);
    box(G, 1.5, 0.45, 0.07, std("#7c5a3c", 0.7), [4.9, 0.72, -1.48], [-0.15, 0, 0]);
    for (const x of [4.25, 5.55]) {
      box(G, 0.07, 0.45, 0.4, dark, [x, 0.22, -1.3]);
      box(G, 0.07, 0.55, 0.06, dark, [x, 0.68, -1.47]);
    }

    // ---- lights ------------------------------------------------------------
    const hemi = new HemisphereLight("#dce8f7", "#8c7f70", 0.62);
    G.add(hemi);
    this.sun1 = new DirectionalLight("#fff0d6", 1.85);
    this.sun1.position.set(5, 9, 6.5);
    this.sun1.target.position.set(-0.3, 0.6, -1.4);
    this.sun1.castShadow = true;
    this.sun1.shadow.mapSize.set(2048, 2048);
    this.sun1.shadow.camera.left = -7;
    this.sun1.shadow.camera.right = 7;
    this.sun1.shadow.camera.top = 7;
    this.sun1.shadow.camera.bottom = -6;
    this.sun1.shadow.camera.near = 0.5;
    this.sun1.shadow.camera.far = 26;
    this.sun1.shadow.bias = -0.0006;
    this.sun1.shadow.normalBias = 0.03;
    G.add(this.sun1, this.sun1.target);
    const fill = new PointLight("#ffe6c8", 4.6, 14, 2);
    fill.position.set(1.2, 3.4, 3.2);
    G.add(fill);
    void skyBar;
  }

  private drawDisplay(text: string, color: string) {
    const key = text + color;
    if (key === this.lastDisplay) return;
    this.lastDisplay = key;
    const ctx = this.liftDisplayCtx;
    ctx.fillStyle = "#090909";
    ctx.fillRect(0, 0, 512, 168);
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 160);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const size = text.length > 8 ? 54 : 84;
    ctx.font = `600 ${size}px ${FONT_UI}`;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.fillText(text, 256, 88);
    ctx.shadowBlur = 0;
    this.liftDisplayTex.needsUpdate = true;
  }

  /** lift: car height above its home, door open 0..1, jam 0..1, floor label */
  setLift(carY: number, open: number, jam: number, floor: number) {
    this.liftCar.position.y = 0.06 + carY;
    this.liftDoorL.position.x = -0.255 - open * 0.42;
    this.liftDoorR.position.x = 0.255 + open * 0.42;
    const jammed = jam > 0.5;
    this.drawDisplay(jammed ? "OUT OF ORDER" : `▲  ${Math.max(1, Math.round(floor))}`, jammed ? "#ff5c44" : "#ffc06a");
    this.liftSign.color.set(jammed ? "#ffd9d2" : "#ffffff");
    this.liftLight.color.set(jammed ? "#ff6a4a" : "#ffbf7c");
    this.indicatorLight.intensity = jammed ? 2.6 + Math.sin(open * 20) * 0.8 : 0;
    this.indicatorLight.color.set("#ff4b3a");
  }

  /* ------------------------------------------------------------------ */
  /*  Set 2 — the avenue where it rains except around you                 */
  /* ------------------------------------------------------------------ */
  private buildAvenue() {
    const G = this.s2;
    const crete = std("#b9a992", 0.92);
    const stoneDark = std("#7e7468", 0.9);
    const wetMat = new MeshStandardMaterial({ map: makeAsphalt(), roughness: 0.24, metalness: 0.32, envMapIntensity: 1.3, color: "#a7b0b8" });
    const walkMat = std("#9c958b", 0.5, 0.1);
    walkMat.envMapIntensity = 1.0;
    const leafMat = std("#4e6a3f", 0.86);
    const brass = std("#c1964e", 0.32, 0.85);
    const facadeCols = ["#937d70", "#a06f59", "#7e8d8c", "#b3a48d", "#78856f", "#9a7e66", "#8d6a5e"];
    const winMat = std("#2b3c44", 0.2, 0.45);

    // street surface and the raised pavement along the shopfronts
    box(G, 17, 0.2, 11.6, wetMat, [0, -0.1, 2.75], [0, 0, 0], false, true);
    box(G, 17, 0.12, 2.15, walkMat, [0, 0.0, -1.8], [0, 0, 0], false, true);
    box(G, 17, 0.16, 0.14, stoneDark, [0, 0.06, -0.78], [0, 0, 0], false, true);

    // puddles: mirror-dark patches with a thin additive rim
    const puddleMat = new MeshStandardMaterial({ color: "#28343d", roughness: 0.04, metalness: 0.65, transparent: true, opacity: 0.8, envMapIntensity: 1.6 });
    const puddlePos: [number, number, number, number][] = [
      [-3.1, 1.9, 1.15, 0.55],
      [2.2, 1.1, 0.95, 0.5],
      [4.7, 2.7, 1.3, 0.6],
      [-0.9, 3.05, 0.8, 0.4],
      [1.2, -0.2, 0.7, 0.32],
      [-5.3, 0.6, 0.9, 0.42],
    ];
    puddlePos.forEach(([x, z, rx, rz], i) => {
      const p = plane(G, 1, 1, puddleMat, [x, 0.012 + i * 0.001, z], [-Math.PI / 2, 0, i * 0.7], true);
      p.scale.set(rx * 2, rz * 2, 1);
      p.name = "puddle";
    });

    // facade row at the back
    let x = -8.5;
    let idx = 0;
    const widths = [2.5, 2.2, 2.7, 2.3, 2.6, 2.2, 2.1, 1.0];
    for (const w of widths) {
      const h = 4.0 + ((idx * 37) % 5) * 0.5 + (idx % 2) * 0.4;
      const cx = x + w / 2;
      box(G, w, h, 0.5, std(facadeCols[idx % facadeCols.length], 0.94), [cx, h / 2, -3.15], [0, 0, 0], true, true);
      box(G, w + 0.08, 0.2, 0.62, crete, [cx, h + 0.1, -3.15]);
      // windows: 2 columns, floors 2 and 3
      for (let f = 0; f < 2; f++) {
        for (let c = 0; c < Math.max(1, Math.floor(w / 1.1)); c++) {
          const cols = Math.max(1, Math.floor(w / 1.1));
          const wx = cx + (c - (cols - 1) / 2) * (w / cols) * 0.85;
          const wy = 2.95 + f * 1.38;
          box(G, 0.78, 1.0, 0.07, crete, [wx, wy, -2.88]);
          plane(G, 0.64, 0.86, winMat, [wx, wy, -2.84]);
          box(G, 0.035, 0.86, 0.035, crete, [wx, wy, -2.83]);
          box(G, 0.64, 0.035, 0.035, crete, [wx, wy, -2.83]);
          if ((idx + f + c) % 3 === 0) {
            plane(G, 0.56, 0.76, new MeshBasicMaterial({ color: new Color(1.15, 0.95, 0.7) }), [wx, wy, -2.835]);
          }
        }
      }
      // ground floor shopfront
      box(G, w - 0.35, 1.75, 0.1, crete, [cx, 1.42, -2.86]);
      plane(G, w - 0.7, 1.42, winMat, [cx, 1.42, -2.8]);
      box(G, 0.05, 1.45, 0.05, crete, [cx, 1.42, -2.78]);
      const sign = idx % 2 === 0 ? ["MARGIN", "BOOKS & PRINT"] : ["PAIN", "BAKERY"];
      plane(G, Math.min(1.45, w - 0.45), 0.32, new MeshBasicMaterial({ map: labelTexture(sign[0], { w: 512, h: 130, bg: idx % 2 ? "#7a3f33" : "#243a42", fg: "#ecd9b2", border: "none", font: 64, sub: sign[1] }) }), [cx, 2.62, -2.8]);
      // awning on some shops
      if (idx % 2 === 0) {
        for (let k = 0; k < Math.floor((w - 0.3) / 0.3); k++) {
          box(G, 0.28, 0.028, 0.7, k % 2 ? std("#e6dcc6", 0.9) : std("#a8503b", 0.9), [cx - (w - 0.5) / 2 + k * 0.3 + 0.14, 2.32, -2.55], [0.2, 0, 0], true, false);
        }
      }
      x += w;
      idx++;
    }
    // chimneys / rooftop silhouettes
    box(G, 0.55, 1.0, 0.55, std("#7a6558", 0.95), [-3.3, 6.1, -3.2]);
    box(G, 0.5, 0.8, 0.5, std("#7a6558", 0.95), [2.4, 6.4, -3.25]);
    for (let i = 0; i < 5; i++) {
      box(G, 0.018, 1.4, 0.018, stoneDark, [4.8, 6.2, -3.1 - i * 0.09]);
    }
    box(G, 1.2, 0.045, 0.03, stoneDark, [4.8, 6.82, -3.2]);

    // street lamps, a tree and roadside chairs
    const lampPost = (lx: number, lz: number) => {
      cyl(G, 0.07, 0.11, 0.32, std("#233432", 0.6, 0.4), [lx, 0.16, lz], 14);
      cyl(G, 0.045, 0.06, 4.1, std("#233432", 0.6, 0.4), [lx, 2.2, lz], 14);
      const arm = capsule(G, 0.035, 0.62, std("#233432", 0.6, 0.4), [lx + 0.32, 4.25, lz], [0, 0, -0.2]);
      void arm;
      const globe = sphere(G, 0.19, new MeshStandardMaterial({ color: "#fff1d0", emissive: new Color("#ffd28a"), emissiveIntensity: 0.8, roughness: 0.3 }), [lx + 0.65, 4.12, lz], { seg: 18, sy: 1.15, cast: false });
      torus(G, 0.2, 0.02, brass, [lx + 0.65, 4.13, lz], [Math.PI / 2, 0, 0], false);
      void globe;
    };
    lampPost(-5.2, -0.5);
    lampPost(4.9, -0.4);
    // tree set into the pavement
    cyl(G, 0.12, 0.18, 2.7, std("#584631", 0.9), [-2.6, 1.35, -1.55], 14);
    for (let i = 0; i < 9; i++) {
      const a = i * 1.37 + 0.3;
      sphere(G, 0.75, leafMat, [-2.6 + Math.cos(a) * 0.82, 3.25 + (i % 3) * 0.35, -1.55 + Math.sin(a) * 0.6], { seg: 14, sx: 1, sy: 0.72, sz: 0.9 });
    }
    // pavement café set (empty)
    const tableG = buildCafeTableLite(std("#3c2e25", 0.7), std("#d9cbb8", 0.5));
    tableG.position.set(3.9, 0.06, -1.65);
    G.add(tableG);
    for (const s of [1, -1]) {
      const ch = new Group();
      sphere(ch, 0.2, std("#b2674a", 0.8), [0, 0.44, 0], { seg: 16, sy: 0.28 });
      cyl(ch, 0.025, 0.03, 0.44, std("#3c2e25", 0.7), [0, 0.22, 0], 10);
      ch.position.set(3.9 + s * 0.62, 0.06, -1.65 + 0.15);
      G.add(ch);
    }

    // far sky backdrop and the low sun that keeps track of you
    this.skyMat = new MeshBasicMaterial({ map: this.blueSky, fog: false });
    this.skyMat.color.setRGB(1.05, 1.12, 1.22);
    plane(G, 36, 17, this.skyMat, [1.5, 5.4, -12.0]);
    const glow = glowSprite(makeGlowTexture(), 7.5, "#fff0cf");
    glow.position.set(6.2, 8.2, -11.4);
    glow.material.fog = false;
    (glow.material as MeshBasicMaterial).blending = AdditiveBlending;
    G.add(glow);
    // a few sculpted clouds
    const cloudMat = new MeshBasicMaterial({ color: "#f7f1e8", transparent: true, opacity: 0.62, fog: false, depthWrite: false });
    const cloudPos: [number, number, number, number][] = [
      [6.5, 7.6, -10.8, 2.3],
      [-2.8, 8.2, -11.2, 1.9],
      [1.4, 9.0, -11.6, 1.5],
    ];
    cloudPos.forEach(([cx, cy, cz, sz]) => {
      for (let k = 0; k < 4; k++) {
        const m = sphere(G, 1, cloudMat, [cx + (k - 1.5) * sz * 0.55, cy + (k % 2) * 0.18, cz + k * 0.04], { seg: 14, sx: sz * (0.5 + (k % 2) * 0.2), sy: sz * 0.2, sz: sz * 0.22, cast: false, receive: false });
        m.renderOrder = 1;
      }
    });

    // broad sun shaft falling toward the avenue
    const shaft = makeShaftMesh("#ffe1ae", 0.35, 2.0, 1, 0.17, 4.2);
    const top = new Vector3(6.0, 8.4, -6.6);
    const bottom = new Vector3(0.4, 0.04, 1.0);
    placeShaft(shaft, top, bottom);
    G.add(shaft);
    this.shafts.push(shaft);

    // lighting
    const hemi = new HemisphereLight("#c9daeb", "#6c6c6c", 0.6);
    G.add(hemi);
    this.sun2 = new DirectionalLight("#ffe4ba", 1.65);
    this.sun2.position.set(6.5, 9.5, 3.5);
    this.sun2.target.position.set(0.2, 0.6, 0.2);
    this.sun2.castShadow = true;
    this.sun2.shadow.mapSize.set(2048, 2048);
    this.sun2.shadow.camera.left = -7;
    this.sun2.shadow.camera.right = 7;
    this.sun2.shadow.camera.top = 7;
    this.sun2.shadow.camera.bottom = -6;
    this.sun2.shadow.camera.near = 0.5;
    this.sun2.shadow.camera.far = 26;
    this.sun2.shadow.bias = -0.0006;
    this.sun2.shadow.normalBias = 0.03;
    G.add(this.sun2, this.sun2.target);
    const fill = new PointLight("#fff1de", 4.2, 16, 2);
    fill.position.set(1.2, 3.2, 3.6);
    G.add(fill);
  }

  applyLook(look: LookId) {
    const liftDay = look !== "streetRain";
    this.s1.visible = liftDay;
    this.s2.visible = !liftDay;
    if (!liftDay) {
      // brighter blue backdrop for the rain scene; clouds drift with the rain
      this.skyMat.map = this.blueSky;
      this.skyMat.color.setRGB(1.05, 1.12, 1.22);
      this.skyMat.needsUpdate = true;
    }
    void this.morningSky;
  }

  update(time: number) {
    for (const s of this.shafts) updateShaftTime(s, time);
    this.liftLight.intensity = 3.0 + Math.sin(time * 5.1) * 0.2;
  }

  /** street lamp positions for the rain shot in world coords */
  get lightWorld() {
    return { x: stage.street + 14, z: 0 };
  }
}

const buildCafeTableLite = (metal: MeshStandardMaterial, top: MeshStandardMaterial) => {
  const g = new Group();
  cyl(g, 0.32, 0.3, 0.045, top, [0, 0.74, 0], 28);
  cyl(g, 0.035, 0.05, 0.72, metal, [0, 0.36, 0], 12);
  cyl(g, 0.22, 0.24, 0.035, metal, [0, 0.02, 0], 20);
  return g;
};

