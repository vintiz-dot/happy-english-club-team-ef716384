/**
 * Hushbreakers, Boom Shot: the launcher's physics (owner, 11 Dec 2026: "an angry bird version that also takes my
 * questions"). An original game in the Hushbreakers city: the Hush has locked the city's bells in cages and stacked
 * them in forts of silence on the street. A right answer loads the crew's horn; the child aims and fires a boom,
 * a ball of sound; a cage that is hit or knocked from its place breaks and its bell rings free.
 *
 * This file is the fort and the flight, with no picture: a side-on world in metres (x along the street away from
 * the horn, y up), run by planck (Box2D, MIT). It runs the same in a test as on the screen, in fixed steps, so the
 * same shots always end the same way. boomShot.ts has the rules (turns, booms, gems); world/BoomStage.ts draws it.
 */
import { Box, Circle, Edge, World, type Body } from "planck";

export const SIM = {
  gravity: 22,
  /** where a boom leaves the horn */
  muzzle: { x: 0, y: 2.2 },
  /** slowest and fastest boom, metres a second, for power 0 and 1 */
  slow: 12, fast: 25,
  /** lowest and highest aim, degrees above the street */
  low: 12, high: 72,
  step: 1 / 60,
  /** a cage moved this far, or tipped this far (radians), lets its bell go */
  moved: 0.5, tipped: 0.55,
  /** a shot is over when everything has been this still for this long, or after `longest` seconds */
  still: 0.35, stillFor: 0.5, longest: 7,
};

export type PieceKind = "crate" | "pillar" | "plank" | "cage" | "boom";
export interface PieceSpec { kind: PieceKind; x: number; y: number; w: number; h: number }
/** One thing in the picture: where it is now. A cage with `free` has let its bell go and is no longer solid. */
export interface Piece extends PieceSpec { id: number; a: number; free: boolean }
export interface Fort { layout: number; x: number; pieces: PieceSpec[]; cages: number }

const CRATE = 1.3, PILLAR_W = 0.5, PILLAR_H = 2.2, PLANK_W = 3.4, PLANK_H = 0.4, CAGE = 1.0;
const crate = (x: number, level: number): PieceSpec => ({ kind: "crate", x, y: CRATE / 2 + level * CRATE, w: CRATE, h: CRATE });
const pillar = (x: number, base: number): PieceSpec => ({ kind: "pillar", x, y: base + PILLAR_H / 2, w: PILLAR_W, h: PILLAR_H });
const plank = (x: number, base: number): PieceSpec => ({ kind: "plank", x, y: base + PLANK_H / 2, w: PLANK_W, h: PLANK_H });
const cage = (x: number, base: number): PieceSpec => ({ kind: "cage", x, y: base + CAGE / 2, w: CAGE, h: CAGE });

/** How many shapes of fort there are. Every one holds three caged bells. */
export const LAYOUTS = 4;
/** The forts a gentle game (under ten) uses: the low ones. */
export const GENTLE_LAYOUTS = [0, 1, 3];

/**
 * A fort of silence. `layout` picks the shape; a gentle fort stands nearer the horn. Every piece rests on the
 * street or on another piece, so the fort stands until it is hit.
 */
