/**
 * The listening state machine. Pure of the browser: it is fed 16 kHz samples and
 * calls the ListenerEvents; the speaker check is handed in as `embed`.
 *
 *   listening  every speech onset (speech after a pause of 200 ms) is scored against the
 *              teacher's "HEC" templates (subsequence DTW) once 1.2 s of it exists, or as
 *              soon as the speaker pauses
 *   recording  wake word heard: keep going until 800 ms of silence or 7 s, then cut the clip
 *              (200 ms before the wake word .. 200 ms after the last sound)
 *   checking   embed the clip, cosine against the profile, send or reject. On the teacher's
 *              clip-on mic (hooks.closeMic, 7 Dec 2026) loudness comes first: a command about
 *              as loud as the wearer usually is counts as the teacher (closeVerdict below)
 *
 * Imports only listener modules and types.
 */
import type { CommandClip, ListenerEvents, VoiceprintProfile } from "../listenerApi";
import { cosine, energyDb } from "./dsp";
import { wakeScore } from "./dtw";
import { fitForEmbedding } from "./embedding";
import { MFCC_FRAME, MFCC_HOP, mfccStatic, withDeltas } from "./mfcc";
import { OnlineVad } from "./vad";
import { floatToWavBase64 } from "./wav";
import { fromStored } from "./calibrate";
import { closeMicCheck, LevelTracker, speechLevelDb, type CloseMicCheck } from "./closeMic";

export const RATE = 16000;
export const PRE_ROLL_S = 0.2;
export const END_SILENCE_FRAMES = 80; // + the VAD hangover (8) = about 900 ms of quiet
export const MAX_CLIP_S = 7;
export const MIN_CLIP_S = 0.8;
export const MIN_AFTER_WAKE_FRAMES = 20; // speech needed after the wake word, or there is no command
const ONSET_GAP = 20; // frames of quiet before speech counts as a new onset
const ONSET_DEBOUNCE = 4; // frames of speech before an onset is believed
const CHECK_AFTER = 120; // frames of speech after the onset when it is scored regardless
const PAUSE_CHECK = 25; // frames of quiet after the onset that make it score early
const WINDOW_FRAMES = 130;
const RING_SECONDS = 20;
const FEAT_RING = 1000;

/**
 * The teacher-check threshold for a clip of this length (1 Dec 2026): short
 * clips score lower against the voiceprint, so a clip of 1.5 s or less is held
 * to the profile's `shortThreshold` (learnt from 1.5 s windows of the reading),
 * one of 3 s or more to `threshold`, and between the two it moves in a
 * straight line. A profile without `shortThreshold` uses `threshold` for all.
 */
export function speakerThresholdFor(profile: Pick<VoiceprintProfile, "threshold" | "shortThreshold">, seconds: number): number {
  const long = profile.threshold;
  const short = typeof profile.shortThreshold === "number" && Number.isFinite(profile.shortThreshold) ? Math.min(profile.shortThreshold, long) : long;
  const t = Math.max(0, Math.min(1, (seconds - 1.5) / 1.5));
  return short + t * (long - short);
}

/**
 * A clip scoring at most this much under its threshold is "not quite you" (5 Dec 2026): it is
 * still sent, but nothing it says saves by itself; the teacher confirms, and that teaches the
 * voiceprint (adapt.ts). Further below, it is not the teacher and nothing is sent.
 */
export const NEAR_MISS_MARGIN = 0.15;
/** Never treat a clip as possibly the teacher below this score, whatever the threshold. */
export const NEAR_MISS_FLOOR = 0.15;

/** sure: the teacher. near: not quite (the card waits for Confirm). no: not the teacher, nothing is sent. */
export function speakerVerdict(score: number, threshold: number): "sure" | "near" | "no" {
  if (!Number.isFinite(score)) return "no";
  if (score >= threshold) return "sure";
  return score >= Math.max(NEAR_MISS_FLOOR, threshold - NEAR_MISS_MARGIN) ? "near" : "no";
}

/**
 * The verdict on the teacher's clip-on (7 Dec 2026). Loud like the wearer: the teacher, unless the
 * voice is plainly someone else's (under the near-miss floor), and then the card waits for Confirm.
 * Quieter, or nothing to compare with: the voiceprint decides as everywhere else.
 */
export function closeVerdict(check: CloseMicCheck, score: number, threshold: number): "sure" | "near" | "no" {
  if (check.close === true) return Number.isFinite(score) && score >= NEAR_MISS_FLOOR ? "sure" : "near";
  return speakerVerdict(score, threshold);
}

