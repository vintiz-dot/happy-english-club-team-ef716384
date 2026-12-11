/**
 * The monster modes' stage: what Loudling Keep's world and Roar Ring's world share (owner, 11 Dec 2026).
 *
 * A renderer with the same three quality tiers as Crew Run's city (bloom + anti-aliasing, bloom, plain: measured in
 * the first seconds and only ever stepped down), a camera that eases between named shots and leaves room for the
 * question card on the right, and the "juice" both worlds use: tweens, song rings, flying notes and confetti.
 *
 * Everything that moves is driven by `step(dt)`, never by timers, so a test can run a whole wave by stepping the
 * world and a paused game really stands still.
 *
 * Speed on a classroom laptop is NOT measured yet; `stats()` is there to measure it.
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { GRADE_SHADER } from "../world/materials";

export type Quality = "high" | "medium" | "low";
export interface StageStats { fps: number; calls: number; triangles: number; quality: Quality; ready: boolean }
export interface StageOptions {
  /** fix the quality (the tests and the pictures do); otherwise it is measured */
  quality?: Quality;
  /** where the models are served from */
  assets?: string;
  /** less shaking and flashing, for a class or a child that needs it */
  calm?: boolean;
}
export interface Shot { pos: [number, number, number]; look: [number, number, number]; fov: number; shift?: number }

interface Tween { t: number; dur: number; fn: (k: number) => void; done: () => void; ease: (k: number) => number }

