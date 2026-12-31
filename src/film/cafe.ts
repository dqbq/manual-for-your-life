import {
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RectAreaLight,
  SphereGeometry,
  Vector3,
} from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { stage } from "./core";
import { makeShaftMesh, placeShaft, updateShaftTime } from "./props";
import {
  box,
  buildChair,
  buildPlant,
  buildRoundTable,
  capsule,
  cyl,
  labelTexture,
  makeGlowTexture,
  plane,
  sphere,
  std,
  torus,
  type V3,
} from "./setkit";
import { makeMenuTexture, makePosterTexture, makeSkyTexture, makeTerrazzoTexture } from "./textures";

RectAreaLightUniformsLib.init();

export const CAFE = {
  x: stage.cafe,
  tableTop: 0.74,
  manualY: 0.748,
  table: [0.95, 0.28] as [number, number],
  manSeat: [0.36, 0.28] as [number, number],
  womanSeat: [1.54, 0.28] as [number, number],
  manual: [0.78, 0.28] as [number, number],
  cup: [0.55, 0.5] as [number, number],
  doorX: 2.9,
  doorZ: -2.64,
  doorHingeX: 3.4,
  window: [-0.65, 2.02] as [number, number],
  pendant: [0.55, 2.36, 0.42] as V3,
  chairScarf: [1.54, 0.5, 0.28] as V3,
};

export class CafeSet {
  group = new Group();
  floorMesh!: Mesh;
  reflective: Object3D[] = [];
  private doorLeaf = new Group();
  private bell = new Group();
  private pendants: { light: PointLight; base: number; phase: number }[] = [];
  private shafts: Mesh[] = [];
  private doorGlowMat!: MeshBasicMaterial;
  private sun!: DirectionalLight;

