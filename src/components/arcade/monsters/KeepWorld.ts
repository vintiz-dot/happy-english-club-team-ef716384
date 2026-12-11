/**
 * Loudling Keep's world: an island of the Wild Edge, drawn live with three.js (owner, 11 Dec 2026: "something like
 * a tower defense", "look for better already made open source 3d models").
 *
 * A road winds from the Hush's doorway on the left to the Echo Heart's castle on the right. Each crew has places
 * for towers beside the road. The screen (LoudlingKeep.tsx) drives it with a handful of calls: deliver what a crew
 * bought in the shop (a Loudling out of its egg onto a tower, an Echo Bell by the keep, the Double Drum), run a
 * wave, raise the Big Hush, sing at it, wake it. This file knows nothing of questions, coins or scores:
 * modes/keep.ts decides who wakes whom, and this only shows it.
 *
 * Nothing here is ever hurt. A song is a ring and a flying note; a Hushling that is sung to gets its colours back
 * and dances; one that gets past sits down by the castle, asleep, until the class wakes everyone at the end.
 *
 * The island's pieces are KayKit's hexagon pack and the monsters are Quaternius's, both public domain
 * (public/arcade/monsters/CREDITS.txt). The road, the eggs, the Heart, the doorway, the sky and the water are
 * drawn here.
 *
 * How it stays light: the grass is one instanced mesh, the scenery shares one small texture, there are no shadow
 * maps (a soft dot under each monster), at most sixteen Hushlings walk at once, and the party, the sleepers and
 * the choir on the wall are capped.
 * Speed on a classroom laptop is NOT measured yet (`stats()`).
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BIG_HUSH, LOUDLINGS, MODEL_FILES, loudling, modelOf } from "@/lib/arcade/monsters/roster";
import type { Tower, Wave } from "@/lib/arcade/modes/keep";
import { Actor, MonsterKit } from "./MonsterKit";
import { EASE, Stage, damp, type Shot, type StageOptions } from "./Stage";

export interface KeepWorldOptions extends StageOptions {
  /** one colour per crew, in crew order */
  crews: string[];
  /** towers a crew can hold */
  padsPer: number;
  seed?: number;
  /** the look of the day: left out, the seed picks one */
  theme?: ThemeName;
}

export type ThemeName = "morning" | "sunset" | "moonlight";
interface Theme { top: string; low: string; fog: number; water: number; sun: number; sunPower: number; sky: number; ground: number; hemi: number; grass: number; tile: number; glow: number }
const THEMES: Record<ThemeName, Theme> = {
  morning: { top: "#3d8fe8", low: "#cfeaff", fog: 0xbfe2ff, water: 0x2f9be0, sun: 0xfff2d8, sunPower: 2.6, sky: 0xdcf0ff, ground: 0x6f8f5a, hemi: 1.35, grass: 0xffffff, tile: 0xb9f08f, glow: 1 },
  sunset: { top: "#5a3b8c", low: "#ffb47a", fog: 0xf3b38a, water: 0x5a6fd0, sun: 0xffc79a, sunPower: 2.5, sky: 0xffdcc4, ground: 0x7a5a6a, hemi: 1.15, grass: 0xfff0dc, tile: 0xa5e884, glow: 1.25 },
  moonlight: { top: "#141c52", low: "#4a5cb4", fog: 0x303a80, water: 0x2438a0, sun: 0xc4d6ff, sunPower: 2.5, sky: 0x9fb0f4, ground: 0x3a4070, hemi: 1.4, grass: 0xd0d8ff, tile: 0x9fe0b4, glow: 1.7 },
};
export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

/** KayKit's towers come in four colours: the nearest to each crew's own. */
const KIT_COLOUR = ["blue", "red", "yellow", "green"];

const ROAD: [number, number][] = [[-17.5, -1.4], [-14.4, -1.8], [-11.4, -3.4], [-8.2, -2.0], [-6.0, 2.2], [-2.6, 3.4], [0.4, 0.6], [2.6, -2.8], [6.2, -2.9], [8.6, 0.2], [10.6, 0.9], [12.0, 0.9]];
const ROAD_W = 1.7;
const CASTLE = new THREE.Vector3(13.6, 0, 0.9);
const DOOR = new THREE.Vector3(-16.4, 0, -1.5);
const EGG_AT = new THREE.Vector3(-3.2, 0, 6.6);
const EGG_GAP = 1.75;
/** how tall a Hushling walks: a small one (one song), a big one (two or three), a Snorer (four and more) */
const SMALL = 1.3, BIG = 1.85, SNORER = 2.5;
const TALL = { small: SMALL, big: BIG, snorer: SNORER } as const;
/** where the Echo Bells hang: on arches over the last stretch of the road (places along it), and where the Double Drum stands */
const BELL_U = [0.915, 0.875, 0.95];
const DRUM_AT = new THREE.Vector3(3.4, 0, 6.3);
/** the most Loudlings drawn on the keep's wall, and the most sleepers by the castle */
const CHOIR_SEEN = 8, SLEEPERS_SEEN = 16;

const SHOTS: Record<string, Shot> = {
  map: { pos: [-1.5, 17.5, 21.5], look: [-1.5, 0, 0.4], fov: 40, shift: 0.26 },
  eggs: { pos: [EGG_AT.x, 3.4, EGG_AT.z + 7.4], look: [EGG_AT.x, 1.25, EGG_AT.z], fov: 36, shift: 0 },
  boss: { pos: [-6.5, 7.5, 19], look: [-12.5, 3.6, -1], fov: 44, shift: 0.26 },
  party: { pos: [0, 11, 19], look: [0, 1.2, 0.5], fov: 40, shift: 0 },
};

interface TowerRig { crew: number; pad: number; group: THREE.Group; actor: Actor | null; level: number; monster: string; stars: THREE.Sprite[]; top: number }
interface Walker { actor: Actor; u: number; speed: number; by: number | null; at: number; state: "wait" | "walk" | "woken" | "party" | "sleep" | "gone"; delay: number; size: number; home: THREE.Vector3; t: number; index: number; from: THREE.Vector3 }
/** Where a bought Loudling goes: the tower (index in the game's `towers`, as it now is), or null for the choir. */
export interface Landing { index: number; t: Tower; grew: boolean; swap?: boolean }
interface EggRig { group: THREE.Group; top: THREE.Mesh; bottom: THREE.Mesh; look: number; phase: number }

