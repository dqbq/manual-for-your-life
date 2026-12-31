import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LineSegments,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";
import type { Character } from "./character";
import { clamp, hash } from "./core";
import {
  drawManualCover,
  drawManualPage,
  handWidth,
  makeBookCoverCanvas,
  makeManualPageCanvases,
  makeStainTexture,
  PAGE_H,
  PAGE_W,
  toTexture,
  type C2D,
  type SpreadState,
} from "./textures";

/* ================================================================== */
/*  The Manual                                                         */
/* ================================================================== */

const bendPage = (w: number, h: number) => {
  const g = new PlaneGeometry(w, h, 14, 8);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = Math.abs(x) / (w / 2);
    pos.setY(i, 0.006 + 0.008 * nx * nx + 0.0022 * Math.cos((z / h) * Math.PI));
  }
  g.computeVertexNormals();
  return g;
};

export class Manual {
  root = new Group();
  closed = new Group();
  open = new Group();
  flipA = new Group();
  flipB = new Group();
  private leftCanvas: HTMLCanvasElement;
  private rightCanvas: HTMLCanvasElement;
  private leftCtx: C2D;
  private rightCtx: C2D;
  private leftTex: CanvasTexture;
  private rightTex: CanvasTexture;
  private coverCanvas: HTMLCanvasElement;
  private coverCtx: C2D;
  private coverTex: CanvasTexture;
  private state: SpreadState = { spread: "night" };
  private dirty = true;

