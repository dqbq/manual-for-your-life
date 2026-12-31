import {
  ACESFilmicToneMapping,
  Color,
  FogExp2,
  Matrix4,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  PCFShadowMap,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SSRPass } from "three/addons/postprocessing/SSRPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { AfterimagePass } from "three/addons/postprocessing/AfterimagePass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";
import { CafeSet } from "./cafe";
import { adaptPoseForAspect, applyShake, evalShotCamera } from "./camera";
import { Character } from "./character";
import { clamp, smoother } from "./core";
import { Director, POSTER_TIME } from "./director";
import {
  attachShoeStains,
  attachShirtStain,
  Cup,
  Droplets,
  Eraser,
  makeChairScarf,
  Manual,
  Motes,
  Pencil,
  Puddles,
  Rain,
  Umbrella,
} from "./props";
import { BedroomSet } from "./sets";
import { StreetSet } from "./street";
import { DURATION, LOOKS, shotAt, SHOTS, type ShotDef } from "./story";

export interface Quality {
  dof: boolean;
  bloom: boolean;
  ssr: boolean;
  ao: boolean;
  motionBlur: boolean;
  grain: boolean;
  scale: number;
}

export interface FilmState {
  ready: boolean;
  playing: boolean;
  poster: boolean;
  ended: boolean;
  freeLook: boolean;
  shotIndex: number;
  quality: Quality;
  error: string | null;
  aspect: number;
  renderWidth: number;
  renderHeight: number;
  captureMode: boolean;
}