  constructor() {
    const G = this.group;
    G.name = "cafe";
    G.position.x = CAFE.x;

    const wall = std("#c7b093", 0.95);
    const wallDark = std("#a98f75", 0.95);
    const teal = std("#22433f", 0.82);
    const tealDeep = std("#183330", 0.86);
    const walnut = std("#5c3d29", 0.62, 0.03);
    const brass = std("#c59a51", 0.3, 0.86);
    const brassDark = std("#8d6d3c", 0.38, 0.74);
    const cream = std("#e6d8c0", 0.9);
    const plasterCeil = std("#2b2019", 0.95);

    // ---- shell ---------------------------------------------------------
    const floorTex = makeTerrazzoTexture();
    const floorMat = new MeshStandardMaterial({ map: floorTex, roughness: 0.24, metalness: 0.32, envMapIntensity: 1.25, color: "#ffffff" });
    this.floorMesh = box(G, 8.8, 0.2, 8.0, floorMat, [0, -0.1, 0.8], [0, 0, 0], false, true);
    this.reflective.push(this.floorMesh);
    box(G, 8.8, 3.5, 0.16, wall, [0, 1.75, -2.82], [0, 0, 0], false, true);
    box(G, 0.16, 3.5, 7.7, wallDark, [-4.4, 1.75, 0.82], [0, 0, 0], false, true);
    box(G, 0.16, 3.5, 7.7, wallDark, [4.4, 1.75, 0.82], [0, 0, 0], false, true);
    box(G, 8.8, 0.1, 7.8, plasterCeil, [0, 3.48, 0.8], [0, 0, 0], false, false);
    for (const z of [-1.9, -0.5, 0.9, 2.3]) box(G, 8.7, 0.17, 0.2, walnut, [0, 3.33, z], [0, 0, 0], false, false);

    // wainscoting (leave the doorway clear)
    const wainscot = (x0: number, x1: number) => {
      const w = x1 - x0;
      const cx = (x0 + x1) / 2;
      box(G, w, 1.02, 0.055, teal, [cx, 0.51, -2.705], [0, 0, 0], false, true);
      box(G, w, 0.075, 0.095, walnut, [cx, 1.06, -2.69], [0, 0, 0], false, true);
      box(G, w, 0.12, 0.07, tealDeep, [cx, 0.06, -2.69], [0, 0, 0], false, true);
      for (let x = x0 + 0.36; x < x1 - 0.15; x += 0.56) box(G, 0.035, 0.86, 0.03, tealDeep, [x, 0.55, -2.675], [0, 0, 0], false, false);
    };
    wainscot(-4.4, 2.34);
    wainscot(3.46, 4.4);

    // ---- window --------------------------------------------------------
    const [wx, wy] = CAFE.window;
    const winW = 1.95;
    const winH = 1.98;
    const goldTex = makeSkyTexture("golden");
    const windowMat = new MeshBasicMaterial({ map: goldTex });
    windowMat.color.setRGB(1.14, 1.05, 0.95);
    plane(G, winW, winH, windowMat, [wx, wy, -2.735]);
    // deep wooden frame and mullions
    box(G, winW + 0.24, 0.11, 0.16, walnut, [wx, wy + winH / 2 + 0.055, -2.68]);
    box(G, winW + 0.24, 0.11, 0.16, walnut, [wx, wy - winH / 2 - 0.055, -2.68]);
    box(G, 0.11, winH + 0.22, 0.16, walnut, [wx - winW / 2 - 0.055, wy, -2.68]);
    box(G, 0.11, winH + 0.22, 0.16, walnut, [wx + winW / 2 + 0.055, wy, -2.68]);
    for (const dx of [-winW / 6, winW / 6]) box(G, 0.045, winH, 0.08, walnut, [wx + dx, wy, -2.69]);
    for (const dy of [-winH / 6, winH / 6]) box(G, winW, 0.045, 0.08, walnut, [wx, wy + dy, -2.69]);
    box(G, winW + 0.42, 0.075, 0.3, cream, [wx, wy - winH / 2 - 0.15, -2.62]);
    // gathered linen curtains
    const sheer = std("#d8c2a3", 0.95);
    for (const s of [1, -1]) {
      const cx = wx + s * (winW / 2 + 0.24);
      for (let i = 0; i < 4; i++) {
        const pl = capsule(G, 0.06, winH + 0.1, sheer, [cx + (i - 1.5) * 0.07, wy + 0.02, -2.61 + (i % 2) * 0.02]);
        pl.scale.set(1, 1, 0.42);
        pl.castShadow = false;
      }
    }
    cyl(G, 0.015, 0.015, winW + 1.5, brass, [wx, wy + winH / 2 + 0.2, -2.605], 12, [0, 0, Math.PI / 2], false);
    sphere(G, 0.04, brass, [wx - winW / 2 - 0.72, wy + winH / 2 + 0.2, -2.605], { seg: 12, cast: false });
    sphere(G, 0.04, brass, [wx + winW / 2 + 0.72, wy + winH / 2 + 0.2, -2.605], { seg: 12, cast: false });

    // ---- doorway ---------------------------------------------------------
    const dx = CAFE.doorX;
    this.doorGlowMat = new MeshBasicMaterial({ color: new Color(1.05, 0.9, 0.68) });
    plane(G, 0.95, 2.16, this.doorGlowMat, [dx, 1.08, -2.73]);
    // frame
    box(G, 0.12, 2.35, 0.2, walnut, [dx - 0.56, 1.175, -2.66]);
    box(G, 0.12, 2.35, 0.2, walnut, [dx + 0.56, 1.175, -2.66]);
    box(G, 1.24, 0.14, 0.2, walnut, [dx, 2.34, -2.66]);
    box(G, 0.06, 2.3, 0.1, brassDark, [dx + 0.46, 1.15, -2.56], [0, 0, 0], false, false);
    box(G, 0.9, 0.035, 0.34, brassDark, [dx, 0.018, -2.6], [0, 0, 0], false, true);
    // leaf, hinged on the right
    this.doorLeaf.position.set(CAFE.doorHingeX, 0, -2.63);
    G.add(this.doorLeaf);
    const leaf = this.doorLeaf;
    box(leaf, 0.86, 0.86, 0.045, teal, [-0.44, 0.49, 0], [0, 0, 0], true, true);
    box(leaf, 0.64, 0.56, 0.015, tealDeep, [-0.44, 0.49, 0.03], [0, 0, 0], false, false);
    box(leaf, 0.64, 0.56, 0.015, tealDeep, [-0.44, 0.49, -0.03], [0, 0, 0], false, false);
    box(leaf, 0.07, 2.14, 0.06, walnut, [-0.035, 1.07, 0]);
    box(leaf, 0.07, 2.14, 0.06, walnut, [-0.855, 1.07, 0]);
    box(leaf, 0.88, 0.08, 0.06, walnut, [-0.44, 2.1, 0]);
    box(leaf, 0.88, 0.056, 0.05, walnut, [-0.44, 0.93, 0]);
    const doorGlass = new MeshPhysicalMaterial({ color: "#d8b483", roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.42, side: DoubleSide });
    plane(leaf, 0.78, 1.08, doorGlass, [-0.44, 1.5, 0], [0, 0, 0]);
    plane(leaf, 0.78, 1.08, doorGlass, [-0.44, 1.5, -0.004], [0, Math.PI, 0]);
    box(leaf, 0.028, 0.42, 0.028, brass, [-0.8, 1.06, 0.045]);
    sphere(leaf, 0.035, brass, [-0.8, 1.27, 0.045], { seg: 12 });
    box(leaf, 0.8, 0.1, 0.01, brassDark, [-0.44, 0.1, 0.028], [0, 0, 0], false, false);
    for (const y of [0.36, 1.86]) cyl(leaf, 0.022, 0.022, 0.16, brassDark, [0, y, 0.045], 12);
    // small "OPEN" sign hanging on the glass
    plane(leaf, 0.26, 0.12, new MeshBasicMaterial({ map: labelTexture("OPEN", { w: 320, h: 140, bg: "#f2e6cf", fg: "#26433f", font: 70, border: "none" }) }), [-0.44, 1.62, 0.03]);
    // the bell above
    torus(G, 0.08, 0.012, brass, [dx, 2.55, -2.61], [0, 0, 0], false, Math.PI);
    this.bell.position.set(dx, 2.53, -2.58);
    G.add(this.bell);
    const bellMat = std("#c79a4d", 0.24, 0.9);
    const bellBody = sphere(this.bell, 0.085, bellMat, [0, -0.03, 0], { seg: 18, sy: 1.1, cast: true });
    bellBody.geometry.dispose();
    bellBody.geometry = new SphereGeometry(0.085, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
    sphere(this.bell, 0.022, brassDark, [0, -0.095, 0], { seg: 12, cast: false });
    torus(this.bell, 0.03, 0.008, brass, [0, 0.07, 0], [0, 0, 0], false);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cyl(this.bell, 0.008, 0.008, 0.07, std("#f2e4c8", 0.8), [Math.cos(a) * 0.028, 0.02, Math.sin(a) * 0.028], 6, [0, 0, 0.25 * Math.cos(a)], false, false);
    }

    // ---- poster and a little shelf between window and door ---------------
    box(G, 0.68, 0.88, 0.035, walnut, [1.28, 2.03, -2.7], [0, 0, 0], false, false);
    plane(G, 0.56, 0.76, new MeshStandardMaterial({ map: makePosterTexture(1), roughness: 0.86 }), [1.28, 2.03, -2.675]);
    box(G, 1.55, 0.05, 0.2, walnut, [1.3, 1.42, -2.64]);
    for (const [bx, bh, bc] of [[0.8, 0.24, "#b7593f"], [0.87, 0.2, "#d8a33c"], [0.93, 0.22, "#28433f"], [1.62, 0.22, "#e6d8c0"], [1.7, 0.24, "#8f3f35"], [1.78, 0.2, "#d8a33c"]] as [number, number, string][]) {
      box(G, 0.045, bh, 0.15, std(bc, 0.88), [bx, 1.445 + bh / 2, -2.64], [0, 0, bx % 0.2 > 0.1 ? 0.06 : -0.04], true, false);
    }
    cyl(G, 0.05, 0.045, 0.085, std("#d8c8ae", 0.4), [1.25, 1.49, -2.63], 16);
    for (let i = 0; i < 3; i++) sphere(G, 0.06, std(i === 1 ? "#d99a4a" : "#d7b36a", 0.75), [1.25 + (i - 1) * 0.03, 1.58 + (i % 2) * 0.04, -2.63], { seg: 10 });

    // ---- counter ---------------------------------------------------------
    const counterX = -2.92;
    box(G, 2.52, 0.98, 0.8, teal, [counterX, 0.49, -2.25], [0, 0, 0], true, true);
    for (let i = 0; i < 6; i++) box(G, 0.045, 0.88, 0.035, tealDeep, [-4.05 + i * 0.45, 0.52, -1.835], [0, 0, 0], false, false);
    box(G, 2.62, 0.075, 0.94, new MeshStandardMaterial({ color: "#d9c7ae", roughness: 0.3, metalness: 0.1, envMapIntensity: 1.1 }), [counterX, 1.035, -2.2]);
    box(G, 2.62, 0.15, 0.83, tealDeep, [counterX, 0.075, -2.23], [0, 0, 0], false, true);
    cyl(G, 0.022, 0.022, 2.45, brass, [counterX, 0.19, -1.79], 14, [0, 0, Math.PI / 2], false);
    // back shelves
    for (const y of [1.5, 1.95]) box(G, 2.2, 0.045, 0.24, walnut, [counterX + 0.05, y, -2.64]);
    for (let i = 0; i < 11; i++) {
      const bx = -3.85 + i * 0.185 + (i % 2) * 0.03;
      const h = 0.18 + ((i * 7) % 5) * 0.035;
      const col = ["#a8553a", "#d9a33c", "#28433f", "#cbbda2", "#7a8f6a", "#8a3f36"][i % 6];
      cyl(G, 0.038, 0.045, h, std(col, 0.35, 0.05), [bx, i > 5 ? 2.15 + h / 2 : 1.7 + h / 2, -2.62], 14);
      if (i % 3 === 0) cyl(G, 0.02, 0.024, 0.06, std("#e6dbc6", 0.6), [bx, (i > 5 ? 2.15 : 1.7) + h + 0.03, -2.62], 10);
    }
    // menu board
    box(G, 1.82, 1.5, 0.05, walnut, [counterX, 2.34, -2.7], [0, 0, 0], false, false);
    plane(G, 1.7, 1.38, new MeshBasicMaterial({ map: makeMenuTexture() }), [counterX, 2.34, -2.67]);
    // espresso machine
    const steel = std("#b7b1a5", 0.26, 0.85);
    const machine = new Group();
    machine.position.set(-3.28, 1.073, -2.2);
    G.add(machine);
    box(machine, 0.6, 0.33, 0.4, steel, [0, 0.165, 0]);
    box(machine, 0.62, 0.055, 0.42, std("#2a2b2c", 0.4, 0.4), [0, 0.36, 0]);
    box(machine, 0.5, 0.045, 0.05, brass, [0, 0.4, 0]);
    for (const s of [1, -1]) {
      cyl(machine, 0.055, 0.055, 0.07, std("#3a3b3d", 0.28, 0.8), [s * 0.16, 0.2, 0.22], 16, [Math.PI / 2, 0, 0]);
      cyl(machine, 0.022, 0.022, 0.12, std("#2a2b2c", 0.5, 0.3), [s * 0.16, 0.13, 0.28], 10, [0.35, 0, 0]);
      cyl(machine, 0.036, 0.03, 0.06, std("#e8dcc8", 0.3), [s * 0.16, 0.035, 0.28], 14);
      sphere(machine, 0.022, brass, [s * 0.24, 0.3, 0.205], { seg: 10, cast: false });
    }
    box(machine, 0.52, 0.025, 0.16, std("#74777a", 0.2, 0.8), [0, 0.015, 0.2]);
    capsule(machine, 0.012, 0.22, steel, [0.31, 0.24, 0.1], [0.25, 0, 0.2]);
    // grinder, cups, pastry dome
    cyl(G, 0.07, 0.08, 0.3, std("#36393b", 0.4, 0.5), [-2.66, 1.22, -2.2], 16);
    const hopper = new Mesh(new SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), new MeshPhysicalMaterial({ color: "#b6c8c6", roughness: 0.1, transparent: true, opacity: 0.35 }));
    hopper.position.set(-2.66, 1.42, -2.2);
    G.add(hopper);
    for (let i = 0; i < 5; i++) cyl(G, 0.036, 0.03, 0.07, std("#e8dcc7", 0.32), [-2.45 + (i % 2) * 0.085, 1.108 + i * 0.012, -2.16 + Math.floor(i / 2) * 0.085], 16);
    cyl(G, 0.2, 0.22, 0.025, std("#e1d1b8", 0.35), [-1.98, 1.085, -2.15], 28);
    const dome = new Mesh(new SphereGeometry(0.2, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), new MeshPhysicalMaterial({ color: "#d9e4e2", roughness: 0.06, transparent: true, opacity: 0.24, side: DoubleSide }));
    dome.position.set(-1.98, 1.1, -2.15);
    G.add(dome);
    sphere(G, 0.04, brass, [-1.98, 1.31, -2.15], { seg: 12 });
    for (let i = 0; i < 4; i++) capsule(G, 0.04, 0.11, std("#c88a45", 0.76), [-2.06 + (i % 2) * 0.13, 1.135 + Math.floor(i / 2) * 0.03, -2.24 + (i % 3) * 0.07], [0, 0.5 * i, Math.PI / 2]).scale.set(1.2, 1, 0.72);

