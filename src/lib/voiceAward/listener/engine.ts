/**
 * The listening state machine. Pure of the browser: it is fed 16 kHz samples and
 * calls the ListenerEvents; the phrase spotter and the speaker check are handed in.
 *
 *   listening  speech (and 1.5 s after it) goes to the phrase spotter (hooks.spot, 10 Dec 2026),
 *              which knows "HEC add", "HEC give", "HEC yes"... in any voice, with no set-up.
 *              Without a spotter (it could not load) and with a voiceprint, the old way: every
 *              speech onset is scored against the teacher's own "HEC" samples (subsequence DTW).
 *              talk() (the talk key or button) starts a command with no wake word at all.
 *   recording  a command began: keep going until 900 ms of quiet or 7 s, then cut the clip
 *              (from just before the wake word to 200 ms after the last sound).
 *              After the talk key or button (11 Dec 2026, from the record of tries): a click or a
 *              knock is not the first word (TALK_BLIP_FRAMES), and while little has been said the
 *              teacher may pause for 1.8 s, not 0.9 s (TALK_SHORT_FRAMES).
 *   checking   who said it. The talk key: the teacher. On the teacher's clip-on mic
 *              (hooks.closeMic, 7 Dec 2026) loudness comes first: a command about as loud as
 *              the wearer usually is counts as the teacher. With a voiceprint the voice is
 *              compared too (closeVerdict, speakerVerdict); without one, anything that loudness
 *              cannot settle is "unsure": it is sent, and the card waits for a tap (openVerdict).
 *
 * Imports only listener modules, kws/stream (types) and types.
 */
import type { ClipTrigger, CommandClip, ListenerEvents, VoiceprintProfile } from "../listenerApi";
import type { SpotFeed, SpotResult } from "../kws/stream";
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

/** The spotter gets the sound from this long before speech was noticed (the start of a word is quiet). */
export const SPOT_LEAD_S = 0.4;
/** ... and for this many quiet frames after it (a phrase counts once a pause follows it). */
export const SPOT_TAIL_FRAMES = 150;
/** Sound goes to the spotter in pieces of this many samples (0.16 s). */
export const SPOT_BLOCK = 2560;
/** Pieces the spotter may be behind by; past that the sound is dropped and it starts afresh. */
export const SPOT_MAX_BUSY = 12;
/**
 * The clip starts this long before the wake word's first piece was heard: the spotter hears a piece
 * 0.03-0.40 s after its sound begins (75 test sentences, 10 Dec 2026).
 */
export const SPOT_PRE_ROLL_S = 0.5;
/** A phrase heard longer ago than this is not acted on (the spotter was far behind). */
export const SPOT_STALE_S = 5;
/** After the talk key: how long to wait for the first word. */
export const TALK_WAIT_S = 5;
/**
 * After the talk key or button: a sound with fewer speech frames than this (the 8 hangover frames
 * included, so about 0.1 s of sound), followed by quiet, is not the first word: a mouse click, a key,
 * a knock. The engine goes back to waiting for the first word. (10 Dec 2026, the record of tries: the
 * Talk button's own click was taken for the command and the clip ended 0.9 s later, 485 ms long,
 * before the teacher had spoken.)
 */
export const TALK_BLIP_FRAMES = 20;
/**
 * After the talk key or button: while fewer speech frames than this have been heard (1.2 s), the
 * command ends only after TALK_SHORT_END_FRAMES of quiet, because a teacher who has said "add twenty"
 * and stops to find the name is not finished. (10 Dec 2026: a 955 ms clip was sent after a 0.9 s pause.)
 * Every whole command in the record is 2.2 s or longer and ends after the usual 0.9 s.
 */
export const TALK_SHORT_FRAMES = 120;
export const TALK_SHORT_END_FRAMES = 180;
/**
 * Relative-to-peak command VAD (~14% of the speaker's sustained peak linear amplitude = -17 dB):
 * quieter background classroom chatter after the teacher stops talking does not hold the clip open.
 */
