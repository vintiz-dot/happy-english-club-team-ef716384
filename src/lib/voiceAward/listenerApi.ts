/**
 * Voice points assistant: the on-device listener's interface (owner, 27 Nov 2026).
 *
 * The engine (src/lib/voiceAward/listener/) implements it; the UI
 * (VoiceAwardProvider, the enrolment dialog, the classroom tool card) uses it.
 *
 *   - Wake phrase (10 Dec 2026): a small speech model on the device (kws/, the
 *     app's own files under /voice-kws/) hears "HEC add", "HEC give", "HEC yes"...
 *     in any voice. No set-up. Nothing leaves the device until it hears one.
 *     The talk key or button (ListenerHandle.talk) starts a command with no wake
 *     word at all.
 *   - Who said it: on the teacher's clip-on microphone, loudness (listener/closeMic.ts).
 *     A voiceprint is OPTIONAL: a WeSpeaker ResNet34 embedding (onnxruntime-web, model
 *     fetched once from Hugging Face and kept in Cache Storage) of a ~30 s
 *     reading; with one, a command clip is also compared with it. Without one, a
 *     command that loudness cannot settle waits for a tap on its card.
 *   - The voiceprint (embedding + thresholds, and the five "HEC" samples the old
 *     wake word used, now only a fallback when the speech model cannot load) stays
 *     on this device (IndexedDB), keyed by the teacher's user id. It is never uploaded.
 *
 * Always on (1 Dec 2026): the microphone is opened with every kind of sound
 * processing OFF (echo cancellation, noise suppression, gain control, voice
 * isolation), the same as the class recorder and the noise meter ask, so the
 * three can share the teacher's lapel microphone. A voiceprint made with the
 * old settings (version 1) no longer matches what the listener hears, so it
 * reads as "set up again".
 *
 * Pure types: no imports.
 */

export const VOICEPRINT_MODEL_URL =
  "https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34-LM/resolve/main/voxceleb_resnet34_LM.onnx";
/** CC-BY-4.0: this line must stay visible wherever the voiceprint is set up. */
export const VOICEPRINT_MODEL_CREDIT =
  "Teacher voice check uses the WeSpeaker ResNet34 model (CC BY 4.0, wenet-e2e/wespeaker).";

/** Version 2: recorded with all sound processing off (1 Dec 2026). Version 1 profiles read as outdated. */
export const VOICEPRINT_PROFILE_VERSION = 2;

export interface VoiceprintProfile {
  version: 2;
  userId: string;
  createdAt: string;
  /** L2-normalised speaker embedding (256 numbers). */
  embedding: number[];
  /** Cosine score a command clip of 3 s or more must reach. Set at enrolment, never below 0.35. */
  threshold: number;
  /**
   * Cosine score a clip of 1.5 s or less must reach, learnt from 1.5 s windows of the reading
   * (short clips score lower). Between 1.5 and 3 s the threshold moves from this to `threshold`.
   * Never above `threshold`, never below 0.35. Absent: `threshold` for every length.
   */
  shortThreshold?: number;
  /** One MFCC frame sequence per "HEC" sample: [sample][frame][coef]. */
  wakeTemplates: number[][][];
  /** DTW distance a segment must be under to count as "HEC". Set at enrolment. */
  wakeThreshold: number;
  /** The microphone it was recorded with (MediaStreamTrack.label), if known. */
  micLabel: string | null;
  /** How many confirmed "not quite you" commands it has learnt from since it was made (5 Dec 2026). */
  learned?: number;
  /**
   * The teacher's speech level (dB, 80th percentile of speech frames) in the set-up reading, on
   * `micLabel` (7 Dec 2026). The close-mic check uses it until it has heard 20 s of speech itself.
   */
  speechDb?: number;
}

export interface EnrolmentQuality {
  ok: boolean;
  /** A plain sentence for the teacher: what was wrong and what to do. */
  message: string;
}

export type ListenerState =
  | "loading" // model / mic starting
  | "listening" // waiting for "HEC"
  | "recording" // heard "HEC", capturing the command
  | "checking" // speaker check running
  | "paused"
  | "error";

/**
 * What started a command (10 Dec 2026): the phrase spotter ("HEC add"), the teacher's own "HEC"
 * samples (the old wake word, a fallback), or the talk key / the Talk button on the screen.
 */