    // ---- hero table and chairs ------------------------------------------
    const marble = new MeshStandardMaterial({ color: "#cfc4b4", roughness: 0.34, metalness: 0.08, envMapIntensity: 0.85 });
    const heroTable = buildRoundTable(marble, brassDark, 0.5, CAFE.tableTop);
    heroTable.position.set(CAFE.table[0], 0, CAFE.table[1]);
    G.add(heroTable);
    const tableTopMesh = heroTable.children[0];
    tableTopMesh.name = "heroTableTop";
    this.reflective.push(tableTopMesh);
    const chairSeatA = std("#b55a3d", 0.92);
    const chairSeatB = std("#d2c0a3", 0.92);
    const chairMan = buildChair(walnut, chairSeatA);
    chairMan.position.set(CAFE.manSeat[0], 0, CAFE.manSeat[1]);
    chairMan.rotation.y = Math.PI / 2;
    G.add(chairMan);
    const chairWoman = buildChair(walnut, chairSeatB);
    chairWoman.position.set(CAFE.womanSeat[0], 0, CAFE.womanSeat[1]);
    chairWoman.rotation.y = -Math.PI / 2;
    G.add(chairWoman);

    // second table by the counter
    const table2 = buildRoundTable(marble, brassDark, 0.42, CAFE.tableTop);
    table2.position.set(-1.5, 0, 1.5);
    G.add(table2);
    const c2a = buildChair(walnut, chairSeatB);
    c2a.position.set(-1.5, 0, 0.92);
    G.add(c2a);
    const c2b = buildChair(walnut, chairSeatA);
    c2b.position.set(-1.5, 0, 2.08);
    c2b.rotation.y = Math.PI;
    G.add(c2b);
    // table lantern + a cup on the second table
    cyl(G, 0.05, 0.06, 0.1, std("#2b4340", 0.4, 0.2), [-1.56, 0.8, 1.55], 16);
    sphere(G, 0.06, new MeshStandardMaterial({ color: "#ffe1ae", emissive: new Color("#ffb45e"), emissiveIntensity: 1.6, roughness: 0.5 }), [-1.56, 0.9, 1.55], { seg: 14, cast: false });
    cyl(G, 0.04, 0.03, 0.075, std("#e7dcc8", 0.3), [-1.4, 0.78, 1.42], 18);