function seeded(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const EGG_COLOURS: [string, string][] = [["#ffe3ef", "#ff5fa2"], ["#e3f6ff", "#3a86ff"], ["#fff4d6", "#f77f00"], ["#e9ffe3", "#06b377"], ["#f0e6ff", "#8f5bff"], ["#fff0e0", "#e63946"]];

/** One of six egg patterns. A pattern is only a look: it says nothing about what is inside. */
function eggTexture(look: number): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d")!;
  const [base, ink] = EGG_COLOURS[look % EGG_COLOURS.length];
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 14; g.lineCap = "round"; g.lineJoin = "round";
  const kind = look % 6;
  if (kind === 0) for (let i = 0; i < 26; i++) { g.beginPath(); g.arc((i * 97) % 256, (i * 61 + 20) % 256, 9 + (i % 3) * 5, 0, Math.PI * 2); g.fill(); }
  else if (kind === 1) for (let y = 30; y < 256; y += 52) { g.beginPath(); for (let x = -10; x <= 266; x += 8) g.lineTo(x, y + Math.sin(x / 20) * 12); g.stroke(); }
  else if (kind === 2) for (let y = 34; y < 256; y += 60) { g.beginPath(); for (let x = -16, k = 0; x <= 272; x += 32, k++) g.lineTo(x, y + (k % 2 ? 18 : -18)); g.stroke(); }
  else if (kind === 3) for (let i = 0; i < 12; i++) { const x = (i * 71 + 30) % 256, y = (i * 113 + 40) % 256; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 8 : 19, a = (k / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); }
  else if (kind === 4) for (let x = 20; x < 256; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  else for (let i = 0; i < 9; i++) { const x = (i * 83 + 40) % 256, y = (i * 59 + 30) % 256; g.beginPath(); g.arc(x, y, 20, 0, Math.PI * 2); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

function starTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.beginPath();
  for (let k = 0; k < 10; k++) { const r = k % 2 ? 12 : 29, a = (k / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function zzzTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff"; g.strokeStyle = "rgba(30,24,70,0.9)"; g.lineWidth = 6; g.lineJoin = "round";
  g.font = "900 52px system-ui, sans-serif"; g.strokeText("Z", 12, 84); g.fillText("Z", 12, 84);
  g.font = "900 36px system-ui, sans-serif"; g.strokeText("z", 52, 50); g.fillText("z", 52, 50);
  g.font = "900 24px system-ui, sans-serif"; g.strokeText("z", 74, 24); g.fillText("z", 74, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function skyTexture(top: string, low: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 4; c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top); grad.addColorStop(0.72, low); grad.addColorStop(1, low);
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roadTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e9cf9c"; g.fillRect(0, 0, 64, 256);
  g.fillStyle = "#c9a56d"; g.fillRect(0, 0, 6, 256); g.fillRect(58, 0, 6, 256);
  const rnd = seeded(5);
  for (let i = 0; i < 60; i++) { g.fillStyle = rnd() > 0.5 ? "#dcbd86" : "#f3dfb4"; g.beginPath(); g.ellipse(8 + rnd() * 48, rnd() * 256, 2 + rnd() * 4, 2 + rnd() * 3, 0, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class KeepWorld extends Stage {
  readonly theme: ThemeName;
  private kit: MonsterKit;
  private pieces = new Map<string, THREE.Object3D>();
  private curve: THREE.CatmullRomCurve3;
  private roadLen = 1;
  private rnd: () => number;
  private island = new THREE.Group();
  private pads: { pos: THREE.Vector3; u: number; crew: number; marker: THREE.Group }[] = [];
  private towers: TowerRig[] = [];
  private walkers: Walker[] = [];
  private party: Walker[] = [];
  private sleepers: Walker[] = [];
  private eggs: EggRig[] = [];
  private eggStage = new THREE.Group();
  private heart!: THREE.Mesh;
  private heartLight = new THREE.PointLight(0xffe9a8, 30, 26, 1.6);
  private heartGlow = 1;
  private heartKick = 0;
  private door = new THREE.Group();
  private doorSwirl!: THREE.Mesh;
  private doorOpen = 1;
  private boss: Actor | null = null;
  private bossAwake = 0;
  private bossTarget = 0;
  private clouds: THREE.Object3D[] = [];
  private activeCrew = -1;
  private voiceLevel = 0;
  private voiceClock = 0;
  private partying = false;
  private fireworks = 0;
  private starTex = starTexture();
  private choir: Actor[] = [];
  private choirSize = 0;
  private bells: THREE.Group[] = [];
  private bellSwing: number[] = [];
  private drum: THREE.Group | null = null;
  private drumBeat = 0;
  private drumOn = false;
  private drumClock = -1;
  private sleepSeat = 0;
  private waveDone: (() => void) | null = null;
  private waveAt = 0.1;
  private waveHooks: { onWake?: (i: number, by: number) => void; onSleep?: (i: number) => void } = {};
  private hatchling: Actor | null = null;
  private eggPad: THREE.Mesh | null = null;
  private eggPadK = 0;
  private zTex = zzzTexture();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, private opts: KeepWorldOptions) {
    super(canvas, opts);
    this.rnd = seeded((opts.seed ?? 1) * 2654435761);
    this.theme = opts.theme ?? THEME_NAMES[Math.floor(seeded((opts.seed ?? 1) + 77)() * THEME_NAMES.length)];
    this.kit = new MonsterKit(`${this.assets}/monsters`);
    this.curve = new THREE.CatmullRomCurve3(ROAD.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "catmullrom", 0.5);
    this.roadLen = this.curve.getLength();
    this.init();
  }

  // ------------------------------------------------------------------ what the screen asks for

  /** Which crew is up: its tower places glow. -1 for none. */
  setActive(crew: number) { this.activeCrew = crew; }

  view(name: "map" | "eggs" | "boss" | "party", cut = false) { this.shot(SHOTS[name], name === "eggs" ? 3.2 : 2.2, cut); }

  /** Eggs (one for a delivery, up to three) drop onto the stage at the front of the island. */
  async showEggs(looks: number[]): Promise<void> {
    this.clearEggs();
    this.view("eggs");
    const shown = looks.slice(0, 3);
    shown.forEach((look, i) => {
      const rig = this.makeEgg(look);
      rig.group.position.set(EGG_AT.x + (i - (shown.length - 1) / 2) * EGG_GAP, 7, EGG_AT.z);
      this.eggStage.add(rig.group);
      this.eggs.push(rig);
      void this.wait(i * 0.12).then(() => this.tween(0.55, (k) => { rig.group.position.y = 0.72 + (1 - k) * 6.3; rig.group.scale.set(1 + EASE.hop(k) * 0.05, 1, 1 + EASE.hop(k) * 0.05); }, (k) => 1 - Math.abs(Math.cos(k * Math.PI * 1.5)) * (1 - k)));
    });
    await this.wait(0.8);
  }

  /** What a crew bought arrives: its egg drops, cracks, and the Loudling jumps to where the rules put it. */
  async deliver(look: number, monster: string, tower: Landing | null, hooks: { onPop?: () => void; onLeave?: () => void } = {}, hold = 1.4): Promise<void> {
    await this.showEggs([look]);
    await this.hatch(0, monster, tower, hooks, hold);
  }

  /**
   * Egg `i` cracks, the Loudling pops out (`onPop` is the moment to show its name, `onLeave` the moment to take the
   * name away), then it jumps to its tower. `tower` is where it goes; null for the keep's choir. On a swap the
   * Loudling that stood there hops over to the choir first: nothing a crew has is ever lost.
   */
  async hatch(i: number, monster: string, tower: Landing | null, hooks: { onPop?: () => void; onLeave?: () => void } = {}, hold = 1.7): Promise<void> {
    const m = loudling(monster);
    const egg = this.eggs[i];
    const colour = m?.colour ?? "#ffffff";
    const actor = await this.kit.spawn(m ? modelOf(m, 1) : monster, colour, !!m?.flies);
    if (!egg) { actor.dispose(); return; }
    // the others sink away; the chosen one wobbles, then cracks
    this.eggs.forEach((e, k) => { if (k !== i) void this.tween(0.4, (q) => { e.group.scale.setScalar(1 - q); e.group.position.y = 0.72 - q * 0.6; }, EASE.inOut); });
    const x0 = egg.group.position.x;
    // looking a little under it, so the Loudling stands above its name card
    this.shot({ ...SHOTS.eggs, pos: [x0, SHOTS.eggs.pos[1] - 0.6, SHOTS.eggs.pos[2] + 1.4], look: [x0, 0.35, SHOTS.eggs.look[2]] }, 3.2);
    await this.tween(0.75, (k) => { egg.group.rotation.z = Math.sin(k * Math.PI * 7) * 0.24 * (0.4 + k); egg.group.position.y = 0.72 + EASE.hop((k * 3) % 1) * 0.22; });
    egg.group.rotation.z = 0;
    const at = new THREE.Vector3(x0, 0, EGG_AT.z);
    actor.root.position.copy(at);
    actor.root.scale.setScalar(0.01);
    this.scene.add(actor.root);
    this.hatchling = actor;
    actor.setMood("cheer");
    this.flash = 0.7; this.shake = 0.5;
    this.burst(at.clone().setY(1.2), 46, [colour, "#ffffff", "#ffd166"], 7.5);
    this.ring(at.clone().setY(0.08), colour, 0.5, 5.5, 0.8);
    hooks.onPop?.();
    void this.tween(0.6, (k) => { egg.top.position.y = k * 2.4; egg.top.rotation.z = k * 2.4; egg.top.position.x = k * 1.1; egg.bottom.scale.setScalar(1 - k * 0.999); (egg.top.material as THREE.Material).opacity = 1 - k; }, EASE.out);
    await this.tween(0.5, (k) => { actor.root.scale.setScalar(Math.max(0.01, k) * 1.9); }, EASE.back);
    await this.wait(hold);
    hooks.onLeave?.();
    this.clearEggs();
    // off to its tower
    this.view("map");
    const from = actor.root.position.clone();
    if (tower) {
      const rig = this.ensureTower(tower.index, tower.t);
      if (tower.swap && rig.actor) {
        const old = rig.actor;
        rig.actor = null;
        const was = old.root.getWorldPosition(new THREE.Vector3());
        old.root.removeFromParent();
        old.root.position.copy(was);
        this.scene.add(old.root);
        void this.joinChoir(old, was, old.root.scale.x);
      }
      const to = rig.group.position.clone().setY(rig.top);
      await this.tween(0.85, (k) => {
        actor.root.position.lerpVectors(from, to, k);
        actor.root.position.y += EASE.hop(k) * 5.5;
        actor.root.scale.setScalar(1.9 + (this.sizeOf(tower.t.level) - 1.9) * k);
        actor.root.rotation.y = k * Math.PI * 2;
      }, EASE.inOut);
      this.hatchling = null;
      await this.settle(rig, actor, tower.t, tower.grew, !!tower.swap);
    } else {
      this.hatchling = null;
      await this.joinChoir(actor, from, 1.9);
    }
  }

  /** A Loudling with no tower hops onto the keep's wall and sings from there. Past a wallful, it goes inside. */
  private async joinChoir(actor: Actor, from: THREE.Vector3, scale: number): Promise<void> {
    const seen = this.choir.length < CHOIR_SEEN;
    const slot = this.choirSize++;
    const to = seen ? this.choirSpot(slot) : CASTLE.clone().setY(1.2);
    const colour = loudling(actor.file)?.colour ?? "#ffffff";
    if (seen) this.choir.push(actor);
    await this.tween(0.85, (k) => { actor.root.position.lerpVectors(from, to, k); actor.root.position.y += EASE.hop(k) * 5.5; actor.root.scale.setScalar(scale + ((seen ? 0.9 : 0.05) - scale) * k); }, EASE.inOut);
    this.burst(to, 18, [colour, "#ffffff"], 4);
    if (!seen) { actor.dispose(); return; }
    actor.root.rotation.y = -Math.PI / 2;
    actor.shadowOn(false);
    actor.setMood("idle");
  }

  /** An Echo Bell on its arch drops over the end of the road and rings once. `show` = with the camera on it. */
  async addBell(show = true): Promise<void> {
    const i = this.bells.length;
    if (i >= BELL_U.length) return;
    const c = this.curve.getPointAt(BELL_U[i]), tan = this.curve.getTangentAt(BELL_U[i]);
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.9 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffa200, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.4 });
    // the posts stand clear of the road, and the arch is tall enough for a Snorer to walk under
    const half = ROAD_W / 2 + 0.45, high = 4.3;
    for (const dx of [-half, half]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, high, 8), wood); post.position.set(dx, high / 2, 0); g.add(post); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.6, 0.24, 0.3), wood); beam.position.y = high; g.add(beam);
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k <= 12; k++) { const a = k / 12; pts.push(new THREE.Vector2(0.16 + 0.56 * Math.pow(a, 1.8) + (a > 0.9 ? 0.08 : 0), 1.0 * (1 - a))); }
    const bell = new THREE.Group();
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), gold); body.position.y = -1.06;
    const clap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), wood); clap.position.y = -1.08;
    bell.add(body, clap); bell.position.y = high - 0.1; bell.name = "bell";
    g.add(bell);
    g.position.set(c.x, 0, c.z);
    // across the road
    g.rotation.y = Math.atan2(tan.x, tan.z);
    this.island.add(g);
    this.bells.push(g); this.bellSwing.push(0);
    if (!show) return;
    // from back along the road, so the arch is seen face on with the keep behind it
    this.shot({ pos: [c.x - tan.x * 10.5 + tan.z * 2.2, 5.4, c.z - tan.z * 10.5 - tan.x * 2.2], look: [c.x, 2.9, c.z], fov: 36, shift: 0 }, 3.2);
    await this.tween(0.6, (k) => { g.position.y = (1 - k) * 9; }, (k) => 1 - Math.abs(Math.cos(k * Math.PI * 1.5)) * (1 - k));
    this.bellSwing[i] = 1.4;
    this.flash = 0.35; this.shake = 0.4;
    this.ring(g.position.clone().setY(3.4), "#ffd166", 0.5, 7, 0.9, false);
    this.burst(g.position.clone().setY(3.4), 34, ["#ffd166", "#ffffff", "#fff3c4"], 6.5);
    await this.wait(1.25);
    this.view("map");
  }

  /** The Double Drum rolls in at the front of the island, to beat through the next wave. */
  async addDrum(show = true): Promise<void> {
    if (!this.drum) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.95, 28), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.6 }));
      body.position.y = 0.62;
      const skin = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 28), new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.8 }));
      skin.position.y = 1.12; skin.name = "skin";
      const rimM = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffa200, emissiveIntensity: 0.5, roughness: 0.4 });
      for (const y of [0.16, 1.08]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.09, 8, 28), rimM); rim.rotation.x = Math.PI / 2; rim.position.y = y; g.add(rim); }
      g.add(body, skin);
      g.position.copy(DRUM_AT);
      g.rotation.x = -0.12;
      this.island.add(g);
      this.drum = g;
    }
    const g = this.drum;
    this.drumOn = true;
    g.visible = true;
    if (!show) { g.scale.setScalar(1); return; }
    this.shot({ pos: [DRUM_AT.x, 4.4, DRUM_AT.z + 8], look: [DRUM_AT.x, 1.1, DRUM_AT.z], fov: 36, shift: 0 }, 3.2);
    await this.tween(0.6, (k) => { g.position.y = (1 - k) * 8; g.scale.setScalar(1); }, (k) => 1 - Math.abs(Math.cos(k * Math.PI * 1.5)) * (1 - k));
    for (let n = 0; n < 2; n++) { this.beat(); await this.wait(0.42); }
    await this.wait(0.5);
    this.view("map");
  }

  private beat() {
    if (!this.drum) return;
    this.drumBeat = 1;
    this.shake = Math.max(this.shake, this.calm ? 0 : this.waveDone ? 0.1 : 0.35);
    this.ring(this.drum.position.clone().setY(1.2), "#ffd166", 0.8, 6.5, 0.6);
    this.ring(this.drum.position.clone().setY(1.2), "#e63946", 0.5, 4, 0.5);
  }

  /** Put the towers as the game has them, with no show: for a game that is picked up part-way, and the pictures. */
  async setTowers(towers: Tower[]): Promise<void> {
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      const rig = this.ensureTower(i, t);
      if (rig.actor && rig.monster === t.monster && rig.level === t.level) continue;
      const m = loudling(t.monster);
      const actor = await this.kit.spawn(m ? modelOf(m, t.level) : t.monster, m?.colour ?? "#ffffff", !!m?.flies);
      rig.group.scale.setScalar(1);
      this.seat(rig, actor, t);
    }
  }

  /**
   * Run one wave: the Hushlings walk the road, every tower sings to the ones the rules gave it, the rest sit down
   * by the castle. Resolves when the road is empty.
   */
  async runWave(wave: Wave, hooks: { onWake?: (i: number, by: number) => void; onSleep?: (i: number) => void } = {}): Promise<void> {
    this.waveAt = 0.15;
    this.waveHooks = hooks;
    const n = wave.hush.length;
    const actors = await Promise.all(wave.hush.map((h) => { const m = loudling(h.look); return this.kit.spawn(m ? modelOf(m, 1) : h.look, m?.colour ?? "#ffffff", !!m?.flies); }));
    // the whole wave takes about the same time however many walk: a little faster when there are many
    const gap = n > 12 ? 0.34 : n > 8 ? 0.42 : 0.55;
    const speed = (this.roadLen / (this.calm ? 9.5 : 7.5)) / this.roadLen;
    this.doorOpen = 1.6;
    wave.hush.forEach((h, i) => {
      const a = actors[i];
      a.setAwake(0);
      a.root.scale.setScalar(0.01);
      a.root.position.copy(this.curve.getPointAt(0));
      this.scene.add(a.root);
      const at = h.by === null ? 2 : h.by === -2 ? BELL_U[i % Math.max(1, this.bells.length)] ?? 0.93 : h.by < 0 ? 0.84 : Math.max(0.03, (this.towers[h.by] ? this.pads[this.towers[h.by].pad]?.u ?? 0.5 : 0.5) - 0.012 + (i % 3) * 0.012);
      const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.zTex, transparent: true, depthWrite: false, toneMapped: false }));
      z.scale.set(0.62, 0.62, 1); z.position.set(0.3, 1.32, 0); z.name = "zzz";
      a.root.add(z);
      this.walkers.push({ actor: a, u: 0, speed, by: h.by, at, state: "wait", delay: i * gap, size: TALL[h.size] ?? SMALL, home: new THREE.Vector3(), t: 0, index: i, from: new THREE.Vector3() });
    });
    // the Double Drum beats the whole wave through, then it is used up
    const drumming = wave.drum && this.drumOn;
    if (drumming) this.beat();
    await new Promise<void>((done) => { this.waveDone = done; this.drumClock = drumming ? 0.55 : -1; });
    this.waveHooks = {};
    this.drumClock = -1;
    if (drumming && this.drum) {
      const g = this.drum;
      this.drumOn = false;
      void this.tween(0.5, (k) => g.scale.setScalar(Math.max(0.01, 1 - k)), EASE.inOut).then(() => { if (!this.drumOn) g.visible = false; });
    }
  }

  /** The Big Hush rises behind its doorway. */
  async bossRise(): Promise<void> {
    this.view("boss");
    if (!this.boss) {
      const b = await this.kit.spawn(BIG_HUSH.id, BIG_HUSH.colour, true);
      b.setAwake(0);
      b.root.position.set(DOOR.x - 0.6, -9, DOOR.z - 2.5);
      b.root.rotation.y = Math.PI / 2.6;
      b.root.scale.setScalar(7.5);
      b.shadowOn(false);
      this.scene.add(b.root);
      this.boss = b;
    }
    const b = this.boss;
    this.shake = 0.8;
    await this.tween(1.6, (k) => { b.root.position.y = -9 + k * 9.6; }, EASE.out);
  }

  /** The towers sing at the Big Hush. `hit` = the crew's answer was right: it gets some of its colour back. */
  async bossSing(hit: boolean, crew: number, share: number): Promise<void> {
    this.view("boss");
    const target = this.tmp.set(DOOR.x - 0.4, 5.2, DOOR.z - 2.2).clone();
    const colour = this.opts.crews[crew] ?? "#ffffff";
    const singers = this.towers.filter((t) => t.actor && (hit ? true : t.crew === crew));
    singers.forEach((t, i) => {
      void this.wait(i * 0.07).then(() => {
        t.actor!.setMood("sing"); t.actor!.pulse();
        const from = t.group.position.clone().setY(t.top + 0.8);
        this.ring(from, this.opts.crews[t.crew] ?? colour, 0.4, 2.6, 0.55);
        if (hit) void this.note(from, target, this.opts.crews[t.crew] ?? colour, 0.7);
      });
    });
    await this.wait(0.75 + singers.length * 0.07);
    if (hit) {
      this.bossTarget = Math.min(0.85, this.bossTarget + share);
      this.boss?.pulse(1.4);
      this.flash = 0.5; this.shake = 0.9;
      this.burst(target, 50, [colour, "#ffffff", BIG_HUSH.colour], 9);
      this.ring(target, colour, 1, 12, 0.9, false);
    } else {
      this.boss?.pulse(0.5);
    }
    await this.wait(0.9);
    for (const t of this.towers) t.actor?.setMood("idle");
  }

  /** The class's voice while it shouts (0..1): the Heart throws rings. */
  voice(level: number) { this.voiceLevel = Math.max(0, Math.min(1, level)); }

  /** The shout landed: the Big Hush wakes, and everyone asleep with it. Then the party. */
  async wakeAll(): Promise<void> {
    this.voiceLevel = 0;
    this.view("boss");
    const b = this.boss;
    this.flash = 1; this.shake = 1.2;
    this.heartKick = 1.5;
    this.bossTarget = 1;
    if (b) {
      b.setMood("dance");
      this.burst(this.tmp.set(DOOR.x, 6, DOOR.z - 2).clone(), 90, ["#ffd166", "#ff4fd8", "#39e6ff", "#7cff6b", "#ffffff"], 12);
    }
    this.sleepers.forEach((w, i) => {
      void this.wait(0.25 + i * 0.08).then(() => {
        w.state = "party"; w.actor.setMood("dance");
        this.dropZzz(w);
        void this.tween(0.5, (k) => w.actor.setAwake(k));
        this.burst(w.actor.root.position.clone().setY(1), 10, [loudling(w.actor.file)?.colour ?? "#ffffff", "#ffffff"], 4);
        this.party.push(w);
      });
    });
    this.sleepers = [];
    await this.wait(1.8);
    this.startParty();
    await this.wait(1.2);
  }

  /** Everyone dances and the sky is full of paper. */
  startParty() {
    this.partying = true;
    this.view("party");
    for (const t of this.towers) t.actor?.setMood("dance");
    for (const c of this.choir) c.setMood("dance");
    for (const w of this.party) w.actor.setMood("dance");
    this.boss?.setMood("dance");
  }

  /** Where egg `i` is on the screen, as 0..1 of the picture (for the button drawn over it). Null when there is none. */
  eggOnScreen(i: number): { x: number; y: number } | null {
    const e = this.eggs[i];
    if (!e) return null;
    const v = this.tmp.copy(e.group.position).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }

  /** For the tests and the pictures: where things stand. */
  census() {
    return {
      towers: this.towers.filter((t) => t.actor).length, walking: this.walkers.length, party: this.party.length, sleepers: this.sleepers.length,
      choir: this.choir.length, bells: this.bells.length, drum: this.drumOn, eggs: this.eggs.length, boss: this.boss ? Math.round(this.bossAwake * 100) / 100 : null,
      real: this.towers.filter((t) => t.actor?.real).length, theme: this.theme,
    };
  }

  // ------------------------------------------------------------------ building the island

  protected build() {
    const th = THEMES[this.theme];
    this.scene.background = skyTexture(th.top, th.low);
    this.scene.fog = new THREE.Fog(th.fog, 48, 120);
    this.scene.add(new THREE.HemisphereLight(th.sky, th.ground, th.hemi));
    const sun = new THREE.DirectionalLight(th.sun, th.sunPower); sun.position.set(-9, 16, 12); this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(10, 6, -8); this.scene.add(fill);
    this.scene.add(this.island);

    // the sea
    const sea = new THREE.Mesh(new THREE.CircleGeometry(160, 48), new THREE.MeshStandardMaterial({ color: th.water, roughness: 0.35, metalness: 0.1 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -0.62;
    this.scene.add(sea);

    // the road: a ribbon along the curve
    const N = 160, pos: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const p = this.curve.getPointAt(u), tan = this.curve.getTangentAt(u);
      const nx = -tan.z, nz = tan.x;
      pos.push(p.x + nx * ROAD_W / 2, 0.035, p.z + nz * ROAD_W / 2, p.x - nx * ROAD_W / 2, 0.035, p.z - nz * ROAD_W / 2);
      uv.push(0, u * this.roadLen / 3.2, 1, u * this.roadLen / 3.2);
      if (i < N) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    roadGeo.setIndex(ix); roadGeo.computeVertexNormals();
    const road = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.95, side: THREE.DoubleSide }));
    this.island.add(road);

    // the tower places: evenly along the road, on alternate sides, the crews taking turns
    const total = this.opts.crews.length * this.opts.padsPer;
    for (let p = 0; p < total; p++) {
      const u = 0.115 + (p + 0.5) / total * 0.74;
      const c = this.curve.getPointAt(u), tan = this.curve.getTangentAt(u);
      const side = p % 2 ? 1 : -1;
      const at = new THREE.Vector3(c.x - tan.z * side * 2.25, 0, c.z + tan.x * side * 2.25);
      const crew = p % this.opts.crews.length;
      const marker = new THREE.Group();
      const colour = new THREE.Color(this.opts.crews[crew]);
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 28), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05;
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.62, 28), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.22, toneMapped: false }));
      inner.rotation.x = -Math.PI / 2; inner.position.y = 0.045;
      marker.add(disc, inner);
      marker.position.copy(at);
      this.island.add(marker);
      this.pads.push({ pos: at, u, crew, marker });
    }

    // the Echo Heart above the castle
    this.heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffc94a, emissiveIntensity: 2.2 * th.glow, roughness: 0.2 }));
    this.heart.position.set(CASTLE.x, 9.4, CASTLE.z);
    this.scene.add(this.heart);
    this.heartLight.position.copy(this.heart.position);
    this.scene.add(this.heartLight);

    // the Hush's doorway: a dark ring with a slow swirl in it
    const ringM = new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.6, emissive: 0x3b2a6a, emissiveIntensity: 0.6 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.42, 10, 28), ringM);
    arch.position.y = 2.1;
    const sc = document.createElement("canvas"); sc.width = sc.height = 128;
    const sg = sc.getContext("2d")!;
    const grad = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "#0a0814"); grad.addColorStop(0.6, "#241a44"); grad.addColorStop(1, "#5b46a8");
    sg.fillStyle = grad; sg.beginPath(); sg.arc(64, 64, 62, 0, Math.PI * 2); sg.fill();
    sg.strokeStyle = "rgba(160,140,255,0.55)"; sg.lineWidth = 3;
    for (let a = 0; a < 3; a++) { sg.beginPath(); for (let k = 0; k < 60; k++) { const r = 6 + k * 0.95, an = a * 2.1 + k * 0.16; sg.lineTo(64 + Math.cos(an) * r, 64 + Math.sin(an) * r); } sg.stroke(); }
    const swirlT = new THREE.CanvasTexture(sc); swirlT.colorSpace = THREE.SRGBColorSpace;
    this.doorSwirl = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), new THREE.MeshBasicMaterial({ map: swirlT, transparent: true, side: THREE.DoubleSide }));
    this.doorSwirl.position.y = 2.1;
    this.door.add(arch, this.doorSwirl);
    this.door.position.copy(DOOR);
    this.door.rotation.y = Math.PI / 2 - 0.12;
    this.scene.add(this.door);

    this.scene.add(this.eggStage);
    this.view("map", true);
  }

  protected async load() {
    const gltf = await new GLTFLoader().loadAsync(`${this.assets}/monsters/keep-kit.glb`).catch(() => null);
    if (gltf) for (const piece of [...gltf.scene.children]) this.pieces.set(piece.name, piece);
    this.buildIsland();
    // every model in the background, the Big Hush last, so no wave waits on the network
    void this.kit.warm(MODEL_FILES);
  }

  private piece(name: string): THREE.Object3D | null {
    const p = this.pieces.get(name);
    return p ? p.clone() : null;
  }

  private buildIsland() {
    const th = THEMES[this.theme];
    const road = this.curve.getSpacedPoints(90);
    const nearRoad = (x: number, z: number) => { let d = 1e9; for (const p of road) d = Math.min(d, Math.hypot(p.x - x, p.z - z)); return d; };
    const nearPad = (x: number, z: number) => { let d = 1e9; for (const p of this.pads) d = Math.min(d, Math.hypot(p.pos.x - x, p.pos.z - z)); return d; };
    const tiles: [number, number][] = [];
    const R = 2 / Math.sqrt(3);
    for (let row = -6; row <= 6; row++) {
      for (let col = -10; col <= 10; col++) {
        const x = col * 2 + (row & 1 ? 1 : 0), z = row * 1.5 * R;
        const edge = (x / 18.6) ** 2 + (z / 9.6) ** 2;
        if (edge > 1 + (this.rnd() - 0.5) * 0.12) continue;
        tiles.push([x, z]);
      }
    }
    const grass = this.pieces.get("hex_grass");
    let top = 0;
    if (grass) {
      let mesh: THREE.Mesh | null = null;
      grass.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
      if (mesh) {
        const src = mesh as THREE.Mesh;
        src.geometry.computeBoundingBox();
        top = src.geometry.boundingBox!.max.y;
        const mat = (src.material as THREE.MeshStandardMaterial).clone();
        mat.color.set(th.tile);
        const inst = new THREE.InstancedMesh(src.geometry, mat, tiles.length);
        const d = new THREE.Object3D();
        tiles.forEach(([x, z], i) => { d.position.set(x, -top, z); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); });
        inst.instanceMatrix.needsUpdate = true;
        this.island.add(inst);
      }
    } else {
      // no scenery file: a plain green island, so the game still plays
      const flat = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 0.6, 40), new THREE.MeshStandardMaterial({ color: 0x8fcf5a, roughness: 0.9 }));
      flat.scale.z = 0.52; flat.position.y = -0.3;
      this.island.add(flat);
    }

    const put = (name: string, x: number, z: number, s = 1, ry = 0, y = 0) => {
      const o = this.piece(name);
      if (!o) return null;
      o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry;
      o.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh) (mesh.material as THREE.MeshStandardMaterial).color?.set(th.grass); });
      this.island.add(o);
      return o;
    };

    // the castle and its gate
    put("building_castle_blue", CASTLE.x, CASTLE.z, 2.1, -Math.PI / 2);
    // scenery: big things at the back, small things anywhere clear of the road, the towers and the eggs
    const back = ["mountain_A_grass_trees", "mountain_B_grass", "mountain_C_grass_trees", "hills_A_trees", "hills_C_trees"];
    const small = ["tree_single_A", "tree_single_B", "trees_A_medium", "trees_B_small", "trees_B_large", "rock_single_A", "rock_single_C", "rock_single_E", "hill_single_A", "trees_A_large", "hills_B"];
    for (const [x, z] of tiles) {
      const clear = nearRoad(x, z) > 2.4 && nearPad(x, z) > 2.1 && Math.hypot(x - CASTLE.x, z - CASTLE.z) > 3.4 && Math.hypot(x - EGG_AT.x, z - EGG_AT.z) > 3.6 && Math.hypot(x - DOOR.x, z - DOOR.z) > 3
        && Math.hypot(x - DRUM_AT.x, z - DRUM_AT.z) > 2.2;
      if (!clear) continue;
      const r = this.rnd();
      if (z < -5.2 && r < 0.62) put(back[Math.floor(this.rnd() * back.length)], x, z, 1.25 + this.rnd() * 0.5, Math.floor(this.rnd() * 6) * Math.PI / 3);
      else if (z < 4.6 && r < 0.36) put(small[Math.floor(this.rnd() * small.length)], x + (this.rnd() - 0.5) * 0.5, z + (this.rnd() - 0.5) * 0.5, 0.95 + this.rnd() * 0.5, this.rnd() * 6.28);
      else if (z >= 4.6 && r < 0.14) put(small[5 + Math.floor(this.rnd() * 3)], x, z, 0.8, this.rnd() * 6.28);
    }
    for (let i = 0; i < 5; i++) {
      const c = put(i % 2 ? "cloud_big" : "cloud_small", -22 + i * 11 + this.rnd() * 4, -9 - this.rnd() * 7, 2.2 + this.rnd() * 1.4, this.rnd() * 6.28, 9 + this.rnd() * 4);
      if (c) { this.island.remove(c); this.scene.add(c); this.clouds.push(c); }
    }
    // a little stage for the eggs
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.05, 0.2, 40), new THREE.MeshStandardMaterial({ color: 0xe8c98a, roughness: 0.9 }));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.14, 8, 40), new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffb300, emissiveIntensity: 0.5, roughness: 0.5 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.1;
    stage.add(rim);
    stage.position.set(EGG_AT.x, 0.1, EGG_AT.z);
    stage.scale.setScalar(0.001);
    this.eggPad = stage;
    this.island.add(stage);
  }

  // ------------------------------------------------------------------ towers

  private sizeOf(level: number) { return level >= 3 ? 2.0 : level === 2 ? 1.65 : 1.3; }

  private ensureTower(index: number, t: Tower): TowerRig {
    let rig = this.towers[index];
    if (rig) return rig;
    const pad = this.pads[t.pad] ?? this.pads[this.pads.length - 1];
    const group = new THREE.Group();
    group.position.copy(pad.pos);
    const base = this.piece(`building_tower_base_${KIT_COLOUR[t.crew % KIT_COLOUR.length]}`);
    let top = 2.2;
    if (base) {
      base.scale.setScalar(1.45);
      group.add(base);
      top = new THREE.Box3().setFromObject(base).max.y - 0.02;
    } else {
      const block = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0xa9adb8, roughness: 0.9 }));
      block.position.y = 1.1; group.add(block);
    }
    const stars: THREE.Sprite[] = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, color: 0xffd166, transparent: true, depthWrite: false, toneMapped: false }));
      s.scale.setScalar(0.42); s.visible = false;
      group.add(s); stars.push(s);
    }
    group.scale.setScalar(0.01);
    this.island.add(group);
    pad.marker.visible = true;
    rig = { crew: t.crew, pad: t.pad, group, actor: null, level: 0, monster: "", stars, top };
    this.towers[index] = rig;
    return rig;
  }

  private seat(rig: TowerRig, actor: Actor, t: Tower) {
    rig.actor?.dispose();
    rig.actor = actor; rig.level = t.level; rig.monster = t.monster;
    actor.root.position.set(0, rig.top, 0);
    actor.root.scale.setScalar(this.sizeOf(t.level));
    // every Loudling looks down the road, to where the Hushlings come from
    const pad = this.pads[rig.pad];
    const look = this.curve.getPointAt(Math.max(0, (pad?.u ?? 0.5) - 0.08));
    actor.root.rotation.y = Math.atan2(look.x - rig.group.position.x, look.z - rig.group.position.z);
    actor.shadowOn(false);
    actor.setMood("idle");
    rig.group.add(actor.root);
    rig.stars.forEach((s, i) => { s.visible = i < t.level; });
  }

  /** The hatchling lands: a new tower pops out of the ground, or the tower's Loudling grows. */
  private async settle(rig: TowerRig, arrived: Actor, t: Tower, grew: boolean, swap = false) {
    const colour = this.opts.crews[t.crew] ?? "#ffffff";
    const at = rig.group.position.clone();
    if (!grew) {
      this.seat(rig, arrived, t);
      this.ring(at.clone().setY(0.08), colour, 0.6, 5, 0.7);
      this.burst(at.clone().setY(rig.top + 0.6), 30, [colour, "#ffffff", "#ffd166"], 6);
      // a new tower pops out of the ground; one that changes hands only bounces
      if (swap) await this.tween(0.4, (k) => rig.group.scale.setScalar(1 + EASE.hop(k) * 0.12));
      else await this.tween(0.5, (k) => rig.group.scale.setScalar(Math.max(0.01, k)), EASE.back);
      return;
    }
    // it joins the Loudling already there, which grows (and from size 2 shows its grown-up model)
    arrived.dispose();
    const m = loudling(rig.monster || t.monster);
    const next = await this.kit.spawn(m ? modelOf(m, t.level) : t.monster, m?.colour ?? "#ffffff", !!m?.flies);
    const from = this.sizeOf(rig.level || 1), to = this.sizeOf(t.level);
    this.seat(rig, next, t);
    next.setMood("cheer");
    this.flash = 0.45; this.shake = 0.5;
    this.ring(at.clone().setY(rig.top + 0.1), colour, 0.6, 6, 0.8);
    this.ring(at.clone().setY(0.08), "#ffd166", 0.6, 4, 0.6);
    this.burst(at.clone().setY(rig.top + 1), 44, [colour, m?.colour ?? "#ffffff", "#ffd166"], 7);
    await this.tween(0.7, (k) => next.root.scale.setScalar(from + (to - from) * k), EASE.back);
    next.setMood("idle");
  }

  private choirSpot(i: number): THREE.Vector3 {
    const a = -0.9 + (i % 6) * 0.36;
    return new THREE.Vector3(CASTLE.x - 2.6 - Math.floor(i / 6) * 0.9, 0, CASTLE.z + Math.sin(a) * 3.2);
  }

  // ------------------------------------------------------------------ eggs

  private makeEgg(look: number): EggRig {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; const r = Math.sin(a) * (0.5 + 0.09 * Math.cos(a)); pts.push(new THREE.Vector2(r, -Math.cos(a) * 0.68)); }
    const tex = eggTexture(look);
    const mat = () => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, transparent: true });
    // two halves of one egg, so it can crack open: the lower half and the upper half of the same outline
    const bottom = new THREE.Mesh(new THREE.LatheGeometry(pts.slice(0, 10), 28), mat());
    const top = new THREE.Mesh(new THREE.LatheGeometry(pts.slice(9), 28), mat());
    const group = new THREE.Group();
    group.add(bottom, top);
    return { group, top, bottom, look, phase: this.rnd() * 6 };
  }

  private clearEggs() {
    for (const e of this.eggs) {
      e.group.removeFromParent();
      e.top.geometry.dispose(); e.bottom.geometry.dispose();
      const m = e.top.material as THREE.MeshStandardMaterial;
      m.map?.dispose(); m.dispose(); (e.bottom.material as THREE.Material).dispose();
    }
    this.eggs = [];
  }

  // ------------------------------------------------------------------ every frame

  private partySpot(w: Walker): THREE.Vector3 {
    // off the road, on the side away from the nearest tower, a little further on
    const u = Math.min(0.96, w.u + 0.02);
    const c = this.curve.getPointAt(u), tan = this.curve.getTangentAt(u);
    const side = (w.index % 2 ? 1 : -1) * (this.rnd() > 0.5 ? 1 : -1);
    const out = 1.5 + this.rnd() * 1.3;
    return new THREE.Vector3(c.x - tan.z * side * out, 0, c.z + tan.x * side * out);
  }

  private dropZzz(w: Walker) {
    const z = w.actor.root.getObjectByName("zzz") as THREE.Sprite | undefined;
    if (!z) return;
    z.removeFromParent(); z.material.dispose();
  }

  private sleepSpot(i: number): THREE.Vector3 {
    const a = -1.1 + (i % 9) * 0.28, r = 2.5 + Math.floor(i / 9) * 0.95;
    return new THREE.Vector3(CASTLE.x - 0.4 - Math.cos(a) * r, 0, CASTLE.z + Math.sin(a) * r * 1.25);
  }

  private wake(w: Walker) {
    const m = loudling(w.actor.file);
    const colour = m?.colour ?? "#ffffff";
    const here = w.actor.root.position.clone();
    const sing = (from: THREE.Vector3, col: string, actor: Actor | null) => {
      actor?.setMood("sing"); actor?.pulse();
      this.ring(from, col, 0.4, 3.4, 0.6);
      void this.note(from, here.clone().setY(1), col, 0.32).then(() => {
        void this.tween(0.4, (k) => w.actor.setAwake(k));
        w.actor.setMood("cheer"); w.actor.pulse(1.2);
        this.burst(here.clone().setY(1), w.size > SMALL ? 26 : 16, [colour, col, "#ffffff"], 5.5);
        this.ring(here.clone().setY(0.08), colour, 0.4, 2.6, 0.5);
        this.waveHooks.onWake?.(w.index, w.by ?? -1);
      });
      if (actor) void this.wait(0.7).then(() => { if (actor.mood === "sing") actor.setMood("idle"); });
    };
    if (w.by !== null && w.by >= 0 && this.towers[w.by]) {
      const t = this.towers[w.by];
      sing(t.group.position.clone().setY(t.top + 0.9), this.opts.crews[t.crew] ?? "#ffffff", t.actor);
    } else if (w.by === -2 && this.bells.length) {
      // an Echo Bell: the bells take turns
      const b = w.index % this.bells.length;
      this.bellSwing[b] = 1.2;
      sing(this.bells[b].position.clone().setY(3.4), "#ffd166", null);
    } else if (w.by === -1 && this.choir.length) {
      const c = this.choir[w.index % this.choir.length];
      sing(c.root.position.clone().setY(1.2), loudling(c.file)?.colour ?? "#ffd166", c);
    } else {
      this.heartKick = 1;
      sing(this.heart.position.clone(), "#ffd166", null);
    }
    w.state = "woken"; w.t = 0;
    this.dropZzz(w);
    w.from.copy(here);
    w.home.copy(this.partySpot(w));
  }

  protected tick(dt: number) {
    const t = this.t;
    // the Heart turns and breathes; the doorway swirls
    this.heartKick = Math.max(0, this.heartKick - dt * 1.6);
    this.heart.rotation.y += dt * 0.9;
    this.heart.position.y = 9.4 + Math.sin(t * 1.4) * 0.25;
    const glow = this.heartGlow + this.heartKick * 1.4 + this.voiceLevel * 1.6;
    (this.heart.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.0 * THEMES[this.theme].glow * glow;
    this.heart.scale.setScalar(1 + this.heartKick * 0.25 + this.voiceLevel * 0.3);
    this.heartLight.intensity = 30 * glow;
    this.doorOpen = damp(this.doorOpen, this.partying ? 0 : 1, 1.2, dt);
    this.doorSwirl.rotation.z -= dt * 0.7 * this.doorOpen;
    this.door.scale.setScalar(Math.max(0.001, Math.min(1.15, this.doorOpen)));
    for (const c of this.clouds) { c.position.x += dt * 0.35; if (c.position.x > 34) c.position.x = -34; }

    // the tower places of the crew whose turn it is
    this.pads.forEach((p, i) => {
      const on = p.crew === this.activeCrew && !this.towers.some((tw) => tw && tw.pad === i);
      const s = on ? 1.1 + Math.sin(t * 5) * 0.14 : 1;
      p.marker.scale.set(s, 1, s);
    });

    for (const tw of this.towers) {
      if (!tw) continue;
      tw.actor?.update(dt, t);
      tw.stars.forEach((s, i) => { if (!s.visible) return; const a = t * 1.6 + i * (Math.PI * 2 / Math.max(1, tw.level)); s.position.set(Math.cos(a) * 1.05, tw.top + 0.25 + Math.sin(t * 2 + i) * 0.08, Math.sin(a) * 1.05); });
    }
    for (const c of this.choir) c.update(dt, t);
    this.bells.forEach((g, i) => {
      this.bellSwing[i] = Math.max(0, this.bellSwing[i] - dt * 1.1);
      const bell = g.getObjectByName("bell");
      if (bell) bell.rotation.z = Math.sin(t * 11) * 0.5 * this.bellSwing[i];
    });
    if (this.drum && this.drum.visible) {
      this.drumBeat = Math.max(0, this.drumBeat - dt * 4);
      if (this.drumOn) this.drum.scale.set(1 + this.drumBeat * 0.1, 1 - this.drumBeat * 0.12, 1 + this.drumBeat * 0.1);
      if (this.drumClock >= 0) { this.drumClock -= dt; if (this.drumClock <= 0) { this.drumClock = 0.55; this.beat(); } }
    }
    this.hatchling?.update(dt, t);
    for (const e of this.eggs) e.group.rotation.y = Math.sin(t * 1.8 + e.phase) * 0.22;
    this.eggPadK = damp(this.eggPadK, this.eggs.length || this.hatchling ? 1 : 0, 7, dt);
    if (this.eggPad) { this.eggPad.scale.set(Math.max(0.001, this.eggPadK), 1, Math.max(0.001, this.eggPadK)); this.eggPad.visible = this.eggPadK > 0.01; }

    // the Big Hush
    if (this.boss) {
      this.bossAwake = damp(this.bossAwake, this.bossTarget, 2.2, dt);
      this.boss.setAwake(this.bossAwake);
      this.boss.update(dt, t);
    }

    // the class's voice: rings from the Heart
    if (this.voiceLevel > 0.08) {
      this.voiceClock -= dt;
      if (this.voiceClock <= 0) { this.voiceClock = 0.34 - this.voiceLevel * 0.2; this.ring(this.heart.position, "#ffd166", 0.8, 6 + this.voiceLevel * 14, 0.8, false); }
    }

    // the wave: the camera keeps to the front of those still asleep, close enough to see who wakes
    if (this.waveDone && this.walkers.length) {
      let lead = -1;
      for (const w of this.walkers) if (w.state === "walk") lead = Math.max(lead, w.u);
      if (lead >= 0) this.waveAt = damp(this.waveAt, Math.min(0.88, Math.max(0.15, lead - 0.05)), 1.4, dt);
      const f = this.curve.getPointAt(this.waveAt);
      this.shot({ pos: [f.x * 0.82, 12.2, f.z * 0.4 + 15.2], look: [f.x * 0.9, 0.7, f.z * 0.45 + 0.3], fov: 40, shift: 0 }, 1.5);
    }
    let busy = false;
    for (const w of this.walkers) {
      w.actor.update(dt, t);
      if (w.state === "gone") continue;
      if (w.state === "wait") {
        busy = true;
        w.delay -= dt;
        if (w.delay <= 0) { w.state = "walk"; w.actor.setMood("sleepwalk"); void this.tween(0.35, (k) => w.actor.root.scale.setScalar(Math.max(0.01, k) * w.size), EASE.back); }
        continue;
      }
      if (w.state === "walk") {
        busy = true;
        w.u = Math.min(1, w.u + w.speed * dt);
        const p = this.curve.getPointAt(w.u), tan = this.curve.getTangentAt(Math.min(0.999, w.u));
        // two files on the road, so they do not walk through each other
        const lane = (w.index % 2 ? 0.34 : -0.34);
        w.actor.root.position.set(p.x - tan.z * lane, 0, p.z + tan.x * lane);
        w.actor.root.rotation.y = Math.atan2(tan.x, tan.z);
        if (w.by !== null && w.u >= w.at) this.wake(w);
        else if (w.u >= 0.985) {
          // got past: sits down by the castle, still asleep
          w.state = "sleep"; w.t = 0;
          w.from.copy(w.actor.root.position);
          w.home.copy(this.sleepSpot(this.sleepSeat++ % 18));
          this.sleepers.push(w);
          this.waveHooks.onSleep?.(w.index);
        }
        continue;
      }
      if (w.state === "woken") {
        // a beat on the spot, then it skips off the road to dance
        w.t += dt;
        if (w.t < 0.75) { busy = true; continue; }
        const k = Math.min(1, (w.t - 0.75) / 0.6);
        w.actor.root.position.lerpVectors(w.from, w.home, EASE.inOut(k));
        w.actor.root.position.y = EASE.hop(k) * 0.9;
        if (k >= 1) { w.state = "party"; w.actor.setMood("dance"); w.actor.root.rotation.y = this.rnd() * 6.28; this.party.push(w); }
        else busy = true;
        continue;
      }
      if (w.state === "sleep") {
        w.t += dt;
        const k = Math.min(1, w.t / 0.8);
        w.actor.root.position.lerpVectors(w.from, w.home, EASE.inOut(k));
        if (k >= 1 && w.actor.mood !== "sleep") { w.actor.setMood("sleep"); w.actor.root.rotation.y = -Math.PI / 2; }
        if (k < 1) busy = true;
      }
    }
    if (this.waveDone && !busy && this.walkers.length) {
      // the road is empty: the wave is over. Dancers and sleepers stay; the list is theirs now.
      this.walkers = [];
      const done = this.waveDone; this.waveDone = null;
      this.trimParty();
      this.trimSleepers();
      done();
    }
    for (const w of this.party) if (!this.walkers.includes(w)) w.actor.update(dt, t);
    for (const w of this.sleepers) if (!this.walkers.includes(w)) w.actor.update(dt, t);

    if (this.partying) {
      this.fireworks -= dt;
      if (this.fireworks <= 0) {
        this.fireworks = this.calm ? 1.1 : 0.45;
        this.burst(this.tmp2.set(-12 + Math.random() * 24, 6 + Math.random() * 5, -4 + Math.random() * 7).clone(), 26, ["#ffd166", "#ff4fd8", "#39e6ff", "#7cff6b", "#ffffff"], 6);
      }
      for (const tw of this.towers) if (tw?.actor && Math.random() < dt * 0.6) this.ring(tw.group.position.clone().setY(tw.top + 0.8), this.opts.crews[tw.crew] ?? "#ffffff", 0.4, 2.4, 0.5);
    }
  }

  /** The party never grows past what a classroom laptop draws easily: the first to arrive wave and go. */
  private trimParty() {
    const max = 14;
    while (this.party.length > max) {
      const w = this.party.shift()!;
      w.state = "gone";
      void this.tween(0.5, (k) => w.actor.root.scale.setScalar(Math.max(0.01, (1 - k)) * w.size), EASE.inOut).then(() => w.actor.dispose());
    }
  }

  /** Nor do the sleepers pile up without end: the first to sit down are carried inside, to be woken with the rest. */
  private trimSleepers() {
    while (this.sleepers.length > SLEEPERS_SEEN) {
      const w = this.sleepers.shift()!;
      w.state = "gone";
      const from = w.actor.root.position.clone();
      void this.tween(0.6, (k) => { w.actor.root.position.lerpVectors(from, CASTLE, k); w.actor.root.scale.setScalar(Math.max(0.01, (1 - k)) * w.size); }, EASE.inOut).then(() => w.actor.dispose());
    }
  }

  dispose() {
    this.waveDone?.(); this.waveDone = null;
    this.starTex.dispose();
    this.zTex.dispose();
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    super.dispose();
  }
}

/** Every Loudling's colour, for confetti that matches a class's collection. */
export const LOUDLING_COLOURS = LOUDLINGS.map((m) => m.colour);
