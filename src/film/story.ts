import { stage } from "./core";

export type SetId = "bedroom" | "street" | "cafe";
export type LookId = "bedNight" | "bedMorning" | "streetDay" | "streetRain" | "cafeWarm";

export interface CameraKey {
  t: number;
  p: [number, number, number];
  l: [number, number, number];
  fov?: number;
}

export interface ShotDef {
  id: number;
  chapter: 1 | 2;
  title: string;
  caption: string;
  start: number;
  duration: number;
  set: SetId;
  look: LookId;
  cam: CameraKey[];
  shake: number;
  dof: { aperture: number; maxBlur: number; bias?: number };
  exposure: number;
  bloom: number;
  motionBlur: number;
}

export interface ChapterDef {
  id: 1 | 2;
  roman: string;
  title: string;
  start: number;
  end: number;
  quote: string;
}

export const TITLE = "You Found the Manual for Your Life";
export const TAGLINE = "A life, fully annotated.";
export const DURATION = 92; // shot durations fit the narration at natural speed
export const CHAPTER_BOUNDARY = 43;

export const CHAPTERS: ChapterDef[] = [
  {
    id: 1,
    roman: "I",
    title: "Follow the instructions",
    start: 0,
    end: CHAPTER_BOUNDARY,
    quote: "The booklet under your bed already knows your name.",
  },
  {
    id: 2,
    roman: "II",
    title: "The blank pages",
    start: CHAPTER_BOUNDARY,
    end: DURATION,
    quote: "The rest is not written yet. That was never the point.",
  },
];

export const END_CARD = {
  kicker: "THE END OF THE INSTRUCTIONS",
  title: "The rest is yours.",
  body: "No more entries. No more ten past eight. Just a pencil, a blank page, and the next thing you choose to write.",
  footer: "Story built live with Three.js — every shot is real-time 3D.",
};

const B = stage.bed;
const S = stage.street;
const R = stage.streetRain;
const C = stage.cafe;

type RawShot = Omit<ShotDef, "start" | "id">;

