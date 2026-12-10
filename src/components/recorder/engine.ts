/**
 * The one door from the recorder screens to the capture engine
 * (src/lib/recorder). Screens never import the engine directly: they take an
 * `EngineApi` from RecorderDeps, and this file is the browser one. A preview
 * or a test swaps the whole object for a scripted stand-in.
 *
 * The probe below is the setup wizard's "test the microphones": it uses the
 * engine's own capture pieces (one AudioContext + worklet, exact deviceIds,
 * processing OFF, read back) so what the wizard hears is what a lesson
 * records. Nothing it captures is uploaded; the test clips live in memory as
 * blob: URLs and are dropped when the wizard closes.
 */

import {
  BrowserCaptureSource, createRecorder, encodeWav, floatToInt16, getInstallId, listInputs, loadProfile, measure,
  profileRow, saveProfile, setupFromOtherBrowsers, supabaseBackend, swapVerdict, watchDevices,
  identicalBlocks,
  type DeviceProfile, type InputDevice, type Level, type Recorder, type SideWindow, type SupabaseLike, type SwapMeasurement, type TrackRole,
} from "@/lib/recorder";
import { files } from "@/lib/files";
import { studentChannelSink } from "@/lib/studentChannel";

/** What the daily screen uses of a Recorder. */
export type RecorderLike = Pick<Recorder,
  "state" | "recordingId" | "on" | "prepare" | "recover" | "arm" | "marker" | "stop" | "swapMeasurement" | "extend" | "uploadProgress" | "dispose" | "serverNow" | "setProfile"
  | "signOut" | "othersPending" | "heldAudio" | "durable" | "discardLocal" | "current"> & Partial<Pick<Recorder, "micsOpen" | "soundRunning" | "resend" | "localIds" | "unfinished" | "armedSessions" | "startNow">>;

export interface ProbeClip { url: string; seconds: number; peakDb: number }
export interface ProbeResult {
  teacher: ProbeClip; room: ProbeClip; swap: SwapMeasurement;
  /** Two-channel kit: the students' side (the side that is not the teacher's). */
  student?: ProbeClip;
}

/** Two-channel kit (twoChannel.ts): both sides of the teacher's receiver, live. */
export interface SideLevels { left: Level; right: Level; /** The two sides carried one identical signal in this block. */ same: boolean }

/** Both microphones open for the wizard: live levels, a short test recording. */
export interface Probe {
  onLevel(fn: (l: { teacher: Level; room: Level }) => void): () => void;
  /** Speech-weighted swap verdict over what was heard since the last reset. */
  swapSoFar(): SwapMeasurement;
  resetSwap(): void;
  record(seconds: number, onProgress?: (s: number) => void): Promise<ProbeResult>;
  notHonoured: Record<TrackRole, string[]>;
  close(): Promise<void>;
  /** Two-channel kit: the teacher receiver delivered two separate channels (false: one, or not asked). */
  readonly twoSides?: boolean;
  /** Two-channel kit: each side's level, about 10 times a second. */
  onSides?(fn: (l: SideLevels) => void): () => void;
  /**
   * Two-channel kit: which side the meters, the swap check and the test clip treat as the teacher. null (10 Dec
   * 2026): the side is not known yet, so they hear both sides together, as a set-up saved without the check records.
   */
  setTeacherSide?(c: 0 | 1 | null): void;
  /** Two-channel kit: collect each side's level for `seconds` ("Speak now"). */
  listenSides?(seconds: number, onProgress?: (s: number) => void): Promise<{ windows: SideWindow[]; sameBlocks: number; blocks: number }>;
}

