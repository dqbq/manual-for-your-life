import {
  CapsuleGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SpotLight,
  TorusGeometry,
} from "three";
import type { LookId } from "./story";
import {
  box,
  buildChair,
  buildRoundTable,
  capsule,
  cyl,
  disc,
  labelTexture,
  makeClockFace,
  plane,
  sphere,
  std,
  torus,
} from "./setkit";
import {
  makePosterTexture,
  makeRugTexture,
  makeSkyTexture,
  makeWoodFloorTexture,
  makeStainTexture,
  toTexture,
} from "./textures";

/* ================================================================== */
/*  Bedroom                                                            */
/* ================================================================== */

export class BedroomSet {
  group = new Group();
  socks = new Group();
  private nightRig = new Group();
  private dayRig = new Group();
  private skyMat: MeshBasicMaterial;
  private nightSky = makeSkyTexture("night");
  private daySky = makeSkyTexture("morning");
  private clockHour = new Group();
  private clockMinute = new Group();
  private lampLight: PointLight | null = null;

  constructor() {
    const B = this.group;
    B.name = "bedroom";

    const woodFloor = new MeshStandardMaterial({ map: makeWoodFloorTexture(), roughness: 0.54, metalness: 0.04 });
    const walnut = std("#5c3d29", 0.62, 0.03);
    const plaster = std("#b7a189", 0.96);
    const cream = std("#e9dcc6", 0.9);
    const teal = std("#3d5665", 0.92);
    const tealDark = std("#2c4050", 0.92);
    const brass = std("#c49a52", 0.32, 0.82);
    const brassDark = std("#8f6d37", 0.38, 0.75);
    const clay = std("#b85c3d", 0.85);

    // ---- shell ---------------------------------------------------------
    box(B, 6.9, 0.12, 5.7, woodFloor, [0, -0.06, 0.08], [0, 0, 0], false, true);
    box(B, 6.9, 3.2, 0.16, plaster, [0, 1.6, -2.74], [0, 0, 0], false, true);
    box(B, 0.16, 3.2, 5.7, plaster, [-3.43, 1.6, 0.08], [0, 0, 0], false, true);
    box(B, 0.16, 3.2, 5.7, plaster, [3.43, 1.6, 0.08], [0, 0, 0], false, true);
    box(B, 6.9, 0.12, 5.7, std("#8a7862", 0.95), [0, 3.23, 0.08], [0, 0, 0], false, true);
    // ceiling beams
    for (const z of [-1.7, -0.25, 1.2]) box(B, 6.8, 0.13, 0.17, walnut, [0, 3.11, z], [0, 0, 0], false, false);
    // skirting boards
    box(B, 6.8, 0.13, 0.045, cream, [0, 0.065, -2.635], [0, 0, 0], false, false);
    box(B, 0.045, 0.13, 5.5, cream, [-3.325, 0.065, 0.08], [0, 0, 0], false, false);
    box(B, 0.045, 0.13, 5.5, cream, [3.325, 0.065, 0.08], [0, 0, 0], false, false);

    // ---- rug -------------------------------------------------------------
    const rug = plane(B, 3.3, 2.2, new MeshStandardMaterial({ map: makeRugTexture(), roughness: 0.97 }), [0.3, 0.007, 0.62], [-Math.PI / 2, 0, 0], true);
    rug.receiveShadow = true;

    // ---- window ----------------------------------------------------------
    this.skyMat = new MeshBasicMaterial({ map: this.nightSky });
    this.skyMat.color.setRGB(1.15, 1.2, 1.3);
    plane(B, 1.45, 1.25, this.skyMat, [1.35, 1.6, -2.652]);
    const frameMat = std("#e8dcc6", 0.7);
    box(B, 1.65, 0.075, 0.09, frameMat, [1.35, 2.262, -2.62]);
    box(B, 1.65, 0.075, 0.09, frameMat, [1.35, 0.938, -2.62]);
    box(B, 0.075, 1.4, 0.09, frameMat, [0.588, 1.6, -2.62]);
    box(B, 0.075, 1.4, 0.09, frameMat, [2.112, 1.6, -2.62]);
    box(B, 0.032, 1.26, 0.05, frameMat, [1.35, 1.6, -2.58]);
    box(B, 1.46, 0.032, 0.05, frameMat, [1.35, 1.62, -2.58]);
    box(B, 1.72, 0.06, 0.24, frameMat, [1.35, 0.9, -2.55]);
    // curtains: gathered pleats on either side
    const curtainMat = std("#56687c", 0.95);
    for (const side of [1, -1]) {
      const cx = 1.35 + side * 0.9;
      for (let i = 0; i < 4; i++) {
        const pleat = new Mesh(new CapsuleGeometry(0.07, 1.45, 4, 10), curtainMat);
        pleat.position.set(cx + (i - 1.5) * 0.075, 1.62, -2.56 + (i % 2) * 0.022);
        pleat.scale.set(1, 1, 0.42);
        pleat.castShadow = false;
        B.add(pleat);
      }
      const tie = torus(B, 0.16, 0.018, brassDark, [cx, 1.32 + (side === 1 ? 0.0 : 0.25), -2.53], [0, 0, 0], false);
      tie.scale.set(1, 0.6, 0.6);
    }
    cyl(B, 0.016, 0.016, 2.2, brass, [1.35, 2.4, -2.56], 12, [0, 0, Math.PI / 2], false);
    sphere(B, 0.04, brass, [0.24, 2.4, -2.56], { seg: 12, cast: false });
    sphere(B, 0.04, brass, [2.46, 2.4, -2.56], { seg: 12, cast: false });

    // ---- wall clock ------------------------------------------------------
    const clock = new Group();
    clock.position.set(1.35, 2.64, -2.63);
    B.add(clock);
    const faceMat = new MeshBasicMaterial({ map: makeClockFace() });
    const face = new Mesh(new CircleGeometry(0.172, 48), faceMat);
    face.position.z = 0.012;
    clock.add(face);
    torus(clock, 0.178, 0.02, walnut, [0, 0, 0.006], [0, 0, 0], true);
    torus(clock, 0.194, 0.012, brassDark, [0, 0, 0.006], [0, 0, 0], false);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      sphere(clock, 0.008, brassDark, [Math.sin(a) * 0.207, Math.cos(a) * 0.207, 0.01], { seg: 8, cast: false });
    }
    const handMat = std("#2b2118", 0.5, 0.2);
    const hh = new Mesh(new CapsuleGeometry(0.012, 0.09, 4, 8), handMat);
    hh.position.y = 0.05;
    hh.position.z = 0.024;
    this.clockHour.add(hh);
    clock.add(this.clockHour);
    const mh = new Mesh(new CapsuleGeometry(0.008, 0.13, 4, 8), handMat);
    mh.position.y = 0.07;
    mh.position.z = 0.029;
    this.clockMinute.add(mh);
    clock.add(this.clockMinute);
    sphere(clock, 0.02, brass, [0, 0, 0.036], { seg: 12, cast: false });
    this.setClock(2, 17);