export interface EngineHooks {
  embed(wave: Float32Array): Promise<Float32Array>;
  /**
   * Is the microphone in use the teacher's clip-on now, and is it the one the profile was set up
   * with (whose `speechDb` may then stand in until the running level is known)? Absent = no.
   */
  closeMic?(): { on: boolean; sameMicAsProfile: boolean };
  /** Diagnostics only. */
  onWakeCheck?(info: { score: number; dists: number[]; heard: boolean; ms: number }): void;
}

type Phase = "listening" | "recording";

export class ListenerEngine {
  private readonly cap = RATE * RING_SECONDS;
  private ring = new Float32Array(this.cap);
  private total = 0;
  private feats: Float32Array[] = new Array(FEAT_RING);
  private nextFrame = 0;
  private vad = new OnlineVad();
  private phase: Phase = "listening";
  private paused = false;
  private stopped = false;
  private speechRun = 0;
  private silenceRun = 99; // quiet frames just before now
  private gapBeforeRun = 99;
  private pending: { frame: number }[] = [];
  private lastSpeechFrame = -1;
  private wakeFrame = 0;
  private wakeEnd = 0;
  private clipStart = 0;
  private levelAcc = 0;
  private levelN = 0;
  private checks = 0;
  private levels = new LevelTracker();
  private readonly templates: Float32Array[][];

  private profile: VoiceprintProfile;

  constructor(profile: VoiceprintProfile, private readonly events: ListenerEvents, private readonly hooks: EngineHooks) {
    this.profile = profile;
    this.templates = profile.wakeTemplates.map(fromStored);
  }

  /** A voiceprint learnt from a Confirm: same wake templates, new speaker centre and thresholds. */
  updateProfile(profile: VoiceprintProfile): void {
    this.profile = { ...profile, wakeTemplates: this.profile.wakeTemplates, wakeThreshold: this.profile.wakeThreshold };
  }

  /** Feed 16 kHz mono samples in [-1,1]. */
  push(x: Float32Array): void {
    if (this.paused || this.stopped || !x.length) return;
    // write to the ring
    for (let i = 0; i < x.length; i++) this.ring[(this.total + i) % this.cap] = x[i];
    this.total += x.length;
    // level meter: about 15 a second
    let s = 0;
    for (let i = 0; i < x.length; i++) s += x[i] * x[i];
    this.levelAcc += s; this.levelN += x.length;
    if (this.levelN >= RATE / 15) {
      const db = 10 * Math.log10(this.levelAcc / this.levelN + 1e-10);
      this.events.onLevel?.(Math.max(0, Math.min(1, (db + 60) / 50)));
      this.levelAcc = 0; this.levelN = 0;
    }
    while (this.total >= this.nextFrame * MFCC_HOP + MFCC_FRAME) this.frame(this.nextFrame++);
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.events.onState("paused");
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.phase = "listening";
    this.pending = [];
    this.vad.reset();
    this.speechRun = 0; this.silenceRun = 99; this.gapBeforeRun = 99;
    this.nextFrame = Math.ceil(this.total / MFCC_HOP);
    this.events.onState("listening");
  }

  stop(): void { this.stopped = true; }

  /**
   * The sound had a gap (the microphone was opened again after a call, a
   * locked screen or a pause on an iPhone): forget any half-heard command.
   */
  resync(): void {
    if (this.stopped) return;
    const was = this.phase;
    this.phase = "listening";
    this.pending = [];
    this.vad.reset();
    this.speechRun = 0; this.silenceRun = 99; this.gapBeforeRun = 99;
    this.nextFrame = Math.ceil(this.total / MFCC_HOP);
    if (was === "recording" && !this.paused) this.events.onState("listening");
  }

  /** Another microphone is in use: the wearer's level heard so far was another microphone's. */
  forgetLevels(): void { this.levels.reset(); }

  /** Number of wake checks run so far (for the tests). */
  get wakeChecks(): number { return this.checks; }

  private slice(a: number, b: number): Float32Array {
    const out = new Float32Array(b - a);
    for (let i = a; i < b; i++) out[i - a] = this.ring[i % this.cap];
    return out;
  }

