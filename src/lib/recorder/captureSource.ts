// What the controller needs from "the audio side", so the whole state machine
// can run in Node tests against a fake, and in the browser against the real
// AudioContext + microphones.

import type { TrackRole } from "./types";
import { AudioGraph, type PcmBatch } from "./audioGraph";
import { openBoth, openInput, type OpenedTrack } from "./capture";
import { listInputs, PHONE_TEACHER, type InputDevice } from "./devices";
import { OpusPair, type OpusBlob } from "./opusPipeline";

export interface TrackOpen {
  role: TrackRole;
  deviceId: string;
  label: string;
  groupId: string;
  requested: Record<string, unknown>;
  applied: Record<string, unknown>;
  notHonoured: string[];
}

export interface CaptureSource {
  readonly sampleRate: number;
  /** "running" once the teacher's click resumed it. */
  readonly contextState: string;
  resume(): Promise<boolean>;
  listDevices(): Promise<InputDevice[]>;
  openTracks(ids: { teacher: string; room: string }): Promise<Record<TrackRole, TrackOpen>>;
  reopen(role: TrackRole, deviceId: string): Promise<TrackOpen>;
  closeTracks(): void;
  forward(on: boolean): void;
  /** The frame after the last one delivered. */
  readonly lastFrame: number;
  timestamp(): { contextTime: number | null; performanceNow: number };
  onBatch: ((b: PcmBatch) => void) | null;
  onTick: ((frame: number, contextTime: number) => void) | null;
  onTrackEnded: ((role: TrackRole) => void) | null;
  /** Opus candidate: start MediaRecorders on the context's taps. */
  startOpus?(chunkMs: number, onBlob: (b: OpusBlob) => void): void;
  stopOpus?(role?: TrackRole): Promise<void>;
  close(): Promise<void>;
  /**
   * C2 revision (B1): re-make the AudioContext with the microphones that are
   * open, keeping the frame count going (a dead or suspended context). True
   * when the new context runs. Optional.
   */
  rebuild?(): Promise<boolean>;
  /** C2 revision (B1): the context's state changed (suspended / interrupted / closed / running). */
  onStateChange?: ((state: string) => void) | null;
  /** Field finding (room mic ended at 54:51): the browser's device list changed (plugged / unplugged). */
  onDeviceChange?: (() => void) | null;
  /** Is this role's microphone track still live? (catches an `ended` the page never heard). Optional. */
  trackLive?(role: TrackRole): boolean;
  /**
   * Two-channel kit (twoChannel.ts): the teacher microphone is a receiver with two sides; `teacherChannel` is the
   * teacher's. Takes effect at the next open. Batches then carry `student` while the device really sends two
   * channels (`splitActive`). Optional.
   */
  setTwoChannel?(cfg: { teacherChannel: 0 | 1 } | null): void;
  readonly splitActive?: boolean;
}

/** The real thing: one AudioContext, one worklet, two getUserMedia streams. */
export class BrowserCaptureSource implements CaptureSource {
  private opened: Partial<Record<TrackRole, OpenedTrack>> = {};
  private opus: OpusPair | null = null;
  onBatch: ((b: PcmBatch) => void) | null = null;
  onTick: ((frame: number, contextTime: number) => void) | null = null;
  onTrackEnded: ((role: TrackRole) => void) | null = null;
  onStateChange: ((state: string) => void) | null = null;
  /**
   * Frames counted by contexts this source has already replaced: a new
   * context's worklet counts from 0, the engine's timeline must not.
   */
  private frameBase = 0;

  onDeviceChange: (() => void) | null = null;

  private constructor(private g: AudioGraph) {
    this.wire(g);
    try { navigator.mediaDevices?.addEventListener?.("devicechange", () => this.onDeviceChange?.()); } catch { /* no mediaDevices */ }
  }

  /** The teacher's voice is on the phone: nothing is opened for that role here. */
  private phoneTeacher = false;
  private twoCh: { teacherChannel: 0 | 1 } | null = null;

  setTwoChannel(cfg: { teacherChannel: 0 | 1 } | null) { this.twoCh = cfg ? { teacherChannel: cfg.teacherChannel } : null; }
  get splitActive() { return this.g.splitChannel !== null; }

  /** Split the teacher input only when the device really sent two channels; otherwise channel 0, as before. */
  private applySplit() {
    const t = this.opened.teacher;
    const two = !!this.twoCh && !!t && Number(t.applied.channelCount) === 2;
    this.g.split(two ? this.twoCh!.teacherChannel : null);
  }

  trackLive(role: TrackRole): boolean {
    if (role === "teacher" && this.phoneTeacher) return true;
    const o = this.opened[role];
    return !!o && o.track.readyState === "live";
  }