    // ---- pendant lamps ---------------------------------------------------
    const globeMat = new MeshStandardMaterial({ color: "#ffe4b8", emissive: new Color("#ffbe6c"), emissiveIntensity: 2.4, roughness: 0.35 });
    const makePendant = (x: number, y: number, z: number, intensity: number, withLight: boolean) => {
      const drop = 3.32 - y;
      cyl(G, 0.007, 0.007, drop - 0.12, std("#1f1c19", 0.6, 0.3), [x, 3.32 - drop / 2 + 0.06, z], 8, [0, 0, 0], false, false);
      cyl(G, 0.042, 0.05, 0.09, brass, [x, y + 0.16, z], 16);
      sphere(G, 0.12, globeMat, [x, y, z], { seg: 22 });
      const cap = torus(G, 0.11, 0.02, brass, [x, y - 0.052, z], [Math.PI / 2, 0, 0], false);
      void cap;
      if (withLight) {
        const light = new PointLight("#ffc07d", intensity, 6.2, 2);
        light.position.set(x, y - 0.12, z);
        G.add(light);
        this.pendants.push({ light, base: intensity, phase: x * 3.7 + z * 1.9 });
      }
    };
    makePendant(CAFE.pendant[0], CAFE.pendant[1], CAFE.pendant[2], 6.5, true);
    makePendant(1.52, 2.58, 0.08, 3.8, true);
    makePendant(-2.52, 2.42, -2.0, 4.4, true);
    makePendant(-3.32, 2.56, -2.06, 0, false);
    makePendant(-1.94, 2.5, -2.1, 0, false);