  private frame(f: number): void {
    const o = f * MFCC_HOP;
    const samples = this.slice(o, o + MFCC_FRAME);
    this.feats[f % FEAT_RING] = mfccStatic(samples);
    const db = energyDb(samples);
    const speech = this.vad.update(db);
    if (speech) this.levels.push(db);
    if (speech) {
      if (this.speechRun === 0) this.gapBeforeRun = this.silenceRun;
      this.speechRun++; this.silenceRun = 0; this.lastSpeechFrame = f;
    } else {
      this.speechRun = 0; this.silenceRun++;
    }

    if (this.phase === "recording") {
      const elapsed = (f * MFCC_HOP + MFCC_FRAME - this.wakeFrame * MFCC_HOP) / RATE;
      if (this.silenceRun >= END_SILENCE_FRAMES || elapsed >= MAX_CLIP_S) this.finishClip();
      return;
    }

    if (speech && this.speechRun === ONSET_DEBOUNCE && this.gapBeforeRun >= ONSET_GAP) {
      this.pending.push({ frame: f - ONSET_DEBOUNCE + 1 });
    }
    if (!this.pending.length) return;
    const p = this.pending[0];
    const age = f - p.frame;
    const spokeAndStopped = this.silenceRun >= PAUSE_CHECK && f - this.silenceRun > p.frame && age >= PAUSE_CHECK;
    if (age >= CHECK_AFTER || spokeAndStopped) {
      this.pending.shift();
      const end = this.checkWake(p.frame, f);
      if (end !== null) this.startRecording(p.frame, end);
    }
  }

  /** Returns the absolute frame where the wake word ended, or null when it was not heard. */
  private checkWake(onset: number, now: number): number | null {
    const t0 = performance.now();
    const from = Math.max(onset - 2, now - FEAT_RING + 1, 0);
    const to = Math.min(now, onset + WINDOW_FRAMES);
    const raw: Float32Array[] = [];
    for (let k = from; k <= to; k++) raw.push(this.feats[k % FEAT_RING]);
    const seq = withDeltas(raw);
    const { score, dists, end } = wakeScore(this.templates, seq);
    const heard = score <= this.profile.wakeThreshold;
    this.checks++;
    this.hooks.onWakeCheck?.({ score, dists, heard, ms: performance.now() - t0 });
    return heard ? from + Math.max(0, end) : null;
  }

  private startRecording(onset: number, wakeEnd: number): void {
    this.phase = "recording";
    this.wakeFrame = onset;
    this.wakeEnd = wakeEnd;
    this.pending = [];
    this.clipStart = Math.max(0, onset * MFCC_HOP - Math.round(PRE_ROLL_S * RATE), this.total - this.cap + 1);
    this.events.onState("recording");
  }

  private finishClip(): void {
    const end = Math.min(this.total, this.lastSpeechFrame * MFCC_HOP + MFCC_FRAME + Math.round(0.2 * RATE));
    const start = this.clipStart;
    this.phase = "listening";
    this.pending = [];
    this.speechRun = 0;
    const clip = this.slice(start, Math.max(start, end));
    const afterWake = this.lastSpeechFrame - this.wakeEnd;
    if (clip.length < MIN_CLIP_S * RATE || afterWake < MIN_AFTER_WAKE_FRAMES) {
      this.events.onRejected("too_short");
      this.events.onState("listening");
      return;
    }
    this.events.onState("checking");
    this.hooks.embed(fitForEmbedding(clip)).then(
      (emb) => {
        const score = cosine(emb, this.profile.embedding);
        const threshold = speakerThresholdFor(this.profile, clip.length / RATE);
        const cm = this.hooks.closeMic?.();
        const check = cm?.on
          ? closeMicCheck(
              speechLevelDb(clip),
              this.levels.wearerDb(),
              cm.sameMicAsProfile && typeof this.profile.speechDb === "number" ? this.profile.speechDb : null,
            )
          : null;
        const verdict = check ? closeVerdict(check, score, threshold) : speakerVerdict(score, threshold);
        const near = verdict === "near";
        if (verdict !== "no") {
          const wavBase64 = floatToWavBase64(clip, RATE);
          const c: CommandClip = {
            wavBase64,
            durationMs: Math.round((clip.length / RATE) * 1000),
            speakerScore: score,
            speakerThreshold: threshold,
            embedding: Array.from(emb),
            ...(near ? { unsure: true } : {}),
            ...(check ? { closeMic: check } : {}),
          };
          this.events.onCommand(c);
        } else this.events.onRejected("not_teacher", score, threshold, check ?? undefined);
        if (this.phase === "listening" && !this.paused) this.events.onState("listening");
      },
      (err) => {
        this.events.onState("error", err instanceof Error ? err.message : String(err));
        if (this.phase === "listening" && !this.paused) this.events.onState("listening");
      },
    );
  }
}
