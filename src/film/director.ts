import {
  BoxGeometry,
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Scene,
  TorusGeometry,
  Vector3,
} from "three";
import type { Character } from "./character";
import { CAFE, type CafeSet } from "./cafe";
import { clamp, invLerp, lerp, smooth, stage, win } from "./core";
import type {
  Cup,
  Droplets,
  Eraser,
  Manual,
  Motes,
  Pencil,
  Puddles,
  Rain,
  Umbrella,
} from "./props";
import type { BedroomSet } from "./sets";
import type { StreetSet } from "./street";
import { LOOKS, shotAt, type ShotDef } from "./story";
import { stepEarlyShots } from "./choreo_early";
import { stepCafeShots } from "./choreo_cafe";

export interface DirectorDeps {
  scene: Scene;
  man: Character;
  woman: Character;
  manual: Manual;
  cup: Cup;
  droplets: Droplets;
  puddles: Puddles;
  pencil: Pencil;
  eraser: Eraser;
  umbrella: Umbrella;
  rain: Rain;
  motes: Motes;
  shirtStain: Mesh;
  shoeStains: [Mesh, Mesh];
  chairScarf: Group;
  bedroom: BedroomSet;
  street: StreetSet;
  cafe: CafeSet;
}

export type TorsoPose = [spineX: number, chestX: number, neckX: number, headX: number, headY: number, headZ: number];

/** Poster frame used behind the title card. */
export const POSTER_TIME = 34.0 + 2.3; // shot 8: a woman in a yellow scarf

export class Director {
  d: DirectorDeps;
  bag = new Group();
  currentShotId = -1;
  snap = true;

  constructor(deps: DirectorDeps) {
    this.d = deps;
    this.buildBag();
  }

  get man(): Character {
    return this.d.man;
  }

  get woman(): Character {
    return this.d.woman;
  }

  private buildBag() {
    const canvas = new MeshStandardMaterial({ color: "#d9c6a5", roughness: 0.94 });
    const leather = new MeshStandardMaterial({ color: "#6f4a30", roughness: 0.6, metalness: 0.05 });
    const body = new Mesh(new BoxGeometry(0.3, 0.32, 0.13), canvas);
    body.position.y = 0.17;
    body.castShadow = true;
    body.receiveShadow = true;
    this.bag.add(body);
    const flap = new Mesh(new BoxGeometry(0.31, 0.09, 0.14), leather);
    flap.position.y = 0.3;
    flap.castShadow = true;
    this.bag.add(flap);
    for (const s of [1, -1]) {
      const handle = new Mesh(new TorusGeometry(0.105, 0.011, 8, 22, Math.PI), leather);
      handle.position.set(0, 0.35, s * 0.032);
      handle.castShadow = true;
      this.bag.add(handle);
      const anchor = new Mesh(new CapsuleGeometry(0.015, 0.05, 4, 8), leather);
      anchor.position.set(s * 0.09, 0.345, 0);
      this.bag.add(anchor);
    }
    this.bag.visible = false;
    this.bag.name = "tote-bag";
    this.d.scene.add(this.bag);
  }

  /** Full reset of every story prop and character at a cut. */
  private hideEverything() {
    const d = this.d;
    this.man.root.visible = false;
    this.woman.root.visible = false;
    d.manual.root.visible = false;
    d.manual.setFlip(0, null);
    d.manual.setFlip(1, null);
    d.cup.root.visible = false;
    d.cup.coffee.visible = true;
    d.cup.root.rotation.set(0, 0, 0);
    d.umbrella.root.visible = false;
    d.pencil.root.visible = false;
    d.eraser.root.visible = false;
    this.bag.visible = false;
    d.droplets.hideAll();
    d.puddles.hideAll();
    d.rain.mesh.visible = false;
    d.chairScarf.visible = false;
    const shirtMat = d.shirtStain.material as MeshStandardMaterial;
    shirtMat.opacity = 0;
    d.shirtStain.visible = false;
    for (const s of d.shoeStains) {
      (s.material as MeshStandardMaterial).opacity = 0;
      s.visible = false;
    }
    d.bedroom.socks.visible = false;
    d.bedroom.socks.children.forEach((c) => {
      c.position.set(c === d.bedroom.socks.children[0] ? -1.63 : -1.07, 0.605, -0.14);
    });
    d.woman.setScarf(true);
    d.cafe.setDoor(0, 0);
    d.street.setLift(0, 0, 0, 1);
  }

  private configureAtmosphere(shot: ShotDef) {
    const d = this.d;
    const B = stage.bed;
    const S = stage.street;
    const R = stage.streetRain;
    const C = stage.cafe;
    if (shot.set === "bedroom") {
      if (shot.look === "bedNight") {
        d.motes.configure(new Vector3(B - 0.7, 1.35, -0.55), new Vector3(5.6, 2.4, 3.6), "#ffd49a", 0.6, 95, 0.03);
      } else {
        d.motes.configure(new Vector3(B + 0.3, 1.5, 0.2), new Vector3(5.5, 2.3, 4.0), "#ffe6c2", 0.4, 70, 0.026);
      }
    } else if (shot.set === "street") {
      if (shot.look === "streetDay") {
        d.motes.configure(new Vector3(S + 0.2, 1.8, 0.2), new Vector3(7.5, 3.4, 6.8), "#fff0da", 0.22, 55, 0.025);
      } else {
        d.motes.configure(new Vector3(R + 0.4, 1.8, 0.8), new Vector3(9.0, 4.0, 7.5), "#dbe8f3", 0.3, 85, 0.022);
      }
    } else {
      d.motes.configure(new Vector3(C + 0.35, 1.65, 0.2), new Vector3(5.6, 2.2, 4.2), "#ffdeac", 0.5, 120, 0.022);
    }
    const look = LOOKS[shot.look];
    void look;
  }

