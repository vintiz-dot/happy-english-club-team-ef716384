/**
 * Roar Ring's arena: the 3D picture of the monster-arena game (rules: lib/arcade/modes/ring.ts; base: Stage.ts).
 *
 * A round sand ring on a rock in the sea. In the middle sits the SNORER: a Loudling the Hush put to sleep and blew
 * up big, drawn grey. Each crew's champion stands at the ring's edge on a disc of the crew's colour. A roar is a
 * ring of sound and a run of notes from the champion to the giant; with every roar more of the giant's colour comes
 * back (the grey-to-colour mix of MonsterKit is the wake meter itself). Woken, it shrinks to its own size and dances
 * off to the stands. Nobody is hit and nothing falls over.
 *
 * Like the Keep's island, this only ever draws what the rules have already decided, and every wait in it is the
 * stage's own clock, so the tests step it and a paused game stops.
 *
 * Art: the monsters and the scenery pieces are the same public-domain files Loudling Keep uses
 * (public/arcade/monsters/CREDITS.txt). The ring itself is made here from plain shapes.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BIG_HUSH, MODEL_FILES, loudling, modelOf } from "@/lib/arcade/monsters/roster";
import { Actor, MonsterKit } from "./MonsterKit";
import { EASE, Stage, damp, type Shot, type StageOptions } from "./Stage";

export type RingTheme = "noon" | "dusk" | "night";
interface Theme { top: string; low: string; fog: number; water: number; sun: number; sunPower: number; sky: number; ground: number; hemi: number; sand: number; grass: number; rock: number; kit: number; glow: number }
const THEMES: Record<RingTheme, Theme> = {
  noon: { top: "#2f86e6", low: "#cfeaff", fog: 0xbfe2ff, water: 0x2f9be0, sun: 0xfff2d8, sunPower: 2.6, sky: 0xdcf0ff, ground: 0x6f8f5a, hemi: 1.35, sand: 0xf1d79a, grass: 0x8fd45a, rock: 0x9a8f86, kit: 0xffffff, glow: 1 },
  dusk: { top: "#5a3b8c", low: "#ffb47a", fog: 0xf3b38a, water: 0x5a6fd0, sun: 0xffc79a, sunPower: 2.5, sky: 0xffdcc4, ground: 0x7a5a6a, hemi: 1.15, sand: 0xf0c78c, grass: 0x8fc65a, rock: 0x9a7f7a, kit: 0xfff0dc, glow: 1.3 },
  night: { top: "#141c52", low: "#4a5cb4", fog: 0x303a80, water: 0x2438a0, sun: 0xc4d6ff, sunPower: 2.4, sky: 0x9fb0f4, ground: 0x3a4070, hemi: 1.35, sand: 0xb9b6d8, grass: 0x5fae8a, rock: 0x6a6f98, kit: 0xd0d8ff, glow: 1.9 },
};
export const RING_THEMES = Object.keys(THEMES) as RingTheme[];

export interface RingWorldOptions extends StageOptions {
  /** one colour per crew, in crew order */
  crews: string[];
  seed?: number;
  /** the look of the day: left out, the seed picks one */
  theme?: RingTheme;
}

const R_SAND = 8.4, R_WALL = 9.1, R_ROCK = 13.2;
const GIANT_AT = new THREE.Vector3(0, 0, -1.7);
const GIANT_SIZE = 4.6;
const BOSS_AT = new THREE.Vector3(0, 0, -15.5);
/** where the champions stand, in degrees round the ring from the side nearest the class */
const SPOTS: Record<number, number[]> = { 1: [-42], 2: [-52, 52], 3: [-68, 0, 68], 4: [-80, -30, 30, 80] };
const R_CHAMP = 5.7;
/** stones and torches are left out where cos(angle) is above this: the side nearest the class stays open */
const NEAR_OPEN = 0.42;
const SIZE = [0, 1.45, 1.95, 2.5];

const SHOTS: Record<string, Shot> = {
  ring: { pos: [0, 10.6, 17.6], look: [0, 1.6, -0.6], fov: 40, shift: 0.26 },
  meet: { pos: [0, 5.2, 15.5], look: [0, 1.4, 2.5], fov: 40, shift: 0 },
  giant: { pos: [0, 5.6, 12.5], look: [0, 3.0, -1.5], fov: 40, shift: 0 },
  boss: { pos: [0, 8.8, 23.5], look: [0, 5.7, -8], fov: 44, shift: 0.26 },
  party: { pos: [0, 10, 19.5], look: [0, 2, -1], fov: 40, shift: 0 },
};

interface Champ { crew: number; monster: string; level: number; actor: Actor | null; at: THREE.Vector3; face: number; home: number; marker: THREE.Group; stars: THREE.Sprite[] }
interface Stand { actor: Actor; at: THREE.Vector3; asleep: boolean }

