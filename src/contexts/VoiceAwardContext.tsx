/**
 * Voice points assistant: the app-wide provider (owner, 27 Nov 2026; always on since 1 Dec 2026).
 *
 * "HEC add 30 stars to Potato for writing". The browser listens for the wake
 * word and the teacher's own voice (src/lib/voiceAward/listener), sends the
 * clip to the `voice-award` edge function (which only READS and answers what
 * was said), and this provider saves through `awardPoints` as the teacher, so
 * RLS stays the boundary.
 *
 * Always on (owner, 1 Dec 2026, decision O4): for a teacher or an admin with a
 * voiceprint on this device, listening starts at the first tap or key press
 * after the app opens and goes on until it is closed, between lessons too, on
 * laptops and iPhones. The person can switch it off for this device (account
 * menu, or the classroom tools card). What the listener should be doing is the
 * pure state machine in src/lib/voiceAward/alwaysOn.ts; this file does the
 * browser work and reports back:
 *   - ONE listener per person per device: a Web Lock "hec-voice-listener:<user>";
 *     other windows say "Other window", and a tap on their pill (on an iPhone,
 *     any tap in the tab) takes voice points over. "Off", "On" and a voiceprint
 *     made or deleted in one window reach the others (storage events). Never
 *     on the projector window (/board-window/*) or inside the iPhone app.
 *   - it stands aside while something else uses the microphone (micClaims.ts):
 *     the voice set-up, the phone microphone page, the Highlights recorder;
 *   - an iPhone that takes the microphone away (a call, a locked screen) is
 *     noticed (a 3-second watchdog) and listening comes back with the page;
 *   - the lesson is worked out when a command is HEARD, with the server's own
 *     rule (Hanoi time, 10 minutes either side; lessonNow.ts). With no lesson
 *     nothing is sent anywhere.
 *
 * The decisions (what a parse means given the card that is open, undo
 * eligibility, the note) are src/lib/voiceAward/flow.ts. This file owns the
 * clock, the timers, the listener and the writes. Staff only: for anyone else
 * it renders its children and nothing more.
 *
 * Choices: a new award command while a card is open REPLACES that card (nothing
 * was saved, so nothing is lost); clips heard while a request or a save is in
 * flight are ignored and logged.
 */
import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTimer } from "@/contexts/TimerContext";
import { useNoiseMeter } from "@/contexts/NoiseMeterContext";
import { awardPoints, type ActiveSession } from "@/lib/pointsHelper";
import { newRowId, timeoutSignal } from "@/lib/classroomOutboxLive";
import { soundManager } from "@/lib/soundManager";
import { SaveTurns } from "@/lib/voiceAward/saveTurns";
import {
  CONFIRM_LINE_MS,
  formatConfirmedAward,
  makeOnceUndo,
  notSavedWords,
  type ConfirmLang,
  type ConfirmLineItem,
} from "@/lib/voiceAward/confirmLine";
import { removePoints, UndoUnknown } from "@/lib/voiceAward/undo";
import { undoDeps } from "@/lib/voiceAward/undoLive";
import { announceWakeHeard } from "@/lib/voiceAward/wakeHeard";
import {
  decide,
  failureSentence,
  formatNote,
  formatUndoNote,
  lastUndoable,
  saveKey,
  cardTitle,
  undoSentence,
  skillScoreFor,
  writesSkillRow,
  type PendingAward,
  type SavedAward,
  ANSWER_WAIT_MS,
  TOO_SLOW_SENTENCE,
  answerWaitLeft,
} from "@/lib/voiceAward/flow";
import type { ClipTrigger, CloseMicInfo, CommandClip, ListenerEvents, ListenerHandle, ListenerModule, ListenerState, RejectReason, VoiceprintProfile } from "@/lib/voiceAward/listenerApi";
import { newTryId, TRY_RULES, TryLog, type TryRow, type TryStep } from "@/lib/voiceAward/tryLog";
import { isTalkPress, readTalkKey, talkKeyAnyWindow, talkKeyOk, writeTalkKey, type TalkKeyReach } from "@/lib/voiceAward/talkKey";
import { desktopTalkKey, isDesktop } from "@/lib/desktop";
import {
  addWaiting,
  droppedSentence,
  givenSentence,
  notKeptSentence,
  readWaiting,
  markKey,
  removeWaiting,
  settleWaiting,
  waitingSentence,
  withRowIds,
  writeWaiting,
  WAITING_LOOK_MS,
  WAITING_STORE,
  type RegisterMark,
  type WaitingAward,
} from "@/lib/voiceAward/waiting";
import {
  VOICE_AWARD_CANCEL_MS,
  type VoiceAwardRequest,
  type VoiceAwardResponse,
} from "@/lib/voiceAward/types";
import {
  initialAlwaysOn,
  mayListen,
  pillClickStarts,
  pillText,
  reduceAlwaysOn,
  wantsHandle,
  wantsLock,
  type AlwaysOnEvent,
  type AlwaysOnState,
  type FailWhy,
  type PillState,
} from "@/lib/voiceAward/alwaysOn";
import { claimMic, exclusiveClaimOwner, subscribeMicClaims } from "@/lib/voiceAward/micClaims";
import { hanoiNow, lessonOfClass, lessonsInWindow, lessonsOpenForPoints, minutesOf, nextLessonToday, pickIsStale, pickLesson, type LessonPick, type LessonRow } from "@/lib/voiceAward/lessonNow";
import {
  closeVoiceContext,
  ensureVoiceContext,
  isIOS,
  isNativeApp,
  isPhoneWidth,
  pageWasActivated,
  readVoicePref,
  resumeWithin,
  setCaptureAudioSession,
  suspendVoiceContext,
  voiceAudioContext,
  voiceSupportProblem,
  watchMicPermission,
  watchVoiceSettings,
  writeVoicePref,
} from "@/lib/voiceAward/device";
import { deleteProfile, loadProfileStatus, saveProfile } from "@/lib/voiceAward/listener/profileStore";
import { learnFromConfirmed } from "@/lib/voiceAward/listener/adapt";
import { findMicByLabel, looksLikeClipOn, sameMicLabel } from "@/lib/voiceAward/listener/closeMic";
import { loadProfile as loadRecorderMics } from "@/lib/recorder/devices";
import { teacherSideFor } from "@/lib/voiceAward/teacherSide";
import { PHONE_NO_AUDIO_MS, ScreenKeeper } from "@/lib/recorder/phoneWake";
import { VoiceAwardCard } from "@/components/voiceAward/VoiceAwardCard";
import { VoiceConfirmLine } from "@/components/voiceAward/VoiceConfirmLine";
import { VoiceAwardStatusPill } from "@/components/voiceAward/VoiceAwardStatusPill";
import { HecHeardBurst } from "@/components/voiceAward/HecHeardBurst";
import { VoiceListeningStrip } from "@/components/voiceAward/VoiceListeningStrip";
import { PinkyAssistant } from "@/components/pinky/PinkyAssistant";
import { PINKY_CONFIG, formatWakeDisplay, pinkyCopy } from "@/lib/pinky/brand";
import {
  LiveCommandDictation,
  clearLiveWords,
  getLiveWordsSnapshot,
  setActiveLiveRoster,
  subscribeLiveWords,
} from "@/lib/pinky/liveHear";
import type { PinkyRosterStudent } from "@/lib/pinky/names";
import {
  clearSpeculativePinkyPlan,
  planPinkyInstruction,
  prefetchPinkyPlan,
  type PinkyHistoryTurn,
} from "@/lib/pinky/planner";
import { getPinkyPrefs } from "@/lib/pinky/prefs";
import {
  invalidatePinkyRosterCache,
  loadPinkyClassRoster,
  peekPinkyClassRoster,
} from "@/lib/pinky/roster";
import {
  clearPinkyUndoState,
  executePinkySteps,
  getLastPinkyBatchPointsUndoMeta,
  getLastPinkyRegisterUndoMeta,
  planNeedsConfirmation,
  resolvePointsTargets,
  summarizePinkyPlan,
  undoLastPinkyBatchPoints,
  type PinkyRunnerBridge,
  type PinkyTeamGroup,
} from "@/lib/pinky/runner";
import { speakPinkyConfirmation, speakPinkyReply, stopPinkySpeech } from "@/lib/pinky/speech";
import {
  getPinkyUiState,
  isPinkyPlanExpired,
  patchPinkyUiState,
  registerPinkyActions,
  setPinkyUiOwner,
} from "@/lib/pinky/state";
import { notifyPinkyCommandPhase } from "@/lib/pinky/voskSpotter";

const VoiceEnrolDialogLazy = lazy(() =>
  import("@/components/voiceAward/VoiceEnrolDialog").then((m) => ({ default: m.VoiceEnrolDialog })),
);

export type VoicePhase =
  | "off"
  | "loading"
  | "listening"
  | "recording"
  | "checking"
  | "asking" // the clip is with Gemini
  | "card" // a card is open
  | "saving"
  | "paused"
  | "error";

export interface VoiceCard {
  award: PendingAward;
  /** counting: saves by itself when the cancel window ends. waiting: needs "HEC yes" or Confirm. */
  mode: "counting" | "waiting" | "saved";
  startedAt: number;
  cancelMs: number;
  classId: string;
  sessionId: string;
  /**
   * The command did not quite sound like the teacher (5 Dec 2026): the card waits, and a Confirm
   * teaches the voiceprint from this clip (listener/adapt.ts).
   */
  learn?: { embedding: number[]; score: number; seconds: number };
  /**
   * It was not sure the teacher said it (10 Dec 2026): just under the voiceprint (`learn` is set
   * too), or no voiceprint and the loudness on the clip-on could not settle it. The card waits.
   */
  unsure?: boolean;
  /** The try (in the record of tries) this card came from: its save or cancel belongs to that try, whatever was heard since. */
  tryInfo?: TryInfo;
  /** True when the database refused the save: the card stays on screen and shows "Not saved". */
  notSaved?: boolean;
  /** Device-generated row ids for idempotent retries. */
  rowIds?: { point: string; skill: string };
}

/** One try in the record of tries: its steps share the id (tryLog.ts). */
export interface TryInfo {
  id: string;
  trigger: ClipTrigger | null;
  classId: string | null;
  sessionId: string | null;
}

/** A beat of the listening record: how often, while it listens, voice points notes what it heard (counts only). */
export const LISTEN_BEAT_MS = 15 * 60_000;

/** The line on a card from a command that did not quite sound like the teacher. */
export const UNSURE_VOICE_REASON = `That did not quite sound like you, so I am waiting. Tap Confirm (or say ${PINKY_CONFIG.wakePhrase}, yes) and I will learn your voice.`;
/** ... and from one where nothing could tell who spoke (no voiceprint; not loud on a clip-on mic). */
export const UNSURE_OPEN_REASON = "I could not tell it was you, so I am waiting. Tap Confirm. With your clip-on mic, or after the voice set-up, this saves by itself.";

export interface VoiceCommandEntry {
  id: number;
  at: number;
  kind: "saved" | "undone" | "cancelled" | "ignored" | "error";
  text: string;
}

export interface VoiceClassOption {
  id: string;
  name: string;
  /** A lesson of this class is running now. */
  running: boolean;
}

export type VoiceProfileState = "unknown" | "checking" | "missing" | "ready" | "outdated";

/** What the header pill shows. */
export interface VoicePill {
  state: PillState;
  /** A word or two beside the dot (wide screens), or a fresh notice for about 5 s. */
  label: string;
  /** The full sentence: the pill's label for a screen reader and its tooltip. */
  detail: string;
  /** The dot's colour: listening, hearing you, waiting, a problem. */
  tone: "on" | "hot" | "quiet" | "bad";
}

interface VoiceAwardValue {
  /** Teacher or admin: the feature exists for this person. */
  allowed: boolean;
  /** Listening is switched on for this person on this device and a voiceprint exists (as `pref`). */
  enabled: boolean;
  phase: VoicePhase;
  statusLine: string;
  /** The last sentence the assistant said, or null. */
  notice: string | null;
  /** Whether the last notice is an error or ordinary info. */
  noticeKind: "info" | "error" | null;
  /** Today's next upcoming lesson when no lesson is open for points yet, or null. */
  nextLesson: { className: string; startAt: string; opensAt: string } | null;
  /** The class of the lesson a command would be for now, or null. */
  classId: string | null;
  /** Several lessons running: the person picks the class (kept for that lesson only). */
  setClassId(id: string | null): void;
  /** The classes whose lessons are running now. */
  classes: VoiceClassOption[];
  /** More than one lesson is running: a command waits until the class is picked. */
  needsClassPick: boolean;
  session: ActiveSession | null;
  profileState: VoiceProfileState;
  card: VoiceCard | null;
  commands: VoiceCommandEntry[];
  /** Same as setPref (kept for older callers). */
  setEnabled(on: boolean): Promise<void>;
  confirm(): void;
  cancel(): void;
  undo(): void;
  /** Reads the voiceprint again (after enrolling or deleting it). */
  refreshProfile(): Promise<void>;
  /** Older callers: stand the listener aside while the microphone is used elsewhere (a claim). */
  setEnrolling(on: boolean): void;
  /** Asks the classroom tools panel to open on this tool. */
  openTool(): void;
  /* --------------------------------------------------- always on (1 Dec 2026) */
  pill: VoicePill;
  /** Listening is switched on for this person on this device (and a voiceprint exists). */
  pref: boolean;
  setPref(on: boolean): void;
  /** Start (or restart) listening: call it from a tap. */
  start(): void;
  /** Opens the voice set-up dialog (owned here, so a closing menu cannot unmount it). */
  openSetup(): void;
  /** Deletes the voiceprint from this device. */
  forgetVoice(): Promise<boolean>;
  /** A header pill is on screen, so the floating one stays away. Returns the unregister. */
  registerPill(): () => void;
  /* ------------------------------------------- no set-up, talk key (10 Dec 2026) */
  /** The Talk button: a command starts now, with no wake word (the same as the talk key). */
  talk(): void;
  /** Cancels an active Talk recording and returns immediately to listening. */
  cancelTalk(): void;
  /** Finishes an active recording immediately if speech was captured, or cancels cleanly if silent. */
  finishTalk(): void;
  /** True while the Talk button or talk key is being held down (push-to-talk). */
  holdingTalk: boolean;
  /** Starts push-to-talk when pressing down on the Talk button. */
  beginHoldTalk(): void;
  /** Ends push-to-talk when releasing the Talk button. */
  endHoldTalk(): boolean;
  /** KeyboardEvent.code of the talk key on this device, or "" when there is none. */
  talkKey: string;
  /** null: back to F9. "": no talk key. */
  setTalkKey(code: string | null): void;
  /** Where the talk key works on this device (11 Dec 2026): this page only, or any window of the laptop. */
  talkReach: TalkKeyReach;
  /** The card is picking a new talk key: the laptop's app gives the old one back meanwhile, so it can be pressed. */
  setPickingTalkKey(on: boolean): void;
  /** How the wake word is heard now: phrase (any voice), samples (the old way), key (only the talk key), or null (not listening). */
  listenMode: "phrase" | "samples" | "key" | null;
  /** Listening with another microphone than the teacher's own: both names. Null while it is the right one. */
  wrongMic: WrongMic | null;
  /* ------------------------------ points that wait for the register (11 Dec 2026) */
  /** Points said for a child the register has as Absent or Excused: kept on this device, given when the register has the child in the lesson. */
  waiting: WaitingAward[];
  /** The teacher drops waiting points. */
  dropWaiting(id: string): void;
}

const noop = () => {};
const HIDDEN_PILL: VoicePill = { state: "hidden", label: "", detail: "", tone: "quiet" };
const Ctx = createContext<VoiceAwardValue>({
  allowed: false,
  enabled: false,
  phase: "off",
  statusLine: "",
  notice: null,
  noticeKind: null,
  nextLesson: null,
  classId: null,
  setClassId: noop,
  classes: [],
  needsClassPick: false,
  session: null,
  profileState: "unknown",
  card: null,
  commands: [],
  setEnabled: async () => {},
  confirm: noop,
  cancel: noop,
  undo: noop,
  refreshProfile: async () => {},
  setEnrolling: noop,
  openTool: noop,
  pill: HIDDEN_PILL,
  pref: false,
  setPref: noop,
  start: noop,
  openSetup: noop,
  forgetVoice: async () => false,
  registerPill: () => noop,
  talk: noop,
  cancelTalk: noop,
  finishTalk: noop,
  holdingTalk: false,
  beginHoldTalk: noop,
  endHoldTalk: () => false,
  talkKey: "",
  setTalkKey: noop,
  talkReach: "page",
  setPickingTalkKey: noop,
  listenMode: null,
  wrongMic: null,
  waiting: [],
  dropWaiting: noop,
});

export function useVoiceAward(): VoiceAwardValue {
  return useContext(Ctx);
}

/* ------------------------------------------------ mic level: its own store */
// About 15 updates a second must not re-render every consumer of the context.
let levelValue = 0;
const levelSubs = new Set<() => void>();
const setLevel = (v: number) => {
  levelValue = v;
  levelSubs.forEach((f) => f());
};
const subscribeLevel = (f: () => void) => {
  levelSubs.add(f);
  return () => {
    levelSubs.delete(f);
  };
};
/** The mic level 0..1 while listening. */
export function useVoiceLevel(): number {
  return useSyncExternalStore(subscribeLevel, () => levelValue, () => 0);
}

/** The event the provider sends and ClassroomToolsLauncher listens for. */
export const OPEN_VOICE_TOOL_EVENT = "hec-open-voice-award-tool";

const ALREADY_SAVED = `Already saved — say '${PINKY_CONFIG.wakePhrase}, undo' to remove it.`;
export const NO_LESSON_SENTENCE = "No lesson of today is open for points yet (they open 10 minutes before the start), so I did nothing.";
/** Hold duration (ms) above which pressing Talk or the talk key acts as walkie-talkie hold-to-talk. */
export const HOLD_TALK_MIN_MS = 400;
const NOTICE_MS = 5000;
/** How long a question like "Who?" waits for its answer. */
const REPLY_FRESH_MS = 90_000;
const SAVED_KEY = (uid: string) => `hec-voice-award-saved:${uid}`;
const QUERY_KEYS_AFTER_SAVE = [
  "monthly-leader",
  "student-points",
  "point-history",
  "point-breakdown",
  "available-months",
  "live-assessment-students",
  "leaderboard",
  "teacher-homeworks",
  "teacher-assignments",
  "class-homeworks",
  "session-students",
  "attendance-proof",
  "attendance-tool-counts",
];
/** Pages that use the microphone for themselves: voice points stands aside there (no edit to those pages). */
const ROUTE_CLAIMS: { prefix: string; owner: string }[] = [
  { prefix: "/teacher/recorder/phone", owner: "phone-mic" },
  { prefix: "/teacher/highlights", owner: "highlights" },
];

