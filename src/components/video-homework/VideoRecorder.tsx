/**
 * The camera, for a child. Big buttons, the homework on a cue card, a
 * 3-2-1, retakes as often as they like, and only the take they choose is
 * sent. No score or judgement appears here - pronunciation is measured
 * quietly for the teacher.
 *
 * C4 STU (R7-STUDENT S1): words only - no emoji and no "!" in its messages, and the Vietnamese beneath the
 * messages in the easy layout. The camera, the recording, the frames and the file pick are unchanged.
 *
 * C5 STU (R8-STUDENT V1, V4, V6), presentation only; the camera, the recording, the frames, the file pick and the
 * take handed to `onUse` are unchanged:
 *   V1  In a homework sheet the recorder's ONE primary action sits at the sheet's foot (`primarySlot`): "Record my
 *       video" (it brings the camera into view and opens it; "Choose a video" where the browser cannot record),
 *       then "Start recording", "I'm finished", "Send this one", and "Try again" after a failed send (`sendFailed`).
 *       "Choose a video" is the secondary beside it (`secondarySlot`); "Record again" stays beside the player. Not
 *       given, the buttons sit under the camera, as before (the Record page, a teacher's highlights).
 *   V4  Its own refusals (a take too short, a video too big or too long, the camera blocked) are said in one line
 *       under the camera, where the child is looking, never as a toast over the sheet's foot.
 *   V6  Every word is the student copy (`vrec.*`), and the Vietnamese follows one rule: `viBeneath`, the child's band
 *       (not given: the easy layout's, as before). One way of addressing the child, "con".
 *
 * C6 STU (R9-STUDENT), presentation only; the camera, the recording, the frames, the file pick and the take are
 * unchanged:
 *   W2  The cue card may come without the task's words (`cueCard` null: the sheet above already shows them); it keeps
 *       the words to use and, in the easy layout, a Listen button that reads the task (`listenText`).
 *   W7  The easy layout's step pills are line icons (eye, video, send) with their words from the copy, not emoji.
 *   W8  A blocked camera is "ask a grown-up" only in the easy layout (Grade 1-3); everyone else is told to allow it
 *       in the browser. "You can also record it here" only where this browser can record.
 *   W9  While the browser asks for the camera the box says so ("Choose Allow") and the primary reads "Opening the
 *       camera…", so the sheet never shows a dead button and no words.
 *
 * C7 STU (R10-STUDENT), presentation only; the camera, the recording, the frames, the file pick and the take are
 * unchanged:
 *   X3  Where this browser cannot record, the camera box no longer promises "practise and record again" under a camera:
 *       it shows the upload mark and says "This browser cannot record. Make your video with the camera app, then
 *       choose it here." (a status line), and the easy layout's middle step reads "Choose", with the upload mark.
 *   X4  The easy layout's Listen is dropped by the caller when the page above already has one for the task (the
 *       homework sheet's "What to do"): `listenText` null and no cue card, so nothing to read here.
 *   X7  The pinned secondary ("Choose a video" at the right of the sheet's foot) keeps its Vietnamese on the same
 *       right edge as its English, instead of centring it under them.
 *
 * C8 STU (R11-STUDENT), presentation only; the camera, the recording, the frames, the file pick and the take are
 * unchanged:
 *   Y2  When the camera is blocked or could not be opened, the box no longer promises "You can practise and record
 *       again as many times as you like" over the red line that says the opposite: it shows the camera-off mark and
 *       "The camera is off." (the line under it says why and what to do).
 *   Y3  The easy layout's Listen stops reading when the recorder goes (the sheet closed, another homework opened).
 *   Y5  The box's line is balanced, so its last word ("Allow.") is never alone on a line.
 *
 * C9 STU (R12-STUDENT), presentation only; the camera, the recording, the frames, the file pick and the take are
 * unchanged:
 *   Z3  Before the camera is on, the box's words sit in its flow (not laid over a fixed 16:9 frame that clips them), so
 *       the box grows to its words: its mark is never squeezed out (young, 375 px) and no line is cut (320 px). The
 *       frame clips again (as the video needs) once the camera is on, for the countdown, the recording and the take.
 *   Z4  Where nothing can record, the box's mark is the state (a video crossed out), not the upload arrow of the button
 *       it is not, and its words point at that button: "... then press Choose a video."
 *   Z5  After the device could not open the camera ("We couldn't open the camera on this device"), the primary is
 *       "Choose a video", the way that works; the camera is a quiet "Try the camera again". A blocked camera keeps
 *       "Record my video" (its line says to allow it and try again).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { AlertCircle, Camera, CameraOff, Circle, Eye, RefreshCw, RotateCw, Send, Square, Upload, SwitchCamera, Check, Video as VideoIcon, VideoOff, Volume2, type LucideIcon } from "lucide-react";
import {
  MAX_UPLOAD_BYTES,
  MIN_SECONDS,
  baseMime,
  canRecordHere,
  captureFrame,
  frameSchedule,
  pickAudioMime,
  pickVideoMime,
  type RecordedTake,
} from "@/lib/video/recorder";
import { startLivePronunciation, type LivePronunciation } from "@/lib/video/livePronunciation";
import { formatTimestamp } from "@/lib/videoHomework";
import { KID_STEPS, inAppBrowser, speak, stepFor, stopSpeaking, type KidStep } from "@/lib/video/kidVideo";
import { useIvory } from "@/hooks/useIvory";
import { fill, studentCopy, type StudentCopyKey } from "@/lib/copy/student";
import { BUTTON, BUTTON_QUIET } from "@/components/student/nova/ivory";
import { pressClass } from "@/components/fx/Pressable";
import { useMotionLevel } from "@/components/fx/motion";
import { cn } from "@/lib/utils";

export type RecorderPhase = "idle" | "preview" | "countdown" | "recording" | "review";
type Phase = RecorderPhase;
type Vars = Record<string, string | number>;

/** How long a camera request runs before the box says the browser is asking (a camera allowed before opens sooner). */
const ASK_AFTER_MS = 700;