const RAW: RawShot[] = [
  {
    chapter: 1,
    title: "The booklet",
    caption:
      "The booklet under your bed has your name on the cover, and your date of birth as the serial number.",
    duration: 6.0,
    set: "bedroom",
    look: "bedNight",
    cam: [
      { t: 0, p: [B - 0.98, 0.24, 0.62], l: [B - 1.44, 0.06, -0.16], fov: 36 },
      { t: 0.5, p: [B - 0.88, 0.28, 0.56], l: [B - 1.42, 0.07, -0.02], fov: 36 },
      { t: 1, p: [B - 0.72, 0.4, 0.5], l: [B - 1.38, 0.09, 0.12], fov: 35 },
    ],
    shake: 0.14,
    dof: { aperture: 0.0022, maxBlur: 0.012, bias: -0.02 },
    exposure: 0.92,
    bloom: 0.3,
    motionBlur: 0.35,
  },
  {
    chapter: 1,
    title: "This is normal",
    caption: "Page one: makes loud noises at night. This is normal.",
    duration: 4.5,
    set: "bedroom",
    look: "bedNight",
    cam: [
      { t: 0, p: [B - 0.93, 1.16, -0.03], l: [B - 1.3, 0.6, -0.78], fov: 32 },
      { t: 1, p: [B - 1.03, 1.05, -0.25], l: [B - 1.34, 0.6, -0.8], fov: 32 },
    ],
    shake: 0.11,
    dof: { aperture: 0.0024, maxBlur: 0.012 },
    exposure: 0.94,
    bloom: 0.3,
    motionBlur: 0.25,
  },
  {
    chapter: 1,
    title: "Ten past eight",
    caption:
      "You flip to today. Ten past eight: spills coffee on his shirt.",
    duration: 5.0,
    set: "bedroom",
    look: "bedMorning",
    cam: [
      { t: 0, p: [B + 0.82, 1.33, 2.62], l: [B + 1.52, 1.08, 0.42], fov: 37 },
      { t: 1, p: [B + 1.03, 1.29, 2.24], l: [B + 1.52, 1.08, 0.42], fov: 37 },
    ],
    shake: 0.16,
    dof: { aperture: 0.0007, maxBlur: 0.006 },
    exposure: 0.96,
    bloom: 0.24,
    motionBlur: 0.35,
  },
  {
    chapter: 1,
    title: "The cup tips",
    caption:
      "You laugh so hard that your cup tips over. It is ten past eight.",
    duration: 5.2,
    set: "bedroom",
    look: "bedMorning",
    cam: [
      { t: 0, p: [B + 1.06, 1.5, 1.44], l: [B + 1.55, 2.3, -2.4], fov: 36 },
      { t: 0.34, p: [B + 1.0, 1.44, 1.56], l: [B + 1.55, 1.95, -1.1], fov: 36 },
      { t: 0.72, p: [B + 0.9, 1.3, 1.95], l: [B + 1.52, 1.33, 0.3], fov: 37 },
      { t: 1, p: [B + 0.88, 1.29, 2.08], l: [B + 1.52, 1.3, 0.3], fov: 37 },
    ],
    shake: 0.4,
    dof: { aperture: 0.0009, maxBlur: 0.008 },
    exposure: 0.97,
    bloom: 0.28,
    motionBlur: 0.6,
  },
  {
    chapter: 1,
    title: "Take the stairs",
    caption:
      "So you start obeying. It says take the stairs, and the lift gets stuck without you.",
    duration: 5.7,
    set: "street",
    look: "streetDay",
    cam: [
      { t: 0, p: [S + 0.4, 1.6, 1.6], l: [S - 0.3, 0.95, -2.2], fov: 38 },
      { t: 0.45, p: [S + 0.6, 1.9, 1.5], l: [S - 0.15, 0.5, -2.2], fov: 38 },
      { t: 0.75, p: [S + 0.75, 1.85, 1.6], l: [S + 1.1, 1.45, -2.3], fov: 38 },
      { t: 1, p: [S + 0.62, 1.78, 1.7], l: [S + 1.05, 1.62, -2.35], fov: 38 },
    ],
    shake: 0.2,
    dof: { aperture: 0.00025, maxBlur: 0.004 },
    exposure: 0.96,
    bloom: 0.22,
    motionBlur: 0.45,
  },
  {
    chapter: 1,
    title: "Umbrella policy",
    caption:
      "It says umbrella, under a blue sky. By noon, the whole street is soaked except you.",
    duration: 7.1,
    set: "street",
    look: "streetRain",
    cam: [
      { t: 0, p: [R - 0.6, 2.42, 4.8], l: [R - 0.55, 1.55, -0.4], fov: 37 },
      { t: 0.5, p: [R + 0.2, 1.72, 4.42], l: [R + 0.15, 1.25, -0.1], fov: 37 },
      { t: 1, p: [R + 0.9, 1.37, 3.95], l: [R + 0.95, 1.05, 0.15], fov: 37 },
    ],
    shake: 0.3,
    dof: { aperture: 0.0005, maxBlur: 0.005 },
    exposure: 0.95,
    bloom: 0.3,
    motionBlur: 0.5,
  },
  {
    chapter: 1,
    title: "The sock index",
    caption:
      "Within a month, you can't pick a sock without checking the index.",
    duration: 4.5,
    set: "bedroom",
    look: "bedMorning",
    cam: [
      { t: 0, p: [B - 0.42, 1.32, 1.86], l: [B - 1.36, 1.0, 0.42], fov: 35 },
      { t: 1, p: [B - 0.62, 1.26, 1.6], l: [B - 1.34, 0.96, 0.42], fov: 35 },
    ],
    shake: 0.14,
    dof: { aperture: 0.0009, maxBlur: 0.008 },
    exposure: 0.96,
    bloom: 0.24,
    motionBlur: 0.3,
  },
  {
    chapter: 1,
    title: "A yellow scarf",
    caption: "Then, in a café, a woman in a yellow scarf smiles at you.",
    duration: 5.0,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 0.62, 1.39, 3.58], l: [C + 0.66, 1.12, 0.24], fov: 38 },
      { t: 1, p: [C + 1.22, 1.34, 3.24], l: [C + 1.06, 1.14, 0.2], fov: 38 },
    ],
    shake: 0.16,
    dof: { aperture: 0.0009, maxBlur: 0.007 },
    exposure: 0.96,
    bloom: 0.34,
    motionBlur: 0.3,
  },
  {
    chapter: 2,
    title: "Three words",
    caption: "You dive for the page. Three words: he says nothing.",
    duration: 4.8,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 0.98, 1.56, 1.9], l: [C + 0.98, 0.9, 0.3], fov: 34 },
      { t: 0.55, p: [C + 0.94, 1.3, 1.2], l: [C + 0.92, 0.8, 0.28], fov: 33 },
      { t: 1, p: [C + 0.92, 0.935, 0.665], l: [C + 0.92, 0.762, 0.28], fov: 32 },
    ],
    shake: 0.2,
    dof: { aperture: 0.003, maxBlur: 0.013 },
    exposure: 0.98,
    bloom: 0.32,
    motionBlur: 0.65,
  },
  {
    chapter: 2,
    title: "She leaves",
    caption:
      "So you stare at your cup. She waits, picks up her bag, and the door closes behind her.",
    duration: 6.6,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 0.55, 1.37, 3.44], l: [C + 1.0, 1.02, 0.15], fov: 38 },
      { t: 0.55, p: [C + 0.7, 1.31, 3.26], l: [C + 1.15, 1.0, 0.0], fov: 38 },
      { t: 1, p: [C + 0.8, 1.27, 3.06], l: [C + 0.9, 0.95, 0.22], fov: 38 },
    ],
    shake: 0.16,
    dof: { aperture: 0.0006, maxBlur: 0.006 },
    exposure: 0.95,
    bloom: 0.3,
    motionBlur: 0.35,
  },
  {
    chapter: 2,
    title: "Blank",
    caption:
      "You turn the page to see what you win. Blank. Blank, all the way to the back cover.",
    duration: 6.2,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 0.8, 1.0, 0.84], l: [C + 0.8, 0.76, 0.29], fov: 32 },
      { t: 0.55, p: [C + 0.81, 1.28, 1.14], l: [C + 0.81, 0.78, 0.24], fov: 34 },
      { t: 1, p: [C + 0.82, 1.66, 1.66], l: [C + 0.84, 0.84, 0.16], fov: 36 },
    ],
    shake: 0.15,
    dof: { aperture: 0.0022, maxBlur: 0.011 },
    exposure: 0.98,
    bloom: 0.32,
    motionBlur: 0.5,
  },
  {
    chapter: 2,
    title: "Pencil",
    caption:
      "Your thumb slides over those three words, and they smudge. Pencil.",
    duration: 5.0,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 0.93, 0.932, 0.645], l: [C + 0.92, 0.758, 0.28], fov: 30 },
      { t: 1, p: [C + 0.92, 0.895, 0.58], l: [C + 0.915, 0.758, 0.28], fov: 30 },
    ],
    shake: 0.12,
    dof: { aperture: 0.0042, maxBlur: 0.014 },
    exposure: 0.98,
    bloom: 0.28,
    motionBlur: 0.3,
  },
  {
    chapter: 2,
    title: "Your own hand",
    caption:
      "You lean in. The crooked letters, the lazy loops: it's your own handwriting.",
    duration: 6.1,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 1.02, 0.905, 0.66], l: [C + 0.93, 0.758, 0.295], fov: 29 },
      { t: 1, p: [C + 1.07, 0.875, 0.6], l: [C + 0.945, 0.758, 0.285], fov: 29 },
    ],
    shake: 0.1,
    dof: { aperture: 0.0042, maxBlur: 0.014 },
    exposure: 0.98,
    bloom: 0.28,
    motionBlur: 0.25,
  },
  {
    chapter: 2,
    title: "Hello",
    caption:
      'You grab a pencil, rub out "nothing", and write "hello".',
    duration: 5.2,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 0.82, 1.33, 1.08], l: [C + 0.82, 0.755, 0.3], fov: 32 },
      { t: 1, p: [C + 0.82, 1.24, 0.95], l: [C + 0.82, 0.755, 0.3], fov: 32 },
    ],
    shake: 0.12,
    dof: { aperture: 0.0026, maxBlur: 0.012 },
    exposure: 0.98,
    bloom: 0.28,
    motionBlur: 0.45,
  },
  {
    chapter: 2,
    title: "The scarf",
    caption:
      "The bell above the door rings. She left her yellow scarf on the chair.",
    duration: 4.5,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 1.36, 0.98, 1.32], l: [C + 1.8, 0.68, 0.3], fov: 33 },
      { t: 0.42, p: [C + 1.42, 0.97, 1.26], l: [C + 1.8, 0.68, 0.3], fov: 33 },
      { t: 0.72, p: [C + 1.62, 1.12, 1.6], l: [C + 2.5, 1.15, -1.4], fov: 34 },
      { t: 1, p: [C + 1.72, 1.2, 1.78], l: [C + 2.35, 1.1, -1.0], fov: 34 },
    ],
    shake: 0.16,
    dof: { aperture: 0.0016, maxBlur: 0.01 },
    exposure: 0.96,
    bloom: 0.34,
    motionBlur: 0.4,
  },
  {
    chapter: 2,
    title: "Coffee, everywhere",
    caption:
      "You jump up, open your mouth, and knock your coffee all over her shoes.",
    duration: 4.3,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 1.25, 1.15, 2.35], l: [C + 1.25, 0.85, 0.5], fov: 36 },
      { t: 0.35, p: [C + 1.9, 0.62, 1.95], l: [C + 1.5, 0.5, 0.42], fov: 36 },
      { t: 0.7, p: [C + 2.0, 0.42, 1.62], l: [C + 1.52, 0.28, 0.38], fov: 36 },
      { t: 1, p: [C + 1.96, 0.36, 1.56], l: [C + 1.52, 0.24, 0.36], fov: 36 },
    ],
    shake: 0.6,
    dof: { aperture: 0.0016, maxBlur: 0.01 },
    exposure: 0.96,
    bloom: 0.34,
    motionBlur: 0.6,
  },
  {
    chapter: 2,
    title: "Unwritten",
    caption:
      "She bursts out laughing. You check the page. That wasn't in it.",
    duration: 6.3,
    set: "cafe",
    look: "cafeWarm",
    cam: [
      { t: 0, p: [C + 0.28, 1.31, 2.08], l: [C + 1.45, 1.23, 0.45], fov: 35 },
      { t: 0.4, p: [C + 0.46, 1.35, 1.9], l: [C + 1.3, 1.2, 0.4], fov: 34 },
      { t: 0.8, p: [C + 1.12, 1.26, 1.1], l: [C + 0.93, 0.76, 0.29], fov: 32 },
      { t: 1, p: [C + 1.14, 1.19, 1.04], l: [C + 0.95, 0.756, 0.285], fov: 32 },
    ],
    shake: 0.16,
    dof: { aperture: 0.003, maxBlur: 0.013 },
    exposure: 0.98,
    bloom: 0.34,
    motionBlur: 0.45,
  },
];

