import {
  AnimationClip,
  AnimationMixer,
  Bone,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  LoopRepeat,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  VectorKeyframeTrack,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clamp, damp, smooth } from "./core";

/* ------------------------------------------------------------------ */
/*  Skeleton                                                           */
/* ------------------------------------------------------------------ */

interface BoneDef {
  name: string;
  parent: string | null;
  pos: [number, number, number];
}

const SKELETON: BoneDef[] = [
  { name: "Root", parent: null, pos: [0, 0, 0] },
  { name: "Hips", parent: "Root", pos: [0, 0.9, 0] },
  { name: "Spine", parent: "Hips", pos: [0, 0.12, 0] },
  { name: "Chest", parent: "Spine", pos: [0, 0.18, 0] },
  { name: "Neck", parent: "Chest", pos: [0, 0.21, 0] },
  { name: "Head", parent: "Neck", pos: [0, 0.07, 0.005] },
  { name: "ShoulderL", parent: "Chest", pos: [0.06, 0.15, 0] },
  { name: "UpperArmL", parent: "ShoulderL", pos: [0.13, -0.015, 0] },
  { name: "LowerArmL", parent: "UpperArmL", pos: [0, -0.27, 0] },
  { name: "HandL", parent: "LowerArmL", pos: [0, -0.25, 0] },
  { name: "ShoulderR", parent: "Chest", pos: [-0.06, 0.15, 0] },
  { name: "UpperArmR", parent: "ShoulderR", pos: [-0.13, -0.015, 0] },
  { name: "LowerArmR", parent: "UpperArmR", pos: [0, -0.27, 0] },
  { name: "HandR", parent: "LowerArmR", pos: [0, -0.25, 0] },
  { name: "ThighL", parent: "Hips", pos: [0.095, -0.045, 0] },
  { name: "ShinL", parent: "ThighL", pos: [0, -0.41, 0] },
  { name: "FootL", parent: "ShinL", pos: [0, -0.39, 0] },
  { name: "ThighR", parent: "Hips", pos: [-0.095, -0.045, 0] },
  { name: "ShinR", parent: "ThighR", pos: [0, -0.41, 0] },
  { name: "FootR", parent: "ShinR", pos: [0, -0.39, 0] },
  { name: "HairBack", parent: "Head", pos: [0, 0.16, -0.08] },
  { name: "Skirt", parent: "Hips", pos: [0, -0.1, 0] },
];

const BONE_INDEX: Record<string, number> = {};
SKELETON.forEach((b, i) => (BONE_INDEX[b.name] = i));

const REST_LOCAL: Record<string, Vector3> = {};
const REST_WORLD: Record<string, Vector3> = {};
for (const b of SKELETON) {
  REST_LOCAL[b.name] = new Vector3(...b.pos);
  REST_WORLD[b.name] = b.parent
    ? REST_WORLD[b.parent].clone().add(new Vector3(...b.pos))
    : new Vector3(...b.pos);
}

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const IDQ = new Quaternion();

/* ------------------------------------------------------------------ */
/*  Geometry helpers                                                   */
/* ------------------------------------------------------------------ */

const composeM = (pos: Vector3, quat?: Quaternion, scale?: Vector3) =>
  new Matrix4().compose(pos, quat ?? IDQ, scale ?? ONE);

const ellipsoidGeo = (
  center: Vector3,
  radii: Vector3,
  rot?: Quaternion,
  widthSeg = 16,
  heightSeg = 12
) => {
  const g = new SphereGeometry(1, widthSeg, heightSeg);
  g.applyMatrix4(new Matrix4().compose(center, rot ?? IDQ, radii));
  return g;
};

const alignY = (dir: Vector3) => new Quaternion().setFromUnitVectors(UP, dir.clone().normalize());

const limbGeo = (r: number, len: number, radial = 12, cap = true) => {
  const l = Math.max(0.02, len - 2 * r);
  // full capsule height = l + 2r
  const g = new CapsuleGeometry(r, cap ? l : Math.max(0.02, len - 0.02), 5, radial);
  return g;
};

const limbM = (p0: Vector3, p1: Vector3) => {
  const dir = p1.clone().sub(p0);
  const len = dir.length();
  const q = alignY(dir);
  const mid = p0.clone().add(p1).multiplyScalar(0.5);
  return { matrix: composeM(mid, q), len };
};

type WeightFn = (worldRestPos: Vector3) => { index: number[]; weight: number[] };
type WeightSpec = string | { a: string; b: string; t: number } | WeightFn;

const R = (name: string) => REST_WORLD[name];

class PartBuilder {
  geoms: BufferGeometry[] = [];

  add(base: BufferGeometry, matrix: Matrix4, weight: WeightSpec) {
    const g = (base.index ? base.toNonIndexed() : base.clone()) as BufferGeometry;
    g.applyMatrix4(matrix);
    const pos = g.getAttribute("position") as BufferAttribute;
    const count = pos.count;
    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    const p = new Vector3();
    const tmp: { index: number[]; weight: number[] } = { index: [], weight: [] };
    for (let i = 0; i < count; i++) {
      p.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (typeof weight === "string") {
        tmp.index = [BONE_INDEX[weight]];
        tmp.weight = [1];
      } else if (typeof weight === "function") {
        const r = weight(p);
        tmp.index = r.index;
        tmp.weight = r.weight;
      } else {
        tmp.index = [BONE_INDEX[weight.a], BONE_INDEX[weight.b]];
        tmp.weight = [1 - weight.t, weight.t];
      }
      for (let k = 0; k < 4; k++) {
        skinIndex[i * 4 + k] = tmp.index[k] ?? 0;
        skinWeight[i * 4 + k] = tmp.weight[k] ?? 0;
      }
    }
    g.setAttribute("skinIndex", new BufferAttribute(skinIndex, 4));
    g.setAttribute("skinWeight", new BufferAttribute(skinWeight, 4));
    if (!g.getAttribute("uv")) {
      g.setAttribute("uv", new BufferAttribute(new Float32Array(count * 2), 2));
    }
    // keep attribute set consistent for merging
    for (const key of Object.keys(g.attributes)) {
      if (!["position", "normal", "uv", "skinIndex", "skinWeight"].includes(key)) g.deleteAttribute(key);
    }
    this.geoms.push(g);
  }

  ellipsoid(bone: WeightSpec, center: Vector3, radii: Vector3, rot?: Quaternion) {
    this.add(ellipsoidGeo(center, radii, rot), new Matrix4(), bone);
  }

  limb(bone: WeightSpec, p0: Vector3, p1: Vector3, r: number, radial = 12) {
    const { matrix, len } = limbM(p0, p1);
    this.add(limbGeo(r, len, radial), matrix, bone);
  }

  torus(bone: WeightSpec, center: Vector3, major: number, tube: number, rot: Quaternion, scale: Vector3) {
    const g = new TorusGeometry(major, tube, 10, 28);
    this.add(g, composeM(center, rot, scale), bone);
  }

  merged(): BufferGeometry {
    const g = mergeGeometries(this.geoms, false);
    if (!g) throw new Error("Character geometry merge failed");
    return g;
  }
}

/* ------------------------------------------------------------------ */
/*  Face rig (morph-target mouth + transform-driven expression rig)     */
/* ------------------------------------------------------------------ */