  constructor() {
    this.root.name = "manual";
    const coverW = 0.192;
    const coverH = 0.258;

    // ---- materials -------------------------------------------------------
    const cloth = new MeshStandardMaterial({ color: "#bd8c3f", roughness: 0.86, metalness: 0.02 });
    const clothDark = new MeshStandardMaterial({ color: "#8c652c", roughness: 0.9 });
    const pagesMat = new MeshStandardMaterial({ color: "#efe3cb", roughness: 0.92 });
    const pageEdgeMat = new MeshStandardMaterial({ color: "#dccdae", roughness: 0.95 });
    const bandMat = new MeshStandardMaterial({ color: "#3a2a1c", roughness: 0.6 });

    // ---- cover canvases --------------------------------------------------
    const cover = makeBookCoverCanvas();
    this.coverCanvas = cover.canvas;
    this.coverCtx = cover.ctx;
    drawManualCover(this.coverCtx);
    this.coverTex = toTexture(this.coverCanvas, { wrap: false });
    this.coverTex.anisotropy = 8;

    const pageCanv = makeManualPageCanvases();
    this.leftCanvas = pageCanv.L.canvas;
    this.leftCtx = pageCanv.L.ctx;
    this.rightCanvas = pageCanv.R.canvas;
    this.rightCtx = pageCanv.R.ctx;
    this.leftTex = toTexture(this.leftCanvas, { wrap: false });
    this.rightTex = toTexture(this.rightCanvas, { wrap: false });
    this.leftTex.anisotropy = 8;
    this.rightTex.anisotropy = 8;

    // ---- closed booklet --------------------------------------------------
    const closed = this.closed;
    const backCover = new Mesh(new PlaneGeometry(coverW, coverH), clothDark);
    backCover.rotation.x = Math.PI / 2;
    backCover.position.y = 0.001;
    closed.add(backCover);
    const spine = new Mesh(new CapsuleGeometry(0.017, coverH - 0.034, 4, 10), clothDark);
    spine.rotation.x = Math.PI / 2;
    spine.position.set(-coverW / 2 + 0.004, 0.017, 0);
    spine.scale.set(0.62, 1, 1.0);
    closed.add(spine);
    const pageBlock = new Mesh(new PlaneGeometry(coverW - 0.008, coverH - 0.008), pageEdgeMat);
    pageBlock.rotation.x = -Math.PI / 2;
    pageBlock.position.set(0.002, 0.0175, 0);
    closed.add(pageBlock);
    // striped page edges
    for (let i = 0; i < 3; i++) {
      const edge = new Mesh(new PlaneGeometry(coverW - 0.01, 0.002), pagesMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(0.003, 0.014 + i * 0.003, 0.0);
      edge.scale.set(1, 1, 0.98);
      closed.add(edge);
    }
    const frontBoard = new Mesh(new PlaneGeometry(coverW, coverH), cloth);
    frontBoard.rotation.x = -Math.PI / 2;
    frontBoard.position.y = 0.031;
    closed.add(frontBoard);
    const coverLabel = new Mesh(new PlaneGeometry(coverW - 0.004, coverH - 0.004), new MeshStandardMaterial({ map: this.coverTex, roughness: 0.76, metalness: 0.02 }));
    coverLabel.rotation.x = -Math.PI / 2;
    coverLabel.position.y = 0.0322;
    coverLabel.castShadow = false;
    closed.add(coverLabel);
    // elastic band
    const band = new Mesh(new TorusGeometry(coverH / 2 - 0.006, 0.0032, 6, 4), bandMat);
    band.rotation.x = Math.PI / 2;
    band.rotation.z = Math.PI / 2;
    band.position.set(0, 0.0325, -coverH / 2 + 0.05);
    band.scale.set(1, 1.0, 1.2);
    closed.add(band);

    // ---- open spread -----------------------------------------------------
    const open = this.open;
    for (const s of [1, -1] as const) {
      const board = new Mesh(new PlaneGeometry(coverW + 0.012, coverH + 0.022), s === 1 ? cloth : clothDark);
      board.rotation.x = -Math.PI / 2;
      board.position.set(s * (coverW / 2 + 0.008), -0.004, 0);
      open.add(board);
      const stack = new Mesh(new PlaneGeometry(coverW + 0.006, coverH + 0.012), pageEdgeMat);
      stack.rotation.x = -Math.PI / 2;
      stack.position.set(s * (coverW / 2 + 0.008), 0.004, 0);
      open.add(stack);
    }
    // spine gutter strip
    const gutter = new Mesh(new CapsuleGeometry(0.008, coverH + 0.01, 4, 8), clothDark);
    gutter.rotation.x = Math.PI / 2;
    gutter.position.set(0, 0.002, 0);
    gutter.scale.set(1.0, 1, 0.75);
    open.add(gutter);

    const pageW = 0.21;
    const pageH = 0.28;
    const leftGeo = bendPage(pageW, pageH);
    const rightGeo = bendPage(pageW, pageH);
    const leftMat = new MeshStandardMaterial({ map: this.leftTex, color: "#d9d0c0", roughness: 1.0, metalness: 0, envMapIntensity: 0.12, side: DoubleSide });
    const rightMat = new MeshStandardMaterial({ map: this.rightTex, color: "#d9d0c0", roughness: 1.0, metalness: 0, envMapIntensity: 0.12, side: DoubleSide });
    const leftPage = new Mesh(leftGeo, leftMat);
    leftPage.position.set(-0.106, 0.009, 0);
    leftPage.receiveShadow = true;
    const rightPage = new Mesh(rightGeo, rightMat);
    rightPage.position.set(0.106, 0.009, 0);
    rightPage.receiveShadow = true;
    open.add(leftPage, rightPage);
    // page block sides so the book reads as thick
    const blockSide = new MeshStandardMaterial({ color: "#d9caa9", roughness: 0.95 });
    for (const s of [1, -1] as const) {
      const side = new Mesh(new PlaneGeometry(0.21, 0.013), blockSide);
      side.position.set(s * 0.111, 0.0105, pageH / 2 + 0.001);
      side.rotation.y = 0;
      open.add(side);
    }

    // flip leaves
    const leafMat = new MeshStandardMaterial({ color: "#f2e7d1", roughness: 0.88, metalness: 0, side: DoubleSide });
    for (const g of [this.flipA, this.flipB]) {
      const leaf = new Mesh(bendPage(pageW, pageH), leafMat);
      leaf.position.set(0.106, 0.0165, 0);
      leaf.receiveShadow = true;
      g.add(leaf);
      g.position.set(0, 0, 0);
      g.visible = false;
      open.add(g);
    }

    this.open.visible = false;
    this.root.add(this.closed, this.open);
    this.root.traverse((o) => {
      if ((o as Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    coverLabel.castShadow = false;
    this.refresh();
  }

  get isOpen() {
    return this.open.visible;
  }

  showClosed() {
    this.closed.visible = true;
    this.open.visible = false;
  }

  showOpen(state?: Partial<SpreadState>) {
    if (state) {
      this.setState({
        spread: state.spread ?? this.state.spread,
        smudge: state.smudge ?? 0,
        erase: state.erase ?? 0,
        hello: state.hello ?? 0,
      });
    }
    this.closed.visible = false;
    this.open.visible = true;
    this.open.updateMatrixWorld(true);
  }

  setSpread(spread: SpreadState["spread"], extra: Omit<Partial<SpreadState>, "spread"> = {}) {
    this.setState({ spread, ...extra });
  }

  setState(state: SpreadState) {
    const prev = this.state;
    if (
      prev.spread === state.spread &&
      (prev.smudge ?? 0) === (state.smudge ?? 0) &&
      (prev.erase ?? 0) === (state.erase ?? 0) &&
      (prev.hello ?? 0) === (state.hello ?? 0)
    ) {
      return;
    }
    this.state = { ...state };
    this.dirty = true;
    this.redrawIfDirty();
  }

  refresh() {
    this.dirty = true;
    this.redrawIfDirty();
  }

  private redrawIfDirty() {
    if (!this.dirty) return;
    this.dirty = false;
    drawManualCover(this.coverCtx); // cover must redraw too (e.g. after web fonts load)
    this.coverTex.needsUpdate = true;
    drawManualPage(this.leftCtx, "L", this.state);
    drawManualPage(this.rightCtx, "R", this.state);
    this.leftTex.needsUpdate = true;
    this.rightTex.needsUpdate = true;
  }

  /** render lazily (called each frame by the director; cheap checks) */
  tick() {
    if (this.dirty) this.redrawIfDirty();
  }

  /** two independent page-flip leaves; angle in radians from the right-hand side. null hides a leaf. */
  setFlip(index: 0 | 1, angle: number | null) {
    const g = index === 0 ? this.flipA : this.flipB;
    if (angle === null) {
      g.visible = false;
      return;
    }
    g.visible = true;
    g.rotation.z = angle;
  }

  pagePoint(side: "L" | "R", fx: number, fy: number, out = new Vector3()) {
    const s = side === "L" ? -1 : 1;
    const x = s * (0.105 + (fx - 0.5) * 0.21);
    const z = (fy - 0.5) * 0.28;
    const nx = Math.abs((fx - 0.5) * 2);
    const y = 0.015 + 0.008 * nx * nx + 0.0022 * Math.cos((z / 0.28) * Math.PI);
    return out.set(x, y, z);
  }

  pagePointWorld(side: "L" | "R", fx: number, fy: number, out = new Vector3()) {
    this.pagePoint(side, fx, fy, out);
    return this.root.localToWorld(out);
  }

  pageCenterWorld(side: "L" | "R", out = new Vector3()) {
    return this.pagePointWorld(side, 0.5, 0.5, out);
  }

  edgePointWorld(side: "L" | "R", fx: number, fy: number, out = new Vector3()) {
    return this.pagePointWorld(side, fx, fy, out);
  }

  /** fractions of the right-hand café page for the three-word line and its edits */
  cafeLayout() {
    const ctx = this.rightCtx;
    const size = 96;
    const full = "he says nothing.";
    const prefix = "he says ";
    const word = "nothing.";
    const fullW = handWidth(ctx, full, size);
    const startX = (PAGE_W - fullW) / 2 + 4;
    const preW = handWidth(ctx, prefix, size);
    const wordW = handWidth(ctx, word, size);
    return {
      baselineFy: 498 / PAGE_H,
      startFx: startX / PAGE_W,
      prefixEndFx: (startX + preW) / PAGE_W,
      wordEndFx: (startX + preW + wordW) / PAGE_W,
      wordWidthFx: wordW / PAGE_W,
      helloWidthFx: handWidth(ctx, "hello.", size * 1.04) / PAGE_W,
    };
  }

  dispose() {
    this.leftTex.dispose();
    this.rightTex.dispose();
    this.coverTex.dispose();
  }
}

/* ================================================================== */
/*  Coffee cup, droplets, puddles, stains                              */
/* ================================================================== */

const coffeeMat = new MeshStandardMaterial({ color: "#3a1d0e", roughness: 0.16, metalness: 0.12 });
const coffeeGlassMat = new MeshStandardMaterial({ color: "#4a2612", roughness: 0.22, metalness: 0.15, transparent: true, opacity: 0.94 });

export class Cup {
  root = new Group();
  coffee: Mesh;

  constructor(color = "#efe6d6") {
    const ceramic = new MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.02 });
    const inner = new MeshStandardMaterial({ color: "#d6c8b2", roughness: 0.5, side: DoubleSide });
    // outer shell (open top so coffee is visible)
    const outer = new Mesh(new CylinderGeometry(0.051, 0.038, 0.086, 28, 4, true), ceramic);
    outer.position.y = 0.043;
    outer.castShadow = true;
    outer.receiveShadow = true;
    this.root.add(outer);
    const bottom = new Mesh(new CircleGeometry(0.038, 28), ceramic);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = 0.001;
    this.root.add(bottom);
    const rim = new Mesh(new TorusGeometry(0.0495, 0.0042, 10, 32), ceramic);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.086;
    rim.castShadow = true;
    this.root.add(rim);
    const innerWall = new Mesh(new CylinderGeometry(0.047, 0.036, 0.078, 24, 1, true), inner);
    innerWall.position.y = 0.046;
    this.root.add(innerWall);
    this.coffee = new Mesh(new CircleGeometry(0.046, 28), coffeeMat);
    this.coffee.rotation.x = -Math.PI / 2;
    this.coffee.position.y = 0.071;
    this.root.add(this.coffee);
    const handle = new Mesh(new TorusGeometry(0.024, 0.0072, 10, 24), ceramic);
    handle.position.set(0.055, 0.045, 0);
    handle.scale.set(1, 1.08, 1);
    handle.castShadow = true;
    this.root.add(handle);
    // thin ochre band
    const bandBand = new Mesh(new TorusGeometry(0.0486, 0.0028, 8, 28), new MeshStandardMaterial({ color: "#c9973e", roughness: 0.4 }));
    bandBand.rotation.x = Math.PI / 2;
    bandBand.position.y = 0.024;
    this.root.add(bandBand);
    this.root.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });
  }
}

export class Droplets {
  group = new Group();
  private drops: Mesh[] = [];
  private mat = coffeeMat;

