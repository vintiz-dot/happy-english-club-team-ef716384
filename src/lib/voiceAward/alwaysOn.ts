/**
 * Voice points, always on: the state machine (owner, 1 Dec 2026, decision O4).
 *
 * Voice points listens from the moment the app is open until it is closed,
 * between lessons too, on laptops and iPhones. This reducer decides what the
 * listener should be doing and what the pill in the header says; the provider
 * (src/contexts/VoiceAwardContext.tsx) does the browser work and reports back
 * with events. A command said outside a lesson is answered there, not here.
 *
 * Who is listened for (10 Dec 2026): a voiceprint is no longer needed. Voice points listens on a
 * device where the person has a voiceprint (as before, unless switched off there), OR where they
 * switched it on themselves (`optedIn`: the stored choice is "on"). The microphone never opens on a
 * device where neither is true: signing in is not a yes.
 *
 * States (what the pill shows):
 *   hidden           not staff, switched off, never switched on (and no voiceprint) on this device,
 *                    or a page that never listens
 *   waiting_tap      waiting for the first tap (a browser starts sound only after one)
 *   starting         the microphone is opening or the voice model is loading
 *   waiting_focus    the browser holds the microphone until this window is clicked
 *   listening        listening for "HEC"
 *   other_window     another window of this person holds voice points (one listener per device);
 *                    a tap on the pill takes it over here (on an iPhone, any tap: the provider)
 *   paused_mic_busy  something else in the app is using the microphone
 *   backgrounded     the phone stopped the microphone (screen locked, call, another app)
 *   needs_tap        the phone gives the sound back only after a tap
 *   error            blocked, no microphone, a problem being retried, or not possible here
 *
 * Pure: imports nothing. scripts/pgtest/voice-always-on.test.mjs holds it.
 */

export type PillState =
  | "hidden"
  | "waiting_tap"
  | "starting"
  | "waiting_focus"
  | "listening"
  | "other_window"
  | "paused_mic_busy"
  | "backgrounded"
  | "needs_tap"
  | "error";

export const PILL_STATES: readonly PillState[] = [
  "hidden",
  "waiting_tap",
  "starting",
  "waiting_focus",
  "listening",
  "other_window",
  "paused_mic_busy",
  "backgrounded",
  "needs_tap",
  "error",
];

/** Voiceprint on this device: outdated = made before 1 Dec 2026 (microphone settings changed). */
export type ProfileStatus = "unknown" | "ready" | "missing" | "outdated";
export type Permission = "granted" | "prompt" | "denied" | "unknown";
/** none: not asked for (or let go); busy: another window holds it and this one waits; held: this window listens. */
export type LockStatus = "none" | "busy" | "held";
export type RouteMode = "listen" | "never";
/** Why opening the microphone failed. */
export type FailWhy = "denied" | "missing" | "busy" | "timeout" | "engine" | "unsupported" | "gesture" | "aborted";
export type ErrorKind = "denied" | "missing" | "engine" | "unsupported";

export type Run =
  | { kind: "idle" }
  | { kind: "starting"; focusWait: boolean }
  | { kind: "running" }
  | { kind: "backgrounded" }
  | { kind: "needs_tap" }
  | { kind: "error"; error: ErrorKind; retryInMs: number | null; message: string | null };

export interface AlwaysOnState {
  /** Teacher or admin, signed in. */
  allowed: boolean;
  /** The person's choice on this device (absent = on once a voiceprint exists). */
  pref: boolean;
  /** The person switched it on themselves on this device (the stored choice is "on"): no voiceprint is needed. */
  optedIn: boolean;
  profile: ProfileStatus;
  /** Why voice points cannot run on this device at all (old iPhone, Lockdown Mode), or null. */
  support: string | null;
  route: RouteMode;
  lock: LockStatus;
  /** The owner of an exclusive microphone claim, or null. */
  claim: string | null;
  permission: Permission;
  /** A tap or a key press has happened in this page (sound may start). */
  activated: boolean;
  visible: boolean;
  run: Run;
  /** Failed starts in a row (engine, worker, busy microphone, time-outs); reset when sound flows. */
  attempts: number;
  /** Goes up whenever the provider should try to get the capture back (it watches the number). */
  recover: number;
  /**
   * The person tapped the pill while another window held voice points: the provider takes the
   * lock from that window, and listening starts here as soon as it arrives (the tap was the ask,
   * so a permission that reads "prompt" does not hold it back).
   */
  takeOver: boolean;
  /** What the pill shows; always derive(state). */
  state: PillState;
}