async function importListener(): Promise<ListenerModule> {
  return (await import("@/lib/voiceAward/listener")) as unknown as ListenerModule;
}

export interface WrongMic {
  used: string;
  wanted: string;
}

/** A microphone's name as a person knows it: without Windows' prefix and the USB id. */
const micName = (label: string): string =>
  label.replace(/^(?:default|communications) - /i, "").replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").trim();

/** The deviceId of the microphone the voiceprint was recorded with, when it is still plugged in. */
async function deviceIdForLabel(label: string | null): Promise<string | undefined> {
  if (!label || !navigator.mediaDevices?.enumerateDevices) return undefined;
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    return findMicByLabel(devs, label)?.deviceId;
  } catch {
    return undefined;
  }
}

/**
 * Is this microphone the teacher's clip-on (owner, 7 Dec 2026: "listen through the lapel mic")?
 * The class recorder's saved teacher microphone on this laptop says so first (the GCK lapel's
 * name says nothing), its room microphone says no, else the name decides.
 */
function isClipOnFor(userId: string | null) {
  return (label: string | null): boolean => {
    if (!label) return false;
    const rec = userId ? loadRecorderMics(userId) : null;
    if (rec && !rec.teacherOnPhone && sameMicLabel(label, rec.teacher?.label)) return true;
    if (rec && sameMicLabel(label, rec.room?.label)) return false;
    return looksLikeClipOn(label);
  };
}

/**
 * The microphone voice points should open: the one the voiceprint was made with, else (no voiceprint,
 * 10 Dec 2026) the class recorder's teacher microphone on this laptop, else whatever the browser gives.
 */
function preferredMicLabel(userId: string | null, profile: VoiceprintProfile | null): string | null {
  if (profile?.micLabel) return profile.micLabel;
  const rec = userId ? loadRecorderMics(userId) : null;
  return rec && !rec.teacherOnPhone && rec.teacher?.label ? rec.teacher.label : null;
}

/** The reason a start failed, in the state machine's words. */
function failWhy(e: unknown): FailWhy {
  const why = (e as { why?: string } | null)?.why;
  if (
    why === "denied" ||
    why === "missing" ||
    why === "busy" ||
    why === "timeout" ||
    why === "gesture" ||
    why === "aborted" ||
    why === "unsupported"
  ) {
    return why;
  }
  if ((e as { name?: string } | null)?.name === "AbortError") return "aborted";
  return "engine";
}

function sameState(a: AlwaysOnState, b: AlwaysOnState): boolean {
  const keys = Object.keys(a) as (keyof AlwaysOnState)[];
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
}

type Notice = { text: string; kind: "info" | "error"; at: number };
type Resolved = LessonPick | { kind: "unknown" };

const SUB_LABEL: Partial<Record<VoicePhase, string>> = {
  recording: "Listening to you",
  checking: "Checking…",
  asking: "Thinking…",
  card: "Awaiting you",
  saving: "Saving…",
};