export function fort(layout: number, gentle: boolean): Fort {
  const x = gentle ? 11.5 : 14;
  const k = ((Math.round(layout) % LAYOUTS) + LAYOUTS) % LAYOUTS;
  const floor2 = PILLAR_H + PLANK_H;
  let pieces: PieceSpec[];
  if (k === 0) {
    // a gate: a bell on the lintel, one under it, one on a crate behind
    pieces = [pillar(x + 0.3, 0), pillar(x + 2.9, 0), plank(x + 1.6, PILLAR_H), cage(x + 1.6, floor2), cage(x + 1.6, 0), crate(x + 5.2, 0), cage(x + 5.2, CRATE)];
  } else if (k === 1) {
    // three steps of crates, a bell on each
    pieces = [crate(x, 0), cage(x, CRATE), crate(x + 2.3, 0), crate(x + 2.3, 1), cage(x + 2.3, CRATE * 2), crate(x + 4.6, 0), crate(x + 4.6, 1), crate(x + 4.6, 2), cage(x + 4.6, CRATE * 3)];
  } else if (k === 2) {
    // a house of two floors: a bell on each floor and one on the roof
    pieces = [
      pillar(x + 0.3, 0), pillar(x + 2.9, 0), plank(x + 1.6, PILLAR_H), cage(x + 1.6, 0),
      pillar(x + 0.3, floor2), pillar(x + 2.9, floor2), plank(x + 1.6, floor2 + PILLAR_H), cage(x + 1.6, floor2), cage(x + 1.6, floor2 * 2),
    ];
  } else {
    // a bridge on two stacks of crates: a bell on it, one under it, one on a crate behind
    pieces = [crate(x, 0), crate(x, 1), crate(x + 2.6, 0), crate(x + 2.6, 1), plank(x + 1.3, CRATE * 2), cage(x + 1.3, CRATE * 2 + PLANK_H), cage(x + 1.3, 0), crate(x + 5.4, 0), cage(x + 5.4, CRATE)];
  }
  return { layout: k, x, pieces, cages: pieces.filter((p) => p.kind === "cage").length };
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Metres a second for a power of 0 to 1. */
export const speedOf = (power: number) => SIM.slow + (SIM.fast - SIM.slow) * clamp(power, 0, 1);
export const angleOf = (deg: number) => clamp(deg, SIM.low, SIM.high);

/** The curve a boom would fly with nothing in its way: `n` points `dt` apart, stopping at the street. */
export function path(deg: number, power: number, n = 24, dt = 0.07): { x: number; y: number }[] {
  const v = speedOf(power), a = rad(angleOf(deg));
  const out: { x: number; y: number }[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i * dt;
    const y = SIM.muzzle.y + v * Math.sin(a) * t - 0.5 * SIM.gravity * t * t;
    if (y < 0) break;
    out.push({ x: SIM.muzzle.x + v * Math.cos(a) * t, y });
  }
  return out;
}

/**
 * Where the horn points when a turn opens: an aim that lands on the front of the fort. In a gentle game the aim
 * is tried first and nudged until it breaks at least one cage, so a small child who only presses the button
 * still frees a bell.
 */
export function firstAim(layout: number, gentle: boolean): { deg: number; power: number } {
  const f = fort(layout, gentle);
  const deg = 40, a = rad(deg), want = f.x + 0.8;
  // range from a height h: x = v cos a * (v sin a + sqrt(v^2 sin^2 a + 2 g h)) / g ; solved for v by halving
  let lo = SIM.slow, hi = SIM.fast;
  for (let i = 0; i < 24; i++) {
    const v = (lo + hi) / 2;
    const x = (v * Math.cos(a) * (v * Math.sin(a) + Math.sqrt(v * v * Math.sin(a) ** 2 + 2 * SIM.gravity * SIM.muzzle.y))) / SIM.gravity;
    if (x < want) lo = v; else hi = v;
  }
  const power = Math.round(((lo - SIM.slow) / (SIM.fast - SIM.slow)) * 100) / 100;
  if (!gentle) return { deg, power };
  for (const more of [0, 0.04, -0.04, 0.08, 0.12, -0.08, 0.16, 0.2]) {
    const p = Math.round(clamp(power + more, 0, 1) * 100) / 100;
    if (runShot(new BoomSim(layout, true), deg, p) > 0) return { deg, power: p };
  }
  return { deg, power };
}

interface Tag { id: number; spec: PieceSpec; rest: { x: number; y: number; a: number }; free: boolean }

export interface SimHooks {
  /** a cage broke: its number among the cages, and where */
  ring?: (cage: number, x: number, y: number) => void;
  /** the boom struck something, with how hard (metres a second) */
  thud?: (speed: number, x: number, y: number) => void;
}

export class BoomSim {
  readonly fort: Fort;
  private world: World;
  private bodies: { body: Body; tag: Tag }[] = [];
  private boom: { body: Body; tag: Tag; age: number } | null = null;
  private acc = 0;
  private quiet = 0;
  private toFree: Tag[] = [];
  private nextId = 0;
  private boomR: number;
  hooks: SimHooks = {};
  /** cages broken so far */
  freed = 0;
  /** booms fired so far */
  shots = 0;

  constructor(layout: number, private gentle: boolean) {
    this.fort = fort(layout, gentle);
    this.boomR = gentle ? 0.8 : 0.6;
    this.world = new World({ gravity: { x: 0, y: -SIM.gravity } });
    const ground = this.world.createBody();
    ground.createFixture({ shape: new Edge({ x: -60, y: 0 }, { x: 120, y: 0 }), friction: 0.9 });
    for (const spec of this.fort.pieces) {
      const body = this.world.createBody({ type: "dynamic", position: { x: spec.x, y: spec.y }, angularDamping: 0.4 });
      const light = spec.kind === "cage";
      body.createFixture({ shape: new Box(spec.w / 2, spec.h / 2), density: light ? 0.45 : spec.kind === "plank" ? 0.7 : 0.9, friction: 0.7, restitution: 0.02 });
      const tag: Tag = { id: this.nextId++, spec, rest: { x: spec.x, y: spec.y, a: 0 }, free: false };
      body.setUserData(tag);
      this.bodies.push({ body, tag });
    }
    // the boom striking a cage breaks it at once
    this.world.on("begin-contact", (c) => {
      const a = c.getFixtureA().getBody(), b = c.getFixtureB().getBody();
      const ta = a.getUserData() as Tag | null, tb = b.getUserData() as Tag | null;
      const boomTag = ta?.spec.kind === "boom" ? ta : tb?.spec.kind === "boom" ? tb : null;
      if (!boomTag) return;
      const other = boomTag === ta ? tb : ta;
      const boomBody = boomTag === ta ? a : b;
      const v = boomBody.getLinearVelocity(), p = boomBody.getPosition();
      const speed = Math.hypot(v.x, v.y);
      if (speed > 2) this.hooks.thud?.(speed, p.x, p.y);
      if (other?.spec.kind === "cage" && !other.free && !this.toFree.includes(other)) this.toFree.push(other);
    });
    // let the fort settle on the street, then remember where everything rests
    for (let i = 0; i < 90; i++) this.world.step(SIM.step, 8, 3);
    for (const { body, tag } of this.bodies) { const p = body.getPosition(); tag.rest = { x: p.x, y: p.y, a: body.getAngle() }; }
  }

  /** A boom is in the air or the fort is still falling. */
  get busy(): boolean { return this.boom !== null; }
  get cages(): number { return this.fort.cages; }

  /** Fire a boom. Nothing happens while one is still flying. */
  fire(deg: number, power: number): boolean {
    if (this.boom) return false;
    const v = speedOf(power), a = rad(angleOf(deg));
    const spec: PieceSpec = { kind: "boom", x: SIM.muzzle.x, y: SIM.muzzle.y, w: this.boomR * 2, h: this.boomR * 2 };
    const body = this.world.createBody({ type: "dynamic", position: { ...SIM.muzzle }, bullet: true, linearDamping: 0.02, angularDamping: 0.6 });
    body.createFixture({ shape: new Circle(this.boomR), density: this.gentle ? 5 : 6, friction: 0.5, restitution: 0.18 });
    body.setLinearVelocity({ x: v * Math.cos(a), y: v * Math.sin(a) });
    const tag: Tag = { id: this.nextId++, spec, rest: { ...SIM.muzzle, a: 0 }, free: false };
    body.setUserData(tag);
    this.boom = { body, tag, age: 0 };
    this.quiet = 0;
    this.shots++;
    return true;
  }

  /** Run `dt` seconds in fixed steps. Returns true on the step a shot comes to rest. */
  step(dt: number): boolean {
    let ended = false;
    this.acc = Math.min(this.acc + Math.max(0, dt), 0.25);
    while (this.acc >= SIM.step) {
      this.acc -= SIM.step;
      if (this.one()) ended = true;
    }
    return ended;
  }

  private one(): boolean {
    this.world.step(SIM.step, 8, 3);
    // cages knocked out of place let go too
    for (const { body, tag } of this.bodies) {
      if (tag.spec.kind !== "cage" || tag.free) continue;
      const p = body.getPosition();
      if (Math.hypot(p.x - tag.rest.x, p.y - tag.rest.y) > SIM.moved || Math.abs(body.getAngle() - tag.rest.a) > SIM.tipped) {
        if (!this.toFree.includes(tag)) this.toFree.push(tag);
      }
    }
    for (const tag of this.toFree.splice(0)) {
      const at = this.bodies.find((b) => b.tag === tag);
      if (!at || tag.free) continue;
      tag.free = true;
      const p = at.body.getPosition();
      tag.rest = { x: p.x, y: p.y, a: at.body.getAngle() };
      this.world.destroyBody(at.body);
      this.freed++;
      this.hooks.ring?.(this.bodies.filter((b) => b.tag.spec.kind === "cage").findIndex((b) => b.tag === tag), p.x, p.y);
    }
    if (!this.boom) return false;
    this.boom.age += SIM.step;
    const bp = this.boom.body.getPosition();
    const gone = bp.x > 70 || bp.x < -20 || bp.y < -5;
    let moving = false;
    for (const { body, tag } of this.bodies) {
      if (tag.free) continue;
      const v = body.getLinearVelocity();
      if (Math.hypot(v.x, v.y) > SIM.still || Math.abs(body.getAngularVelocity()) > SIM.still * 2) { moving = true; break; }
    }
    if (!moving && !gone) {
      const v = this.boom.body.getLinearVelocity();
      if (Math.hypot(v.x, v.y) > SIM.still * 2) moving = true;
    }
    this.quiet = moving ? 0 : this.quiet + SIM.step;
    const over = this.boom.age > 0.8 && (this.quiet >= SIM.stillFor || this.boom.age >= SIM.longest || this.freed >= this.cages && this.boom.age > 1.6);
    if (!over) return false;
    this.world.destroyBody(this.boom.body);
    this.boom = null;
    return true;
  }

  /** Everything to draw, where it is now. */
  pieces(): Piece[] {
    const out: Piece[] = this.bodies.map(({ body, tag }) => {
      if (tag.free) return { ...tag.spec, id: tag.id, x: tag.rest.x, y: tag.rest.y, a: tag.rest.a, free: true };
      const p = body.getPosition();
      return { ...tag.spec, id: tag.id, x: p.x, y: p.y, a: body.getAngle(), free: false };
    });
    if (this.boom) {
      const p = this.boom.body.getPosition();
      out.push({ ...this.boom.tag.spec, id: this.boom.tag.id, x: p.x, y: p.y, a: this.boom.body.getAngle(), free: false });
    }
    return out;
  }
}

/** Fire one boom at a fresh or standing fort and run it to rest: how many cages are broken afterwards. */
export function runShot(sim: BoomSim, deg: number, power: number): number {
  if (!sim.fire(deg, power)) return sim.freed;
  for (let i = 0; i < (SIM.longest + 2) * 60; i++) if (sim.step(SIM.step)) break;
  return sim.freed;
}
