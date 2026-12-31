import { Vector3 } from "three";

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp((v - a) / (b - a));
export const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
export const smoother = (t: number) => {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t: number) => Math.pow(clamp(t), 3);
export const easeInOut = (t: number) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
/** eased 0..1 window: 0 before a, 1 after b */
export const win = (t: number, a: number, b: number) => smooth(invLerp(a, b, t));
export const lin = (t: number, a: number, b: number) => invLerp(a, b, t);
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

/** deterministic hash 0..1 */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
export const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + 74.7) * 43758.5453123;
  return s - Math.floor(s);
};

export const pulse = (t: number, center: number, width: number) => {
  const d = Math.abs(t - center) / width;
  return d >= 1 ? 0 : Math.pow(Math.cos((d * Math.PI) / 2), 2);
};

export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const vlerp = (a: Vector3, b: Vector3, t: number) => new Vector3().copy(a).lerp(b, t);

export const gravity = 9.81;

/** time (seconds) at which a 0..1 ease reaches t — useful for choreography */
export const nt = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

export const stage = {
  bed: 0,
  street: 40,
  streetRain: 54,
  cafe: 80,
};

export const fmtTime = (sec: number) => {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
};

export const fmtRuntime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const r = Math.round(sec % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
};

/** cheap deterministic 1D value noise */
export const noise1 = (x: number, seed = 0) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash(i + seed * 57.13), hash(i + 1 + seed * 57.13), u) * 2 - 1;
};