  constructor(count = 44) {
    const geo = new SphereGeometry(1, 10, 8);
    for (let i = 0; i < count; i++) {
      const m = new Mesh(geo, this.mat);
      m.visible = false;
      m.castShadow = false;
      this.drops.push(m);
      this.group.add(m);
    }
  }

  hideAll() {
    for (const d of this.drops) d.visible = false;
  }

  setDrop(i: number, x: number, y: number, z: number, radius: number, stretch = 1.6, visible = true) {
    if (i < 0 || i >= this.drops.length) return;
    const d = this.drops[i];
    d.visible = visible;
    if (!visible) return;
    d.position.set(x, y, z);
    d.scale.set(radius, radius * stretch, radius);
    d.lookAt(x, y, z + 1);
  }
}

export class Puddles {
  group = new Group();
  private pools: Mesh[] = [];
  private materials: MeshStandardMaterial[] = [];

  constructor(count = 4) {
    const geo = new CircleGeometry(1, 40);
    for (let i = 0; i < count; i++) {
      const mat = new MeshStandardMaterial({
        color: i === 3 ? "#2f1608" : "#3a1c0c",
        roughness: 0.14,
        metalness: 0.1,
        envMapIntensity: 0.45,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const m = new Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.pools.push(m);
      this.materials.push(mat);
      this.group.add(m);
    }
  }

  setPool(i: number, x: number, y: number, z: number, rx: number, rz: number, opacity = 0.92) {
    const m = this.pools[i];
    m.visible = true;
    m.position.set(x, y, z);
    m.scale.set(rx, rz, 1);
    m.rotation.z = hash(i * 3.1) * Math.PI * 2;
    this.materials[i].opacity = opacity;
  }

  hideAll() {
    for (const p of this.pools) p.visible = false;
    void coffeeGlassMat;
  }
}

export function attachShirtStain(man: Character): Mesh {
  const tex = makeStainTexture("shirt");
  const mat = new MeshStandardMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    roughness: 0.72,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const mesh = new Mesh(new PlaneGeometry(0.2, 0.22), mat);
  mesh.position.set(0, 0.03, 0.138);
  mesh.rotation.x = -0.04;
  mesh.renderOrder = 3;
  man.bones.Chest.add(mesh);
  return mesh;
}

export function attachShoeStains(woman: Character): [Mesh, Mesh] {
  const tex = makeStainTexture("shoes");
  const make = (side: "L" | "R") => {
    const mat = new MeshStandardMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      roughness: 0.5,
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      side: DoubleSide,
    });
    const mesh = new Mesh(new PlaneGeometry(0.15, 0.29), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.064, 0.052);
    mesh.renderOrder = 4;
    mesh.visible = false;
    woman.bones[`Foot${side}`].add(mesh);
    return mesh;
  };
  return [make("L"), make("R")];
}

/* ================================================================== */
/*  Pencil & eraser                                                    */
/* ================================================================== */

export class Pencil {
  root = new Group();
  gripLocal = new Vector3(0, 0.108, 0);

