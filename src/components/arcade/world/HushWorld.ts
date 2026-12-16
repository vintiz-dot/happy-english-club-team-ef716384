/**
 * Hushbreakers' world: the city of Echo, drawn live with three.js (owner, 11 Dec 2026: "thrill and adventure and
 * graphics like gta 6", read as premium and cinematic, in a world of the app's own).
 *
 * One class, driven by the screen (CrewRun.tsx) with a handful of calls: ride to the next gate, show the voice,
 * smash or hold the gate, drop the crates, fight the Hush, stand on the podium. It knows nothing of questions or
 * scores; crewRun.ts decides those and this only shows them.
 *
 * How it stays fast on a classroom laptop (NOT yet measured on one; `stats()` is there to measure it):
 *   - the street is seven chunks that are moved from behind the riders to the far end, never rebuilt; the riders
 *     stay at the origin and the city slides past them;
 *   - each chunk's towers are merged into six meshes (three wall styles, the dark parts, the neon, the lamps), so
 *     a whole chunk is about a dozen draw calls;
 *   - no shadow maps: a soft dot under each rider and bot;
 *   - three quality tiers (bloom + 4x anti-aliasing, bloom, plain) picked from the frame time in the first seconds
 *     and stepped down, never up, if the laptop falls behind.
 *
 * Everything drawn is made here or is public-domain art (public/arcade/CREDITS.txt).
 */
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { addUniform } from "./uniform";
import { lookOf, type Look } from "@/lib/arcade/looks";
import {
  GRADE_SHADER, SIGN_WORDS, crackTexture, dotTexture, hush, hushGlow, makeFrontier, membraneTexture, roadTextures, seeded, signTexture,
  skyMaterial, windowTextures, type Frontier,
} from "./materials";

export type Quality = "high" | "medium" | "low";
export type Shot = "ride" | "gate" | "crate" | "boss" | "podium" | "dash";

export interface WorldOptions {
  /** one colour per crew, in crew order */
  crews: string[];
  /** fix the quality (the tests and the pictures do); otherwise it is measured */
  quality?: Quality;
  /** where the models are served from */
  assets?: string;
  /** less shaking and rushing, for a class or a child that needs it */
  calm?: boolean;
  /** which look of the city (looks.ts); the first when missing */
  look?: string;
}

export interface WorldStats { fps: number; calls: number; triangles: number; quality: Quality; ready: boolean }

const ROAD_W = 22;
const CH = 64;
const CHUNKS = 7;
const GATE_STOP = -46;
const GATE_START = -170;
const GATE_W = ROAD_W + 5;
const GATE_H = 11.5;
const CHARS = ["Rogue", "Mage", "Knight", "Barbarian"];
const SLOTS: [number, number, number][] = [[-2.6, 0, 0], [4.6, 0, -14], [-7.4, 0, -21], [7.2, 0, -27]];
const CRATE_X = [-6.4, 0, 6.4];
const SUN = new THREE.Vector3(0, 0.24, -1).normalize();

const CAM: Record<Shot, { pos: [number, number, number]; look: [number, number, number]; shift: number; fov: number }> = {
  ride: { pos: [-1.3, 3.9, 11.6], look: [-0.8, 2.6, -32], shift: 0.1, fov: 41 },
  gate: { pos: [-1.3, 3.8, 11.0], look: [-0.8, 2.45, -32], shift: 0.28, fov: 38 },
  crate: { pos: [0.4, 3.3, 13.2], look: [0.2, 4.1, -9], shift: 0, fov: 38 },
  boss: { pos: [-1.6, 2.7, 11.8], look: [-0.5, 13.5, -40], shift: 0.28, fov: 46 },
  podium: { pos: [0, 3.3, 10.5], look: [0, 2.7, -6], shift: 0, fov: 38 },
  // the runner: behind and above the rider, the three lanes laid out ahead
  dash: { pos: [0, 7.4, 13.6], look: [0, 1.2, -22], shift: 0, fov: 47 },
};

/** Where the camera stands for a mode's own stage (see `HushWorld.stage`). */
export interface StageCam {
  pos: [number, number, number]; look: [number, number, number]; fov: number;
  /** where the rider whose turn it is waits, on the road (x, z); the other riders hang back out of the picture */
  rider?: [number, number];
  /** another place to stand when the screen is taller than it is wide */
  tall?: { pos: [number, number, number]; look: [number, number, number]; fov: number };
}

/** The runner's three lanes across the road, and what one dash lays on them (laneDash.ts makes the course). */
export const LANE_X = [-5.6, 0, 5.6];
export interface DashRow { at: number; cells: ("spark" | "block" | null)[] }
export interface DashHooks {
  /** a spark was picked up; `n` so far */
  spark?: (n: number) => void;
  /** the rider ran into a block */
  bump?: () => void;
  /** the dash is over, with the sparks picked up */
  done: (sparks: number) => void;
}
interface DashItem { mesh: THREE.Mesh; kind: "spark" | "block"; lane: number; live: boolean; gone: number }

interface RiderRig {
  group: THREE.Group;
  board: THREE.Group;
  body: THREE.Object3D | null;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  now: string;
  colour: THREE.Color;
  slot: number;
  target: THREE.Vector3;
  phase: number;
  lift: number;
}

interface Bot { obj: THREE.Object3D; mixer: THREE.AnimationMixer; idle: THREE.AnimationAction; party: THREE.AnimationAction; awake: boolean; z: number; x: number; shadow: THREE.Mesh }

interface GateRig { group: THREE.Group; skin: THREE.Mesh; cracks: THREE.Mesh; lights: THREE.MeshBasicMaterial; z: number; live: boolean; broken: boolean; fade: number }

interface CrateRig { group: THREE.Group; lid: THREE.Mesh; beam: THREE.Mesh; light: THREE.PointLight; edge: THREE.MeshBasicMaterial; state: "hidden" | "drop" | "idle" | "open" | "sink"; t: number; y: number }