export const CMD_PEAK_DROP_DB = 17;
const CMD_PEAK_HANGOVER = 8;
/**
 * With no live words to go by (1 Jan 2027, the record of 31 Dec: 21 of 63 commands ran to the 7 s limit,
 * because 1.8 s of quiet never came in a busy room). "Quiet" here is anything
 * BLIND_DROP_DB under the teacher's own voice: the children. Little said so far: 1.8 s of it, the teacher
 * may be looking for the name. A whole command's worth said (BLIND_SAID_FRAMES of the teacher's own
 * loudness, the wake phrase included): 1 s. What is cut off
 * the END of the clip still goes by CMD_PEAK_DROP_DB, so a softly spoken last word is kept.
 */
export const BLIND_SAID_FRAMES = 140;
export const BLIND_END_FRAMES = 100;
export const BLIND_DROP_DB = 12;
/** Maximum recording length while actively holding down push-to-talk. */
export const HOLD_MAX_CLIP_S = 15;
/** On the clip-on with no voiceprint: a command this much quieter than the wearer is somebody else. */
export const FAR_GAP_DB = 15;
/** Feeds that failed in a row before the engine reports that the spotter stopped. */
const SPOT_FAILS = 3;
export const SPOT_STOPPED = "The listener stopped working. Trying again.";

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

/**
 * With no voiceprint (10 Dec 2026): what loudness alone says. On the clip-on, about as loud as the
 * wearer: the teacher. Far quieter (FAR_GAP_DB): somebody else, nothing is sent. Anything else,
 * and every microphone that is not a clip-on: unsure, the card waits for a tap.
 */
export function openVerdict(check: CloseMicCheck | null): "sure" | "near" | "no" {
  if (!check || check.close === null || check.clipDb === null || check.refDb === null) return "near";
  if (check.close) return "sure";
  return check.refDb - check.clipDb > FAR_GAP_DB ? "no" : "near";
}

export interface EngineHooks {
  /** The speaker model. Absent when there is no voiceprint to compare with. */
  embed?(wave: Float32Array): Promise<Float32Array>;
  /** The phrase spotter. With one, the teacher's own "HEC" samples are not used. */
  spot?: SpotFeed;
  /** Diagnostics only: a phrase came back from the spotter (`used` false: too late, or a command was already running). */
  onSpot?(hit: SpotResult, used: boolean): void;
  /**
   * Is the microphone in use the teacher's clip-on now, and is it the one the profile was set up
   * with (whose `speechDb` may then stand in until the running level is known)? Absent = no.
   */
  closeMic?(): { on: boolean; sameMicAsProfile: boolean };
  /** True while the app's own TTS / game audio is playing (plus acoustic tail): mutes wake spotting. */
  appSpeaking?(): boolean;
  /**
   * Optional dynamic silence threshold (in 10 ms frames) so unfinished mid-sentence pauses are waited out.
   * Null: no live words, so the engine goes by the sound alone (BLIND_*).
   */
  endSilenceFrames?(): number | null;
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
  /** The teacher's own "HEC" samples are matched only when there is no spotter. */
  private readonly useTemplates: boolean;

  // what started the command being recorded
  private trigger: ClipTrigger = "samples";
  private phrase: string | null = null;
  private phraseProb: number | null = null;
  /** The talk key: no speech heard yet since it was pressed. */
  private waitingSpeech = false;
  private talkFrame = 0;
  /** Speech frames in the command being recorded (hangover frames included). */
  private cmdSpeech = 0;
  /** Push-to-talk hold state: while true, pauses do not auto-cut the command. */
  private holding = false;
  /** Top-3 speech frame energies (dB) in the active command so a 1-2 frame pop never skews the peak. */
  private cmdP0 = -Infinity;
  private cmdP1 = -Infinity;
  private cmdP2 = -Infinity;
  private cmdHang = 0;
  private cmdQuietRun = 0;
  private cmdFarRun = 0; // frames since something was nearly as loud as the teacher
  private cmdNear = 0; // frames nearly as loud as the teacher

  // what was heard while listening, for the record of tries (counts only, never sound)
  private heardSpeechFrames = 0;
  private heardHits = 0;
  private heardHitsUnused = 0;

  // the phrase spotter's feed
  private spotOn = false;
  private spotFresh = true;
  private spotFed = 0; // stream position (samples) handed over so far
  private spotFloor = 0; // nothing before this goes to the spotter again (it was a command)
  private spotBusy = 0;
  private spotEpoch = 0; // answers asked for before a command began, a pause or a gap are not acted on
  private spotFails = 0;
  private spotDrops = 0;