  enterShot(shot: ShotDef) {
    this.hideEverything();
    this.configureAtmosphere(shot);
    this.currentShotId = shot.id;
    this.snap = true;
  }

  update(filmTime: number, dt: number, clock: number, cameraPos: Vector3) {
    const { shot, local } = shotAt(filmTime);
    if (shot.id !== this.currentShotId) this.enterShot(shot);
    if (shot.set === "cafe") stepCafeShots(this, local, dt, clock);
    else stepEarlyShots(this, local, dt, clock);

    if (this.snap) {
      if (this.man.root.visible) this.man.face.snap();
      if (this.woman.root.visible) this.woman.face.snap();
      this.snap = false;
    }
    if (this.man.root.visible) this.man.endFrame(dt, clock, cameraPos);
    if (this.woman.root.visible) this.woman.endFrame(dt, clock, cameraPos);
    this.d.manual.tick();
    this.d.motes.update(clock);
    this.d.rain.update(clock);
  }

  /* ------------------------------------------------------------------ */
  /*  Shared pose helpers used by the choreography modules               */
  /* ------------------------------------------------------------------ */

  /** Seated character: hips drop, both feet planted on the floor ahead, torso pose. */
  seated(char: Character, x: number, z: number, yaw: number, dropY: number, clip: string | null, clipTime: number, torso: TorsoPose) {
    char.root.visible = true;
    char.root.position.set(x, 0, z);
    char.root.rotation.set(0, yaw, 0);
    char.beginFrame(clip, clipTime);
    char.dropHips(0, dropY, 0);
    char.solveLeg("L", new Vector3(0.105, 0.055, 0.37), 1);
    char.solveLeg("R", new Vector3(-0.105, 0.055, 0.37), 1);
    char.rot("Spine", torso[0], 0, 0);
    char.rot("Chest", torso[1], 0, 0);
    char.rot("Neck", torso[2], 0, 0);
    char.rot("Head", torso[3], torso[4], torso[5]);
  }

  /** Standing character placed on a point with an optional idle/walk layer already applied. */
  standing(char: Character, x: number, z: number, yaw: number, clip: string | null, clipTime: number) {
    char.root.visible = true;
    char.root.position.set(x, 0, z);
    char.root.rotation.set(0, yaw, 0);
    char.beginFrame(clip, clipTime);
  }

  /** Put the open manual flat on the café table and show a spread. */
  tableSpread(spread: Parameters<Manual["setSpread"]>[0], extra: Parameters<Manual["setSpread"]>[1] = {}) {
    const m = this.d.manual;
    m.root.visible = true;
    m.showOpen();
    m.setSpread(spread, extra);
    m.root.position.set(CAFE.x + CAFE.manual[0], CAFE.manualY, CAFE.manual[1]);
    m.root.rotation.set(0, 0.02, 0);
    m.root.updateMatrixWorld(true);
  }

  cupOnTable(x = CAFE.cup[0], z = CAFE.cup[1], y = CAFE.tableTop) {
    const c = this.d.cup;
    c.root.visible = true;
    c.root.position.set(CAFE.x + x, y, z);
    c.root.rotation.set(0, 0, 0);
    c.coffee.visible = true;
    c.root.updateMatrixWorld(true);
  }

  /** common man-in-café seated setup, returns positions for arm targets */
  cafeManSeated(clip: string | null, clipTime: number, torso: TorsoPose, dropY = -0.33) {
    this.seated(this.man, CAFE.x + CAFE.manSeat[0], CAFE.manSeat[1], Math.PI / 2, dropY, clip, clipTime, torso);
  }

  cafeWomanSeated(clip: string | null, clipTime: number, torso: TorsoPose, dropY = -0.3) {
    this.woman.root.visible = true;
    this.woman.setScarf(true);
    this.seated(this.woman, CAFE.x + CAFE.womanSeat[0], CAFE.womanSeat[1], -Math.PI / 2, dropY, clip, clipTime, torso);
  }

  showBag(x: number, z: number, y = 0.004, yaw = 0.35) {
    this.bag.visible = true;
    this.bag.position.set(x, y, z);
    this.bag.rotation.set(0, yaw, 0);
    this.bag.updateMatrixWorld(true);
  }

  carryBag(hand: Vector3) {
    this.bag.visible = true;
    this.bag.position.set(hand.x, hand.y - 0.45, hand.z);
    this.bag.rotation.set(0.12, 0, 0.08);
  }

  setStain(mesh: Mesh, opacity: number) {
    const mat = mesh.material as MeshStandardMaterial;
    mat.opacity = opacity;
    mesh.visible = opacity > 0.012;
  }

  setSockPositions(a: Vector3, b: Vector3) {
    const socks = this.d.bedroom.socks;
    socks.visible = true;
    socks.children[0].position.copy(a);
    socks.children[1].position.copy(b);
  }
}

export const smoothWin = (t: number, a: number, b: number) => smooth(invLerp(a, b, t));
export const E = { clamp, lerp, smooth, win };
export type { Vector3 };