  constructor() {
    const body = new MeshStandardMaterial({ color: "#d79e3a", roughness: 0.5, metalness: 0.08 });
    const stripe = new MeshStandardMaterial({ color: "#b47a26", roughness: 0.55 });
    const wood = new MeshStandardMaterial({ color: "#e2bd8e", roughness: 0.8 });
    const graphite = new MeshStandardMaterial({ color: "#26262a", roughness: 0.35, metalness: 0.35 });
    const ferrule = new MeshStandardMaterial({ color: "#c9a24c", roughness: 0.25, metalness: 0.9 });
    const eraser = new MeshStandardMaterial({ color: "#d98a8c", roughness: 0.85 });
    const tip = new Mesh(new CylinderGeometry(0.0006, 0.0065, 0.022, 10), wood);
    tip.position.y = 0.011;
    tip.castShadow = true;
    this.root.add(tip);
    const lead = new Mesh(new CylinderGeometry(0.0004, 0.0024, 0.008, 8), graphite);
    lead.position.y = 0.004;
    this.root.add(lead);
    const shaft = new Mesh(new CylinderGeometry(0.0072, 0.0072, 0.145, 6), body);
    shaft.position.y = 0.022 + 0.0725;
    shaft.castShadow = true;
    this.root.add(shaft);
    for (let i = 0; i < 3; i++) {
      const s = new Mesh(new CylinderGeometry(0.0074, 0.0074, 0.004, 6), stripe);
      s.position.y = 0.04 + i * 0.042;
      this.root.add(s);
    }
    const cap = new Mesh(new CylinderGeometry(0.0076, 0.0076, 0.014, 16), ferrule);
    cap.position.y = 0.174;
    this.root.add(cap);
    const rubber = new Mesh(new CylinderGeometry(0.0066, 0.0072, 0.016, 16), eraser);
    rubber.position.y = 0.189;
    rubber.castShadow = true;
    this.root.add(rubber);
    this.root.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });
  }

  /** place the pencil so its writing tip is at the given world point; returns the grip world position */
  aimAt(tipWorld: Vector3, leanBack = -0.58, leanSide = 0.28, twist = 0.35) {
    this.root.position.copy(tipWorld);
    this.root.rotation.set(leanBack, twist, leanSide);
    this.root.updateMatrixWorld(true);
    return this.root.localToWorld(this.gripLocal.clone());
  }
}

