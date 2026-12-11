/**
 * Hushbreakers, Boom Shot: the picture of the launcher, on the street of HushWorld. The physics is boomSim.ts, a
 * side-on world in metres; here it stands on the road, running away from the camera: the horn near the riders,
 * the fort of silence down the street, and each piece drawn where the physics says it is.
 *
 * Everything is made of plain shapes (no model files): dark crates, pillars and planks of the Hush with a cold
 * violet edge, brass bells in cages, a brass horn in the crew's colour, and the boom, a ball of light.
 */
import * as THREE from "three";
import { SIM, path, type BoomSim, type Piece } from "@/lib/arcade/boomSim";
import type { HushWorld, StageCam } from "./HushWorld";

/** The physics' x = 0 (the horn) stands here on the road, and its x runs down the street (towards -z). */
const AT = { x: -5, z: -2 };
const CAM_WIDE: StageCam = { pos: [10.6, 6.0, -6.9], look: [-5, 4.4, -10.4], fov: 48, rider: [-3.2, -1.5], tall: { pos: [7.5, 8.5, 9.5], look: [-5, 3.6, -9.5], fov: 34 } };
const DOTS = 22;
const BELL = 0.46;
const TRAIL = 9;

export interface StageHooks {
  /** a cage broke and its bell is free: which bell of the fort */
  ring?: (cage: number) => void;
  /** the boom struck something, 0 to 1 */
  thud?: (power: number) => void;
  /** a shot has come to rest: bells free in this fort now */
  rest?: (freed: number) => void;
}

interface Rig { obj: THREE.Object3D; piece: Piece; bell?: THREE.Object3D; bars?: THREE.Object3D }
interface FreeBell { obj: THREE.Object3D; t: number; x0: number }

export class BoomStage {
  private group: THREE.Group | null = null;
  private sim: BoomSim | null = null;
  private rigs = new Map<number, Rig>();
  private horn = new THREE.Group();
  private barrel = new THREE.Group();
  private dots: THREE.Mesh[] = [];
  private trail: THREE.Mesh[] = [];
  private trailAt: THREE.Vector3[] = [];
  private boomMesh: THREE.Mesh;
  private freeBells: FreeBell[] = [];
  private made: (THREE.BufferGeometry | THREE.Material)[] = [];
  private recoil = 0;
  private t = 0;
  private showDots = true;
  private colour: THREE.Color;
  hooks: StageHooks = {};

  private mats: Record<"hushBlock" | "plank" | "edge" | "bars" | "brass" | "boom" | "dot" | "hornRing", THREE.Material>;
  private geos = new Map<string, THREE.BufferGeometry>();