    // ---- plants, door side details ---------------------------------------
    const plantA = buildPlant(1.55, "#3f5a3f", "#b5674a", 0.24);
    plantA.position.set(3.82, 0, -2.08);
    G.add(plantA);
    const plantB = buildPlant(1.25, "#4b6a44", "#d8c7ae", 0.19);
    plantB.position.set(-3.95, 0, 2.9);
    G.add(plantB);
    const plantC = buildPlant(0.62, "#57744b", "#c9a15a", 0.11);
    plantC.position.set(-2.68, 1.075, -2.3);
    G.add(plantC);
    // umbrella stand by the door
    cyl(G, 0.13, 0.11, 0.5, std("#4b5f5d", 0.45, 0.3), [3.72, 0.25, -2.25], 18);
    for (let i = 0; i < 3; i++) {
      cyl(G, 0.016, 0.012, 0.86, std(["#223f3c", "#a8553a", "#d9a33c"][i], 0.6), [3.72 + (i - 1) * 0.055, 0.55, -2.25 + (i % 2) * 0.04], 8, [0.1 * (i - 1), 0, 0.14 * (i - 1)]);
    }
    // small chalkboard easel near the counter
    const easel = new Group();
    easel.position.set(-3.75, 0, 0.25);
    easel.rotation.y = 0.55;
    G.add(easel);
    box(easel, 0.6, 0.86, 0.05, walnut, [0, 0.78, 0], [-0.12, 0, 0]);
    plane(easel, 0.52, 0.76, new MeshBasicMaterial({ map: makeMenuTexture() }), [0, 0.78, 0.028], [-0.12, 0, 0]);
    capsule(easel, 0.022, 0.95, walnut, [-0.25, 0.5, -0.08], [0.16, 0, 0.16]);
    capsule(easel, 0.022, 0.95, walnut, [0.25, 0.5, -0.08], [0.16, 0, -0.16]);