export class Eraser {
  root = new Group();
  backLocal = new Vector3(0.0, 0.028, -0.028);

  constructor() {
    const rubber = new MeshStandardMaterial({ color: "#d98f92", roughness: 0.9 });
    const paper = new MeshStandardMaterial({ color: "#e7dcc8", roughness: 0.85 });
    const body = new Mesh(new CapsuleGeometry(0.012, 0.04, 4, 10), rubber);
    body.rotation.z = Math.PI / 2;
    body.scale.set(1.25, 1.0, 0.62);
    body.castShadow = true;
    this.root.add(body);
    const sleeve = new Mesh(new CapsuleGeometry(0.0128, 0.018, 4, 10), paper);
    sleeve.rotation.z = Math.PI / 2;
    sleeve.scale.set(1.0, 1.0, 0.68);
    sleeve.position.x = -0.014;
    this.root.add(sleeve);
    this.root.position.y = 0.012;
  }

  /** place on the page at a world point; returns the grip point in world space */
  placeAt(contactWorld: Vector3) {
    this.root.position.set(contactWorld.x, contactWorld.y + 0.012, contactWorld.z);
    this.root.rotation.set(0.36, 0.25, 0.1);
    this.root.updateMatrixWorld(true);
    return this.root.localToWorld(this.backLocal.clone());
  }
}