export type AlwaysOnEvent =
  | { type: "USER_CHANGED"; allowed: boolean }
  /** `chosen`: the stored choice is "on" (the person switched it on), not merely "not switched off". */
  | { type: "PREF"; on: boolean; chosen?: boolean }
  | { type: "PROFILE"; status: ProfileStatus }
  | { type: "SUPPORT"; problem: string | null }
  | { type: "ROUTE"; mode: RouteMode }
  | { type: "LOCK"; status: LockStatus }
  | { type: "CLAIM"; owner: string | null }
  | { type: "PERMISSION"; state: Permission }
  | { type: "GESTURE"; onPill?: boolean }
  | { type: "MIC_OPEN_OK" }
  | { type: "MIC_OPEN_FAIL"; why: FailWhy; message?: string | null }
  | { type: "FOCUS_WAIT" }
  | { type: "FOCUS" }
  | { type: "VISIBLE" }
  | { type: "HIDDEN" }
  | { type: "TRACK"; state: "muted" | "unmuted" | "ended" }
  | { type: "CTX"; state: string }
  | { type: "NO_AUDIO" }
  | { type: "NEEDS_TAP" }
  | { type: "ENGINE_ERROR"; message?: string | null }
  | { type: "RETRY" }
  | { type: "DEVICE_CHANGE" }
  /** The voiceprint was made again: the listener is opened again with the new one. */
  | { type: "RESTART" };

export const ALWAYS_ON_EVENTS: readonly AlwaysOnEvent["type"][] = [
  "USER_CHANGED",
  "PREF",
  "PROFILE",
  "SUPPORT",
  "ROUTE",
  "LOCK",
  "CLAIM",
  "PERMISSION",
  "GESTURE",
  "MIC_OPEN_OK",
  "MIC_OPEN_FAIL",
  "FOCUS_WAIT",
  "FOCUS",
  "VISIBLE",
  "HIDDEN",
  "TRACK",
  "CTX",
  "NO_AUDIO",
  "NEEDS_TAP",
  "ENGINE_ERROR",
  "RETRY",
  "DEVICE_CHANGE",
  "RESTART",
];

/** Engine or worker problems are tried again after these waits, then the person taps. */
export const RETRY_DELAYS_MS: readonly number[] = [2000, 5000, 15000, 60000];

export function initialAlwaysOn(over: Partial<AlwaysOnState> = {}): AlwaysOnState {
  const s: AlwaysOnState = {
    allowed: false,
    pref: false,
    optedIn: false,
    profile: "unknown",
    support: null,
    route: "listen",
    lock: "none",
    claim: null,
    permission: "unknown",
    activated: false,
    visible: true,
    run: { kind: "idle" },
    attempts: 0,
    recover: 0,
    takeOver: false,
    state: "hidden",
    ...over,
  };
  return settle(s);
}

/**
 * May voice points listen on this device at all? With a voiceprint, or because the person switched
 * it on here. While the voiceprint is still being looked up ("unknown") it waits, so the listener
 * starts once, with the voiceprint when there is one.
 */
export function mayListen(s: Pick<AlwaysOnState, "profile" | "optedIn">): boolean {
  return s.profile === "ready" || (s.optedIn && s.profile !== "unknown");
}

/** Should this window hold (or queue for) the one-listener-per-device lock? */
export function wantsLock(s: AlwaysOnState): boolean {
  return s.allowed && s.pref && mayListen(s) && !s.support && s.route === "listen";
}

/** Should the provider keep a listener (open, opening, or waiting to get its sound back)? */
export function wantsHandle(s: AlwaysOnState): boolean {
  const k = s.run.kind;
  return wantsLock(s) && s.lock === "held" && (k === "starting" || k === "running" || k === "backgrounded" || k === "needs_tap");
}

/** The listener stands aside (a claim): paused on a laptop, microphone let go on an iPhone. */
export function isPaused(s: AlwaysOnState): boolean {
  return !!s.claim;
}

function autoStartOk(s: AlwaysOnState): boolean {
  return s.activated && s.permission !== "prompt" && s.permission !== "denied" && !s.claim;
}

