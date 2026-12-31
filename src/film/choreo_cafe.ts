import { CatmullRomCurve3, Vector3 } from "three";
import { CAFE } from "./cafe";
import { clamp, lerp, lin, smooth, win } from "./core";
import type { Director } from "./director";

const C = CAFE.x;
const TAU = Math.PI * 2;
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Camera-near hands are on world +Z. The woman faces -X, so her LEFT hand is camera-near. */
const MAN_L = V(C + 0.56, 0.778, 0.11);
const MAN_R = V(C + 0.6, 0.778, 0.47);
const WOMAN_L = V(C + 1.27, 0.778, 0.45);
const WOMAN_R = V(C + 1.3, 0.778, 0.11);

const arcDrop = (
  dir: Director,
  i: number,
  s: Vector3,
  e: Vector3,
  t: number,
  t0: number,
  dur: number,
  arc: number,
  radius: number
) => {
  const u = (t - t0) / dur;
  if (u < 0 || u > 1) {
    dir.d.droplets.setDrop(i, 0, 0, 0, 0.001, 1, false);
    return;
  }
  const p = s.clone().lerp(e, u);
  p.y += arc * 4 * u * (1 - u);
  dir.d.droplets.setDrop(i, p.x, p.y, p.z, radius * (0.8 + 0.25 * Math.sin(Math.PI * u)), 1.5 + u);
};

const cupHandleWorld = (dir: Director, out = new Vector3()) => {
  const c = dir.d.cup;
  c.root.updateMatrixWorld(true);
  return c.root.localToWorld(out.set(0.062, 0.052, 0));
};