export type ExprName =
  | "neutral"
  | "softSmile"
  | "smile"
  | "grin"
  | "openSmile"
  | "laugh"
  | "surprise"
  | "curious"
  | "focus"
  | "wistful"
  | "sad"
  | "uhoh"
  | "tender";

interface FaceVals {
  smile: number;
  open: number;
  blink: number;
  brow: number;
  browTilt: number;
  wide: number;
  gazeX: number;
  gazeY: number;
}

const FACE_ZERO: FaceVals = { smile: 0, open: 0, blink: 0, brow: 0, browTilt: 0, wide: 0, gazeX: 0, gazeY: 0 };

const EXPR: Record<ExprName, Partial<FaceVals>> = {
  neutral: { smile: 0.1, blink: 0.02 },
  softSmile: { smile: 0.42, blink: 0.12, brow: 0.25 },
  smile: { smile: 0.74, open: 0.08, blink: 0.26, brow: 0.35 },
  grin: { smile: 0.98, open: 0.22, blink: 0.34, brow: 0.42 },
  openSmile: { smile: 0.88, open: 0.4, blink: 0.46, brow: 0.38 },
  laugh: { smile: 1.12, open: 0.6, blink: 0.7, brow: 0.36 },
  surprise: { smile: -0.02, open: 0.56, blink: 0.0, brow: 1.0, wide: 1.0 },
  curious: { smile: 0.16, open: 0.08, blink: 0.08, brow: 0.56, browTilt: 0.55 },
  focus: { smile: 0.02, open: 0.04, blink: 0.18, brow: -0.16 },
  wistful: { smile: 0.2, open: 0.02, blink: 0.26, brow: 0.12, browTilt: 0.4, gazeY: -0.45 },
  sad: { smile: -0.28, open: 0.03, blink: 0.34, brow: 0.24, browTilt: 0.8, gazeY: -0.55 },
  uhoh: { smile: -0.12, open: 0.46, blink: 0.0, brow: 0.95, wide: 0.82 },
  tender: { smile: 0.55, open: 0.05, blink: 0.3, brow: 0.26, browTilt: 0.3 },
};

class FaceRig {
  head: Bone;
  eyes: Group[] = [];
  irises: Mesh[] = [];
  brows: Mesh[] = [];
  browBase: Vector3[] = [];
  browBaseRot: number[] = [];
  mouth: Mesh;
  mouthBaseY: number;
  current: FaceVals = { ...FACE_ZERO, smile: 0.1, blink: 0.02 };
  target: FaceVals = { ...FACE_ZERO, smile: 0.1, blink: 0.02 };
  phase: number;

  constructor(head: Bone, lipColor: string, phase: number) {
    this.head = head;
    this.phase = phase;
    const eyeMat = new MeshStandardMaterial({ color: "#f7f1e6", roughness: 0.28, metalness: 0 });
    const irisMat = new MeshStandardMaterial({ color: "#3a2416", roughness: 0.25 });
    const pupilMat = new MeshStandardMaterial({ color: "#0b0807", roughness: 0.2 });
    const glintMat = new MeshBasicMaterial({ color: "#fff8e8" });
    const browMat = new MeshStandardMaterial({ color: "#241812", roughness: 0.85 });
    const scleraGeo = new SphereGeometry(1, 18, 14);
    const irisGeo = new SphereGeometry(1, 16, 12);
    for (const side of [1, -1]) {
      const g = new Group();
      g.position.set(side * 0.05, 0.138, 0.126);
      const white = new Mesh(scleraGeo, eyeMat);
      white.scale.set(0.0285, 0.033, 0.02);
      white.castShadow = false;
      g.add(white);
      const iris = new Mesh(irisGeo, irisMat);
      iris.scale.set(0.0145, 0.0165, 0.011);
      iris.position.set(0, 0, 0.0125);
      g.add(iris);
      const pupil = new Mesh(irisGeo, pupilMat);
      pupil.scale.set(0.0074, 0.0086, 0.007);
      pupil.position.set(0, 0, 0.0192);
      g.add(pupil);
      const glint = new Mesh(irisGeo, glintMat);
      glint.scale.set(0.003, 0.0032, 0.002);
      glint.position.set(side * -0.004, 0.006, 0.0236);
      g.add(glint);
      this.eyes.push(g);
      this.irises.push(iris);
      head.add(g);
    }

    const browGeo = new CapsuleGeometry(0.0075, 0.034, 4, 8);
    browGeo.rotateZ(Math.PI / 2);
    for (const side of [1, -1]) {
      const b = new Mesh(browGeo, browMat);
      b.position.set(side * 0.052, 0.19, 0.116);
      b.rotation.z = side * 0.1;
      b.rotation.x = -0.12;
      head.add(b);
      this.brows.push(b);
      this.browBase.push(b.position.clone());
      this.browBaseRot.push(b.rotation.z);
    }

    // ---- morph-target mouth ------------------------------------------------
    const mg = new CapsuleGeometry(0.0105, 0.046, 5, 12).toNonIndexed();
    mg.rotateZ(Math.PI / 2);
    mg.scale(1.18, 0.52, 0.5);
    mg.computeBoundingBox();
    const pos = mg.getAttribute("position") as BufferAttribute;
    let halfW = 0.0001;
    for (let i = 0; i < pos.count; i++) halfW = Math.max(halfW, Math.abs(pos.getX(i)));
    const smileArr = new Float32Array(pos.count * 3);
    const openArr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = clamp(Math.abs(x) / halfW);
      // smile: corners lift and tuck back into the cheeks
      smileArr[i * 3] = x * 0.08 * u;
      smileArr[i * 3 + 1] = 0.018 * u * u - 0.002 * u;
      smileArr[i * 3 + 2] = -0.007 * u * u;
      // open: lower lip drops, upper lip lifts a little
      const t = 1 - u;
      openArr[i * 3] = 0;
      openArr[i * 3 + 1] = y < 0 ? -0.038 * t + 0.01 * u : 0.005 * t;
      openArr[i * 3 + 2] = 0.004 * t;
    }
    mg.morphAttributes.position = [new BufferAttribute(smileArr, 3), new BufferAttribute(openArr, 3)];
    mg.morphTargetsRelative = true;
    const mouthMat = new MeshStandardMaterial({ color: lipColor, roughness: 0.55, side: DoubleSide });
    this.mouth = new Mesh(mg, mouthMat);
    this.mouthBaseY = 0.046;
    this.mouth.position.set(0, this.mouthBaseY, 0.137);
    this.mouth.morphTargetInfluences = [0, 0];
    this.mouth.castShadow = false;
    head.add(this.mouth);
  }

  set(name: ExprName) {
    this.target = { ...FACE_ZERO, ...EXPR[name] };
    this.target.smile = this.target.smile ?? 0;
    this.target.open = this.target.open ?? 0;
    this.target.blink = this.target.blink ?? 0;
    this.target.brow = this.target.brow ?? 0;
    this.target.browTilt = this.target.browTilt ?? 0;
    this.target.wide = this.target.wide ?? 0;
    this.target.gazeX = this.target.gazeX ?? 0;
    this.target.gazeY = this.target.gazeY ?? 0;
  }

  add(partial: Partial<FaceVals>) {
    Object.assign(this.target, partial);
  }

  snap() {
    this.current = { ...this.target };
    this.apply(0);
  }

  update(dt: number, time: number) {
    const c = this.current;
    const t = this.target;
    c.smile = damp(c.smile, t.smile, 9, dt);
    c.open = damp(c.open, t.open, 12, dt);
    c.blink = damp(c.blink, t.blink, 14, dt);
    c.brow = damp(c.brow, t.brow, 10, dt);
    c.browTilt = damp(c.browTilt, t.browTilt, 10, dt);
    c.wide = damp(c.wide, t.wide, 10, dt);
    c.gazeX = damp(c.gazeX, t.gazeX, 8, dt);
    c.gazeY = damp(c.gazeY, t.gazeY, 8, dt);
    // natural blink cycle, suppressed while the eyes are already wide
    const cycle = time * 1.07 + this.phase;
    const p = cycle - Math.floor(cycle);
    const auto = Math.pow(Math.max(0, Math.sin(clamp((p - 0.86) / 0.085) * Math.PI)), 8) * (1 - clamp(t.wide));
    this.apply(auto);
  }

  apply(autoBlink: number) {
    const c = this.current;
    const blink = clamp(c.blink + autoBlink, 0, 1);
    for (const e of this.eyes) {
      e.scale.set(1 + c.wide * 0.08, Math.max(0.07, 1 - blink * 0.93), 1);
    }
    this.irises.forEach((iris) => {
      iris.position.x = c.gazeX * 0.0085;
      iris.position.y = c.gazeY * 0.006;
    });
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const b = this.brows[i];
      b.position.y = this.browBase[i].y + c.brow * 0.02;
      b.position.x = this.browBase[i].x + side * c.brow * 0.003;
      b.rotation.z = this.browBaseRot[i] - side * c.browTilt * 0.24;
    }
    const inf = this.mouth.morphTargetInfluences!;
    inf[0] = clamp(c.smile, -0.45, 1.2);
    inf[1] = clamp(c.open, 0, 1);
    this.mouth.scale.set(1 + clamp(c.smile, 0, 1) * 0.1 + c.open * 0.12, 1 + c.open * 0.35, 1);
    this.mouth.position.y = this.mouthBaseY - c.open * 0.004;
  }
}