function settle(s: AlwaysOnState): AlwaysOnState {
  let n = s;
  if (!wantsLock(n)) {
    if (n.lock !== "none" || n.run.kind !== "idle" || n.attempts !== 0 || n.takeOver) {
      n = { ...n, lock: "none", run: { kind: "idle" }, attempts: 0, takeOver: false };
    }
  } else if (n.lock !== "held") {
    if (n.run.kind !== "idle") n = { ...n, run: { kind: "idle" } };
  } else {
    // The lock is here: start when the page may make sound, or when the pill was tapped to take it over.
    if (n.run.kind === "idle" && (autoStartOk(n) || (n.takeOver && !n.claim))) n = { ...n, run: { kind: "starting", focusWait: false } };
    if (n.takeOver) n = { ...n, takeOver: false };
  }
  const state = derive(n);
  return state === n.state ? n : { ...n, state };
}

export function derive(s: AlwaysOnState): PillState {
  if (!s.allowed || !s.pref || !mayListen(s) || s.route === "never") return "hidden";
  if (s.support) return "error";
  if (s.lock === "busy") return "other_window";
  if (s.claim) return "paused_mic_busy";
  if (s.lock !== "held") return s.activated ? "starting" : "waiting_tap";
  switch (s.run.kind) {
    case "idle":
      return s.permission === "denied" ? "error" : "waiting_tap";
    case "starting":
      return s.run.focusWait ? "waiting_focus" : "starting";
    case "running":
      return "listening";
    case "backgrounded":
      return "backgrounded";
    case "needs_tap":
      return "needs_tap";
    case "error":
      return "error";
  }
  return "hidden";
}

function failed(s: AlwaysOnState, message: string | null): AlwaysOnState {
  const attempts = s.attempts + 1;
  const retryInMs = attempts <= RETRY_DELAYS_MS.length ? RETRY_DELAYS_MS[attempts - 1] : null;
  return { ...s, attempts, run: { kind: "error", error: "engine", retryInMs, message } };
}

const live = (k: Run["kind"]) => k === "starting" || k === "running" || k === "backgrounded" || k === "needs_tap";