const ease = (cur: number, to: number, rate: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

export class HushWorld {
  readonly ready: Promise<void>;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 1500);
  private composer: EffectComposer | null = null;
  private grade: ShaderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private frontier: Frontier = makeFrontier();
  private lastAt = 0;
  private raf = 0;
  private disposed = false;
  private paused = false;
  private quality: Quality;
  private fixedQuality: boolean;
  private calm: boolean;
  private look: Look;
  private w = 2;
  private h = 2;
  private sideHud = true;

  private chunks: THREE.Group[] = [];
  private riders: RiderRig[] = [];
  private bots: Bot[] = [];
  private gates: GateRig[] = [];
  private gateIx = 0;
  private crateRigs: CrateRig[] = [];
  private gems: THREE.Mesh[] = [];
  private rings: { mesh: THREE.Mesh; t: number; live: boolean; toBoss: boolean }[] = [];
  private shards!: THREE.InstancedMesh;
  private shardV: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; s: number }[] = [];
  private shardLife = 0;
  private sparks!: THREE.Points;
  private sparkV!: Float32Array;
  private sparkLife = 0;
  private motes!: THREE.Points;
  private sky!: THREE.ShaderMaterial;
  private hushGroup = new THREE.Group();
  private hushCore!: THREE.ShaderMaterial;
  private hushRings: THREE.Group[] = [];
  private hushFar = SUN.clone().multiplyScalar(640);
  private hushNear = new THREE.Vector3(0, 112, -385);
  private heroLight = new THREE.PointLight(0xfff1dc, 60, 26, 1.6);
  private hitLight = new THREE.PointLight(0xffc680, 0, 60, 1.5);

  private dashItems: DashItem[] = [];
  private dashOn = false;
  private dashT = 0;
  private dashLen = 0;
  private dashLane = 1;
  private dashGot = 0;
  private dashSlow = 0;
  private dashHooks: DashHooks | null = null;

  private stageCam: StageCam | null = null;
  private stageTick: ((dt: number) => void) | null = null;
  private stageGroup = new THREE.Group();

  private speed = 0;
  private mode: "idle" | "approach" | "stopped" | "burst" | "cruise" | "dash" | "stage" = "idle";
  private modeT = 0;
  private onArrive: (() => void) | null = null;
  private active = 0;
  private shot: Shot = "ride";
  private camPos = new THREE.Vector3(...CAM.ride.pos);
  private camLook = new THREE.Vector3(...CAM.ride.look);
  private camShift = CAM.ride.shift;
  private camFov = CAM.ride.fov;
  private shake = 0;
  private kick = 0;
  private flash = 0;
  private rTarget = 47;
  private dawn = 0;
  private dawnTarget = 0;
  private voiceLevel = 0;
  private ringClock = 0;
  private chargeNow = 0;
  private chargeTarget = 0;
  private bossOn = false;
  private bossK = 0;
  private bossDown = false;
  private bossHurt = 0;
  private fireworks = 0;
  private party = false;
  private podiumOn = false;
  private t = 0;

  private frames = 0;
  private frameMs = 16;
  private sinceCheck = 0;
  private elapsed = 0;
  private fps = 60;
  private loaded = false;
  private dot = dotTexture();
  private observer: ResizeObserver | null = null;

  constructor(private canvas: HTMLCanvasElement, private opts: WorldOptions) {
    this.quality = opts.quality ?? "medium";
    this.fixedQuality = !!opts.quality;
    this.calm = !!opts.calm;
    this.look = lookOf(opts.look);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.82;
    this.renderer.info.autoReset = false; // counted over the whole frame, all passes, for stats()
    this.scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(...this.look.night.fog, THREE.SRGBColorSpace), 0.0052);
    this.build();
    this.ready = this.load().then(() => { this.loaded = true; });
    this.resize();
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(canvas);
    }
    this.raf = requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ what the screen asks for

  /** The crew whose turn it is rides at the front, and the colour wave takes its colour. */
  setActive(crew: number) {
    if (crew < 0 || crew >= this.riders.length) return;
    this.active = crew;
    let next = 1;
    this.riders.forEach((r, i) => { r.slot = i === crew ? 0 : next++; r.target.set(...SLOTS[r.slot]); });
    this.frontier.rim.value.copy(this.riders[crew].colour).multiplyScalar(0.9).lerp(new THREE.Color(1, 0.8, 0.45), 0.35);
  }

  /** Ride to the next gate (or, in the fight, up to the Hush). `arrived` is called when the riders stop. */
  ride(arrived: () => void, boss = false) {
    this.onArrive = arrived;
    this.setCrates(false);
    this.chargeNow = this.chargeTarget = 0;
    if (boss) {
      this.bossOn = true;
      this.shot = "boss";
      this.mode = "approach";
      this.modeT = 0;
      this.rTarget = 70;
      for (const g of this.gates) if (g.live && !g.broken) g.fade = 1;
      return;
    }
    this.shot = "ride";
    const old = this.gates[this.gateIx];
    if (old.live && !old.broken) old.fade = 1; // a gate that held lets the riders through, and stays silent
    this.gateIx = 1 - this.gateIx;
    const g = this.gates[this.gateIx];
    g.z = GATE_START; g.live = true; g.broken = false; g.fade = 0;
    g.group.visible = true; g.skin.visible = true; g.cracks.visible = true; g.group.scale.set(1, 1, 1);
    (g.skin.material as THREE.MeshBasicMaterial).opacity = 1;
    this.layGems();
    this.mode = "approach";
    this.modeT = 0;
  }

  /** The gate is reached and the question is open. */
  atGate() { this.shot = this.bossOn ? "boss" : "gate"; }

  /** How loud the voice is right now, 0-1: rings of sound fly from the rider. */
  voice(level: number) { this.voiceLevel = Math.max(0, Math.min(1, level)); }

  /** How much of the answer is in, 0-1: cracks spread across the gate. */
  charge(p: number) { this.chargeTarget = Math.max(0, Math.min(1, p)); }

  /** One burst of rings (a tap, a tile placed, a key typed). */
  pulse() { this.spawnRing(); }

  /** Right: the gate shatters, colour floods down the street and the riders burst through. */
  smash() {
    const g = this.gates[this.gateIx];
    g.broken = true; g.skin.visible = false; g.cracks.visible = false;
    this.burstShards(g.z);
    this.burstSparks(new THREE.Vector3(-1, 5, g.z + 2), 0xffe1a0, 1);
    this.flash = this.calm ? 0.25 : 0.55;
    this.shake = this.calm ? 0 : 0.5;
    this.kick = this.calm ? 2 : 9;
    this.rTarget = 420;
    this.hitLight.intensity = 320;
    this.hitLight.position.set(-1, 5, g.z + 3);
    this.mode = "burst"; this.modeT = 0;
    this.shot = "ride";
    this.play(this.active, "Cheer");
    this.voiceLevel = 0;
  }

  /** Not yet: the gate flares and holds. */
  hold() {
    const g = this.gates[this.gateIx];
    g.lights.color.setRGB(3.2, 0.5, 1.4);
    this.hurtFlash = 1;
    this.shake = this.calm ? 0 : 0.18;
    this.chargeTarget = 0;
    this.play(this.active, "Hit_A");
  }
  private hurtFlash = 0;

  /** Three crates drop in (true) or go (false). */
  setCrates(on: boolean) {
    if (on) { this.shot = "crate"; this.mode = "cruise"; }
    this.crateRigs.forEach((c, i) => {
      if (on) { c.state = "drop"; c.t = -i * 0.12; c.group.visible = true; c.lid.position.set(0, 1.02, 0); c.lid.rotation.set(0, 0, 0); c.beam.visible = false; c.light.intensity = 10; c.group.position.set(CRATE_X[i], 16, -9 + (i === 1 ? -1 : 0)); c.group.scale.setScalar(1.45); }
      else if (c.state !== "hidden") { c.state = "sink"; c.t = 0; }
    });
  }

  /** The crew's pick opens in a beam of light; the other two sink away. `good` false = a crate that takes. */
  openCrate(i: number, good = true) {
    this.crateRigs.forEach((c, k) => {
      if (k === i) {
        c.state = "open"; c.t = 0; c.beam.visible = true;
        (c.beam.material as THREE.ShaderMaterial).uniforms.c.value.set(good ? 0xffd166 : 0xb46bff);
        c.light.color.set(good ? 0xffd166 : 0xb46bff); c.light.intensity = 60;
        this.burstSparks(new THREE.Vector3(CRATE_X[k], 5.5, -9), good ? 0xffe9a8 : 0xc79bff, 0.7);
      } else { c.state = "sink"; c.t = 0; }
    });
    if (good) this.play(this.active, "Cheer"); else this.play(this.active, "Hit_A");
  }

  /** A hit on the Hush: it flares, a ring of its slabs breaks away. `left` of `max` strength remains. */
  bossHit(left: number, max: number) {
    this.bossHurt = 1;
    this.flash = this.calm ? 0.2 : 0.45;
    this.shake = this.calm ? 0 : 0.6;
    this.kick = this.calm ? 1 : 5;
    const gone = 1 - left / Math.max(1, max);
    this.hushRings.forEach((ring) => ring.children.forEach((s, i) => { s.visible = (i * 0.618) % 1 > gone * 0.85; }));
    this.burstSparks(new THREE.Vector3(0, 24, -70), 0xffc680, 1.6);
    this.play(this.active, "Cheer");
    this.voiceLevel = 0;
    this.chargeTarget = 0;
  }

  /** A miss in the fight: the Hush rumbles. */
  bossMiss() { this.shake = this.calm ? 0 : 0.25; this.play(this.active, "Hit_A"); }

  /** The Hush falls: dawn breaks and the whole city is in colour. */
  bossBreak() {
    this.bossDown = true;
    this.flash = this.calm ? 0.4 : 0.95;
    this.shake = this.calm ? 0 : 0.9;
    this.rTarget = 6000;
    this.dawnTarget = 1;
    this.fireworks = 6;
    this.party = true;
    this.riders.forEach((_, i) => this.play(i, "Cheer", true));
  }

  // ------------------------------------------------------------------ the runner (Lane Dash)

  /**
   * A dash down the three lanes: the active rider runs alone, sparks and blocks come at them, `steer` changes
   * lane. It lasts `seconds` whatever happens (a bump slows the street for a moment and takes nothing), then
   * `hooks.done` is called with the sparks picked up.
   */
  dash(course: { seconds: number; rows: DashRow[] }, hooks: DashHooks) {
    if (!this.dashItems.length) this.buildDash();
    const pace = this.calm ? 32 : 44;
    for (const it of this.dashItems) { it.live = false; it.mesh.visible = false; }
    for (const row of course.rows) {
      row.cells.forEach((cell, lane) => {
        if (!cell) return;
        const it = this.dashItems.find((x) => !x.live && x.kind === cell);
        if (!it) return;
        it.live = true; it.lane = lane; it.gone = 0;
        it.mesh.visible = true;
        it.mesh.scale.setScalar(1);
        it.mesh.position.set(LANE_X[lane], cell === "spark" ? 1.9 : 2.0, -row.at * pace);
      });
    }
    this.gems.forEach((m) => { m.visible = false; });
    this.dashOn = true; this.dashT = 0; this.dashLen = course.seconds; this.dashLane = 1; this.dashGot = 0; this.dashSlow = 0;
    this.dashHooks = hooks;
    this.mode = "dash"; this.modeT = 0;
    this.shot = "dash";
    this.riders.forEach((r, i) => { r.group.visible = i === this.active; });
    this.riders[this.active]?.target.set(LANE_X[1], 0, 0);
  }

  /** One lane left (-1) or right (1). */
  steer(dir: -1 | 1) { if (this.dashOn) this.dashLane = Math.max(0, Math.min(2, this.dashLane + dir)); }
  /** Straight to a lane: 0 left, 1 middle, 2 right (a tap on that part of the screen). */
  steerTo(lane: number) { if (this.dashOn) this.dashLane = Math.max(0, Math.min(2, Math.round(lane))); }
  /** Where the dash is, for the screen and the tests. */
  dashState() { return { on: this.dashOn, lane: this.dashLane, got: this.dashGot, left: Math.max(0, this.dashLen - this.dashT), items: this.dashItems.filter((x) => x.live).map((x) => ({ kind: x.kind, lane: x.lane, z: Math.round(x.mesh.position.z * 10) / 10 })) }; }

  /**
   * A mode's own stage on the street (the launcher's fort): the street holds still, the camera goes to `cam`, and
   * `tick` runs on every step of the world, paused when the world is. Build into the group this returns; it is in
   * the scene's own metres, x across the road, y up, z towards the camera. `endStage` empties it.
   */
  stage(cam: StageCam, tick: (dt: number) => void): THREE.Group {
    if (this.dashOn) this.endDash();
    if (!this.stageGroup.parent) this.scene.add(this.stageGroup);
    this.stageCam = cam; this.stageTick = tick;
    this.gems.forEach((m) => { m.visible = false; });
    this.riders.forEach((r, i) => {
      if (i === this.active && cam.rider) r.target.set(cam.rider[0], 0, cam.rider[1]);
      else r.target.set(SLOTS[r.slot][0] * 0.6 + 6, 0, 16 + r.slot * 3);
    });
    // the street's robots keep out of the camera's side of the road
    for (const b of this.bots) b.obj.visible = b.shadow.visible = b.x < 0 === cam.pos[0] < 0;
    this.mode = "stage"; this.modeT = 0;
    return this.stageGroup;
  }
  /** The stage is over: the group is emptied (its owner disposes what it made) and the riders ride on. */
  endStage() {
    if (!this.stageCam) return;
    this.stageCam = null; this.stageTick = null;
    this.stageGroup.clear();
    for (const b of this.bots) b.obj.visible = b.shadow.visible = true;
    this.setActive(this.active);
    this.mode = "cruise"; this.modeT = 0;
    this.shot = "ride";
  }
  /** A burst of sparks anywhere in the scene, with a little light and shake (`power` 0 to 1). */
  burst(at: THREE.Vector3, colour: number, power: number) {
    this.burstSparks(at, colour, Math.max(0.2, power));
    this.hitLight.intensity = 260 * power;
    this.hitLight.position.copy(at).add(new THREE.Vector3(2, 2, 2));
    this.shake = Math.max(this.shake, this.calm ? 0 : 0.35 * power);
  }

  private endDash() {
    const hooks = this.dashHooks;
    this.dashOn = false; this.dashHooks = null;
    for (const it of this.dashItems) { it.live = false; it.mesh.visible = false; }
    this.riders.forEach((r) => { r.group.visible = true; });
    this.setActive(this.active);
    this.mode = "cruise"; this.modeT = 0;
    this.shot = "ride";
    hooks?.done(this.dashGot);
  }

  private buildDash() {
    const sparkG = new THREE.OctahedronGeometry(0.9, 0);
    const blockG = new THREE.OctahedronGeometry(2.0, 0);
    for (let i = 0; i < 26; i++) {
      const c = [0x7df3ff, 0xffd166, 0xff7ad9][i % 3];
      const mesh = new THREE.Mesh(sparkG, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.1, metalness: 0.2 }));
      mesh.scale.y = 1.35; mesh.visible = false; this.scene.add(mesh);
      this.dashItems.push({ mesh, kind: "spark", lane: 1, live: false, gone: 0 });
    }
    // a block is a lump of the Hush: dark, with a cold violet edge, never the colour of a spark
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(blockG, new THREE.MeshStandardMaterial({ color: 0x120b26, emissive: 0x7a2cff, emissiveIntensity: 1.0, roughness: 0.25, metalness: 0.7, flatShading: true }));
      mesh.visible = false; this.scene.add(mesh);
      this.dashItems.push({ mesh, kind: "block", lane: 1, live: false, gone: 0 });
    }
  }

  /** The crews line up, first place highest. `order` is crew indexes from first to last. */
  podium(order: number[]) {
    this.endStage();
    if (this.dashOn) { this.dashHooks = null; this.endDash(); }
    this.podiumOn = true;
    this.shot = "podium";
    this.mode = "idle";
    this.party = true;
    this.rTarget = 6000;
    this.dawnTarget = 1;
    this.fireworks = Math.max(this.fireworks, 4);
    for (const g of this.gates) { g.live = false; g.group.visible = false; }
    this.setCrates(false);
    const n = order.length;
    order.forEach((crew, place) => {
      const r = this.riders[crew];
      if (!r) return;
      r.target.set((place - (n - 1) / 2) * 4.4, 0, -6); // left to right in the order of the cards under them
      r.lift = Math.max(0, 1.5 - place * 0.5);
      this.play(crew, place === 0 ? "Cheer" : "Idle", true);
    });
  }

  /** The HUD panel sits at the side (wide screens) or underneath (narrow ones): the scene moves out from under it. */
  setSideHud(side: boolean) { this.sideHud = side; }
  setPaused(p: boolean) { this.paused = p; if (!p) this.lastAt = 0; }
  setCalm(calm: boolean) { this.calm = calm; }

  stats(): WorldStats {
    const i = this.renderer.info.render;
    return { fps: Math.round(this.fps), calls: i.calls, triangles: i.triangles, quality: this.quality, ready: this.loaded };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer?.disconnect();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        for (const v of Object.values(mat as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.dot.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }

  // ------------------------------------------------------------------ building the world

  private build() {
    const f = this.frontier;
    const R = seeded(7);

    // sky and the light it gives
    this.sky = skyMaterial(SUN, this.look);
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), this.sky));
    {
      const pm = new THREE.PMREMGenerator(this.renderer);
      const es = new THREE.Scene();
      es.background = new THREE.Color(0x1a1836);
      const add = (col: THREE.Color, x: number, y: number, z: number, s: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 8), new THREE.MeshBasicMaterial({ color: col })); m.position.set(x, y, z); es.add(m); };
      add(new THREE.Color(4, 2.3, 1.3), 0, 12, -60, 14);
      add(new THREE.Color(0.2, 1.6, 2.4), -50, 10, 10, 16);
      add(new THREE.Color(2.4, 0.5, 1.6), 50, 14, 20, 16);
      add(new THREE.Color(0.5, 0.5, 0.9), 0, 70, 0, 30);
      this.scene.environment = pm.fromScene(es, 0.04).texture;
      this.scene.environmentIntensity = 0.55;
      es.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); (m.material as THREE.Material | undefined)?.dispose?.(); });
      pm.dispose();
    }
    this.scene.add(new THREE.HemisphereLight(this.look.light, 0x241c3a, 0.9));
    const back = new THREE.DirectionalLight(0xffc49a, 1.0); back.position.set(-6, 26, -60); this.scene.add(back);
    const key = new THREE.DirectionalLight(0xffe9d6, 2.2); key.position.set(12, 13, 20); this.scene.add(key);
    this.heroLight.position.set(1.5, 5.5, 6); this.scene.add(this.heroLight);
    this.scene.add(this.hitLight);

    // shared materials
    const road = roadTextures(R.rnd);
    road.map.repeat.set(1, CH / 16); road.emissiveMap.repeat.set(1, CH / 16);
    const roadM = hush(new THREE.MeshStandardMaterial({ ...road, color: new THREE.Color(...this.look.road), emissive: this.look.windows, emissiveIntensity: 1.1, roughness: 0.74, metalness: 0.04 }), f); // matt: a shiny road throws the low light back as a white glare behind the rider
    const paveM = hush(new THREE.MeshStandardMaterial({ color: this.look.pavement, roughness: 0.85 }), f);
    const wallM = [0, 1, 2].map((s) => hush(new THREE.MeshStandardMaterial({ ...windowTextures(s, R.rnd), vertexColors: true, emissive: this.look.windows, emissiveIntensity: 0.95, roughness: 0.55, metalness: 0.1 }), f));
    const solidM = hush(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), f);
    const neonM = hushGlow(new THREE.MeshBasicMaterial({ vertexColors: true }), f);
    const signM = SIGN_WORDS.map((w, i) => hush(new THREE.MeshStandardMaterial({ color: 0x0b0b18, emissiveMap: signTexture(w, this.look.neon[i % this.look.neon.length]), emissive: 0xffffff, emissiveIntensity: 2.3, roughness: 0.4 }), f));
    const roadG = new THREE.PlaneGeometry(ROAD_W, CH); roadG.rotateX(-Math.PI / 2); roadG.translate(0, 0, -CH / 2);
    const paveG = new THREE.PlaneGeometry(520, CH); paveG.rotateX(-Math.PI / 2); paveG.translate(0, -0.05, -CH / 2);

    for (let i = 0; i < CHUNKS; i++) {
      const g = new THREE.Group();
      g.position.z = CH - i * CH;
      g.add(new THREE.Mesh(roadG, roadM), new THREE.Mesh(paveG, paveM));
      this.buildChunk(g, seeded(101 + i * 37), wallM, solidM, neonM, signM);
      this.scene.add(g);
      this.chunks.push(g);
    }

    this.buildHush();
    this.gates = [this.buildGate(seeded(5)), this.buildGate(seeded(9))];
    this.buildCrates();
    this.buildFx();

    // riders: a board and a trail each; the bodies arrive when their files do
    this.opts.crews.slice(0, 4).forEach((hex, i) => {
      const colour = new THREE.Color(hex);
      const group = new THREE.Group();
      const board = this.buildBoard(colour);
      board.position.y = 0.62; group.add(board);
      const trail = this.buildTrail(colour, 9, 1.5); trail.position.set(0, 0.5, 1.2); group.add(trail);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.6), new THREE.MeshBasicMaterial({ map: this.dot, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; group.add(shadow);
      group.position.set(...SLOTS[i]);
      this.scene.add(group);
      this.riders.push({ group, board, body: null, mixer: null, actions: {}, now: "", colour, slot: i, target: new THREE.Vector3(...SLOTS[i]), phase: i * 1.7, lift: 0 });
    });
    this.setActive(0);
  }

  private buildChunk(g: THREE.Group, R: ReturnType<typeof seeded>, wallM: THREE.Material[], solidM: THREE.Material, neonM: THREE.Material, signM: THREE.Material[]) {
    const walls: THREE.BufferGeometry[][] = [[], [], []];
    const solid: THREE.BufferGeometry[] = [];
    const neon: THREE.BufferGeometry[] = [];
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, col: THREE.Color, u = 1, v = 1) => {
      const b = new THREE.BoxGeometry(w, h, d);
      b.translate(x, y + h / 2, z);
      const uv = b.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
      const c = new Float32Array(uv.count * 3);
      for (let i = 0; i < uv.count; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      b.setAttribute("color", new THREE.BufferAttribute(c, 3));
      return b;
    };
    const tower = (x: number, z: number, w: number, d: number, h: number, rich: boolean) => {
      const side = x > 0 ? -1 : 1;
      const colour = new THREE.Color(R.pick(this.look.palette));
      const dark = colour.clone().multiplyScalar(0.45);
      const glow = new THREE.Color(R.pick(this.look.neon)).multiplyScalar(1.9);
      const style = Math.floor(R.rnd() * 3);
      const tiers = rich ? (R.rnd() > 0.5 ? 3 : 2) : 1;
      const hs = tiers === 1 ? [h] : tiers === 2 ? [h * 0.68, h * 0.32] : [h * 0.5, h * 0.3, h * 0.2];
      let y = 0, ww = w, dd = d;
      for (let i = 0; i < tiers; i++) {
        walls[style].push(box(ww, hs[i], dd, x, y, z, colour, Math.max(1, Math.round(ww / 9)), Math.max(1, Math.round(hs[i] / 18))));
        y += hs[i];
        solid.push(box(ww * 1.05, 0.7, dd * 1.05, x, y, z, dark));
        if (rich && i < tiers - 1) neon.push(box(ww * 1.06, 0.22, dd * 1.06, x, y + 0.7, z, glow));
        ww *= 0.7; dd *= 0.72;
      }
      if (!rich) return;
      const ant = R.rr(4, 9);
      solid.push(box(0.3, ant, 0.3, x, y, z, dark));
      neon.push(box(0.6, 0.6, 0.6, x, y + ant, z, glow));
      for (const sz of [-1, 1]) neon.push(box(0.22, hs[0] * R.rr(0.5, 0.95), 0.22, x + (side * w) / 2, 3.6, z + (sz * d) / 2, glow));
      solid.push(box(1.6, 0.35, d * 0.92, x + side * (w / 2 + 0.8), 3.2, z, new THREE.Color(R.pick(this.look.palette))));
      if (R.rnd() > 0.3 && hs[0] > 11) {
        const sw = Math.min(d * 0.85, R.rr(7, 10));
        const sy = R.rr(6.5, Math.min(13, hs[0] - 3));
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw / 2), R.pick(signM));
        sign.position.set(x + side * (w / 2 + 0.25), sy, z); sign.rotation.y = (side * Math.PI) / 2;
        g.add(sign);
        solid.push(box(0.2, sw / 2 + 0.5, sw + 0.5, x + side * (w / 2 + 0.1), sy - sw / 4 - 0.25, z, dark));
      }
    };
    for (const side of [-1, 1]) {
      let z = 0;
      while (z > -CH + 1) {
        let d = R.rr(11, 17);
        if (z - d < -CH + 9) d = z + CH - 1.2; // the last one fills the chunk to its end
        const w = R.rr(12, 18);
        tower(side * (ROAD_W / 2 + 4.5 + w / 2), z - d / 2 - 0.6, w, d, R.rr(15, 34), true);
        tower(side * (ROAD_W / 2 + 30 + R.rr(0, 10)), z - d / 2 - 0.6, R.rr(16, 24), d, R.rr(34, 82), true);
        if (R.rnd() > 0.4) tower(side * (ROAD_W / 2 + 62 + R.rr(0, 30)), z - d / 2 - 0.6, R.rr(18, 28), d + 4, R.rr(50, 120), false);
        z -= d + 1.2;
      }
    }
    // street lamps, every 16 units
    const pole = new THREE.Color(0x23264a), bulb = new THREE.Color(0xffe2a8).multiplyScalar(2.4);
    for (let z = -8; z > -CH; z -= 16) for (const s of [-1, 1]) {
      solid.push(box(0.26, 6.4, 0.26, s * (ROAD_W / 2 + 1.2), 0, z, pole));
      solid.push(box(1.8, 0.14, 0.14, s * (ROAD_W / 2 + 0.3), 6.25, z, pole));
      neon.push(box(0.5, 0.36, 0.5, s * (ROAD_W / 2 - 0.5), 5.95, z, bulb));
    }
    const add = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
      if (!list.length) return;
      const merged = mergeGeometries(list, false);
      list.forEach((b) => b.dispose());
      if (merged) g.add(new THREE.Mesh(merged, mat));
    };
    walls.forEach((list, s) => add(list, wallM[s]));
    add(solid, solidM);
    add(neon, neonM);
  }

  private buildHush() {
    const R = seeded(13);
    this.hushGroup.position.copy(this.hushFar);
    this.hushCore = new THREE.ShaderMaterial({
      fog: false, uniforms: { hurt: { value: 0 } },
      vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
      fragmentShader: "varying vec3 vN; varying vec3 vV; uniform float hurt; void main(){ float e = 1.0 - max(dot(vN, vV), 0.0); float f = e * e * e; vec3 c = vec3(0.012,0.012,0.03) + vec3(1.0,0.62,0.36)*f*1.6 + vec3(1.0,0.5,0.9)*hurt*(0.25 + f*2.0); gl_FragColor = vec4(c,1.0); }",
    });
    this.hushGroup.add(new THREE.Mesh(new THREE.SphereGeometry(104, 48, 32), this.hushCore));
    const corona = new THREE.Mesh(new THREE.PlaneGeometry(820, 820), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: "varying vec2 vU; void main(){ vU = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `varying vec2 vU;
        float h(float p){ return fract(sin(p*127.1)*43758.5453); }
        void main(){ float r = length(vU); float a = atan(vU.y, vU.x);
          float rays = 0.0; for(int i=0;i<3;i++){ float k = float(i)*7.0+9.0; rays += (0.5+0.5*sin(a*k + h(k)*6.28)) / 3.0; }
          float glow = 1.0 - smoothstep(0.24, 1.0, r);
          float c = glow * glow * sqrt(glow) * (0.55 + rays*0.9);
          gl_FragColor = vec4(vec3(1.0,0.60,0.34)*c*0.55, c); }`,
    }));
    corona.position.z = -30; this.hushGroup.add(corona);
    const slabM = new THREE.MeshBasicMaterial({ color: 0x05050c, fog: false });
    const slabG = new THREE.BoxGeometry(1, 1, 1);
    for (let ring = 0; ring < 2; ring++) {
      const rad = ring ? 196 : 150, n = ring ? 26 : 18;
      const rg = new THREE.Group();
      for (let i = 0; i < n; i++) {
        if (R.rnd() < 0.18) continue;
        const a = (i / n) * Math.PI * 2;
        const s = new THREE.Mesh(slabG, slabM); s.scale.set(R.rr(9, 22), R.rr(3, 7), R.rr(8, 16));
        s.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad); s.rotation.y = -a; rg.add(s);
      }
      rg.rotation.set(ring ? 0.5 : 0.32, 0, ring ? -0.32 : 0.22);
      this.hushGroup.add(rg); this.hushRings.push(rg);
    }
    this.scene.add(this.hushGroup);
  }

  private buildGate(R: ReturnType<typeof seeded>): GateRig {
    const f = this.frontier;
    const g = new THREE.Group();
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const pylM = hush(new THREE.MeshStandardMaterial({ color: 0x14152b, roughness: 0.35, metalness: 0.7 }), f);
    const lights = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 0.62, 2.05), fog: false });
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(box, pylM); p.scale.set(2.6, GATE_H + 3, 2.6); p.position.x = sx * (GATE_W / 2 + 1.3); g.add(p);
      const l = new THREE.Mesh(box, lights); l.scale.set(0.3, GATE_H, 2.7); l.position.set(sx * (GATE_W / 2 + 0.05), 1, 0); g.add(l);
    }
    const top = new THREE.Mesh(box, pylM); top.scale.set(GATE_W + 5.2, 2.2, 2.6); top.position.y = GATE_H + 1; g.add(top);
    const tl = new THREE.Mesh(box, lights); tl.scale.set(GATE_W, 0.3, 2.7); tl.position.y = GATE_H + 0.75; g.add(tl);
    const skin = new THREE.Mesh(new THREE.PlaneGeometry(GATE_W, GATE_H), new THREE.MeshBasicMaterial({ map: membraneTexture(), transparent: true, depthWrite: false, fog: false }));
    skin.position.y = GATE_H / 2 + 0.6; g.add(skin);
    const cracks = new THREE.Mesh(new THREE.PlaneGeometry(GATE_W, GATE_H), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { map: { value: crackTexture(R.rnd) }, grow: { value: 0 }, heat: { value: 1 } },
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `varying vec2 vU; uniform sampler2D map; uniform float grow; uniform float heat;
        void main(){ vec4 t = texture2D(map, vU); float d = length((vU - 0.5) * vec2(2.0, 1.0));
          float show = 1.0 - smoothstep(grow * 1.15 - 0.08, grow * 1.15, d);
          gl_FragColor = vec4(t.rgb * heat * 1.5, t.a) * show * step(0.004, grow); }`,
    }));
    cracks.position.set(0, GATE_H / 2 + 0.6, 0.06); g.add(cracks);
    g.visible = false;
    this.scene.add(g);
    return { group: g, skin, cracks, lights, z: GATE_START, live: false, broken: false, fade: 0 };
  }

  private buildCrates() {
    const f = this.frontier;
    const cols = [0x39e6ff, 0xffd166, 0xff4fd8];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 2.2), hush(new THREE.MeshStandardMaterial({ color: 0x23264f, roughness: 0.35, metalness: 0.55 }), f));
      g.add(body);
      const edge = new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i]).multiplyScalar(1.7) });
      const edges: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const e = new THREE.BoxGeometry(0.14, 1.78, 0.14); e.translate(sx * 1.1, 0, sz * 1.1); edges.push(e); }
      for (const sy of [-1, 1]) { const r = new THREE.BoxGeometry(2.34, 0.14, 2.34); r.translate(0, sy * 0.85, 0); edges.push(r); }
      const q = new THREE.TorusGeometry(0.36, 0.09, 8, 20, Math.PI * 1.4).toNonIndexed(); q.rotateZ(-0.4); q.translate(0, 0.15, 1.12);
      const merged = mergeGeometries([...edges.map((e) => e.toNonIndexed()), q], false);
      if (merged) g.add(new THREE.Mesh(merged, edge));
      const lid = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.34, 2.4), hush(new THREE.MeshStandardMaterial({ color: 0x2c3060, roughness: 0.35, metalness: 0.55 }), f));
      lid.position.y = 1.02; g.add(lid);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.9, 16, 24, 1, true), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { c: { value: new THREE.Color(0xffd166) } },
        vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
        fragmentShader: "varying vec2 vU; uniform vec3 c; void main(){ float k = 1.0-vU.y; float a = k*k*0.85; gl_FragColor = vec4(c*0.9*a, a*0.7);} ",
      }));
      beam.position.y = 8.6; beam.visible = false; g.add(beam);
      const light = new THREE.PointLight(cols[i], 10, 20, 1.8); light.position.y = -1.8; g.add(light);
      g.rotation.set(0.12, [0.62, 0.5, -0.62][i], 0);
      g.visible = false;
      this.scene.add(g);
      this.crateRigs.push({ group: g, lid, beam, light, edge, state: "hidden", t: 0, y: 2.7 });
    }
  }

  private buildFx() {
    const R = seeded(23);
    // rings of sound
    const ringG = new THREE.TorusGeometry(1, 0.035, 8, 64);
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      mesh.visible = false; this.scene.add(mesh);
      this.rings.push({ mesh, t: 0, live: false, toBoss: false });
    }
    // pieces of a broken gate
    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.7, -0.5, 0, 0.8, -0.3, 0, 0.1, 0.8, 0]), 3));
    this.shards = new THREE.InstancedMesh(tri, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.9, 2.2), transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 110);
    this.shards.frustumCulled = false; this.shards.visible = false; this.scene.add(this.shards);
    for (let i = 0; i < 110; i++) this.shardV.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), s: 1 });
    // sparks
    const N = 300;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.sparkV = new Float32Array(N * 3);
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: this.dot, color: 0xffe1a0, size: 0.5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
    this.sparks.frustumCulled = false; this.scene.add(this.sparks);
    // motes of light hanging in the street
    const M = 420;
    const mp = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) { mp[i * 3] = R.rr(-14, 14); mp[i * 3 + 1] = R.rr(0.3, 13); mp[i * 3 + 2] = R.rr(-110, 12); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: this.dot, color: 0x9fe8ff, size: 0.26, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
    this.motes.frustumCulled = false; this.scene.add(this.motes);
    // gems on the way to the gate
    const gemG = new THREE.OctahedronGeometry(0.42, 0);
    const gemC = [0x7df3ff, 0xffd166, 0xff7ad9];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(gemG, new THREE.MeshStandardMaterial({ color: gemC[i % 3], emissive: gemC[i % 3], emissiveIntensity: 1.1, roughness: 0.1, metalness: 0.2 }));
      m.scale.y = 1.35; m.visible = false; this.scene.add(m); this.gems.push(m);
    }
  }

  private buildBoard(colour: THREE.Color): THREE.Group {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, 1.75, 0.46, 0, Math.PI * 2);
    const deck = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 20 }), new THREE.MeshStandardMaterial({ color: 0x20245a, roughness: 0.5, metalness: 0.15 }));
    deck.rotation.x = -Math.PI / 2; deck.rotation.z = Math.PI / 2; g.add(deck);
    const glow = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }), new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(2.4) }));
    glow.scale.set(1.06, 1.12, 1); glow.rotation.x = -Math.PI / 2; glow.rotation.z = Math.PI / 2; glow.position.y = -0.09; g.add(glow);
    const l = new THREE.PointLight(colour, 9, 12, 1.8); l.position.y = -0.3; g.add(l);
    return g;
  }

  private buildTrail(colour: THREE.Color, length: number, width: number): THREE.Mesh {
    const seg = 30;
    const g = new THREE.PlaneGeometry(width, length, 1, seg); g.rotateX(-Math.PI / 2); g.translate(0, 0, length / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = p.getZ(i) / length; p.setX(i, p.getX(i) * (1 - k * 0.75) + Math.sin(k * 5.2) * 0.9 * k); p.setY(i, Math.sin(k * 7) * 0.12 * k); }
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { c: { value: colour.clone() }, t: { value: 0 }, power: { value: 1 } },
      vertexShader: "varying vec2 vU; uniform float t; void main(){ vU = uv; vec3 p = position; p.x += sin(p.z * 0.9 - t * 7.0) * 0.18 * (p.z / 9.0); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }",
      fragmentShader: "varying vec2 vU; uniform vec3 c; uniform float power; void main(){ float e = clamp(1.0 - abs(vU.x*2.0-1.0), 0.0, 1.0); float a = e * sqrt(e) * clamp(vU.y, 0.0, 1.0) * power; gl_FragColor = vec4(c * (0.8 + e*1.2) * a, a); }",
    }));
  }

  private async load() {
    const base = this.opts.assets ?? "/arcade/models";
    const loader = new GLTFLoader();
    const get = (name: string) => loader.loadAsync(`${base}/${name}.glb`).catch(() => null);
    const [robot, ...chars] = await Promise.all([get("robot"), ...this.riders.map((_, i) => get(CHARS[i % CHARS.length]))]);
    if (this.disposed) return;
    chars.forEach((gltf, i) => { if (gltf) this.dress(this.riders[i], gltf); });
    if (robot) this.buildBots(robot);
  }

  private dress(r: RiderRig, gltf: GLTF) {
    const o = SkeletonUtils.clone(gltf.scene);
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.roughness = 0.62; mat.metalness = 0;
      mesh.material = mat;
    });
    addUniform(o, r.colour);
    o.position.y = 0.72;
    o.rotation.y = 0.87;
    r.group.add(o);
    r.body = o;
    r.mixer = new THREE.AnimationMixer(o);
    for (const clip of gltf.animations) r.actions[clip.name] = r.mixer.clipAction(clip);
    this.play(this.riders.indexOf(r), this.podiumOn ? "Idle" : "Jump_Idle", true);
  }

  private buildBots(gltf: GLTF) {
    const R = seeded(31);
    const colours = [0xffc61a, 0xff5fa2, 0x39d98a, 0x3a86ff, 0x8f5bff, 0xff7a45];
    const parties = ["Dance", "Jump", "Wave", "ThumbsUp", "Dance", "Yes"];
    for (let i = 0; i < 6; i++) {
      const o = SkeletonUtils.clone(gltf.scene);
      o.scale.setScalar(0.62);
      o.traverse((m) => {
        const mesh = m as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        const mat = hush((mesh.material as THREE.MeshStandardMaterial).clone(), this.frontier, 0.5);
        if (mat.name === "Main") mat.color.set(colours[i]);
        mat.roughness = 0.45;
        mesh.material = mat;
      });
      const mixer = new THREE.AnimationMixer(o);
      const idle = mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, "Idle"));
      const party = mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, parties[i]) ?? gltf.animations[0]);
      idle.play();
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: this.dot, color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      this.scene.add(o, shadow);
      const side = i % 2 ? 1 : -1;
      const b: Bot = { obj: o, mixer, idle, party, awake: false, z: -18 - i * 19, x: side * R.rr(7.6, 9.6), shadow };
      mixer.setTime(R.rnd() * 2);
      this.bots.push(b);
    }
  }

  // ------------------------------------------------------------------ small moves

  private play(crew: number, name: string, loop = false) {
    const r = this.riders[crew];
    if (!r?.mixer) return;
    const next = r.actions[name];
    if (!next) return;
    const prev = r.actions[r.now];
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.timeScale = name === "Jump_Idle" ? 0.55 : 1;
    if (prev && prev !== next) { next.crossFadeFrom(prev, 0.2, false); }
    next.play();
    r.now = name;
    if (!loop) {
      const back = this.podiumOn || this.party ? "Cheer" : "Jump_Idle";
      const done = (e: { action: THREE.AnimationAction }) => {
        if (e.action !== next) return;
        r.mixer?.removeEventListener("finished", done);
        if (r.now === name) this.play(crew, back === "Cheer" && name === "Cheer" ? "Idle" : back, true);
      };
      r.mixer.addEventListener("finished", done);
    }
  }

  private layGems() {
    this.gems.forEach((m, i) => {
      m.visible = true;
      m.position.set(-2.6 + Math.sin(i * 0.7) * 1.6, 1.7 + Math.sin(i * 1.3) * 0.25, -34 - i * 9);
    });
  }

  private spawnRing() {
    const ring = this.rings.find((x) => !x.live);
    if (!ring) return;
    ring.live = true; ring.t = 0; ring.toBoss = this.bossOn; ring.mesh.visible = true;
    (ring.mesh.material as THREE.MeshBasicMaterial).color.copy(this.riders[this.active]?.colour ?? new THREE.Color(0x7df3ff)).lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(1.5);
  }

  private burstShards(z: number) {
    this.shards.visible = true; this.shardLife = 1.7;
    const R = seeded(1 + Math.floor(this.t * 1000));
    for (const s of this.shardV) {
      s.p.set(R.rr(-GATE_W / 2, GATE_W / 2), R.rr(0.8, GATE_H), z);
      const out = s.p.clone().sub(new THREE.Vector3(-1, 5, z));
      s.v.set(out.x * R.rr(0.8, 1.6), out.y * R.rr(0.6, 1.4) + R.rr(2, 7), R.rr(-34, -6));
      s.r.set(R.rr(-6, 6), R.rr(-6, 6), R.rr(-6, 6));
      s.s = R.rr(0.5, 1.5);
    }
  }

  private burstSparks(at: THREE.Vector3, colour: number, power: number) {
    const p = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    const R = seeded(3 + Math.floor(this.t * 977));
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, at.x + R.rr(-1, 1), at.y + R.rr(-1, 1), at.z + R.rr(-1, 1));
      const a = R.rnd() * Math.PI * 2, e = R.rr(-0.4, 1.2), v = R.rr(4, 17) * power;
      this.sparkV[i * 3] = Math.cos(a) * Math.cos(e) * v; this.sparkV[i * 3 + 1] = Math.sin(e) * v + 3; this.sparkV[i * 3 + 2] = Math.sin(a) * Math.cos(e) * v;
    }
    p.needsUpdate = true;
    (this.sparks.material as THREE.PointsMaterial).color.set(colour);
    this.sparkLife = 1.5;
  }

  // ------------------------------------------------------------------ quality and size

  private resize() {
    const w = Math.max(2, this.canvas.clientWidth), h = Math.max(2, this.canvas.clientHeight);
    this.w = w; this.h = h;
    this.applyQuality();
  }

  private applyQuality() {
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const ratio = this.quality === "high" ? Math.min(dpr, 1.5) : this.quality === "medium" ? 1 : 0.75;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.w, this.h, false);
    this.composer?.dispose();
    this.composer = null; this.grade = null; this.bloom = null;
    if (this.quality !== "low") {
      const pw = Math.round(this.w * ratio), ph = Math.round(this.h * ratio);
      const target = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: this.quality === "high" ? 4 : 0 });
      const c = new EffectComposer(this.renderer, target);
      c.setPixelRatio(1); c.setSize(pw, ph);
      c.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(pw / 2, ph / 2), 0.3, 0.38, 1.0);
      c.addPass(this.bloom);
      c.addPass(new OutputPass());
      this.grade = new ShaderPass(GRADE_SHADER);
      this.grade.uniforms.asp.value = this.w / this.h;
      c.addPass(this.grade);
      this.composer = c;
    }
  }

  private watchSpeed(dt: number) {
    if (this.fixedQuality) return;
    this.elapsed += dt; this.sinceCheck += dt;
    if (this.elapsed < 1.5 || this.sinceCheck < 2.5) return; // the first frames compile shaders: not a fair reading
    this.sinceCheck = 0;
    const ms = this.frameMs;
    if (ms > 27 && this.quality !== "low") { this.quality = this.quality === "high" ? "medium" : "low"; this.applyQuality(); this.frameMs = 16; }
    else if (ms < 13 && this.quality === "medium" && this.elapsed < 12) { this.quality = "high"; this.applyQuality(); this.frameMs = 16; }
  }

  // ------------------------------------------------------------------ one frame

  private frame = (at: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const raw = this.lastAt ? Math.max(0, (at - this.lastAt) / 1000) : 0.016;
    this.lastAt = at;
    if (this.paused) return;
    const dt = Math.min(raw, 0.05);
    this.t += dt;
    this.frames++;
    this.frameMs = this.frameMs * 0.95 + raw * 1000 * 0.05;
    this.fps = 1000 / Math.max(1, this.frameMs);
    this.watchSpeed(raw);
    this.step(dt);
    this.renderer.info.reset();
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  };

  private step(dt: number) {
    const t = this.t;
    const gate = this.gates[this.gateIx];

    // ---- how fast the city slides past
    this.modeT += dt;
    const top = this.calm ? 30 : 46;
    if (this.mode === "approach") {
      if (this.bossOn) {
        this.speed = ease(this.speed, this.modeT < 1.6 ? 26 : 0, 2.2, dt);
        if (this.modeT > 2.4) { this.mode = "stopped"; this.arrived(); }
      } else {
        const left = GATE_STOP - gate.z;
        const brake = Math.sqrt(Math.max(0, 2 * 21 * left));
        this.speed = Math.min(ease(this.speed, top, 2.5, dt), Math.max(brake, 1.2));
        if (left <= 0.05) { gate.z = GATE_STOP; this.speed = 0; this.mode = "stopped"; this.arrived(); }
      }
    } else if (this.mode === "burst") {
      this.speed = ease(this.speed, this.calm ? 34 : 60, 5, dt);
      if (this.modeT > 1.35) this.mode = "cruise";
    } else if (this.mode === "dash") {
      this.dashSlow = Math.max(0, this.dashSlow - dt);
      this.speed = ease(this.speed, (this.calm ? 32 : 44) * (this.dashSlow > 0 ? 0.5 : 1), 5, dt);
    } else if (this.mode === "cruise") this.speed = ease(this.speed, 8, 1.6, dt);
    else this.speed = ease(this.speed, 0, 4, dt);
    const move = this.speed * dt;

    for (const c of this.chunks) {
      c.position.z += move;
      if (c.position.z - CH > 26) c.position.z -= CHUNKS * CH;
    }

    // ---- gates
    for (const g of this.gates) {
      if (!g.live) continue;
      g.z += move;
      g.group.position.z = g.z;
      if (g.fade > 0) {
        g.fade = Math.max(0, g.fade - dt * 1.6);
        (g.skin.material as THREE.MeshBasicMaterial).opacity = g.fade;
        if (g.fade === 0) g.skin.visible = false;
      }
      if (g.z > 34) { g.live = false; g.group.visible = false; }
      g.lights.color.lerp(new THREE.Color(1.25, 0.62, 2.05), 1 - Math.exp(-3 * dt));
    }
    this.chargeNow = ease(this.chargeNow, this.chargeTarget, 5, dt);
    const cm = gate.cracks.material as THREE.ShaderMaterial;
    cm.uniforms.grow.value = this.chargeNow;
    cm.uniforms.heat.value = 0.85 + Math.sin(t * 9) * 0.15 + this.voiceLevel * 0.5;
    if (gate.live && !gate.broken && gate.fade === 0) (gate.skin.material as THREE.MeshBasicMaterial).color.setScalar(0.88 + Math.sin(t * 2.2) * 0.12 + this.hurtFlash * 0.8);

    // ---- the colour frontier follows the gate until it breaks
    if (!this.bossDown && !this.bossOn && gate.live && !gate.broken && this.mode !== "burst") this.rTarget = Math.max(47, -gate.z + 1);
    this.frontier.radius.value = ease(this.frontier.radius.value, this.rTarget, this.rTarget > this.frontier.radius.value ? 1.9 : 1.1, dt);

    // ---- riders
    this.riders.forEach((r, i) => {
      const lead = i === this.active && !this.podiumOn;
      const steering = this.dashOn && lead;
      if (steering) r.target.x = LANE_X[this.dashLane];
      const wasX = r.group.position.x;
      r.group.position.x = steering ? ease(wasX, r.target.x, 11, dt)
        : ease(wasX, r.target.x + (this.podiumOn ? 0 : Math.sin(t * 0.7 + r.phase) * (lead ? 0.35 : 0.8) * Math.min(1, this.speed / 20)), 3, dt);
      r.group.position.z = ease(r.group.position.z, r.target.z, 3, dt);
      const hover = Math.sin(t * 2.1 + r.phase) * 0.12;
      r.group.position.y = ease(r.group.position.y, r.lift + hover + (this.mode === "burst" && lead ? 0.5 : 0), 5, dt);
      r.group.rotation.z = steering ? ease(r.group.rotation.z, Math.max(-0.45, Math.min(0.45, -(r.target.x - r.group.position.x) * 0.16)), 12, dt)
        : Math.cos(t * 0.7 + r.phase) * 0.06 * Math.min(1, this.speed / 20) + (lead ? 0.04 : -0.05);
      r.board.rotation.x = Math.sin(t * 1.3 + r.phase) * 0.03 - Math.min(0.12, this.speed / 400);
      r.mixer?.update(dt);
      const trail = r.group.children[1] as THREE.Mesh;
      const tu = (trail.material as THREE.ShaderMaterial).uniforms;
      tu.t.value = t; tu.power.value = ease(tu.power.value, 0.25 + Math.min(1, this.speed / 30), 4, dt);
    });
    const hero = this.riders[this.active];
    if (hero) this.heroLight.position.set(hero.group.position.x + 4, 5.5, hero.group.position.z + 6);
    this.heroLight.intensity = ease(this.heroLight.intensity, 60, 6, dt);

    // ---- bots wake inside the colour
    for (const b of this.bots) {
      b.z += move;
      if (b.z > 16) { b.z -= 110 + Math.abs(b.x) * 2; }
      b.obj.position.set(b.x, 0, b.z);
      b.obj.rotation.y = b.x > 0 ? -0.9 : 0.9;
      b.shadow.position.set(b.x, 0.03, b.z);
      const awake = this.party || Math.hypot(b.x, b.z) < this.frontier.radius.value - 2;
      if (awake !== b.awake) {
        b.awake = awake;
        const [on, off] = awake ? [b.party, b.idle] : [b.idle, b.party];
        on.reset().play(); on.crossFadeFrom(off, 0.3, false);
      }
      b.mixer.update(awake ? dt : dt * 0.15);
    }

    // ---- the runner: sparks and blocks come down the lanes
    if (this.dashOn) {
      this.dashT += dt;
      const x = hero ? hero.group.position.x : 0;
      for (const it of this.dashItems) {
        if (!it.live) continue;
        const m = it.mesh;
        m.position.z += move;
        m.rotation.y += dt * (it.kind === "spark" ? 3 : 0.6);
        if (it.gone > 0) {
          // picked up or knocked aside: it shrinks away in a blink
          it.gone -= dt;
          m.scale.setScalar(Math.max(0.01, it.gone / 0.18));
          if (it.kind === "spark") m.position.y += dt * 9; else m.position.x += dt * (it.lane === 0 ? -18 : 18);
          if (it.gone <= 0) { it.live = false; m.visible = false; }
          continue;
        }
        if (it.kind === "spark") m.position.y = 1.9 + Math.sin(t * 4 + m.position.z * 0.2) * 0.16;
        if (m.position.z > -1.6 && m.position.z < 1.8 && Math.abs(LANE_X[it.lane] - x) < 2.5) {
          it.gone = 0.18;
          if (it.kind === "spark") {
            this.dashGot++;
            this.heroLight.intensity = 110; // a wink of light on the rider; it eases back below
            this.dashHooks?.spark?.(this.dashGot);
          } else {
            this.dashSlow = 0.7;
            this.shake = this.calm ? 0 : 0.3;
            this.hurtFlash = 1;
            this.play(this.active, "Hit_A");
            this.dashHooks?.bump?.();
          }
        } else if (m.position.z > 9) { it.live = false; m.visible = false; }
      }
      if (this.dashT >= this.dashLen) this.endDash();
    }

    // ---- gems on the road are picked up as they reach the riders
    this.gems.forEach((m, i) => {
      if (!m.visible) return;
      m.position.z += move;
      m.rotation.y += dt * 2.4;
      m.position.y = 1.7 + Math.sin(t * 3 + i) * 0.18;
      if (m.position.z > -0.5) m.visible = false;
    });

    // ---- rings of sound
    if (this.voiceLevel > 0.1 && (this.mode === "stopped")) {
      this.ringClock -= dt * (1 + this.voiceLevel * 3.5);
      if (this.ringClock <= 0) { this.ringClock = 0.34; this.spawnRing(); }
    }
    for (const ring of this.rings) {
      if (!ring.live) continue;
      ring.t += dt * (ring.toBoss ? 0.7 : 1.15);
      const k = ring.t;
      if (k >= 1) { ring.live = false; ring.mesh.visible = false; continue; }
      const from = hero ? hero.group.position : new THREE.Vector3();
      const to = ring.toBoss ? new THREE.Vector3(0, 30, -90) : new THREE.Vector3(-1, 5.6, gate.z + 1);
      ring.mesh.position.set(from.x + (to.x - from.x) * k, 2.1 + (to.y - 2.1) * k, from.z - 1 + (to.z - from.z + 1) * k);
      ring.mesh.scale.setScalar(1 + k * (ring.toBoss ? 11 : 5.6));
      ring.mesh.lookAt(this.camera.position.x * 0.2, ring.mesh.position.y, 40);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.95;
    }

    // ---- pieces of a broken gate
    if (this.shardLife > 0) {
      this.shardLife -= dt;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
      this.shardV.forEach((s, i) => {
        s.v.y -= 16 * dt;
        s.p.addScaledVector(s.v, dt); s.p.z += move;
        e.set(s.r.x * this.shardLife, s.r.y * this.shardLife, s.r.z * this.shardLife);
        sc.setScalar(s.s * Math.max(0, Math.min(1, this.shardLife)));
        m.compose(s.p, q.setFromEuler(e), sc);
        this.shards.setMatrixAt(i, m);
      });
      this.shards.instanceMatrix.needsUpdate = true;
      if (this.shardLife <= 0) this.shards.visible = false;
    }

    // ---- sparks and fireworks
    if (this.fireworks > 0 && this.sparkLife < 0.5) {
      this.fireworks -= 1;
      const R = seeded(7 + Math.floor(t * 131));
      this.burstSparks(new THREE.Vector3(R.rr(-12, 12), R.rr(8, 18), R.rr(-34, -12)), R.pick([0xffe1a0, 0x7df3ff, 0xff7ad9, 0x9dff8a]), 1.2);
    }
    const sm = this.sparks.material as THREE.PointsMaterial;
    if (this.sparkLife > 0) {
      this.sparkLife -= dt;
      const p = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let i = 0; i < a.length; i += 3) {
        this.sparkV[i + 1] -= 9 * dt;
        a[i] += this.sparkV[i] * dt; a[i + 1] += this.sparkV[i + 1] * dt; a[i + 2] += this.sparkV[i + 2] * dt + move;
      }
      p.needsUpdate = true;
      sm.opacity = Math.max(0, Math.min(1, this.sparkLife / 0.8));
    } else sm.opacity = 0;
    {
      const p = this.motes.geometry.attributes.position as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let i = 0; i < a.length; i += 3) { a[i + 2] += move + dt * 0.4; if (a[i + 2] > 5) a[i + 2] -= 115; /* never through the camera: a mote on the lens is a huge disc */ a[i + 1] += Math.sin(t + i) * dt * 0.15; }
      p.needsUpdate = true;
    }

    // ---- crates
    this.crateRigs.forEach((c, i) => {
      if (c.state === "hidden") return;
      c.t += dt;
      const g = c.group;
      if (c.state === "drop") {
        if (c.t > 0) {
          const k = Math.min(1, c.t / 0.55);
          const bounce = k < 1 ? 1 - (1 - k) * (1 - k) : 1;
          g.position.y = 16 + (c.y - 16) * bounce + (k >= 1 ? 0 : 0);
          if (k >= 1) { c.state = "idle"; c.t = 0; }
        }
      } else if (c.state === "idle") {
        g.position.y = c.y + Math.sin(t * 2 + i * 1.3) * 0.22 + Math.max(0, 0.5 - c.t) * Math.sin(c.t * 22) * 0.5;
        g.rotation.y += dt * 0.35;
      } else if (c.state === "open") {
        const k = Math.min(1, c.t / 0.35);
        c.lid.position.set(0, 1.02 + k * 0.73, -k * 1.25); c.lid.rotation.x = -k * 1.15;
        g.position.y = c.y + Math.sin(t * 2) * 0.1;
        c.light.position.y = 2.4;
        g.scale.setScalar(1.45 + Math.sin(Math.min(1, c.t / 0.25) * Math.PI) * 0.18);
      } else if (c.state === "sink") {
        g.position.y -= dt * 14;
        g.scale.setScalar(Math.max(0.01, g.scale.x - dt * 2.4));
        if (c.t > 0.7) { c.state = "hidden"; g.visible = false; }
      }
    });

    // ---- the Hush
    this.bossK = ease(this.bossK, this.bossOn && !this.bossDown ? 1 : 0, 0.9, dt);
    this.hushGroup.position.lerpVectors(this.hushFar, this.hushNear, this.bossK);
    this.bossHurt = Math.max(0, this.bossHurt - dt * 1.8);
    this.hushCore.uniforms.hurt.value = this.bossHurt + (this.bossOn && !this.bossDown ? 0.12 + Math.sin(t * 3) * 0.06 : 0);
    this.hushRings.forEach((ring, i) => { ring.rotation.y += dt * (i ? -0.05 : 0.07) * (1 + this.bossK * 3); });
    const hs = this.bossDown ? Math.max(0.001, this.hushGroup.scale.x - dt * 0.9) : 1 - this.bossK * 0.12 + this.bossHurt * 0.04;
    this.hushGroup.scale.setScalar(hs);
    this.hushGroup.visible = hs > 0.01;
    this.dawn = ease(this.dawn, this.dawnTarget, 0.7, dt);
    this.sky.uniforms.dawn.value = this.dawn;
    {
      const a = this.look.night.fog, b = this.look.day.fog, k = this.dawn;
      (this.scene.fog as THREE.FogExp2).color.setRGB(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, THREE.SRGBColorSpace);
    }
    (this.scene.fog as THREE.FogExp2).density = 0.0052 - this.dawn * 0.0026;
    this.renderer.toneMappingExposure = 0.82 + this.dawn * 0.06;

    // ---- lights that fade
    this.hitLight.intensity = Math.max(0, this.hitLight.intensity - dt * 420);
    this.hitLight.position.z += move;
    this.flash = Math.max(0, this.flash - dt * 2.2);
    if (this.grade) this.grade.uniforms.flash.value = this.flash;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.5);

    // ---- camera
    this.stageTick?.(dt);
    const narrow = this.w / this.h < 1;
    const shot = this.stageCam ? { ...(narrow && this.stageCam.tall ? this.stageCam.tall : this.stageCam), shift: 0 } : CAM[this.shot];
    const rate = this.stageCam || this.shot === "crate" || this.shot === "podium" ? 2.6 : this.shot === "dash" ? 3.2 : 2.0;
    // in the runner the camera leans a little with the rider, so a lane change is felt
    const lean = this.dashOn && hero ? hero.group.position.x : 0;
    this.camPos.set(ease(this.camPos.x, shot.pos[0] + lean * 0.45, rate, dt), ease(this.camPos.y, shot.pos[1], rate, dt), ease(this.camPos.z, shot.pos[2], rate, dt));
    this.camLook.set(ease(this.camLook.x, shot.look[0] + lean * 0.7, rate, dt), ease(this.camLook.y, shot.look[1], rate, dt), ease(this.camLook.z, shot.look[2], rate, dt));
    this.camShift = ease(this.camShift, this.sideHud ? shot.shift : 0, 2.4, dt);
    this.kick = ease(this.kick, 0, 2.2, dt);
    this.shake = Math.max(0, this.shake - dt * 1.4);
    this.camFov = ease(this.camFov, (narrow ? shot.fov + 20 : shot.fov) + this.kick + Math.min(6, this.speed / 12), 4, dt);
    const sway = this.calm ? 0 : Math.sin(t * 0.5) * 0.18 * Math.min(1, this.speed / 20);
    this.camera.position.set(
      this.camPos.x + sway + (Math.sin(t * 47) + Math.sin(t * 31)) * 0.09 * this.shake,
      this.camPos.y + (Math.sin(t * 53) + Math.cos(t * 29)) * 0.07 * this.shake,
      this.camPos.z,
    );
    this.camera.fov = this.camFov;
    const full = this.w * (1 + this.camShift);
    this.camera.aspect = full / this.h;
    this.camera.setViewOffset(full, this.h, this.w * this.camShift, 0, this.w, this.h);
    this.camera.lookAt(this.camLook);
    this.camera.updateProjectionMatrix();
  }

  private arrived() {
    const cb = this.onArrive;
    this.onArrive = null;
    this.atGate();
    cb?.();
  }
}