/** The easy layout's three steps: a line icon and the copy's word for each (R9 W7). */
const STEP_LOOK: Record<KidStep, { icon: LucideIcon; k: StudentCopyKey }> = {
  look: { icon: Eye, k: "vrec.step.look" },
  record: { icon: VideoIcon, k: "vrec.step.record" },
  send: { icon: Send, k: "vrec.step.send" },
};
/** R10 X3: the middle step where this browser cannot record: the child chooses a video made with the camera app. */
const STEP_CHOOSE: { icon: LucideIcon; k: StudentCopyKey } = { icon: Upload, k: "vrec.step.choose" };

/** R11 Y2: the lines that say the camera could not be opened (blocked, or no camera); the box then says it is off. */
const CAMERA_DOWN = new Set<StudentCopyKey>(["vrec.cameraBlocked", "vrec.cameraBlockedSelf", "vrec.cameraFailed"]);

/** A line said under the camera: the recorder's own refusals and the camera's errors (C5 STU, R8 V4). */
interface Notice {
  k: StudentCopyKey;
  vars?: Vars;
  /** the sentences after the first */
  more?: StudentCopyKey[];
  tone: "warn" | "danger";
}

interface Props {
  maxSeconds: number;
  /** The task, on the card above the camera. null: the page already shows it (the card keeps its words and Listen). */
  cueCard?: string | null;
  /** What the easy layout's Listen button reads. Not given: the cue card's words. */
  listenText?: string | null;
  vocabulary?: string[];
  onUse: (take: RecordedTake) => void;
  busy?: boolean;
  /** The easy layout for Grade 1-3: steps, big buttons, English with Vietnamese under it. */
  kid?: boolean;
  /**
   * Told whenever the take on screen changes (a recording, a chosen video, a retake: null). Optional: the caller of
   * a failed send uses it so its Try again never sends an older take than the one on screen (C4 STU).
   */
  onTakeChange?: (take: RecordedTake | null) => void;
  /** The Vietnamese beneath the English: the child's band rule (`viBeneath`). Not given: the easy layout's, as before. */
  viBeneath?: boolean;
  /**
   * Where the one primary action goes (a homework sheet's pinned foot). Not given: every button sits under the camera,
   * as before. null: the place is not mounted yet (nothing is drawn until it is).
   */
  primarySlot?: HTMLElement | null;
  /** Where the secondary "Choose a video" goes, beside the primary. Not given: under the camera. */
  secondarySlot?: HTMLElement | null;
  /** The last send of the take on screen failed: its send button reads "Try again" (the caller offers no other). */
  sendFailed?: boolean;
  /**
   * Told whenever the recorder moves to another phase (once on mount: "idle"). Optional and silent when not given;
   * nothing else about the recorder changes. Class highlights uses it to hold the 1080p shrink of other clips while a
   * take is being filmed (src/lib/highlightUploads).
   */
  onPhaseChange?: (phase: RecorderPhase) => void;
}