export function reduceAlwaysOn(prev: AlwaysOnState, e: AlwaysOnEvent): AlwaysOnState {
  let s = prev;
  const run = s.run;
  switch (e.type) {
    case "USER_CHANGED":
      // Nothing of the last person may remain; what belongs to the page (taps, focus, route, device) stays.
      s = {
        ...s,
        allowed: !!e.allowed,
        pref: false,
        optedIn: false,
        profile: "unknown",
        lock: "none",
        claim: s.claim,
        run: { kind: "idle" },
        attempts: 0,
        takeOver: false,
      };
      break;
    case "PREF":
      s = { ...s, pref: !!e.on, optedIn: !!e.on && !!e.chosen };
      break;
    case "PROFILE":
      s = { ...s, profile: e.status };
      break;
    case "SUPPORT":
      s = { ...s, support: e.problem || null };
      break;
    case "ROUTE":
      s = { ...s, route: e.mode };
      break;
    case "LOCK":
      // A lock that arrives after this window stopped wanting it is let go by the provider.
      s = wantsLock(s) ? { ...s, lock: e.status } : { ...s, lock: "none" };
      // Let go (hidden, switched off): an earlier tap to take it over no longer stands.
      if (e.status === "none" && s.takeOver) s = { ...s, takeOver: false };
      break;
    case "CLAIM":
      s = { ...s, claim: e.owner || null };
      break;
    case "PERMISSION":
      s = { ...s, permission: e.state };
      if (e.state === "granted" && run.kind === "error" && run.error === "denied") s = { ...s, run: { kind: "idle" } };
      else if (e.state === "denied" && run.kind !== "error" && run.kind !== "idle") {
        s = { ...s, run: { kind: "error", error: "denied", retryInMs: null, message: null } };
      }
      break;
    case "GESTURE": {
      s = { ...s, activated: true };
      const onPill = !!e.onPill;
      if (onPill && wantsLock(s) && s.lock === "busy" && !s.claim) {
        // Another window holds voice points: the provider takes the lock over, and this window starts when it comes.
        s = { ...s, takeOver: true };
        break;
      }
      const may = wantsLock(s) && s.lock === "held" && !s.claim;
      if (!may) break;
      if (run.kind === "idle") {
        if (onPill || (s.permission !== "prompt" && s.permission !== "denied")) s = { ...s, run: { kind: "starting", focusWait: false } };
      } else if (run.kind === "needs_tap") {
        // The tap gave the sound back to the page: try to get the capture going again.
        s = { ...s, run: { kind: "backgrounded" }, recover: s.recover + 1 };
      } else if (run.kind === "backgrounded" && onPill) {
        s = { ...s, recover: s.recover + 1 };
      } else if (run.kind === "error" && onPill && run.error !== "unsupported") {
        s = { ...s, attempts: run.retryInMs === null ? 0 : s.attempts, run: { kind: "starting", focusWait: false } };
      }
      break;
    }
    case "MIC_OPEN_OK":
      if (live(run.kind) || run.kind === "error") s = { ...s, run: { kind: "running" }, attempts: 0 };
      break;
    case "MIC_OPEN_FAIL":
      if (e.why === "aborted") break;
      if (e.why === "gesture") {
        // Sound would not start without a tap: wait for one (not an error).
        s = { ...s, activated: false, run: { kind: "idle" } };
      } else if (e.why === "denied") {
        s = { ...s, permission: "denied", run: { kind: "error", error: "denied", retryInMs: null, message: e.message ?? null } };
      } else if (e.why === "missing") {
        s = { ...s, run: { kind: "error", error: "missing", retryInMs: null, message: e.message ?? null } };
      } else if (e.why === "unsupported") {
        s = { ...s, support: e.message || "Voice points cannot run in this browser.", run: { kind: "idle" } };
      } else {
        s = failed(s, e.message ?? null);
      }
      break;
    case "FOCUS_WAIT":
      if (run.kind === "starting") s = { ...s, run: { kind: "starting", focusWait: true } };
      break;
    case "FOCUS":
      if (run.kind === "starting" && run.focusWait) s = { ...s, run: { kind: "starting", focusWait: false } };
      break;
    case "VISIBLE":
      s = { ...s, visible: true };
      if (run.kind === "backgrounded") s = { ...s, recover: s.recover + 1 };
      break;
    case "HIDDEN":
      s = { ...s, visible: false };
      break;
    case "TRACK":
      if (e.state === "unmuted") {
        if (run.kind === "backgrounded") s = { ...s, run: { kind: "running" } };
      } else if (run.kind === "running") {
        s = { ...s, run: { kind: "backgrounded" }, recover: s.recover + 1 };
      }
      break;
    case "CTX":
      if (e.state !== "running" && run.kind === "running") s = { ...s, run: { kind: "backgrounded" }, recover: s.recover + 1 };
      break;
    case "NO_AUDIO":
      if (run.kind === "running") s = { ...s, run: { kind: "backgrounded" }, recover: s.recover + 1 };
      break;
    case "NEEDS_TAP":
      if (run.kind === "backgrounded" || run.kind === "starting" || run.kind === "running") s = { ...s, run: { kind: "needs_tap" } };
      break;
    case "ENGINE_ERROR":
      if (live(run.kind)) s = failed(s, e.message ?? null);
      break;
    case "RETRY":
      if (run.kind === "error" && run.error === "engine" && run.retryInMs !== null) s = { ...s, run: { kind: "starting", focusWait: false } };
      break;
    case "DEVICE_CHANGE":
      if (run.kind === "error" && run.error === "missing") s = { ...s, run: { kind: "starting", focusWait: false } };
      break;
    case "RESTART":
      // While something else holds the microphone it waits, and starts when the claim is let go.
      if (live(run.kind)) s = { ...s, run: s.claim ? { kind: "idle" } : { kind: "starting", focusWait: false } };
      break;
  }
  return settle(s);
}

/* ------------------------------------------------------------ the words */

const OWNER_TEXT: Record<string, string> = {
  "voice-setup": "your voice set-up",
  "phone-mic": "the phone microphone page",
  highlights: "the video recorder",
};

export function claimOwnerText(owner: string | null): string {
  return (owner && OWNER_TEXT[owner]) || "another part of the app";
}

export interface PillText {
  /** A word or two, shown beside the dot on wide screens. */
  label: string;
  /** A full sentence: the button's label for a screen reader, and its tooltip. */
  detail: string;
}