export interface EngineApi {
  createRecorder(o: { client: SupabaseLike; userId: string; profile: DeviceProfile | null }): Promise<RecorderLike>;
  loadProfile(userId: string): DeviceProfile | null;
  saveProfile(p: DeviceProfile): void;
  getInstallId(): string;
  /** Asks for the microphone permission once, so the list has labels. */
  requestPermission(): Promise<void>;
  listInputs(): Promise<InputDevice[]>;
  watchDevices(fn: (inputs: InputDevice[]) => void): () => void;
  /** twoChannel: open the teacher microphone asking for two channels (a two-transmitter receiver). */
  openProbe(ids: { teacher: string; room: string; twoChannel?: boolean }): Promise<Probe>;
  /** Saves the profile row (labels and hashes, never ids) to recorder_device_profiles as the signed-in teacher. */
  saveProfileToServer(client: SupabaseLike, p: DeviceProfile): Promise<string | null>;
  /**
   * 10 Dec 2026: this browser's saved microphones, with the two-channel kit's set-up taken from this teacher's
   * other browser when this one has none for the same receiver (twoChannel.setupFromOtherBrowsers). Never throws,
   * never waits longer than 4 s: without an answer the profile is as it was.
   */
  profileWithKit?(client: SupabaseLike, userId: string): Promise<DeviceProfile | null>;
  battery(): Promise<{ charging: boolean; level: number } | null>;
  userAgent(): string;
}

// The engine's swap test needs the louder track above this to count a window (health.ts default).
const SPEECH_DB = -40;