  private profile: VoiceprintProfile | null;

  constructor(profile: VoiceprintProfile | null, private readonly events: ListenerEvents, private readonly hooks: EngineHooks) {
    this.profile = profile;
    this.templates = profile ? profile.wakeTemplates.map(fromStored) : [];
    this.useTemplates = !hooks.spot && this.templates.length > 0;
  }

  /** A voiceprint learnt from a Confirm: same wake templates, new speaker centre and thresholds. */
  updateProfile(profile: VoiceprintProfile): void {
    this.profile = this.profile
      ? { ...profile, wakeTemplates: this.profile.wakeTemplates, wakeThreshold: this.profile.wakeThreshold }
      : profile;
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
      const muted = this.phase !== "recording" && this.hooks.appSpeaking?.() === true;
      const db = 10 * Math.log10(this.levelAcc / this.levelN + 1e-10);
      this.events.onLevel?.(muted ? 0 : Math.max(0, Math.min(1, (db + 60) / 50)));
      this.levelAcc = 0; this.levelN = 0;
    }
    while (this.total >= this.nextFrame * MFCC_HOP + MFCC_FRAME) this.frame(this.nextFrame++);
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.forgetHalfHeard();
    this.events.onState("paused");
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.phase = "listening";
    this.forgetHalfHeard();
    this.nextFrame = Math.ceil(this.total / MFCC_HOP);
    this.events.onState("listening");
  }

  stop(): void { this.stopped = true; this.spotEpoch++; }

  /**
   * The sound had a gap (the microphone was opened again after a call, a
   * locked screen or a pause on an iPhone): forget any half-heard command.
   */
  resync(): void {
    if (this.stopped) return;
    const was = this.phase;
    this.phase = "listening";
    this.forgetHalfHeard();
    this.nextFrame = Math.ceil(this.total / MFCC_HOP);
    if (was === "recording" && !this.paused) this.events.onState("listening");
  }

  private forgetHalfHeard(): void {
    this.pending = [];
    this.vad.reset();
    this.speechRun = 0; this.silenceRun = 99; this.gapBeforeRun = 99;
    this.waitingSpeech = false;
    this.holding = false;
    this.resetCmdPeak();
    this.spotOn = false;
    this.spotFresh = true;
    this.spotFloor = this.total;
    this.spotEpoch++;
  }

  /** Another microphone is in use: the wearer's level heard so far was another microphone's. */
  forgetLevels(): void { this.levels.reset(); }

  private resetCmdPeak(): void {
    this.cmdP0 = -Infinity;
    this.cmdP1 = -Infinity;
    this.cmdP2 = -Infinity;
    this.cmdHang = 0;
    this.cmdQuietRun = 0;
    this.cmdFarRun = 0;
    this.cmdNear = 0;
  }

  private pushCmdPeak(db: number): void {
    if (!Number.isFinite(db)) return;
    if (db >= this.cmdP0) {
      this.cmdP2 = this.cmdP1;
      this.cmdP1 = this.cmdP0;
      this.cmdP0 = db;
    } else if (db >= this.cmdP1) {
      this.cmdP2 = this.cmdP1;
      this.cmdP1 = db;
    } else if (db > this.cmdP2) {
      this.cmdP2 = db;
    }
  }

  private isCommandSpeech(db: number, rawVadSpeech: boolean): boolean {
    if (!rawVadSpeech) {
      this.cmdHang = 0;
      return false;
    }
    if (!Number.isFinite(this.cmdP2)) {
      this.pushCmdPeak(db);
      this.cmdHang = CMD_PEAK_HANGOVER;
      return true;
    }
    if (db >= this.cmdP2 - CMD_PEAK_DROP_DB) {
      this.pushCmdPeak(db);
      this.cmdHang = CMD_PEAK_HANGOVER;
      return true;
    }
    if (this.cmdHang > 0) {
      this.cmdHang--;
      return true;
    }
    return false;
  }

  /** Number of wake checks run so far (for the tests). */
  get wakeChecks(): number { return this.checks; }

  /** Pieces of sound the spotter could not keep up with (for the tests and the record of tries). */
  get spotDropped(): number { return this.spotDrops; }

  /**
   * What the engine has heard since it started, for the record of tries: seconds of speech (while it
   * listened or recorded), wake phrases the spotter reported, how many of those started no command
   * (too late, or a command was running), and pieces of sound the spotter could not keep up with.
   */
  heard(): { speechS: number; hits: number; hitsUnused: number; dropped: number } {
    return { speechS: Math.round((this.heardSpeechFrames * MFCC_HOP) / RATE), hits: this.heardHits, hitsUnused: this.heardHitsUnused, dropped: this.spotDrops };
  }

  /**
   * The talk key or button (10 Dec 2026): a command starts now, with no wake word. Pressed again
   * while it records: that was all. Pressed again with nothing said yet (11 Dec 2026): it goes on
   * waiting, and the wait for the first word starts again. It used to mean "never mind", and a
   * teacher who pressed twice then spoke to nothing (10 Dec 2026, the record of tries); saying
   * nothing for TALK_WAIT_S is the "never mind".
   *   started  recording (or still waiting for the first word); say the command
   *   ended    the second press, after something was said
   *   busy     paused, stopped, or a spoken command is being recorded already
   */
  talk(by: "key" | "button" = "key"): "started" | "ended" | "busy" {
    if (this.stopped || this.paused) return "busy";
    if (this.phase === "recording") {
      if (this.trigger !== "key" && this.trigger !== "button") return "busy";
      if (this.waitingSpeech) {
        this.talkFrame = this.nextFrame;
        return "started";
      }
      this.finishClip();
      return "ended";
    }
    this.spotEpoch++;
    this.spotOn = false;
    this.phase = "recording";
    this.trigger = by;
    this.phrase = null;
    this.phraseProb = null;
    this.waitingSpeech = true;
    this.cmdSpeech = 0;
    this.holding = false;
    this.resetCmdPeak();
    this.talkFrame = this.nextFrame;
    this.wakeFrame = this.nextFrame;
    this.wakeEnd = this.nextFrame;
    this.pending = [];
    this.clipStart = this.total;
    this.events.onHeard?.({ trigger: by });
    this.events.onState("recording");
    return "started";
  }

  /** Cancels an active recording cleanly and returns to listening without sending a clip. */
  cancelTalk(): boolean {
    if (this.stopped || this.phase !== "recording") return false;
    this.phase = "listening";
    this.waitingSpeech = false;
    this.holding = false;
    this.cmdSpeech = 0;
    this.resetCmdPeak();
    this.pending = [];
    this.speechRun = 0;
    this.spotFloor = this.total;
    if (!this.paused) this.events.onState("listening");
    return true;
  }

  /** Sets push-to-talk hold state; releasing after a quick tap refreshes the wait for the first word. */
  setHolding(holding: boolean): void {
    this.holding = holding;
    if (!holding && this.phase === "recording" && this.waitingSpeech) {
      this.talkFrame = this.nextFrame;
    }
  }

  /** Releases a push-to-talk hold: sends immediately if speech was captured, else cancels cleanly. */
  releaseHold(): "sent" | "cancelled" | "idle" {
    this.holding = false;
    if (this.stopped || this.phase !== "recording") return "idle";
    if (this.waitingSpeech || this.cmdSpeech < TALK_BLIP_FRAMES) {
      this.cancelTalk();
      return "cancelled";
    }
    this.finishClip();
    return "sent";
  }

  /** Finishes an active recording immediately when speech was captured, or cancels cleanly if silent. */
  finishOrCancelTalk(): "sent" | "cancelled" | "idle" {
    this.holding = false;
    if (this.stopped || this.phase !== "recording") return "idle";
    if (this.waitingSpeech) {
      this.cancelTalk();
      return "cancelled";
    }
    this.finishClip();
    return "sent";
  }

  private nothingSaid(): void {
    this.phase = "listening";
    this.waitingSpeech = false;
    this.spotFloor = this.total;
    this.events.onRejected("nothing_said", undefined, undefined, undefined, { trigger: this.trigger });
    this.events.onState("listening");
  }

  private slice(a: number, b: number): Float32Array {
    const out = new Float32Array(b - a);
    for (let i = a; i < b; i++) out[i - a] = this.ring[i % this.cap];
    return out;
  }

  private frame(f: number): void {
    const o = f * MFCC_HOP;
    const samples = this.slice(o, o + MFCC_FRAME);
    if (this.useTemplates) this.feats[f % FEAT_RING] = mfccStatic(samples);
    const db = energyDb(samples);
    const appMuted = this.phase !== "recording" && this.hooks.appSpeaking?.() === true;
    const speech = this.vad.update(db);
    if (speech && !appMuted) this.levels.push(db);
    if (speech && !appMuted) {
      this.heardSpeechFrames++;
      if (this.speechRun === 0) this.gapBeforeRun = this.silenceRun;
      this.speechRun++;
      this.silenceRun = 0;
      if (this.phase !== "recording") this.lastSpeechFrame = f;
    } else {
      this.speechRun = 0;
      this.silenceRun++;
    }

    if (this.phase === "recording") {
      if (this.waitingSpeech) {
        if (speech && this.speechRun >= ONSET_DEBOUNCE) {
          // The first word after the talk key: the command starts here.
          this.waitingSpeech = false;
          this.cmdSpeech = this.speechRun;
          this.resetCmdPeak();
          this.cmdNear = this.speechRun;
          const firstF = Math.max(this.talkFrame, f - this.speechRun + 1);
          for (let k = firstF; k <= f; k++) {
            const ko = k * MFCC_HOP;
            if (this.total - ko <= this.cap) this.pushCmdPeak(energyDb(this.slice(ko, ko + MFCC_FRAME)));
          }
          this.cmdHang = CMD_PEAK_HANGOVER;
          this.lastSpeechFrame = f;
          this.wakeFrame = firstF;
          this.wakeEnd = this.wakeFrame;
          this.clipStart = Math.max(0, this.wakeFrame * MFCC_HOP - Math.round(PRE_ROLL_S * RATE), this.total - this.cap + 1);
        } else if (!this.holding && ((f - this.talkFrame) * MFCC_HOP) / RATE >= TALK_WAIT_S) {
          this.nothingSaid();
        } else if (this.holding && ((f - this.talkFrame) * MFCC_HOP) / RATE >= HOLD_MAX_CLIP_S) {
          this.nothingSaid();
        }
        return;
      }
      const cmdVox = this.isCommandSpeech(db, speech);
      if (cmdVox) {
        this.cmdSpeech++;
        this.cmdQuietRun = 0;
        this.lastSpeechFrame = f;
      } else {
        this.cmdQuietRun++;
      }
      // Nothing near the teacher's own loudness: the children, or quiet.
      if (speech && db >= this.cmdP2 - BLIND_DROP_DB) {
        this.cmdFarRun = 0;
        this.cmdNear++;
      } else {
        this.cmdFarRun++;
      }
      const elapsed = (f * MFCC_HOP + MFCC_FRAME - this.wakeFrame * MFCC_HOP) / RATE;
      if (this.holding) {
        if (elapsed >= HOLD_MAX_CLIP_S) this.finishClip();
        return;
      }
      const manual = this.trigger === "key" || this.trigger === "button";
      const customEndFrames = this.hooks.endSilenceFrames ? this.hooks.endSilenceFrames() : null;
      const liveConfirmedEarly =
        customEndFrames !== null &&
        customEndFrames < END_SILENCE_FRAMES &&
        this.cmdSpeech >= TALK_BLIP_FRAMES;
      if (manual && elapsed < MAX_CLIP_S && !liveConfirmedEarly) {
        if (this.cmdQuietRun >= END_SILENCE_FRAMES && this.cmdSpeech < TALK_BLIP_FRAMES) {
          // A click or a knock, then quiet: not the first word. Wait for it again; the wait still
          // ends TALK_WAIT_S after the press (the next frame says "nothing said" if that has passed).
          this.waitingSpeech = true;
          this.cmdSpeech = 0;
          this.resetCmdPeak();
          return;
        }
        // Little said so far: the teacher may be looking for the name.
        if (this.cmdSpeech < TALK_SHORT_FRAMES && this.cmdQuietRun < TALK_SHORT_END_FRAMES) return;
      }
      const blind = !!this.hooks.endSilenceFrames && customEndFrames === null;
      if (blind) {
        const need = this.cmdNear >= BLIND_SAID_FRAMES ? BLIND_END_FRAMES : TALK_SHORT_END_FRAMES;
        if (this.cmdFarRun >= need || elapsed >= MAX_CLIP_S) this.finishClip();
        return;
      }
      const endFrames =
        customEndFrames !== null ? Math.max(34, customEndFrames) : END_SILENCE_FRAMES;
      if (this.cmdQuietRun >= endFrames || elapsed >= MAX_CLIP_S) this.finishClip();
      return;
    }

    if (appMuted) {
      if (this.spotOn) {
        this.spotOn = false;
        this.spotEpoch++;
      }
      this.spotFresh = true;
      this.spotFloor = this.total;
      this.pending = [];
      return;
    }

    if (this.hooks.spot) this.feedSpot(f, speech);
    if (!this.useTemplates) return;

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
      if (end !== null) {
        this.trigger = "samples";
        this.phrase = null;
        this.phraseProb = null;
        this.startRecording(p.frame, end, PRE_ROLL_S);
      }
    }
  }

  /** Speech, and the quiet just after it, goes to the phrase spotter; silence does not. */
  private feedSpot(f: number, speech: boolean): void {
    const now = f * MFCC_HOP + MFCC_FRAME;
    if (!this.spotOn) {
      if (!speech || this.speechRun < ONSET_DEBOUNCE) return;
      this.spotOn = true;
      this.spotFresh = true;
      this.spotFed = Math.max(0, now - Math.round(SPOT_LEAD_S * RATE), this.total - this.cap + 1, this.spotFloor);
    }
    const over = this.silenceRun >= SPOT_TAIL_FRAMES;
    if (now - this.spotFed >= SPOT_BLOCK || over) this.sendSpot(this.spotFed, now);
    if (over) this.spotOn = false;
  }

  private sendSpot(from: number, to: number): void {
    const spot = this.hooks.spot;
    if (!spot || to <= from) return;
    if (this.spotBusy >= SPOT_MAX_BUSY) {
      // It cannot keep up (a slow phone): let this piece go and start afresh with the next.
      this.spotFed = to;
      this.spotFresh = true;
      this.spotDrops++;
      return;
    }
    const fresh = this.spotFresh;
    this.spotFresh = false;
    this.spotFed = to;
    const epoch = this.spotEpoch;
    this.spotBusy++;
    spot.accept(this.slice(from, to), from, fresh).then(
      (hits) => {
        this.spotBusy--;
        this.spotFails = 0;
        for (const h of hits) this.onSpotHit(h, epoch);
      },
      () => {
        this.spotBusy--;
        this.spotFresh = true; // whatever answers next knows nothing of what came before
        if (this.stopped) return;
        if (++this.spotFails === SPOT_FAILS) this.events.onState("error", SPOT_STOPPED);
      },
    );
  }

  private onSpotHit(h: SpotResult, epoch: number): void {
    const late = this.total - h.end > SPOT_STALE_S * RATE;
    if (this.stopped) return;
    this.heardHits++;
    if (this.paused || epoch !== this.spotEpoch || this.phase !== "listening" || late || h.end <= this.spotFloor) {
      this.heardHitsUnused++;
      this.hooks.onSpot?.(h, false);
      return;
    }
    this.hooks.onSpot?.(h, true);
    this.trigger = "phrase";
    this.phrase = h.phrase;
    this.phraseProb = h.prob;
    this.startRecording(Math.floor(h.wakeStart / MFCC_HOP), Math.floor(h.wakeEnd / MFCC_HOP), SPOT_PRE_ROLL_S);
  }

  /** Returns the absolute frame where the wake word ended, or null when it was not heard. */
  private checkWake(onset: number, now: number): number | null {
    if (!this.profile) return null;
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

  private startRecording(onset: number, wakeEnd: number, preRollS: number): void {
    this.spotEpoch++;
    this.spotOn = false;
    this.phase = "recording";
    this.waitingSpeech = false;
    this.holding = false;
    this.cmdSpeech = Math.max(0, wakeEnd - onset + 1);
    this.resetCmdPeak();
    const firstF = Math.max(0, onset);
    const lastF = Math.min(this.nextFrame - 1, Math.max(firstF, wakeEnd));
    this.cmdNear = this.cmdSpeech;
    for (let k = firstF; k <= lastF; k++) {
      const ko = k * MFCC_HOP;
      if (ko >= 0 && this.total - ko <= this.cap && ko + MFCC_FRAME <= this.total) {
        this.pushCmdPeak(energyDb(this.slice(ko, ko + MFCC_FRAME)));
      }
    }
    this.cmdHang = CMD_PEAK_HANGOVER;
    this.wakeFrame = onset;
    this.wakeEnd = wakeEnd;
    this.pending = [];
    this.clipStart = Math.max(0, onset * MFCC_HOP - Math.round(preRollS * RATE), this.total - this.cap + 1, this.spotFloor);
    this.events.onHeard?.({ trigger: this.trigger, ...(this.phrase ? { phrase: this.phrase } : {}), ...(this.phraseProb !== null ? { prob: this.phraseProb } : {}) });
    this.events.onState("recording");
  }

  private finishClip(): void {
    const end = Math.min(this.total, this.lastSpeechFrame * MFCC_HOP + MFCC_FRAME + Math.round(0.2 * RATE));
    const start = this.clipStart;
    const trigger = this.trigger;
    const phrase = this.phrase;
    const prob = this.phraseProb;
    const heard = { trigger, ...(phrase ? { phrase } : {}), ...(prob !== null ? { phraseProb: prob } : {}) };
    this.phase = "listening";
    this.pending = [];
    this.speechRun = 0;
    this.spotFloor = Math.max(this.spotFloor, end);
    const clip = this.slice(start, Math.max(start, end));
    const durationMs = Math.round((clip.length / RATE) * 1000);
    const afterWake = this.lastSpeechFrame - this.wakeEnd;
    // The teacher's own "HEC" matched: something must follow it. A spotted phrase already holds its
    // command word, and after the talk key everything said is the command.
    if (clip.length < MIN_CLIP_S * RATE || (trigger === "samples" && afterWake < MIN_AFTER_WAKE_FRAMES)) {
      this.events.onRejected("too_short", undefined, undefined, undefined, { trigger, ...(phrase ? { phrase } : {}), durationMs });
      this.events.onState("listening");
      return;
    }
    const cm = this.hooks.closeMic?.();
    const profile = this.profile;
    const check = cm?.on
      ? closeMicCheck(
          speechLevelDb(clip),
          this.levels.wearerDb(),
          profile && cm.sameMicAsProfile && typeof profile.speechDb === "number" ? profile.speechDb : null,
        )
      : null;
    const send = (verdict: "sure" | "near", score: number | null, threshold: number | null, emb: Float32Array | null) => {
      const c: CommandClip = {
        wavBase64: floatToWavBase64(clip, RATE),
        durationMs,
        speakerScore: score ?? Number.NaN,
        ...(threshold !== null ? { speakerThreshold: threshold } : {}),
        ...(emb ? { embedding: Array.from(emb) } : {}),
        ...(verdict === "near" ? { unsure: true } : {}),
        ...(check ? { closeMic: check } : {}),
        ...heard,
      };
      this.events.onCommand(c);
    };
    const manual = trigger === "key" || trigger === "button";
    const embed = this.hooks.embed;
    if (manual || !profile || !embed) {
      // The talk key was pressed by whoever holds the laptop or the clicker: the teacher.
      // No voiceprint: loudness on the clip-on decides, and what it cannot decide waits for a tap.
      const verdict = manual ? "sure" : openVerdict(check);
      if (verdict === "no") this.events.onRejected("not_teacher", undefined, undefined, check ?? undefined, { trigger, ...(phrase ? { phrase } : {}), durationMs });
      else send(verdict, null, null, null);
      if (!this.paused) this.events.onState("listening");
      return;
    }
    this.events.onState("checking");
    embed(fitForEmbedding(clip)).then(
      (emb) => {
        const score = cosine(emb, profile.embedding);
        const threshold = speakerThresholdFor(profile, clip.length / RATE);
        const verdict = check ? closeVerdict(check, score, threshold) : speakerVerdict(score, threshold);
        if (verdict !== "no") send(verdict, score, threshold, emb);
        else this.events.onRejected("not_teacher", score, threshold, check ?? undefined, { trigger, ...(phrase ? { phrase } : {}), durationMs, embedding: Array.from(emb) });
        if (this.phase === "listening" && !this.paused) this.events.onState("listening");
      },
      (err) => {
        this.events.onState("error", err instanceof Error ? err.message : String(err));
        if (this.phase === "listening" && !this.paused) this.events.onState("listening");
      },
    );
  }
}