export const RETRY_TAP_LABEL = "Mic problem — tap to retry";

/** The pill's words for a state (the provider adds the lesson and what the listener is doing). */
export function pillText(s: AlwaysOnState): PillText {
  switch (s.state) {
    case "hidden":
      return { label: "", detail: "" };
    case "waiting_tap":
      return s.permission === "prompt"
        ? { label: "Tap to start", detail: "Voice points is off until you tap here. The browser will ask to use the microphone." }
        : { label: "Tap to start", detail: "Voice points starts listening for HEC at your first tap or key press." };
    case "starting":
      return { label: "Starting…", detail: "Voice points is starting the microphone." };
    case "waiting_focus":
      return { label: "Click this window", detail: "Click this window to start listening for HEC." };
    case "listening":
      return { label: "Listening", detail: "Voice points is listening for HEC." };
    case "other_window":
      // Not "listening": that window may be waiting for a tap, or be in the background on a phone.
      return { label: "Other window", detail: "Voice points is on in another window of this app." };
    case "paused_mic_busy":
      return { label: "Paused", detail: `Voice points is paused while ${claimOwnerText(s.claim)} uses the microphone.` };
    case "backgrounded":
      return { label: "Paused", detail: "Paused: the phone stopped the microphone. Listening starts again when you come back to this page." };
    case "needs_tap":
      return { label: "Tap to listen", detail: "Tap to listen again." };
    case "error":
      return errorText(s);
  }
  return { label: "", detail: "" };
}

// Each sentence holds its short label, so the button's spoken name contains the words on screen.
function errorText(s: AlwaysOnState): PillText {
  if (s.support) return { label: "Not available", detail: `Not available: ${s.support}` };
  const r = s.run;
  if (r.kind === "idle" || (r.kind === "error" && r.error === "denied")) {
    return {
      label: "Mic blocked",
      detail: "Mic blocked. Allow the microphone for this site in the browser settings, then tap here.",
    };
  }
  if (r.kind === "error" && r.error === "missing") {
    return { label: "No microphone", detail: "No microphone was found. Plug one in and listening starts again." };
  }
  if (r.kind === "error" && r.retryInMs !== null) {
    const sec = Math.round(r.retryInMs / 1000);
    return { label: "Mic problem", detail: `Mic problem: the microphone stopped. Trying again in ${sec} s.` };
  }
  return { label: RETRY_TAP_LABEL, detail: `${RETRY_TAP_LABEL}. The microphone keeps stopping.` };
}

/** Should a click on the pill start (or restart) listening, rather than open the tools? */
export function pillClickStarts(state: PillState): boolean {
  return (
    state === "waiting_tap" ||
    state === "needs_tap" ||
    state === "waiting_focus" ||
    state === "error" ||
    state === "backgrounded" ||
    state === "other_window"
  );
}

/** What a click on the pill does, said after its sentence (the button's spoken name). */
export function pillActionText(state: PillState): string {
  if (state === "other_window") return "Tap to listen in this window instead.";
  return pillClickStarts(state) ? "Tap to start listening." : "Open voice points.";
}

export const MENU_START_LABEL = "Start listening now";

/**
 * The account menu's words for a state (VoiceMenuSection). The pill's sentence says "tap here", and in the menu there
 * is no "here": the menu says where things stand (`line`) and offers its own item that starts listening (`start`, the
 * same as a tap on the pill; null when starting is not what is needed, or not possible on this device).
 */
export function menuText(state: PillState, detail: string): { line: string; start: string | null } {
  const start = !pillClickStarts(state) || /Not available:/.test(detail)
    ? null
    : state === "other_window" ? "Listen in this window instead" : MENU_START_LABEL;
  switch (state) {
    case "waiting_tap":
      return { line: /will ask to use the microphone/.test(detail) ? "Not listening yet. The browser will ask to use the microphone." : "Not listening yet.", start };
    case "needs_tap":
      return { line: "Listening stopped.", start };
    case "waiting_focus":
      return { line: "Not listening yet: this window was not in front.", start };
  }
  const line = detail
    .replace(/,? then tap here\./, `, then choose ${MENU_START_LABEL}.`)
    .replace(` — tap to retry`, "");
  return { line, start };
}