  private wire(g: AudioGraph) {
    const base = this.frameBase;
    g.onBatch = (b) => this.onBatch?.(base ? { ...b, frame: b.frame + base } : b);
    g.onTick = (f, t) => this.onTick?.(f + base, t);
    g.onStateChange = (s) => { if (this.g === g) this.onStateChange?.(s); };
  }

  static async create(sampleRate = 48000): Promise<BrowserCaptureSource> {
    return new BrowserCaptureSource(await AudioGraph.create(sampleRate));
  }

  get sampleRate() { return this.g.sampleRate; }
  get contextState() { return this.g.state; }
  get lastFrame() { return this.g.lastFrame + this.frameBase; }
  get graph() { return this.g; }
  resume() { return this.g.resume(); }
  listDevices() { return listInputs(); }
  timestamp() { return this.g.timestamp(); }
  forward(on: boolean) { this.g.forward(on); }

  private attach(o: OpenedTrack): TrackOpen {
    this.opened[o.role] = o;
    this.g.connect(o.role, o.stream);
    o.track.addEventListener("ended", () => { if (this.opened[o.role] === o) this.onTrackEnded?.(o.role); });
    return {
      role: o.role, deviceId: String(o.applied.deviceId ?? ""), label: o.track.label, groupId: String(o.applied.groupId ?? ""),
      requested: o.requested, applied: o.applied, notHonoured: o.notHonoured,
    };
  }

  async openTracks(ids: { teacher: string; room: string }) {
    this.phoneTeacher = ids.teacher === PHONE_TEACHER.deviceId;
    const both = this.phoneTeacher ? { room: await openInput("room", ids.room), teacher: null } : await openBoth(ids, this.twoCh ? 2 : 1);
    if (this.g.state !== "running") await this.g.resume();
    if (this.g.state !== "running") {
      // Measured (C2 evidence, "arm without a click"): with no user gesture a
      // context made BEFORE capture stays suspended even after resume(), but
      // one created while a microphone capture is live starts running. So
      // with the mics open, make a fresh context rather than give up.
      const old = this.g;
      this.frameBase += old.lastFrame;
      const g = await AudioGraph.create(old.sampleRate);
      this.wire(g);
      this.g = g;
      void old.close();
      this.rebuiltContext = true;
    }
    const room = this.attach(both.room);
    // Phone mode: the worklet's teacher input stays unconnected (zeros); the
    // controller keeps no teacher audio from this laptop.
    const teacher: TrackOpen = both.teacher ? this.attach(both.teacher) : {
      role: "teacher", deviceId: PHONE_TEACHER.deviceId, label: PHONE_TEACHER.label, groupId: PHONE_TEACHER.groupId,
      requested: {}, applied: {}, notHonoured: [],
    };
    this.applySplit();
    return { teacher, room };
  }
  /** True when the context had to be re-made after the mics opened (no gesture). */
  rebuiltContext = false;
  /** How many times rebuild() replaced a context mid-recording. */
  rebuilds = 0;

  /**
   * B1: a context that stopped delivering audio is replaced by a new one,
   * fed by the same open microphones; the frame count carries on from where
   * the old one stopped (the missing wall time is recorded by the engine).
   */
  async rebuild(): Promise<boolean> {
    const old = this.g;
    const g = await AudioGraph.create(old.sampleRate);
    this.frameBase += old.lastFrame;
    this.wire(g);
    this.g = g;
    for (const r of ["teacher", "room"] as TrackRole[]) {
      const o = this.opened[r];
      if (o) { try { old.disconnect(r); } catch { /* */ } g.connect(r, o.stream); }
    }
    g.split(old.splitChannel);
    if (old.forwarding) g.forward(true);
    void old.close();
    this.rebuilds += 1;
    if (g.state !== "running") await g.resume();
    return g.state === "running";
  }

  async reopen(role: TrackRole, deviceId: string) {
    const o = await openInput(role, deviceId, role === "teacher" && this.twoCh ? 2 : 1);
    this.opened[role]?.stream.getTracks().forEach((t) => t.stop());
    const out = this.attach(o);
    if (role === "teacher") this.applySplit();
    return out;
  }

  closeTracks() {
    for (const r of ["teacher", "room"] as TrackRole[]) {
      this.opened[r]?.stream.getTracks().forEach((t) => t.stop());
      this.g.disconnect(r);
      delete this.opened[r];
    }
    this.g.split(null);
  }

  startOpus(chunkMs: number, onBlob: (b: OpusBlob) => void) {
    this.opus = new OpusPair(chunkMs);
    this.opus.onBlob = onBlob;
    this.opus.start({ teacher: this.g.tap("teacher"), room: this.g.tap("room") });
  }
  async stopOpus(role?: TrackRole) {
    if (!this.opus) return;
    if (role) return this.opus.stopTrack(role);
    await this.opus.stop();
    this.opus = null;
  }

  async close() { this.closeTracks(); await this.g.close(); }
}