/* ================================================================== */
/*  Umbrella                                                           */
/* ================================================================== */

export class Umbrella {
  root = new Group();
  canopy: Group;
  handleGripLocal = new Vector3(0, 0.17, 0);

  constructor() {
    const metal = new MeshStandardMaterial({ color: "#b18f4e", roughness: 0.32, metalness: 0.85 });
    const wood = new MeshStandardMaterial({ color: "#6b4226", roughness: 0.45, metalness: 0.05 });
    const fabric = new MeshPhysicalMaterial({ color: "#1e4d56", roughness: 0.55, metalness: 0.02, sheen: 0.7, sheenColor: "#8fd4d0", side: DoubleSide });
    const trim = new MeshStandardMaterial({ color: "#e8d6b0", roughness: 0.6 });
    const shaft = new Mesh(new CylinderGeometry(0.008, 0.008, 1.02, 12), metal);
    shaft.position.y = 0.54;
    shaft.castShadow = true;
    this.root.add(shaft);
    const grip = new Mesh(new CapsuleGeometry(0.02, 0.1, 5, 12), wood);
    grip.position.y = 0.065;
    grip.castShadow = true;
    this.root.add(grip);
    const crook = new Mesh(new TorusGeometry(0.048, 0.012, 8, 20, Math.PI * 1.25), wood);
    crook.position.set(-0.048, 0.004, 0);
    crook.rotation.z = 0;
    this.root.add(crook);
    this.canopy = new Group();
    this.canopy.position.y = 1.02;
    // dome + scalloped hem
    const dome = new SphereGeometry(0.62, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const pos = dome.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const edge = clamp(1 - y / 0.62, 0, 1);
      const scallop = 1 - 0.055 * edge * Math.cos(ang * 8);
      pos.setXYZ(i, x * scallop, y * 0.46, z * scallop);
    }
    dome.computeVertexNormals();
    const canopy = new Mesh(dome, fabric);
    canopy.position.y = 0.0;
    canopy.castShadow = true;
    this.canopy.add(canopy);
    // hem trim
    const hem = new Mesh(new TorusGeometry(0.62, 0.011, 8, 40), trim);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.0;
    hem.scale.set(1, 1, 1);
    this.canopy.add(hem);
    // ribs
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new Mesh(new CylinderGeometry(0.004, 0.003, 0.62, 6), metal);
      rib.position.set(Math.cos(a) * 0.31, 0.08, Math.sin(a) * 0.31);
      rib.rotation.z = Math.PI / 2;
      rib.rotation.y = -a;
      rib.scale.y = 1.0;
      this.canopy.add(rib);
    }
    const ferrule = new Mesh(new SphereGeometry(0.022, 12, 8), metal);
    ferrule.position.y = 0.285;
    this.canopy.add(ferrule);
    this.root.add(this.canopy);
    this.root.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });
  }

  setOpen(t: number) {
    const k = clamp(t);
    const q = clamp(1 - Math.pow(1 - k, 3));
    this.canopy.scale.set(0.1 + 0.9 * q, 0.35 + 0.65 * q, 0.1 + 0.9 * q);
    this.canopy.visible = k > 0.01;
    this.root.updateMatrixWorld(true);
  }
}

/* ================================================================== */
/*  Rain                                                              */
/* ================================================================== */

export class Rain {
  mesh: LineSegments;
  material: ShaderMaterial;
  private centerY = 0;