let cursor = 0;
export const SHOTS: ShotDef[] = RAW.map((s, i) => {
  const shot: ShotDef = { ...s, id: i + 1, start: cursor };
  cursor += s.duration;
  return shot;
});

export const shotAt = (time: number): { shot: ShotDef; index: number; local: number } => {
  const t = Math.min(Math.max(time, 0), DURATION - 0.0001);
  let idx = 0;
  for (let i = 0; i < SHOTS.length; i++) {
    if (t >= SHOTS[i].start) idx = i;
    else break;
  }
  const shot = SHOTS[idx];
  return { shot, index: idx, local: t - shot.start };
};

export interface LookCfg {
  bg: string;
  fog: { color: string; density: number };
  envIntensity: number;
  grade: {
    sat: number;
    contrast: number;
    lift: [number, number, number];
    tint: [number, number, number];
    vignette: number;
    grain: number;
  };
  bloomThreshold: number;
  bloomRadius: number;
}

export const LOOKS: Record<LookId, LookCfg> = {
  bedNight: {
    bg: "#050810",
    fog: { color: "#0e1626", density: 0.0075 },
    envIntensity: 0.18,
    grade: {
      sat: 0.98,
      contrast: 1.08,
      lift: [0.004, 0.007, 0.016],
      tint: [1.01, 0.99, 0.99],
      vignette: 0.46,
      grain: 0.05,
    },
    bloomThreshold: 0.72,
    bloomRadius: 0.58,
  },
  bedMorning: {
    bg: "#0d0906",
    fog: { color: "#2b2119", density: 0.0022 },
    envIntensity: 0.3,
    grade: {
      sat: 1.08,
      contrast: 1.04,
      lift: [0.01, 0.006, 0.002],
      tint: [1.06, 1.0, 0.92],
      vignette: 0.32,
      grain: 0.045,
    },
    bloomThreshold: 0.82,
    bloomRadius: 0.5,
  },
  streetDay: {
    bg: "#a7bfd3",
    fog: { color: "#b7c9d8", density: 0.0028 },
    envIntensity: 0.4,
    grade: {
      sat: 1.0,
      contrast: 1.03,
      lift: [0.004, 0.008, 0.014],
      tint: [1.0, 1.0, 1.0],
      vignette: 0.26,
      grain: 0.035,
    },
    bloomThreshold: 0.86,
    bloomRadius: 0.5,
  },
  streetRain: {
    bg: "#6f8598",
    fog: { color: "#9ab0c2", density: 0.011 },
    envIntensity: 0.36,
    grade: {
      sat: 0.9,
      contrast: 1.06,
      lift: [0.002, 0.008, 0.016],
      tint: [1.0, 1.0, 1.03],
      vignette: 0.34,
      grain: 0.055,
    },
    bloomThreshold: 0.8,
    bloomRadius: 0.62,
  },
  cafeWarm: {
    bg: "#0e0907",
    fog: { color: "#24160d", density: 0.0038 },
    envIntensity: 0.28,
    grade: {
      sat: 1.08,
      contrast: 1.05,
      lift: [0.012, 0.006, 0.002],
      tint: [1.07, 1.0, 0.9],
      vignette: 0.38,
      grain: 0.05,
    },
    bloomThreshold: 0.86,
    bloomRadius: 0.6,
  },
};