    // throw blanket folded on the woman's chair back for warmth (not the scarf)
    box(G, 0.36, 0.05, 0.24, std("#cbb79a", 0.96), [CAFE.womanSeat[0], 0.49, CAFE.womanSeat[1]], [0, Math.PI / 2 + 0.1, 0], true, true).visible = false;

    // ---- lighting --------------------------------------------------------
    const hemi = new HemisphereLight("#ffe4c6", "#3a2a20", 0.34);
    G.add(hemi);
    this.sun = new DirectionalLight("#ffb877", 2.4);
    this.sun.position.set(-4.8, 5.7, -7.2);
    this.sun.target.position.set(0.9, 0.45, 1.15);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -5;
    this.sun.shadow.camera.right = 5;
    this.sun.shadow.camera.top = 5;
    this.sun.shadow.camera.bottom = -5;
    this.sun.shadow.camera.near = 0.5;
    this.sun.shadow.camera.far = 26;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    G.add(this.sun, this.sun.target);
    // big golden window as an area light
    const rect = new RectAreaLight("#ffc78e", 6.5, winW * 0.95, winH * 0.95);
    rect.position.set(wx, wy, -2.45);
    G.add(rect);
    G.updateMatrixWorld(true);
    rect.lookAt(new Vector3(CAFE.x + 0.35, 1.1, 0.9));
    // soft fill so the actors' camera side stays readable
    const fill = new PointLight("#ffd6ad", 3.0, 11, 2);
    fill.position.set(0.6, 2.7, 3.6);
    G.add(fill);