  constructor(count = 1500, radius = 8.5, height = 9) {
    const verts: number[] = [];
    const y0s: number[] = [];
    const speeds: number[] = [];
    const lens: number[] = [];
    const ends: number[] = [];
    for (let i = 0; i < count; i++) {
      const x = (hash(i * 2.13 + 1) - 0.5) * 2 * radius;
      const z = (hash(i * 5.17 + 7) - 0.5) * 2 * radius;
      const y0 = hash(i * 9.7 + 3) * height;
      const speed = 7.5 + hash(i * 3.3 + 8) * 4.5;
      const len = 0.32 + hash(i * 7.1 + 2) * 0.42;
      for (let k = 0; k < 2; k++) {
        verts.push(x, 0, z);
        y0s.push(y0);
        speeds.push(speed);
        lens.push(len);
        ends.push(k);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(verts), 3));
    geo.setAttribute("aY0", new BufferAttribute(new Float32Array(y0s), 1));
    geo.setAttribute("aSpeed", new BufferAttribute(new Float32Array(speeds), 1));
    geo.setAttribute("aLen", new BufferAttribute(new Float32Array(lens), 1));
    geo.setAttribute("aEnd", new BufferAttribute(new Float32Array(ends), 1));
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: height },
        uDryCenter: { value: new Vector3(0, 0) },
        uDryRadius: { value: 0.95 },
        uOpacity: { value: 0.55 },
        uColor: { value: new Color("#e3edf6") },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uHeight;
        uniform vec2 uDryCenter;
        uniform float uDryRadius;
        uniform float uOpacity;
        attribute float aY0;
        attribute float aSpeed;
        attribute float aLen;
        attribute float aEnd;
        varying float vAlpha;
        void main() {
          float y = mod(aY0 - uTime * aSpeed, uHeight);
          vec3 p = vec3(position.x, y - aEnd * aLen, position.z);
          vec4 world = modelMatrix * vec4(p, 1.0);
          float d = distance(world.xz, uDryCenter);
          float dry = smoothstep(uDryRadius - 0.06, uDryRadius + 0.22, d);
          float fade = smoothstep(0.0, 0.35, y) * smoothstep(uHeight, uHeight - 1.0, y);
          vAlpha = (1.0 - aEnd * 0.72) * dry * fade * uOpacity;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.01) discard;
          gl_FragColor = vec4(uColor, vAlpha);
        }
      `,
    });
    this.mesh = new LineSegments(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.centerY = height * 0.5;
  }

  configure(center: Vector3, dryCenterXZ: Vector3, dryRadius: number, opacity: number, color = "#e3edf6") {
    this.mesh.position.set(center.x, 0, center.z);
    this.material.uniforms.uDryCenter.value.set(dryCenterXZ.x, dryCenterXZ.z);
    this.material.uniforms.uDryRadius.value = dryRadius;
    this.material.uniforms.uOpacity.value = opacity;
    (this.material.uniforms.uColor.value as Color).set(color);
    void this.centerY;
  }

  update(time: number) {
    this.material.uniforms.uTime.value = time;
  }
}

/* ================================================================== */
/*  Dust motes                                                         */
/* ================================================================== */

export class Motes {
  points: Points;
  material: PointsMaterial;
  private base: Vector3[] = [];
  private seeds: number[] = [];
  private center = new Vector3();
  private size = new Vector3(1, 1, 1);
  private maxCount = 150;

  constructor() {
    const tex = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,0.55)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      return t;
    })();
    const geo = new BufferGeometry();
    const pos = new Float32Array(this.maxCount * 3);
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    this.material = new PointsMaterial({
      map: tex,
      size: 0.035,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: AdditiveBlending,
      color: "#ffd9a0",
    });
    this.points = new Points(geo, this.material);
    this.points.frustumCulled = false;
    for (let i = 0; i < this.maxCount; i++) {
      this.base.push(new Vector3());
      this.seeds.push(hash(i * 3.3 + 1), hash(i * 7.7 + 5), hash(i * 2.9 + 9), hash(i * 5.1 + 14));
    }
  }

  configure(center: Vector3, size: Vector3, color: string, opacity: number, count: number, pointSize: number) {
    this.center.copy(center);
    this.size.copy(size);
    this.material.color.set(color);
    this.material.opacity = opacity;
    this.material.size = pointSize;
    this.points.geometry.setDrawRange(0, count);
  }

  update(time: number) {
    const pos = this.points.geometry.getAttribute("position") as BufferAttribute;
    const count = this.points.geometry.drawRange.count;
    for (let i = 0; i < count; i++) {
      const s = this.seeds;
      const k = i * 4;
      const bx = this.center.x + (s[k] - 0.5) * this.size.x;
      const by = this.center.y + (s[k + 1] - 0.5) * this.size.y;
      const bz = this.center.z + (s[k + 2] - 0.5) * this.size.z;
      const t = time * (0.12 + s[k + 3] * 0.22) + i * 0.37;
      pos.setXYZ(
        i,
        bx + Math.sin(t * 1.3 + i) * 0.16,
        by + Math.sin(t * 0.9 + i * 1.7) * 0.11,
        bz + Math.cos(t * 1.1 + i * 0.7) * 0.16
      );
    }
    pos.needsUpdate = true;
  }
}

/* ================================================================== */
/*  Volumetric shaft                                                   */
/* ================================================================== */

export function makeShaftMesh(color: string, topRadius: number, bottomRadius: number, length: number, opacity: number, seed = 1) {
  const geo = new CylinderGeometry(topRadius, bottomRadius, 1, 28, 1, true);
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: new Color(color) },
      uOpacity: { value: opacity },
      uSeed: { value: seed },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vT = position.y + 0.5;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSeed;
      uniform float uTime;
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float along = smoothstep(0.0, 0.22, vT) * smoothstep(1.0, 0.72, vT) * smoothstep(0.0, 0.1, 1.0 - vT + 0.08);
        float dust = 0.82 + 0.18 * sin(vT * 26.0 + uSeed * 4.0 + uTime * 0.35 + sin(vT * 9.0 + uSeed) * 2.0);
        float a = edge * along * dust * uOpacity;
        if (a < 0.002) discard;
        gl_FragColor = vec4(uColor * (0.85 + 0.3 * along), a);
      }
    `,
  });
  const mesh = new Mesh(geo, mat);
  mesh.userData.length = length;
  mesh.userData.shaftMat = mat;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