export function VoiceAwardProvider({ children }: { children: ReactNode }) {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const timerCtx = useTimer();
  const noiseCtx = useNoiseMeter();
  const userId = user?.id ?? null;
  const userIdRef = useRef<string | null>(userId);
  userIdRef.current = userId;
  const allowed = !!userId && (role === "teacher" || role === "admin");
  const pathname = location.pathname || "";

  /* --------------------------------------------- the always-on state machine */
  const aoRef = useRef<AlwaysOnState>(initialAlwaysOn());
  const [ao, setAo] = useState<AlwaysOnState>(aoRef.current);
  const dispatch = useCallback((e: AlwaysOnEvent): AlwaysOnState => {
    const prev = aoRef.current;
    const next = reduceAlwaysOn(prev, e);
    if (sameState(prev, next)) return prev;
    aoRef.current = next;
    setAo(next);
    return next;
  }, []);

  const [listenerState, setListenerState] = useState<ListenerState>("loading");
  const listenerStateRef = useRef<ListenerState>("loading");
  listenerStateRef.current = listenerState;
  const [listenerDetail, setListenerDetail] = useState<string | null>(null);
  const [busy, setBusy] = useState<"asking" | "saving" | null>(null);
  const [card, setCard] = useState<VoiceCard | null>(null);
  const [confirmations, setConfirmations] = useState<ConfirmLineItem[]>([]);
  const confirmationsRef = useRef<ConfirmLineItem[]>([]);
  confirmationsRef.current = confirmations;
  const confirmTimersRef = useRef<Map<string, number>>(new Map());
  const confirmFocusedRef = useRef<Set<string>>(new Set());
  const confirmSeqRef = useRef(0);
  const saveQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [notice, setNoticeState] = useState<Notice | null>(null);
  const [noticeFresh, setNoticeFresh] = useState(false);
  const [commands, setCommands] = useState<VoiceCommandEntry[]>([]);
  const [chosenSession, setChosenSession] = useState<string | null>(null);
  /** When the class was picked: a pick ends when a later lesson comes up (lessonNow.pickIsStale, 12 Dec 2026). */
  const [chosenAt, setChosenAt] = useState(0);
  const [profile, setProfile] = useState<VoiceProfileBox>({ state: "unknown", profile: null });
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupMounted, setSetupMounted] = useState(false);
  const [headerPills, setHeaderPills] = useState(0);
  const [tick, setTick] = useState(() => Date.now());
  const [teachVersion, setTeachVersion] = useState(0);
  const [talkKey, setTalkKeyState] = useState<string>(() => readTalkKey(userId));
  const [wrongMic, setWrongMic] = useState<WrongMic | null>(null);
  /** Kept on screen until the right microphone is back (1 Jan 2027: the old line was gone after 5 s). */
  const noteMic = useCallback((used: string | null, wanted: string | null) => {
    setWrongMic(used && wanted && !sameMicLabel(used, wanted) ? { used: micName(used), wanted: micName(wanted) } : null);
  }, []);
  const [listenMode, setListenMode] = useState<"phrase" | "samples" | "key" | null>(null);
  const [holdingTalk, setHoldingTalk] = useState(false);

  // Refs the listener callbacks read, so they never see a stale card or lesson.
  const cardRef = useRef<VoiceCard | null>(null);
  const busyRef = useRef<"asking" | "saving" | null>(null);
  const savingRef = useRef(false);
  /** The card being saved now, and the ones confirmed meanwhile, in the order they were confirmed (2 Jan 2027). */
  const turns = useRef(new SaveTurns<VoiceCard>()).current;
  const nextSaveRef = useRef<() => void>(() => {});
  const savedRef = useRef<SavedAward[]>([]);
  const timerRef = useRef<number | null>(null);
  const cmdId = useRef(0);
  const profileRef = useRef<VoiceProfileBox>(profile);
  const chosenRef = useRef<string | null>(null);
  const chosenAtRef = useRef(0);
  const handleRef = useRef<ListenerHandle | null>(null);
  const startToken = useRef(0);
  const startBusy = useRef(false);
  const startAbort = useRef<AbortController | null>(null);
  const recovering = useRef(false);
  const teachCache = useRef<Map<string, boolean>>(new Map());
  const lessonsRef = useRef<{ rows: LessonRow[] | null; failed: boolean }>({ rows: null, failed: false });
  const refetchLessons = useRef<() => Promise<LessonRow[] | null>>(async () => null);
  const enrolRelease = useRef<(() => void) | null>(null);
  /** Back to the voiceprint's microphone when it is plugged in again (set below). */
  const takeBackRef = useRef<() => Promise<void>>(async () => {});
  /** Takes the one-listener lock from another window of this person (set by the lock effect). */
  const stealRef = useRef<(() => void) | null>(null);
  /** The record of every try (tryLog.ts), and the try the steps now belong to. */
  const tryLogRef = useRef<TryLog | null>(null);
  const tryRef = useRef<TryInfo>({ id: newTryId(), trigger: null, classId: null, sessionId: null });
  /** Is a lesson running now? Every try says so in the record, so the class figures count only tries made in lessons. */
  const lessonRunningRef = useRef<() => boolean>(() => false);
  /** The listening record: the listener of this stretch, when it was last noted and what it had heard by then. */
  const beatRef = useRef<{ h: ListenerHandle; at: number; speechS: number; hits: number; hitsUnused: number; dropped: number } | null>(null);
  cardRef.current = card;
  profileRef.current = profile;
  chosenRef.current = chosenSession;
  chosenAtRef.current = chosenAt;

  // "asking" is a request with the listening service; saving has its own flag so
  // a clip or a finished request can never clear it.
  const setAsking = useCallback((on: boolean) => {
    busyRef.current = on ? "asking" : null;
    setBusy(savingRef.current ? "saving" : busyRef.current);
  }, []);
  const setSavingFlag = useCallback((on: boolean) => {
    savingRef.current = on;
    setBusy(on ? "saving" : busyRef.current);
    // A card confirmed while that was being saved goes next.
    if (!on) window.setTimeout(() => nextSaveRef.current(), 0);
  }, []);

  /**
   * One step of a try, for the record (numbers and the sentence on screen, never sound). `of`: the try
   * it belongs to. Without it, the try in hand (the last one heard), which is right only for what
   * happens before anything is awaited: an answer or a save that comes seconds later names its own try
   * (11 Dec 2026: a command said during the 3-second countdown of the one before took its "saved").
   */
  const track = useCallback((step: TryStep, detail: Record<string, unknown> = {}, of?: TryInfo) => {
    const t = of ?? tryRef.current;
    tryLogRef.current?.add({ tryId: t.id, step, trigger: t.trigger, classId: t.classId, sessionId: t.sessionId, detail });
  }, []);

  const log = useCallback((kind: VoiceCommandEntry["kind"], text: string, of?: TryInfo, more?: Record<string, unknown>) => {
    setCommands((prev) => [{ id: ++cmdId.current, at: Date.now(), kind, text }, ...prev].slice(0, 6));
    track(kind, { text, ...(more ?? {}) }, of);
  }, [track]);

  // The record is written as this person, in small batches; what waits is sent when the page is hidden.
  useEffect(() => {
    if (!allowed || !userId) return;
    const tl = new TryLog({
      send: async (rows: TryRow[]) => {
        // voice_point_tries is newer than the generated types.
        const { error } = await (supabase as any).from("voice_point_tries").insert(rows.map((r) => ({ ...r, user_id: userId })));
        return !error;
      },
    });
    tryLogRef.current = tl;
    const hidden = () => {
      if (document.visibilityState === "hidden") void tl.flush();
    };
    const leaving = () => void tl.flush();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
      tl.stop();
      if (tryLogRef.current === tl) tryLogRef.current = null;
    };
  }, [allowed, userId]);
  useEffect(() => {
    setTalkKeyState(readTalkKey(userId));
  }, [userId]);

  const clearAllConfirmations = useCallback(() => {
    confirmTimersRef.current.forEach((t) => window.clearTimeout(t));
    confirmTimersRef.current.clear();
    confirmFocusedRef.current.clear();
    setConfirmations([]);
  }, []);

  const dismissConfirmation = useCallback((id: string) => {
    const t = confirmTimersRef.current.get(id);
    if (t !== undefined) {
      window.clearTimeout(t);
      confirmTimersRef.current.delete(id);
    }
    confirmFocusedRef.current.delete(id);
    setConfirmations((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleConfirmDismiss = useCallback(
    (id: string, ms = CONFIRM_LINE_MS) => {
      const prevTimer = confirmTimersRef.current.get(id);
      if (prevTimer !== undefined) window.clearTimeout(prevTimer);
      const timer = window.setTimeout(() => {
        if (confirmFocusedRef.current.has(id)) return;
        dismissConfirmation(id);
      }, ms);
      confirmTimersRef.current.set(id, timer);
    },
    [dismissConfirmation],
  );

  const onConfirmFocusChange = useCallback(
    (id: string, focused: boolean) => {
      if (focused) {
        confirmFocusedRef.current.add(id);
        const t = confirmTimersRef.current.get(id);
        if (t !== undefined) {
          window.clearTimeout(t);
          confirmTimersRef.current.delete(id);
        }
      } else {
        confirmFocusedRef.current.delete(id);
        if (confirmationsRef.current.some((c) => c.id === id)) {
          scheduleConfirmDismiss(id, CONFIRM_LINE_MS);
        }
      }
    },
    [scheduleConfirmDismiss],
  );

  const showConfirmedAward = useCallback(
    (opts: { text: string; lang: ConfirmLang; undo: () => Promise<boolean | void> }) => {
      const id = `vc-${++confirmSeqRef.current}`;
      const onceUndo = makeOnceUndo(opts.undo);
      const item: ConfirmLineItem = {
        id,
        text: opts.text,
        lang: opts.lang,
        createdAt: Date.now(),
        onUndo: onceUndo,
      };
      setConfirmations((prev) => [...prev, item]);
      scheduleConfirmDismiss(id, CONFIRM_LINE_MS);
      speakPinkyConfirmation(opts.text, { lang: opts.lang });
    },
    [scheduleConfirmDismiss],
  );

  const handleConfirmLineUndo = useCallback(
    (id: string) => {
      const item = confirmationsRef.current.find((c) => c.id === id);
      if (!item) return;
      void Promise.resolve(item.onUndo())
        .then((did) => {
          if (did !== false) dismissConfirmation(id);
        })
        .catch(() => undefined);
    },
    [dismissConfirmation],
  );

  const enqueueSaveWrite = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = saveQueueRef.current.then(fn, fn);
    saveQueueRef.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }, []);
  /** Says something: on the pill for about 5 s, to a screen reader, and as a toast when it went wrong. */
  const say = useCallback((text: string | null, kind: "info" | "error" = "info") => {
    if (!text) {
      setNoticeState(null);
      setNoticeFresh(false);
      return;
    }
    setNoticeState({ text, kind, at: Date.now() });
    setNoticeFresh(true);
    if (kind === "error") {
      try {
        toast.error(text, { id: "hec-voice-error" });
      } catch {
        /* no toaster mounted */
      }
    }
  }, []);
  useEffect(() => {
    if (!noticeFresh) return;
    const t = window.setTimeout(() => setNoticeFresh(false), NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [noticeFresh, notice]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const closeCard = useCallback(() => {
    clearTimer();
    cardRef.current = null;
    setCard(null);
  }, [clearTimer]);

  /* ------------------------------------------- who, what device, which page */
  useEffect(() => {
    dispatch({ type: "USER_CHANGED", allowed });
    if (!allowed || !userId) return;
    dispatch({ type: "SUPPORT", problem: voiceSupportProblem() });
    const stored = readVoicePref(userId);
    dispatch({ type: "PREF", on: stored !== "off", chosen: stored === "on" });
    // Chrome lets sound start after any earlier tap in this page (the sign-in click, say).
    if (pageWasActivated()) dispatch({ type: "GESTURE" });
  }, [allowed, userId, dispatch]);

  useEffect(() => {
    const never = pathname.startsWith("/board-window/") || isNativeApp();
    dispatch({ type: "ROUTE", mode: never ? "never" : "listen" });
    const hit = ROUTE_CLAIMS.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"));
    if (!hit || !allowed) return;
    return claimMic(hit.owner, { exclusive: true });
  }, [pathname, allowed, dispatch]);

  useEffect(() => {
    const sync = () => dispatch({ type: "CLAIM", owner: exclusiveClaimOwner() });
    sync();
    return subscribeMicClaims(sync);
  }, [dispatch]);

  useEffect(() => {
    if (!allowed) return;
    return watchMicPermission((p) => dispatch({ type: "PERMISSION", state: p }));
  }, [allowed, dispatch]);

  // The page's AudioContext: report its state changes (iPhone "interrupted", a suspend).
  const watchedCtx = useRef<AudioContext | null>(null);
  const watchContext = useCallback(
    (ctx: AudioContext | null) => {
      if (!ctx || watchedCtx.current === ctx) return;
      watchedCtx.current = ctx;
      ctx.addEventListener("statechange", () => {
        if (voiceAudioContext() === ctx) dispatch({ type: "CTX", state: ctx.state });
      });
    },
    [dispatch],
  );

  /** Inside a tap: make the page's sound context and ask it to run (nothing awaited before it). */
  const unlockAudio = useCallback(() => {
    const ctx = ensureVoiceContext();
    watchContext(ctx);
    return ctx;
  }, [watchContext]);

  // Any tap, click or key press (capture phase): sound may start now.
  useEffect(() => {
    if (!allowed) return;
    const onGesture = () => {
      const cur = aoRef.current;
      const may =
        cur.allowed && cur.pref && cur.route === "listen" && !cur.support && (mayListen(cur) || cur.profile === "unknown");
      if (may) unlockAudio();
      dispatch({ type: "GESTURE" });
      // An iPhone shows one tab at a time, so the tab being tapped is the one that can listen: it takes
      // voice points over from a tab in the background. (A random tap still never brings up the
      // microphone question: with the permission reading "prompt" it then waits for a tap on the pill.)
      if (may && cur.lock === "busy" && !cur.claim && isIOS()) stealRef.current?.();
    };
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener("pointerup", onGesture, opts);
    window.addEventListener("click", onGesture, opts);
    window.addEventListener("keydown", onGesture, opts);
    return () => {
      window.removeEventListener("pointerup", onGesture, opts);
      window.removeEventListener("click", onGesture, opts);
      window.removeEventListener("keydown", onGesture, opts);
    };
  }, [allowed, dispatch, unlockAudio]);

  // The page coming and going (iPhone: a locked screen, another app), focus, microphones plugged in.
  useEffect(() => {
    if (!allowed) return;
    const vis = () => dispatch({ type: document.visibilityState === "visible" ? "VISIBLE" : "HIDDEN" });
    const shown = () => dispatch({ type: "VISIBLE" });
    const focus = () => dispatch({ type: "FOCUS" });
    const devices = () => {
      dispatch({ type: "DEVICE_CHANGE" });
      // The voiceprint's microphone may be back: listen with it again (see takeBackMic).
      void takeBackRef.current();
    };
    vis();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pageshow", shown);
    window.addEventListener("focus", focus);
    try {
      navigator.mediaDevices?.addEventListener?.("devicechange", devices);
    } catch {
      /* older browsers */
    }
    return () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("pageshow", shown);
      window.removeEventListener("focus", focus);
      try {
        navigator.mediaDevices?.removeEventListener?.("devicechange", devices);
      } catch {
        /* older browsers */
      }
    };
  }, [allowed, dispatch]);

  /* ------------------------------------------------------------ voiceprint */
  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    setProfile((p) => (p.state === "ready" ? p : { ...p, state: "checking" }));
    let box: VoiceProfileBox;
    try {
      const r = await loadProfileStatus(userId);
      box = { state: r.status, profile: r.profile };
    } catch {
      box = { state: "missing", profile: null };
    }
    profileRef.current = box;
    setProfile(box);
    dispatch({ type: "PROFILE", status: box.state === "ready" || box.state === "outdated" ? box.state : "missing" });
  }, [userId, dispatch]);

  /* ---------------------------------------------------------------- saved */
  useEffect(() => {
    // Another person signed in (or out): nothing of the last one may remain, including Pinky answers, pending plans, rosters, or undo stacks.
    savedRef.current = [];
    turns.clear();
    const none: VoiceProfileBox = { state: "unknown", profile: null };
    profileRef.current = none;
    setProfile(none);
    setChosenSession(null);
    setCommands([]);
    setNoticeState(null);
    setNoticeFresh(false);
    teachCache.current = new Map();
    lessonsRef.current = { rows: null, failed: false };
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    cardRef.current = null;
    setCard(null);
    clearAllConfirmations();
    setPinkyUiOwner(userId);
    invalidatePinkyRosterCache(true);
    clearSpeculativePinkyPlan();
    clearPinkyUndoState(userId);
    pinkyRosterRef.current = [];
    pinkyTeamsRef.current = [];
    pinkyPickedRef.current = null;
    pinkyHistoryRef.current = [];
    pinkyReplyToRef.current = null;
    pinkyTimerEndQueueRef.current = [];
    setActiveLiveRoster([]);
    stopPinkySpeech();
    if (!userId) return;
    try {
      const raw = sessionStorage.getItem(SAVED_KEY(userId));
      if (raw) savedRef.current = JSON.parse(raw) as SavedAward[];
    } catch {
      /* in-memory only */
    }
  }, [userId]);

  useEffect(() => {
    if (allowed) void refreshProfile();
  }, [allowed, refreshProfile]);

  // Another window of this person switched voice points off (or on), or made or deleted the voiceprint:
  // this window follows, so the one that is listening stops, or opens again with the new voiceprint.
  useEffect(() => {
    if (!allowed || !userId) return;
    return watchVoiceSettings(userId, {
      pref: (v) => {
        const on = v !== "off";
        dispatch({ type: "PREF", on, chosen: v === "on" });
        if (!on && cardRef.current && cardRef.current.mode !== "saved" && !savingRef.current) {
          log("cancelled", cardTitle(cardRef.current.award), cardRef.current.tryInfo);
          closeCard();
        }
      },
      profile: () => void refreshProfile(),
    });
  }, [allowed, userId, dispatch, closeCard, log, refreshProfile]);

  const rememberSaved = useCallback(() => {
    if (!userId) return;
    savedRef.current = savedRef.current.slice(-30);
    try {
      sessionStorage.setItem(SAVED_KEY(userId), JSON.stringify(savedRef.current));
    } catch {
      /* ignore */
    }
  }, [userId]);

  const invalidate = useCallback(
    (cid: string) => {
      queryClient.invalidateQueries({ queryKey: ["class-board", cid] });
      QUERY_KEYS_AFTER_SAVE.forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
    },
    [queryClient],
  );

  /* ------------------------------------------------------ the lessons today */
  const voiceOn = wantsLock(ao);
  useEffect(() => {
    if (!voiceOn) return;
    setTick(Date.now());
    const t = window.setInterval(() => setTick(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [voiceOn]);
  const today = hanoiNow(tick).date;

  // ONE query: today's lessons (Hanoi date), refreshed every two minutes. Which of them a command
  // is for is worked out from these with the clock at the moment the command is heard.
  const lessonsQ = useQuery({
    queryKey: ["voice-award-lessons-today", userId, today],
    enabled: allowed && voiceOn,
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async (): Promise<LessonRow[]> => {
      const { data, error } = await supabase
        .from("sessions")
        .select("id, class_id, date, start_time, end_time, status, classes(name)")
        .eq("date", today)
        .neq("status", "Canceled");
      if (error) throw error;
      return ((data ?? []) as unknown as Array<Record<string, unknown>>).map((r) => {
        const c = r.classes as { name?: string } | Array<{ name?: string }> | null;
        const name = Array.isArray(c) ? c[0]?.name : c?.name;
        return {
          id: String(r.id),
          class_id: String(r.class_id),
          date: String(r.date),
          start_time: String(r.start_time ?? ""),
          end_time: String(r.end_time ?? ""),
          status: (r.status as string | null) ?? null,
          className: name ?? null,
        };
      });
    },
  });
  lessonsRef.current = { rows: lessonsQ.data ?? null, failed: lessonsQ.isError };
  const refetch = lessonsQ.refetch;
  refetchLessons.current = async () => {
    try {
      const r = await refetch();
      return r.data ?? null;
    } catch {
      return null;
    }
  };

  /** A teacher: does this class count as theirs (default teacher, substitute, slot teacher)? Cached; null: could not check. */
  const teaches = useCallback(
    async (classId: string): Promise<boolean | null> => {
      if (role === "admin") return true;
      if (!userId) return false;
      const key = `${userId}:${classId}`;
      const known = teachCache.current.get(key);
      if (known !== undefined) return known;
      try {
        const r = await supabase.rpc("is_teacher_of_class", { user_id: userId, class_id: classId });
        if (r.error) return null; // could not check: not the same as "no" (2 Jan 2027)
        const yes = r.data === true;
        teachCache.current.set(key, yes);
        setTeachVersion((v) => v + 1);
        return yes;
      } catch {
        return null;
      }
    },
    [role, userId],
  );

  /** The lessons that are this person's, with what is known now (no network). */
  const mineNow = useCallback(
    (rows: LessonRow[]): LessonRow[] => {
      if (role === "admin") return rows;
      return rows.filter((r) => teachCache.current.get(`${userId}:${r.class_id}`) === true);
    },
    [role, userId],
  );

  // Check the classes of today's lessons (a teacher: 1-3 calls a day) so the cache is warm before class opens.
  useEffect(() => {
    if (!allowed || role === "admin" || !lessonsQ.data) return;
    for (const r of lessonsQ.data) if (!teachCache.current.has(`${userId}:${r.class_id}`)) void teaches(r.class_id);
  }, [allowed, role, userId, lessonsQ.data, tick, teaches]);

  const displayPick: LessonPick = useMemo(() => {
    const rows = lessonsQ.data;
    if (!rows) return { kind: "none" };
    void teachVersion; // the teacher cache changed
    return pickLesson(mineNow(rows), hanoiNow(tick), chosenSession, chosenAt);
  }, [lessonsQ.data, tick, chosenSession, chosenAt, mineNow, teachVersion]);

  /** At the moment a command is heard: the lesson it is for, by the server's rule. */
  const resolveLesson = useCallback(async (): Promise<Resolved> => {
    let rows = lessonsRef.current.rows;
    if (!rows) rows = await refetchLessons.current(); // not loaded yet: we cannot know there is no lesson
    if (!rows) return { kind: "unknown" };
    const now = hanoiNow();
    const open = lessonsOpenForPoints(rows, now);
    if (!open.length) return { kind: "none" };
    if (role !== "admin") {
      const ask = async (r: LessonRow) => (await teaches(r.class_id)) ?? teaches(r.class_id); // once more after a failed read
      // One class that could not be checked may be the one running now: never guess beside it.
      if ((await Promise.all(open.map(ask))).includes(null)) return { kind: "unknown" };
    }
    return pickLesson(mineNow(rows), now, chosenRef.current, chosenAtRef.current);
  }, [role, teaches, mineNow]);

  /** The same from what is cached, without waiting (an answer coming back, an undo tap). */
  const lessonNowSync = useCallback((): LessonPick => {
    const rows = lessonsRef.current.rows;
    if (!rows) return { kind: "none" };
    return pickLesson(mineNow(rows), hanoiNow(), chosenRef.current, chosenAtRef.current);
  }, [mineNow]);

  /** A lesson of this person's is running at this moment (an admin: any lesson), not merely open for points after class. */
  const lessonRunning = useCallback((): boolean => {
    const rows = lessonsRef.current.rows;
    return !!rows && lessonsInWindow(mineNow(rows), hanoiNow()).length > 0;
  }, [mineNow]);
  lessonRunningRef.current = lessonRunning;

  const classes: VoiceClassOption[] = useMemo(() => {
    if (displayPick.kind === "none") return [];
    const list = displayPick.kind === "one" ? [displayPick.lesson] : displayPick.lessons;
    // Every lesson in its window is offered, whether the pick was the person's or made for them
    // (two lessons back to back), so it can always be changed.
    const all = lessonsQ.data ? [...list, ...lessonsOpenForPoints(mineNow(lessonsQ.data), hanoiNow(tick))] : list;
    const running = new Set(lessonsQ.data ? lessonsInWindow(lessonsQ.data, hanoiNow(tick)).map((r) => r.id) : []);
    const seen = new Set<string>();
    const out: VoiceClassOption[] = [];
    for (const l of all) {
      if (seen.has(l.class_id)) continue;
      seen.add(l.class_id);
      out.push({ id: l.class_id, name: l.className || "Class", running: running.has(l.id) });
    }
    return out;
  }, [displayPick, lessonsQ.data, mineNow, tick]);

  const currentLesson = displayPick.kind === "one" ? displayPick.lesson : null;
  const session: ActiveSession | null = currentLesson
    ? { id: currentLesson.id, start_time: currentLesson.start_time, end_time: currentLesson.end_time, class_id: currentLesson.class_id }
    : null;
  const classId = currentLesson?.class_id ?? null;
  const needsClassPick = displayPick.kind === "choose";
  const nextLesson = useMemo(() => {
    if (displayPick.kind !== "none" || !lessonsQ.data) return null;
    void teachVersion;
    const mine = mineNow(lessonsQ.data);
    const hit = nextLessonToday(mine.length ? mine : lessonsQ.data, hanoiNow(tick));
    return hit ? { className: hit.lesson.className || "Class", startAt: hit.startAt, opensAt: hit.opensAt } : null;
  }, [displayPick.kind, lessonsQ.data, mineNow, teachVersion, tick]);
  const nextLessonRef = useRef(nextLesson);
  nextLessonRef.current = nextLesson;

  const setClassId = useCallback(
    (id: string | null) => {
      if (!id) {
        setChosenSession(null);
        return;
      }
      // A class with two lessons today: the one running now, else the one that ended last
      // (12 Dec 2026; it used to be whichever row the server sent first).
      const hit = lessonOfClass(mineNow(lessonsRef.current.rows ?? []), hanoiNow(), id);
      setChosenSession(hit ? hit.id : null);
      setChosenAt(Date.now());
    },
    [mineNow],
  );

  // A picked lesson is forgotten once it is over (the pick is for that lesson only), and once
  // the day has moved on to another lesson of this person's (12 Dec 2026: a class picked at
  // 14:00 still took the commands of the lesson running at 17:30). pickLesson already leaves
  // such a pick out at the moment a command is heard; this takes it off the card too.
  useEffect(() => {
    if (!chosenSession || !lessonsQ.data) return;
    void teachVersion; // the teacher cache changed
    const now = hanoiNow(tick);
    const c = lessonsOpenForPoints(lessonsQ.data, now).find((r) => r.id === chosenSession);
    if (!c || pickIsStale(lessonsOpenForPoints(mineNow(lessonsQ.data), now), now, c, hanoiNow(chosenAt))) setChosenSession(null);
  }, [chosenSession, chosenAt, lessonsQ.data, tick, mineNow, teachVersion]);

  // A card's own lesson left its window while the card was open: close it (nothing was saved).
  // Another lesson becoming the one commands go to (back to back, or the person's pick) leaves it be.
  useEffect(() => {
    const c = cardRef.current;
    const rows = lessonsQ.data;
    if (!c || c.mode === "saved" || savingRef.current || !rows) return;
    if (!lessonsOpenForPoints(rows, hanoiNow(tick)).some((r) => r.id === c.sessionId)) {
      log("cancelled", cardTitle(c.award), c.tryInfo);
      closeCard();
      say("That lesson is over, so I closed the card. Nothing was saved.");
    }
  }, [card, lessonsQ.data, tick, closeCard, log, say]);

  /* ---------------------------------------------- learn from a confirmed "not quite you" */
  const learnVoice = useCallback(
    async (learn: NonNullable<VoiceCard["learn"]>, of?: TryInfo) => {
      const p = profileRef.current.profile;
      if (!p || !userId || p.userId !== userId) return;
      const next = learnFromConfirmed(p, learn);
      if (next === p) return;
      try {
        await saveProfile(next);
      } catch {
        return; // kept for this visit only would drift from the stored one: learn nothing
      }
      const box: VoiceProfileBox = { state: "ready", profile: next };
      profileRef.current = box;
      setProfile(box); // same createdAt: the listener is not restarted
      handleRef.current?.updateProfile?.(next);
      log("saved", "Learnt your voice a little better from that command", of);
    },
    [userId, log],
  );

  /* ----------------------------------------------------------------- save */
  const undoSpecificSavedRef = useRef<(found: SavedAward, of?: TryInfo) => Promise<boolean>>(async () => false);

  const saveNow = useCallback(async (c: VoiceCard) => {
    if (!userId) return;
    if (cardRef.current === c) clearTimer();
    turns.saving = c;
    setSavingFlag(true);
    const a = c.award;
    const rowIds = c.rowIds ?? { point: newRowId(), skill: newRowId() };
    c.rowIds = rowIds;
    try {
      // In class: with no answer the award is kept on this device and sent by itself (classroomOutbox.ts).
      const result = await enqueueSaveWrite(() =>
        awardPoints({
          studentIds: [a.studentId],
          classId: c.classId,
          skill: saveKey(a),
          points: a.points,
          sessionId: c.sessionId,
          notes: formatNote(a.skill, a.heard),
          allowOffline: true,
          rowIds: [rowIds],
          userId,
        }),
      );
      const transactionId: string | null = result.transactionIds[0] ?? rowIds.point;
      const savedEntry: SavedAward = {
        transactionId,
        skillRowId: writesSkillRow(a) ? rowIds.skill : null,
        txCreatedAt: null,
        studentId: a.studentId,
        studentName: a.studentName,
        points: a.points,
        skill: a.skill,
        classId: c.classId,
        sessionId: c.sessionId,
        createdBy: userId,
        savedAt: Date.now(),
        undone: false,
      };
      savedRef.current.push(savedEntry);
      rememberSaved();
      if (c.learn) void learnVoice(c.learn, c.tryInfo);
      if (cardRef.current === c) closeCard();
      invalidate(c.classId);
      log("saved", cardTitle(a), c.tryInfo);
      if (result.kept) {
        say(`Saved ${cardTitle(a)} on this device. The server is not answering; it will be sent by itself.`);
      } else {
        const lang = getPinkyPrefs().lang;
        const confirmText = formatConfirmedAward([{ names: [a.studentName], points: a.points }], lang);
        showConfirmedAward({
          text: confirmText,
          lang,
          undo: () =>
            undoSpecificSavedRef.current(savedEntry, {
              id: newTryId(),
              trigger: null,
              classId: c.classId,
              sessionId: c.sessionId,
            }),
        });
      }
    } catch {
      const lang = getPinkyPrefs().lang;
      const words = notSavedWords(lang);
      const keptCard: VoiceCard = { ...c, mode: "waiting", notSaved: true, rowIds };
      if (!cardRef.current || cardRef.current === c) {
        cardRef.current = keptCard;
        setCard(keptCard);
      }
      log("error", `Could not save ${cardTitle(a)}`, c.tryInfo);
      say(words, "error");
      speakPinkyConfirmation(words, { lang });
    } finally {
      turns.saving = null;
      setSavingFlag(false);
    }
  }, [userId, clearTimer, closeCard, enqueueSaveWrite, invalidate, log, rememberSaved, setSavingFlag, say, learnVoice, showConfirmedAward, turns]);

  /**
   * The card on screen is confirmed (its countdown ended, a tap or a "yes"). While another save runs it waits its turn:
   * it used to be dropped without a word (2 Jan 2027).
   */
  const saveCard = useCallback(async () => {
    const c = cardRef.current;
    if (!c || c.mode === "saved" || !userId) return;
    const turn = turns.confirm(c, savingRef.current);
    if (turn === "waits") clearTimer();
    if (turn === "save") await saveNow(c);
  }, [userId, clearTimer, saveNow, turns]);
  nextSaveRef.current = () => {
    const next = turns.next(savingRef.current);
    if (next) void saveNow(next);
  };

  /** Cancels the card on screen, unless it is the one being saved at this moment. */
  const cancelCard = useCallback(() => {
    const c = cardRef.current;
    if (!c || c.mode === "saved") return;
    if (!turns.cancel(c)) {
      say(ALREADY_SAVED);
      return;
    }
    log("cancelled", cardTitle(c.award), c.tryInfo);
    closeCard();
    say("Cancelled.");
  }, [closeCard, log, say, turns]);

  /* ------------------------------------- points that wait for the register */
  // Owner, 11 Dec 2026 ("Give at once, hold absent children"): a sure command for a child the register
  // has as Absent or Excused saves nothing. The points are kept on this device and given when the
  // register has the child in the lesson; waiting.ts holds the rule. They are looked at whether or not
  // voice points is listening: the register is often saved after the lesson.
  const [waiting, setWaiting] = useState<WaitingAward[]>([]);
  useEffect(() => {
    if (!allowed || !userId) {
      setWaiting([]);
      return;
    }
    setWaiting(readWaiting(userId));
    // Another window of this person (the board window) changed the list.
    const onStorage = (e: StorageEvent) => {
      if (e.key === WAITING_STORE(userId)) setWaiting(readWaiting(userId));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [allowed, userId]);

  const keepWaiting = useCallback(
    (w: WaitingAward) => {
      if (!userId) return;
      const next = addWaiting(readWaiting(userId), w);
      writeWaiting(userId, next);
      setWaiting(next);
    },
    [userId],
  );

  /** Takes one off the list (as stored now) and returns it; null when another window already took it. */
  const takeWaiting = useCallback(
    (id: string): WaitingAward | null => {
      if (!userId) return null;
      const list = readWaiting(userId);
      const w = list.find((x) => x.id === id) ?? null;
      if (!w) {
        setWaiting(list);
        return null;
      }
      const next = removeWaiting(list, id);
      writeWaiting(userId, next);
      setWaiting(next);
      return w;
    },
    [userId],
  );

  /** The try the waiting points came from: "given" and "dropped" are steps of that try. */
  const waitingTry = (w: WaitingAward): TryInfo => ({ id: w.id, trigger: (w.trigger as ClipTrigger | null) ?? null, classId: w.classId, sessionId: w.sessionId });

  const dropWaitingAs = useCallback(
    (id: string, why: "absent" | "too_old" | "tap") => {
      const w = takeWaiting(id);
      if (!w) return;
      const msg = droppedSentence(w, why);
      log("cancelled", msg, waitingTry(w), { dropped: why });
      say(msg);
    },
    [takeWaiting, log, say],
  );
  const dropWaiting = useCallback((id: string) => dropWaitingAs(id, "tap"), [dropWaitingAs]);

  /** A failed save is noted once for each of them, not at every look. */
  const waitingFailed = useRef<Set<string>>(new Set());
  /** The register has the child in the lesson: the points are saved exactly as a card saves them. */
  const giveWaiting = useCallback(
    async (id: string) => {
      if (!userId) return;
      // Off the list BEFORE the save, so two windows can never both give it.
      const taken = takeWaiting(id);
      if (!taken) return;
      // The same row ids at every try (12 Dec 2026). A save that half-failed (the skill row stored, the
      // point row not) or whose answer was lost went back on the list and was given again at the next
      // look under new ids: the child got the points twice. Now the rows are inserted "ignoring a row
      // already stored" (allowOffline, as a card saves), so sending them again changes nothing.
      const w = withRowIds(taken, newRowId);
      const of = waitingTry(w);
      try {
        const result = await awardPoints({
          studentIds: [w.studentId],
          classId: w.classId,
          skill: saveKey(w),
          points: w.points,
          sessionId: w.sessionId,
          notes: formatNote(w.skill, w.heard),
          allowOffline: true,
          rowIds: [w.rowIds],
          userId,
        });
        const transactionId: string | null = result.transactionIds[0] ?? null;
        let txCreatedAt: string | null = null;
        if (!result.kept && transactionId) try {
          const { data } = await supabase.from("point_transactions").select("id, created_at").eq("id", transactionId).limit(1);
          txCreatedAt = (data?.[0]?.created_at as string | undefined) ?? null;
        } catch {
          /* undo then uses a compensating row */
        }
        savedRef.current.push({
          transactionId,
          txCreatedAt,
          studentId: w.studentId,
          studentName: w.studentName,
          points: w.points,
          skill: w.skill,
          classId: w.classId,
          sessionId: w.sessionId,
          createdBy: userId,
          savedAt: Date.now(),
          undone: false,
        });
        rememberSaved();
        invalidate(w.classId);
        waitingFailed.current.delete(w.id);
        log("saved", cardTitle(w), of, { afterRegister: true, waitedS: Math.round((Date.now() - w.at) / 1000), ...(result.kept ? { kept: true } : {}) });
        say(result.kept ? `${givenSentence(w)} The server is not answering; it will be sent by itself.` : givenSentence(w));
      } catch (e) {
        // Back on the list with its ids: the next look tries again, and what was stored is not stored twice.
        keepWaiting(w);
        if (!waitingFailed.current.has(w.id)) {
          waitingFailed.current.add(w.id);
          const msg = e instanceof Error ? e.message : "unknown error";
          log("error", `Could not save ${cardTitle(w)} yet; it is still waiting`, of, { waiting: true, why: msg.slice(0, 200) });
        }
      }
    },
    [userId, takeWaiting, keepWaiting, rememberSaved, invalidate, log, say],
  );

  /** Reads the register for what waits and gives or drops what it settles. One window at a time. */
  const lookBusy = useRef(false);
  const lookAtRegister = useCallback(async () => {
    if (!userId || lookBusy.current) return;
    lookBusy.current = true;
    try {
      const run = async () => {
        const left = await settleWaiting({
          read: () => readWaiting(userId),
          marks: async (list) => {
            const { data, error } = await supabase
              .from("attendance")
              .select("session_id, student_id, status, marked_by, marked_at")
              .in("session_id", [...new Set(list.map((w) => w.sessionId))])
              .in("student_id", [...new Set(list.map((w) => w.studentId))]);
            if (error) return null; // the register could not be read: nothing is settled
            const marks = new Map<string, RegisterMark>();
            for (const r of data ?? []) marks.set(markKey(r.session_id, r.student_id), { status: r.status, markedBy: r.marked_by, markedAt: r.marked_at });
            return marks;
          },
          give: giveWaiting,
          drop: dropWaitingAs,
          now: () => Date.now(),
        });
        if (!left.waiting) setWaiting(readWaiting(userId));
      };
      const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
      if (locks?.request) {
        await locks.request(WAITING_STORE(userId), { ifAvailable: true }, async (lock) => {
          if (lock) await run();
        });
      } else await run();
    } catch {
      /* the next look tries again */
    } finally {
      lookBusy.current = false;
    }
  }, [userId, giveWaiting, dropWaitingAs]);
  const lookRef = useRef(lookAtRegister);
  lookRef.current = lookAtRegister;
  const anyWaiting = waiting.length > 0;
  useEffect(() => {
    if (!allowed || !userId || !anyWaiting) return;
    // A moment after the command, then every WAITING_LOOK_MS, and when the window is looked at again.
    const first = window.setTimeout(() => void lookRef.current(), 3000);
    const t = window.setInterval(() => void lookRef.current(), WAITING_LOOK_MS);
    const seen = () => {
      if (document.visibilityState === "visible") void lookRef.current();
    };
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [allowed, userId, anyWaiting]);

  /* ----------------------------------------------------------------- undo */
  const undoSpecificSaved = useCallback(
    async (found: SavedAward, of?: TryInfo): Promise<boolean> => {
      if (!userId || found.undone || found.createdBy !== userId) return false;
      found.undone = true;
      setSavingFlag(true);
      try {
        await enqueueSaveWrite(async () => undefined);
        // Looked for by its id before anything is written against it (undo.ts). No id: nothing can be found out.
        if (!found.transactionId) throw new UndoUnknown();
        const still = (await removePoints([found.transactionId], undoDeps(userId))).size > 0;
        if (writesSkillRow(found) && found.skill) {
          if (found.skillRowId) {
            await supabase.from("skill_assessments").delete().eq("id", found.skillRowId).eq("created_by", userId);
          } else {
            // Legacy saved entries without skillRowId: match by values AND made within 10 s of it.
            const txAt = found.txCreatedAt ? Date.parse(found.txCreatedAt) : NaN;
            let sid: string | undefined;
            if (Number.isFinite(txAt)) {
              const { data: rows } = await supabase
                .from("skill_assessments")
                .select("id, created_at")
                .eq("student_id", found.studentId)
                .eq("class_id", found.classId)
                .eq("session_id", found.sessionId)
                .eq("skill", found.skill)
                .eq("score", skillScoreFor(found.points))
                .eq("created_by", userId)
                .order("created_at", { ascending: false })
                .limit(5);
              sid = (rows ?? []).find((r) => r.created_at && Math.abs(Date.parse(r.created_at) - txAt) <= 10_000)?.id as string | undefined;
            }
            if (sid) await supabase.from("skill_assessments").delete().eq("id", sid);
            else log("ignored", `Left the ${found.skill} skill score in place: I could not be sure which row was the voice one`, of);
          }
        }
        let keptHere = false;
        if (still) {
          // The row is there and may not be deleted: write the opposite instead, under the same ids at every try.
          found.undoRowIds ??= { point: newRowId(), skill: newRowId() };
          rememberSaved();
          const r = await awardPoints({
            studentIds: [found.studentId],
            classId: found.classId,
            skill: "participation",
            points: -found.points,
            sessionId: found.sessionId,
            notes: formatUndoNote(found),
            allowOffline: true,
            rowIds: [found.undoRowIds],
            userId,
          });
          keptHere = !!r.kept;
        }
        rememberSaved();
        invalidate(found.classId);
        log("undone", cardTitle(found), of);
        say(keptHere ? `${undoSentence(found)} The server is not answering; it will be sent by itself.` : undoSentence(found));
        return true;
      } catch (e) {
        found.undone = false;
        const msg = e instanceof Error ? e.message : "unknown error";
        log("error", `Could not undo ${cardTitle(found)}`, of);
        say(`I could not undo ${cardTitle(found)} (${msg}).`, "error");
        if (e instanceof UndoUnknown) throw e;
        return false;
      } finally {
        setSavingFlag(false);
      }
    },
    [enqueueSaveWrite, invalidate, log, rememberSaved, say, setSavingFlag, userId],
  );
  undoSpecificSavedRef.current = undoSpecificSaved;

  const doUndo = useCallback(
    async (sessionId: string | null, of?: TryInfo) => {
      const found = lastUndoable(savedRef.current, { userId, sessionId });
      const batchMeta = getLastPinkyBatchPointsUndoMeta(userId, sessionId);
      if (savingRef.current) {
        say("Still saving. Try undo again in a moment.");
        return;
      }
      if (userId && sessionId && batchMeta && (!found || batchMeta.at >= found.savedAt)) {
        setSavingFlag(true);
        try {
          const bridgeStub: PinkyRunnerBridge = {
            userId,
            lang: getPinkyPrefs().lang,
            classId: null,
            sessionId,
            roster: [],
            teams: [],
            setTeams: () => {},
            pickedRef: null,
            setPickedRef: () => {},
            awardSingleStudent: async () => "",
            holdForRegister: () => {},
            dropWaitingById: (wid: string) => dropWaiting(wid),
            invalidateClassQueries: invalidate,
            recheckRegisterWaiting: () => lookRef.current(),
            confirmOpenCard: () => {},
            cancelOpenCard: () => {},
            undoLastAward: async () => {},
            openClassroomTools: () => {},
            navigate: () => {},
            timer: { start: () => {}, pause: () => {}, resume: () => {}, reset: () => {} },
            noiseMeter: { start: () => {}, stop: () => {} },
            scheduleWhenTimerEnds: () => {},
          };
          const undoneMsg = await undoLastPinkyBatchPoints(bridgeStub);
          if (undoneMsg) {
            log("undone", batchMeta.summary, of);
            say(undoneMsg);
            return;
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : "unknown error";
          log("error", `Could not undo ${batchMeta.summary}`, of);
          say(`I could not undo ${batchMeta.summary} (${msg}).`, "error");
          return;
        } finally {
          setSavingFlag(false);
        }
      }
      if (!found || !userId) {
        say(undoSentence(null));
        log("ignored", "Undo: nothing to undo", of);
        return;
      }
      await undoSpecificSaved(found, of).catch(() => undefined);
    },
    [dropWaiting, invalidate, log, say, setSavingFlag, undoSpecificSaved, userId],
  );

  /* ------------------------------------------------------ what was said */
  const openCard = useCallback(
    (award: PendingAward, cid: string, sid: string, learn?: VoiceCard["learn"], unsure?: boolean, tryInfo?: TryInfo) => {
      const prev = cardRef.current;
      clearTimer();
      // If a sure award card was counting down when another award arrived right behind it,
      // commit the first award into SaveTurns so both are saved and confirmed in order, none lost.
      if (prev && prev.mode === "counting" && !prev.notSaved && userId) {
        const turn = turns.confirm(prev, savingRef.current);
        if (turn === "save") void saveNow(prev);
      }
      const next: VoiceCard = {
        award,
        mode: award.sure ? "counting" : "waiting",
        startedAt: Date.now(),
        cancelMs: VOICE_AWARD_CANCEL_MS,
        classId: cid,
        sessionId: sid,
        ...(learn ? { learn } : {}),
        ...(unsure ? { unsure: true } : {}),
        ...(tryInfo ? { tryInfo } : {}),
      };
      cardRef.current = next;
      setCard(next);
      // A short cue that the card is up. Never while the teacher is being recorded: it went into the clip.
      try {
        soundManager.play("notification", { classroom: true });
      } catch {
        /* no sound */
      }
      if (award.sure) timerRef.current = window.setTimeout(() => void saveCard(), VOICE_AWARD_CANCEL_MS);
    },
    [clearTimer, saveCard, saveNow, turns, userId],
  );

  const handleResponse = useCallback(
    (res: VoiceAwardResponse, asked: { classId: string; sessionId: string; learn?: VoiceCard["learn"]; unsure?: boolean; tryInfo: TryInfo; waitedMs: number }) => {
      const mine = asked.tryInfo;
      if (!res.ok) {
        // The app is not strict, so `!res.ok` does not narrow the union by itself.
        const bad = res as Extract<VoiceAwardResponse, { ok: false }>;
        // Why the service failed, and how long the teacher waited: "slow" and "broken" need different fixes.
        track("answer", { ok: false, code: bad.code, why: bad.why, asks: bad.tries, ms: bad.ms, waitedMs: asked.waitedMs, model: bad.model }, mine);
        const msg = failureSentence(bad);
        say(msg, "error");
        log("error", msg, mine);
        return;
      }
      // The lesson is over, or the person picked another one, while Gemini was thinking: that answer
      // is about something else. The pick moving by itself (two lessons back to back) keeps it.
      // The words heard are kept only when a command was understood: a clip that was not one may be anybody's talk.
      track("answer", {
        ok: true,
        intent: res.parse.intent,
        confidence: res.parse.confidence,
        ms: res.ms,
        waitedMs: asked.waitedMs,
        named: !!res.parse.studentId,
        points: res.parse.points ?? undefined,
        reason: res.parse.reason ?? undefined,
        // Was the register saved when this was said, and is the named child marked away on it (11 Dec 2026)?
        ...(res.register ? { registerSaved: res.register.saved === true } : {}),
        ...(res.parse.waiting ? { away: res.parse.waiting.mark } : {}),
        ...(res.parse.intent !== "none" ? { heard: res.parse.heard } : { heardChars: (res.parse.heard ?? "").length }),
        // How the ask went (11 Dec 2026): the model, its thinking setting, how many asks, the answering ask's time.
        ...(res.svc ? { model: res.svc.model, level: res.svc.level, asks: res.svc.tries, askMs: res.svc.askMs, finish: res.svc.finish, thoughts: res.svc.thoughts } : {}),
      }, mine);
      const rows = lessonsRef.current.rows;
      const stillOpen = !rows || lessonsOpenForPoints(rows, hanoiNow()).some((r) => r.id === asked.sessionId);
      // The person's pick as it stands now: one the day has moved on from (lessonNow.pickIsStale) is no pick.
      const nowPick = lessonNowSync();
      const picked = nowPick.kind === "one" && nowPick.chosen ? nowPick.lesson.id : null;
      if (!stillOpen || (picked && picked !== asked.sessionId)) {
        log("ignored", "Dropped an answer: the class or lesson changed meanwhile", mine);
        return;
      }
      const c = cardRef.current && cardRef.current.mode !== "saved" ? cardRef.current : null;
      const action = decide(res.parse, c && c.mode !== "saved" ? { kind: c.mode, award: c.award } : null);
      // Not surely the teacher's voice: nothing saves or undoes by itself (a child may have said it).
      const unsure = !!asked.unsure || !!asked.learn;
      if (unsure && (action.type === "save" || action.type === "undo")) {
        const who = asked.learn ? "That did not quite sound like you" : "I could not tell it was you";
        const msg = action.type === "save" ? `${who}, so I did not confirm. Tap Confirm.` : `${who}, so I did not undo. Tap Undo last.`;
        say(msg);
        log("ignored", msg, mine);
        return;
      }
      switch (action.type) {
        case "show":
          say(null);
          if (unsure) {
            openCard({ ...action.award, sure: false, reason: asked.learn ? UNSURE_VOICE_REASON : UNSURE_OPEN_REASON }, asked.classId, asked.sessionId, asked.learn, true, mine);
          } else openCard(action.award, asked.classId, asked.sessionId, undefined, undefined, mine);
          break;
        case "wait": {
          // The child is marked Absent or Excused: never a card, never a save now (waiting.ts).
          const a = action.award;
          if (unsure || !a.sure) {
            // Nothing may be given later that the teacher never confirmed.
            const msg = notKeptSentence(a.studentName, action.mark);
            say(msg);
            log("ignored", msg, mine, { away: action.mark });
            break;
          }
          const w: WaitingAward = {
            id: mine.id,
            at: Date.now(),
            trigger: mine.trigger,
            classId: asked.classId,
            sessionId: asked.sessionId,
            studentId: a.studentId,
            studentName: a.studentName,
            points: a.points,
            skill: a.skill,
            heard: a.heard,
            mark: action.mark,
            // Its rows' ids, made now and kept with it: however often the save is tried, it is stored once.
            rowIds: { point: newRowId(), skill: newRowId() },
          };
          keepWaiting(w);
          const msg = waitingSentence(w);
          say(msg);
          log("ignored", msg, mine, { waiting: true, mark: action.mark });
          break;
        }
        case "save":
          void saveCard();
          break;
        case "drop":
          cancelCard();
          break;
        case "undo":
          void doUndo(asked.sessionId, mine);
          break;
        case "say":
          say(action.message);
          log("ignored", action.message, mine);
          break;
      }
    },
    [cancelCard, doUndo, keepWaiting, lessonNowSync, log, openCard, saveCard, say, track],
  );

  /* ------------------------------------------------------ Pinky runtime state & runner bridge */
  const pinkyRosterRef = useRef<PinkyRosterStudent[]>([]);
  const pinkyTeamsRef = useRef<PinkyTeamGroup[]>([]);
  const pinkyPickedRef = useRef<string | null>(null);
  const pinkyHistoryRef = useRef<PinkyHistoryTurn[]>([]);
  const pinkyReplyToRef = useRef<{ asked: string; answered: string; at: number } | null>(null);
  const pinkyTimerEndQueueRef = useRef<Array<() => void>>([]);
  const liveDictationRef = useRef<LiveCommandDictation>(new LiveCommandDictation());
  const timerRefState = useRef(timerCtx);
  timerRefState.current = timerCtx;
  const noiseRefState = useRef(noiseCtx);
  noiseRefState.current = noiseCtx;
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // Fire any `when: "timer_end"` Pinky steps when the countdown timer finishes
  useEffect(() => {
    if (!timerCtx.alarming && !timerCtx.isFinished) return;
    if (!pinkyTimerEndQueueRef.current.length) return;
    const queued = pinkyTimerEndQueueRef.current.splice(0, pinkyTimerEndQueueRef.current.length);
    queued.forEach((fn) => fn());
  }, [timerCtx.alarming, timerCtx.isFinished]);

  // Pre-warm active class roster into 0 ms memory cache when a lesson opens
  useEffect(() => {
    if (!allowed || !classId) return;
    let alive = true;
    void loadPinkyClassRoster({ classId, sessionId: session?.id ?? null, userId }).then(({ students }) => {
      if (!alive) return;
      pinkyRosterRef.current = students;
      setActiveLiveRoster(students);
    }, () => undefined);
    return () => {
      alive = false;
    };
  }, [allowed, classId, session?.id, userId]);

  // Speculative pre-planning: while recording, if live words form a complete non-open command and pause 240 ms,
  // start planning in the background so the plan is already resolved (`0 ms` left) when the clip cuts.
  useEffect(() => {
    if (!allowed) return;
    let debounceTimer: number | null = null;
    const clearTimerLocal = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
    };
    const unsub = subscribeLiveWords(() => {
      clearTimerLocal();
      if (listenerStateRef.current !== "recording") return;
      if (pinkyReplyToRef.current || getPinkyUiState().pendingPlan) return;
      const snap = getLiveWordsSnapshot();
      if (!snap.text || snap.openAtEnd) return;
      debounceTimer = window.setTimeout(() => {
        if (listenerStateRef.current !== "recording") return;
        const latest = getLiveWordsSnapshot();
        if (!latest.text || latest.openAtEnd || latest.text !== snap.text) return;
        const prefs = getPinkyPrefs();
        const cid = classId;
        const sid = session?.id ?? null;
        const lastSaved = lastUndoable(savedRef.current, { userId, sessionId: sid });
        const tCur = timerRefState.current;
        const classOptions = classes.length
          ? classes.map((c, idx) => ({ id: c.id, ref: `c${idx + 1}`, name: c.name, now: c.id === cid }))
          : cid
            ? [{ id: cid, ref: "c1", name: "Current Class", now: true }]
            : [];
        prefetchPinkyPlan({
          userId,
          rawText: latest.text,
          lang: prefs.lang,
          roster: pinkyRosterRef.current,
          classes: classOptions,
          teams: pinkyTeamsRef.current,
          pickedStudentRef: pinkyPickedRef.current,
          timer: {
            seconds: tCur.totalSeconds,
            left: tCur.remaining,
            running: tCur.running,
          },
          undoDescription: lastSaved ? cardTitle(lastSaved) : "",
          hasOpenCard: !!(cardRef.current && cardRef.current.mode !== "saved"),
          pathname: pathnameRef.current,
          history: pinkyHistoryRef.current,
        });
      }, 240);
    });
    return () => {
      clearTimerLocal();
      unsub();
    };
  }, [allowed, classId, classes, session?.id, userId]);

  const makePinkyBridge = useCallback(
    (cid: string | null, sid: string | null, roster: PinkyRosterStudent[], of?: TryInfo): PinkyRunnerBridge => ({
      userId: userId ?? "",
      lang: getPinkyPrefs().lang,
      classId: cid,
      sessionId: sid,
      roster,
      teams: pinkyTeamsRef.current,
      setTeams: (t) => {
        pinkyTeamsRef.current = t;
      },
      pickedRef: pinkyPickedRef.current,
      setPickedRef: (r) => {
        pinkyPickedRef.current = r;
      },
      awardSingleStudent: async ({ student, points, skill, heard, immediate }) => {
        if (!cid || !sid) return "";
        if (student.mark === "Absent" || student.mark === "Excused") {
          const w: WaitingAward = {
            id: of?.id ?? newTryId(),
            at: Date.now(),
            trigger: of?.trigger ?? null,
            classId: cid,
            sessionId: sid,
            studentId: student.id,
            studentName: student.name,
            points,
            skill,
            heard,
            mark: student.mark,
          };
          keepWaiting(w);
          const msg = waitingSentence(w);
          say(msg);
          log("ignored", msg, of, { waiting: true, mark: student.mark });
          return msg;
        }
        const award: PendingAward = {
          studentId: student.id,
          studentName: student.name,
          points,
          skill,
          heard,
          sure: immediate,
          reason: immediate ? null : null,
        };
        openCard(award, cid, sid, undefined, !immediate, of);
        return cardTitle(award);
      },
      holdForRegister: ({ student, points, skill, heard, mark }) => {
        if (!cid || !sid) return;
        const w: WaitingAward = {
          id: newTryId(),
          at: Date.now(),
          trigger: of?.trigger ?? null,
          classId: cid,
          sessionId: sid,
          studentId: student.id,
          studentName: student.name,
          points,
          skill,
          heard,
          mark,
        };
        keepWaiting(w);
        return w.id;
      },
      dropWaitingById: (wid: string) => {
        dropWaiting(wid);
      },
      runSaveTurn: <T,>(fn: () => Promise<T>) => enqueueSaveWrite(fn),
      onAwardConfirmed: ({ text, lang, undo }) => {
        showConfirmedAward({ text, lang, undo });
      },
      invalidateClassQueries: invalidate,
      recheckRegisterWaiting: () => lookRef.current(),
      confirmOpenCard: () => {
        const c = cardRef.current;
        if (c && c.mode !== "saved") void saveCard();
      },
      cancelOpenCard: () => {
        cancelCard();
      },
      undoLastAward: () => doUndo(sid, of),
      openClassroomTools: (toolId?: string) => {
        window.dispatchEvent(
          new CustomEvent(OPEN_VOICE_TOOL_EVENT, { detail: toolId ? { tool: toolId } : undefined }),
        );
      },
      navigate: (to: string) => navigate(to),
      timer: {
        start: (seconds?: number) => timerRefState.current.start(seconds),
        pause: () => timerRefState.current.pause(),
        resume: () => timerRefState.current.resume(),
        reset: () => timerRefState.current.reset(),
      },
      noiseMeter: {
        start: () => noiseRefState.current.start(),
        stop: () => noiseRefState.current.stop(),
      },
      scheduleWhenTimerEnds: (fn: () => void) => {
        pinkyTimerEndQueueRef.current.push(fn);
      },
    }),
    [cancelCard, doUndo, dropWaiting, enqueueSaveWrite, invalidate, keepWaiting, log, navigate, openCard, saveCard, say, showConfirmedAward, userId],
  );

  const executePlannedPinkyTurn = useCallback(
    async (opts: {
      text: string;
      audioWavBase64?: string;
      cid: string | null;
      sid: string | null;
      roster: PinkyRosterStudent[];
      registerSaved: boolean;
      learn?: VoiceCard["learn"];
      unsure: boolean;
      mine?: TryInfo;
      sentAt: number;
      fromVoice: boolean;
    }): Promise<boolean> => {
      const turnUserId = userId;
      const prefs = getPinkyPrefs();
      const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
      const pendingPlan = getPinkyUiState().pendingPlan;

      // If a multi-step plan is waiting for confirmation on the Pinky strip, check yes/cancel first
      if (pendingPlan && opts.text) {
        if (isPinkyPlanExpired(pendingPlan) || (pendingPlan.userId && pendingPlan.userId !== turnUserId)) {
          patchPinkyUiState({ pendingPlan: null });
        } else {
          const trimmed = opts.text.trim().toLowerCase();
          if (/^(yes|do it|confirm|go ahead|ok|đồng ý|làm đi|làm luôn|xác nhận)$/iu.test(trimmed)) {
            if (opts.unsure) {
              const msg =
                prefs.lang === "vi"
                  ? "Chưa chắc đó là giọng của thầy cô, vui lòng bấm Làm luôn để xác nhận."
                  : "I could not be sure it was your voice, so please tap Do it to confirm.";
              say(msg);
              log("ignored", msg, opts.mine);
              return true;
            }
            const bridge = makePinkyBridge(opts.cid, opts.sid, opts.roster, opts.mine);
            const done = await executePinkySteps({
              steps: pendingPlan.steps,
              heardText: pendingPlan.heardText,
              immediate: true,
              bridge,
            });
            if (done.saveRefused) {
              const words = notSavedWords(prefs.lang);
              patchPinkyUiState({ pendingPlan: { ...pendingPlan, notSaved: true, at: Date.now() } });
              say(words, "error");
              log("error", words, opts.mine);
              speakPinkyConfirmation(words, { lang: prefs.lang });
              return true;
            }
            patchPinkyUiState({ pendingPlan: null });
            if (opts.learn) void learnVoice(opts.learn, opts.mine);
            if (!done.cardDeferred && done.summary) {
              say(done.summary);
              log("saved", done.summary, opts.mine);
            }
            if (!done.spokeCustom && done.summary) void speakPinkyReply(done.summary, { lang: prefs.lang });
            return true;
          }
          if (/^(no|cancel|stop|never mind|không|hủy|thôi|dừng)$/iu.test(trimmed)) {
            patchPinkyUiState({ pendingPlan: null });
            say(copy.cancelledSpoken);
            void speakPinkyReply(copy.cancelledSpoken, { lang: prefs.lang });
            return true;
          }
        }
      }

      const lastSaved = lastUndoable(savedRef.current, { userId, sessionId: opts.sid });
      const batchUndo = getLastPinkyBatchPointsUndoMeta(userId, opts.sid);
      const undoDesc =
        batchUndo && (!lastSaved || batchUndo.at >= lastSaved.savedAt)
          ? batchUndo.summary
          : lastSaved
            ? cardTitle(lastSaved)
            : "";
      const tCur = timerRefState.current;
      const classOptions = classes.length
        ? classes.map((c, idx) => ({ id: c.id, ref: `c${idx + 1}`, name: c.name, now: c.id === opts.cid }))
        : opts.cid
          ? [{ id: opts.cid, ref: "c1", name: "Current Class", now: true }]
          : [];

      // A question from long ago is not answered by what is said now.
      const replyTo = pinkyReplyToRef.current;
      if (replyTo && Date.now() - replyTo.at > REPLY_FRESH_MS) pinkyReplyToRef.current = null;
      const planned = await planPinkyInstruction({
        userId: turnUserId,
        rawText: opts.text,
        audioWavBase64: opts.text ? undefined : opts.audioWavBase64,
        lang: prefs.lang,
        roster: opts.roster,
        classes: classOptions,
        teams: pinkyTeamsRef.current,
        pickedStudentRef: pinkyPickedRef.current,
        timer: {
          seconds: tCur.totalSeconds,
          left: tCur.remaining,
          running: tCur.running,
        },
        undoDescription: undoDesc,
        hasOpenCard: !!(cardRef.current && cardRef.current.mode !== "saved"),
        pathname: pathnameRef.current,
        history: pinkyHistoryRef.current,
        replyTo: pinkyReplyToRef.current,
      });

      // Discard response if the signed-in teacher changed while the request was in flight
      if (userIdRef.current !== turnUserId) {
        return true;
      }

      // If fused audio arrived while a confirmation card was waiting and transcribed to yes/no, handle it immediately
      const livePendingPlan = getPinkyUiState().pendingPlan;
      if (
        livePendingPlan &&
        !isPinkyPlanExpired(livePendingPlan) &&
        (!livePendingPlan.userId || livePendingPlan.userId === turnUserId) &&
        !opts.text &&
        planned.cleanedText
      ) {
        const trimmedHeard = planned.cleanedText.trim().toLowerCase();
        if (/^(yes|do it|confirm|go ahead|ok|đồng ý|làm đi|làm luôn|xác nhận)$/iu.test(trimmedHeard)) {
          if (opts.unsure) {
            const msg =
              prefs.lang === "vi"
                ? "Chưa chắc đó là giọng của thầy cô, vui lòng bấm Làm luôn để xác nhận."
                : "I could not be sure it was your voice, so please tap Do it to confirm.";
            say(msg);
            log("ignored", msg, opts.mine);
            return true;
          }
          const bridge = makePinkyBridge(opts.cid, opts.sid, opts.roster, opts.mine);
          const done = await executePinkySteps({
            steps: livePendingPlan.steps,
            heardText: livePendingPlan.heardText,
            immediate: true,
            bridge,
          });
          if (done.saveRefused) {
            const words = notSavedWords(prefs.lang);
            patchPinkyUiState({ pendingPlan: { ...livePendingPlan, notSaved: true, at: Date.now() } });
            say(words, "error");
            log("error", words, opts.mine);
            speakPinkyConfirmation(words, { lang: prefs.lang });
            return true;
          }
          patchPinkyUiState({ pendingPlan: null });
          if (opts.learn) void learnVoice(opts.learn, opts.mine);
          if (!done.cardDeferred && done.summary) {
            say(done.summary);
            log("saved", done.summary, opts.mine);
          }
          if (!done.spokeCustom && done.summary) void speakPinkyReply(done.summary, { lang: prefs.lang });
          return true;
        }
        if (/^(no|cancel|stop|never mind|không|hủy|thôi|dừng)$/iu.test(trimmedHeard)) {
          patchPinkyUiState({ pendingPlan: null });
          say(copy.cancelledSpoken);
          void speakPinkyReply(copy.cancelledSpoken, { lang: prefs.lang });
          return true;
        }
      }

      pinkyReplyToRef.current = null;

      if (planned.guardrailBlocked) {
        const blockedMsg =
          planned.say ||
          (prefs.lang === "vi"
            ? `${PINKY_CONFIG.assistantName} không thể thực hiện yêu cầu này.`
            : `${PINKY_CONFIG.assistantName} cannot run that request.`);
        if (opts.mine) {
          track(
            "answer",
            {
              ok: true,
              intent: "none",
              confidence: "high",
              ms: planned.ms,
              waitedMs: Date.now() - opts.sentAt,
              guardrailBlocked: true,
              ...(planned.traceId ? { traceId: planned.traceId } : {}),
            },
            opts.mine,
          );
        }
        say(blockedMsg, "error");
        log("ignored", blockedMsg, opts.mine);
        void speakPinkyReply(blockedMsg, { lang: prefs.lang });
        return true;
      }

      // Single-student points award, confirm, cancel, or undo during an open lesson -> route through handleResponse
      if (opts.fromVoice && opts.cid && opts.sid && opts.mine && planned.steps.length === 1 && !planned.answer) {
        const only = planned.steps[0];
        const regUndo = only.do === "undo" ? getLastPinkyRegisterUndoMeta(userId, opts.sid) : null;
        const latestPointsAt = Math.max(lastSaved?.savedAt ?? 0, batchUndo?.at ?? 0);
        const routeUndoToPoints = !regUndo || latestPointsAt >= regUndo.at;
        if (
          only.do === "confirm_card" ||
          only.do === "cancel_card" ||
          (only.do === "undo" && routeUndoToPoints)
        ) {
          const intent = only.do === "confirm_card" ? "confirm" : only.do === "cancel_card" ? "cancel" : "undo";
          const synth: VoiceAwardResponse = {
            ok: true,
            parse: {
              intent,
              studentId: null,
              studentName: null,
              points: null,
              skill: null,
              confidence: "high",
              heard: planned.cleanedText,
              reason: null,
            },
            ms: planned.ms,
            register: { saved: opts.registerSaved },
            svc: {
              model: planned.model || "pinky-quick",
              level: planned.source,
              tries: 1,
              askMs: planned.ms,
            },
          };
          handleResponse(synth, {
            classId: opts.cid,
            sessionId: opts.sid,
            learn: opts.learn,
            unsure: opts.unsure,
            tryInfo: opts.mine,
            waitedMs: Date.now() - opts.sentAt,
          });
          return true;
        }
        if (only.do === "points" && !only.in && !only.at && !only.when) {
          const targets = resolvePointsTargets(
            only.to,
            opts.roster,
            pinkyTeamsRef.current,
            pinkyPickedRef.current,
          );
          if (targets.length === 1) {
            const target = targets[0];
            const waitingMark =
              target.mark === "Absent" || target.mark === "Excused"
                ? { mark: target.mark as "Absent" | "Excused" }
                : undefined;
            const autoConfirmSingle = prefs.autoDo && !planned.hitlRequired;
            const synth: VoiceAwardResponse = {
              ok: true,
              parse: {
                intent: "award",
                studentId: target.id,
                studentName: target.name,
                points: Number(only.points),
                skill: only.skill ?? null,
                confidence: autoConfirmSingle ? "high" : "low",
                heard: planned.cleanedText,
                reason: autoConfirmSingle ? null : planned.confirmHint ?? copy.waitingConfirmHint,
                ...(waitingMark ? { waiting: waitingMark } : {}),
              },
              ms: planned.ms,
              register: { saved: opts.registerSaved },
              svc: {
                model: planned.model || "pinky-quick",
                level: planned.source,
                tries: 1,
                askMs: planned.ms,
              },
            };
            handleResponse(synth, {
              classId: opts.cid,
              sessionId: opts.sid,
              learn: opts.learn,
              unsure: opts.unsure,
              tryInfo: opts.mine,
              waitedMs: Date.now() - opts.sentAt,
            });
            pinkyHistoryRef.current = [
              ...pinkyHistoryRef.current.slice(-2),
              { said: planned.cleanedText, did: `${target.name} ${only.points}` },
            ];
            return true;
          }
        }
      }

      // If no lesson is open and the teacher asked for points or session attendance, report NO_LESSON_SENTENCE
      if (!opts.cid && planned.steps.some((st: any) => st.do === "points" || st.do === "register" || st.do === "undo")) {
        if (opts.mine) {
          track("not_sent", { reason: "no_lesson" }, opts.mine);
          log("ignored", NO_LESSON_SENTENCE, opts.mine);
        }
        say(NO_LESSON_SENTENCE, "error");
        return true;
      }

      if (opts.mine) {
        track(
          "answer",
          {
            ok: true,
            intent: planned.steps.length ? "classroom" : planned.answer ? "question" : "none",
            confidence: "high",
            ms: planned.ms,
            waitedMs: Date.now() - opts.sentAt,
            ...(planned.cleanedText ? { heard: planned.cleanedText } : {}),
          },
          opts.mine,
        );
      }

      if (planned.answer) {
        patchPinkyUiState({
          answerCard: {
            question: planned.cleanedText,
            answer: planned.answer,
            at: Date.now(),
            userId: turnUserId,
          },
        });
        void speakPinkyReply(planned.answer, { lang: prefs.lang });
        pinkyHistoryRef.current = [
          ...pinkyHistoryRef.current.slice(-2),
          { said: planned.cleanedText, did: planned.answer.slice(0, 140) },
        ];
      }

      if (planned.steps.length > 0) {
        const forceHitl =
          planned.hitlRequired === true ||
          planNeedsConfirmation(planned.steps, {
            autoDo: true,
            roster: opts.roster,
            teams: pinkyTeamsRef.current,
            pickedRef: pinkyPickedRef.current,
          });
        if (forceHitl || (planNeedsConfirmation(planned.steps) && (!prefs.autoDo || opts.unsure))) {
          const preview = summarizePinkyPlan(planned.steps, opts.roster, prefs.lang);
          patchPinkyUiState({
            pendingPlan: {
              summary: preview,
              steps: planned.steps,
              heardText: planned.cleanedText,
              at: Date.now(),
              userId: turnUserId,
            },
          });
          void speakPinkyReply(copy.askConfirmSpoken(preview), { lang: prefs.lang });
          return true;
        }
        const bridge = makePinkyBridge(opts.cid, opts.sid, opts.roster, opts.mine);
        const exec = await executePinkySteps({
          steps: planned.steps,
          heardText: planned.cleanedText,
          immediate: true,
          bridge,
        });
        if (exec.saveRefused) {
          const preview = summarizePinkyPlan(planned.steps, opts.roster, prefs.lang);
          const words = notSavedWords(prefs.lang);
          patchPinkyUiState({
            pendingPlan: {
              summary: preview,
              steps: planned.steps,
              heardText: planned.cleanedText,
              at: Date.now(),
              userId: turnUserId,
              notSaved: true,
            },
          });
          say(words, "error");
          log("error", words, opts.mine);
          speakPinkyConfirmation(words, { lang: prefs.lang });
          return true;
        }
        if (opts.learn && !opts.unsure) void learnVoice(opts.learn, opts.mine);
        if (!exec.cardDeferred && exec.summary) {
          say(exec.summary);
          log("saved", exec.summary, opts.mine);
        }
        if (!planned.answer && !exec.spokeCustom && exec.summary) {
          void speakPinkyReply(planned.say || exec.summary, { lang: prefs.lang });
        }
        pinkyHistoryRef.current = [
          ...pinkyHistoryRef.current.slice(-2),
          { said: planned.cleanedText, did: exec.summary || planned.cleanedText },
        ];
        return true;
      }

      if (!planned.answer && planned.say) {
        say(planned.say);
        log("ignored", planned.say, opts.mine);
        void speakPinkyReply(planned.say, { lang: prefs.lang });
        if (planned.say.includes("?")) {
          pinkyReplyToRef.current = { asked: planned.cleanedText, answered: planned.say, at: Date.now() };
        }
        return true;
      }

      // Once Pinky heard a transcript (or confirmed silence/non-command), do NOT fall back to voice-award on the same clip
      if (planned.none || Boolean(planned.cleanedText)) {
        return true;
      }

      return false;
    },
    [classes, handleResponse, learnVoice, log, makePinkyBridge, say, track, userId],
  );

  // Register typed / chip / confirmation actions for PinkyAssistant and VoiceAwardTool
  useEffect(() => {
    if (!allowed) return;
    return registerPinkyActions({
      submitText: async (text: string) => {
        patchPinkyUiState({ askBusy: true });
        try {
          const pick = await resolveLesson();
          const cid = pick.kind === "one" ? pick.lesson.class_id : null;
          const sid = pick.kind === "one" ? pick.lesson.id : null;
          const warm = cid ? peekPinkyClassRoster(cid, sid, userId) : null;
          const { students: roster, registerSaved } = cid
            ? warm ?? (await loadPinkyClassRoster({ classId: cid, sessionId: sid, userId }))
            : { students: [], registerSaved: false };
          if (cid && warm) void loadPinkyClassRoster({ classId: cid, sessionId: sid, userId }).catch(() => undefined);
          pinkyRosterRef.current = roster;
          setActiveLiveRoster(roster);
          await executePlannedPinkyTurn({
            text,
            cid,
            sid,
            roster,
            registerSaved,
            unsure: false,
            sentAt: Date.now(),
            fromVoice: false,
          });
        } catch {
          say(getPinkyPrefs().lang === "vi" ? "Tôi chưa đọc được danh sách lớp. Thầy cô thử lại nhé." : "I could not read the class list just now. Please try again.", "error");
        } finally {
          patchPinkyUiState({ askBusy: false });
        }
      },
      confirmPlan: async () => {
        const pending = getPinkyUiState().pendingPlan;
        if (!pending) return;
        if (isPinkyPlanExpired(pending) || (pending.userId && pending.userId !== userIdRef.current)) {
          patchPinkyUiState({ pendingPlan: null });
          const vi = getPinkyPrefs().lang === "vi";
          say(
            vi
              ? "Kế hoạch đó đã hết hạn. Thầy cô vui lòng nói lại nhé."
              : "That plan expired — please ask again.",
          );
          return;
        }
        patchPinkyUiState({ askBusy: true });
        try {
          const pick = await resolveLesson();
          const cid = pick.kind === "one" ? pick.lesson.class_id : null;
          const sid = pick.kind === "one" ? pick.lesson.id : null;
          const warm = cid ? peekPinkyClassRoster(cid, sid, userId) : null;
          const { students: roster } = cid
            ? warm ?? (await loadPinkyClassRoster({ classId: cid, sessionId: sid, userId }))
            : { students: [] };
          const bridge = makePinkyBridge(cid, sid, roster);
          const done = await executePinkySteps({
            steps: pending.steps,
            heardText: pending.heardText,
            immediate: true,
            bridge,
          });
          if (done.saveRefused) {
            const lang = getPinkyPrefs().lang;
            const words = notSavedWords(lang);
            patchPinkyUiState({ pendingPlan: { ...pending, notSaved: true, at: Date.now() } });
            say(words, "error");
            log("error", words);
            speakPinkyConfirmation(words, { lang });
            return;
          }
          patchPinkyUiState({ pendingPlan: null });
          if (!done.cardDeferred && done.summary) {
            say(done.summary);
            log("saved", done.summary);
          }
          if (!done.spokeCustom && done.summary) void speakPinkyReply(done.summary, { lang: getPinkyPrefs().lang });
        } finally {
          patchPinkyUiState({ askBusy: false });
        }
      },
      cancelPlan: () => {
        patchPinkyUiState({ pendingPlan: null });
        const copy = pinkyCopy(getPinkyPrefs().lang, PINKY_CONFIG);
        say(copy.cancelledSpoken);
      },
      claimRejectedVoice: async () => {
        const rej = getPinkyUiState().rejectedVoice;
        patchPinkyUiState({ rejectedVoice: null });
        if (!rej) return;
        await learnVoice(rej);
        const copy = pinkyCopy(getPinkyPrefs().lang, PINKY_CONFIG);
        say(copy.learntYourVoice);
      },
    });
  }, [allowed, executePlannedPinkyTurn, learnVoice, log, makePinkyBridge, resolveLesson, say]);

  const handleCommand = useCallback(
    async (clip: CommandClip) => {
      const wavBase64 = clip.wavBase64;
      const liveText = liveDictationRef.current.stopAndRead();
      clearLiveWords();
      notifyPinkyCommandPhase(false);
      const learn: VoiceCard["learn"] =
        clip.unsure && clip.embedding ? { embedding: clip.embedding, score: clip.speakerScore, seconds: clip.durationMs / 1000 } : undefined;
      const unsure = !!clip.unsure;
      // The try this clip belongs to: the one in hand now. Everything below names it, because another
      // command may be heard (and become the try in hand) while this one is with the listening service.
      let mine: TryInfo = tryRef.current;
      if (busyRef.current === "asking") {
        track("not_sent", { reason: "busy", durationMs: clip.durationMs }, mine);
        log("ignored", "Heard you while still working on the last command", mine);
        return;
      }
      // Busy from here, before anything is awaited: a second clip heard while the lesson is being
      // worked out is ignored, never sent beside this one (review 1 Dec 2026).
      setAsking(true);
      try {
        // Which lesson, by the server's rule, at the moment it was heard.
        const pick = await resolveLesson();
        if (pick.kind === "none") {
          // Outside lesson hours: run single-hop fused Whisper-Turbo + planner (or 0 ms liveText plan)
          const handled = await executePlannedPinkyTurn({
            text: liveText,
            audioWavBase64: liveText ? undefined : wavBase64,
            cid: null,
            sid: null,
            roster: [],
            registerSaved: false,
            learn,
            unsure,
            mine,
            sentAt: Date.now(),
            fromVoice: true,
          });
          if (handled) return;
          track("not_sent", { reason: "no_lesson", durationMs: clip.durationMs }, mine);
          say(NO_LESSON_SENTENCE, "error");
          log("ignored", NO_LESSON_SENTENCE, mine);
          return;
        }
        if (pick.kind !== "one") track("not_sent", { reason: pick.kind === "choose" ? "choose_class" : "lesson_unknown", durationMs: clip.durationMs }, mine);
        if (pick.kind === "unknown") {
          const msg = "I could not check which lesson is running, so I did nothing. Check the connection.";
          say(msg, "error");
          log("error", msg, mine);
          return;
        }
        if (pick.kind === "choose") {
          const n = new Set(pick.lessons.map((l) => l.class_id)).size;
          const msg = `${n === 2 ? "Two" : "Several"} lessons are running: pick the class first.`;
          say(msg, "error");
          log("ignored", msg, mine);
          return;
        }
        const cid = pick.lesson.class_id;
        const sid = pick.lesson.id;
        mine = { ...mine, classId: cid, sessionId: sid };
        if (tryRef.current.id === mine.id) tryRef.current = mine;
        const gap = clip.closeMic && clip.closeMic.clipDb !== null && clip.closeMic.refDb !== null ? clip.closeMic.refDb - clip.closeMic.clipDb : undefined;
        track("sent", {
          durationMs: clip.durationMs,
          unsure,
          phrase: clip.phrase,
          phraseProb: clip.phraseProb,
          voiceScore: Number.isFinite(clip.speakerScore) ? clip.speakerScore : undefined,
          voiceNeeds: clip.speakerThreshold,
          clipOn: !!clip.closeMic,
          quieterByDb: gap,
          levelFrom: clip.closeMic?.ref,
        }, mine);
        const body: VoiceAwardRequest = {
          classId: cid,
          sessionId: sid,
          audioBase64: wavBase64,
          mime: "audio/wav",
          ...(clip.trigger === "key" || clip.trigger === "button" ? { trigger: clip.trigger } : {}),
        };
        const sentAt = Date.now();
        const warmRoster = peekPinkyClassRoster(cid, sid, userId);
        const { students: roster, registerSaved } =
          warmRoster ?? (await loadPinkyClassRoster({ classId: cid, sessionId: sid, userId }));
        if (warmRoster) {
          void loadPinkyClassRoster({ classId: cid, sessionId: sid, userId }).catch(() => undefined);
        }
        pinkyRosterRef.current = roster;
        setActiveLiveRoster(roster);

        // Single-hop execution: uses `liveText` (hitting any speculative pre-plan in 0 ms) or sends raw WAV
        // straight into fused `pinky-assist` (`mode: "helper"`) instead of a 2-hop `hear` -> `helper` waterfall.
        const handled = await executePlannedPinkyTurn({
          text: liveText,
          audioWavBase64: liveText ? undefined : body.audioBase64,
          cid,
          sid,
          roster,
          registerSaved,
          learn,
          unsure,
          mine,
          sentAt,
          fromVoice: true,
        });
        if (handled) return;
        // Fallback to direct audio parse on voice-award if transcription service returned empty
        const { data, error } = await supabase.functions.invoke("voice-award", {
          body,
          signal: timeoutSignal(answerWaitLeft(sentAt, Date.now())),
        });
        if (error || !data) {
          const slow = Date.now() - sentAt >= ANSWER_WAIT_MS;
          track("answer", { ok: false, code: slow ? "too_slow" : "unreachable", waitedMs: Date.now() - sentAt }, mine);
          const msg = slow ? TOO_SLOW_SENTENCE : "I could not reach the listening service. Check the connection, or use the buttons.";
          say(msg, "error");
          log("error", msg, mine);
          return;
        }
        handleResponse(data as VoiceAwardResponse, { classId: cid, sessionId: sid, learn, unsure, tryInfo: mine, waitedMs: Date.now() - sentAt });
      } catch {
        track("answer", { ok: false, code: "unreachable" }, mine);
        const msg = "I could not reach the listening service. Check the connection, or use the buttons.";
        say(msg, "error");
        log("error", msg, mine);
      } finally {
        setAsking(false);
      }
    },
    [executePlannedPinkyTurn, handleResponse, log, setAsking, resolveLesson, say, track],
  );

  // The listener holds this one function and always calls the newest.
  const commandRef = useRef(handleCommand);
  commandRef.current = handleCommand;
  const rejectedRef = useRef<(reason: RejectReason, score?: number, threshold?: number, closeMic?: CloseMicInfo, info?: { trigger?: ClipTrigger; durationMs?: number; embedding?: number[] }) => void>(() => {});
  rejectedRef.current = (reason, score, threshold, closeMic, info) => {
    liveDictationRef.current.abort();
    clearSpeculativePinkyPlan();
    notifyPinkyCommandPhase(false);
    const wakeDisp = formatWakeDisplay(PINKY_CONFIG);
    track("not_sent", {
      reason,
      durationMs: info?.durationMs,
      voiceScore: score,
      voiceNeeds: threshold,
      clipOn: !!closeMic,
      quieterByDb: closeMic && closeMic.clipDb !== null && closeMic.refDb !== null ? closeMic.refDb - closeMic.clipDb : undefined,
    });
    const manual = info?.trigger === "key" || info?.trigger === "button";
    if (reason === "nothing_said") say("I did not hear a command after the talk key.");
    else if (reason === "too_short" && info?.trigger !== "samples") log("ignored", manual ? "That was too short to be a command. Press Talk and say it again." : `Heard ${wakeDisp}, then nothing I could use`);
    if (reason === "not_teacher") {
      if (info?.embedding?.length) {
        patchPinkyUiState({
          rejectedVoice: {
            embedding: info.embedding,
            score: typeof score === "number" ? score : 0,
            seconds: Math.max(0.8, (info.durationMs ?? 1500) / 1000),
            at: Date.now(),
            userId,
          },
        });
      }
      const voice = typeof score === "number" && typeof threshold === "number" ? `voice match ${Math.round(score * 100)}%, needs ${Math.round(threshold * 100)}%` : "";
      // On the clip-on, say how much quieter it was than the wearer (7 Dec 2026).
      const gap = closeMic && closeMic.clipDb !== null && closeMic.refDb !== null ? Math.round(closeMic.refDb - closeMic.clipDb) : null;
      const quiet = gap !== null && gap > 0 ? `${gap} dB quieter than you on your clip-on mic` : "";
      const parts = [quiet, voice].filter(Boolean).join("; ");
      const fig = parts ? ` (${parts})` : "";
      const p = profileRef.current.profile;
      const now = handleRef.current?.stats().label ?? null;
      const otherMic = !!(p?.micLabel && now && !sameMicLabel(p.micLabel, now));
      log("ignored", `Heard ${wakeDisp}, but it did not sound like you${fig}.${otherMic ? " Your voice was set up with another microphone: set it up again with this one." : ""}`);
    }
    else if (reason === "too_long") log("ignored", "That was too long for a command");
  };

  /* --------------------------------------------------------- the listener */
  // One listener per person per device: the Web Lock. Other windows wait in its queue. A tap on the
  // pill of a waiting window takes it over (`steal`; on an iPhone any tap does, see onGesture): the
  // window that lost it stops and waits in the queue (review 1 Dec 2026: an iPhone's background tab
  // kept it while Safari had stopped its microphone, and the tab in front had no way to listen).
  useEffect(() => {
    if (!voiceOn || !userId) return;
    const locks = (navigator as unknown as { locks?: { request: (...a: unknown[]) => Promise<unknown> } }).locks;
    if (!locks?.request) {
      dispatch({ type: "LOCK", status: "held" });
      return () => {
        dispatch({ type: "LOCK", status: "none" });
      };
    }
    let done = false;
    // Only this window's NEWEST request counts: a tap fires pointerup and click, so a take-over can be
    // asked twice; an older request that is granted lets go at once, and its failure is not news.
    let gen = 0;
    let held = 0; // the request this window holds the lock with (0: none)
    let release: (() => void) | null = null;
    let waiting: AbortController | null = null;
    const name = `hec-voice-listener:${userId}`;
    const ask = (opts: Record<string, unknown>) => {
      const my = ++gen;
      let granted = false;
      locks
        .request(name, opts, (lock: unknown) => {
          if (done || my !== gen) return undefined;
          if (!lock) {
            // ifAvailable: another window has it. Wait in the queue.
            dispatch({ type: "LOCK", status: "busy" });
            queue();
            return undefined;
          }
          granted = true;
          return new Promise<void>((r) => {
            held = my;
            release = r;
            dispatch({ type: "LOCK", status: "held" });
          });
        })
        .catch((err: unknown) => {
          if (done || my !== gen) return;
          if (granted) {
            // Another window took it over (a tap on its pill): stop listening here and wait for it again.
            held = 0;
            release = null;
            dispatch({ type: "LOCK", status: "busy" });
            queue();
            return;
          }
          if ((err as { name?: string } | null)?.name === "AbortError") return; // our own queued request, let go
          // Locks refused here (an unusual browser setting): listen rather than never.
          dispatch({ type: "LOCK", status: "held" });
        });
    };
    const queue = () => {
      waiting?.abort();
      waiting = new AbortController();
      ask({ mode: "exclusive", signal: waiting.signal });
    };
    ask({ mode: "exclusive", ifAvailable: true });
    stealRef.current = () => {
      if (done || held) return; // already this window's
      waiting?.abort();
      waiting = null;
      ask({ mode: "exclusive", steal: true });
    };
    return () => {
      done = true;
      stealRef.current = null;
      waiting?.abort();
      const r = release as (() => void) | null;
      release = null;
      held = 0;
      if (r) r();
      // Let go here (switched off, another person): the state machine stops the listener.
      dispatch({ type: "LOCK", status: "none" });
    };
  }, [voiceOn, userId, dispatch]);

  const stopListener = useCallback(() => {
    startToken.current++;
    startAbort.current?.abort();
    startAbort.current = null;
    startBusy.current = false;
    recovering.current = false;
    const h = handleRef.current;
    handleRef.current = null;
    h?.stop();
    setListenMode(null);
    setWrongMic(null);
    setLevel(0);
    listenerStateRef.current = "loading";
    setListenerState("loading");
    setListenerDetail(null);
  }, []);

  const makeEvents = useCallback(
    (token: number): ListenerEvents => ({
      onState: (st, detail) => {
        if (token !== startToken.current) return;
        if (st === "error") {
          dispatch({ type: "ENGINE_ERROR", message: detail ?? null });
          return;
        }
        // "recording" is only ever entered from "listening" when the wake phrase was heard or the talk
        // key was pressed (listener/engine.ts): both show the same "I am listening to you".
        if (st === "recording") announceWakeHeard();
        if (st === "recording") {
          stopPinkySpeech();
          notifyPinkyCommandPhase(true);
          liveDictationRef.current.start(pinkyRosterRef.current, getPinkyPrefs().lang);
        } else if (listenerStateRef.current === "recording") {
          notifyPinkyCommandPhase(false);
        }
        listenerStateRef.current = st;
        setListenerState(st);
        setListenerDetail(detail ?? null);
      },
      onCommand: (clip) => {
        if (token === startToken.current) void commandRef.current(clip);
      },
      onRejected: (reason, score, threshold, closeMic, info) => {
        if (token === startToken.current) rejectedRef.current(reason, score, threshold, closeMic, info);
      },
      onHeard: (info) => {
        if (token !== startToken.current) return;
        // A new try: every step until the next one is heard belongs to it.
        tryRef.current = { id: newTryId(), trigger: info.trigger, classId: null, sessionId: null };
        // A talk key pressed while another window was in front (the laptop's app): the record says so.
        const out = outsidePressRef.current;
        outsidePressRef.current = null;
        const where = info.trigger === "key" && out && Date.now() - out.at < 10_000 ? out.where : undefined;
        track("heard", { phrase: info.phrase, phraseProb: info.prob, ...(where ? { where } : {}), lessonNow: lessonRunningRef.current(), v: TRY_RULES });
      },
      onLevel: (rms) => {
        if (token === startToken.current) setLevel(Math.max(0, Math.min(1, rms)));
      },
      onTrack: (st) => {
        if (token === startToken.current) dispatch({ type: "TRACK", state: st });
      },
    }),
    [dispatch, track],
  );

  /**
   * A reopened microphone ends a pause (listener/index.ts). When something else took the microphone
   * while it was opening, stand aside again: a laptop pauses, an iPhone lets the microphone go (the
   * claim's end gets it back, see the claim effect).
   */
  const standAsideIfClaimed = useCallback((h: ListenerHandle) => {
    if (!aoRef.current.claim || handleRef.current !== h) return;
    if (isIOS()) h.releaseMic();
    else h.pause();
  }, []);

  const beginStart = useCallback(async () => {
    // No voiceprint is needed (10 Dec 2026): the state machine starts this only where the person has
    // one or switched voice points on themselves (alwaysOn.mayListen).
    const p = profileRef.current.state === "ready" ? profileRef.current.profile : null;
    if (startBusy.current || !mayListen(aoRef.current)) return;
    const wantLabel = preferredMicLabel(userId, p);
    startBusy.current = true;
    const token = ++startToken.current;
    const ac = new AbortController();
    startAbort.current = ac;
    setListenerState("loading");
    setListenerDetail(null);
    try {
      const problem = voiceSupportProblem();
      if (problem) {
        dispatch({ type: "MIC_OPEN_FAIL", why: "unsupported", message: problem });
        return;
      }
      // Already running when a tap started this; Chrome also allows it after any earlier tap.
      const ctx = unlockAudio();
      const mod = await importListener();
      if (token !== startToken.current) return;
      const deviceId = await deviceIdForLabel(wantLabel);
      const h = await mod.startListener(p, makeEvents(token), {
        ctx,
        deviceId,
        isCloseMic: isClipOnFor(userId),
        channelFor: teacherSideFor(userId),
        signal: ac.signal,
        onWaitingFocus: () => {
          if (token === startToken.current) dispatch({ type: "FOCUS_WAIT" });
        },
      });
      if (token !== startToken.current || ac.signal.aborted) {
        h.stop();
        return;
      }
      handleRef.current = h;
      setListenMode(h.mode ?? "phrase");
      dispatch({ type: "MIC_OPEN_OK" });
      if (h.mode === "key") say(`The wake model could not be loaded, so ${PINKY_CONFIG.assistantName} cannot hear "${PINKY_CONFIG.wakePhrase}" yet. The talk key still works. Check the internet connection.`, "error");
      // Before permission the microphones have no names, so the wanted one may not have been found.
      const used = h.stats().label;
      // Its own id, never the try in hand: a command may be on its way to the listening service.
      track("listening", { mode: h.mode ?? "phrase", mic: used ?? undefined, clipOn: isClipOnFor(userId)(used), voiceprint: !!p, wanted: wantLabel ?? undefined, v: TRY_RULES }, { id: newTryId(), trigger: null, classId: null, sessionId: null });
      noteMic(used, wantLabel);
      if (wantLabel && used && !sameMicLabel(used, wantLabel)) {
        const id = await deviceIdForLabel(wantLabel);
        if (id && token === startToken.current) {
          // A recovery of its own: the watchdog and recoverCapture keep away while it opens.
          recovering.current = true;
          try {
            await h.restartMic({ deviceId: id });
            if (token === startToken.current) {
              standAsideIfClaimed(h);
              noteMic(h.stats().label, wantLabel);
            }
          } catch (e) {
            // The old microphone was let go first: get the sound back as after an interruption.
            if (token === startToken.current && failWhy(e) !== "aborted") dispatch({ type: "TRACK", state: "ended" });
          } finally {
            if (token === startToken.current) recovering.current = false;
          }
        } else if (token === startToken.current) {
          say(
            p?.micLabel
              ? `The microphone you set up with is not plugged in, so I am listening with "${used}". I may miss your commands.`
              : `Your teacher microphone is not plugged in, so I am listening with "${used}".`,
          );
        }
      }
    } catch (e) {
      if (token !== startToken.current) return;
      dispatch({ type: "MIC_OPEN_FAIL", why: failWhy(e), message: e instanceof Error ? e.message : null });
    } finally {
      if (token === startToken.current) startBusy.current = false;
    }
  }, [dispatch, makeEvents, unlockAudio, say, standAsideIfClaimed, userId, track, noteMic]);

  /** Get the capture back after the phone took it (or after a pause on an iPhone). */
  const recoveredAt = useRef<number[]>([]);
  const recoverCapture = useCallback(async () => {
    const h = handleRef.current;
    // Never while something else holds the microphone: it is got back when the claim is let go.
    if (!h || recovering.current || aoRef.current.claim) return;
    recovering.current = true;
    const token = startToken.current;
    try {
      const ctx = voiceAudioContext() ?? unlockAudio();
      const ok = await resumeWithin(ctx, 1000);
      if (token !== startToken.current) return;
      if (!ok) {
        dispatch({ type: "NEEDS_TAP" });
        return;
      }
      const micLabel = preferredMicLabel(userId, profileRef.current.profile);
      const deviceId = await deviceIdForLabel(micLabel);
      await h.restartMic({ deviceId });
      if (token !== startToken.current) return;
      // A microphone that keeps stopping is not reopened every few seconds for ever: the waits take over.
      const now = Date.now();
      recoveredAt.current = [...recoveredAt.current.filter((t) => now - t < 30_000), now];
      if (recoveredAt.current.length >= 3) {
        recoveredAt.current = [];
        dispatch({ type: "ENGINE_ERROR", message: "The microphone keeps stopping." });
        return;
      }
      dispatch({ type: "MIC_OPEN_OK" });
      const used = h.stats().label;
      noteMic(used, micLabel);
      if (micLabel && used && !sameMicLabel(used, micLabel)) {
        say(`Your usual microphone is not plugged in, so I am listening with "${used}". I may miss your commands.`);
      }
    } catch (e) {
      if (token !== startToken.current) return;
      const why = failWhy(e);
      if (why === "gesture") dispatch({ type: "NEEDS_TAP" });
      else if (why !== "aborted") dispatch({ type: "MIC_OPEN_FAIL", why, message: e instanceof Error ? e.message : null });
    } finally {
      if (token === startToken.current) recovering.current = false;
    }
  }, [dispatch, unlockAudio, say, userId, noteMic]);

  /**
   * A microphone was plugged in while listening with another one (the lapel dropped for a moment and
   * recovery fell back to the laptop's): go back to the microphone the voiceprint was made with.
   */
  const takeBackMic = useCallback(async () => {
    const h = handleRef.current;
    const label = preferredMicLabel(userId, profileRef.current.profile);
    if (!h || !label || recovering.current || aoRef.current.claim || aoRef.current.run.kind !== "running") return;
    const before = h.stats();
    if (before.restarting || !before.label || sameMicLabel(before.label, label)) return;
    const id = await deviceIdForLabel(label);
    if (!id || handleRef.current !== h || recovering.current || aoRef.current.run.kind !== "running") return;
    recovering.current = true;
    const token = startToken.current;
    try {
      await h.restartMic({ deviceId: id });
      if (token === startToken.current) {
        standAsideIfClaimed(h);
        noteMic(h.stats().label, label);
        say(`Listening with "${label}" again.`);
      }
    } catch (e) {
      // The other microphone was let go first: get the sound back as after an interruption.
      if (token === startToken.current && failWhy(e) !== "aborted") dispatch({ type: "TRACK", state: "ended" });
    } finally {
      if (token === startToken.current) recovering.current = false;
    }
  }, [dispatch, say, standAsideIfClaimed, userId, noteMic]);
  takeBackRef.current = takeBackMic;

  // The voiceprint was made again (or replaced): open the listener again with the new one.
  // "none": looked up, and there is none (a listener may run without one since 10 Dec 2026, so a
  // voiceprint made or deleted meanwhile restarts it too). null: still being looked up.
  const profileStamp =
    profile.state === "ready" && profile.profile
      ? `${profile.profile.userId}:${profile.profile.createdAt}`
      : profile.state === "missing" || profile.state === "outdated"
        ? `none:${userId ?? ""}`
        : null;
  const lastStamp = useRef<string | null>(null);
  useEffect(() => {
    if (!profileStamp) return;
    const before = lastStamp.current;
    lastStamp.current = profileStamp;
    if (!before || before === profileStamp) return;
    if (!handleRef.current && !startBusy.current) return;
    stopListener();
    const n = dispatch({ type: "RESTART" });
    if (n.run.kind === "starting") void beginStart();
  }, [profileStamp, stopListener, dispatch, beginStart]);

  // Start when the machine says so.
  const runKind = ao.run.kind;
  useEffect(() => {
    if (runKind === "starting" && !handleRef.current) void beginStart();
  }, [runKind, beginStart]);

  // Stop when it no longer wants a listener (switched off, another person, an error being retried).
  const keep = wantsHandle(ao);
  useEffect(() => {
    if (keep) return;
    stopListener();
  }, [keep, stopListener]);

  // Nothing wants the sound at all: let the iPhone's audio session and the context rest.
  useEffect(() => {
    if (voiceOn) return;
    setCaptureAudioSession(false);
    suspendVoiceContext();
  }, [voiceOn]);

  // Something else uses the microphone: a laptop pauses the engine; an iPhone lets the microphone go.
  const claimOwner = ao.claim;
  const running = runKind === "running";
  useEffect(() => {
    const h = handleRef.current;
    if (!h || !running || !claimOwner) return;
    const ios = isIOS();
    if (ios) h.releaseMic();
    else h.pause();
    return () => {
      if (handleRef.current !== h) return;
      // Still claimed (the capture changed meanwhile): it is got back once the claim is let go.
      if (aoRef.current.claim) return;
      if (ios) void recoverCapture();
      else h.resume();
    };
  }, [claimOwner, running, recoverCapture]);

  // Backgrounded and the page is visible again (or a tap gave the sound back): try to recover.
  const visible = ao.visible;
  const recoverCount = ao.recover;
  useEffect(() => {
    if (runKind === "backgrounded" && visible && !claimOwner) void recoverCapture();
  }, [runKind, visible, recoverCount, claimOwner, recoverCapture]);

  // The watchdog: a capture that stops without saying so (an iPhone) is noticed within 3 s.
  useEffect(() => {
    if (!running || claimOwner) return;
    const t = window.setInterval(() => {
      const h = handleRef.current;
      if (!h || recovering.current) return;
      const st = h.stats();
      // A microphone being opened again is silent by design: not the phone taking it away.
      if (st.restarting) return;
      if (st.trackState === "ended") dispatch({ type: "TRACK", state: "ended" });
      else if (st.contextState && st.contextState !== "running") dispatch({ type: "CTX", state: st.contextState });
      else if (st.trackMuted) dispatch({ type: "TRACK", state: "muted" });
      else if (st.sinceAudioMs > PHONE_NO_AUDIO_MS) dispatch({ type: "NO_AUDIO" });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running, claimOwner, dispatch]);

  // An engine or worker problem: try again after 2, 5, 15 and 60 s.
  const retryIn = ao.run.kind === "error" ? ao.run.retryInMs : null;
  const attempts = ao.attempts;
  useEffect(() => {
    if (retryIn === null) return;
    const t = window.setTimeout(() => dispatch({ type: "RETRY" }), retryIn);
    return () => window.clearTimeout(t);
  }, [retryIn, attempts, dispatch]);

  // A problem that waits for the person: say it on a phone too, where the pill has no words.
  const waitingError = ao.state === "error" && (!!ao.support || ao.run.kind !== "error" || ao.run.retryInMs === null);
  const errorDetail = waitingError ? pillText(ao).detail : "";
  useEffect(() => {
    if (!errorDetail || !isPhoneWidth()) return;
    try {
      toast.error(errorDetail);
    } catch {
      /* no toaster */
    }
  }, [errorDetail]);

  // Keep the screen on while listening in a lesson (an iPhone that locks itself loses the microphone).
  const holdScreen = ao.state === "listening" && displayPick.kind !== "none";
  useEffect(() => {
    if (!holdScreen || typeof document === "undefined") return;
    const keeper = new ScreenKeeper(navigator as unknown as ConstructorParameters<typeof ScreenKeeper>[0], document);
    void keeper.start();
    return () => {
      void keeper.stop();
    };
  }, [holdScreen]);

  // Signed out, another person, or unmounted: nothing may keep running.
  useEffect(() => {
    if (!allowed) {
      closeCard();
      stopListener();
    }
  }, [allowed, closeCard, stopListener]);
  useEffect(
    () => () => {
      clearTimer();
      stopListener();
      closeVoiceContext();
    },
    [clearTimer, stopListener],
  );
  const prevUser = useRef<string | null>(userId);
  useEffect(() => {
    if (prevUser.current && prevUser.current !== userId) closeVoiceContext();
    prevUser.current = userId;
  }, [userId]);

  /* -------------------------------------------------------------- actions */
  const openSetup = useCallback(() => {
    setSetupMounted(true);
    setSetupOpen(true);
  }, []);

  const setPref = useCallback(
    (on: boolean) => {
      if (!userId) return;
      // No voice set-up is needed (10 Dec 2026): switching it on is the person's yes for this device.
      writeVoicePref(userId, on ? "on" : "off");
      if (on) {
        unlockAudio(); // a menu item or a switch is a tap: sound may start now
        dispatch({ type: "PREF", on: true, chosen: true });
        dispatch({ type: "GESTURE", onPill: true });
      } else {
        dispatch({ type: "PREF", on: false });
        closeCard();
        say(null);
      }
    },
    [userId, unlockAudio, dispatch, closeCard, say],
  );

  /* --------------------------------------------- the talk key and button */
  // The talk key pressed outside this page (the laptop's app heard it): when, and where.
  const outsidePressRef = useRef<{ at: number; where: "anywhere" | "window" } | null>(null);
  const lastKeyPressRef = useRef(0);
  const pendingButtonTalkAt = useRef(0);
  const talkBy = useCallback(
    (by: "key" | "button", where?: "anywhere" | "window") => {
      if (by === "key") {
        // One press can reach the page twice (its own key event and the laptop's app): it counts once.
        const now = Date.now();
        if (now - lastKeyPressRef.current < 300) return;
        lastKeyPressRef.current = now;
      }
      const h = handleRef.current;
      const cur = aoRef.current;
      if (!h?.talk || cur.state !== "listening") {
        // Only where voice points is on; a key press never opens the microphone by itself.
        if (by === "button" && wantsLock(cur)) {
          if (pillClickStarts(cur.state)) {
            pendingButtonTalkAt.current = Date.now();
            unlockAudio();
            dispatch({ type: "GESTURE", onPill: true });
            if (cur.lock === "busy" && !cur.claim) stealRef.current?.();
            say("Starting the microphone. Get ready to speak.");
            return;
          }
          if (cur.state === "starting") {
            pendingButtonTalkAt.current = Date.now();
            say("Starting the microphone. Get ready to speak.");
            return;
          }
          say(pillText(cur).detail || "Voice points is not listening yet.", "error");
          return;
        }
        if (wantsLock(cur)) say("Voice points is not listening yet, so the talk key did nothing.", "error");
        return;
      }
      // A press that starts nothing is still a try, so the record shows it (11 Dec 2026: presses made
      // while the last command was being worked on left no trace).
      const pressOnly = (reason: "busy" | "no_lesson" | "choose_class", text: string, kind: "info" | "error") => {
        const t: TryInfo = { id: newTryId(), trigger: by, classId: null, sessionId: null };
        track("heard", { ...(where ? { where } : {}), lessonNow: lessonRunningRef.current(), v: TRY_RULES }, t);
        track("not_sent", { reason, atPress: true }, t);
        const display =
          reason === "no_lesson" && nextLessonRef.current
            ? `${text} Next today: ${nextLessonRef.current.className} at ${nextLessonRef.current.startAt} (opens at ${nextLessonRef.current.opensAt}).`
            : text;
        const entryKind: VoiceCommandEntry["kind"] = kind === "error" ? "error" : "ignored";
        setCommands((prev) =>
          prev[0]?.kind === entryKind && prev[0]?.text === display
            ? [{ ...prev[0], at: Date.now() }, ...prev.slice(1)]
            : [{ id: ++cmdId.current, at: Date.now(), kind: entryKind, text: display }, ...prev].slice(0, 6),
        );
        say(display, kind);
      };
      if (busyRef.current === "asking") {
        pressOnly("busy", "Still working on the last command.", "info");
        return;
      }
      // No lesson is open for points: say so now, not after five seconds of recording (10 Dec 2026,
      // the record of tries: two tries before the day's first lesson each recorded 5 to 7 s first).
      const rows = lessonsRef.current.rows;
      if (rows && !lessonsOpenForPoints(rows, hanoiNow()).length) {
        pressOnly("no_lesson", NO_LESSON_SENTENCE, "error");
        return;
      }
      if (rows) {
        const nowClock = hanoiNow();
        const openAll = lessonsOpenForPoints(rows, nowClock);
        const cacheReady = role === "admin" || openAll.every((r) => teachCache.current.has(`${userId}:${r.class_id}`));
        if (cacheReady) {
          const pick = pickLesson(mineNow(rows), nowClock, chosenRef.current, chosenAtRef.current);
          if (pick.kind === "none") {
            pressOnly("no_lesson", NO_LESSON_SENTENCE, "error");
            return;
          }
          if (pick.kind === "choose") {
            const n = new Set(pick.lessons.map((l) => l.class_id)).size;
            pressOnly("choose_class", `${n === 2 ? "Two" : "Several"} lessons are running: pick the class first.`, "error");
            return;
          }
        }
      }
      outsidePressRef.current = where ? { at: Date.now(), where } : null;
      const wasRecording = listenerStateRef.current === "recording";
      const r = h.talk(by);
      if (r === "busy") say("I am already listening to a command.");
      else if (r === "ended") say(null);
      else if (wasRecording) say("Listening now. Say your command, or tap Cancel to stop.");
    },
    [dispatch, mineNow, role, say, track, unlockAudio, userId],
  );
  const talk = useCallback(() => {
    if (Date.now() < suppressButtonClickUntilRef.current) {
      suppressButtonClickUntilRef.current = 0;
      return;
    }
    talkBy("button");
  }, [talkBy]);

  const holdPressRef = useRef<{ by: "button" | "key"; startedAt: number; timer: number | null } | null>(null);
  const suppressButtonClickUntilRef = useRef(0);

  const clearHoldState = useCallback(() => {
    const cur = holdPressRef.current;
    if (cur?.timer !== null && cur?.timer !== undefined) window.clearTimeout(cur.timer);
    holdPressRef.current = null;
    setHoldingTalk(false);
    handleRef.current?.setHolding?.(false);
  }, []);

  const beginHoldTalk = useCallback(() => {
    if (aoRef.current.state !== "listening" || listenerStateRef.current === "recording" || busyRef.current === "asking") {
      return;
    }
    clearHoldState();
    talkBy("button");
    if ((listenerStateRef.current as ListenerState) === "recording") {
      handleRef.current?.setHolding?.(true);
      const timer = window.setTimeout(() => setHoldingTalk(true), HOLD_TALK_MIN_MS);
      holdPressRef.current = { by: "button", startedAt: Date.now(), timer };
    }
  }, [clearHoldState, talkBy]);

  const endHoldTalk = useCallback((): boolean => {
    const cur = holdPressRef.current;
    if (!cur || cur.by !== "button") return false;
    if (cur.timer !== null) window.clearTimeout(cur.timer);
    const heldMs = Date.now() - cur.startedAt;
    holdPressRef.current = null;
    setHoldingTalk(false);
    handleRef.current?.setHolding?.(false);
    suppressButtonClickUntilRef.current = Date.now() + 450;
    if (heldMs >= HOLD_TALK_MIN_MS) {
      const res = handleRef.current?.releaseHold?.();
      if (res === "cancelled") say("Nothing heard while holding Talk.");
      else if (res === "sent") say(null);
    }
    return true;
  }, [say]);

  useEffect(() => {
    if (!allowed) return;
    const onUp = () => {
      if (holdPressRef.current?.by === "button") endHoldTalk();
    };
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    window.addEventListener("blur", onUp);
    return () => {
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      window.removeEventListener("blur", onUp);
    };
  }, [allowed, endHoldTalk]);

  const cancelTalk = useCallback(() => {
    pendingButtonTalkAt.current = 0;
    clearHoldState();
    liveDictationRef.current.abort();
    notifyPinkyCommandPhase(false);
    if (handleRef.current?.cancelTalk?.()) {
      say("Cancelled.");
    }
  }, [clearHoldState, say]);

  const finishTalk = useCallback(() => {
    pendingButtonTalkAt.current = 0;
    clearHoldState();
    const res = handleRef.current?.finishOrCancelTalk?.();
    if (res === "cancelled") say("Cancelled.");
    else if (res === "sent") say(null);
  }, [clearHoldState, say]);

  // Clear hold indicators whenever recording ends on its own.
  useEffect(() => {
    if (listenerState !== "recording") clearHoldState();
  }, [listenerState, clearHoldState]);

  // Safety guard: never allow a stalled audio worklet to leave "recording" stuck indefinitely.
  useEffect(() => {
    if (listenerState !== "recording") return;
    const t = window.setTimeout(() => {
      if (listenerStateRef.current === "recording") {
        clearHoldState();
        handleRef.current?.cancelTalk?.();
        setListenerState("listening");
        say("I did not hear a command in time, so I stopped recording.");
      }
    }, 17_000);
    return () => window.clearTimeout(t);
  }, [clearHoldState, listenerState, say]);

  /* ------------------------------------------------- the listening record */
  // The record of tries only knows a command that BEGAN. Whether voice points was listening in a
  // lesson, with which microphone, whether that microphone heard anybody, and how often the wake
  // phrase was heard, it could not say (11 Dec 2026: no row at all from the two lessons of 10 Dec).
  // So while it listens, every LISTEN_BEAT_MS and when it stops, one "listening" row says so in
  // counts: minutes, seconds of speech, wake phrases heard. Never sound. Nothing is written about a
  // silent room outside lessons.
  const noteListening = useCallback(() => {
    const last = beatRef.current;
    if (!last?.h.heard) return;
    const now = Date.now();
    const t = last.h.heard();
    const mins = Math.round((now - last.at) / 60_000);
    const speechS = Math.max(0, t.speechS - last.speechS);
    const hits = Math.max(0, t.hits - last.hits);
    const hitsUnused = Math.max(0, t.hitsUnused - last.hitsUnused);
    const dropped = Math.max(0, t.dropped - last.dropped);
    const lessonNow = lessonRunningRef.current();
    // The listener was started afresh meanwhile: what the old one heard stops where it stopped.
    const cur = handleRef.current;
    const replaced = !!cur && cur !== last.h;
    if (mins < 1 && !replaced) return; // too soon to say anything: it counts toward the next note
    beatRef.current = replaced && cur.heard ? { h: cur, at: now, ...cur.heard() } : { h: last.h, at: now, ...t };
    if (mins < 1 || (speechS < 1 && !hits && !lessonNow)) return; // a silent room outside lessons
    track(
      "listening",
      { beat: true, mins, speechS, hits, hitsUnused, dropped, mic: last.h.stats().label ?? undefined, mode: last.h.mode ?? "phrase", lessonNow, ...(replaced ? { partial: true } : {}), v: TRY_RULES },
      { id: newTryId(), trigger: null, classId: null, sessionId: null },
    );
  }, [track, mineNow]);
  const listeningNow = ao.state === "listening";
  useEffect(() => {
    if (!listeningNow) return;
    const h = handleRef.current;
    if (!h?.heard) return;
    beatRef.current = { h, at: Date.now(), ...h.heard() };
    const t = window.setInterval(noteListening, LISTEN_BEAT_MS);
    return () => {
      window.clearInterval(t);
      noteListening(); // the stretch ended (switched off, the microphone taken, the page closing)
      beatRef.current = null;
    };
  }, [listeningNow, noteListening]);
  const setTalkKey = useCallback(
    (code: string | null) => {
      if (code !== null && code !== "" && !talkKeyOk(code)) return;
      writeTalkKey(userId, code);
      setTalkKeyState(readTalkKey(userId));
    },
    [userId],
  );
  useEffect(() => {
    if (!voiceOn || !talkKey) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      // A dialog that is picking a new talk key marks itself: the press is its own.
      if (document.querySelector("[data-hec-picking-talk-key]")) return;
      if (!isTalkPress({ code: e.code, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, typing }, talkKey)) return;
      e.preventDefault();
      const wasRec = listenerStateRef.current === "recording";
      talkBy("key");
      if (!wasRec && (listenerStateRef.current as ListenerState) === "recording") {
        handleRef.current?.setHolding?.(true);
        const timer = window.setTimeout(() => setHoldingTalk(true), HOLD_TALK_MIN_MS);
        holdPressRef.current = { by: "key", startedAt: Date.now(), timer };
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== talkKey) return;
      const cur = holdPressRef.current;
      if (!cur || cur.by !== "key") return;
      if (cur.timer !== null) window.clearTimeout(cur.timer);
      const heldMs = Date.now() - cur.startedAt;
      holdPressRef.current = null;
      setHoldingTalk(false);
      handleRef.current?.setHolding?.(false);
      if (heldMs >= HOLD_TALK_MIN_MS) {
        const res = handleRef.current?.releaseHold?.();
        if (res === "cancelled") say("Nothing heard while holding the talk key.");
        else if (res === "sent") say(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [voiceOn, talkKey, talkBy, say]);
  // The classroom laptop's app (11 Dec 2026, classroom-laptop/lib/talkKey.cjs): while voice points listens, the app
  // holds the key for the whole laptop when it is a key nothing else needs, and hears any key in its other windows
  // (the board window). A press comes back here and starts a command exactly as a press on this page does. The
  // app never opens the microphone: `talkBy` still refuses unless voice points is listening.
  const [talkReach, setTalkReach] = useState<TalkKeyReach>(() => (!isDesktop() ? "page" : desktopTalkKey() ? "app_key" : "app_old"));
  const [pickingTalkKey, setPickingTalkKey] = useState(false);
  const talkByRef = useRef(talkBy);
  talkByRef.current = talkBy;
  // If the user clicked Talk while the microphone was still starting, begin Talk as soon as listening is ready.
  useEffect(() => {
    if (!listeningNow || !pendingButtonTalkAt.current) return;
    const age = Date.now() - pendingButtonTalkAt.current;
    pendingButtonTalkAt.current = 0;
    if (age < 12_000) talkByRef.current("button");
  }, [listeningNow]);
  useEffect(() => {
    const bridge = desktopTalkKey();
    if (!bridge) return;
    const giveBack = () => { try { void bridge.set("").catch(() => {}); } catch { /* an older app */ } };
    if (!listeningNow || !talkKey || pickingTalkKey) {
      giveBack();
      setTalkReach(talkKeyAnyWindow(talkKey) ? "any" : "app_key"); // what it will be once it listens
      return;
    }
    let live = true;
    bridge
      .set(talkKey)
      .then((r) => { if (live) setTalkReach(r.anyWindow ? "any" : r.why === "taken" ? "app_taken" : "app_key"); })
      .catch(() => { if (live) setTalkReach("app_key"); });
    const off = bridge.onPress((code, where) => {
      if (code !== talkKey || document.querySelector("[data-hec-picking-talk-key]")) return;
      talkByRef.current("key", where);
    });
    return () => {
      live = false;
      off();
      giveBack();
    };
  }, [listeningNow, talkKey, pickingTalkKey]);
  const setEnabled = useCallback(async (on: boolean) => setPref(on), [setPref]);

  const start = useCallback(() => {
    const cur = aoRef.current;
    if (!wantsLock(cur)) return;
    unlockAudio();
    // Marks the take-over first, so listening starts here as soon as the lock comes.
    dispatch({ type: "GESTURE", onPill: true });
    if (cur.lock === "busy" && !cur.claim) stealRef.current?.();
  }, [unlockAudio, dispatch]);

  const forgetVoice = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    dispatch({ type: "PREF", on: false });
    closeCard();
    try {
      await deleteProfile(userId);
    } catch {
      const was = readVoicePref(userId);
      dispatch({ type: "PREF", on: was !== "off", chosen: was === "on" }); // as it was
      say("The voiceprint could not be deleted. Try again.", "error");
      return false;
    }
    writeVoicePref(userId, null);
    await refreshProfile();
    dispatch({ type: "PREF", on: true }); // the default again; without a voiceprint nothing listens until it is switched on
    say("Your voiceprint was deleted from this device.");
    return true;
  }, [userId, dispatch, closeCard, refreshProfile, say]);

  const registerPill = useCallback(() => {
    setHeaderPills((n) => n + 1);
    let done = false;
    return () => {
      if (done) return;
      done = true;
      setHeaderPills((n) => Math.max(0, n - 1));
    };
  }, []);

  const setEnrolling = useCallback((on: boolean) => {
    if (on) {
      if (!enrolRelease.current) enrolRelease.current = claimMic("voice-setup", { exclusive: true });
    } else {
      enrolRelease.current?.();
      enrolRelease.current = null;
    }
  }, []);
  useEffect(() => () => enrolRelease.current?.(), []);

  const confirm = useCallback(() => {
    const c = cardRef.current;
    if (c && c.mode !== "saved") void saveCard();
  }, [saveCard]);
  const cancel = cancelCard;
  const undo = useCallback(() => {
    if (busyRef.current === "asking" || savingRef.current) return;
    const c = cardRef.current;
    // A card that is still open is cancelled; undo never removes an older award behind it.
    if (c && c.mode !== "saved") {
      cancelCard();
      return;
    }
    const now = lessonNowSync();
    if (now.kind !== "one") {
      say(now.kind === "none" ? NO_LESSON_SENTENCE : "Several lessons are running: pick the class first.", "error");
      return;
    }
    // A tap, not a command: a try of its own in the record, so the "undone" lands on no spoken command.
    void doUndo(now.lesson.id, { id: newTryId(), trigger: null, classId: now.lesson.class_id, sessionId: now.lesson.id });
  }, [cancelCard, doUndo, say, lessonNowSync]);
  const openTool = useCallback(() => {
    window.dispatchEvent(new CustomEvent(OPEN_VOICE_TOOL_EVENT));
  }, []);

  /* --------------------------------------------------------- what to show */
  const pref = ao.pref && mayListen(ao);
  const phase: VoicePhase =
    ao.state === "hidden"
      ? "off"
      : busy === "saving"
        ? "saving"
        : busy === "asking"
          ? "asking"
          : ao.state === "listening" && (listenerState === "recording" || listenerState === "checking")
            ? listenerState
            : card
              ? "card"
              : ao.state === "listening"
                ? "listening"
                : ao.state === "error"
                  ? "error"
                  : ao.state === "paused_mic_busy" || ao.state === "backgrounded" || ao.state === "other_window" || ao.state === "needs_tap"
                    ? "paused"
                    : "loading";

  const pill: VoicePill = useMemo(() => {
    if (!allowed || ao.state === "hidden") return HIDDEN_PILL;
    const base = pillText(ao);
    let label = base.label;
    let detail = base.detail;
    let tone: VoicePill["tone"] = "quiet";
    if (ao.state === "starting" && listenerDetail) {
      const m = /(\d+)%/.exec(listenerDetail);
      if (m) {
        label = `Loading ${m[1]}%`;
        detail = `Loading ${m[1]}%: the voice model downloads once on this device.`;
      } else {
        detail = `Voice points is starting: ${listenerDetail.toLowerCase()}.`;
      }
    }
    if (ao.state === "listening") {
      const hot = phase === "recording" || phase === "checking" || phase === "asking" || phase === "card" || phase === "saving";
      tone = hot ? "hot" : "on";
      const sub = SUB_LABEL[phase];
      const nowClock = hanoiNow();
      const lessonText =
        displayPick.kind === "one"
          ? lessonsInWindow([displayPick.lesson], nowClock).length
            ? `Lesson: ${displayPick.lesson.className || "this class"}.`
            : nowClock.minutes < minutesOf(displayPick.lesson.start_time)
              ? `Before class: points go to today's ${displayPick.lesson.className || "class"} lesson.`
              : `After class: points go to today's ${displayPick.lesson.className || "class"} lesson.`
          : displayPick.kind === "choose"
            ? "Several lessons are running: pick the class."
            : "No lesson is running now.";
      if (sub) label = sub;
      else if (displayPick.kind === "choose") label = "Pick the class";
      detail = `${sub ? `Voice points: ${sub.replace("…", "").toLowerCase()}.` : base.detail} ${lessonText}`;
    }
    if (ao.state === "error") tone = "bad";
    if (noticeFresh && notice) {
      label = notice.text;
      detail = `${notice.text} ${detail}`;
      if (notice.kind === "error") tone = "bad";
    }
    return { state: ao.state, label, detail, tone };
  }, [allowed, ao, listenerDetail, phase, displayPick, noticeFresh, notice]);

  const statusLine = !ao.pref || !mayListen(ao)
    ? "Off on this device"
    : pill.state === "hidden"
      ? "Off"
      : pill.detail;

  const value: VoiceAwardValue = {
    allowed,
    enabled: pref,
    phase,
    statusLine,
    notice: notice?.text ?? null,
    noticeKind: notice?.kind ?? null,
    nextLesson,
    classId,
    setClassId,
    classes,
    needsClassPick,
    session,
    profileState: profile.state,
    card,
    commands,
    setEnabled,
    confirm,
    cancel,
    undo,
    refreshProfile,
    setEnrolling,
    openTool,
    pill,
    pref,
    setPref,
    start,
    openSetup,
    forgetVoice,
    registerPill,
    talk,
    cancelTalk,
    finishTalk,
    holdingTalk,
    beginHoldTalk,
    endHoldTalk,
    talkKey,
    setTalkKey,
    talkReach,
    setPickingTalkKey,
    waiting,
    dropWaiting,
    listenMode,
    wrongMic,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {/* The floating pill only while no header pill is on screen (pages without the app's header). */}
      {allowed && headerPills === 0 && pill.state !== "hidden" && <VoiceAwardStatusPill />}
      {allowed && card && <VoiceAwardCard />}
      {allowed && confirmations.length > 0 && (
        <VoiceConfirmLine
          items={confirmations}
          cardOpen={!!card}
          onUndo={handleConfirmLineUndo}
          onFocusChange={onConfirmFocusChange}
        />
      )}
      {allowed && <VoiceListeningStrip />}
      {allowed && <HecHeardBurst />}
      {allowed && <PinkyAssistant onTalk={talk} />}
      {allowed && (
        <div className="sr-only" role="status" aria-live="polite">
          {noticeFresh && notice ? notice.text : ""}
        </div>
      )}
      {allowed && setupMounted && (
        <Suspense fallback={null}>
          <VoiceEnrolDialogLazy open={setupOpen} onOpenChange={setSetupOpen} />
        </Suspense>
      )}
    </Ctx.Provider>
  );
}

interface VoiceProfileBox {
  state: VoiceProfileState;
  profile: VoiceprintProfile | null;
}