function seeded(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const zzzTexture = () => canvasTexture(96, (g) => {
  g.fillStyle = "#ffffff"; g.strokeStyle = "rgba(30,24,70,0.9)"; g.lineWidth = 6; g.lineJoin = "round";
  g.font = "900 52px system-ui, sans-serif"; g.strokeText("Z", 12, 84); g.fillText("Z", 12, 84);
  g.font = "900 36px system-ui, sans-serif"; g.strokeText("z", 52, 50); g.fillText("z", 52, 50);
  g.font = "900 24px system-ui, sans-serif"; g.strokeText("z", 74, 24); g.fillText("z", 74, 24);
});

const starTexture = () => canvasTexture(64, (g) => {
  g.fillStyle = "#ffffff"; g.beginPath();
  for (let k = 0; k < 10; k++) { const r = k % 2 ? 12 : 29, a = (k / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.closePath(); g.fill();
});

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

/** Sand with a few raked circles, so the floor is not one flat colour. */
const sandTexture = () => canvasTexture(512, (g) => {
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = "rgba(120,80,30,0.10)"; g.lineWidth = 5;
  for (let r = 30; r < 256; r += 26) { g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke(); }
  const rnd = seeded(11);
  for (let i = 0; i < 260; i++) { g.fillStyle = rnd() > 0.5 ? "rgba(120,80,30,0.10)" : "rgba(255,255,255,0.5)"; g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 1.5 + rnd() * 3, 0, Math.PI * 2); g.fill(); }
});

export class RingWorld extends Stage {
  readonly theme: RingTheme;
  private kit: MonsterKit;
  private pieces = new Map<string, THREE.Object3D>();
  private rnd: () => number;
  private champs: Champ[] = [];
  private giant: Actor | null = null;
  private giantLook = "";
  private giantFill = 0;
  private giantShown = 0;
  private stands: Stand[] = [];
  private boss: Actor | null = null;
  private bossAwake = 0;
  private bossTarget = 0;
  private activeCrew = -1;
  private voiceLevel = 0;
  private voiceClock = 0;
  private partying = false;
  private fireworks = 0;
  private zTex = zzzTexture();
  private starTex = starTexture();
  private zs: { sprite: THREE.Sprite; t: number; live: boolean; from: THREE.Vector3; size: number }[] = [];
  private zClock = 0;
  private torches: THREE.Mesh[] = [];
  private clouds: THREE.Object3D[] = [];
  private eggs: THREE.Group[] = [];
  private tmp = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, private opts: RingWorldOptions) {
    super(canvas, opts);
    this.rnd = seeded((opts.seed ?? 1) * 2654435761);
    this.theme = opts.theme ?? RING_THEMES[Math.floor(seeded((opts.seed ?? 1) + 31)() * RING_THEMES.length)];
    this.kit = new MonsterKit(`${this.assets}/monsters`);
    this.init();
  }

  // ------------------------------------------------------------------ what the screen asks for

  /** Which crew is up: its disc glows. -1 for none. */
  setActive(crew: number) { this.activeCrew = crew; }

  view(name: "ring" | "meet" | "giant" | "boss" | "party", cut = false) { this.shot(SHOTS[name], 2.2, cut); }

  /**
   * The champions come out: an egg on every crew's disc cracks in turn. `onPop(crew)` is the moment to show that
   * champion's name.
   */
  async meet(champs: { crew: number; monster: string }[], onPop?: (crew: number) => void): Promise<void> {
    this.view("meet");
    for (const c of champs) {
      const spot = this.champs[c.crew];
      if (!spot) continue;
      const egg = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 16), new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: 0.5 }));
      shell.scale.set(1, 1.28, 1); shell.position.y = 0.8;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.07, 8, 24), new THREE.MeshBasicMaterial({ color: this.opts.crews[c.crew] ?? "#ffffff", toneMapped: false }));
      band.rotation.x = Math.PI / 2; band.position.y = 0.8;
      egg.add(shell, band);
      egg.position.copy(spot.at).setY(9);
      this.scene.add(egg);
      this.eggs.push(egg);
      void this.tween(0.5, (k) => { egg.position.y = (1 - k) * 9; }, (k) => 1 - Math.abs(Math.cos(k * Math.PI * 1.5)) * (1 - k));
    }
    await this.wait(0.9);
    for (let i = 0; i < champs.length; i++) {
      const c = champs[i], spot = this.champs[c.crew], egg = this.eggs[i];
      if (!spot || !egg) continue;
      const m = loudling(c.monster);
      const actor = await this.kit.spawn(m ? modelOf(m, 1) : c.monster, m?.colour ?? "#ffffff", !!m?.flies);
      await this.tween(0.45, (k) => { egg.rotation.z = Math.sin(k * Math.PI * 6) * 0.25 * (0.4 + k); });
      egg.removeFromParent();
      this.seat(spot, actor, c.monster, 1);
      actor.root.scale.setScalar(0.01);
      actor.setMood("cheer");
      const colour = this.opts.crews[c.crew] ?? "#ffffff";
      this.flash = 0.45; this.shake = 0.35;
      this.burst(spot.at.clone().setY(1.2), 34, [colour, m?.colour ?? "#ffffff", "#ffffff"], 7);
      this.ring(spot.at.clone().setY(0.08), colour, 0.5, 4.5, 0.7);
      onPop?.(c.crew);
      await this.tween(0.45, (k) => actor.root.scale.setScalar(Math.max(0.01, k) * SIZE[1]), EASE.back);
      await this.wait(0.55);
      actor.setMood("idle");
    }
    this.clearEggs();
    await this.wait(0.4);
  }

  /** A champion grows by itself (in the last round, where it does not roar at a giant). */
  async growChampion(crew: number, level: number, onGrow?: () => void): Promise<void> {
    const spot = this.champs[crew];
    if (!spot?.actor || spot.level >= level) return;
    this.view("ring");
    await this.grow(spot, level, onGrow);
  }

  /** Put the champions as the game has them, with no show: for the pictures and a game picked up part-way. */
  async setChampions(champs: { crew: number; monster: string; level: number }[]): Promise<void> {
    for (const c of champs) {
      const spot = this.champs[c.crew];
      if (!spot || (spot.actor && spot.monster === c.monster && spot.level === c.level)) continue;
      const m = loudling(c.monster);
      this.seat(spot, await this.kit.spawn(m ? modelOf(m, c.level) : c.monster, m?.colour ?? "#ffffff", !!m?.flies), c.monster, c.level);
    }
  }

  /** The next Snorer drops into the middle of the ring, fast asleep. `fill` is how much of it is already awake. */
  async dropGiant(look: string, fill = 0): Promise<void> {
    this.view("ring");
    this.giant?.dispose();
    const m = loudling(look);
    const g = await this.kit.spawn(m ? modelOf(m, 1) : look, m?.colour ?? "#ffffff", false);
    this.giant = g; this.giantLook = look; this.giantFill = fill; this.giantShown = fill;
    g.setAwake(fill * 0.7);
    g.setMood("sleep");
    g.root.position.copy(GIANT_AT).setY(22);
    g.root.scale.setScalar(GIANT_SIZE);
    this.scene.add(g.root);
    await this.tween(0.6, (k) => { g.root.position.y = (1 - k) * 22; }, (k) => k * k);
    this.shake = 1; this.flash = 0.25;
    this.ring(GIANT_AT.clone().setY(0.08), "#ffffff", 1.5, 15, 0.8);
    this.burst(GIANT_AT.clone().setY(0.6), 30, ["#e9d7a8", "#ffffff"], 6);
    await this.tween(0.35, (k) => { g.root.scale.set(GIANT_SIZE * (1 + (1 - k) * 0.18), GIANT_SIZE * (1 - (1 - k) * 0.22), GIANT_SIZE * (1 + (1 - k) * 0.18)); }, EASE.out);
    await this.wait(0.3);
  }

  /**
   * A crew's champion roars. If it `grew`, it grows first (`onGrow`). Then one ring and run of notes for each point
   * of `power` (`onHit(k)` as each lands), and the giant shows `fill` (0..1) of its colour.
   */
  async roar(r: { crew: number; power: number; grew: boolean; level: number }, fill: number, hooks: { onGrow?: () => void; onHit?: (k: number) => void } = {}): Promise<void> {
    const spot = this.champs[r.crew];
    if (!spot?.actor) return;
    this.view("ring");
    const colour = this.opts.crews[r.crew] ?? "#ffffff";
    if (r.grew) await this.grow(spot, r.level, hooks.onGrow);
    const target = this.boss && this.bossUp ? this.tmp.set(BOSS_AT.x, 8.5, BOSS_AT.z + 2).clone() : GIANT_AT.clone().setY(GIANT_SIZE * 0.55);
    const from = spot.at.clone().setY(SIZE[spot.level] * 0.8);
    const start = this.giantFill;
    await this.turn(spot, spot.face);
    for (let k = 0; k < r.power; k++) {
      spot.actor.setMood("sing"); spot.actor.pulse(1.3);
      this.ring(spot.at.clone().setY(0.1), colour, 0.6, 5 + r.level * 1.5, 0.6);
      this.ring(from, colour, 0.4, 3, 0.5, false);
      const notes = 2 + r.level;
      for (let n = 0; n < notes; n++) void this.wait(n * 0.06).then(() => this.note(from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.6, 0)), target, n % 2 ? "#ffffff" : colour, 0.42));
      await this.wait(0.44);
      this.giantFill = start + (fill - start) * ((k + 1) / r.power);
      this.giant?.pulse(1.3);
      this.flash = 0.3; this.shake = 0.5 + r.level * 0.15;
      this.burst(target, 22 + r.level * 10, [colour, loudling(this.giantLook)?.colour ?? "#ffffff", "#ffffff"], 7);
      this.ring(target, colour, 0.8, 7, 0.6, false);
      hooks.onHit?.(k);
      await this.wait(0.34);
    }
    spot.actor.setMood("idle");
    await this.turn(spot, spot.home, 0.25);
  }

  /** A missed answer: nothing is lost. The giant snores a big snore and everyone waits for the next turn. */
  async snore(): Promise<void> {
    this.view("ring");
    const g = this.giant;
    for (let i = 0; i < 3; i++) {
      void this.wait(i * 0.28).then(() => this.zzz(GIANT_AT.clone().setY(GIANT_SIZE * 0.95).add(new THREE.Vector3(0.6, 0, 0.6)), 1.5 + i * 0.5));
    }
    this.ring(GIANT_AT.clone().setY(0.1), "#b9b4d6", 1.5, 13, 1.1);
    if (g) await this.tween(1.1, (k) => { const s = 1 + Math.sin(k * Math.PI) * 0.1; g.root.scale.set(GIANT_SIZE * s, GIANT_SIZE * (2 - s), GIANT_SIZE * s); });
    for (const c of this.champs) c.actor?.pulse(0.5);
    await this.wait(0.4);
  }

  /** The giant wakes: all its colour, and it is seen to be a Loudling. `onReveal` is the moment for its name. */
  async reveal(onReveal?: () => void): Promise<void> {
    const g = this.giant;
    if (!g) return;
    this.view("giant");
    this.giantFill = 1;
    const m = loudling(this.giantLook);
    const colour = m?.colour ?? "#ffffff";
    await this.tween(0.5, (k) => { g.root.rotation.z = Math.sin(k * Math.PI * 6) * 0.06; });
    g.root.rotation.z = 0;
    g.setAwake(1); this.giantShown = 1;
    g.setMood("cheer");
    this.flash = 0.9; this.shake = 1;
    this.burst(GIANT_AT.clone().setY(3), 110, [colour, "#ffd166", "#ffffff", "#ff4fd8", "#39e6ff"], 11);
    this.ring(GIANT_AT.clone().setY(0.1), colour, 1, 16, 0.9);
    this.ring(GIANT_AT.clone().setY(2.5), "#ffffff", 1, 11, 0.7, false);
    for (const c of this.champs) c.actor?.setMood("cheer");
    onReveal?.();
    await this.wait(0.9);
  }

  /** The woken giant shrinks to its own size and dances off to the stands. */
  async toStands(): Promise<void> {
    const g = this.giant;
    if (!g) return;
    this.giant = null;
    await this.walkOff(g, false);
    for (const c of this.champs) c.actor?.setMood("idle");
  }

  /** The Big Hush rises behind the ring; the giant still asleep is carried to the stands to sleep on. */
  async bossRise(): Promise<void> {
    if (this.giant) { const g = this.giant; this.giant = null; void this.walkOff(g, true); }
    this.view("boss");
    if (!this.boss) {
      const b = await this.kit.spawn(BIG_HUSH.id, BIG_HUSH.colour, true);
      b.setAwake(0);
      b.root.position.copy(BOSS_AT).setY(-16);
      b.root.scale.setScalar(13);
      b.shadowOn(false);
      this.scene.add(b.root);
      this.boss = b;
    }
    const b = this.boss;
    this.bossUp = true;
    this.shake = 0.9;
    await this.tween(1.7, (k) => { b.root.position.y = -16 + k * 14.5; }, EASE.out);
  }
  private bossUp = false;

  /** A crew's answer in the last round: its champion roars at the Big Hush (and all of them when it was right). */
  async bossRoar(hit: boolean, crew: number, share: number): Promise<void> {
    this.view("boss");
    const target = new THREE.Vector3(BOSS_AT.x, 8.5, BOSS_AT.z + 2);
    const colour = this.opts.crews[crew] ?? "#ffffff";
    const singers = this.champs.filter((c) => c.actor && (hit || c.crew === crew));
    singers.forEach((c, i) => {
      void this.wait(i * 0.08).then(() => {
        void this.turn(c, c.face);
        c.actor!.setMood("sing"); c.actor!.pulse(1.2);
        const from = c.at.clone().setY(SIZE[c.level] * 0.8);
        this.ring(c.at.clone().setY(0.1), this.opts.crews[c.crew] ?? colour, 0.6, 5, 0.6);
        if (hit) for (let n = 0; n < 3; n++) void this.wait(n * 0.07).then(() => this.note(from, target, n % 2 ? "#ffffff" : this.opts.crews[c.crew] ?? colour, 0.7));
      });
    });
    await this.wait(0.85 + singers.length * 0.08);
    if (hit) {
      this.bossTarget = Math.min(0.85, this.bossTarget + share);
      this.boss?.pulse(1.4);
      this.flash = 0.5; this.shake = 0.9;
      this.burst(target, 60, [colour, "#ffffff", BIG_HUSH.colour], 10);
      this.ring(target, colour, 1, 14, 0.9, false);
    } else {
      this.boss?.pulse(0.5);
      this.zzz(target.clone().add(new THREE.Vector3(2, 2, 1)), 3.2);
    }
    await this.wait(0.9);
    for (const c of this.champs) { c.actor?.setMood("idle"); void this.turn(c, c.home, 0.25); }
  }

  /** The class's voice while it shouts (0..1): rings of sound from the middle of the ring. */
  voice(level: number) { this.voiceLevel = Math.max(0, Math.min(1, level)); }

  /** The shout landed: the Big Hush wakes, and every sleeper in the stands with it. Then the party. */
  async wakeAll(): Promise<void> {
    this.voiceLevel = 0;
    this.view("boss");
    this.flash = 1; this.shake = 1.2;
    this.bossTarget = 1;
    if (this.boss) {
      this.boss.setMood("dance");
      this.burst(new THREE.Vector3(BOSS_AT.x, 9, BOSS_AT.z + 2), 110, ["#ffd166", "#ff4fd8", "#39e6ff", "#7cff6b", "#ffffff"], 13);
    }
    this.stands.forEach((s, i) => {
      if (!s.asleep) return;
      s.asleep = false;
      void this.wait(0.3 + i * 0.1).then(() => {
        s.actor.setMood("dance");
        void this.tween(0.5, (k) => s.actor.setAwake(Math.max(s.actor.awakeNow, k)));
        this.burst(s.at.clone().setY(1.2), 20, [loudling(s.actor.file)?.colour ?? "#ffffff", "#ffffff"], 5);
      });
    });
    await this.wait(1.9);
    this.startParty();
    await this.wait(1.2);
  }

  /** Everyone dances and the sky is full of paper. */
  startParty() {
    this.partying = true;
    this.view("party");
    for (const c of this.champs) c.actor?.setMood("dance");
    for (const s of this.stands) if (!s.asleep) s.actor.setMood("dance");
    this.boss?.setMood("dance");
  }

  /** For the tests and the pictures: where things stand. */
  census() {
    return {
      champions: this.champs.filter((c) => c.actor).map((c) => c.level), giant: this.giant ? Math.round(this.giantFill * 100) / 100 : null,
      stands: this.stands.length, asleep: this.stands.filter((s) => s.asleep).length, boss: this.boss ? Math.round(this.bossAwake * 100) / 100 : null,
      real: this.champs.filter((c) => c.actor?.real).length, theme: this.theme,
    };
  }

  // ------------------------------------------------------------------ building the ring

  protected build() {
    const th = THEMES[this.theme];
    this.scene.background = skyTexture(th.top, th.low);
    this.scene.fog = new THREE.Fog(th.fog, 52, 130);
    this.scene.add(new THREE.HemisphereLight(th.sky, th.ground, th.hemi));
    const sun = new THREE.DirectionalLight(th.sun, th.sunPower); sun.position.set(-9, 16, 12); this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(10, 6, -8); this.scene.add(fill);

    const sea = new THREE.Mesh(new THREE.CircleGeometry(170, 48), new THREE.MeshStandardMaterial({ color: th.water, roughness: 0.35, metalness: 0.1 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -3.2;
    this.scene.add(sea);

    // the rock, its grass, the sand
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(R_ROCK, R_ROCK - 2.4, 3.4, 40, 1), new THREE.MeshStandardMaterial({ color: th.rock, roughness: 0.95, flatShading: true }));
    rock.position.y = -1.72;
    const grass = new THREE.Mesh(new THREE.CircleGeometry(R_ROCK, 48), new THREE.MeshStandardMaterial({ color: th.grass, roughness: 0.95 }));
    grass.rotation.x = -Math.PI / 2; grass.position.y = 0;
    const sandT = sandTexture();
    const sand = new THREE.Mesh(new THREE.CircleGeometry(R_SAND, 56), new THREE.MeshStandardMaterial({ color: th.sand, map: sandT, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.y = 0.03;
    const line = new THREE.Mesh(new THREE.RingGeometry(R_SAND - 0.75, R_SAND - 0.55, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.045;
    const mid = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    mid.rotation.x = -Math.PI / 2; mid.position.set(GIANT_AT.x, 0.045, GIANT_AT.z);
    this.scene.add(rock, grass, sand, line, mid);

    // the wall round the sand: low stones, with a gap of light between them
    const stones = 34;
    const stoneGeo = new THREE.BoxGeometry(1.42, 1, 0.7);
    const wall = new THREE.InstancedMesh(stoneGeo, new THREE.MeshStandardMaterial({ color: th.rock, roughness: 0.9, flatShading: true }), stones);
    const d = new THREE.Object3D();
    const tint = new THREE.Color();
    // the side nearest the class is left open, so nothing stands between the children and their champions
    let built = 0;
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * Math.PI * 2;
      const shade = 0.86 + this.rnd() * 0.28;
      if (Math.cos(a) > NEAR_OPEN) continue;
      const h = 0.75 + (i % 2) * 0.3;
      d.position.set(Math.sin(a) * R_WALL, h / 2, Math.cos(a) * R_WALL);
      d.rotation.set(0, a, 0);
      d.scale.set(1, h, 1);
      d.updateMatrix();
      wall.setMatrixAt(built, d.matrix);
      wall.setColorAt(built, tint.setScalar(shade));
      built++;
    }
    wall.count = built;
    wall.instanceMatrix.needsUpdate = true;
    this.scene.add(wall);

    // torches behind the wall: they glow more as the day gets darker
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * Math.PI * 2;
      if (Math.cos(a) > NEAR_OPEN) continue;
      const x = Math.sin(a) * (R_WALL + 0.9), z = Math.cos(a) * (R_WALL + 0.9);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.9 }));
      pole.position.set(x, 1.3, z);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9b2a, emissiveIntensity: 1.6 * th.glow, roughness: 0.4 }));
      flame.position.set(x, 2.75, z);
      this.scene.add(pole, flame);
      this.torches.push(flame);
    }

    // the champions' places
    const angles = SPOTS[Math.max(1, Math.min(4, this.opts.crews.length))];
    this.opts.crews.slice(0, 4).forEach((colourHex, crew) => {
      const a = (angles[crew] * Math.PI) / 180;
      const at = new THREE.Vector3(Math.sin(a) * R_CHAMP, 0, Math.cos(a) * R_CHAMP + 0.6);
      const colour = new THREE.Color(colourHex);
      const marker = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.25, 32), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.9, toneMapped: false, side: THREE.DoubleSide }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06;
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.25, toneMapped: false }));
      inner.rotation.x = -Math.PI / 2; inner.position.y = 0.055;
      marker.add(disc, inner);
      marker.position.copy(at);
      this.scene.add(marker);
      // two flags of the crew's colour on the wall behind its champion
      // (not for a champion on the near side: its flags would stand in front of it)
      for (const off of Math.abs(angles[crew]) < 50 ? [] : [-0.16, 0.16]) {
        const fa = a + off;
        const fx = Math.sin(fa) * (R_WALL + 0.1), fz = Math.cos(fa) * (R_WALL + 0.1) + 0.6 * Math.cos(a);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.6 }));
        pole.position.set(fx, 1.7, fz);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.66), new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.25, roughness: 0.7, side: THREE.DoubleSide }));
        flag.position.set(fx + 0.56, 3.0, fz);
        this.scene.add(pole, flag);
      }
      const stars: THREE.Sprite[] = [];
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, color: 0xffd166, transparent: true, depthWrite: false, toneMapped: false }));
        s.scale.setScalar(0.5); s.visible = false;
        this.scene.add(s); stars.push(s);
      }
      this.champs.push({ crew, monster: "", level: 1, actor: null, at, face: Math.atan2(GIANT_AT.x - at.x, GIANT_AT.z - at.z), home: this.toCamera(at), marker, stars });
    });

    // sleepy Zs, shared
    for (let i = 0; i < 8; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.zTex, transparent: true, depthWrite: false, toneMapped: false }));
      sprite.visible = false;
      this.scene.add(sprite);
      this.zs.push({ sprite, t: 0, live: false, from: new THREE.Vector3(), size: 1 });
    }
    this.view("ring", true);
  }

  protected async load() {
    const gltf = await new GLTFLoader().loadAsync(`${this.assets}/monsters/keep-kit.glb`).catch(() => null);
    if (gltf) for (const piece of [...gltf.scene.children]) this.pieces.set(piece.name, piece);
    this.buildScenery();
    void this.kit.warm(MODEL_FILES);
  }

  private piece(name: string): THREE.Object3D | null {
    const p = this.pieces.get(name);
    return p ? p.clone() : null;
  }

  /** Hills, trees and four little towers on the grass round the ring, and clouds. Without the file: a bare ring. */
  private buildScenery() {
    const th = THEMES[this.theme];
    const put = (name: string, x: number, z: number, s = 1, ry = 0, y = 0) => {
      const o = this.piece(name);
      if (!o) return null;
      o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry;
      o.traverse((m) => { const mesh = m as THREE.Mesh; if (mesh.isMesh) (mesh.material as THREE.MeshStandardMaterial).color?.set(th.kit); });
      this.scene.add(o);
      return o;
    };
    const back = ["mountain_A_grass_trees", "mountain_B_grass", "mountain_C_grass_trees", "hills_A_trees", "hills_C_trees"];
    const small = ["tree_single_A", "tree_single_B", "trees_A_medium", "trees_B_small", "trees_B_large", "rock_single_A", "rock_single_C", "trees_A_large"];
    // the far half of the rock: big things; the near half stays open so nothing stands between the class and the ring
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i - 4) * 0.2;
      put(back[i % back.length], Math.sin(a) * (R_ROCK - 1.6), Math.cos(a) * (R_ROCK - 1.6), 1.2 + this.rnd() * 0.5, Math.floor(this.rnd() * 6) * Math.PI / 3);
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.PI + (this.rnd() - 0.5) * 3.6;
      const r = R_WALL + 1.7 + this.rnd() * 1.6;
      // the stands are kept clear (see standSpot)
      const deg = Math.abs(((a * 180) / Math.PI + 360) % 360 - 180);
      if (deg > 22 && deg < 78 && r < R_WALL + 2.6) continue;
      put(small[Math.floor(this.rnd() * small.length)], Math.sin(a) * r, Math.cos(a) * r, 0.9 + this.rnd() * 0.5, this.rnd() * 6.28);
    }
    const KIT_COLOUR = ["blue", "red", "yellow", "green"];
    [[-1, 1], [1, 1]].forEach(([sx], i) => {
      put(`building_tower_base_${KIT_COLOUR[i % 4]}`, sx * (R_WALL + 2.3), 5.4, 1.5, 0);
    });
    for (let i = 0; i < 5; i++) {
      const c = put(i % 2 ? "cloud_big" : "cloud_small", -24 + i * 12 + this.rnd() * 4, -14 - this.rnd() * 8, 2.4 + this.rnd() * 1.4, this.rnd() * 6.28, 11 + this.rnd() * 5);
      if (c) this.clouds.push(c);
    }
  }

  private toCamera(at: THREE.Vector3): number {
    const [cx, , cz] = SHOTS.ring.pos;
    return Math.atan2(cx - at.x, cz - at.z);
  }

  /** Turn a champion to the giant (or back to the class) by the short way round. */
  private turn(spot: Champ, to: number, seconds = 0.22): Promise<void> {
    const a = spot.actor;
    if (!a) return Promise.resolve();
    const from = a.root.rotation.y;
    const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return this.tween(seconds, (k) => { if (spot.actor === a) a.root.rotation.y = from + d * k; }, EASE.inOut);
  }

  private seat(spot: Champ, actor: Actor, monster: string, level: number) {
    spot.actor?.dispose();
    spot.actor = actor; spot.monster = monster; spot.level = level;
    actor.root.position.copy(spot.at);
    // a champion waits looking at the class (children want to see its face) and turns to the giant to roar
    actor.root.rotation.y = spot.home;
    actor.root.scale.setScalar(SIZE[level]);
    actor.setMood("idle");
    this.scene.add(actor.root);
    spot.stars.forEach((s, i) => { s.visible = i < level; });
  }

  private async grow(spot: Champ, level: number, onGrow?: () => void) {
    const m = loudling(spot.monster);
    const colour = this.opts.crews[spot.crew] ?? "#ffffff";
    const from = SIZE[spot.level], to = SIZE[level];
    const old = spot.actor!;
    // it curls up, glows, and comes out bigger (in its grown-up shape, where it has one)
    await this.tween(0.5, (k) => { old.root.scale.setScalar(from * (1 - k * 0.35)); old.root.rotation.y = spot.home + k * Math.PI * 4; }, EASE.inOut);
    const next = await this.kit.spawn(m ? modelOf(m, level) : spot.monster, m?.colour ?? "#ffffff", !!m?.flies);
    this.seat(spot, next, spot.monster, level);
    next.setMood("cheer");
    this.flash = 0.6; this.shake = 0.7;
    this.ring(spot.at.clone().setY(0.1), "#ffd166", 0.6, 7, 0.8);
    this.ring(spot.at.clone().setY(1.2), colour, 0.6, 5, 0.6, false);
    this.burst(spot.at.clone().setY(1.5), 60, [colour, m?.colour ?? "#ffffff", "#ffd166", "#ffffff"], 8);
    onGrow?.();
    await this.tween(0.7, (k) => next.root.scale.setScalar(from * 0.65 + (to - from * 0.65) * k), EASE.back);
    await this.wait(0.45);
    next.setMood("idle");
  }

  private standSpot(i: number): THREE.Vector3 {
    // two arcs behind the wall, left and right of the far side, filled from the middle out
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    const a = Math.PI + side * (0.5 + k * 0.24);
    const r = R_WALL + 1.5 + (k % 2) * 0.5;
    return new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r);
  }

  /** A giant leaves the middle for the stands: woken (dancing, its own size) or still asleep. */
  private async walkOff(g: Actor, asleep: boolean) {
    const at = this.standSpot(this.stands.length);
    const from = g.root.position.clone();
    const size = asleep ? 1.7 : 1.6;
    this.stands.push({ actor: g, at, asleep });
    await this.tween(0.9, (k) => {
      g.root.position.lerpVectors(from, at, k);
      g.root.position.y = EASE.hop(k) * 6;
      g.root.scale.setScalar(GIANT_SIZE + (size - GIANT_SIZE) * k);
      g.root.rotation.y = k * Math.PI * 2;
    }, EASE.inOut);
    g.root.rotation.y = Math.atan2(-at.x, -at.z);
    g.setMood(asleep ? "sleep" : "dance");
    if (!asleep) this.burst(at.clone().setY(1), 16, [loudling(g.file)?.colour ?? "#ffffff", "#ffffff"], 4);
    // the stands hold what a classroom laptop draws easily: the first to arrive wave and go
    while (this.stands.length > 9) {
      const gone = this.stands.findIndex((s) => !s.asleep);
      if (gone < 0) break;
      const [s] = this.stands.splice(gone, 1);
      void this.tween(0.5, (k) => s.actor.root.scale.setScalar(Math.max(0.01, 1 - k) * 1.6), EASE.inOut).then(() => s.actor.dispose());
    }
  }

  private zzz(from: THREE.Vector3, size: number) {
    const z = this.zs.find((x) => !x.live) ?? this.zs[0];
    z.live = true; z.t = 0; z.from.copy(from); z.size = size;
    z.sprite.visible = true;
  }

  private clearEggs() {
    for (const e of this.eggs) {
      e.removeFromParent();
      e.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    }
    this.eggs = [];
  }

  // ------------------------------------------------------------------ every frame

  protected tick(dt: number) {
    const t = this.t;
    for (const c of this.clouds) { c.position.x += dt * 0.4; if (c.position.x > 38) c.position.x = -38; }
    this.torches.forEach((f, i) => { const s = 1 + Math.sin(t * 9 + i * 1.7) * 0.12 + Math.sin(t * 23 + i) * 0.05; f.scale.set(s, s * 1.25, s); });

    for (const c of this.champs) {
      const on = c.crew === this.activeCrew;
      const s = on ? 1.12 + Math.sin(t * 5) * 0.12 : 1;
      c.marker.scale.set(s, 1, s);
      c.actor?.update(dt, t);
      const h = SIZE[c.level] * (c.actor?.height ?? 1) + 0.45;
      // its stars sit in a row over its head, one for each size it has reached
      c.stars.forEach((st, i) => { if (!st.visible) return; st.position.set(c.at.x + (i - (c.level - 1) / 2) * 0.58, h + 0.15 + Math.sin(t * 2.4 + i * 0.9) * 0.07, c.at.z); });
    }

    // the giant: its colour follows the roars, and while it sleeps it breathes out Zs
    if (this.giant) {
      this.giantShown = damp(this.giantShown, this.giantFill, 5, dt);
      if (this.giantFill < 1) this.giant.setAwake(this.giantShown * 0.8);
      this.giant.update(dt, t);
      if (this.giant.mood === "sleep") {
        this.zClock -= dt;
        if (this.zClock <= 0) { this.zClock = 1.5; this.zzz(this.giant.root.position.clone().add(new THREE.Vector3(0.9, GIANT_SIZE * 0.9, 0.9)), 1.3); }
      }
    }
    for (const s of this.stands) {
      s.actor.update(dt, t);
      if (s.asleep && Math.random() < dt * 0.5) this.zzz(s.at.clone().setY(2), 0.8);
    }
    for (const z of this.zs) {
      if (!z.live) continue;
      z.t += dt;
      const k = z.t / 1.6;
      if (k >= 1) { z.live = false; z.sprite.visible = false; continue; }
      z.sprite.position.set(z.from.x + k * 0.9 + Math.sin(k * 6) * 0.15, z.from.y + k * 2.2, z.from.z);
      z.sprite.scale.setScalar(z.size * (0.6 + k * 0.7));
      (z.sprite.material as THREE.SpriteMaterial).opacity = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
    }

    if (this.boss) {
      this.bossAwake = damp(this.bossAwake, this.bossTarget, 2.2, dt);
      this.boss.setAwake(this.bossAwake);
      this.boss.update(dt, t);
    }

    if (this.voiceLevel > 0.08) {
      this.voiceClock -= dt;
      if (this.voiceClock <= 0) { this.voiceClock = 0.34 - this.voiceLevel * 0.2; this.ring(new THREE.Vector3(0, 0.1, 0), "#ffd166", 1, 8 + this.voiceLevel * 14, 0.8); }
    }

    if (this.partying) {
      this.fireworks -= dt;
      if (this.fireworks <= 0) {
        this.fireworks = this.calm ? 1.1 : 0.45;
        this.burst(new THREE.Vector3(-11 + Math.random() * 22, 7 + Math.random() * 5, -6 + Math.random() * 8), 26, ["#ffd166", "#ff4fd8", "#39e6ff", "#7cff6b", "#ffffff"], 6);
      }
      for (const c of this.champs) if (c.actor && Math.random() < dt * 0.6) this.ring(c.at.clone().setY(0.1), this.opts.crews[c.crew] ?? "#ffffff", 0.5, 3.5, 0.5);
    }
  }

  dispose() {
    this.clearEggs();
    this.zTex.dispose(); this.starTex.dispose();
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    super.dispose();
  }
}