export type ClipTrigger = "phrase" | "samples" | "key" | "button";

export interface CommandClip {
  /** 16 kHz mono 16-bit PCM WAV, base64 (includes the wake word, when one was said). */
  wavBase64: string;
  durationMs: number;
  /** Cosine score against the teacher's embedding. NaN when no voiceprint was compared. */
  speakerScore: number;
  /** What started it. Absent on clips from before 10 Dec 2026 code paths ("samples"). */
  trigger?: ClipTrigger;
  /** The phrase the spotter heard ("HEC ADD") and how clearly (0..1). */
  phrase?: string;
  phraseProb?: number;
  /** The score this clip had to reach (it depends on the clip's length). */
  speakerThreshold?: number;
  /**
   * Not surely the teacher: nothing saves by itself, the card waits for Confirm. Either just under
   * the voiceprint's threshold (5 Dec 2026; a confirmed one teaches the voiceprint, see `embedding`),
   * or there is no voiceprint and loudness on the clip-on could not settle it (10 Dec 2026).
   */
  unsure?: boolean;
  /** The clip's speaker embedding (L2-normalised), kept on this device to learn from a Confirm. */
  embedding?: number[];
  /**
   * The close-mic check, when the microphone in use is the teacher's clip-on (7 Dec 2026):
   * the command's level against the wearer's usual level (dB), and whether that made it the teacher.
   */
  closeMic?: CloseMicInfo;
}

export interface CloseMicInfo {
  clipDb: number | null;
  refDb: number | null;
  ref: "running" | "setup" | "none";
  close: boolean | null;
}

export type RejectReason = "not_teacher" | "too_short" | "too_long" | "nothing_said";

export interface ListenerEvents {
  onState(state: ListenerState, detail?: string): void;
  /** A clip that began with the wake phrase (or the talk key) and was not ruled out as somebody else. */
  onCommand(clip: CommandClip): void;
  /** A command began but the clip was not sent. nothing_said: the talk key, then no speech. */
  onRejected(
    reason: RejectReason,
    score?: number,
    threshold?: number,
    closeMic?: CloseMicInfo,
    info?: { trigger: ClipTrigger; phrase?: string; durationMs?: number; embedding?: number[] },
  ): void;
  /** A command began: the wake phrase was heard, or the talk key was pressed. */
  onHeard?(info: { trigger: ClipTrigger; phrase?: string; prob?: number }): void;
  /** Mic level 0..1, about 15 times a second, for a meter. */
  onLevel?(rms: number): void;
  /** The microphone track changed: iPhone mutes it on a call or a lock; "ended" = unplugged or taken away. */
  onTrack?(state: "muted" | "unmuted" | "ended"): void;
}

/** What the capture looks like now (the provider's 3-second watchdog reads it). */
export interface CaptureStats {
  trackState: "live" | "ended" | null;
  trackMuted: boolean;
  contextState: string | null;
  /** ms since the last block of sound reached the page. */
  sinceAudioMs: number;
  /** The microphone in use (MediaStreamTrack.label). */
  label: string | null;
  /**
   * A microphone is being opened again (restartMic): no sound is expected until it is,
   * so the watchdog must not count the silence as the phone taking it away.
   */
  restarting?: boolean;
}