    // ---- framed prints ---------------------------------------------------
    const makePrint = (x: number, y: number, w: number, h: number, kind: number) => {
      box(B, w + 0.09, h + 0.09, 0.035, walnut, [x, y, -2.648], [0, 0, 0], false, false);
      plane(B, w, h, new MeshStandardMaterial({ map: makePosterTexture(kind), roughness: 0.86 }), [x, y, -2.628], [0, 0, 0]);
    };
    makePrint(-2.75, 2.05, 0.62, 0.82, 0);
    makePrint(-2.02, 2.32, 0.42, 0.42, 1);
    makePrint(-2.72, 1.18, 0.46, 0.42, 2);

    // ---- bed -------------------------------------------------------------
    const bedX = -1.35;
    box(B, 1.86, 0.18, 2.52, walnut, [bedX, 0.23, -1.29]);
    for (const [lx, lz] of [[-0.83, -2.45], [0.83, -2.45], [-0.83, -0.17], [0.83, -0.17]] as [number, number][]) {
      cyl(B, 0.055, 0.048, 0.14, walnut, [bedX + lx, 0.07, lz], 12);
    }
    box(B, 1.94, 1.12, 0.1, walnut, [bedX, 0.78, -2.57]);
    const arch = new Mesh(new CapsuleGeometry(0.28, 1.3, 5, 16), walnut);
    arch.rotation.z = Math.PI / 2;
    arch.position.set(bedX, 1.34, -2.57);
    arch.scale.set(1, 1, 0.16);
    arch.castShadow = true;
    B.add(arch);
    // mattress and linen
    box(B, 1.74, 0.18, 2.4, std("#d7c8b3", 0.94), [bedX, 0.41, -1.31]);
    box(B, 1.8, 0.085, 2.08, teal, [bedX, 0.527, -1.19]);
    // duvet folds
    for (let i = 0; i < 4; i++) {
      const f = capsule(B, 0.045, 1.0, tealDark, [bedX - 0.6 + i * 0.4, 0.585, -0.55 + (i % 2) * 0.12], [0, 0, Math.PI / 2 + (i - 1.5) * 0.06]);
      f.scale.set(1, 1, 0.4);
    }
    box(B, 1.82, 0.055, 0.46, cream, [bedX, 0.59, -0.22]);
    box(B, 1.82, 0.026, 0.44, std("#c7b596", 0.95), [bedX, 0.623, -0.22]);
    // pillows
    const pillowMat = std("#eadfcd", 0.95);
    sphere(B, 1, pillowMat, [bedX - 0.41, 0.69, -2.16], { seg: 20, sx: 0.37, sy: 0.105, sz: 0.25, r: [-0.34, 0.05, 0] });
    sphere(B, 1, pillowMat, [bedX + 0.41, 0.69, -2.16], { seg: 20, sx: 0.37, sy: 0.105, sz: 0.25, r: [-0.34, -0.05, 0] });
    sphere(B, 1, clay, [bedX, 0.7, -1.94], { seg: 18, sx: 0.24, sy: 0.085, sz: 0.15, r: [-0.4, 0.1, 0.04] });
    // folded knit throw at the foot
    box(B, 1.84, 0.05, 0.42, std("#c9b79c", 0.97), [bedX, 0.595, -0.24]);
    for (let i = 0; i < 8; i++) {
      const t = capsule(B, 0.009, 0.08, std("#d8c8ae", 0.95), [bedX - 0.78 + i * 0.22, 0.572, 0.0], [0.2, 0, 0], false);
      t.scale.set(1, 1, 1);
    }