/* ------------------------------------------------------------------ */
/*  Scarf (verlet tails + neck loop)                                   */
/* ------------------------------------------------------------------ */

class ScarfSim {
  mesh: Mesh;
  chains: { points: Vector3[]; prev: Vector3[] }[] = [];
  private segs = 5;
  private segLen = 0.098;
  anchorsLocal: [Vector3, Vector3] = [new Vector3(0.062, 0.222, 0.132), new Vector3(-0.054, 0.225, 0.138)];
  visible = true;
  colliders: { c: Vector3; r: number }[] = [];
  private geo: BufferGeometry;

  constructor(scene: Object3D) {
    const segs = this.segs;
    const vertsPerChain = (segs + 1) * 2;
    const total = vertsPerChain * 2;
    this.geo = new BufferGeometry();
    const pos = new Float32Array(total * 3);
    const idx: number[] = [];
    for (let c = 0; c < 2; c++) {
      const chain = { points: [] as Vector3[], prev: [] as Vector3[] };
      for (let i = 0; i <= segs; i++) {
        const p = new Vector3((c === 0 ? 1 : -1) * i * 0.01, 1.0 - i * this.segLen, 0.1 + i * 0.012);
        chain.points.push(p.clone());
        chain.prev.push(p.clone());
      }
      this.chains.push(chain);
      const base = c * vertsPerChain;
      for (let i = 0; i < segs; i++) {
        const a = base + i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    this.geo.setAttribute("position", new BufferAttribute(pos, 3));
    this.geo.setIndex(idx);
    const mat = new MeshPhysicalMaterial({
      color: "#e6b53c",
      roughness: 0.52,
      metalness: 0.02,
      sheen: 0.8,
      sheenColor: "#ffe6a6",
      sheenRoughness: 0.5,
      side: DoubleSide,
    });
    this.mesh = new Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    scene.add(this.mesh);
  }

  update(_dt: number, anchorWorld: Vector3[], cameraPos: Vector3, time: number) {
    this.mesh.visible = this.visible;
    if (!this.visible) return;
    // Analytic drape: each tail hangs from its neck anchor with a gentle sway.
    // (Deterministic — no verlet blow-up, so the scarf can never fly over the face.)
    for (let c = 0; c < 2; c++) {
      const a = anchorWorld[c];
      const sideSign = c === 0 ? 1 : -1;
      for (let i = 0; i <= this.segs; i++) {
        const u = i / this.segs;
        const sway = Math.sin(time * 1.35 + i * 0.55 + c * 1.9) * 0.012 * i;
        const swayZ = Math.cos(time * 0.95 + i * 0.4 + c) * 0.008 * i;
        const p = this.chains[c].points[i];
        p.set(
          a.x + sideSign * i * 0.007 + sway,
          a.y - i * this.segLen,
          a.z + 0.012 * Math.sin(u * Math.PI * 0.5) + swayZ
        );
        this.chains[c].prev[i].copy(p);
      }
    }
    // ---- rebuild camera-facing ribbons ------------------------------------
    const pos = this.geo.getAttribute("position") as BufferAttribute;
    const vertsPerChain = (this.segs + 1) * 2;
    const dir = new Vector3();
    const view = new Vector3();
    const side = new Vector3();
    const widths = [0.058, 0.062, 0.06, 0.054, 0.046, 0.034];
    for (let c = 0; c < 2; c++) {
      const pts = this.chains[c].points;
      for (let i = 0; i <= this.segs; i++) {
        const p = pts[i];
        if (i === 0) dir.copy(pts[1]).sub(pts[0]);
        else if (i === this.segs) dir.copy(pts[i]).sub(pts[i - 1]);
        else dir.copy(pts[i + 1]).sub(pts[i - 1]);
        if (dir.lengthSq() < 1e-9) dir.set(0, -1, 0);
        dir.normalize();
        view.copy(cameraPos).sub(p).normalize();
        side.crossVectors(dir, view);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize().multiplyScalar(widths[i] * 0.5);
        pos.setXYZ(c * vertsPerChain + i * 2, p.x + side.x, p.y + side.y, p.z + side.z);
        pos.setXYZ(c * vertsPerChain + i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      }
    }
    pos.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
  }
}

/* ------------------------------------------------------------------ */
/*  Clip factory & retargeting                                         */
/* ------------------------------------------------------------------ */

const TAU = Math.PI * 2;

const quatTrack = (node: string, times: number[], fn: (t: number) => [number, number, number]) => {
  const values: number[] = [];
  const e = new Euler();
  const q = new Quaternion();
  for (const t of times) {
    const [x, y, z] = fn(t);
    e.set(x, y, z, "XYZ");
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new QuaternionKeyframeTrack(`${node}.quaternion`, times, values);
};

const posTrack = (node: string, times: number[], fn: (t: number) => [number, number, number]) => {
  const values: number[] = [];
  for (const t of times) values.push(...fn(t));
  return new VectorKeyframeTrack(`${node}.position`, times, values);
};

const sourceClipCache: Record<string, AnimationClip> = {};

const makeSourceClips = () => {
  if (sourceClipCache.walk) return sourceClipCache;

  // --- walk: one full two-step gait per second ---------------------------
  {
    const N = 36;
    const times = Array.from({ length: N + 1 }, (_, i) => i / N);
    const ph = (t: number) => TAU * t;
    const kneeL = (t: number) => 0.08 + 0.95 * Math.max(0, -Math.sin(ph(t)));
    const kneeR = (t: number) => 0.08 + 0.95 * Math.max(0, Math.sin(ph(t)));
    const tracks = [
      posTrack("Hips", times, (t) => [0.018 * Math.sin(ph(t)), 0.9 - 0.022 * Math.cos(2 * ph(t)), 0]),
      quatTrack("Hips", times, (t) => [0.03, -0.12 * Math.cos(ph(t)), 0.022 * Math.sin(ph(t))]),
      quatTrack("Spine", times, (t) => [0.055, 0.1 * Math.cos(ph(t)), -0.02 * Math.sin(ph(t))]),
      quatTrack("Chest", times, (t) => [0.025, 0.1 * Math.cos(ph(t)), 0]),
      quatTrack("Neck", times, (t) => [-0.04, -0.07 * Math.cos(ph(t)), 0]),
      quatTrack("Head", times, (t) => [-0.035 + 0.02 * Math.cos(2 * ph(t)), -0.06 * Math.cos(ph(t)), 0.01 * Math.sin(ph(t))]),
      quatTrack("ThighL", times, (t) => [-0.46 * Math.cos(ph(t)), 0, 0.025]),
      quatTrack("ThighR", times, (t) => [0.46 * Math.cos(ph(t)), 0, -0.025]),
      quatTrack("ShinL", times, (t) => [kneeL(t), 0, 0]),
      quatTrack("ShinR", times, (t) => [kneeR(t), 0, 0]),
      quatTrack("FootL", times, (t) => [0.08 + 0.34 * (kneeL(t) - 0.08), 0, 0]),
      quatTrack("FootR", times, (t) => [0.08 + 0.34 * (kneeR(t) - 0.08), 0, 0]),
      quatTrack("ShoulderL", times, (t) => [0, 0, 0.02 * Math.cos(ph(t))]),
      quatTrack("ShoulderR", times, (t) => [0, 0, -0.02 * Math.cos(ph(t))]),
      quatTrack("UpperArmL", times, (t) => [0.38 * Math.cos(ph(t)), 0, 0.11]),
      quatTrack("UpperArmR", times, (t) => [-0.38 * Math.cos(ph(t)), 0, -0.11]),
      quatTrack("LowerArmL", times, (t) => [-0.34 - 0.2 * Math.max(0, -Math.cos(ph(t))), 0, 0]),
      quatTrack("LowerArmR", times, (t) => [-0.34 - 0.2 * Math.max(0, Math.cos(ph(t))), 0, 0]),
      quatTrack("HandL", times, () => [-0.1, 0, 0]),
      quatTrack("HandR", times, () => [-0.1, 0, 0]),
    ];
    sourceClipCache.walk = new AnimationClip("walk", 1, tracks);
  }

  // --- idle: four-second breathing / weight shift -------------------------
  {
    const N = 48;
    const times = Array.from({ length: N + 1 }, (_, i) => (i / N) * 4);
    const s = (t: number) => TAU * (t / 4);
    const tracks = [
      posTrack("Hips", times, (t) => [0.008 * Math.sin(s(t)), 0.9 + 0.005 * Math.sin(s(t) * 2 + 0.4), 0.004 * Math.sin(s(t) + 1)]),
      quatTrack("Hips", times, (t) => [0.012 * Math.sin(s(t)), 0.025 * Math.sin(s(t) + 0.6), 0.018 * Math.sin(s(t) + 0.2)]),
      quatTrack("Spine", times, (t) => [0.018 * Math.sin(s(t) + 0.3), -0.02 * Math.sin(s(t) + 0.6), -0.012 * Math.sin(s(t))]),
      quatTrack("Chest", times, (t) => [0.03 * Math.sin(s(t) + 0.2), 0.02 * Math.sin(s(t) + 0.9), 0.02 * Math.sin(s(t) + 1.1)]),
      quatTrack("Neck", times, (t) => [-0.012 * Math.sin(s(t) + 0.4), 0.035 * Math.sin(s(t) + 0.9), 0]),
      quatTrack("Head", times, (t) => [0.022 * Math.sin(s(t) + 1.4), 0.05 * Math.sin(s(t) + 0.7), 0.014 * Math.sin(s(t) + 0.2)]),
      quatTrack("UpperArmL", times, (t) => [0.035 * Math.sin(s(t) + 0.5), 0, 0.11 + 0.02 * Math.sin(s(t) + 0.1)]),
      quatTrack("UpperArmR", times, (t) => [0.035 * Math.sin(s(t) + 1.1), 0, -0.11 - 0.02 * Math.sin(s(t) + 0.5)]),
      quatTrack("LowerArmL", times, (t) => [-0.16 + 0.035 * Math.sin(s(t) + 0.8), 0, 0]),
      quatTrack("LowerArmR", times, (t) => [-0.16 + 0.035 * Math.sin(s(t) + 1.6), 0, 0]),
      quatTrack("ThighL", times, (t) => [0.012 * Math.sin(s(t) + 0.5), 0, 0.018]),
      quatTrack("ThighR", times, (t) => [-0.012 * Math.sin(s(t) + 0.5), 0, -0.018]),
      quatTrack("ShinL", times, (t) => [0.03 + 0.012 * Math.sin(s(t) + 0.5), 0, 0]),
      quatTrack("ShinR", times, (t) => [0.03 - 0.012 * Math.sin(s(t) + 0.5), 0, 0]),
    ];
    sourceClipCache.idle = new AnimationClip("idle", 4, tracks);
  }
  return sourceClipCache;
};

/** Motion retargeting: rotation tracks are shared, root translation is rescaled for the shorter rig. */
const retargetClip = (source: AnimationClip, rootScale: number) => {
  const tracks = source.tracks.map((track) => {
    const clone = track.clone();
    if (clone.name === "Hips.position") {
      const v = clone.values as Float32Array;
      const baseY = 0.9 * rootScale;
      for (let i = 0; i < v.length; i += 3) {
        v[i] *= rootScale;
        v[i + 1] = baseY + (v[i + 1] - 0.9) * rootScale;
        v[i + 2] *= rootScale;
      }
    }
    return clone;
  });
  return new AnimationClip(source.name, source.duration, tracks);
};

/* ------------------------------------------------------------------ */
/*  Character                                                          */
/* ------------------------------------------------------------------ */

interface CharacterLook {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
  sole: string;
  skirt: boolean;
  rolledSleeves: boolean;
  lip: string;
  lashes: boolean;
}

const LOOKS: Record<"man" | "woman", CharacterLook> = {
  man: {
    skin: "#b57b58",
    hair: "#241813",
    shirt: "#eadcc3",
    pants: "#2e3a45",
    shoes: "#3b2a20",
    sole: "#17120f",
    skirt: false,
    rolledSleeves: true,
    lip: "#7d4a3e",
    lashes: false,
  },
  woman: {
    skin: "#d8a17c",
    hair: "#2b1b15",
    shirt: "#1f4b4a",
    pants: "#2a2d35",
    shoes: "#ece3d0",
    sole: "#c9b79a",
    skirt: true,
    rolledSleeves: false,
    lip: "#8f3f3d",
    lashes: true,
  },
};

export type ArmSide = "L" | "R";

const _v1 = new Vector3();
const _v2 = new Vector3();
const _q1 = new Quaternion();
const _q2 = new Quaternion();
const _q3 = new Quaternion();
const _e = new Euler();

export class Character {
  root: Group;
  kind: "man" | "woman";
  bones: Record<string, Bone> = {};
  boneList: Bone[] = [];
  skeleton: Skeleton;
  meshes: SkinnedMesh[] = [];
  face: FaceRig;
  heightScale: number;
  hipsRest = new Vector3(0, 0.9, 0);
  mixer: AnimationMixer;
  clips: Record<string, AnimationClip> = {};
  private actions: Record<string, import("three").AnimationAction> = {};
  private activeClip: string | null = null;
  scarfSim: ScarfSim | null = null;
  scarfLoop: Group | null = null;
  private scarfAnchors: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private headBone: Bone;
  private chestBone: Bone;
  private skirtBone: Bone;
  private hairBackBone: Bone;
  private look: CharacterLook;
  ready = false;

  constructor(kind: "man" | "woman", scene: Object3D) {
    this.kind = kind;
    this.look = LOOKS[kind];
    this.heightScale = kind === "woman" ? 0.945 : 1.0;
    this.root = new Group();
    this.root.name = `character-${kind}`;

    // ---- bones -----------------------------------------------------------
    for (const def of SKELETON) {
      const bone = new Bone();
      bone.name = def.name;
      bone.position.set(...def.pos);
      this.bones[def.name] = bone;
      this.boneList.push(bone);
      if (def.parent) this.bones[def.parent].add(bone);
    }
    this.root.add(this.bones.Root);
    // rest world matrices must exist before inverse binds are calculated
    this.root.updateMatrixWorld(true);
    const skeleton = new Skeleton(this.boneList);
    this.skeleton = skeleton;
    this.headBone = this.bones.Head;
    this.chestBone = this.bones.Chest;
    this.skirtBone = this.bones.Skirt;
    this.hairBackBone = this.bones.HairBack;
    this.skeleton.calculateInverses();

    // ---- materials -------------------------------------------------------
    const matSkin = new MeshStandardMaterial({ color: this.look.skin, roughness: 0.62, metalness: 0 });
    const matShirt = new MeshStandardMaterial({ color: this.look.shirt, roughness: 0.82, metalness: 0 });
    const matPants = new MeshStandardMaterial({ color: this.look.pants, roughness: 0.8, metalness: 0 });
    const matShoes = new MeshStandardMaterial({ color: this.look.shoes, roughness: 0.55, metalness: 0.02 });
    const matSole = new MeshStandardMaterial({ color: this.look.sole, roughness: 0.85 });
    const matHair = new MeshStandardMaterial({ color: this.look.hair, roughness: 0.68, metalness: 0.02 });
    const matBelt = new MeshStandardMaterial({ color: "#3b2a1d", roughness: 0.5, metalness: 0.1 });

    const addMesh = (geo: BufferGeometry, mat: MeshStandardMaterial, name: string) => {
      const mesh = new SkinnedMesh(geo, mat);
      mesh.name = `skin-${name}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = true;
      this.root.add(mesh);
      mesh.bind(skeleton, new Matrix4());
      mesh.bindMode = "attached";
      this.meshes.push(mesh);
    };

    // ---- skin ------------------------------------------------------------
    {
      const b = new PartBuilder();
      const HC = R("Head").clone().add(new Vector3(0, 0.11, 0.008));
      b.ellipsoid("Head", HC, new Vector3(0.132, 0.152, 0.136), undefined);
      b.ellipsoid("Head", new Vector3(0, HC.y - 0.012, 0.142), new Vector3(0.021, 0.032, 0.032));
      b.ellipsoid("Head", new Vector3(0.129, HC.y + 0.005, 0.004), new Vector3(0.021, 0.04, 0.028));
      b.ellipsoid("Head", new Vector3(-0.129, HC.y + 0.005, 0.004), new Vector3(0.021, 0.04, 0.028));
      // neck
      b.add(
        new CylinderGeometry(0.048, 0.056, 0.16, 14, 1, false),
        composeM(new Vector3(0, 1.465, 0)),
        { a: "Neck", b: "Chest", t: 0.25 }
      );
      // arms
      for (const s of [1, -1] as const) {
        const side = s === 1 ? "L" : "R";
        const sh = new Vector3(0.19 * s, 1.335, 0);
        const el = new Vector3(0.19 * s, 1.065, 0);
        const wr = new Vector3(0.19 * s, 0.815, 0);
        if (this.look.rolledSleeves) {
          b.limb(`LowerArm${side}`, el, wr, 0.041);
          b.ellipsoid(`LowerArm${side}`, el, new Vector3(0.046, 0.046, 0.046));
        }
        // hands + thumb
        b.ellipsoid(`Hand${side}`, new Vector3(0.19 * s, 0.752, 0.006), new Vector3(0.04, 0.078, 0.055));
        b.ellipsoid(`Hand${side}`, new Vector3(0.19 * s - 0.036 * s, 0.775, 0.032), new Vector3(0.019, 0.038, 0.025), new Quaternion().setFromEuler(new Euler(-0.35, 0, 0.5 * s)));
        // keep refs used
        void sh;
      }
      addMesh(b.merged(), matSkin, "skin");
    }

    // ---- shirt / blouse ---------------------------------------------------
    {
      const b = new PartBuilder();
      const halfW = this.kind === "man" ? 0.198 : 0.183;
      const torsoWeights: WeightFn = (p) => {
        if (p.y < 0.99) return { index: [BONE_INDEX.Hips], weight: [1] };
        if (p.y < 1.13) {
          const t = smooth((p.y - 0.99) / 0.14);
          return { index: [BONE_INDEX.Hips, BONE_INDEX.Spine], weight: [1 - t, t] };
        }
        if (p.y < 1.255) {
          const t = smooth((p.y - 1.13) / 0.125);
          return { index: [BONE_INDEX.Spine, BONE_INDEX.Chest], weight: [1 - t, t] };
        }
        return { index: [BONE_INDEX.Chest], weight: [1] };
      };
      // shirt body: tapered elliptical barrel from hips to chest
      const tg = new CylinderGeometry(halfW, halfW * 0.83, 0.51, 20, 10, true);
      b.add(tg, composeM(new Vector3(0, 1.155, 0.002), IDQ, new Vector3(1, 1, 0.64)), torsoWeights);
      // rounded chest top
      b.ellipsoid(torsoWeights, new Vector3(0, 1.325, 0.01), new Vector3(halfW * 0.92, 0.075, halfW * 0.6));
      // shoulders and sleeves
      for (const s of [1, -1] as const) {
        const side = s === 1 ? "L" : "R";
        const sh = new Vector3(0.19 * s, 1.335, 0);
        const el = new Vector3(0.19 * s, 1.07, 0);
        b.ellipsoid(`UpperArm${side}`, new Vector3(0.185 * s, 1.325, 0), new Vector3(0.077, 0.07, 0.078));
        b.limb(`UpperArm${side}`, sh, el, 0.06);
        b.ellipsoid(`UpperArm${side}`, el, new Vector3(0.058, 0.05, 0.058));
        if (!this.look.rolledSleeves) {
          const wr = new Vector3(0.19 * s, 0.815, 0);
          b.limb(`LowerArm${side}`, el, wr, 0.048);
          b.ellipsoid(`UpperArm${side}`, el, new Vector3(0.053, 0.053, 0.053));
        } else {
          // rolled cuff
          b.torus(`UpperArm${side}`, new Vector3(0.19 * s, 1.1, 0), 0.056, 0.016, new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)), new Vector3(1, 1, 1));
        }
      }
      // collar
      b.torus("Chest", new Vector3(0, 1.415, 0.0), 0.063, 0.019, new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)), new Vector3(1, 1, 0.9));
      b.ellipsoid("Chest", new Vector3(0.047, 1.39, 0.078), new Vector3(0.038, 0.028, 0.018), new Quaternion().setFromEuler(new Euler(0.3, 0.2, -0.5)));
      b.ellipsoid("Chest", new Vector3(-0.047, 1.39, 0.078), new Vector3(0.038, 0.028, 0.018), new Quaternion().setFromEuler(new Euler(0.3, -0.2, 0.5)));
      addMesh(b.merged(), matShirt, "shirt");
    }

    // ---- belt + trousers / skirt ------------------------------------------
    {
      const b = new PartBuilder();
      b.add(
        new CylinderGeometry(0.171, 0.175, 0.038, 20, 1, true),
        composeM(new Vector3(0, 0.975, 0.002), IDQ, new Vector3(1, 1, 0.65)),
        "Hips"
      );
      addMesh(b.merged(), matBelt, "belt");
    }
    {
      const b = new PartBuilder();
      b.ellipsoid("Hips", new Vector3(0, 0.905, 0), new Vector3(0.16, 0.108, 0.107));
      for (const s of [1, -1] as const) {
        const side = s === 1 ? "L" : "R";
        const hip = new Vector3(0.095 * s, 0.855, 0);
        const knee = new Vector3(0.095 * s, 0.445, 0);
        const ankle = new Vector3(0.095 * s, 0.058, 0);
        b.ellipsoid(`Thigh${side}`, hip, new Vector3(0.077, 0.08, 0.08));
        b.limb(`Thigh${side}`, hip, knee, this.kind === "man" ? 0.072 : 0.064);
        b.ellipsoid(`Shin${side}`, knee, new Vector3(0.062, 0.062, 0.062));
        b.limb(`Shin${side}`, knee, ankle, this.kind === "man" ? 0.06 : 0.047);
      }
      if (this.look.skirt) {
        // pencil skirt, lower half bound to the skirt bone for secondary sway
        const skirtGeo = new CylinderGeometry(0.154, 0.232, 0.4, 24, 8, true);
        const weightFn: WeightFn = (p) => {
          const t = clamp((0.865 - p.y) / 0.24);
          return { index: [BONE_INDEX.Hips, BONE_INDEX.Skirt], weight: [1 - t, t] };
        };
        b.add(skirtGeo, composeM(new Vector3(0, 0.8, 0), IDQ, new Vector3(1, 1, 0.76)), weightFn);
        b.add(new CylinderGeometry(0.154, 0.164, 0.06, 24, 1, true), composeM(new Vector3(0, 0.985, 0), IDQ, new Vector3(1, 1, 0.66)), "Hips");
      }
      addMesh(b.merged(), matPants, "pants");
    }

    // ---- shoes -----------------------------------------------------------
    {
      const b = new PartBuilder();
      for (const s of [1, -1] as const) {
        const side = s === 1 ? "L" : "R";
        const c = new Vector3(0.095 * s, 0.048, 0.052);
        b.ellipsoid(`Foot${side}`, c, new Vector3(0.06, 0.047, 0.128), new Quaternion().setFromEuler(new Euler(-0.06, 0, 0)));
        // toe box and heel counter
        b.ellipsoid(`Foot${side}`, new Vector3(0.095 * s, 0.052, 0.128), new Vector3(0.056, 0.043, 0.06));
        b.ellipsoid(`Foot${side}`, new Vector3(0.095 * s, 0.07, -0.025), new Vector3(0.052, 0.058, 0.058));
      }
      addMesh(b.merged(), matShoes, "shoes");
    }
    {
      const b = new PartBuilder();
      for (const s of [1, -1] as const) {
        const side = s === 1 ? "L" : "R";
        b.add(
          new CylinderGeometry(0.059, 0.062, 0.022, 18, 1, false),
          composeM(new Vector3(0.095 * s, 0.012, 0.055), IDQ, new Vector3(1, 1, 2.05)),
          `Foot${side}`
        );
      }
      addMesh(b.merged(), matSole, "soles");
    }

    // ---- hair ------------------------------------------------------------
    {
      const b = new PartBuilder();
      const HC = R("Head").clone().add(new Vector3(0, 0.11, 0.008));
      if (this.kind === "man") {
        b.ellipsoid("Head", new Vector3(0, HC.y + 0.045, -0.038), new Vector3(0.142, 0.148, 0.147));
        b.ellipsoid("Head", new Vector3(0.035, HC.y + 0.118, 0.082), new Vector3(0.108, 0.056, 0.066), new Quaternion().setFromEuler(new Euler(0.15, 0, -0.24)));
        b.ellipsoid("Head", new Vector3(0.07, HC.y + 0.155, 0.03), new Vector3(0.078, 0.05, 0.08), new Quaternion().setFromEuler(new Euler(0, 0, -0.5)));
        b.ellipsoid("Head", new Vector3(0.129, HC.y + 0.015, 0.03), new Vector3(0.02, 0.062, 0.04));
        b.ellipsoid("Head", new Vector3(-0.129, HC.y + 0.015, 0.03), new Vector3(0.02, 0.062, 0.04));
      } else {
        b.ellipsoid("Head", new Vector3(0, HC.y + 0.04, -0.03), new Vector3(0.145, 0.152, 0.148));
        // fringe swept across the forehead
        b.ellipsoid("Head", new Vector3(-0.02, HC.y + 0.118, 0.082), new Vector3(0.118, 0.06, 0.068), new Quaternion().setFromEuler(new Euler(0.2, 0, 0.16)));
        b.ellipsoid("Head", new Vector3(0.115, HC.y + 0.0, 0.012), new Vector3(0.062, 0.12, 0.09));
        b.ellipsoid("Head", new Vector3(-0.115, HC.y + 0.0, 0.012), new Vector3(0.062, 0.12, 0.09));
        // back length weighted to HairBack
        b.ellipsoid("HairBack", new Vector3(0, 1.55, -0.098), new Vector3(0.128, 0.19, 0.093));
        b.ellipsoid("HairBack", new Vector3(0.07, 1.56, -0.09), new Vector3(0.062, 0.16, 0.07));
        b.ellipsoid("HairBack", new Vector3(-0.07, 1.56, -0.09), new Vector3(0.062, 0.16, 0.07));
        b.ellipsoid("Head", new Vector3(0, HC.y + 0.13, -0.125), new Vector3(0.062, 0.052, 0.055));
      }
      addMesh(b.merged(), matHair, "hair");
    }

    this.root.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true;
    });

    this.face = new FaceRig(this.headBone, this.look.lip, kind === "man" ? 0.3 : 1.9);

    if (kind === "woman") {
      // neck loop of the yellow scarf, skinned to the chest by parenting
      const loop = new Group();
      const scarfMat = new MeshPhysicalMaterial({
        color: "#e6b53c",
        roughness: 0.52,
        sheen: 0.8,
        sheenColor: "#ffe6a6",
        sheenRoughness: 0.5,
      });
      const ring = new Mesh(new TorusGeometry(0.079, 0.03, 12, 30), scarfMat);
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1.0, 1.0, 0.94);
      ring.position.set(0, 0.235, 0.008);
      ring.castShadow = true;
      loop.add(ring);
      const wrap = new Mesh(new TorusGeometry(0.079, 0.024, 10, 30), scarfMat);
      wrap.rotation.x = Math.PI / 2 + 0.1;
      wrap.position.set(0, 0.262, 0.006);
      wrap.castShadow = true;
      loop.add(wrap);
      const knot = new Mesh(new SphereGeometry(0.046, 16, 12), scarfMat);
      knot.scale.set(0.8, 1.0, 0.7);
      knot.position.set(0.052, 0.228, 0.1);
      loop.add(knot);
      this.chestBone.add(loop);
      this.scarfLoop = loop;
      this.scarfSim = new ScarfSim(scene);
      this.root.updateMatrixWorld(true);
    }

    // ---- clips ------------------------------------------------------------
    const source = makeSourceClips();
    if (kind === "man") this.clips = source;
    else {
      this.clips = {
        walk: retargetClip(source.walk, this.heightScale),
        idle: retargetClip(source.idle, this.heightScale),
      };
    }
    this.mixer = new AnimationMixer(this.root);
    this.root.scale.setScalar(this.heightScale);
    this.ready = true;
  }

  setScarf(on: boolean) {
    if (this.scarfLoop) this.scarfLoop.visible = on;
    if (this.scarfSim) this.scarfSim.visible = on;
  }

  /** Reset all bones to rest, then apply the requested keyframed clip at an absolute time. */
  beginFrame(clip: string | null, clipTime = 0) {
    for (const bone of this.boneList) {
      bone.quaternion.identity();
      bone.position.copy(REST_LOCAL[bone.name]);
    }
    if (clip) {
      const c = this.clips[clip];
      if (!c) throw new Error(`Unknown clip ${clip}`);
      let action = this.actions[clip];
      if (!action) {
        action = this.mixer.clipAction(c);
        action.setLoop(LoopRepeat, Infinity);
        this.actions[clip] = action;
      }
      if (this.activeClip !== clip) {
        if (this.activeClip) this.actions[this.activeClip]?.stop();
        action.reset();
        action.enabled = true;
        action.setEffectiveTimeScale(1);
        action.setEffectiveWeight(1);
        action.play();
        this.activeClip = clip;
      }
      this.mixer.setTime(Math.max(0, clipTime));
    } else if (this.activeClip) {
      this.actions[this.activeClip]?.stop();
      this.activeClip = null;
    }
    this.root.updateMatrixWorld(true);
  }

  dropHips(dx: number, dy: number, dz = 0) {
    const h = this.bones.Hips;
    h.position.x += dx;
    h.position.y += dy;
    h.position.z += dz;
    this.root.updateMatrixWorld(true);
  }

  rot(name: string, x: number, y: number, z: number) {
    this.bones[name].quaternion.setFromEuler(_e.set(x, y, z, "XYZ"));
  }

  addRot(name: string, x: number, y: number, z: number) {
    _q1.setFromEuler(_e.set(x, y, z, "XYZ"));
    this.bones[name].quaternion.multiply(_q1).normalize();
  }

  setExpr(name: ExprName) {
    this.face.set(name);
  }

  setExprValues(partial: Partial<FaceVals>) {
    this.face.add(partial);
  }

  private setWorldQuat(bone: Bone, worldQ: Quaternion) {
    const parent = bone.parent as Object3D;
    parent.getWorldQuaternion(_q2);
    bone.quaternion.copy(_q2.invert().multiply(worldQ)).normalize();
    bone.updateWorldMatrix(false, true);
  }

  /** Two-bone IK with FK blending. kind 'arm' targets the wrist; kind 'leg' targets the ankle. */
  solveTwoBone(side: ArmSide, kind: "arm" | "leg", targetWorld: Vector3, poleWorld: Vector3, weight = 1) {
    if (weight <= 0.001) return;
    const alpha = clamp(weight);
    const upper = this.bones[kind === "arm" ? `UpperArm${side}` : `Thigh${side}`];
    const lower = this.bones[kind === "arm" ? `LowerArm${side}` : `Shin${side}`];
    const end = this.bones[kind === "arm" ? `Hand${side}` : `Foot${side}`];
    this.root.updateMatrixWorld(true);
    const A = upper.getWorldPosition(new Vector3());
    const B = lower.getWorldPosition(new Vector3());
    const C = end.getWorldPosition(new Vector3());
    const l1 = A.distanceTo(B);
    const l2 = B.distanceTo(C);
    const toT = targetWorld.clone().sub(A);
    let dist = toT.length();
    if (dist < 1e-5) dist = 1e-5;
    const dir = toT.clone().divideScalar(dist);
    dist = clamp(dist, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
    const T = A.clone().add(dir.clone().multiplyScalar(dist));
    // pole vector projected into the bend plane
    const poleDir = poleWorld.clone().sub(A);
    const perp = poleDir.clone().sub(dir.clone().multiplyScalar(poleDir.dot(dir)));
    if (perp.lengthSq() < 1e-6) perp.set(0, -1, 0).sub(dir.clone().multiplyScalar(-dir.y));
    perp.normalize();
    const cosA = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
    const a = l1 * cosA;
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const Bdes = A.clone().add(dir.clone().multiplyScalar(a)).add(perp.clone().multiplyScalar(h));

    const qU0 = upper.getWorldQuaternion(new Quaternion());
    const qL0 = lower.getWorldQuaternion(new Quaternion());
    const curU = B.clone().sub(A).normalize();
    const desU = Bdes.clone().sub(A).normalize();
    const qUik = new Quaternion().setFromUnitVectors(curU, desU).multiply(qU0).normalize();
    this.setWorldQuat(upper, qUik);
    const B2 = lower.getWorldPosition(new Vector3());
    const C2 = end.getWorldPosition(new Vector3());
    const qLcur = lower.getWorldQuaternion(new Quaternion());
    const curL = C2.clone().sub(B2).normalize();
    const desL = T.clone().sub(B2).normalize();
    const qLik = new Quaternion().setFromUnitVectors(curL, desL).multiply(qLcur).normalize();

    this.setWorldQuat(upper, qU0.clone().slerp(qUik, alpha).normalize());
    this.setWorldQuat(lower, qL0.clone().slerp(qLik, alpha).normalize());

    if (alpha > 0.2) {
      // bone constraint: hinge limits on the elbow / knee
      const e = new Euler().setFromQuaternion(lower.quaternion, "XYZ");
      if (kind === "arm") {
        e.x = clamp(e.x, -2.35, 0.06);
        e.z = clamp(e.z, -0.14, 0.14);
      } else {
        e.x = clamp(e.x, -0.05, 2.4);
        e.z = clamp(e.z, -0.1, 0.1);
      }
      lower.quaternion.setFromEuler(e);
      lower.updateWorldMatrix(false, true);
    }
  }

  /** Arm IK helper; pole is given in character-local direction. */
  solveArm(side: ArmSide, targetWorld: Vector3, weight = 1, poleLocal: [number, number, number] = [(side === "L" ? 1 : -1) * 0.55, -0.6, -0.3]) {
    if (weight <= 0.001) return;
    this.root.getWorldQuaternion(_q3);
    const upper = this.bones[`UpperArm${side}`];
    const shoulder = upper.getWorldPosition(new Vector3());
    const poleWorld = shoulder.clone().add(new Vector3(...poleLocal).applyQuaternion(_q3).multiplyScalar(1.2));
    this.solveTwoBone(side, "arm", targetWorld, poleWorld, weight);
  }

  /** Leg IK helper using a character-local ankle target (x, y, z relative to the root at ground level). */
  solveLeg(side: ArmSide, ankleLocal: Vector3, weight = 1, kneeLocal: [number, number, number] = [(side === "L" ? 1 : -1) * 0.14, 0.55, 1.0]) {
    if (weight <= 0.001) return;
    const target = ankleLocal.clone();
    target.y = Math.max(target.y, 0.05);
    this.root.localToWorld(target);
    const poleLocal = ankleLocal.clone().add(new Vector3(...kneeLocal));
    this.root.localToWorld(poleLocal);
    this.solveTwoBone(side, "leg", target, poleLocal, weight);
    this.footFlat(side, weight);
  }

  footFlat(side: ArmSide, weight = 1) {
    const foot = this.bones[`Foot${side}`];
    const want = this.root.getWorldQuaternion(new Quaternion());
    // blend the foot's world rotation toward level with the ground
    const cur = foot.getWorldQuaternion(new Quaternion());
    const world = cur.slerp(want, clamp(weight));
    this.setWorldQuat(foot, world.normalize());
  }

  /** FABRIK: spine-chain look-at / lean solve with per-joint blending. */
  fabrikLookAt(point: Vector3, weight = 1, strengths = [0.22, 0.42, 0.8, 1.0]) {
    if (weight <= 0.001) return;
    this.root.updateMatrixWorld(true);
    const chain: Bone[] = [this.bones.Spine, this.bones.Chest, this.bones.Neck, this.bones.Head];
    const joints: Vector3[] = chain.map((b) => b.getWorldPosition(new Vector3()));
    const headPos = joints[3].clone();
    const end = this.headBone.localToWorld(new Vector3(0, 0.27, 0));
    joints.push(end);
    const lengths: number[] = [];
    for (let i = 0; i < 4; i++) lengths.push(joints[i].distanceTo(joints[i + 1]));
    const total = lengths.reduce((a, b) => a + b, 0);
    const base = joints[0].clone();
    const toPoint = point.clone().sub(headPos);
    if (toPoint.lengthSq() < 1e-8) return;
    toPoint.normalize();
    const target = base.clone().add(toPoint.multiplyScalar(total * 0.975));
    const pts = joints.map((j) => j.clone());
    // forward / backward reaching
    for (let iter = 0; iter < 8; iter++) {
      pts[4].copy(target);
      for (let i = 3; i >= 0; i--) {
        const d = pts[i].clone().sub(pts[i + 1]);
        const len = d.length() || 1e-5;
        pts[i].copy(pts[i + 1]).addScaledVector(d, lengths[i] / len);
      }
      pts[0].copy(base);
      for (let i = 0; i < 4; i++) {
        const d = pts[i + 1].clone().sub(pts[i]);
        const len = d.length() || 1e-5;
        pts[i + 1].copy(pts[i]).addScaledVector(d, lengths[i] / len);
      }
    }
    for (let i = 0; i < 4; i++) {
      const bone = chain[i];
      const child = i < 3 ? chain[i + 1] : this.headBone;
      const childPoint = i < 3 ? child.getWorldPosition(_v1) : this.headBone.localToWorld(_v1.set(0, 0.27, 0));
      const bonePos = bone.getWorldPosition(_v2);
      const curDir = childPoint.clone().sub(bonePos).normalize();
      const desDir = pts[i + 1].clone().sub(pts[i]).normalize();
      const qW = bone.getWorldQuaternion(new Quaternion());
      const delta = new Quaternion().setFromUnitVectors(curDir, desDir);
      const solved = delta.multiply(qW).normalize();
      const parentQ = (bone.parent as Object3D).getWorldQuaternion(new Quaternion());
      const localSolved = parentQ.invert().multiply(solved).normalize();
      const strength = clamp(strengths[i] * weight);
      bone.quaternion.slerp(localSolved, strength);
      bone.updateWorldMatrix(false, true);
    }
  }

  /** Call once per frame after all posing is done. */
  endFrame(dt: number, time: number, cameraPos: Vector3) {
    // secondary motion: hair and skirt lag behind the body
    this.hairBackBone.quaternion.multiply(
      _q1.setFromEuler(_e.set(0.035 * Math.sin(time * 1.3 + 0.4), 0.03 * Math.sin(time * 0.9), 0.05 * Math.sin(time * 1.7 + 1.1), "XYZ"))
    );
    this.skirtBone.quaternion.multiply(_q1.setFromEuler(_e.set(0.025 * Math.sin(time * 1.15), 0, 0.035 * Math.sin(time * 1.45 + 0.7), "XYZ")));
    this.root.updateMatrixWorld(true);
    this.face.update(dt, time);
    if (this.scarfSim) {
      this.chestBone.localToWorld(this.scarfAnchors[0].copy(this.scarfSim.anchorsLocal[0]));
      this.chestBone.localToWorld(this.scarfAnchors[1].copy(this.scarfSim.anchorsLocal[1]));
      this.scarfSim.visible = this.scarfLoop?.visible ?? false;
      // soft colliders: chest front and head, so the tails drape instead of clipping
      const chestC = this.chestBone.getWorldPosition(_v1).clone();
      chestC.y += 0.045;
      chestC.addScaledVector(new Vector3(0, 0, 0.05).applyQuaternion(this.chestBone.getWorldQuaternion(_q2)), 1);
      const headC = this.headBone.getWorldPosition(_v2).clone();
      headC.y += 0.115 * this.heightScale;
      this.scarfSim.colliders = [
        { c: chestC, r: 0.128 },
        { c: headC, r: 0.108 },
      ];
      this.scarfSim.update(dt, this.scarfAnchors, cameraPos, time);
    }
  }

  /** world-space head position (for focus, look-at, etc.) */
  headWorld(target = new Vector3()) {
    return this.headBone.localToWorld(target.set(0, 0.13, 0.02));
  }

  handWorld(side: ArmSide, target = new Vector3()) {
    return this.bones[`Hand${side}`].localToWorld(target.set(0, 0.02, 0.02));
  }

  chestFrontWorld(target = new Vector3()) {
    return this.chestBone.localToWorld(target.set(0, 0.02, 0.125));
  }

  /** place the character in a set (root position + facing) */
  place(x: number, y: number, z: number, yaw = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, yaw, 0);
  }

  /** helper for world-space targets relative to this character's root before poses are solved */
  local(x: number, y: number, z: number, target = new Vector3()) {
    return this.root.localToWorld(target.set(x, y, z));
  }

  /** the hips xz world location (to attach hip-height props) */
  hipsWorld(target = new Vector3()) {
    return this.bones.Hips.getWorldPosition(target);
  }
}

/* ------------------------------------------------------------------ */
/*  Shared helpers for props attached to characters                     */
/* ------------------------------------------------------------------ */

export const faceRest = { zero: FACE_ZERO, expressions: EXPR };

export function makePelvisTarget(char: Character) {
  return char.root.position;
}

export { retargetClip, makeSourceClips, FACE_ZERO };
export type { FaceVals };