export function VideoRecorder({
  maxSeconds,
  cueCard,
  listenText,
  vocabulary = [],
  onUse,
  busy,
  kid = false,
  onTakeChange,
  viBeneath,
  primarySlot,
  secondarySlot,
  sendFailed = false,
  onPhaseChange,
}: Props) {
  const ivory = useIvory();
  const motion = useMotionLevel();
  const [phase, setPhase] = useState<Phase>("idle");
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [take, setTake] = useState<RecordedTake | null>(null);
  const [takeUrl, setTakeUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const liveRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRecRef = useRef<MediaRecorder | null>(null);
  const audioRecRef = useRef<MediaRecorder | null>(null);
  const videoChunks = useRef<Blob[]>([]);
  const audioChunks = useRef<Blob[]>([]);
  const frames = useRef<Blob[]>([]);
  const pronRef = useRef<LivePronunciation | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAt = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  /** a camera request is being answered (one at a time: see openCamera) */
  const openingRef = useRef(false);
  const [opening, setOpening] = useState(false);
  /**
   * The request has taken long enough that the browser is asking (R9 W9; code review): a camera allowed before opens
   * in a moment with no question, and the child is not told to choose an Allow that never appears.
   */
  const [asking, setAsking] = useState(false);
  const askTimer = useRef<number | null>(null);
  const stopAskTimer = () => {
    if (askTimer.current !== null) window.clearTimeout(askTimer.current);
    askTimer.current = null;
  };

  /** The words, from the student copy: English, and the Vietnamese only by the one rule. */
  const showVi = viBeneath ?? kid;
  const t = (k: StudentCopyKey, vars?: Vars) => fill(studentCopy[k].en, vars);
  const tv = (k: StudentCopyKey, vars?: Vars) => fill(studentCopy[k].vi, vars);
  const pinned = primarySlot !== undefined;
  const scrollBehavior: ScrollBehavior = motion === "full" ? "smooth" : "auto";

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  /** R11 Y3: this recorder's Listen has read something aloud (so its going away stops the voice; nobody else's) */
  const spoke = useRef(false);
  const listenAloud = (text: string) => {
    if (speak(text)) spoke.current = true;
  };

  useEffect(() => () => {
    stopStream();
    pronRef.current?.cancel();
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (askTimer.current !== null) window.clearTimeout(askTimer.current);
    if (spoke.current) stopSpeaking();
  }, [stopStream]);

  useEffect(() => () => {
    if (takeUrl) URL.revokeObjectURL(takeUrl);
  }, [takeUrl]);

  // The caller hears of a new take (or none) once per change; the newest callback is used, so it is never stale.
  const takeListener = useRef(onTakeChange);
  takeListener.current = onTakeChange;
  useEffect(() => {
    takeListener.current?.(take);
  }, [take]);

  // The same for the phase (idle, preview, countdown, recording, review).
  const phaseListener = useRef(onPhaseChange);
  phaseListener.current = onPhaseChange;
  useEffect(() => {
    phaseListener.current?.(phase);
  }, [phase]);

  // A line under the camera is brought into view (its buttons may be at the sheet's foot, far from it).
  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice]);

  /**
   * Opens the camera. Answers null when it opened (or a request was already being answered), else the words of what
   * went wrong, which it has also put under the camera. One request at a time (code review, C5 STU): a second tap on
   * the foot's "Record my video" while the browser is still asking would open a second camera that nothing stops.
   */
  const openCamera = async (mode = facing): Promise<StudentCopyKey | null> => {
    if (openingRef.current) return null;
    openingRef.current = true;
    setOpening(true);
    stopAskTimer();
    askTimer.current = window.setTimeout(() => setAsking(true), ASK_AFTER_MS);
    setNotice(null);
    stopStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 854 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      if (liveRef.current) {
        liveRef.current.srcObject = stream;
        await liveRef.current.play().catch(() => null);
      }
      setPhase("preview");
      return null;
    } catch (e: any) {
      // R9 W8: "ask a grown-up" is for the easy layout's Grade 1-3 children; a teenager (or a teacher) allows it themself
      const k: StudentCopyKey =
        e?.name === "NotAllowedError" ? (kid ? "vrec.cameraBlocked" : "vrec.cameraBlockedSelf") : "vrec.cameraFailed";
      setNotice({ k, more: ["vrec.orChoose"], tone: "danger" });
      return k;
    } finally {
      openingRef.current = false;
      setOpening(false);
      stopAskTimer();
      setAsking(false);
    }
  };

  /** "Record my video" from the sheet's foot: the camera comes into view, then opens. */
  const startCamera = () => {
    boxRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior });
    void openCamera();
  };

  const chooseFile = () => fileInput.current?.click();

  const flip = async () => {
    const next = facing === "user" ? "environment" : "user";
    setFacing(next);
    await openCamera(next);
  };

  const beginCountdown = () => {
    setNotice(null);
    setCount(3);
    setPhase("countdown");
    let n = 3;
    const id = window.setInterval(() => {
      n -= 1;
      if (n <= 0) {
        window.clearInterval(id);
        void startRecording();
      } else {
        setCount(n);
      }
    }, 1000);
  };

  const startRecording = async () => {
    const stream = streamRef.current;
    if (!stream) return;
    videoChunks.current = [];
    audioChunks.current = [];
    frames.current = [];

    const vMime = pickVideoMime();
    const vr = new MediaRecorder(stream, {
      ...(vMime ? { mimeType: vMime } : {}),
      videoBitsPerSecond: 900_000,
      audioBitsPerSecond: 64_000,
    });
    vr.ondataavailable = (e) => e.data.size && videoChunks.current.push(e.data);
    videoRecRef.current = vr;

    const aMime = pickAudioMime();
    audioRecRef.current = null;
    if (aMime && stream.getAudioTracks().length) {
      try {
        const ar = new MediaRecorder(new MediaStream(stream.getAudioTracks()), { mimeType: aMime, audioBitsPerSecond: 48_000 });
        ar.ondataavailable = (e) => e.data.size && audioChunks.current.push(e.data);
        audioRecRef.current = ar;
      } catch {
        audioRecRef.current = null; // the video's own sound is the fallback
      }
    }

    // No timeslice. With one (start(1000)) an iPhone writes a fragmented MP4
    // whose header carries no total length, and a teacher's desktop browser
    // then plays only the first 1-second fragment. One blob at stop() is a
    // normal file with its length in it.
    vr.start();
    audioRecRef.current?.start();
    startedAt.current = Date.now();
    setElapsed(0);
    setPhase("recording");

    // Pronunciation in parallel; it never blocks the recording.
    pronRef.current = null;
    startLivePronunciation(stream).then((p) => {
      if (videoRecRef.current?.state === "recording") pronRef.current = p;
      else p?.cancel();
    });

    const due = frameSchedule(maxSeconds);
    timerRef.current = window.setInterval(() => {
      const secs = (Date.now() - startedAt.current) / 1000;
      setElapsed(secs);
      if (due.length && secs >= due[0] && liveRef.current) {
        due.shift();
        captureFrame(liveRef.current).then((b) => b && frames.current.push(b));
      }
      if (secs >= maxSeconds) void stopRecording();
    }, 250);
  };

  const stopRecorder = (r: MediaRecorder | null) =>
    new Promise<void>((resolve) => {
      if (!r || r.state === "inactive") return resolve();
      r.onstop = () => resolve();
      r.stop();
    });

  const stopRecording = async () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const duration = (Date.now() - startedAt.current) / 1000;
    const vr = videoRecRef.current;
    videoRecRef.current = null;
    await Promise.all([stopRecorder(vr), stopRecorder(audioRecRef.current)]);
    const pronunciation = pronRef.current ? await pronRef.current.finish() : null;
    pronRef.current = null;
    stopStream();

    const videoMime = baseMime(vr?.mimeType, "video/webm");
    const video = new Blob(videoChunks.current, { type: videoMime });
    const audioMime = audioRecRef.current ? baseMime(audioRecRef.current.mimeType, "audio/webm") : null;
    const audio = audioMime && audioChunks.current.length ? new Blob(audioChunks.current, { type: audioMime }) : null;

    if (duration < MIN_SECONDS) {
      // C5 STU (R8 V4): said under the camera, which opens again for another go; if it cannot, the line says both
      const cameraError = await openCamera();
      setNotice(
        cameraError
          ? { k: "vrec.short", more: [cameraError, "vrec.orChoose"], tone: "danger" }
          : { k: "vrec.short", tone: "warn" },
      );
      return;
    }
    const next: RecordedTake = {
      video,
      videoMime,
      audio,
      audioMime: audio ? audioMime : null,
      frames: frames.current.slice(0, 6),
      durationSeconds: Math.round(duration),
      pronunciation,
    };
    setTake(next);
    setTakeUrl(URL.createObjectURL(video));
    setPhase("review");
  };

  const retake = async () => {
    setTake(null);
    if (takeUrl) URL.revokeObjectURL(takeUrl);
    setTakeUrl(null);
    await openCamera();
  };

  // For phones that cannot record in the browser: a video from the gallery.
  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      // R9 W8: "record it here" only where this browser can record (else the primary is "Choose a video" itself)
      setNotice({ k: "vrec.tooBig", more: canRecordHere() ? ["vrec.orRecord"] : undefined, tone: "warn" });
      return;
    }
    const url = URL.createObjectURL(file);
    const duration = await new Promise<number>((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
      v.onerror = () => resolve(0);
      v.src = url;
    });
    if (duration > maxSeconds + 15) {
      setNotice({ k: "vrec.tooLong", vars: { n: Math.round(maxSeconds / 60) }, tone: "warn" });
      URL.revokeObjectURL(url);
      return;
    }
    setTake({
      video: file,
      videoMime: baseMime(file.type, "video/mp4"),
      audio: null,
      audioMime: null,
      frames: [],
      durationSeconds: Math.round(duration),
      pronunciation: null,
    });
    setTakeUrl(url);
    setPhase("review");
  };

  const remaining = Math.max(0, maxSeconds - elapsed);
  const inApp = kid && typeof navigator !== "undefined" && inAppBrowser(navigator.userAgent);
  const step = stepFor(phase);
  const canRecord = canRecordHere();
  /**
   * English on top; the Vietnamese under it, smaller, when the child reads it (the one rule, `showVi`). Centred under
   * each other, or both on the right edge (`end`, R10 X7: the pinned secondary, whose words end on the content's edge).
   * C10 STU (R13 A5): balanced, so a label that wraps in the foot's narrow column never leaves one word alone ("Try
   * the camera / again" is now "Try the / camera again").
   */
  const label = (k: StudentCopyKey, vars?: Vars, viClass?: string, align: "center" | "end" = "center"): ReactNode =>
    showVi ? (
      <span className={cn("flex flex-col leading-tight text-balance", align === "end" ? "items-end text-right" : "items-center")}>
        <span>{t(k, vars)}</span>
        <span lang="vi" className={viClass ?? (ivory ? "text-hec-caption font-normal" : "text-xs font-normal opacity-80")}>{tv(k, vars)}</span>
      </span>
    ) : (
      t(k, vars)
    );
  const big = kid ? "h-16 text-lg" : "";
  /** The cue card (R9 W2): the task's words when given, else only the words to use and Listen, which reads the task. */
  const listen = (listenText || cueCard || "").trim();
  const words = vocabulary.slice(0, 10);
  const showCue = phase !== "review" && (!!cueCard || words.length > 0 || (kid && !!listen));
  const cueHeading = ivory ? "mb-1 text-hec-small font-medium text-hec-ink-soft" : "text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1";
  /**
   * R11 Y2: the camera could not be opened (blocked, or none): the line under the box says why and what to do, so the
   * box says only that the camera is off (never "practise and record again", which the device cannot do now). A new
   * request clears the line (openCamera), and the box says it is opening again.
   */
  const cameraDown =
    !!notice && !opening && [notice.k, ...(notice.more ?? [])].some((k) => CAMERA_DOWN.has(k));
  /**
   * Z5: the device could not open the camera at all (not blocked: nothing the child can allow). Choosing a video is
   * then the primary, and the camera a quiet second try; a new request clears the line, and the camera is primary again.
   */
  const cameraBroke = !!notice && !opening && [notice.k, ...(notice.more ?? [])].includes("vrec.cameraFailed");
  /** the camera box's words before the camera is on (R9 W9); where nothing can record, why, and what to do (R10 X3) */
  const boxWords: StudentCopyKey = !canRecord
    ? "vrec.noRecorder"
    : opening
      ? asking
        ? "vrec.asking"
        : "vrec.opening"
      : cameraDown
        ? "vrec.cameraOff"
        : "vrec.practise";
  // Z4: where nothing can record, the mark says so (a video crossed out); the upload arrow is the button's, not the box's
  const BoxIcon = !canRecord ? VideoOff : cameraDown ? CameraOff : Camera;

  /**
   * The one primary of the recorder's state, for the sheet's foot (C5 STU, R8 V1 and V2). During the countdown it
   * stays, disabled, so the foot does not jump; while sending it says "Sending…", disabled.
   */
  const primary: { icon: LucideIcon; k: StudentCopyKey; onClick?: () => void; disabled?: boolean } | null =
    phase === "idle"
      ? canRecord && !cameraBroke
        ? // R9 W9: while the browser asks, the button says what is happening (it is disabled, never dead and silent)
          { icon: Camera, k: opening ? "vrec.opening" : "vrec.record", onClick: startCamera, disabled: opening }
        : // nothing can record here, or (Z5) the device could not open the camera: choosing a video is the way
          { icon: Upload, k: "vrec.choose", onClick: chooseFile }
      : phase === "preview"
        ? { icon: Circle, k: "vrec.start", onClick: beginCountdown }
        : phase === "countdown"
          ? { icon: Circle, k: "vrec.start", disabled: true }
          : phase === "recording"
            ? { icon: Square, k: "vrec.finished", onClick: () => void stopRecording() }
            : take
              ? busy
                ? { icon: Check, k: "vrec.sending", disabled: true }
                : sendFailed
                  ? { icon: RotateCw, k: "hwd.retry", onClick: () => onUse(take) }
                  : { icon: Check, k: "vrec.send", onClick: () => onUse(take) }
              : null;
  const PrimaryIcon = primary?.icon;
  const pinnedPrimary = primary && PrimaryIcon ? (
    <button
      type="button"
      onClick={primary.onClick}
      disabled={primary.disabled}
      className={cn(BUTTON, pressClass, "w-full py-2 text-center bg-hec-action text-hec-on-action hover:bg-hec-action/90 sm:w-auto")}
    >
      <PrimaryIcon className={cn("h-5 w-5 shrink-0", PrimaryIcon === Circle || PrimaryIcon === Square ? "fill-current" : "")} aria-hidden />
      {label(primary.k, undefined, "text-hec-caption font-normal text-hec-on-action/80")}
    </button>
  ) : null;
  // the secondary beside it: another way to hand in, only while nothing is recorded and the camera is the primary;
  // Z5: once the device could not open the camera, the other way round (the camera is the quiet second try)
  const secondary: { icon: LucideIcon; k: StudentCopyKey; onClick: () => void } | null =
    phase === "idle" && canRecord
      ? cameraBroke
        ? { icon: Camera, k: "vrec.tryCamera", onClick: startCamera }
        : { icon: Upload, k: "vrec.choose", onClick: chooseFile }
      : null;
  const SecondaryIcon = secondary?.icon;
  const pinnedSecondary = secondary && SecondaryIcon ? (
    <button type="button" onClick={secondary.onClick} className={cn(BUTTON_QUIET, pressClass, "px-3 text-hec-small leading-tight text-balance")}>
      <SecondaryIcon className="h-4 w-4 shrink-0" aria-hidden />
      {label(secondary.k, undefined, "text-hec-caption font-normal text-hec-ink-soft", "end")}
    </button>
  ) : null;

  return (
    <div className="space-y-3">
      {kid && (
        <ol className="flex items-center justify-center gap-2" aria-label={t("vrec.steps")}>
          {KID_STEPS.map((id, n) => {
            // R10 X3: where nothing can record, the middle step is choosing a video
            const { icon: StepIcon, k } = id === "record" && !canRecord ? STEP_CHOOSE : STEP_LOOK[id];
            return (
              <li
                key={id}
                aria-current={id === step ? "step" : undefined}
                className={
                  ivory
                    ? `flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-hec-md border px-1 py-2 text-hec-small font-medium ${
                        id === step ? "border-hec-brass bg-hec-surface text-hec-ink" : "border-transparent bg-hec-sunken text-hec-ink-soft"
                      }`
                    : `flex flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 py-2 text-sm font-semibold ${
                        id === step ? "border-primary bg-primary/10" : "border-transparent bg-muted/50 text-muted-foreground"
                      }`
                }
              >
                {/* R9 W7: a line icon in the step's own ink (ink for the current step, ink-soft for the others) */}
                <StepIcon className="h-5 w-5 shrink-0" aria-hidden />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span>{n + 1}. {t(k)}</span>
                  {showVi && <span lang="vi" className={ivory ? "text-hec-caption font-normal" : "text-[11px] font-normal"}>{tv(k)}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {inApp && (
        <div className={ivory ? "rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-body text-hec-ink" : "rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm"}>
          <p>{t("vrec.inApp")}</p>
          {showVi && <p lang="vi" className={ivory ? "mt-1 text-hec-small text-hec-ink-soft" : "text-xs text-muted-foreground mt-1"}>{tv("vrec.inApp")}</p>}
        </div>
      )}
      {/* R9 W2: the task's words only when the page does not already show them; the words to use and (easy layout)
          Listen stay either way, Listen reading the task */}
      {showCue && (
        <div className={ivory ? "rounded-hec-md border border-hec-line bg-hec-sunken p-3" : "rounded-2xl border-2 border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 p-3"}>
          {cueCard ? (
            <>
              <p className={cueHeading}>{t("vrec.about")}{showVi && <span lang="vi" className="block font-normal">{tv("vrec.about")}</span>}</p>
              <p className={ivory ? (kid ? "text-hec-h3 text-hec-ink" : "text-hec-body text-hec-ink") : kid ? "text-lg leading-relaxed" : "text-sm leading-relaxed"}>{cueCard}</p>
            </>
          ) : null}
          {kid && listen && (
            <Button type="button" variant={ivory ? "secondary" : "outline"} size="sm" className={ivory ? "mt-2 h-auto min-h-hec-target py-1 first:mt-0" : "mt-2 h-auto min-h-9 py-1 first:mt-0"} onClick={() => listenAloud(listen)}>
              <Volume2 className="h-4 w-4 mr-1.5" /> {label(cueCard ? "vrec.listen" : "vrec.listenTask")}
            </Button>
          )}
          {words.length > 0 && (
            <div className="mt-2 first:mt-0">
              {!cueCard && (
                <p className={cueHeading}>{t("vrec.words")}{showVi && <span lang="vi" className="block font-normal">{tv("vrec.words")}</span>}</p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {words.map((w) => (
                  <span key={w} className={ivory ? "rounded-full border border-hec-line bg-hec-surface px-3 py-1 text-hec-caption text-hec-ink" : "text-xs rounded-full bg-white/80 dark:bg-white/10 border px-2 py-0.5"}>{w}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Z3: before the camera is on, the box is a row holding its words in flow and does not clip; once the camera is
          on it is 16:9 and clips, as the video needs.
          A1 (R13): an aspect-ratio box did NOT grow to its words in the pictures (exactly 16:9 at 320 and 375, its mark
          drawn over the panel above and its last line past its edge). So while idle the box has no aspect ratio at all:
          a zero-width floor (`data-hec-camera-floor`, its bottom padding 56.25 % of the box's width) keeps it at least
          16:9, and the words beside it are in flow, so the box is as tall as the taller of the two. Plain block layout,
          the same in every engine; nothing is centred in a fixed frame, so nothing can spill above or below it */}
      <div
        ref={boxRef}
        data-hec-camera-box=""
        className={
          ivory
            ? cn("relative scroll-m-4 rounded-hec-lg bg-hec-action", phase === "idle" ? "flex" : "aspect-video overflow-hidden")
            : cn("relative rounded-2xl bg-black", phase === "idle" ? "flex" : "aspect-video overflow-hidden")
        }
      >
        {phase === "idle" && <span aria-hidden data-hec-camera-floor="" className="block w-0 shrink-0 pb-[56.25%]" />}
        <video
          ref={liveRef}
          className={`h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""} ${phase === "review" || phase === "idle" ? "hidden" : ""}`}
          playsInline
          muted
          autoPlay
        />
        {phase === "review" && takeUrl && (
          <video src={takeUrl} className="h-full w-full object-contain" controls playsInline />
        )}
        {phase === "idle" && (
          // Z3: in flow (it was laid over the frame and clipped by it); the full width and height of the box, centred
          <div className={ivory ? "flex w-full min-w-0 flex-col items-center justify-center gap-3 p-4 text-center text-hec-on-action" : "flex w-full min-w-0 flex-col items-center justify-center gap-3 p-4 text-center text-white"}>
            {/* R10 X3: where this browser cannot record, a mark that says so (Z4: a video crossed out, not the upload
                arrow of the button it is not); R11 Y2: the camera-off mark when the camera was blocked or could not be
                opened. Z3: never shrunk by the words below it */}
            <BoxIcon className="h-10 w-10 shrink-0 opacity-80" aria-hidden />
            {/* R9 W9: while the camera opens the box says so, and once the request has run long enough that the browser
                is asking, what to press (a status line: it is announced too); R10 X3: where it cannot record, why;
                R11 Y5: balanced, so a last word ("Allow.") is never alone on a line */}
            <p role="status" className={cn("text-balance", ivory ? "text-hec-small" : "text-sm opacity-90")}>
              {t(boxWords)}
              {showVi && <span lang="vi" className="block">{tv(boxWords)}</span>}
            </p>
          </div>
        )}
        {phase === "countdown" && (
          <div className={ivory ? "absolute inset-0 flex items-center justify-center bg-hec-action/60" : "absolute inset-0 flex items-center justify-center bg-black/40"}>
            <span className={`${kid ? "text-9xl" : "text-7xl"} font-bold tabular-nums ${ivory ? "text-hec-on-action" : "text-white drop-shadow"}`}>{count}</span>
          </div>
        )}
        {phase === "recording" && (
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
            <span className={ivory ? "flex items-center gap-1.5 rounded-full bg-hec-danger-fill px-3 py-1 text-hec-caption font-medium tabular-nums text-hec-on-danger" : "flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"}>
              <span className={ivory ? "h-2 w-2 rounded-full bg-hec-on-danger" : "h-2 w-2 rounded-full bg-white animate-pulse"} /> {label("vrec.recording")} {formatTimestamp(elapsed)}
            </span>
            <span className={ivory
              ? `rounded-full border px-3 py-1 text-hec-caption font-medium tabular-nums ${remaining < 20 ? "border-hec-warn/30 bg-hec-warn-tint text-hec-warn" : "border-hec-line bg-hec-surface text-hec-ink"}`
              : `rounded-full px-2.5 py-1 text-xs font-semibold ${remaining < 20 ? "bg-amber-500 text-white" : "bg-black/50 text-white"}`}>
              {label("vrec.left", { time: formatTimestamp(remaining) })}
            </span>
          </div>
        )}
        {phase === "preview" && (
          <button
            type="button"
            onClick={flip}
            className={ivory ? "absolute right-2 top-2 flex min-h-hec-target min-w-hec-target items-center justify-center rounded-full bg-hec-action/70 text-hec-on-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring" : "absolute top-2 right-2 rounded-full bg-black/50 p-2 text-white"}
            aria-label={t("vrec.switchCamera")}
          >
            <SwitchCamera className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* C5 STU (R8 V4): the recorder's own refusals and the camera's errors, under the camera, never as a toast */}
      {notice && (
        <div
          ref={noticeRef}
          role="alert"
          className={
            ivory
              ? cn(
                  "flex scroll-m-4 items-start gap-2 rounded-hec-md border p-3 text-hec-small text-hec-ink",
                  notice.tone === "danger" ? "border-hec-danger/30 bg-hec-danger-tint" : "border-hec-warn/30 bg-hec-warn-tint",
                )
              : "text-sm text-destructive"
          }
        >
          {ivory && <AlertCircle className={cn("mt-0.5 h-4 w-4 shrink-0", notice.tone === "danger" ? "text-hec-danger" : "text-hec-warn")} aria-hidden />}
          <div className="min-w-0 space-y-1">
            <p className="text-pretty">{[t(notice.k, notice.vars), ...(notice.more ?? []).map((k) => t(k))].join(" ")}</p>
            {showVi && (
              <p lang="vi" className={ivory ? "text-pretty text-hec-caption text-hec-ink-soft" : "text-pretty text-xs"}>
                {[tv(notice.k, notice.vars), ...(notice.more ?? []).map((k) => tv(k))].join(" ")}
              </p>
            )}
          </div>
        </div>
      )}

      {pinned ? (
        <>
          {/* the sheet's foot holds the primary (and "Choose a video" beside it); here only what belongs to the take */}
          {secondary && SecondaryIcon && secondarySlot === undefined && (
            <Button size="lg" variant={ivory ? "secondary" : "outline"} className={`h-12 w-full ${big}`} onClick={secondary.onClick}>
              <SecondaryIcon className="h-5 w-5 mr-2" /> {label(secondary.k)}
            </Button>
          )}
          {phase === "review" && take && (
            <Button size="lg" variant={ivory ? "secondary" : "outline"} className={`h-12 w-full ${big}`} onClick={retake} disabled={busy}>
              <RefreshCw className="h-5 w-5 mr-2" /> {label("vrec.again")}
            </Button>
          )}
          {primarySlot && pinnedPrimary ? createPortal(pinnedPrimary, primarySlot) : null}
          {secondarySlot && pinnedSecondary ? createPortal(pinnedSecondary, secondarySlot) : null}
        </>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2">
          {phase === "idle" && !cameraBroke && (
            <>
              {canRecord && (
                <Button size="lg" className={`h-12 flex-1 text-base ${big}`} onClick={() => void openCamera()} disabled={opening}>
                  <Camera className="h-5 w-5 mr-2" /> {label(opening ? "vrec.opening" : "vrec.openCamera")}
                </Button>
              )}
              {/* R14 B1: the way that works is the primary. Beside a working Record button choosing a video is the soft
                  second; where nothing can record it is the page's only way on, so it is the primary, as in the sheet */}
              <Button
                size="lg"
                variant={canRecord ? (ivory ? "secondary" : "outline") : undefined}
                className={`h-12 flex-1 ${canRecord ? "" : "text-base"} ${big}`}
                onClick={chooseFile}
              >
                <Upload className="h-5 w-5 mr-2" /> {label("vrec.choose")}
              </Button>
            </>
          )}
          {/* Z5: the device could not open the camera: choosing a video first, the camera a second try */}
          {phase === "idle" && cameraBroke && (
            <>
              <Button size="lg" className={`h-12 flex-1 text-base ${big}`} onClick={chooseFile}>
                <Upload className="h-5 w-5 mr-2" /> {label("vrec.choose")}
              </Button>
              <Button size="lg" variant={ivory ? "secondary" : "outline"} className={`h-12 flex-1 ${big}`} onClick={() => void openCamera()}>
                <Camera className="h-5 w-5 mr-2" /> {label("vrec.tryCamera")}
              </Button>
            </>
          )}
          {phase === "preview" && (
            <Button size="lg" variant={ivory ? "brass" : undefined} className={`h-14 flex-1 text-base ${ivory ? "" : "bg-red-600 hover:bg-red-700"} ${kid ? "h-20 text-xl" : ""}`} onClick={beginCountdown}>
              <Circle className="h-5 w-5 mr-2 fill-current" /> {label("vrec.start")}
            </Button>
          )}
          {phase === "recording" && (
            <Button size="lg" variant="secondary" className={`h-14 flex-1 text-base ${kid ? "h-20 text-xl" : ""}`} onClick={() => void stopRecording()}>
              <Square className="h-5 w-5 mr-2 fill-current" /> {label("vrec.finished")}
            </Button>
          )}
          {phase === "review" && take && (
            <>
              <Button size="lg" variant={ivory ? "secondary" : "outline"} className={`h-12 flex-1 ${big}`} onClick={retake} disabled={busy}>
                <RefreshCw className="h-5 w-5 mr-2" /> {label("vrec.again")}
              </Button>
              <Button size="lg" className={`h-12 flex-1 text-base ${big}`} onClick={() => onUse(take)} disabled={busy}>
                {sendFailed && !busy ? <RotateCw className="h-5 w-5 mr-2" /> : <Check className="h-5 w-5 mr-2" />}
                {busy ? label("vrec.sending") : sendFailed ? label("hwd.retry") : label("vrec.send")}
              </Button>
            </>
          )}
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          void pickFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