    // ---- bedside table + lamp -------------------------------------------
    box(B, 0.48, 0.1, 0.42, walnut, [-0.18, 0.55, -2.28]);
    box(B, 0.44, 0.42, 0.38, std("#6d4b33", 0.7), [-0.18, 0.32, -2.28]);
    box(B, 0.38, 0.16, 0.02, walnut, [-0.18, 0.37, -2.085]);
    sphere(B, 0.025, brass, [-0.18, 0.37, -2.06], { seg: 12 });
    for (const [lx, lz] of [[-0.36, -2.44], [0.0, -2.44], [-0.36, -2.12], [0.0, -2.12]] as [number, number][]) {
      cyl(B, 0.022, 0.018, 0.11, walnut, [lx, 0.055, lz], 10);
    }
    // lamp: turned base, stem, fabric shade with a warm bulb
    cyl(B, 0.055, 0.075, 0.035, brassDark, [-0.18, 0.645, -2.28], 20);
    sphere(B, 0.085, std("#3a5a57", 0.45), [-0.18, 0.76, -2.28], { seg: 20, sy: 1.25 });
    cyl(B, 0.012, 0.012, 0.16, brass, [-0.18, 0.9, -2.28], 10);
    const shadeMat = new MeshStandardMaterial({
      color: "#f2d6a4",
      roughness: 0.9,
      emissive: new Color("#ffb05a"),
      emissiveIntensity: 1.6,
      side: 2,
    });
    const shade = cyl(B, 0.1, 0.175, 0.22, shadeMat, [-0.18, 1.02, -2.28], 24, [0, 0, 0], false, false);
    shade.name = "lampShade";
    // little book stack and cup on the nightstand
    box(B, 0.2, 0.035, 0.15, std("#b5583a", 0.85), [-0.03, 0.618, -2.15], [0, 0.3, 0]);
    box(B, 0.18, 0.03, 0.13, std("#e0cfa9", 0.9), [-0.03, 0.65, -2.15], [0, 0.16, 0]);