export const FEATURES: { group: string; items: string[] }[] = [
  {
    group: "Rig & animation",
    items: [
      "Skeleton hierarchy: root → hips → spine → chest → neck → head",
      "Skinned meshes: every garment weighted to the bone rig",
      "FK keyframe clips on an AnimationMixer and procedural pose layers",
      "Two-bone IK for arms and legs, blended against the FK pose",
      "FABRIK look-at/lean solve for the spine chain",
      "Pole vectors for elbows and knees, joint angle constraints",
      "Blend shapes / morph targets for mouth, brow and expression",
      "Root motion: paths drive walk cycles through each set",
      "Motion retargeting: the woman's shorter rig reuses baked clips",
      "Secondary motion: verlet scarf tails, hair sway, fabric drape",
    ],
  },
  {
    group: "Camera",
    items: [
      "Tracking keyframes, dolly, crane and handheld-style shake",
      "Orbit camera with OrbitControls in Free look mode",
      "Smooth blend from free camera back into the film camera",
      "Depth of field with live focus tracking on the camera subject",
      "Shutter-trail motion blur on movement shots",
      "17 hard cuts, cinematic framing and animated camera targets",
    ],
  },
  {
    group: "Light & look",
    items: [
      "Procedural HDRI image-based lighting (PMREM environment)",
      "Directional sun/moon with PCF soft shadow mapping",
      "RectAreaLight windows and practical café pendants",
      "Screen-space ambient occlusion (GTAO pass)",
      "Screen-space reflections on the café marble and terrazzo",
      "Exponential fog plus additive volumetric sun shafts and motes",
      "ACES filmic tone mapping, bloom, colour grade and film grain",
    ],
  },
];
