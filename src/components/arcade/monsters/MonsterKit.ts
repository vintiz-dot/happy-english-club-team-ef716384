/**
 * The Loudlings on screen: loads a monster's model once and hands out as many living copies as a world asks for.
 *
 * Every copy (an Actor) stands on the ground at its own origin, about one unit tall whatever its model's size, and
 * can be told a mood: idle, walk, sing, dance, cheer, sleep. A mood plays the model's own animation where it has
 * one and always adds a little squash and hop drawn here, so a monster is never stiff.
 *
 * `setAwake(0..1)` is the heart of the monster modes: at 0 the monster is a Hushling, drawn grey and dim; at 1 it
 * has its colours back. It is one number in the monster's own materials, so waking up is a smooth wash of colour.
 *
 * If a model cannot be loaded (no network, a missing file) the Actor is a plain round creature in the Loudling's
 * colour: the game goes on.
 *
 * The models are public-domain art: public/arcade/monsters/CREDITS.txt.
 */
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

export type Mood = "idle" | "walk" | "sing" | "dance" | "cheer" | "sleep" | "sleepwalk";

const CLIP: Record<Mood, string[]> = {
  idle: ["idle"], walk: ["walk"], sing: ["sing", "yes"], dance: ["dance", "yes", "jump"], cheer: ["jump", "yes"], sleep: ["idle"], sleepwalk: ["walk"],
};
const SPEED: Record<Mood, number> = { idle: 1, walk: 1.15, sing: 1.5, dance: 1.2, cheer: 1.3, sleep: 0.3, sleepwalk: 0.55 };

/** Make a material that can be washed grey: `u.value` 0 = asleep (grey, dim), 1 = its own colours. */
function wakeable<T extends THREE.Material>(src: T, u: { value: number }): T {
  const m = src.clone() as T;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uAwake = u;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uAwake;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n{ float g = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(vec3(g * 0.5 + 0.13, g * 0.5 + 0.13, g * 0.5 + 0.17), diffuseColor.rgb, uAwake); }");
  };
  m.customProgramCacheKey = () => "loudling-wakeable";
  return m;
}