export const EASE = {
  line: (k: number) => k,
  out: (k: number) => 1 - (1 - k) * (1 - k) * (1 - k),
  inOut: (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  /** overshoots and settles: for anything that pops in */
  back: (k: number) => { const c = 1.70158 * 1.4; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  /** up and down again: 0 at both ends */
  hop: (k: number) => 4 * k * (1 - k),
};
export const damp = (cur: number, to: number, rate: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

const CONFETTI = 220;
const RINGS = 28;
const NOTES = 26;

function noteTexture(glyph: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d")!;
  g.font = '900 78px "Nunito", "Segoe UI Symbol", "Arial Unicode MS", sans-serif';
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.fillText(glyph, 48, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export abstract class Stage {
  ready: Promise<void> = Promise.resolve();
  protected renderer: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  protected camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 600);
  protected t = 0;
  protected calm: boolean;
  protected assets: string;
  protected loaded = false;
  protected flash = 0;
  protected shake = 0;

  private composer: EffectComposer | null = null;
  private grade: ShaderPass | null = null;
  private quality: Quality;
  private fixedQuality: boolean;
  private w = 2;
  private h = 2;
  private sideHud = true;
  private lastAt = 0;
  private raf = 0;
  private disposed = false;
  private paused = false;
  private frames = 0;
  private frameMs = 16;
  private sinceCheck = 0;
  private elapsed = 0;
  private fps = 60;
  private observer: ResizeObserver | null = null;
  private tweens: Tween[] = [];

  private camPos = new THREE.Vector3(0, 10, 20);
  private camLook = new THREE.Vector3();
  private camFov = 40;
  private camShift = 0;
  private toPos = new THREE.Vector3(0, 10, 20);
  private toLook = new THREE.Vector3();
  private toFov = 40;
  private toShift = 0;
  private camRate = 2.4;

  private confetti!: THREE.InstancedMesh;
  private confettiV: { p: THREE.Vector3; v: THREE.Vector3; spin: THREE.Vector3; rot: THREE.Euler; life: number; s: number }[] = [];
  private confettiNext = 0;
  private rings: { mesh: THREE.Mesh; t: number; dur: number; from: number; to: number; live: boolean }[] = [];
  private notes: { sprite: THREE.Sprite; t: number; dur: number; a: THREE.Vector3; b: THREE.Vector3; arc: number; live: boolean; done: (() => void) | null }[] = [];
  private noteTex: THREE.Texture[] = [];
  private dummy = new THREE.Object3D();

  constructor(protected canvas: HTMLCanvasElement, opts: StageOptions = {}) {
    this.quality = opts.quality ?? "medium";
    this.fixedQuality = !!opts.quality;
    this.calm = !!opts.calm;
    this.assets = opts.assets ?? "/arcade";
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.info.autoReset = false;
  }

  /** The world's own constructor calls this last, once its fields exist. */
  protected init() {
    this.buildFx();
    this.build();
    this.ready = this.load().then(() => { this.loaded = true; });
    this.resize();
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(this.canvas);
    }
    this.raf = requestAnimationFrame(this.frame);
  }

  protected abstract build(): void;
  protected abstract load(): Promise<void>;
  protected abstract tick(dt: number): void;

  // ------------------------------------------------------------------ what a screen may ask of any stage

  setSideHud(side: boolean) { this.sideHud = side; }
  setPaused(p: boolean) { this.paused = p; if (!p) this.lastAt = 0; }
  setCalm(calm: boolean) { this.calm = calm; }

  stats(): StageStats {
    const i = this.renderer.info.render;
    return { fps: Math.round(this.fps), calls: i.calls, triangles: i.triangles, quality: this.quality, ready: this.loaded };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer?.disconnect();
    // anything still waiting on a tween is let go, so no promise hangs after the game closes
    for (const tw of this.tweens.splice(0)) tw.done();
    for (const n of this.notes) { n.done?.(); n.done = null; }
    const seen = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        for (const v of Object.values(mat as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
    this.noteTex.forEach((t) => t.dispose());
    this.composer?.dispose();
    this.renderer.dispose();
  }

  /** Move the world on by `dt` seconds and draw nothing: the real frame loop and the tests both come through here. */
  step(dt: number) {
    this.t += dt;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const k = tw.dur <= 0 ? 1 : Math.min(1, tw.t / tw.dur);
      tw.fn(tw.ease(k));
      if (k >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.done(); }
    }
    this.tick(dt);
    this.stepFx(dt);
    this.stepCamera(dt);
  }

  // ------------------------------------------------------------------ helpers for the worlds

  /** Run `fn` with 0..1 over `dur` seconds of world time. */
  protected tween(dur: number, fn: (k: number) => void, ease: (k: number) => number = EASE.inOut): Promise<void> {
    return new Promise((done) => { this.tweens.push({ t: 0, dur, fn, done, ease }); });
  }
  protected wait(sec: number): Promise<void> { return this.tween(sec, () => {}, EASE.line); }

  protected shot(s: Shot, rate = 2.4, cut = false) {
    this.toPos.set(...s.pos); this.toLook.set(...s.look); this.toFov = s.fov; this.toShift = s.shift ?? 0.24; this.camRate = rate;
    if (cut) { this.camPos.copy(this.toPos); this.camLook.copy(this.toLook); this.camFov = this.toFov; this.camShift = this.toShift; }
  }

  /** A burst of paper in these colours. */
  protected burst(at: THREE.Vector3, count: number, colours: (number | string)[], power = 6) {
    if (this.calm) count = Math.ceil(count / 3);
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const ix = this.confettiNext; this.confettiNext = (this.confettiNext + 1) % CONFETTI;
      const c = this.confettiV[ix];
      c.p.copy(at);
      const a = Math.random() * Math.PI * 2, up = 0.5 + Math.random() * 0.9, out = 0.25 + Math.random() * 0.75;
      c.v.set(Math.cos(a) * out * power * 0.55, up * power, Math.sin(a) * out * power * 0.55);
      c.spin.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
      c.life = 1.3 + Math.random() * 0.9; c.s = 0.09 + Math.random() * 0.09;
      this.confetti.setColorAt(ix, col.set(colours[Math.floor(Math.random() * colours.length)]));
    }
    if (this.confetti.instanceColor) this.confetti.instanceColor.needsUpdate = true;
  }

  /** A ring of song on the ground, growing from `from` to `to` across. */
  protected ring(at: THREE.Vector3, colour: number | string, from = 0.4, to = 3.2, dur = 0.7, flat = true) {
    const r = this.rings.find((x) => !x.live) ?? this.rings[0];
    r.live = true; r.t = 0; r.dur = dur; r.from = from; r.to = to;
    r.mesh.position.copy(at);
    r.mesh.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(colour);
    r.mesh.visible = true;
  }

  /** A note of music flying from a to b; resolves when it lands. */
  protected note(a: THREE.Vector3, b: THREE.Vector3, colour: number | string, dur = 0.45): Promise<void> {
    return new Promise((done) => {
      const n = this.notes.find((x) => !x.live) ?? this.notes[0];
      n.done?.();
      n.live = true; n.t = 0; n.dur = dur; n.a.copy(a); n.b.copy(b); n.arc = 0.8 + a.distanceTo(b) * 0.12; n.done = done;
      const mat = n.sprite.material as THREE.SpriteMaterial;
      mat.map = this.noteTex[Math.floor(Math.random() * this.noteTex.length)];
      mat.color.set(colour); mat.needsUpdate = true;
      n.sprite.visible = true;
    });
  }

  // ------------------------------------------------------------------ inside

  private buildFx() {
    const geo = new THREE.PlaneGeometry(1, 0.6);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
    this.confetti = new THREE.InstancedMesh(geo, mat, CONFETTI);
    this.confetti.frustumCulled = false;
    this.dummy.scale.setScalar(0); this.dummy.updateMatrix();
    for (let i = 0; i < CONFETTI; i++) {
      this.confettiV.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), rot: new THREE.Euler(), life: 0, s: 0.1 });
      this.confetti.setMatrixAt(i, this.dummy.matrix);
      this.confetti.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.scene.add(this.confetti);

    const ringGeo = new THREE.RingGeometry(0.42, 0.5, 48);
    for (let i = 0; i < RINGS; i++) {
      const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
      mesh.visible = false; mesh.renderOrder = 5;
      this.scene.add(mesh);
      this.rings.push({ mesh, t: 0, dur: 1, from: 0.4, to: 3, live: false });
    }

    this.noteTex = ["♪", "♫", "★"].map(noteTexture);
    for (let i = 0; i < NOTES; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.noteTex[0], transparent: true, depthWrite: false, toneMapped: false }));
      sprite.visible = false; sprite.scale.setScalar(0.7); sprite.renderOrder = 6;
      this.scene.add(sprite);
      this.notes.push({ sprite, t: 0, dur: 1, a: new THREE.Vector3(), b: new THREE.Vector3(), arc: 1, live: false, done: null });
    }
  }

  private stepFx(dt: number) {
    let any = false;
    for (let i = 0; i < CONFETTI; i++) {
      const c = this.confettiV[i];
      if (c.life <= 0) continue;
      any = true;
      c.life -= dt;
      c.v.y -= 9.5 * dt; c.v.multiplyScalar(1 - 1.1 * dt);
      c.p.addScaledVector(c.v, dt);
      c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
      this.dummy.position.copy(c.p); this.dummy.rotation.copy(c.rot);
      this.dummy.scale.setScalar(c.life <= 0 ? 0 : c.s * Math.min(1, c.life * 3) * 2.2);
      this.dummy.updateMatrix();
      this.confetti.setMatrixAt(i, this.dummy.matrix);
    }
    if (any) this.confetti.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.live) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const s = r.from + (r.to - r.from) * EASE.out(k);
      r.mesh.scale.setScalar(s);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
      if (k >= 1) { r.live = false; r.mesh.visible = false; }
    }

    for (const n of this.notes) {
      if (!n.live) continue;
      n.t += dt;
      const k = Math.min(1, n.t / n.dur);
      n.sprite.position.lerpVectors(n.a, n.b, k);
      n.sprite.position.y += EASE.hop(k) * n.arc;
      n.sprite.scale.setScalar(0.55 + EASE.hop(k) * 0.35);
      (n.sprite.material as THREE.SpriteMaterial).rotation = Math.sin(n.t * 9) * 0.35;
      if (k >= 1) { n.live = false; n.sprite.visible = false; const d = n.done; n.done = null; d?.(); }
    }

    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }

  private stepCamera(dt: number) {
    const k = 1 - Math.exp(-this.camRate * dt);
    this.camPos.lerp(this.toPos, k);
    this.camLook.lerp(this.toLook, k);
    this.camFov += (this.toFov - this.camFov) * k;
    this.camShift += ((this.sideHud ? this.toShift : 0) - this.camShift) * k;
    const sh = this.calm ? 0 : this.shake * this.shake * 0.35;
    this.camera.position.copy(this.camPos);
    if (sh > 0) { this.camera.position.x += Math.sin(this.t * 61) * sh; this.camera.position.y += Math.cos(this.t * 53) * sh; }
    this.camera.fov = this.camFov;
    this.camera.aspect = this.w / this.h;
    // the question card stands on the right: the picture's middle is moved left by `shift` of the width
    const full = this.w * (1 + this.camShift);
    this.camera.setViewOffset(full, this.h, this.w * this.camShift, 0, this.w, this.h);
    this.camera.lookAt(this.camLook);
    this.camera.updateProjectionMatrix();
    if (this.grade) this.grade.uniforms.flash.value = this.calm ? 0 : this.flash * 0.5;
  }

  private resize() {
    this.w = Math.max(2, this.canvas.clientWidth); this.h = Math.max(2, this.canvas.clientHeight);
    this.applyQuality();
  }

  private applyQuality() {
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const ratio = this.quality === "high" ? Math.min(dpr, 1.5) : this.quality === "medium" ? Math.min(dpr, 1.25) : 1;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.w, this.h, false);
    this.composer?.dispose();
    this.composer = null; this.grade = null;
    if (this.quality !== "low") {
      const pw = Math.round(this.w * ratio), ph = Math.round(this.h * ratio);
      const target = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: this.quality === "high" ? 4 : 0 });
      const c = new EffectComposer(this.renderer, target);
      c.setPixelRatio(1); c.setSize(pw, ph);
      c.addPass(new RenderPass(this.scene, this.camera));
      c.addPass(new UnrealBloomPass(new THREE.Vector2(pw / 2, ph / 2), 0.32, 0.4, 0.92));
      c.addPass(new OutputPass());
      this.grade = new ShaderPass(GRADE_SHADER);
      this.grade.uniforms.asp.value = this.w / this.h;
      c.addPass(this.grade);
      this.composer = c;
    }
  }

  private frame = (at: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const raw = this.lastAt ? Math.max(0, (at - this.lastAt) / 1000) : 0.016;
    this.lastAt = at;
    if (this.paused) return;
    const dt = Math.min(raw, 0.05);
    // how fast is this laptop? step the quality down (never up) when it falls behind
    this.frames++; this.elapsed += raw; this.sinceCheck += raw;
    this.frameMs += (raw * 1000 - this.frameMs) * 0.05;
    this.fps = 1000 / Math.max(1, this.frameMs);
    if (!this.fixedQuality && this.loaded && this.elapsed > 3 && this.sinceCheck > 2.5) {
      this.sinceCheck = 0;
      if (this.frameMs > 30 && this.quality !== "low") { this.quality = this.quality === "high" ? "medium" : "low"; this.applyQuality(); }
    }
    this.step(dt);
    this.renderer.info.reset();
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  };
}