export interface ListenerHandle {
  stop(): void;
  /** Laptop: keep the microphone, stop listening. */
  pause(): void;
  resume(): void;
  /** iPhone: let the microphone go (the track is stopped), keeping the engine and the model. */
  releaseMic(): void;
  /**
   * Open the microphone again (after releaseMic, a call, a locked screen, another microphone).
   * Rejects like startListener. One at a time: a second call waits for the first and then
   * replaces its microphone, so two microphones never feed the engine; a releaseMic or stop
   * meanwhile closes the one being opened (the call rejects as aborted).
   */
  restartMic(opts?: { deviceId?: string }): Promise<void>;
  stats(): CaptureStats;
  /** Use an updated voiceprint (learnt from a Confirm) without opening the microphone again. */
  updateProfile?(profile: VoiceprintProfile): void;
  /**
   * The talk key or button: a command starts now, with no wake word; pressed again while it
   * records, that was all. busy: paused, no microphone, or a spoken command is being recorded.
   */
  talk?(by?: "key" | "button"): "started" | "ended" | "busy";
  /** Immediately stops an active Talk recording and returns to listening without sending a clip. */
  cancelTalk?(): boolean;
  /** Sets or clears push-to-talk hold mode; while held, silence does not auto-end the command. */
  setHolding?(holding: boolean): void;
  /** Ends a push-to-talk hold: sends the clip immediately if speech was heard, else cancels cleanly. */
  releaseHold?(): "sent" | "cancelled" | "idle";
  /** Finishes an active command immediately when speech was heard, or cancels cleanly when silent. */
  finishOrCancelTalk?(): "sent" | "cancelled" | "idle";
  /**
   * How it listens for the wake word: phrase (the speech model, any voice), samples (the teacher's
   * own "HEC" samples: the speech model could not load), or key (neither: only the talk key works).
   */
  mode?: "phrase" | "samples" | "key";
  /**
   * What it has heard since it started, as counts for the record of tries (11 Dec 2026): seconds of
   * speech, wake phrases the spotter reported, how many of them started no command, and pieces of
   * sound the spotter could not keep up with. Never sound.
   */
  heard?(): { speechS: number; hits: number; hitsUnused: number; dropped: number };
}

export interface MicOpenOptions {
  deviceId?: string;
  /** The page's AudioContext (made and resumed inside a tap). Without one, a context is made here. */
  ctx?: AudioContext | null;
  /** getUserMedia gives up after this long while the window has focus (default 8 s). */
  timeoutMs?: number;
  /** Called when the browser seems to hold the microphone until the window is clicked. */
  onWaitingFocus?(): void;
  signal?: AbortSignal;
  /**
   * Is this microphone the teacher's clip-on (lapel)? Asked with the label of the microphone in
   * use each time a command is checked (7 Dec 2026). Yes: the close-mic check comes first
   * (listener/closeMic.ts). Absent: the voiceprint check alone, as before.
   */
  isCloseMic?(label: string | null): boolean;
  /**
   * A two-channel kit (7 Dec 2026): for the microphone with this label, the side (0 left, 1 right) that is the
   * teacher's, or null for an ordinary microphone. The listener then hears only that side.
   */
  channelFor?(label: string | null): 0 | 1 | null;
}

/** One continuous recording: the enrolment dialog cuts the reading and the "HEC" samples out of it. */
export interface ContinuousRecording {
  /** Samples recorded so far (16 kHz); use it as a mark. It stops growing once the recording is full. */
  now(): number;
  /** The recording reached its length limit (5 minutes): nothing more is kept, so start again. */
  full(): boolean;
  /** A copy of samples [from, to). */
  slice(from: number, to: number): Float32Array;
  /** Mic level 0..1. */
  level(): number;
  /** The microphone in use (MediaStreamTrack.label). */
  label: string | null;
  /** Stops the microphone; the samples stay readable. */
  stop(): void;
}

/** What src/lib/voiceAward/listener/index.ts exports. */
export interface ListenerModule {
  loadProfile(userId: string): Promise<VoiceprintProfile | null>;
  /** ready, missing, or outdated (made with the old microphone settings: set up again). */
  loadProfileStatus(userId: string): Promise<{ profile: VoiceprintProfile | null; status: "ready" | "missing" | "outdated" }>;
  saveProfile(profile: VoiceprintProfile): Promise<void>;
  deleteProfile(userId: string): Promise<void>;
  /** Records 16 kHz mono from the mic until stop(). Call inside a tap (or pass the page's context). */
  startRecording(opts?: MicOpenOptions): Promise<ContinuousRecording>;
  /** Builds a profile from a ~30 s reading and 5 "HEC" samples (16 kHz Float32). */
  buildProfile(
    userId: string,
    reading: Float32Array,
    wakeSamples: Float32Array[],
    micLabel: string | null,
    onProgress?: (fraction: number) => void,
  ): Promise<{ profile: VoiceprintProfile | null; quality: EnrolmentQuality }>;
  startListener(
    /** null: no voiceprint on this device (10 Dec 2026: none is needed). */
    profile: VoiceprintProfile | null,
    events: ListenerEvents,
    /** `signal` aborts a start still loading the model (mic released at once). */
    opts?: MicOpenOptions,
  ): Promise<ListenerHandle>;
}