let shadowTex: THREE.Texture | null = null;
function shadowTexture(): THREE.Texture {
  if (shadowTex) return shadowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(0,0,0,0.55)"); grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}
const SHADOW_GEO = new THREE.PlaneGeometry(1, 1);

export class Actor {
  /** place, turn and scale this */
  readonly root = new THREE.Group();
  /** how tall it stands at scale 1 */
  height = 1;
  mood: Mood = "idle";
  /** true when its model loaded; false for the plain stand-in */
  readonly real: boolean;
  private rig = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private now: THREE.AnimationAction | null = null;
  private awake = { value: 1 };
  private mats: THREE.Material[] = [];
  private phase = Math.random() * 6.28;
  private pulseK = 0;
  private hover: number;
  private shadow: THREE.Mesh;
  private own: THREE.BufferGeometry[] = [];

  constructor(readonly file: string, gltf: GLTF | null, colour: string, flies: boolean) {
    this.real = !!gltf;
    this.hover = flies ? 0.38 : 0;
    this.root.add(this.rig);
    if (gltf) {
      const body = SkeletonUtils.clone(gltf.scene);
      const swapped = new Map<THREE.Material, THREE.Material>();
      body.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        const swap = (m: THREE.Material) => { let w = swapped.get(m); if (!w) { w = wakeable(m, this.awake); swapped.set(m, w); this.mats.push(w); } return w; };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
      });
      // every model stands on the ground, in the middle, about one unit tall
      body.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(body);
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const s = 1 / Math.max(0.01, flies ? Math.max(size.y, size.x * 0.62) : size.y);
      body.scale.multiplyScalar(s);
      body.position.set(-mid.x * s, -box.min.y * s, -mid.z * s);
      this.height = size.y * s;
      this.rig.add(body);
      if (gltf.animations.length) {
        this.mixer = new THREE.AnimationMixer(body);
        for (const clip of gltf.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
      }
    } else {
      // the stand-in: a round body with two eyes, in the Loudling's colour
      const mat = wakeable(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 }), this.awake);
      const white = wakeable(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }), this.awake);
      const black = new THREE.MeshStandardMaterial({ color: 0x111118, roughness: 0.3 });
      this.mats.push(mat, white, black);
      const ball = new THREE.SphereGeometry(0.5, 20, 14);
      this.own.push(ball);
      const body = new THREE.Mesh(ball, mat); body.scale.set(1, 0.92, 0.95); body.position.y = 0.46;
      this.rig.add(body);
      for (const x of [-0.17, 0.17]) {
        const eye = new THREE.Mesh(ball, white); eye.scale.setScalar(0.26); eye.position.set(x, 0.58, 0.4); this.rig.add(eye);
        const pupil = new THREE.Mesh(ball, black); pupil.scale.setScalar(0.11); pupil.position.set(x, 0.58, 0.51); this.rig.add(pupil);
      }
    }
    this.shadow = new THREE.Mesh(SHADOW_GEO, new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.8 }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.03; this.shadow.scale.setScalar(1.25); this.shadow.renderOrder = 1;
    this.root.add(this.shadow);
    this.setMood("idle", true);
  }

  setMood(mood: Mood, now = false) {
    if (mood === this.mood && !now) return;
    this.mood = mood;
    let next: THREE.AnimationAction | null = null;
    for (const name of CLIP[mood]) { const a = this.actions.get(name); if (a) { next = a; break; } }
    if (!next) next = this.actions.get("idle") ?? null;
    if (next) {
      next.timeScale = SPEED[mood];
      if (next !== this.now) {
        next.reset().setEffectiveWeight(1).fadeIn(now ? 0 : 0.18).play();
        this.now?.fadeOut(now ? 0 : 0.18);
        this.now = next;
      }
    }
  }

  /** 0 = a grey Hushling, 1 = its own colours. */
  setAwake(k: number) { this.awake.value = Math.min(1, Math.max(0, k)); }
  get awakeNow() { return this.awake.value; }

  /** One beat of song: the body swells and settles. */
  pulse(k = 1) { this.pulseK = Math.max(this.pulseK, k); }

  /** Lift the shadow's ground up or down when the monster stands on something (a tower top). */
  shadowOn(show: boolean) { this.shadow.visible = show; }

  update(dt: number, t: number) {
    this.mixer?.update(dt);
    this.pulseK = Math.max(0, this.pulseK - dt * 3.2);
    const p = t * 1 + this.phase;
    let y = this.hover ? this.hover + Math.sin(p * 2.2) * 0.07 : 0, sy = 1, tilt = 0, sway = 0;
    if (this.mood === "dance") { y += Math.abs(Math.sin(p * 5.2)) * 0.22; sway = Math.sin(p * 5.2) * 0.16; }
    else if (this.mood === "cheer") { y += Math.abs(Math.sin(p * 6.4)) * 0.3; }
    else if (this.mood === "sing") { sy = 1 + Math.sin(p * 13) * 0.04; tilt = -0.12; }
    else if (this.mood === "sleep") { sy = 0.9 + Math.sin(p * 1.3) * 0.03; tilt = 0.24; y *= 0.3; }
    else if (this.mood === "sleepwalk") { tilt = 0.2; sway = Math.sin(p * 3.1) * 0.07; }
    else if (this.mood === "idle") { sy = 1 + Math.sin(p * 2.1) * 0.02; }
    const swell = this.pulseK * this.pulseK * 0.22;
    this.rig.position.y = y;
    this.rig.scale.set(1 + swell, sy + swell * 0.6, 1 + swell);
    this.rig.rotation.set(tilt, 0, sway);
    const lift = Math.max(0, y);
    this.shadow.scale.setScalar(1.25 / (1 + lift * 1.4));
  }

  dispose() {
    this.root.removeFromParent();
    this.mixer?.stopAllAction();
    for (const m of this.mats) m.dispose();
    for (const g of this.own) g.dispose();
    (this.shadow.material as THREE.Material).dispose();
  }
}

export class MonsterKit {
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<GLTF | null>>();

  /** `base` is the folder the models are served from, e.g. "/arcade/monsters". */
  constructor(private base: string) {}

  /** Fetch a model (once). Null when it cannot be had. */
  load(file: string): Promise<GLTF | null> {
    let p = this.cache.get(file);
    if (!p) {
      p = this.loader.loadAsync(`${this.base}/${file}.glb`).catch(() => null);
      this.cache.set(file, p);
    }
    return p;
  }

  /** Fetch these in the background, one after another, so a wave never waits on the network. */
  async warm(files: string[]) { for (const f of files) await this.load(f); }

  async spawn(file: string, colour: string, flies = false): Promise<Actor> {
    return new Actor(file, await this.load(file), colour, flies);
  }
}
