import { CatmullRomCurve3, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { clamp, noise1, smooth } from "./core";
import type { ShotDef } from "./story";

export interface CamPose {
  pos: Vector3;
  target: Vector3;
  fov: number;
}

const curveCache = new WeakMap<ShotDef, { pos: CatmullRomCurve3; target: CatmullRomCurve3 }>();

const curvesFor = (shot: ShotDef) => {
  let c = curveCache.get(shot);
  if (!c) {
    c = {
      pos: new CatmullRomCurve3(shot.cam.map((k) => new Vector3(...k.p)), false, "centripetal"),
      target: new CatmullRomCurve3(shot.cam.map((k) => new Vector3(...k.l)), false, "centripetal"),
    };
    curveCache.set(shot, c);
  }
  return c;
};

/** Evaluate a shot's camera path at u = 0..1. */
export function evalShotCamera(shot: ShotDef, u: number): CamPose {
  const keys = shot.cam;
  const uu = clamp(u);
  if (keys.length === 1) {
    return { pos: new Vector3(...keys[0].p), target: new Vector3(...keys[0].l), fov: keys[0].fov ?? 38 };
  }
  if (keys.length === 2) {
    const s = smooth(uu);
    return {
      pos: new Vector3(...keys[0].p).lerp(new Vector3(...keys[1].p), s),
      target: new Vector3(...keys[0].l).lerp(new Vector3(...keys[1].l), s),
      fov: (keys[0].fov ?? 38) + ((keys[1].fov ?? 38) - (keys[0].fov ?? 38)) * s,
    };
  }
  const c = curvesFor(shot);
  let i = 0;
  while (i < keys.length - 2 && uu > keys[i + 1].t) i++;
  const k0 = keys[i];
  const k1 = keys[i + 1];
  const s = clamp((uu - k0.t) / Math.max(1e-5, k1.t - k0.t));
  const param = (i + s) / (keys.length - 1);
  // gentle ease at both ends of the whole move
  const pp = clamp(param + (smooth(param) - param) * 0.22);
  return {
    pos: c.pos.getPoint(pp),
    target: c.target.getPoint(pp),
    fov: (k0.fov ?? 38) + ((k1.fov ?? 38) - (k0.fov ?? 38)) * smooth(s),
  };
}

const _right = new Vector3();
const _up = new Vector3();

/** Handheld-style camera shake layered over the locked composition. */
export function applyShake(cam: PerspectiveCamera, shot: ShotDef, localTime: number, amountScale = 1) {
  const amp = (shot.shake * 0.013 + 0.0004) * amountScale;
  const seed = shot.id * 7.31;
  const t = localTime;
  const nx = noise1(t * 9.0 + seed, 1) + 0.5 * noise1(t * 21.0 + seed, 2);
  const ny = noise1(t * 7.5 + seed, 3) + 0.5 * noise1(t * 18.0 + seed, 4);
  const roll = noise1(t * 1.9 + seed, 5) * amp * 0.3;
  _right.set(1, 0, 0).applyQuaternion(cam.quaternion);
  _up.set(0, 1, 0).applyQuaternion(cam.quaternion);
  cam.position.addScaledVector(_right, nx * amp).addScaledVector(_up, ny * amp);
  cam.rotateZ(roll);
}

export function lerpQuat(a: Quaternion, b: Quaternion, t: number, out = new Quaternion()) {
  return out.copy(a).slerp(b, clamp(t));
}

/** Default look/target for OrbitControls when switching to free camera. */
export function orbitFixture(target: Vector3) {
  return { target: target.clone() };
}

const DEG = Math.PI / 180;

/**
 * Re-frame a landscape shot for a portrait (9:16) viewport.
 * The horizontal field of view is preserved (so subjects don't crop),
 * the camera is pulled back slightly, and the vertical FOV grows to match.
 */
export function adaptPoseForAspect(pose: CamPose, aspect: number): CamPose {
  if (aspect >= 1) return pose;
  const dist = pose.pos.distanceTo(pose.target);
  const close = dist < 1.4;
  const desiredHfov = (close ? 42 : 36) * DEG;
  const newVfov = 2 * Math.atan(Math.tan(desiredHfov / 2) / aspect);
  const distScale = close ? 1.22 : dist < 2.5 ? 1.14 : 1.08;
  const pos = pose.target.clone().add(pose.pos.clone().sub(pose.target).multiplyScalar(distScale));
  return {
    pos,
    target: pose.target.clone(),
    fov: Math.min(72, Math.max(pose.fov, newVfov / DEG)),
  };
}