  constructor(private world: HushWorld, colour: string) {
    this.colour = new THREE.Color(colour);
    const keep = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => { this.made.push(x); return x; };
    this.mats = {
      hushBlock: keep(new THREE.MeshStandardMaterial({ color: 0x1b1433, emissive: 0x4a22b8, emissiveIntensity: 0.3, roughness: 0.55, metalness: 0.45, flatShading: true })),
      plank: keep(new THREE.MeshStandardMaterial({ color: 0x2b2350, emissive: 0x4a22b8, emissiveIntensity: 0.22, roughness: 0.6, metalness: 0.3 })),
      edge: keep(new THREE.LineBasicMaterial({ color: 0xa884ff })),
      bars: keep(new THREE.MeshStandardMaterial({ color: 0x0d0a1c, emissive: 0x9a6bff, emissiveIntensity: 1.5, roughness: 0.4, metalness: 0.8 })),
      brass: keep(new THREE.MeshStandardMaterial({ color: 0xffc247, emissive: 0xff9d1c, emissiveIntensity: 0.8, roughness: 0.28, metalness: 0.85 })),
      boom: keep(new THREE.MeshStandardMaterial({ color: this.colour, emissive: this.colour, emissiveIntensity: 2.6, roughness: 0.2 })),
      dot: keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.6, 2.6), transparent: true, opacity: 0.9, toneMapped: false })),
      hornRing: keep(new THREE.MeshStandardMaterial({ color: this.colour, emissive: this.colour, emissiveIntensity: 1.4, roughness: 0.3 })),
    };
    const sphere = keep(new THREE.SphereGeometry(1, 18, 12));
    this.boomMesh = new THREE.Mesh(sphere, this.mats.boom);
    for (let i = 0; i < DOTS; i++) this.dots.push(new THREE.Mesh(sphere, this.mats.dot));
    for (let i = 0; i < TRAIL; i++) { this.trail.push(new THREE.Mesh(sphere, this.mats.boom)); this.trailAt.push(new THREE.Vector3()); }

    // the horn: a brass bell-mouth on a stand, a ring in the crew's colour round its mouth
    const mouth = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.15, 0.24, 2.5, 24, 1, true)), this.mats.brass);
    (this.mats.brass as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    mouth.position.y = 0.7;
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1.15, 0.11, 10, 32)), this.mats.hornRing);
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.95;
    const back = new THREE.Mesh(sphere, this.mats.brass);
    back.scale.setScalar(0.42); back.position.y = -0.55;
    this.barrel.add(mouth, ring, back);
    const stand = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.16, 0.42, SIM.muzzle.y - 0.2, 10)), this.mats.hushBlock);
    stand.position.y = -(SIM.muzzle.y - 0.2) / 2 - 0.2;
    const foot = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.0, 1.2, 0.25, 16)), this.mats.hushBlock);
    foot.position.y = -SIM.muzzle.y + 0.12;
    this.horn.add(this.barrel, stand, foot);
    this.horn.position.set(AT.x, SIM.muzzle.y, AT.z);
  }

  private box(w: number, h: number, depth: number): { geo: THREE.BufferGeometry; edges: THREE.BufferGeometry } {
    const key = `${w}x${h}x${depth}`;
    let geo = this.geos.get(key), edges = this.geos.get(key + "e");
    if (!geo || !edges) {
      geo = new THREE.BoxGeometry(depth, h, w);
      edges = new THREE.EdgesGeometry(geo);
      this.geos.set(key, geo); this.geos.set(key + "e", edges);
      this.made.push(geo, edges);
    }
    return { geo, edges };
  }

  private build(p: Piece): Rig {
    const obj = new THREE.Group();
    if (p.kind === "cage") {
      // a cage of the Hush: twelve bars round a brass bell
      const { geo, edges } = this.box(p.w, p.h, 1.0);
      const bars = new THREE.Group();
      const shade = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x120b26, transparent: true, opacity: 0.45, depthWrite: false }));
      this.made.push(shade.material as THREE.Material);
      const lines = new THREE.LineSegments(edges, this.mats.edge);
      const bar = this.geos.get("bar") ?? new THREE.BoxGeometry(0.07, p.h, 0.07);
      if (!this.geos.has("bar")) { this.geos.set("bar", bar); this.made.push(bar); }
      for (const [bx, bz] of [[-0.5, -0.5], [-0.5, 0], [-0.5, 0.5], [0.5, -0.5], [0.5, 0], [0.5, 0.5], [0, -0.5], [0, 0.5]]) {
        const m = new THREE.Mesh(bar, this.mats.bars);
        m.position.set(bx * 1.0, 0, bz * p.w);
        bars.add(m);
      }
      bars.add(shade, lines);
      const bell = this.bell(BELL);
      obj.add(bars, bell);
      return { obj, piece: p, bell, bars };
    }
    const depth = p.kind === "plank" ? 2.0 : p.kind === "pillar" ? 1.3 : 1.6;
    const { geo, edges } = this.box(p.w, p.h, depth);
    obj.add(new THREE.Mesh(geo, p.kind === "plank" ? this.mats.plank : this.mats.hushBlock), new THREE.LineSegments(edges, this.mats.edge));
    return { obj, piece: p };
  }

  private bell(r: number): THREE.Object3D {
    let lathe = this.geos.get("bell");
    if (!lathe) {
      const prof = [[0.0, 1.0], [0.3, 0.98], [0.52, 0.8], [0.62, 0.45], [0.72, 0.1], [1.0, -0.25], [1.05, -0.38]].map(([x, y]) => new THREE.Vector2(x, y));
      lathe = new THREE.LatheGeometry(prof, 18);
      this.geos.set("bell", lathe); this.made.push(lathe);
    }
    const g = new THREE.Group();
    const body = new THREE.Mesh(lathe, this.mats.brass);
    const clapper = new THREE.Mesh(this.boomMesh.geometry, this.mats.brass);
    clapper.scale.setScalar(0.22); clapper.position.y = -0.42;
    g.add(body, clapper);
    g.scale.setScalar(r);
    return g;
  }

  /** The horn's ring and the boom take the colour of the crew whose turn it is. */
  setColour(colour: string) {
    this.colour.set(colour);
    for (const m of [this.mats.boom, this.mats.hornRing] as THREE.MeshStandardMaterial[]) { m.color.copy(this.colour); m.emissive.copy(this.colour); }
  }

  /** Put the fort and the horn on the street. */
  open(sim: BoomSim) {
    this.close();
    this.sim = sim;
    const group = this.world.stage(CAM_WIDE, (dt) => this.tick(dt));
    this.group = group;
    group.add(this.horn, this.boomMesh, ...this.dots, ...this.trail);
    this.boomMesh.visible = false;
    for (const m of this.trail) m.visible = false;
    for (const p of sim.pieces()) {
      const rig = this.build(p);
      this.rigs.set(p.id, rig);
      group.add(rig.obj);
      this.place(rig, p);
    }
    sim.hooks = {
      ring: (cage, x, y) => {
        this.world.burst(new THREE.Vector3(AT.x, y, AT.z - x), 0xffd166, 0.7);
        this.hooks.ring?.(cage);
      },
      thud: (speed) => this.hooks.thud?.(Math.min(1, speed / SIM.fast)),
    };
  }

  private place(rig: Rig, p: Piece) {
    rig.obj.position.set(AT.x, p.y, AT.z - p.x);
    rig.obj.rotation.x = p.a;
  }

  /** Point the horn and lay the dotted line. `reach`: how much of the curve is shown, 0 to 1. */
  aim(deg: number, power: number, reach = 1) {
    this.barrel.rotation.x = (deg * Math.PI) / 180 - Math.PI / 2;
    const line = path(deg, power, DOTS, 0.075);
    const shown = Math.max(3, Math.round(line.length * Math.max(0, Math.min(1, reach))));
    this.dots.forEach((d, i) => {
      const at = line[i];
      d.visible = this.showDots && !!at && i < shown;
      if (!at) return;
      d.position.set(AT.x, at.y, AT.z - at.x);
      d.scale.setScalar(0.3 - i * 0.005);
    });
  }

  /** Fire the boom the horn is pointing. False while one is still flying. */
  fire(deg: number, power: number): boolean {
    if (!this.sim || !this.sim.fire(deg, power)) return false;
    this.showDots = false;
    for (const d of this.dots) d.visible = false;
    this.recoil = 1;
    this.trailAt.forEach((v) => v.set(AT.x, SIM.muzzle.y, AT.z));
    this.world.burst(new THREE.Vector3(AT.x, SIM.muzzle.y + 1, AT.z - 1.5), this.colour.getHex(), 0.45);
    return true;
  }

  /** The dotted line comes back for the next boom. */
  ready() { this.showDots = true; }

  private tick(dt: number) {
    const sim = this.sim;
    if (!sim) return;
    this.t += dt;
    const rested = sim.step(dt);
    let boom: Piece | null = null;
    for (const p of sim.pieces()) {
      if (p.kind === "boom") { boom = p; continue; }
      const rig = this.rigs.get(p.id);
      if (!rig) continue;
      if (p.free && !rig.piece.free && rig.bell && rig.bars) {
        // the cage is gone; the bell rings free and rises
        rig.bars.visible = false;
        this.group?.attach(rig.bell);
        this.freeBells.push({ obj: rig.bell, t: 0, x0: rig.bell.position.x });
      }
      rig.piece = p;
      if (!p.free) this.place(rig, p);
    }
    for (const b of this.freeBells) {
      b.t += dt;
      b.obj.position.y += dt * (1.2 + b.t * 1.6);
      b.obj.rotation.z = Math.sin(b.t * 9) * 0.5 * Math.max(0, 1 - b.t / 3);
      b.obj.scale.setScalar(BELL * (1 + Math.min(1.2, b.t * 1.5)) * (b.t > 3.2 ? Math.max(0.001, 1 - (b.t - 3.2) / 0.6) : 1));
      if (b.t > 3.8) b.obj.visible = false;
    }
    this.boomMesh.visible = !!boom;
    if (boom) {
      this.boomMesh.position.set(AT.x, boom.y, AT.z - boom.x);
      this.boomMesh.scale.setScalar((boom.w / 2) * (1 + Math.sin(this.t * 30) * 0.06));
      for (let i = TRAIL - 1; i > 0; i--) this.trailAt[i].copy(this.trailAt[i - 1]);
      this.trailAt[0].copy(this.boomMesh.position);
    }
    this.trail.forEach((m, i) => {
      m.visible = !!boom && i > 0;
      m.position.copy(this.trailAt[i]);
      m.scale.setScalar(Math.max(0.02, (boom ? boom.w / 2 : 0.3) * (0.7 - i * 0.07)));
    });
    this.recoil = Math.max(0, this.recoil - dt * 3.5);
    this.barrel.position.y = -this.recoil * 0.45;
    this.barrel.scale.setScalar(1 + this.recoil * 0.12);
    (this.mats.dot as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(this.t * 5) * 0.25;
    if (rested) this.hooks.rest?.(sim.freed);
  }

  /** Take the fort off the street. */
  close() {
    if (!this.group) return;
    this.world.endStage();
    this.group = null; this.sim = null;
    this.rigs.clear();
    this.freeBells = [];
    this.showDots = true;
  }

  dispose() {
    this.close();
    for (const x of this.made) x.dispose();
    this.made = [];
  }
}