const shortestDelta = (from: number, to: number) => {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const angleTowards = (from: number, to: number, k: number) => from + shortestDelta(from, to) * clamp(k);

const carryArmFk = (char: Director["man"], side: "L" | "R") => {
  const s = side === "L" ? 1 : -1;
  char.rot(`UpperArm${side}`, -0.24, 0, 0.15 * s);
  char.rot(`LowerArm${side}`, -1.02, 0, 0);
  char.rot(`Hand${side}`, -0.08, 0, 0);
};

let path10: CatmullRomCurve3 | null = null;
const getPath10 = () => {
  if (!path10) {
    path10 = new CatmullRomCurve3(
      [
        [1.54, 0, 0.28],
        [1.68, 0, -0.08],
        [1.96, 0, -0.72],
        [2.36, 0, -1.5],
        [2.68, 0, -2.15],
        [2.86, 0, -2.43],
      ].map(([x, y, z]) => V(C + x, y, z)),
      false,
      "centripetal"
    );
  }
  return path10;
};

let path15: CatmullRomCurve3 | null = null;
const getPath15 = () => {
  if (!path15) {
    path15 = new CatmullRomCurve3(
      [
        [2.88, 0, -2.46],
        [2.6, 0, -1.8],
        [2.22, 0, -1.0],
        [1.9, 0, -0.28],
        [1.72, 0, 0.14],
      ].map(([x, y, z]) => V(C + x, y, z)),
      false,
      "centripetal"
    );
  }
  return path15;
};

/** Shots 8–17: the café, chapter two. */
export function stepCafeShots(dir: Director, t: number, dt: number, clock: number) {
  const d = dir.d;
  const man = d.man;
  const woman = d.woman;
  const shot = dir.currentShotId;
  const manual = d.manual;
  const cup = d.cup;
  void dt;
  void clock;

  // the shirt never quite recovers
  dir.setStain(d.shirtStain, 0.95);

  const lay = manual.cafeLayout();

  /* ------------------------------------------------------------------ */
  /* 8 · A yellow scarf                                                  */
  /* ------------------------------------------------------------------ */
  if (shot === 8) {
    dir.cupOnTable();
    dir.tableSpread("cafeWords", { smudge: 0, erase: 0, hello: 0 });
    const up = smooth(win(t, 1.2, 2.1));
    dir.cafeManSeated("idle", t, [0.07 - 0.02 * up, 0.03, 0.08 - 0.03 * up, 0.12 - 0.14 * up, 0.08 + 0.08 * up, 0.01]);
    man.setExpr(t < 2.0 ? "curious" : t < 3.2 ? "softSmile" : "smile");
    man.setExprValues({ gazeX: 0.25 * up, gazeY: 0.08 + 0.12 * up, brow: 0.35, blink: 0.18, smile: 0.45 + 0.3 * up });
    man.solveArm("L", MAN_L, 1);
    man.solveArm("R", MAN_R, 1);

    const sm = smooth(win(t, 1.0, 1.9));
    dir.cafeWomanSeated("idle", t + 1.4, [0.035, 0.015, 0.03, 0.02 - 0.045 * sm, -0.08, -0.1 * sm]);
    woman.setExpr(sm > 0.55 ? "smile" : "softSmile");
    woman.setExprValues({ smile: 0.42 + 0.36 * sm, open: 0.045 + 0.065 * sm, brow: 0.22 + 0.28 * sm, blink: 0.14 + 0.12 * sm, gazeX: 0.15, gazeY: 0.05 });
    woman.solveArm("R", WOMAN_R, 1);
    const scarfPoint = woman.bones.Chest.localToWorld(V(0.075, 0.185, 0.15));
    const lift = smooth(win(t, 2.45, 3.05)) * (1 - smooth(win(t, 3.85, 4.45)));
    const tw = WOMAN_L.clone().lerp(scarfPoint, lift);
    tw.y += 0.06 * Math.sin(Math.PI * lift);
    woman.solveArm("L", tw, 1, [0.45, -0.5, -0.3]);
    dir.showBag(C + 1.78, 0.004, 0.58, 0.4);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 9 · Three words (dive for the page)                                 */
  /* ------------------------------------------------------------------ */
  if (shot === 9) {
    dir.cupOnTable();
    dir.tableSpread("cafeWords", { smudge: 0, erase: 0, hello: 0 });
    const free = smooth(win(t, 1.0, 2.2));
    dir.cafeManSeated("idle", t, [0.07 + 0.08 * free, 0.03 + 0.05 * free, 0.08 + 0.1 * free, 0.12 + 0.2 * free, 0.06, 0.01]);
    man.setExpr(t < 0.9 ? "softSmile" : t < 2.0 ? "curious" : "focus");
    man.setExprValues({ gazeY: -0.25 - 0.35 * free, brow: 0.3, blink: 0.2 + 0.1 * (1 - free), smile: 0.45 * (1 - free) + 0.1 });
    man.solveArm("L", MAN_L.clone().lerp(manual.root.localToWorld(V(-0.19, 0.06, 0.07)), free), 1);
    man.solveArm("R", MAN_R, 1);

    const fading = 1 - smooth(win(t, 1.4, 3.3));
    dir.cafeWomanSeated("idle", t + 2.2, [0.035, 0.015 + 0.02 * (1 - fading), 0.03, 0.02 + 0.06 * (1 - fading), -0.08 + 0.02 * fading, -0.1 * fading]);
    woman.setExpr(fading > 0.5 ? "smile" : "wistful");
    woman.setExprValues({ smile: 0.78 * fading + 0.16, open: 0.06, brow: 0.3 + 0.15 * (1 - fading), blink: 0.25 + 0.15 * (1 - fading), browTilt: 0.35 * (1 - fading), gazeX: 0.2 * fading });
    woman.solveArm("L", WOMAN_L, 1);
    woman.solveArm("R", WOMAN_R, 1);
    dir.showBag(C + 1.78, 0.004, 0.58, 0.4);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 10 · She leaves                                                     */
  /* ------------------------------------------------------------------ */
  if (shot === 10) {
    dir.cupOnTable();
    dir.tableSpread("cafeWords", { smudge: 0, erase: 0, hello: 0 });
    dir.cafeManSeated("idle", t, [0.1, 0.05, 0.14, 0.24, 0.06, 0.01]);
    man.setExpr("sad");
    man.setExprValues({ smile: -0.18, brow: 0.2, browTilt: 0.7, blink: 0.28, gazeY: -0.55, open: 0 });
    man.solveArm("L", MAN_L, 1);
    man.solveArm("R", cupHandleWorld(dir), 1);

    const stand = smooth(win(t, 0.65, 1.3));
    if (t < 1.38) {
      dir.cafeWomanSeated("idle", t + 1.9, [0.04 + 0.05 * stand, 0.02 + 0.03 * stand, 0.04, 0.05 + 0.1 * stand, -0.03, -0.06 * (1 - stand)], -0.3 * (1 - stand));
      const fz = lerp(0.37, 0.05, stand);
      woman.solveLeg("L", V(0.105, 0.055, fz), 1);
      woman.solveLeg("R", V(-0.105, 0.055, fz), 1);
      woman.solveArm("R", WOMAN_R, 1);
      const bagH = V(C + 1.76, 0.47, 0.58);
      const touch = smooth(win(t, 0.95, 1.36));
      const tl = WOMAN_L.clone().lerp(bagH, touch);
      tl.y += 0.02 * Math.sin(Math.PI * touch);
      woman.solveArm("L", tl, 1, [0.4, -0.6, -0.2]);
      woman.setExpr(stand > 0.2 ? "sad" : "smile");
      woman.setExprValues({ smile: lerp(0.6, -0.25, stand), open: 0.04, brow: 0.25, browTilt: 0.8 * stand, blink: 0.25 + 0.1 * stand, gazeY: -0.3 * stand });
      dir.showBag(C + 1.76, 0.004, 0.58, 0.4);
    } else {
      const u = clamp(lin(t, 1.4, 3.58));
      const curve = getPath10();
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(clamp(u, 0.001, 0.999));
      const yawW = Math.atan2(tan.x, tan.z);
      const yaw = angleTowards(-Math.PI / 2, yawW, smooth(lin(t, 1.36, 1.78)));
      woman.root.position.copy(p);
      woman.root.rotation.set(0, yaw, 0);
      const walking = u > 0.003 && u < 0.997;
      woman.beginFrame(walking ? "walk" : "idle", walking ? (t - 1.4) * 1.34 : t);
      woman.rot("Spine", 0.05, 0, 0);
      woman.rot("Chest", 0.02, 0, 0);
      carryArmFk(woman, "L");
      woman.rot("Head", 0.08, -0.06, 0);
      woman.setExpr("sad");
      woman.setExprValues({ smile: -0.28, brow: 0.24, browTilt: 0.8, blink: 0.35, gazeY: -0.35, open: 0.02 });
      woman.root.updateMatrixWorld(true);
      dir.carryBag(woman.handWorld("L", new Vector3()));
      if (t > 3.82) woman.root.visible = false;
    }
    const open = 1.3 * smooth(win(t, 2.72, 3.12)) * (1 - smooth(win(t, 3.52, 4.05)));
    const ring =
      Math.sin(t * 22) *
      (0.9 * smooth(win(t, 2.72, 2.85)) * (1 - smooth(win(t, 3.0, 3.35))) + 0.55 * smooth(win(t, 3.52, 3.62)) * (1 - smooth(win(t, 3.78, 4.1))));
    d.cafe.setDoor(open, ring);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 11 · Blank                                                          */
  /* ------------------------------------------------------------------ */
  if (shot === 11) {
    dir.cupOnTable();
    dir.tableSpread("blank");
    dir.cafeManSeated("idle", t, [0.22, 0.1, 0.16, 0.25, 0.04, 0.01]);
    man.setExpr("focus");
    man.setExprValues({ gazeY: -0.5, brow: 0.2, blink: 0.2 });
    man.solveArm("R", MAN_R, 1);
    const flips: { a: number; b: number; leaf: 0 | 1 }[] = [
      { a: 0.25, b: 0.85, leaf: 0 },
      { a: 0.9, b: 1.5, leaf: 1 },
      { a: 1.58, b: 2.2, leaf: 0 },
      { a: 2.28, b: 2.95, leaf: 1 },
      { a: 3.05, b: 3.75, leaf: 0 },
    ];
    manual.setFlip(0, null);
    manual.setFlip(1, null);
    let handTarget: Vector3 | null = null;
    for (const f of flips) {
      if (t >= f.a && t < f.b) {
        const u = clamp((t - f.a) / (f.b - f.a));
        manual.setFlip(f.leaf, Math.PI * smooth(u) ** 1.15);
        const e = smooth(u);
        handTarget = manual.pagePointWorld("R", 0.4, 0.18).lerp(manual.pagePointWorld("L", 0.6, 0.18), e);
        handTarget.y += 0.04 * Math.sin(Math.PI * u);
      }
    }
    if (!handTarget) handTarget = manual.pagePointWorld("R", 0.92, 0.18).add(V(0, 0.035, 0));
    man.solveArm("L", handTarget, 1, [0.45, -0.5, -0.3]);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 12 · Pencil (the thumb smudge)                                      */
  /* ------------------------------------------------------------------ */
  if (shot === 12) {
    dir.cupOnTable();
    const p = smooth(win(t, 0.65, 3.05));
    const psm = Math.round(p * 18) / 18;
    dir.tableSpread("cafeWords", { smudge: psm, erase: 0, hello: 0 });
    dir.cafeManSeated("idle", t, [0.16, 0.07, 0.16, 0.26, 0.04, 0.01]);
    man.setExpr("focus");
    man.setExprValues({ gazeY: -0.5, brow: 0.14, blink: 0.2, open: 0.03 });
    man.solveArm("L", MAN_L, 1);
    const fx = lerp(lay.prefixEndFx - 0.015, lay.wordEndFx + 0.015, p);
    const fy = lay.baselineFy - 0.02 + 0.006 * Math.sin((t - 0.7) * 2.4);
    const contact = manual.pagePointWorld("R", clamp(fx, 0.02, 0.98), fy);
    const hover = smooth(win(t, 0.35, 0.8)) * (1 - smooth(win(t, 3.3, 3.9)));
    const wrist = contact.clone().add(V(-0.035 * smooth(win(t, 0.4, 0.9)), 0.062 * hover + 0.095 * (1 - hover), -0.015));
    man.solveArm("R", wrist, 1, [-0.4, -0.55, -0.25]);
    man.rot("HandR", -0.5, 0, 0.1);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 13 · Your own handwriting                                           */
  /* ------------------------------------------------------------------ */
  if (shot === 13) {
    dir.cupOnTable();
    dir.tableSpread("cafeWords", { smudge: 1, erase: 0, hello: 0 });
    dir.cafeManSeated("idle", t, [0.15, 0.08, 0.2, 0.3, 0.03 + 0.04 * Math.sin(t * 0.6), 0.015]);
    manual.root.updateMatrixWorld(true);
    man.fabrikLookAt(manual.pageCenterWorld("R"), 0.14);
    man.setExpr("curious");
    man.setExprValues({ gazeY: -0.55, brow: 0.3, browTilt: 0.3, blink: 0.24, smile: 0.12, open: 0.03 });
    man.solveArm("L", manual.root.localToWorld(V(-0.17, 0.05, 0.07)), 1, [0.45, -0.55, -0.3]);
    man.solveArm("R", MAN_R.clone().lerp(manual.pagePointWorld("R", 0.82, 0.86), 0.4), 1);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 14 · Hello                                                          */
  /* ------------------------------------------------------------------ */
  if (shot === 14) {
    dir.cupOnTable();
    const eraseP = clamp(lin(t, 0.95, 2.5));
    const eraseQ = Math.round(smooth(eraseP) * 18) / 18;
    const writeP = clamp(lin(t, 2.82, 4.78));
    const hello = Math.min(5, writeP * 5);
    const helloDraw = hello <= 0 ? 0 : Math.min(5, Math.floor(hello) + 1);
    dir.tableSpread("cafeWords", { smudge: 1, erase: eraseQ, hello: helloDraw });

    dir.cafeManSeated("idle", t, [0.26, 0.12, 0.18, 0.25, 0.05, 0.01]);
    manual.root.updateMatrixWorld(true);
    man.fabrikLookAt(manual.pageCenterWorld("R"), 0.26);
    man.setExpr("focus");
    man.setExprValues({ gazeY: -0.55, brow: 0.12, blink: 0.2, open: 0.03 });
    man.solveArm("L", manual.root.localToWorld(V(-0.18, 0.05, 0.02)), 1, [0.45, -0.55, -0.3]);

    d.pencil.root.visible = false;
    d.eraser.root.visible = false;
    const fx0 = lay.prefixEndFx + 0.008;
    const fx1 = lay.wordEndFx - 0.008;
    const baseFy = lay.baselineFy - 0.026;
    let toolTarget: Vector3;

    if (t < 0.55) {
      // the pencil is lying beside the manual; he reaches for it
      d.pencil.root.visible = true;
      d.pencil.root.position.set(C + 1.2, 0.746, 0.57);
      d.pencil.root.rotation.set(0, 0.4, 1.5);
      d.pencil.root.updateMatrixWorld(true);
      const grip = d.pencil.root.localToWorld(V(0, 0.1, 0));
      toolTarget = MAN_R.clone().lerp(grip, smooth(win(t, 0.18, 0.5)));
    } else if (t < 2.56) {
      // erasing "nothing" in quick back-and-forth passes
      const q = clamp(lin(t, 0.95, 2.48));
      const osc = 0.5 - 0.5 * Math.cos(q * TAU * 1.5);
      const fx = lerp(fx0, fx1, osc);
      const fy = baseFy + 0.006 * Math.sin(q * TAU * 3);
      const c = manual.pagePointWorld("R", fx, fy).add(V(0, 0.002, 0));
      d.eraser.root.visible = t > 0.74;
      const drop = 0.05 * (1 - smooth(win(t, 0.74, 0.95)));
      const grip = d.eraser.placeAt(c.clone().add(V(0, drop, 0)));
      const startGrip = V(C + 1.15, 0.82, 0.55);
      toolTarget = startGrip.lerp(grip, smooth(win(t, 0.55, 0.92)));
      if (t > 2.42) {
        const lift = smooth(win(t, 2.42, 2.56));
        toolTarget = toolTarget.clone().add(V(0.02 * lift, 0.07 * lift, 0.03 * lift));
      }
    } else if (t < 4.92) {
      // writing "hello." letter by letter
      const idx = Math.min(4, Math.floor(hello));
      const localP = clamp(hello - idx);
      const slot = lay.helloWidthFx / 5.2;
      const before = smooth(win(t, 2.56, 2.92));
      const fx = lerp(lay.prefixEndFx + 0.016, lay.prefixEndFx + 0.012 + (idx + localP) * slot, before);
      const fy = baseFy + 0.012 * Math.sin(localP * 5.2 + idx * 1.6) * before;
      const tip = manual.pagePointWorld("R", clamp(fx, 0.04, 0.96), fy);
      d.pencil.root.visible = t > 2.56;
      let grip: Vector3;
      if (before < 1) {
        d.pencil.root.position.copy(tip).add(V(0, 0.055 * (1 - before), 0));
        d.pencil.root.rotation.set(0.5, 0.25, 0.35);
        d.pencil.root.updateMatrixWorld(true);
        grip = d.pencil.root.localToWorld(V(0, 0.1, 0));
      } else {
        grip = d.pencil.aimAt(tip.clone().add(V(0, 0.002, 0)), 0.52, 0.42, 0.25);
      }
      const fromErase = V(C + 1.1, 0.84, 0.54);
      toolTarget = fromErase.lerp(grip, smooth(win(t, 2.5, 2.9)));
      if (t > 4.78) {
        const lift = smooth(win(t, 4.78, 4.95));
        toolTarget = toolTarget.clone().add(V(0.03 * lift, 0.1 * lift, 0));
        d.pencil.root.position.add(V(0.02 * lift, 0.06 * lift, 0));
      }
    } else {
      d.pencil.root.visible = false;
      toolTarget = MAN_R.clone();
    }
    man.solveArm("R", toolTarget, 1, [-0.42, -0.58, -0.28]);
    man.rot("HandR", -0.35, 0, 0.05);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 15 · The scarf (the bell rings)                                     */
  /* ------------------------------------------------------------------ */
  if (shot === 15) {
    dir.cupOnTable();
    dir.tableSpread("cafeWords", { smudge: 1, erase: 1, hello: 5 });
    const turned = smooth(win(t, 1.45, 1.95));
    dir.cafeManSeated("idle", t, [0.12, 0.06, 0.1, 0.15, 0.06 + 0.35 * turned, 0.01]);
    man.setExpr(t < 1.5 ? "focus" : "curious");
    man.setExprValues({ gazeY: -0.2 + 0.5 * turned, brow: 0.25 + 0.25 * turned, blink: 0.2 });
    man.solveArm("L", MAN_L, 1);
    man.solveArm("R", MAN_R, 1);

    // folded scarf on her chair
    const scarfOnChair = t < 3.56;
    d.chairScarf.visible = scarfOnChair;
    d.chairScarf.position.set(C + CAFE.chairScarf[0], CAFE.chairScarf[1], CAFE.chairScarf[2]);
    d.chairScarf.rotation.set(0.02, -Math.PI / 2 + 0.25, 0.05);

    const opening = smooth(win(t, 1.42, 1.88));
    const closing = smooth(win(t, 2.3, 2.92));
    const open = 1.28 * opening * (1 - closing);
    const ring =
      Math.sin(t * 21) *
      (0.85 * smooth(win(t, 1.42, 1.52)) * (1 - smooth(win(t, 1.7, 2.12))) + 0.5 * smooth(win(t, 2.3, 2.42)) * (1 - smooth(win(t, 2.62, 2.95))));
    d.cafe.setDoor(open, ring);

    if (t > 1.5) {
      woman.root.visible = true;
      const u = clamp(lin(t, 1.62, 3.3));
      const curve = getPath15();
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(clamp(u, 0.001, 0.999));
      const walkYaw = Math.atan2(tan.x, tan.z);
      const endBlend = smooth(win(t, 3.05, 3.35));
      woman.root.position.copy(p);
      woman.root.rotation.set(0, angleTowards(walkYaw, -0.82, endBlend), 0);
      const walking = u > 0.003 && u < 0.997;
      woman.beginFrame(walking ? "walk" : "idle", walking ? (t - 1.62) * 1.25 : t);
      woman.setScarf(!scarfOnChair);
      if (t < 3.3) carryArmFk(woman, "R");
      woman.rot("Spine", 0.04, 0, 0);
      woman.rot("Head", 0.1, 0, 0);
      woman.setExpr(t < 3.2 ? "curious" : "softSmile");
      woman.setExprValues({ smile: t < 3.2 ? 0.25 : 0.5, brow: 0.3, blink: 0.26, browTilt: 0.15 });
      if (t > 3.0) {
        const toScarf = smooth(win(t, 3.0, 3.45));
        const scW = V(C + CAFE.chairScarf[0], CAFE.chairScarf[1] + 0.09, CAFE.chairScarf[2]);
        const idleHand = V(C + 1.62, 0.86, 0.36);
        const target = idleHand.lerp(scW, toScarf);
        target.y += 0.02 * Math.sin(Math.PI * toScarf);
        woman.solveArm("L", target, 1, [0.4, -0.5, -0.25]);
      }
      woman.root.updateMatrixWorld(true);
      if (t < 3.3) dir.carryBag(woman.handWorld("R", new Vector3()));
      else dir.showBag(C + 1.86, 0.004, 0.52, 0.35);
    }
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 16 · Coffee, everywhere                                             */
  /* ------------------------------------------------------------------ */
  if (shot === 16) {
    dir.tableSpread("cafeWords", { smudge: 1, erase: 1, hello: 5 });
    // the coffee cup is already knocked off the table
    cup.root.visible = false;
    cup.coffee.visible = false;

    // he jumps up from his chair
    const jump = smooth(win(t, 0.28, 0.95));
    if (t < 0.34) {
      dir.cafeManSeated("idle", t, [0.1, 0.05, 0.08, 0.1, 0.1, 0.0]);
      man.solveArm("L", MAN_L, 1);
      man.solveArm("R", MAN_R, 1);
      man.setExpr("surprise");
      man.setExprValues({ open: 0.5, brow: 0.9, wide: 0.8 });
    } else {
      man.root.visible = true;
      man.root.position.set(C + lerp(CAFE.manSeat[0], 0.66, jump), 0, lerp(CAFE.manSeat[1], 0.74, jump));
      man.root.rotation.set(0, Math.PI / 2, 0);
      man.beginFrame(jump < 0.98 ? "walk" : "idle", t * 1.25);
      man.rot("Spine", 0.12, 0, 0);
      man.rot("Chest", 0.05, 0, 0);
      man.rot("Neck", -0.05, 0, 0);
      man.rot("Head", -0.08, 0, 0.02);
      man.setExpr("uhoh");
      man.setExprValues({ open: 0.68, brow: 1.0, wide: 1.0, smile: 0 });
      man.rot("ShoulderL", 0, 0, 0.12);
      man.rot("ShoulderR", 0, 0, -0.12);
      man.rot("UpperArmL", -0.9, 0, 0.35);
      man.rot("LowerArmL", -1.15, 0, 0);
      man.rot("UpperArmR", -0.75, 0, -0.45);
      man.rot("LowerArmR", -1.2, 0, 0);
    }

    // she has just come back for her scarf
    woman.root.visible = true;
    woman.setScarf(true);
    woman.root.position.set(C + 1.64, 0, 0.4);
    woman.root.rotation.set(0, -Math.PI / 2 + 0.12, 0);
    woman.beginFrame("idle", t + 1.0);
    woman.rot("Spine", 0.02, 0, 0);
    woman.rot("Chest", 0.02, 0, 0);
    woman.rot("Neck", 0.12, 0, 0);
    woman.rot("Head", 0.18, 0, 0.02);
    if (t < 2.35) {
      woman.setExpr("surprise");
      woman.setExprValues({ open: 0.35, brow: 0.85, wide: 0.7, blink: 0.05, smile: 0 });
    } else {
      const g = smooth(win(t, 2.35, 3.2));
      woman.setExpr("laugh");
      woman.setExprValues({ open: 0.25 + 0.3 * g, smile: 0.8 + 0.25 * g, blink: 0.4 + 0.2 * g, brow: 0.35 });
    }
    dir.showBag(C + 1.9, 0.004, 0.64, 0.5);

    // the cup's slow-motion flight and the coffee heading for her shoes
    const flyU = clamp(lin(t, 0.52, 1.34));
    if (t >= 0.52) {
      cup.root.visible = true;
      cup.coffee.visible = false;
      if (t < 1.34) {
        cup.root.position.set(C + lerp(0.55, 1.52, flyU), lerp(0.745, 0.085, flyU) + 0.36 * 4 * flyU * (1 - flyU), lerp(0.5, 0.37, flyU));
        cup.root.rotation.set(3.4 * flyU, 0.4, -1.6 - 7.0 * flyU);
      } else {
        cup.root.position.set(C + 1.52, 0.05, 0.37);
        cup.root.rotation.set(1.2, 0.4, -2.2);
        cup.root.visible = t < 1.9;
      }
      cup.root.updateMatrixWorld(true);
    }
    for (let i = 0; i < 32; i++) {
      const lane = (((i * 37) % 11) / 10 - 0.5) * 0.07;
      const start = V(C + 0.55 + lane, 0.81 + ((i * 13) % 5) * 0.02, 0.5 + (((i * 53) % 7) / 7 - 0.5) * 0.08);
      const end = V(C + 1.42 + (i % 7) * 0.034, 0.07 + (i % 3) * 0.02, 0.3 + (i % 5) * 0.034);
      arcDrop(dir, i, start, end, t, 0.62 + (i % 8) * 0.035 + ((i * 77) % 5) * 0.01, 0.62 + (i % 4) * 0.05, 0.25 + (i % 3) * 0.04, 0.011 + (i % 2) * 0.003);
    }
    const st = smooth(win(t, 1.24, 1.52));
    for (const s of d.shoeStains) dir.setStain(s, 0.92 * st);
    const pud = smooth(win(t, 1.35, 2.2));
    if (pud > 0.02) d.puddles.setPool(2, C + 1.5, 0.012, 0.35, 0.17 * pud, 0.085 * pud, 0.66 * pud);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 17 · That wasn't in it                                              */
  /* ------------------------------------------------------------------ */
  if (shot === 17) {
    dir.tableSpread("cafeWords", { smudge: 1, erase: 1, hello: 5 });
    cup.root.visible = true;
    cup.root.position.set(C + 1.52, 0.05, 0.37);
    cup.root.rotation.set(1.2, 0.4, -2.2);
    cup.coffee.visible = false;
    cup.root.updateMatrixWorld(true);
    const pud = smooth(win(t, 0.0, 1.0));
    d.puddles.setPool(2, C + 1.5, 0.012, 0.35, 0.17, 0.085, 0.66 * pud);
    for (const s of d.shoeStains) dir.setStain(s, 0.92);
    dir.showBag(C + 1.9, 0.004, 0.64, 0.5);

    // ---- her laugh -------------------------------------------------------
    const calm = smooth(win(t, 4.4, 5.45));
    const lw = 1 - calm;
    const w = TAU * 2.55;
    woman.root.visible = true;
    woman.setScarf(true);
    woman.root.position.set(C + 1.64, 0, 0.4);
    woman.root.rotation.set(0, -Math.PI / 2 + 0.14, 0);
    woman.beginFrame("idle", t + 1.4);
    woman.rot("Spine", -0.04 * lw + 0.03, 0.015 * Math.sin(w * t * 0.5), 0.02 * Math.sin(w * t) * lw);
    woman.rot("Chest", -0.02 + 0.055 * Math.sin(w * t + 0.3) * lw, 0, 0);
    woman.rot("Neck", -0.05 * lw + 0.03 * calm, 0.04, 0);
    woman.rot("Head", lerp(0.05, -0.16 + 0.06 * Math.sin(w * t + 0.5), lw), 0.03, 0.05 * Math.sin(w * t * 0.55) * lw + 0.06 * lw);
    woman.rot("ShoulderL", 0, 0, 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(w * t)) * lw);
    woman.rot("ShoulderR", 0, 0, -0.05 - 0.07 * (0.5 + 0.5 * Math.sin(w * t)) * lw);
    woman.solveArm("L", V(C + 1.46, 1.07 + 0.03 * Math.sin(w * t + 1.2) * lw, 0.54), 1, [0.5, -0.5, -0.2]);
    woman.solveArm("R", V(C + 1.46, 1.05 + 0.03 * Math.sin(w * t + 0.2) * lw, 0.29), 1, [-0.5, -0.5, -0.2]);
    if (calm < 0.5) {
      woman.setExpr("laugh");
      woman.setExprValues({ open: 0.35 + 0.25 * lw, smile: 0.85 + 0.22 * lw, blink: 0.4 + 0.26 * lw, brow: 0.35 });
    } else {
      woman.setExpr("tender");
      woman.setExprValues({ open: 0.14, smile: 0.62, blink: 0.3, brow: 0.28, browTilt: 0.2 });
    }

    // ---- he checks the page ---------------------------------------------
    man.root.visible = true;
    man.root.position.set(C + 0.64, 0, 0.62);
    man.root.rotation.set(0, Math.PI / 2, 0);
    man.beginFrame("idle", t + 0.6);
    const down = smooth(win(t, 1.5, 2.35));
    const smiling = smooth(win(t, 4.7, 5.5));
    man.rot("Spine", 0.05 + 0.24 * down - 0.06 * smiling, 0, 0);
    man.rot("Chest", 0.02 + 0.08 * down, 0, 0);
    man.rot("Neck", -0.02 + 0.1 * down, 0, 0);
    man.rot("Head", -0.05 + 0.28 * down - 0.1 * smiling, -0.08 + 0.02 * down, 0);
    const reach = smooth(win(t, 1.7, 2.55));
    man.setExpr(t < 1.3 ? "tender" : t < 4.8 ? "focus" : "softSmile");
    man.setExprValues({ smile: t < 1.3 ? 0.55 : 0.13, brow: t < 1.3 ? 0.28 : 0.2, blink: t < 4.8 ? 0.2 : 0.26, gazeY: -0.42 * down });
    manual.root.updateMatrixWorld(true);
    man.fabrikLookAt(manual.pageCenterWorld("R"), 0.24 * down);
    if (reach > 0.01) {
      const ptarget = manual.pagePointWorld("R", 0.8, 0.86).add(V(0, 0.045, 0));
      man.solveArm("L", ptarget, reach, [0.45, -0.5, -0.25]);
    }
    return;
  }
}