async function openBrowserProbe(ids: { teacher: string; room: string; twoChannel?: boolean }): Promise<Probe> {
  const src = await BrowserCaptureSource.create(48000);
  await src.resume();
  // Two-channel kit: the worklet sends the left side as `teacher` and the right as `student`; `side` below says
  // which one the teacher wears.
  if (ids.twoChannel) src.setTwoChannel({ teacherChannel: 0 });
  let opened;
  try { opened = await src.openTracks({ teacher: ids.teacher, room: ids.room }); }
  catch (e) { await src.close(); throw e; }
  const twoSides = src.splitActive;
  // Not known until the which-side check says: until then the teacher meter and clip are both sides together.
  let side: 0 | 1 | null = null;
  const together = (l: Float32Array, r: Float32Array) => {
    if (identicalBlocks(l, r)) return l;
    const out = new Float32Array(l.length);
    for (let i = 0; i < l.length; i++) { const v = l[i] + r[i]; out[i] = v > 1 ? 1 : v < -1 ? -1 : v; }
    return out;
  };
  const listeners = new Set<(l: { teacher: Level; room: Level }) => void>();
  const sideListeners = new Set<(l: SideLevels) => void>();
  let diffs: number[] = [];
  let sink: { teacher: Float32Array[]; room: Float32Array[]; student: Float32Array[] } | null = null;
  let sideSink: { windows: SideWindow[]; sameBlocks: number; blocks: number } | null = null;
  let lastEmit = 0;
  src.onBatch = (b) => {
    const left = b.teacher, right = b.student ?? null;
    const tb = !right ? left : side === null ? together(left, right) : side === 1 ? right : left;
    const sb = right && side !== null ? (side === 1 ? left : right) : null;
    const t = measure(tb), r = measure(b.room);
    if (Math.max(t.rmsDb, r.rmsDb) > SPEECH_DB) diffs.push(t.rmsDb - r.rmsDb);
    if (sink) { sink.teacher.push(tb.slice()); sink.room.push(b.room.slice()); if (sb) sink.student.push(sb.slice()); }
    let sides: SideLevels | null = null;
    if (right) {
      const l = measure(left), rr = measure(right);
      sides = { left: l, right: rr, same: identicalBlocks(left, right) };
      if (sideSink) {
        sideSink.windows.push({ leftDb: l.rmsDb, rightDb: rr.rmsDb });
        sideSink.blocks += 1;
        if (sides.same) sideSink.sameBlocks += 1;
      }
    }
    const now = performance.now();
    if (now - lastEmit > 90) {
      lastEmit = now;
      for (const fn of listeners) fn({ teacher: t, room: r });
      if (sides) for (const fn of sideListeners) fn(sides);
    }
  };
  src.forward(true);
  const urls: string[] = [];
  const clip = (parts: Float32Array[]): ProbeClip => {
    const n = parts.reduce((k, p) => k + p.length, 0);
    const all = new Float32Array(n); let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    const pcm = new Int16Array(n); floatToInt16(all, pcm);
    const url = URL.createObjectURL(new Blob([encodeWav(pcm, src.sampleRate) as BlobPart], { type: "audio/wav" }));
    urls.push(url);
    return { url, seconds: n / src.sampleRate, peakDb: measure(all).peakDb };
  };
  return {
    onLevel(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    swapSoFar: () => swapVerdict(diffs, 20),
    resetSwap: () => { diffs = []; },
    async record(seconds, onProgress) {
      diffs = [];
      sink = { teacher: [], room: [], student: [] };
      const t0 = performance.now();
      await new Promise<void>((ok) => {
        const iv = setInterval(() => {
          const s = (performance.now() - t0) / 1000;
          onProgress?.(Math.min(seconds, s));
          if (s >= seconds) { clearInterval(iv); ok(); }
        }, 200);
      });
      const got = sink; sink = null;
      return { teacher: clip(got.teacher), room: clip(got.room), swap: swapVerdict(diffs, 20), ...(got.student.length ? { student: clip(got.student) } : {}) };
    },
    notHonoured: { teacher: opened.teacher.notHonoured, room: opened.room.notHonoured },
    twoSides,
    onSides(fn) { sideListeners.add(fn); return () => sideListeners.delete(fn); },
    setTeacherSide(c) { if (c !== side) { side = c; diffs = []; } },
    async listenSides(seconds, onProgress) {
      sideSink = { windows: [], sameBlocks: 0, blocks: 0 };
      const t0 = performance.now();
      await new Promise<void>((ok) => {
        const iv = setInterval(() => {
          const s = (performance.now() - t0) / 1000;
          onProgress?.(Math.min(seconds, s));
          if (s >= seconds) { clearInterval(iv); ok(); }
        }, 100);
      });
      const got = sideSink; sideSink = null;
      return got;
    },
    async close() {
      src.onBatch = null;
      for (const u of urls) URL.revokeObjectURL(u);
      await src.close();
    },
  };
}

export const browserEngine: EngineApi = {
  // Chunks and the manifest go through the one file store: R2 once the bucket is in R2_BUCKETS (src/lib/files.ts).
  // 7 Dec 2026: a two-channel kit's students' side is kept on this laptop and sent as a mic after class.
  createRecorder: (o) => createRecorder({ ...o, files, studentSink: studentChannelSink({ userId: o.userId, setup: () => loadProfile(o.userId)?.twoChannel ?? null }) }),
  loadProfile,
  saveProfile,
  getInstallId,
  async requestPermission() {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    s.getTracks().forEach((t) => t.stop());
  },
  listInputs,
  watchDevices,
  openProbe: openBrowserProbe,
  async saveProfileToServer(client, p) {
    const row = await profileRow(p, navigator.userAgent);
    const { id } = await supabaseBackend(client).upsertDeviceProfile(row);
    return id ?? null;
  },
  async profileWithKit(client, userId) {
    const p = loadProfile(userId);
    if (!p || p.twoChannel || p.teacherOnPhone) return p;
    // A copied set-up that loadProfile just dropped (older than this browser's mic check): this browser's row says so too.
    if (p.checks?.two_channel_dropped && !p.checks.two_channel_dropped_sent) {
      const told: DeviceProfile = { ...p, checks: { ...p.checks, two_channel_dropped_sent: true } };
      saveProfile(told);
      void this.saveProfileToServer(client, told).catch(() => null);
    }
    try {
      const ask = (client as any).from("recorder_device_profiles").select("install_id, teacher_label, checks, updated_at").eq("user_id", userId);
      const res: any = await Promise.race([ask, new Promise((r) => setTimeout(() => r(null), 4000))]);
      const setup = setupFromOtherBrowsers({ installId: p.installId, teacherLabel: p.teacher.label, hasSetup: false, verifiedAt: p.verifiedAt }, (res?.data ?? []) as any[]);
      if (!setup) return p;
      const next: DeviceProfile = { ...p, twoChannel: setup };
      saveProfile(next);
      void this.saveProfileToServer(client, next).catch(() => null);   // this browser's row says so too
      return next;
    } catch { return p; }
  },
  async battery() {
    try {
      const b = await (navigator as any).getBattery?.();
      return b ? { charging: !!b.charging, level: Number(b.level) } : null;
    } catch { return null; }
  },
  userAgent: () => (typeof navigator !== "undefined" ? navigator.userAgent : ""),
};