export function placeShaft(mesh: Mesh, top: Vector3, bottom: Vector3) {
  const dir = bottom.clone().sub(top);
  const len = dir.length();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
  mesh.position.copy(top).addScaledVector(dir, 0.5);
  mesh.quaternion.copy(q);
  mesh.scale.set(1, len, 1);
}

export function updateShaftTime(mesh: Mesh, time: number) {
  const m = mesh.userData.shaftMat as ShaderMaterial | undefined;
  if (m) m.uniforms.uTime.value = time;
}

/* ================================================================== */
/*  Folded scarf prop left on the chair                                */
/* ================================================================== */

export function makeChairScarf() {
  const g = new Group();
  const fabric = new MeshPhysicalMaterial({
    color: "#e6b53c",
    roughness: 0.55,
    metalness: 0.02,
    sheen: 0.85,
    sheenColor: "#ffe6a6",
    sheenRoughness: 0.55,
  });
  const stripe = new MeshStandardMaterial({ color: "#c48e2a", roughness: 0.6 });
  const loop = new Mesh(new TorusGeometry(0.12, 0.034, 10, 28), fabric);
  loop.rotation.x = Math.PI / 2;
  loop.scale.set(1.0, 1.0, 0.62);
  loop.position.set(0.0, 0.03, 0.0);
  loop.castShadow = true;
  g.add(loop);
  const fold = new Mesh(new CapsuleGeometry(0.038, 0.2, 5, 14), fabric);
  fold.rotation.z = Math.PI / 2;
  fold.rotation.y = 0.35;
  fold.position.set(0.01, 0.06, 0.02);
  fold.scale.set(1, 1, 0.55);
  fold.castShadow = true;
  g.add(fold);
  const tail1 = new Mesh(new CapsuleGeometry(0.03, 0.36, 5, 12), fabric);
  tail1.position.set(0.13, -0.14, 0.125);
  tail1.rotation.set(0.15, 0, 0.12);
  tail1.scale.set(1.15, 1, 0.36);
  tail1.castShadow = true;
  g.add(tail1);
  const tail2 = new Mesh(new CapsuleGeometry(0.027, 0.27, 5, 12), fabric);
  tail2.position.set(0.065, -0.1, 0.14);
  tail2.rotation.set(0.08, 0.1, 0.2);
  tail2.scale.set(1.2, 1, 0.34);
  tail2.castShadow = true;
  g.add(tail2);
  for (let i = 0; i < 7; i++) {
    const t = new Mesh(new CapsuleGeometry(0.004, 0.07, 3, 6), stripe);
    t.position.set(0.115 + i * 0.017, -0.345, 0.17 + i * 0.004);
    t.rotation.z = 0.12 + i * 0.03;
    g.add(t);
  }
  return g;
}

/* ================================================================== */
/*  Small helpers                                                      */
/* ================================================================== */