    // ---- wardrobe --------------------------------------------------------
    box(B, 1.0, 2.2, 0.52, walnut, [2.86, 1.1, -2.36]);
    box(B, 0.05, 2.26, 0.58, walnut, [2.34, 1.13, -2.36]);
    for (const s of [1, -1]) {
      box(B, 0.45, 2.06, 0.03, std("#6a4931", 0.66), [2.86 + s * 0.24, 1.12, -2.085]);
      sphere(B, 0.024, brass, [2.86 + s * 0.07, 1.12, -2.05], { seg: 12 });
    }
    for (const [lx, lz] of [[2.42, -2.55], [3.3, -2.55], [2.42, -2.17], [3.3, -2.17]] as [number, number][]) cyl(B, 0.03, 0.024, 0.08, walnut, [lx, 0.04, lz], 10);

    // ---- breakfast table & chairs ---------------------------------------
    const tableMat = std("#8a5c38", 0.56, 0.02);
    const table = buildRoundTable(tableMat, brassDark, 0.48, 0.74);
    table.position.set(1.55, 0, 0.82);
    B.add(table);
    // linen runner
    const runner = disc(B, 0.495, std("#d8c9b0", 0.95), [1.55, 0.7415, 0.82]);
    runner.scale.set(1, 0.62, 1);
    const c1 = buildChair(walnut, std("#b85b3d", 0.92));
    c1.position.set(1.55, 0, 0.26);
    B.add(c1);
    const c2 = buildChair(walnut, std("#c8b89d", 0.92));
    c2.position.set(1.55, 0, 1.38);
    c2.rotation.y = Math.PI;
    B.add(c2);
    // vase with dried flowers
    cyl(B, 0.035, 0.05, 0.14, std("#d9c7ae", 0.5), [1.86, 0.81, 0.96], 18);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.2;
      capsule(B, 0.006, 0.0, std("#7c6a4a", 0.9), [1.86 + Math.cos(a) * 0.015, 0.91, 0.96 + Math.sin(a) * 0.015], [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], false);
      sphere(B, 0.032, std(i % 2 ? "#e2b15a" : "#d98a6a", 0.8), [1.86 + Math.cos(a) * 0.05, 1.0 + (i % 2) * 0.035, 0.96 + Math.sin(a) * 0.05], { seg: 12, sy: 1.2, cast: false });
      const stem = cyl(B, 0.004, 0.004, 0.2, std("#6d7b4a", 0.85), [1.86 + Math.cos(a) * 0.025, 0.93, 0.96 + Math.sin(a) * 0.025], 6, [Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14], false, false);
      void stem;
    }
    // plate with a croissant
    cyl(B, 0.14, 0.12, 0.018, std("#eadfcd", 0.35), [1.45, 0.75, 1.02], 28);
    torus(B, 0.13, 0.012, std("#cdbfa8", 0.4), [1.45, 0.762, 1.02], [Math.PI / 2, 0, 0], false);
    capsule(B, 0.045, 0.12, std("#c98a45", 0.78), [1.45, 0.8, 1.02], [0, 0.5, Math.PI / 2], true).scale.set(1, 1, 0.7);
    // jam jar
    cyl(B, 0.036, 0.036, 0.075, std("#e7d9c1", 0.35, 0.0), [1.24, 0.785, 0.99], 16);
    cyl(B, 0.03, 0.03, 0.02, std("#8f3f36", 0.35), [1.24, 0.78, 0.99], 16, [0, 0, 0], false, false);

    // ---- socks for shot 7 ------------------------------------------------
    const makeSock = (c1: string, c2: string) => {
      const g = new Group();
      const base = new MeshStandardMaterial({ color: c1, roughness: 0.94 });
      const stripe = new MeshStandardMaterial({ color: c2, roughness: 0.9 });
      const roll = new Mesh(new CapsuleGeometry(0.045, 0.1, 5, 14), base);
      roll.scale.set(1, 1, 0.72);
      roll.castShadow = true;
      g.add(roll);
      for (let i = 0; i < 3; i++) {
        const band = new Mesh(new TorusGeometry(0.0455, 0.0075, 8, 24), stripe);
        band.rotation.z = Math.PI / 2;
        band.position.x = -0.055 + i * 0.045;
        band.scale.set(0.75, 1, 1);
        g.add(band);
      }
      return g;
    };
    this.socks.add(makeSock("#d9a33a", "#26403c"), makeSock("#3e4c59", "#cbb999"));
    this.socks.children[0].position.set(-1.63, 0.605, -0.14);
    this.socks.children[1].position.set(-1.07, 0.605, -0.14);
    this.socks.visible = false;
    this.socks.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });
    B.add(this.socks);

    // ---- lights ----------------------------------------------------------
    B.add(this.nightRig, this.dayRig);

    const hemiN = new HemisphereLight("#6277ad", "#1d1512", 0.42);
    this.nightRig.add(hemiN);
    const moon = new DirectionalLight("#a8beff", 1.2);
    moon.position.set(2.3, 5.2, -6.2);
    moon.target.position.set(-0.7, 0.5, 0.9);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.camera.left = -4.6;
    moon.shadow.camera.right = 4.6;
    moon.shadow.camera.top = 4.8;
    moon.shadow.camera.bottom = -4.6;
    moon.shadow.camera.near = 0.5;
    moon.shadow.camera.far = 22;
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.03;
    moon.shadow.radius = 3;
    this.nightRig.add(moon, moon.target);
    const lamp = new PointLight("#ffb15c", 7.5, 6.5, 2);
    lamp.position.set(-0.18, 1.03, -2.1);
    this.lampLight = lamp;
    this.nightRig.add(lamp);
    const bookGlow = new SpotLight("#ffd9a8", 8.5, 5.0, 0.7, 0.85, 1.5);
    bookGlow.position.set(-2.45, 0.95, 1.0);
    bookGlow.target.position.set(-1.42, 0.05, 0.02);
    this.nightRig.add(bookGlow, bookGlow.target);
    const fillN = new PointLight("#7688c7", 2.2, 9, 2);
    fillN.position.set(0.9, 2.3, 2.4);
    this.nightRig.add(fillN);
    const windowGlowN = new PointLight("#ffbd7a", 1.6, 5, 2);
    windowGlowN.position.set(1.2, 1.7, -2.0);
    this.nightRig.add(windowGlowN);

    const hemiD = new HemisphereLight("#ffe9d0", "#6b5540", 0.55);
    this.dayRig.add(hemiD);
    const sun = new DirectionalLight("#ffd197", 1.85);
    sun.position.set(2.0, 5.6, -6.0);
    sun.target.position.set(0.85, 0.55, 0.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -4.8;
    sun.shadow.camera.right = 4.8;
    sun.shadow.camera.top = 5.0;
    sun.shadow.camera.bottom = -4.8;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 22;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    this.dayRig.add(sun, sun.target);
    const fillD = new PointLight("#ffe9d0", 3.4, 10, 2);
    fillD.position.set(0.7, 2.2, 2.4);
    this.dayRig.add(fillD);
    const windowFill = new PointLight("#ffd9a6", 2.6, 6, 2);
    windowFill.position.set(1.35, 1.8, -2.15);
    this.dayRig.add(windowFill);

    // fake volumetric window beams (subtle)
    const beamMat = new MeshBasicMaterial({ color: "#ffdca8", transparent: true, opacity: 0.035, depthWrite: false, side: 2 });
    const beam = new Mesh(new PlaneGeometry(1.2, 2.6), beamMat);
    beam.position.set(1.25, 1.35, -1.55);
    beam.rotation.set(-0.62, 0.12, -0.28);
    beam.castShadow = false;
    this.dayRig.add(beam);

    // textures used only to warm the palette (avoid unused import removal)
    void makeStainTexture;
    void toTexture;
    void labelTexture;
    void this.clockHour;
  }

  setClock(h: number, m: number) {
    this.clockHour.rotation.z = -(((h % 12) + m / 60) / 12) * Math.PI * 2;
    this.clockMinute.rotation.z = -(m / 60) * Math.PI * 2;
  }

  applyLook(look: LookId) {
    const night = look === "bedNight";
    this.nightRig.visible = night;
    this.dayRig.visible = !night;
    this.skyMat.map = night ? this.nightSky : this.daySky;
    this.skyMat.color.setRGB(night ? 1.12 : 1.18, night ? 1.18 : 1.12, night ? 1.3 : 1.02);
    this.skyMat.needsUpdate = true;
    this.setClock(night ? 2 : 8, night ? 17 : 10);
  }

  update(time: number) {
    if (this.lampLight) this.lampLight.intensity = 7.5 + Math.sin(time * 7.3) * 0.22 + Math.sin(time * 13.1) * 0.14;
  }
}