export const QUALITY_PRESETS: Record<"cinematic" | "balanced" | "performance", Quality> = {
  cinematic: { dof: true, bloom: true, ssr: true, ao: true, motionBlur: true, grain: true, scale: 1 },
  balanced: { dof: true, bloom: true, ssr: false, ao: true, motionBlur: false, grain: true, scale: 0.86 },
  performance: { dof: false, bloom: true, ssr: false, ao: false, motionBlur: false, grain: false, scale: 0.72 },
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSat: { value: 1.05 },
    uContrast: { value: 1.04 },
    uLift: { value: new Vector3(0, 0, 0) },
    uTint: { value: new Vector3(1, 1, 1) },
    uVignette: { value: 0.34 },
    uGrain: { value: 0.05 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSat;
    uniform float uContrast;
    uniform vec3 uLift;
    uniform vec3 uTint;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      // warm/cool gain in linear-ish space
      c *= uTint;
      c += uLift;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      c = max(c, vec3(0.0));
      // soft filmic vignette
      vec2 q = vUv - 0.5;
      q.x *= 1.12;
      float v = smoothstep(0.78, 0.22, length(q) * 1.18);
      c *= mix(1.0, v, uVignette);
      // fine film grain; slightly coarser in the shadows
      float g = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 71.0) - 0.5;
      c += g * uGrain * (0.35 + 0.65 * (1.0 - clamp(l, 0.0, 1.0)));
      gl_FragColor = vec4(c, tex.a);
    }
  `,
};

const UP = new Vector3(0, 1, 0);
const _m = new Matrix4();
const _q = new Quaternion();

export class FilmEngine {
  private container: HTMLElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera: PerspectiveCamera;
  private controls: OrbitControls;
  private composer!: EffectComposer;
  private renderPass!: RenderPass;
  private ssrPass!: SSRPass;
  private gtaoPass!: GTAOPass;
  private bokehPass!: BokehPass;
  private afterPass!: AfterimagePass;
  private bloomPass!: UnrealBloomPass;
  private gradePass!: ShaderPass;
  private fxaaPass!: FXAAPass;
  private outPass!: OutputPass;
  private envRT!: WebGLRenderTarget;

  private bedroom = new BedroomSet();
  private street = new StreetSet();
  private cafe = new CafeSet();
  private man: Character;
  private woman: Character;
  private manual: Manual;
  private cup: Cup;
  private droplets: Droplets;
  private puddles: Puddles;
  private pencil: Pencil;
  private eraser: Eraser;
  private umbrella: Umbrella;
  private rain: Rain;
  private motes: Motes;
  private chairScarf = makeChairScarf();
  private shirtStain;
  private shoeStains;
  private director: Director;

  private quality: Quality = { ...QUALITY_PRESETS.cinematic };
  private manualQuality = false;
  private state: FilmState = {
    ready: false,
    playing: false,
    poster: true,
    ended: false,
    freeLook: false,
    shotIndex: 7,
    quality: this.quality,
    error: null,
    aspect: 9 / 16,
    renderWidth: 0,
    renderHeight: 0,
    captureMode: false,
  };
  private fixedRenderSize: { width: number; height: number } | null = null;
  private captureMode = false;
  private onState: (s: FilmState) => void;

  private timeline = 0;
  private playing = false;
  private poster = true;
  private ended = false;
  private freeLook = false;
  private clock = 0;
  private lastFrame = 0;
  private raf = 0;
  private disposed = false;
  private activeShotId = -1;
  private cutPending = true;
  private focusTarget = new Vector3();
  private eyeLight!: PointLight;
  private lastShotIndex = 7;

  // free -> cinematic camera transition
  private trans = { active: false, t: 0, dur: 0.9, pos: new Vector3(), quat: new Quaternion(), fov: 38 };

  // adaptive quality
  private fpsAcc = 0;
  private fpsFrames = 0;
  private fpsChecked = false;

  private resizeObs: ResizeObserver;
  private onResizeBound: () => void;

  constructor(container: HTMLElement, onState: (s: FilmState) => void) {
    this.container = container;
    this.onState = onState;
    const params = new URLSearchParams(window.location.search);
    const qp = params.get("quality");
    if (qp === "low" || qp === "performance") {
      this.quality = { ...QUALITY_PRESETS.performance };
      this.manualQuality = true;
    } else if (qp === "balanced") {
      this.quality = { ...QUALITY_PRESETS.balanced };
      this.manualQuality = true;
    } else if (window.matchMedia && window.matchMedia("(max-width: 820px)").matches) {
      this.quality = { ...QUALITY_PRESETS.balanced };
      this.manualQuality = false;
    }

    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance", alpha: false, stencil: false, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(0x0b0a09, 1);
    const canvas = this.renderer.domElement;
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.setAttribute("aria-label", "Interactive 3D short film: You Found the Manual for Your Life");
    container.appendChild(canvas);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.scene.background = new Color("#050810");
    this.scene.fog = new FogExp2("#101a2e", 0.022);

    this.camera = new PerspectiveCamera(38, w / h, 0.05, 70);
    this.camera.position.set(12, 4, 12);

    // procedural HDRI environment (IBL)
    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envRT = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.4;
    (room as unknown as { dispose?: () => void }).dispose?.();
    pmrem.dispose();

    // ---- sets ---------------------------------------------------------
    this.scene.add(this.bedroom.group, this.street.group, this.cafe.group);
    this.bedroom.group.visible = false;
    this.street.group.visible = false;
    this.cafe.group.visible = false;

    // ---- actors -------------------------------------------------------
    this.man = new Character("man", this.scene);
    this.woman = new Character("woman", this.scene);
    this.scene.add(this.man.root, this.woman.root);

    // ---- props --------------------------------------------------------
    this.manual = new Manual();
    this.cup = new Cup();
    this.droplets = new Droplets(48);
    this.puddles = new Puddles(4);
    this.pencil = new Pencil();
    this.eraser = new Eraser();
    this.umbrella = new Umbrella();
    this.rain = new Rain(1600, 8.6, 9);
    this.motes = new Motes();
    this.shirtStain = attachShirtStain(this.man);
    this.shoeStains = attachShoeStains(this.woman);
    this.cafe.group.add(this.chairScarf);
    this.scene.add(
      this.manual.root,
      this.cup.root,
      this.droplets.group,
      this.puddles.group,
      this.pencil.root,
      this.eraser.root,
      this.umbrella.root,
      this.rain.mesh,
      this.motes.points
    );
    this.chairScarf.visible = false;
    this.motes.points.visible = true;

    // soft camera-side fill ("eye light"); energy is scaled by focus distance below
    this.eyeLight = new PointLight("#fff1e0", 1, 14, 2);
    this.scene.add(this.eyeLight);

    this.director = new Director({
      scene: this.scene,
      man: this.man,
      woman: this.woman,
      manual: this.manual,
      cup: this.cup,
      droplets: this.droplets,
      puddles: this.puddles,
      pencil: this.pencil,
      eraser: this.eraser,
      umbrella: this.umbrella,
      rain: this.rain,
      motes: this.motes,
      shirtStain: this.shirtStain,
      shoeStains: this.shoeStains,
      chairScarf: this.chairScarf,
      bedroom: this.bedroom,
      street: this.street,
      cafe: this.cafe,
    });

    // ---- controls -----------------------------------------------------
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.7;
    this.controls.panSpeed = 0.6;
    this.controls.minDistance = 0.12;
    this.controls.maxDistance = 16;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.set(0, 1.1, 0);
    this.controls.addEventListener("start", () => {
      if (this.playing && this.freeLook) {
        this.playing = false;
        this.emit({ playing: false });
      }
    });

    // ---- post pipeline ------------------------------------------------
    this.setupComposer(w, h);

    // fonts affect the manual art: redraw once they are ready
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        this.manual.refresh(); // redraw cover + pages with real fonts, keep current spread
      });
    }

    this.onResizeBound = () => this.resize();
    window.addEventListener("resize", this.onResizeBound);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();

    this.lastFrame = performance.now();
    this.emit({ ready: true, quality: this.quality });
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  /* ------------------------------------------------------------------ */
  /*  Setup                                                              */
  /* ------------------------------------------------------------------ */

  private setupComposer(w: number, h: number) {
    const renderer = this.renderer;
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(1);
    this.composer.setSize(w, h);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // screen-space reflections: the café terrazzo, hero marble and counter top
    const selects = [this.cafe.floorMesh, ...this.cafe.reflective.filter((o) => o !== this.cafe.floorMesh)] as unknown as import("three").Mesh[];
    this.ssrPass = new SSRPass({
      renderer,
      scene: this.scene,
      camera: this.camera,
      width: Math.max(2, Math.round(w * 0.5)),
      height: Math.max(2, Math.round(h * 0.5)),
      selects,
      groundReflector: null,
    });
    this.ssrPass.resolutionScale = 0.5;
    this.ssrPass.opacity = 0.52;
    this.ssrPass.maxDistance = 4.0;
    this.ssrPass.thickness = 0.16;
    this.ssrPass.blur = true;
    this.composer.addPass(this.ssrPass);

    this.gtaoPass = new GTAOPass(this.scene, this.camera, w, h);
    this.gtaoPass.output = 0;
    this.gtaoPass.blendIntensity = 0.85;
    this.gtaoPass.updateGtaoMaterial({ radius: 0.28, distanceExponent: 1.0, thickness: 1.0, scale: 1.05, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
    this.gtaoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 16 });
    this.composer.addPass(this.gtaoPass);

    this.bokehPass = new BokehPass(this.scene, this.camera, { focus: 2.0, aperture: 0.001, maxblur: 0.01 });
    this.bokehPass.enabled = true;
    this.composer.addPass(this.bokehPass);

    this.afterPass = new AfterimagePass(0.45);
    this.composer.addPass(this.afterPass);

    this.bloomPass = new UnrealBloomPass(new Vector2(w, h), 0.4, 0.55, 0.8);
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);

    this.outPass = new OutputPass();
    this.composer.addPass(this.outPass);
    this.fxaaPass = new FXAAPass();
    this.composer.addPass(this.fxaaPass);
  }

  private resize() {
    if (this.disposed || !this.camera || !this.composer || !this.bokehPass) return;
    const fixed = this.fixedRenderSize;
    const w = fixed ? fixed.width : Math.max(1, this.container.clientWidth);
    const h = fixed ? fixed.height : Math.max(1, this.container.clientHeight);
    const pr = fixed ? 1 : Math.min(window.devicePixelRatio || 1, 1.75) * this.quality.scale;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
    this.state.aspect = w / h;
    this.state.renderWidth = Math.round(w * pr);
    this.state.renderHeight = Math.round(h * pr);
  }

  /* ------------------------------------------------------------------ */
  /*  Public controls                                                    */
  /* ------------------------------------------------------------------ */

  private emit(partial: Partial<FilmState> = {}) {
    this.state = { ...this.state, ...partial, quality: { ...this.quality } };
    this.onState(this.state);
  }

  private setTime(t: number) {
    this.timeline = clamp(t, 0, DURATION - 0.001);
    this.cutPending = true;
  }

  private pushShotState(shot: ShotDef, idx: number) {
    if (idx !== this.lastShotIndex) {
      this.lastShotIndex = idx;
      this.emit({ shotIndex: idx });
    }
    void shot;
  }

  /** Switch the physical set/lighting for the current shot. */
  private activateShot(shot: ShotDef) {
    if (shot.id === this.activeShotId) return;
    this.activeShotId = shot.id;
    this.cutPending = true;
    const look = LOOKS[shot.look];
    (this.scene.background as Color).set(look.bg);
    this.renderer.setClearColor(look.bg, 1);
    const fog = this.scene.fog as FogExp2;
    fog.color.set(look.fog.color);
    fog.density = look.fog.density;
    this.scene.environmentIntensity = look.envIntensity;
    this.renderer.toneMappingExposure = shot.exposure;
    this.bedroom.group.visible = shot.set === "bedroom";
    this.street.group.visible = shot.set === "street";
    this.cafe.group.visible = shot.set === "cafe";
    if (shot.set === "bedroom") this.bedroom.applyLook(shot.look);
    if (shot.set === "street") this.street.applyLook(shot.look);
    if (shot.set === "cafe") this.cafe.applyLook(shot.look);
    this.clearAfterimage();
  }

  private clearAfterimage() {
    const ap = this.afterPass as unknown as { _textureOld?: WebGLRenderTarget; _textureComp?: WebGLRenderTarget };
    const r = this.renderer;
    for (const rt of [ap._textureOld, ap._textureComp]) {
      if (!rt) continue;
      r.setRenderTarget(rt);
      r.clear(true, true, true);
    }
    r.setRenderTarget(null);
  }

  startFilm() {
    this.poster = false;
    this.ended = false;
    this.freeLook = false;
    this.controls.enabled = false;
    this.playing = true;
    this.setTime(0);
    if (this.trans.active) this.trans.active = false;
    this.lastShotIndex = 0;
    this.emit({ poster: false, ended: false, freeLook: false, playing: true, shotIndex: 0 });
  }

  play() {
    if (this.ended) {
      this.restart();
      return;
    }
    if (this.poster) {
      this.startFilm();
      return;
    }
    if (this.freeLook) {
      this.freeLook = false;
      this.controls.enabled = false;
      this.beginTransition();
      this.playing = true;
      this.emit({ freeLook: false, playing: true });
      return;
    }
    this.playing = true;
    this.emit({ playing: true });
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.emit({ playing: false });
  }

  togglePlay() {
    if (this.playing) this.pause();
    else this.play();
  }

  restart() {
    this.trans.active = false;
    this.startFilm();
  }

  seek(t: number) {
    this.poster = false;
    this.ended = false;
    this.playing = false;
    this.freeLook = false;
    this.controls.enabled = false;
    this.trans.active = false;
    const tt = Math.min(t, DURATION - 0.05);
    this.setTime(tt);
    const idx = shotAt(tt).index;
    this.lastShotIndex = idx;
    this.emit({ poster: false, ended: false, freeLook: false, playing: false, shotIndex: idx });
  }

  seekShot(index: number) {
    const i = clamp(index, 0, SHOTS.length - 1);
    this.poster = false;
    this.ended = false;
    this.freeLook = false;
    this.controls.enabled = false;
    this.trans.active = false;
    this.setTime(SHOTS[i].start + 0.002);
    this.playing = false;
    this.lastShotIndex = i;
    this.emit({ poster: false, ended: false, freeLook: false, playing: false, shotIndex: i });
  }

  stepShot(delta: number) {
    const cur = shotAt(this.poster ? POSTER_TIME : this.ended ? DURATION - 0.001 : this.timeline).index;
    this.seekShot(clamp(cur + delta, 0, SHOTS.length - 1));
  }

  setFreeLook(on: boolean) {
    if (on === this.freeLook) return;
    if (on) {
      this.freeLook = true;
      this.playing = false;
      this.trans.active = false;
      this.controls.enabled = true;
      this.controls.target.copy(this.focusTarget);
      this.controls.update();
      this.emit({ freeLook: true, playing: false });
    } else {
      this.freeLook = false;
      this.controls.enabled = false;
      this.beginTransition();
      this.emit({ freeLook: false });
    }
  }

  toggleFreeLook() {
    this.setFreeLook(!this.freeLook);
  }

  private beginTransition() {
    this.trans.active = true;
    this.trans.t = 0;
    this.trans.pos.copy(this.camera.position);
    this.trans.quat.copy(this.camera.quaternion);
    this.trans.fov = this.camera.fov;
  }

  setQuality(partial: Partial<Quality>, user = true) {
    this.quality = { ...this.quality, ...partial };
    if (user) this.manualQuality = true;
    this.quality.scale = clamp(this.quality.scale, 0.5, 1);
    this.emit({ quality: this.quality });
    this.resize();
  }

  applyPreset(name: "cinematic" | "balanced" | "performance", user = true) {
    this.setQuality({ ...QUALITY_PRESETS[name] }, user);
  }

  getTime() {
    return this.poster ? 0 : Math.min(this.timeline, DURATION);
  }

  getDuration() {
    return DURATION;
  }

  isPlaying() {
    return this.playing;
  }

  isPoster() {
    return this.poster;
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  getAspect(): number {
    return this.camera.aspect;
  }

  getRenderSize(): { width: number; height: number } {
    return { width: this.state.renderWidth, height: this.state.renderHeight };
  }

  /** Lock the drawing buffer to an exact export size (e.g. 1080×1920). Null restores responsive sizing. */
  setFixedRenderSize(size: { width: number; height: number } | null) {
    this.fixedRenderSize = size ? { width: Math.max(2, Math.round(size.width)), height: Math.max(2, Math.round(size.height)) } : null;
    this.resize();
    this.emit({ aspect: this.state.aspect, renderWidth: this.state.renderWidth, renderHeight: this.state.renderHeight });
  }

  /** Hide every DOM overlay so the 9:16 stage is clean for screen capture. */
  setCaptureMode(on: boolean) {
    this.captureMode = on;
    this.emit({ captureMode: on });
  }

  /** Jump straight to the end card (used by the CI video render). */
  showEndCard() {
    this.poster = false;
    this.playing = false;
    this.freeLook = false;
    this.controls.enabled = false;
    this.trans.active = false;
    this.timeline = DURATION;
    this.ended = true;
    this.lastShotIndex = SHOTS.length - 1;
    this.emit({ poster: false, ended: true, freeLook: false, playing: false, shotIndex: SHOTS.length - 1 });
  }

  isCaptureMode(): boolean {
    return this.captureMode;
  }

  snapshotPNG(): string {
    return this.renderer.domElement.toDataURL("image/png");
  }

  /* ------------------------------------------------------------------ */
  /*  Frame                                                              */
  /* ------------------------------------------------------------------ */

  private loop(now: number) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame((t) => this.loop(t));
    const rawDt = Math.max(0.001, (now - this.lastFrame) / 1000);
    const dt = Math.min(0.05, rawDt);
    this.lastFrame = now;
    this.clock += dt;

    // adaptive quality once, only when not manually overridden
    if (!this.fpsChecked) {
      this.fpsAcc += Math.min(rawDt, 0.25); // unclamped: dt is capped at 0.05, so the 0.052 threshold could never trigger
      this.fpsFrames++;
      if (this.fpsFrames >= 80) {
        this.fpsChecked = true;
        const avg = this.fpsAcc / this.fpsFrames;
        if (avg > 0.052 && !this.manualQuality) {
          this.quality = { ...this.quality, ao: false, ssr: false, scale: Math.max(0.68, this.quality.scale * 0.82) };
          this.emit({ quality: this.quality });
          this.resize();
        }
      }
    }

    // ---- time ---------------------------------------------------------
    if (!this.poster && !this.freeLook && this.playing) {
      // advance by real elapsed time so the film stays in sync even on slow machines
      this.timeline += Math.min(rawDt, 0.25);
      if (this.timeline >= DURATION - 0.002) {
        this.timeline = DURATION;
        this.playing = false;
        this.ended = true;
        this.emit({ playing: false, ended: true });
      }
    }
    const renderTime = this.poster ? POSTER_TIME : this.ended ? DURATION - 0.001 : this.timeline;
    const { shot, local, index } = shotAt(renderTime);
    this.pushShotState(shot, index);
    this.activateShot(shot);
    const u = clamp(local / shot.duration, 0, 1);

    // ---- camera -------------------------------------------------------
    const pose = adaptPoseForAspect(evalShotCamera(shot, u), this.camera.aspect);
    let focusSource = pose.target.clone();
    let focusDist: number;
    if (this.freeLook) {
      this.controls.update();
      focusSource = this.controls.target.clone();
      this.focusTarget.copy(focusSource);
      focusDist = this.camera.position.distanceTo(focusSource) + (shot.dof.bias ?? 0);
    } else if (this.poster) {
      // living portrait: the hero frame breathes very slightly
      const cp = pose.pos.clone();
      cp.x += Math.sin(this.clock * 0.11) * 0.055;
      cp.y += Math.sin(this.clock * 0.17) * 0.018;
      this.camera.position.copy(cp);
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(pose.target);
      applyShake(this.camera, shot, this.clock, 0.3);
      this.focusTarget.copy(pose.target);
      focusDist = cp.distanceTo(pose.target) + (shot.dof.bias ?? 0);
    } else if (this.trans.active) {
      this.trans.t += dt;
      const a = smoother(clamp(this.trans.t / this.trans.dur));
      _m.lookAt(pose.pos, pose.target, UP);
      _q.setFromRotationMatrix(_m);
      this.camera.position.copy(this.trans.pos).lerp(pose.pos, a);
      this.camera.quaternion.copy(this.trans.quat).slerp(_q, a);
      this.camera.fov = this.trans.fov + (pose.fov - this.trans.fov) * a;
      this.camera.updateProjectionMatrix();
      this.focusTarget.copy(pose.target);
      focusDist = this.camera.position.distanceTo(pose.target) + (shot.dof.bias ?? 0);
      if (a >= 0.999) this.trans.active = false;
    } else {
      this.camera.position.copy(pose.pos);
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(pose.target);
      applyShake(this.camera, shot, local, 1);
      this.focusTarget.copy(pose.target);
      focusDist = pose.pos.distanceTo(pose.target) + (shot.dof.bias ?? 0);
    }

    // ---- camera-side fill, scaled so it reads the same at any distance --
    {
      const dEye = Math.max(0.2, this.camera.position.distanceTo(this.focusTarget));
      const closeUpNow = dEye < 1.25;
      this.eyeLight.position.copy(this.camera.position);
      this.eyeLight.position.y += 0.12;
      this.eyeLight.intensity = 0.75 * dEye * dEye * (closeUpNow ? 1.0 : 0.35);
      this.eyeLight.visible = !this.freeLook;
    }

    // ---- acting / props ----------------------------------------------
    this.director.update(renderTime, dt, this.clock, this.camera.position);
    this.cafe.update(this.clock);
    this.bedroom.update(this.clock);
    this.street.update(this.clock);

    // ---- post-processing parameters ----------------------------------
    const look = LOOKS[shot.look];
    const q = this.quality;
    this.gtaoPass.enabled = q.ao;
    this.ssrPass.enabled = q.ssr && shot.set === "cafe";
    if (this.ssrPass.enabled) {
      this.ssrPass.camera = this.camera;
    }
    this.bokehPass.enabled = q.dof;
    if (q.dof) {
      const uni = this.bokehPass.uniforms as unknown as Record<string, { value: number }>;
      uni.focus.value = Math.max(0.08, focusDist);
      uni.aperture.value = shot.dof.aperture;
      uni.maxblur.value = shot.dof.maxBlur;
      uni.aspect.value = this.camera.aspect;
    }
    this.afterPass.enabled = q.motionBlur && shot.motionBlur > 0.05;
    this.afterPass.damp = 0.22 + shot.motionBlur * 0.38;
    if (this.cutPending) {
      // a cut must never smear the previous shot into the new one
      if (this.afterPass.enabled) this.clearAfterimage();
      this.cutPending = false;
    }
    this.bloomPass.enabled = q.bloom;
    const closeUp = pose.pos.distanceTo(pose.target) < 1.15;
    this.bloomPass.strength = shot.bloom * 0.85 * (closeUp ? 0.22 : 1) * (shot.set === "cafe" ? 0.8 : 1);
    this.bloomPass.radius = look.bloomRadius;
    this.bloomPass.threshold = look.bloomThreshold;
    const gu = (this.gradePass.uniforms as unknown as Record<string, { value: number | Vector3 }>);
    gu.uTime.value = this.clock;
    gu.uSat.value = look.grade.sat;
    gu.uContrast.value = look.grade.contrast;
    (gu.uLift.value as Vector3).set(...look.grade.lift);
    (gu.uTint.value as Vector3).set(...look.grade.tint);
    gu.uVignette.value = look.grade.vignette;
    gu.uGrain.value = q.grain ? look.grade.grain : 0;

    this.composer.render(dt);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResizeBound);
    this.resizeObs.disconnect();
    this.controls.dispose();
    this.envRT.dispose();
    this.manual.dispose();
    try {
      this.composer.dispose();
    } catch {
      /* noop */
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) this.container.removeChild(this.renderer.domElement);
  }
}