    // volumetric shafts from the big window
    const s1 = makeShaftMesh("#ffcf8f", 0.34, 1.2, 1, 0.075, 1.3);
    placeShaft(s1, new Vector3(wx - 1.15, wy + 0.65, -2.35), new Vector3(wx - 0.45, 0.03, 1.25));
    G.add(s1);
    this.shafts.push(s1);
    const s2 = makeShaftMesh("#ffd9a6", 0.26, 0.9, 1, 0.055, 2.7);
    placeShaft(s2, new Vector3(wx - 0.35, wy + 0.5, -2.3), new Vector3(wx + 0.35, 0.06, 0.6));
    G.add(s2);
    this.shafts.push(s2);
    // soft god-ray cross plane so low angles still catch light
    const sheetMat = new MeshBasicMaterial({ color: "#ffd7a0", transparent: true, opacity: 0.02, depthWrite: false, side: DoubleSide, blending: 2 });
    const sheet = new Mesh(new PlaneGeometry(1.8, 3.3), sheetMat);
    sheet.position.set(wx + 0.55, 1.45, -0.9);
    sheet.rotation.set(-0.5, 0.1, -0.35);
    sheet.renderOrder = 2;
    G.add(sheet);
    const glow = glowSpriteAt(wx, 2.1, -2.63, 2.5);
    G.add(glow);

    this.setDoor(0, 0);
  }

  setDoor(angle: number, bellSwing = 0) {
    this.doorLeaf.rotation.y = angle;
    this.bell.rotation.z = bellSwing * 0.65;
    this.bell.rotation.x = bellSwing * 0.3;
    this.bell.position.y = 2.53 - Math.abs(bellSwing) * 0.006;
  }

  applyLook(_look: string) {
    // the café has a single golden look; kept for symmetry with the other sets
    void _look;
  }

  update(time: number) {
    for (const p of this.pendants) {
      p.light.intensity = p.base * (0.985 + Math.sin(time * 8.3 + p.phase) * 0.015 + Math.sin(time * 3.1 + p.phase * 2) * 0.012);
    }
    for (const s of this.shafts) updateShaftTime(s, time);
  }
}

const glowSpriteAt = (x: number, y: number, z: number, size: number) => {
  const tex = makeGlowTexture();
  const mat = new MeshBasicMaterial({ map: tex, color: new Color("#ffd7a0"), transparent: true, opacity: 0.5, depthWrite: false, blending: 2 });
  const m = new Mesh(new PlaneGeometry(size, size), mat);
  m.position.set(x, y, z);
  m.renderOrder = 3;
  return m;
};
