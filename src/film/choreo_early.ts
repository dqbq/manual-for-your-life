import { CatmullRomCurve3, Vector3 } from "three";
import { clamp, lin, smoother, smooth, win } from "./core";
import type { Director } from "./director";
import { stage } from "./core";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const S = stage.street;

let path5: CatmullRomCurve3 | null = null;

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
  const rr = radius * (0.75 + 0.35 * Math.sin(Math.PI * u));
  dir.d.droplets.setDrop(i, p.x, p.y, p.z, rr, 1.5 + u);
};

const cupHandleWorld = (dir: Director, out = new Vector3()) => {
  const c = dir.d.cup;
  c.root.updateMatrixWorld(true);
  return c.root.localToWorld(out.set(0.062, 0.052, 0));
};

/** Shots 1–7: bedroom and street. */
export function stepEarlyShots(dir: Director, t: number, dt: number, clock: number) {
  const d = dir.d;
  const shot = dir.currentShotId;
  const man = d.man;
  void dt;
  void clock;

  /* ------------------------------------------------------------------ */
  /* 1 · The booklet                                                     */
  /* ------------------------------------------------------------------ */
  if (shot === 1) {
    const m = d.manual;
    m.root.visible = true;
    m.showClosed();
    const s = smoother(win(t, 0.85, 2.5));
    m.root.position.set(-1.62 + 0.3 * s, 0.052 + 0.004 * s, -0.3 + 0.56 * s);
    m.root.rotation.set(0.05 + 0.5 * s, 0.18 - 0.1 * s, 0.015 * s);
    m.root.updateMatrixWorld(true);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 2 · This is normal                                                  */
  /* ------------------------------------------------------------------ */
  if (shot === 2) {
    const m = d.manual;
    m.root.visible = true;
    m.showOpen({ spread: "night" });
    m.root.position.set(-1.33, 0.585 + 0.003 * Math.sin(t * 1.3), -0.78);
    m.root.rotation.set(0.05 + 0.008 * Math.sin(t * 1.1), 0.08 + 0.02 * Math.sin(t * 0.7), 0);
    m.root.updateMatrixWorld(true);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 3 · Ten past eight (breakfast table)                                */
  /* ------------------------------------------------------------------ */
  if (shot === 3) {
    const m = d.manual;
    const cup = d.cup;
    // torso / head
    const reading = 1 - smooth(win(t, 2.65, 3.3));
    const spineX = 0.07 - 0.03 * (1 - reading);
    const neckX = 0.04 + 0.1 * reading;
    const headX = -0.02 + 0.26 * reading;
    const headY = 0.02 + 0.04 * Math.sin(t * 0.6) * reading;
    dir.seated(man, 1.55, 0.26, 0, -0.33, null, 0, [spineX, 0.02, neckX, headX, headY, 0.015 * Math.sin(t * 0.8)]);
    man.rot("ShoulderL", 0, 0, 0.04);
    man.rot("ShoulderR", 0, 0, -0.04);

    // manual held up in his left hand
    m.root.visible = true;
    m.showOpen();
    m.setSpread("today");
    m.root.position.set(1.47, 1.015, 0.54);
    m.root.rotation.set(1.16, -0.16, -0.1 + 0.02 * Math.sin(t * 0.9));
    m.root.updateMatrixWorld(true);
    const flipU = lin(t, 0.5, 1.12);
    if (flipU > 0 && flipU < 1) m.setFlip(0, Math.PI * smoother(flipU));
    else m.setFlip(0, null);

    // cup: table → lifted pour → table
    const tablePos = V(1.31, 0.745, 0.58);
    const liftPos = V(1.4, 1.055, 0.53);
    const lift = smoother(win(t, 2.15, 2.72));
    const settle = smoother(win(t, 3.45, 4.35));
    const inLift = lift * (1 - settle);
    const tilt = smoother(win(t, 2.3, 2.8)) * (1 - smoother(win(t, 3.1, 3.6)));
    cup.root.visible = true;
    cup.root.position.copy(tablePos).lerp(liftPos, inLift);
    cup.root.rotation.set(-0.42 * tilt, 0, -0.88 * tilt);
    cup.root.updateMatrixWorld(true);
    cup.coffee.visible = tilt < 0.85;

    const tableRest = V(1.36, 0.782, 0.68);
    const grabbing = t > 1.18 && t < 4.36;
    const rightTarget = grabbing ? cupHandleWorld(dir) : tableRest;

    const leftEdge = m.root.localToWorld(V(0.208, 0.02, 0.025));
    man.solveArm("L", leftEdge, 1, [0.45, -0.55, -0.5]);
    man.solveArm("R", rightTarget, 1, [-0.45, -0.6, -0.35]);

    // droplets from the tipped cup onto his shirt and the table
    const s0 = V(1.4, 1.15, 0.5);
    for (let i = 0; i < 8; i++) {
      const e = V(1.48 + (i / 7) * 0.12, 1.2 + ((i * 37) % 10) / 100, 0.4 + ((i * 17) % 6) / 100);
      const s = s0.clone().add(V((((i * 29) % 7) - 3) * 0.012, 0, (((i * 13) % 5) - 2) * 0.01));
      arcDrop(dir, i, s, e, t, 2.62 + i * 0.022, 0.44, 0.025, 0.0095);
    }
    for (let i = 8; i < 13; i++) {
      const e = V(1.24 + ((i * 31) % 18) / 100, 0.75, 0.58 + ((i * 11) % 14) / 100);
      arcDrop(dir, i, s0.clone(), e, t, 2.7 + i * 0.02, 0.52, 0.05, 0.008);
    }
    dir.setStain(d.shirtStain, 0.7 * smooth(win(t, 2.62, 3.3)));
    const pud = smooth(win(t, 4.35, 4.8));
    if (pud > 0.02) d.puddles.setPool(0, 1.31, 0.741, 0.6, 0.075 * pud, 0.05 * pud, 0.86);

    // face
    if (t < 2.52) {
      man.setExpr("curious");
      man.setExprValues({ gazeY: -0.55, gazeX: 0.1, smile: 0.18, open: 0.04, blink: 0.16, brow: 0.35 });
    } else if (t < 3.55) {
      man.setExpr("uhoh");
    } else {
      man.setExpr("openSmile");
      man.setExprValues({ open: 0.22 + 0.1 * smooth(win(t, 3.55, 4.2)), smile: 0.56 });
    }
    man.rot("Neck", neckX, 0, 0);
    man.rot("Head", headX, headY, 0.015 * Math.sin(t * 0.8));
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 4 · The cup tips / laughing at ten past eight                       */
  /* ------------------------------------------------------------------ */
  if (shot === 4) {
    const m = d.manual;
    const cup = d.cup;
    const lw = smooth(win(t, 1.45, 1.95));
    const w = Math.PI * 2 * 3.05;
    const bob = 0.012 * Math.sin(w * t) * lw;
    const lookUp = 1 - smooth(win(t, 1.05, 1.5));
    const spineX = 0.06 - 0.025 * lw + 0.05 * Math.sin(w * t - 0.4) * lw;
    const chestX = 0.02 + 0.036 * Math.sin(w * t + 0.2) * lw;
    const neckX = 0.02 + 0.022 * Math.sin(w * t + 0.9) * lw;
    const headX = -0.06 - 0.14 * lookUp + 0.06 * Math.sin(w * t + 1.1) * lw;
    const headY = 0.02 - 0.24 * lookUp + 0.03 * Math.sin(w * t + 0.3) * lw;
    dir.seated(man, 1.55, 0.26, 0, -0.33 + bob, null, 0, [spineX, chestX, neckX, headX, headY, 0.055 * Math.sin(w * t) * lw]);

    // manual lowers a little as he loses it
    m.root.visible = true;
    m.showOpen();
    m.setSpread("today");
    m.root.position.set(1.47, 1.015 - 0.035 * lw, 0.54);
    m.root.rotation.set(1.16 - 0.14 * lw, -0.16, -0.1 + 0.03 * Math.sin(w * t + 0.4) * lw);
    m.root.updateMatrixWorld(true);
    m.setFlip(0, null);

    // cup gets knocked over
    const tablePos = V(1.31, 0.745, 0.58);
    const lift = smoother(win(t, 1.82, 2.2));
    const tipA = smoother(win(t, 1.9, 2.5));
    cup.root.position.copy(tablePos).add(V(-0.025 * lift, 0.04 * tipA + 0.02 * Math.sin(Math.PI * clamp(lin(t, 1.8, 2.4))), 0.035 * lift));
    cup.root.rotation.set(0.08 * tipA, -0.2 * tipA, -1.48 * tipA);
    cup.root.updateMatrixWorld(true);
    cup.coffee.visible = tipA < 0.12;

    const tableRest = V(1.43, 0.785, 0.66);
    let rightTarget: Vector3;
    if (t < 1.8) rightTarget = tableRest;
    else if (t < 2.55) rightTarget = cupHandleWorld(dir);
    else rightTarget = V(1.36 + 0.02 * Math.sin(w * t), 1.1 + 0.035 * Math.sin(w * t + 0.6), 0.5);
    man.solveArm("L", m.root.localToWorld(V(0.208, 0.02, 0.025)), 1, [0.45, -0.55, -0.5]);
    man.solveArm("R", rightTarget, 1, [-0.45, -0.6, -0.35]);

    // splash: table, shirt, then little rebound droplets
    for (let i = 0; i < 14; i++) {
      const s = V(1.31 + (((i * 13) % 7) - 3) * 0.012, 0.81, 0.58 + (((i * 7) % 5) - 2) * 0.01);
      const e = V(1.1 + ((i * 37) % 34) / 100, 0.748, 0.5 + ((i * 23) % 32) / 100);
      arcDrop(dir, i, s, e, t, 2.02 + i * 0.013, 0.5, 0.06 + (i % 4) * 0.03, 0.01);
    }
    for (let i = 14; i < 24; i++) {
      const s = V(1.35, 0.84, 0.56);
      const e = V(1.48 + ((i * 31) % 12) / 100, 1.2 + ((i * 19) % 10) / 100, 0.4 + ((i * 7) % 5) / 100);
      arcDrop(dir, i, s, e, t, 2.0 + (i - 14) * 0.012, 0.36, 0.035, 0.009);
    }
    for (let i = 24; i < 32; i++) {
      const e = V(1.16 + ((i * 41) % 38) / 100, 0.749, 0.52 + ((i * 29) % 34) / 100);
      arcDrop(dir, i, V(1.3 + ((i * 17) % 14) / 100, 0.755, 0.6 + ((i * 11) % 10) / 100), e, t, 2.5 + (i - 24) * 0.035, 0.34, 0.05, 0.007);
    }
    dir.setStain(d.shirtStain, 0.7 + 0.3 * smooth(win(t, 2.0, 2.55)));
    const p = smooth(win(t, 2.45, 3.5));
    d.puddles.setPool(0, 1.33, 0.741, 0.61, 0.07 + 0.125 * p, 0.05 + 0.085 * p, 0.9);
    d.puddles.setPool(1, 1.36, 0.748, 0.49, 0.12 * smooth(win(t, 2.7, 3.6)), 0.06 * smooth(win(t, 2.7, 3.6)), 0.7 * smooth(win(t, 2.7, 3.6)));

    // face
    if (t < 1.38) {
      man.setExpr("curious");
      man.setExprValues({ gazeY: 0.6, gazeX: -0.2, brow: 0.45, blink: 0.12, open: 0.05 });
    } else if (t < 1.62) {
      man.setExpr("uhoh");
    } else {
      man.setExpr("laugh");
      man.setExprValues({ open: 0.56 + 0.1 * Math.sin(w * t), smile: 1.08, blink: 0.68, brow: 0.36 });
    }
    // shoulders bounce with the laugh
    man.rot("ShoulderL", 0, 0, 0.05 + 0.04 * Math.sin(w * t) * lw);
    man.rot("ShoulderR", 0, 0, -0.05 - 0.04 * Math.sin(w * t) * lw);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 5 · Take the stairs; the lift gets stuck without you                */
  /* ------------------------------------------------------------------ */
  if (shot === 5) {
    if (!path5) {
      path5 = new CatmullRomCurve3(
        [
          [2.95, 0.0, -1.05],
          [1.95, 0.0, -1.1],
          [1.0, 0.0, -1.2],
          [0.48, 0.0, -1.62],
          [0.12, -0.08, -2.05],
          [-0.5, -0.34, -2.05],
          [-1.2, -0.69, -2.05],
          [-2.0, -1.08, -2.05],
          [-2.58, -1.42, -2.05],
        ].map(([x, y, z]) => V(S + x, y, z)),
        false,
        "centripetal"
      );
    }
    const u = clamp(lin(t, 0.4, 4.3));
    const p = path5.getPointAt(u);
    const tan = path5.getTangentAt(clamp(u, 0.001, 0.999));
    const walking = u > 0.002 && u < 0.998;
    man.root.visible = true;
    man.root.position.copy(p);
    man.root.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
    man.beginFrame(walking ? "walk" : "idle", walking ? (t - 0.4) * 1.28 : t);
    man.rot("Spine", 0.08, 0, 0);
    man.rot("Neck", 0.03, 0, -0.04);
    man.rot("Head", 0.05, 0.05, -0.05);
    man.setExpr("focus");
    man.setExprValues({ smile: 0.08, brow: 0.1, blink: 0.15 });

    // lift choreography
    let carY = 0;
    let open = 0;
    let jam = 0;
    let floor = 1;
    if (t < 0.5) {
      open = 0.9;
    } else if (t < 1.05) {
      open = 0.9 * (1 - smooth(win(t, 0.5, 1.05)));
    } else if (t < 2.42) {
      carY = 1.55 * smoother(win(t, 1.05, 2.4));
      floor = 1 + Math.floor(carY / 0.52);
    } else {
      const dtj = t - 2.42;
      carY = 1.55 + 0.075 * Math.exp(-3.3 * dtj) * Math.cos(26 * dtj);
      jam = 1;
      floor = 2;
      open = 0.34 * smooth(win(t, 2.62, 3.05));
    }
    d.street.setLift(carY, open, jam, floor);
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 6 · Umbrella, under a blue sky                                      */
  /* ------------------------------------------------------------------ */
  if (shot === 6) {
    const R = stage.streetRain;
    const u = clamp(lin(t, 0.4, 4.55));
    const xw = R - 1.75 + 3.0 * u;
    const walking = u > 0.002 && u < 0.998;
    man.root.visible = true;
    man.root.position.set(xw, 0, 0.16);
    man.root.rotation.set(0, Math.PI / 2, 0);
    man.beginFrame(walking ? "walk" : "idle", walking ? (t - 0.4) * 0.92 : t);
    man.rot("Spine", 0.04, 0, 0);
    man.rot("Chest", 0.015, 0, 0);
    man.rot("Neck", -0.02, 0, 0);
    man.rot("Head", -0.05, -0.08, 0.02);

    const um = d.umbrella;
    um.root.visible = true;
    um.setOpen(smooth(win(t, 0.45, 1.2)));
    um.root.position.set(xw + 0.06, 0.99 + 0.022 * Math.sin(t * 2.1), 0.4);
    um.root.rotation.set(-0.08 + 0.02 * Math.sin(t * 1.6), 0.2, 0.2 + 0.03 * Math.sin(t * 1.8));
    um.root.updateMatrixWorld(true);
    const grip = um.root.localToWorld(um.handleGripLocal.clone());
    man.solveArm("R", grip, 1, [-0.45, -0.55, -0.25]);

    const rain = d.rain;
    rain.mesh.visible = true;
    rain.configure(V(R + 0.4, 0, 1.2), V(xw, 0.16, 0.5), 0.95, 0.62, "#e7eff8");
    man.setExpr("tender");
    man.setExprValues({ smile: 0.45, brow: 0.2, blink: 0.2, gazeY: 0.1 });
    return;
  }

  /* ------------------------------------------------------------------ */
  /* 7 · The sock index                                                  */
  /* ------------------------------------------------------------------ */
  if (shot === 7) {
    const m = d.manual;
    const headY = 0.1 * Math.sin(t * 1.7);
    dir.seated(man, -1.35, 0.1, 0, -0.215, null, 0, [0.17, 0.1, 0.16, 0.2, headY, 0.025 * Math.sin(t * 1.1)]);
    man.rot("Neck", 0.16, 0, 0);
    man.rot("Head", 0.2 + 0.025 * Math.sin(t * 2.1), headY, 0.025 * Math.sin(t * 1.1));
    m.root.visible = true;
    m.showOpen();
    m.setSpread("index");
    m.root.position.set(-1.35, 0.775, 0.47);
    m.root.rotation.set(0.92, 0.05, 0);
    m.root.updateMatrixWorld(true);
    dir.setSockPositions(V(-1.62, 0.676, 0.34), V(-1.08, 0.676, 0.34));
    dir.d.bedroom.socks.children.forEach((c) => {
      c.rotation.z = Math.PI / 2 + 0.35;
    });

    // left (near) hand alternates between a sock and the index; right hand keeps the page open
    const sockA = V(-1.6, 0.8, 0.33);
    const sockB = V(-1.1, 0.8, 0.33);
    const pageNear = m.root.localToWorld(V(0.15, 0.035, 0.03));
    const keys: { t: number; v: Vector3 }[] = [
      { t: 0, v: sockB },
      { t: 0.75, v: sockB },
      { t: 1.3, v: pageNear },
      { t: 1.95, v: pageNear },
      { t: 2.55, v: sockA },
      { t: 3.0, v: sockA },
      { t: 3.55, v: pageNear },
      { t: 3.95, v: pageNear },
      { t: 4.5, v: sockB },
    ];
    let lt = sockB.clone();
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (t >= a.t && t <= b.t) {
        const s = smooth(clamp((t - a.t) / (b.t - a.t)));
        lt = a.v.clone().lerp(b.v, s);
        lt.y += Math.sin(Math.PI * s) * 0.04;
        break;
      }
    }
    if (t > keys[keys.length - 1].t) lt = sockB.clone();
    man.solveArm("L", lt, 1, [0.62, -0.42, 0.1]);
    man.solveArm("R", m.root.localToWorld(V(-0.19, 0.02, 0.02)), 1, [-0.62, -0.42, 0.1]);
    if (t < 1.4) {
      man.setExpr("curious");
      man.setExprValues({ gazeY: -0.45, gazeX: 0.34 * Math.sin(t * 1.5), smile: 0.2, brow: 0.4, blink: 0.14 });
    } else if (t < 3.6) {
      man.setExpr("focus");
      man.setExprValues({ gazeY: -0.3, gazeX: 0.3 * Math.sin(t * 2.2), brow: 0.2, blink: 0.16 });
    } else {
      man.setExpr("tender");
      man.setExprValues({ gazeY: -0.35, gazeX: 0.25, brow: 0.3, blink: 0.22 });
    }
    return;
  }
}
