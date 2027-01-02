/**
 * The recorder engine OUTLIVES the recorder page (C2 review 3, C3-a), and so
 * does the decision to arm (C2 review 4, R4-2).
 *
 * The engine lives here, at module level, above the router: the screen
 * attaches to it while mounted and detaches when it unmounts. Once a teacher
 * has pressed "Ready for today", THIS module arms and starts each of that
 * day's lessons by itself, wherever the teacher is in the app (`armTick`):
 * the lesson list, the class switch, the back-to-back stop and "already done
 * today" are worked out here, not in the page. Ready is that teacher's choice
 * for that day on this device: kept in localStorage under their own user id
 * (never another user's), so it survives navigation and a reload, and it is
 * cleared on sign-out. After a reload `boot` (RecorderBoot, mounted once in
 * App) brings the engine back on whatever page loads.
 *
 * While no recorder screen shows it - or a page is in full screen - a fixed
 * bar is drawn: "Ready for today", "armed, starts at HH:MM", then the
 * recording state, Stop (asked twice, in the bar itself: no browser dialog,
 * which would leave full screen) and "Open the recorder". In full screen the
 * bar is moved INTO the full-screen element (anything outside it is hidden
 * there: docs/evidence/A2.1-diagnosis.md M5) and back out when it ends.
 *
 * The engine is disposed only when it is idle, no lesson is waiting today,
 * nothing is still uploading and no screen holds it; on a change of user;
 * or on sign-out (through the guard below).
 *
 * The bar is plain DOM (no React tree above the router to render into), built
 * from `floatingBarModel`, which is pure and tested.
 */
import type { RecorderError, RecorderState, ServerRefusal, UploadProgress } from "@/lib/recorder";
import { backoffDelay } from "@/lib/recorder/backoff";
import { withTimeout } from "@/lib/recorder/controller";
import { addMinutes, DEFAULT_MINUTES, hanoiDate, hanoiMs, shortDate, lessonPhase, lessonTimes, nextAfter, pickLesson, refusalView, unrecordedLessonNow, type LessonLike, type WindowMinutes } from "@/lib/recorderUi";
import type { RecorderLike } from "./engine";
import { registerSignOutHook } from "./signOutGuard";
import { setRecorderBusy } from "@/lib/chunkReload";
import { keepAwake } from "@/lib/keepAwake";
import { desktopBusy, noteRecordedHere } from "@/lib/desktop";

export const CAPTURING_STATES: RecorderState[] = ["starting", "recording", "stalled"];
const SAVING_STATES: RecorderState[] = ["stopping", "uploading", "finalizing"];
const BUSY: RecorderState[] = [...CAPTURING_STATES, "armed", ...SAVING_STATES];
export const isBusy = (s: RecorderState) => BUSY.includes(s);
/** The engine can take the next lesson (its own arm() refuses while capturing). */
const CAN_ARM: RecorderState[] = ["ready", "complete", "abandoned", "error", "uploading", "finalizing"];
/**
 * C2 round 6 (R5-1): the only answers to an arm request that end that lesson
 * for today - refusals the server STATES (the insert trigger's texts). Anything
 * else (a 429, PostgREST "no rows", a timeout, an unclassified text) is retried
 * with backoff, as the Start is, and the bar says so meanwhile.
 */
export const FINAL_ARM_REFUSALS: ServerRefusal[] = ["switch_off", "consent_missing", "session_canceled", "not_teacher", "no_longer_teaching", "window_closed", "session_invalid"];
// 30 Nov 2026: "already_live" is NOT final any more. The server hands the lesson over to this device once the
// recording laptop has been silent for 2 minutes (20261130140000), so the arm is retried and the bar says why.
export const ALREADY_LIVE_NOTE = "another device is recording this lesson - this one takes over by itself if that device goes offline for 2 minutes";

// ------------------------------------------------------------ "Ready for today", per teacher, per day, this device

export const READY_PREFIX = "hec-recorder-ready:";
export interface ReadyRecord {
  date: string;
  armed: string[];
  capturing?: string | null;
  /** Lessons that captured audio and stopped/completed cleanly today (so they are not flagged as unrecorded). */
  finished?: string[];
  /** R5-1: lessons the server refused today, and its reason in plain words. */
  refused?: Record<string, string>;
}
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
let storageOverride: StorageLike | null | undefined;
/** Tests: a stand-in for localStorage (null = none). */
export function setStorageForTests(s: StorageLike | null | undefined) { storageOverride = s; }
function ls(): StorageLike | null {
  if (storageOverride !== undefined) return storageOverride;
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}
function readRaw(userId: string): ReadyRecord | null {
  try {
    const v = ls()?.getItem(READY_PREFIX + userId);
    const r = v ? JSON.parse(v) : null;
    return r && typeof r.date === "string" && Array.isArray(r.armed) ? r : null;
  } catch { return null; }
}
/**
 * 8 Dec 2026 (Jupiter): today's lessons, read with a time limit, and kept on this laptop, so a page
 * (re)loaded while the database is frozen still knows what to record. Every server call the arming
 * rule waits on has a time limit: one request that never answered used to stop it for the evening.
 */
export const LESSONS_PREFIX = "hec-recorder-lessons:";
const CALL_LIMIT_MS = 15_000;

export interface CachedLessonsRecord {
  w?: WindowMinutes;
  lessons?: LessonLike[];
  switches?: Record<string, boolean>;
}

export function readCachedLessons(userId: string, date: string): CachedLessonsRecord | null {
  try {
    const raw = ls()?.getItem(`${LESSONS_PREFIX}${userId}:${date}`);
    if (!raw) return null;
    const c = JSON.parse(raw);
    return c && typeof c === "object" ? (c as CachedLessonsRecord) : null;
  } catch {
    return null;
  }
}

export function writeCachedLessons(userId: string, date: string, patch: CachedLessonsRecord) {
  try {
    const prev = readCachedLessons(userId, date) ?? {};
    const next: CachedLessonsRecord = {
      w: patch.w ?? prev.w,
      lessons: patch.lessons ?? prev.lessons,
      switches: patch.switches ? { ...(prev.switches ?? {}), ...patch.switches } : prev.switches,
    };
    ls()?.setItem(`${LESSONS_PREFIX}${userId}:${date}`, JSON.stringify(next));
  } catch { /* storage full or private: fine */ }
}

async function readLessons(d: { deps: DayDeps; w: WindowMinutes; switches?: Map<string, { on: boolean; at: number }>; lessonsFailed?: boolean }, userId: string, date: string): Promise<LessonLike[]> {
  const cached = readCachedLessons(userId, date);
  if (cached?.switches && d.switches) {
    for (const [cid, on] of Object.entries(cached.switches)) {
      if (!d.switches.has(cid)) d.switches.set(cid, { on: !!on, at: 0 });
    }
  }
  try {
    d.w = await withTimeout(d.deps.window(), CALL_LIMIT_MS);
  } catch {
    if (cached?.w) d.w = cached.w;
  }
  try {
    const lessons = await withTimeout(d.deps.lessons(date), CALL_LIMIT_MS);
    d.lessonsFailed = false;
    writeCachedLessons(userId, date, { w: d.w, lessons });
    return lessons;
  } catch (e) {
    if (cached && Array.isArray(cached.lessons)) {
      d.lessonsFailed = false;
      return cached.lessons;
    }
    d.lessonsFailed = true;
    throw e;
  }
}

function writeRaw(userId: string, r: ReadyRecord) { try { ls()?.setItem(READY_PREFIX + userId, JSON.stringify(r)); } catch { /* private window: Ready lasts this page only */ } }

/** This teacher pressed Ready for `date` on this device (null: not, or another day). */
export function readyFor(userId: string, date: string): ReadyRecord | null {
  const r = readRaw(userId);
  return r && r.date === date ? r : null;
}
/** "Ready for today" pressed. Keeps what was already armed today. */
export function pressReady(userId: string, date: string) {
  const r = readyFor(userId, date);
  writeRaw(userId, r ?? { date, armed: [] });
  if (current?.userId === userId) { void armTick(); redraw(); }
}
/** Sign-out (or a user change): Ready goes. No id: every teacher's on this device. */
export function clearReady(userId?: string) {
  const s = ls();
  if (!s) return;
  try {
    if (userId) { s.removeItem(READY_PREFIX + userId); return; }
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith(READY_PREFIX)) keys.push(k); }
    for (const k of keys) s.removeItem(k);
  } catch { /* nothing to clear */ }
}
function updateReady(userId: string, date: string, fn: (r: ReadyRecord) => void) {
  const r = readyFor(userId, date);
  if (!r) return;
  fn(r);
  writeRaw(userId, r);
}

// ------------------------------------------------------------ the session

export interface DayDeps {
  lessons(date: string): Promise<LessonLike[]>;
  window(): Promise<WindowMinutes>;
  switchOn(classId: string): Promise<boolean>;
  now(): number;
  /** false in tests: armTick is called by hand. */
  timer?: boolean;
}
interface Day {
  deps: DayDeps;
  date: string;
  lessons: LessonLike[] | null;
  lessonsAt: number;
  lessonsFailed?: boolean;
  w: WindowMinutes;
  switches: Map<string, { on: boolean; at: number }>;
  arming: boolean;
  retryAt: number;
  lastArmed: string | null;
  next: { sessionId: string; className: string; at: string } | null;
  problem: string | null;
  timer: ReturnType<typeof setInterval> | null;
  interrupted: boolean;
  prepareAt: number;
  /** R5-1: failed arm attempts that were not a stated refusal, and what to say meanwhile. */
  armAttempts: number;
  notArmed: string | null;
  /** R5-1: a lesson the server refused today (not over yet): said until it is over. */
  refusal: { className: string; reason: string } | null;
  /** R5-2: the ARMED lesson's own start of capture (the next lesson's is in `next`). */
  armedAt: { sessionId: string; className: string; at: string; since?: number } | null;
  /** 1 Dec 2026 (lesson highlights): the lesson captured now; once it stops, the "Highlights ready" line follows it. */
  capturingSession?: string | null;
}

interface Session {
  userId: string; rec: RecorderLike; label: string; attached: number; state: RecorderState; offs: (() => void)[];
  pending: number; contextRunning: boolean | null; devicesOk: boolean | null; day: Day | null;
  /** 10 Dec 2026: microphones that stopped during this lesson and are not back ("teacher", "room"). */
  micsGone: string[];
  /** boot: kept until the day is started (prepare() moves the state before the lessons are known). */
  holding: boolean;
  /**
   * 20 Nov 2026: this teacher's finished recordings whose audio is still only
   * partly on the server, held on this laptop and being sent (not the lesson
   * being captured). Shown on the screen and the bar; the engine is kept while any.
   */
  held: Unfinished[];
  /** The laptop has been looked at at least once (until then "not here" cannot be said). */
  heldChecked: boolean;
  /** Every recording this session has seen held here: once sent it is never called "on another laptop". */
  everHeld: Set<string>;
  /** The last upload report per recording. */
  progress: Map<string, UploadProgress>;
  /** 23 Nov 2026: what the engine said about resuming after a reload (shown for RESUMED_SHOW_MS once resumed). */
  resume: { status: "resuming" | "resumed" | "not_resumed"; gapSec?: number; reason?: string; at: number } | null;
  refreshing: boolean; refreshAgain: boolean; lastRefresh: number; refreshTimer: ReturnType<typeof setTimeout> | null;
}
let current: Session | null = null;
let unhookSignOut: (() => void) | null = null;

export interface BarExtra {
  /** Ready pressed and a lesson still to come today. */
  next?: { className: string; at: string } | null;
  /** Why the next lesson will NOT be armed (said loudly). */
  problem?: string | null;
  /** The browser wants one click before sound (after a reload). */
  needsClick?: boolean;
  /** 10 Dec 2026: microphones that stopped while recording and are not back ("teacher", "room"). */
  micsGone?: string[];
  /** A full-screen page hides the recorder screen's own bar: draw this one even then. */
  fullscreen?: boolean;
  /** The page was reloaded while capturing. */
  interrupted?: boolean;
  /** R5-2: when the armed lesson starts recording. */
  armedAt?: string | null;
  /** R5-1: arming has not been confirmed yet; retrying (the reason). */
  notArmed?: string | null;
  /** R5-1: the server refused a lesson of today (final). */
  refusal?: { className: string; reason: string } | null;
  /**
   * 19 Nov 2026: still armed well after the armed lesson's capture should have
   * begun - in the field, the browser holding the microphones until the page
   * had focus. Said loudly: the teacher must click the page.
   */
  startOverdue?: boolean;
  /** 19 Nov 2026: false = armed, the microphones not opened yet (the browser opens them only once the page has focus). */
  micsOpen?: boolean | null;
  /** 20 Nov 2026: earlier recordings of this teacher still being sent from this laptop. */
  sending?: SendingView | null;
  /** 20 Nov 2026: said for a while once they have all reached the server. */
  saved?: string | null;
  /**
   * 23 Nov 2026: the page was reloaded while capturing. "resuming": the
   * microphones are being opened again; "resumed": said for a while after
   * (gapSec without audio); "not_resumed": it could not go on (reason).
   */
  resume?: { status: "resuming" | "resumed" | "not_resumed"; gapSec?: number; reason?: string } | null;
  /** 30 Nov 2026: a lesson's recording window is open now and nothing is being captured (offers "Start recording now"). */
  lessonNow?: boolean;
  /** 31 Dec 2026: a lesson is at least 2 minutes in with no recording. */
  unrecorded?: { className: string; minutesIn: number } | null;
  /** 31 Dec 2026: reading today's timetable failed with no cached copy on this laptop. */
  lessonsFailed?: boolean;
  /** 1 Dec 2026 (lesson highlights): the lesson being captured, from the day state (never from the label). */
  captureSessionId?: string | null;
}

/** What the bar and the screen say about earlier recordings still on this laptop. */
export interface SendingView { count: number; dates: string[]; onServer: number; total: number; offline: boolean; problem: string | null }

/** Pure: the sending bar (no "Allow sound": sending needs no sound). */
export function sendingText(v: SendingView): { text: string; alert: boolean } {
  const which = v.dates.length ? `the recording of ${v.dates.join(" and ")}` : v.count === 1 ? "an earlier recording" : `${v.count} earlier recordings`;
  if (v.offline) return { text: `Not all of ${which} is on the school server yet - waiting for the internet. Keep this tab open.`, alert: true };
  if (v.problem) return { text: `Not all of ${which} is on the school server yet: ${v.problem}. Open the recorder.`, alert: true };
  const pieces = v.total > 0 ? ` (${v.onServer} of ${v.total} pieces there)` : "";
  return { text: `Sending ${which} to the school server${pieces} - keep this tab open`, alert: false };
}
export interface BarModel { show: boolean; text: string; redDot: boolean; alert: boolean; stop: boolean; allowSound: boolean; /** 30 Nov 2026: the "Start recording now" button. */ startNow: boolean;
  /** 1 Dec 2026 (lesson highlights): the lesson whose who's-speaking strip rides on the bar (recording or stalled, lesson known). */ speakers: { sessionId: string } | null }

/**
 * What the floating bar says (show false = not drawn). Pure. `speakers` is added to whatever the bar says, while
 * recording or stalled and the lesson being captured is known: nothing else about the bar depends on it.
 */
export function floatingBarModel(state: RecorderState, label: string, attached: boolean, extra: BarExtra = {}): BarModel {
  const m = barText(state, label, attached, extra);
  const sid = extra.captureSessionId;
  return m.show && sid && (state === "recording" || state === "stalled") ? { ...m, speakers: { sessionId: sid } } : m;
}

/** How long the opened bar stays open without a touch when all is well. */
export const BAR_FOLD_MS = 8_000;
/** How long a hidden warning stays folded before opening again while the same problem goes on. */
export const BAR_REOPEN_MS = 2 * 60_000;

export type BarFoldEvent = "open" | "touch" | "hide";
export type BarFoldIcon = "dot" | "clock" | "warning";

export interface BarFoldMemory {
  /** Last teacher open/touch timestamp while calm (`null` = folded). */
  touchedAt: number | null;
  /** Ongoing problem identity (`null` = no active problem). */
  alertKey: string | null;
  /** When the teacher hid the current ongoing problem (`null` = not hidden). */
  hiddenAt: number | null;
}

export const EMPTY_BAR_FOLD: BarFoldMemory = { touchedAt: null, alertKey: null, hiddenAt: null };

export interface BarFoldDecision {
  show: boolean;
  folded: boolean;
  icon: BarFoldIcon;
  /** Timestamp (ms) when the bar folds or reopens by itself, or `null` when no timer is due. */
  changeAt: number | null;
  memory: BarFoldMemory;
}

function alertIdentity(text: string): string {
  return text.replace(/\bis \d+ min in\b/g, "is N min in");
}

/**
 * Pure: decides whether the recording bar is folded (small round corner button) or open (full bar), and which icon
 * the folded button shows. Calm states (`alert: false`) start folded and fold again BAR_FOLD_MS after the last touch
 * or on "hide". Problem states (`alert: true`) open by themselves, stay open until the problem ends or the teacher
 * hides them, leave a red warning button while hidden, reopen after BAR_REOPEN_MS, and open at once on a new problem.
 */
export function floatingBarFold(
  m: Pick<BarModel, "show" | "alert" | "redDot" | "text">,
  prev: BarFoldMemory = EMPTY_BAR_FOLD,
  nowMs = 0,
  event?: BarFoldEvent,
): BarFoldDecision {
  if (!m.show) {
    return { show: false, folded: false, icon: "clock", changeAt: null, memory: EMPTY_BAR_FOLD };
  }
  if (m.alert) {
    const key = alertIdentity(m.text);
    const sameProblem = prev.alertKey === key;
    let hiddenAt = sameProblem ? prev.hiddenAt : null;
    if (hiddenAt !== null && nowMs - hiddenAt >= BAR_REOPEN_MS) hiddenAt = null;
    if (event === "hide") hiddenAt = nowMs;
    else if (event === "open") hiddenAt = null;
    const folded = hiddenAt !== null;
    return {
      show: true,
      folded,
      icon: "warning",
      changeAt: folded ? hiddenAt! + BAR_REOPEN_MS : null,
      memory: { touchedAt: null, alertKey: key, hiddenAt },
    };
  }
  let touchedAt = prev.alertKey !== null ? null : prev.touchedAt;
  if (touchedAt !== null && nowMs - touchedAt >= BAR_FOLD_MS) touchedAt = null;
  if (event === "hide") touchedAt = null;
  else if (event === "open") touchedAt = nowMs;
  else if (event === "touch" && touchedAt !== null) touchedAt = nowMs;
  const folded = touchedAt === null;
  return {
    show: true,
    folded,
    icon: m.redDot ? "dot" : "clock",
    changeAt: folded ? null : touchedAt! + BAR_FOLD_MS,
    memory: { touchedAt, alertKey: null, hiddenAt: null },
  };
}

function barText(state: RecorderState, label: string, attached: boolean, extra: BarExtra): BarModel {
  const off: BarModel = { show: false, text: "", redDot: false, alert: false, stop: false, allowSound: false, startNow: false, speakers: null };
  const now = !!extra.lessonNow;
  if (attached && !extra.fullscreen) return off;
  const what = label ? ` - ${label}` : "";
  const bar = (text: string, o: Partial<BarModel> = {}): BarModel => ({ ...off, show: true, text, allowSound: !!extra.needsClick, ...o });
  const refused = (r: { className: string; reason: string }) => bar(`This lesson will NOT be recorded: ${r.reason} - ${r.className}`, { alert: true, allowSound: false });
  const r = extra.resume;
  switch (state) {
    case "recording":
      if (r?.status === "resumed") return bar(`Recording${what} - RESUMED after the page reloaded (${r.gapSec ?? 0} s without audio)`, { redDot: true, stop: true });
      if (extra.micsGone?.length) {
        const which = extra.micsGone.includes("teacher") && extra.micsGone.includes("room") ? "BOTH MICROPHONES" : extra.micsGone.includes("teacher") ? "THE TEACHER'S MICROPHONE" : "THE ROOM MICROPHONE";
        return bar(`Recording${what} - ${which} STOPPED: check ${which === "BOTH MICROPHONES" ? "their USB plugs" : "its USB plug or receiver"}`, { redDot: true, stop: true, alert: true });
      }
      return bar(`Recording${what}`, { redDot: true, stop: true });
    case "stalled":
      if (r?.status === "resuming") return bar(`RESUMING THE RECORDING${what} - the page was reloaded. Click anywhere on this page if it does not say Recording in a few seconds`, { alert: true, stop: true });
      return bar(`NOT RECORDING - the audio stopped${what} - click anywhere on this page`, { alert: true, stop: true });
    case "starting": return bar(`Recording${what} - saved on this laptop, sent to the school server by itself`, { stop: true });
    case "armed":
      if (extra.needsClick) return bar(now ? `NOT RECORDING${what} - press Start recording now` : `NOT READY - click "Allow sound" so this lesson is recorded${what}`, { alert: true, startNow: now });
      if (extra.unrecorded) return bar(`NOT RECORDING - ${extra.unrecorded.className} is ${extra.unrecorded.minutesIn} min in with no recording - press Start recording now`, { alert: true, startNow: true });
      if (extra.startOverdue) return bar(`NOT RECORDING YET${what} - press Start recording now; if it still does not start, open the recorder to see why`, { alert: true, startNow: true });
      if (extra.micsOpen === false) return bar(`Armed${what} - click anywhere on this page once before ${extra.armedAt ?? "the lesson's start"} so the browser lets the recorder open the microphones`, { startNow: now });
      return bar(`Armed${what} - recording starts at ${extra.armedAt ?? "the lesson's start"} by itself`);
    case "stopping": case "uploading": case "finalizing":
      if (extra.refusal) return refused(extra.refusal);
      if (extra.next && extra.problem) return bar(`NOT armed: ${extra.problem} - open the recorder`, { alert: true, startNow: now });
      if (extra.next && extra.notArmed) return bar(`Not armed yet - retrying (${extra.notArmed}) - ${extra.next.className}`, { alert: true, startNow: now });
      if (r?.status === "not_resumed") return bar(`The page was reloaded during the lesson and the recording could NOT go on (${r.reason ?? "unknown reason"}): the part recorded is being saved - keep this tab open`, { alert: true });
      return bar(extra.interrupted ? "The page was reloaded during the lesson: the recording so far is being saved - keep this tab open" : "Saving the recording - you can leave: keep this tab open and the laptop open, on power");
    default:
      if (extra.refusal) return refused(extra.refusal);
      if (extra.lessonsFailed) return bar("Today's lessons could not be loaded - retrying by itself. Check the internet or open the recorder.", { alert: true, allowSound: false });
      if (extra.unrecorded && !extra.notArmed) {
        if (extra.problem) return bar(`NOT RECORDING - ${extra.unrecorded.className} is ${extra.unrecorded.minutesIn} min in (${extra.problem}) - open the recorder`, { alert: true, startNow: true });
        return bar(`NOT RECORDING - ${extra.unrecorded.className} is ${extra.unrecorded.minutesIn} min in with no recording - press Start recording now`, { alert: true, startNow: true });
      }
      if (!extra.next && extra.sending) { const t = sendingText(extra.sending); return bar(t.text, { alert: t.alert, allowSound: false }); }
      if (!extra.next && extra.saved) return bar(extra.saved, { allowSound: false });
      if (!extra.next) return off;
      if (extra.problem) return bar(`NOT armed: ${extra.problem} - open the recorder`, { alert: true, startNow: now });
      if (extra.notArmed) return bar(`Not armed yet - retrying (${extra.notArmed}) - ${extra.next.className} should record from ${extra.next.at}`, { alert: true, startNow: now });
      if (extra.needsClick) return bar(now ? `NOT RECORDING - ${extra.next.className} - press Start recording now` : `Ready for today - click "Allow sound" so ${extra.next.className} can be recorded at ${extra.next.at}`, { alert: true, startNow: now });
      return bar(`Ready for today - ${extra.next.className} records from ${extra.next.at} by itself. Keep this tab open.`);
  }
}

/** The engine this user already has (the screen re-attaches to it), or null. Another user's is ended first. */
export function sessionFor(userId: string): RecorderLike | null {
  if (current && current.userId !== userId) void endSession();
  return current?.rec ?? null;
}

/** A new engine for this user: owned here from now on. */
export function adopt(userId: string, rec: RecorderLike) {
  if (current && current.rec !== rec) void endSession();
  const s: Session = { userId, rec, label: "", attached: 0, state: rec.state, offs: [], pending: 0, contextRunning: null, devicesOk: null, day: null, holding: false, micsGone: [],
    held: [], heldChecked: false, everHeld: new Set(), progress: new Map(), resume: null, refreshing: false, refreshAgain: false, lastRefresh: 0, refreshTimer: null };
  s.offs.push(rec.on("state", ({ state }) => { s.state = state; onState(s); redraw(); maybeEnd(); }));
  s.offs.push(rec.on("upload", (p) => { s.pending = p?.pending ?? 0; if (p?.recordingId) s.progress.set(p.recordingId, p); requestRefresh(s); redraw(); maybeEnd(); }));
  s.offs.push(rec.on("recovered", () => { void refreshHeld(s); }));
  // 10 Dec 2026 (audit of the recording chain; SKY 1, 8 Dec: the teacher's microphone was gone for 52 minutes and
  // only the recorder screen said so): a microphone that stops is said on the bar of every page until it is back.
  s.offs.push(rec.on("health", (h: any) => {
    const track = typeof h?.track === "string" ? h.track : null;
    if (!track) return;
    if (h.kind === "device_unplugged" || h.kind === "device_lost") { if (!s.micsGone.includes(track)) { s.micsGone = [...s.micsGone, track]; redraw(); } }
    else if (h.kind === "device_restored" && s.micsGone.includes(track)) { s.micsGone = s.micsGone.filter((t) => t !== track); redraw(); }
  }));
  // 23 Nov 2026: a reload during a lesson resumes it; said on the bar of every page.
  s.offs.push(rec.on("resume", (e) => {
    s.resume = { status: e.status, gapSec: e.gapMs !== undefined ? Math.round(e.gapMs / 1000) : undefined, reason: e.reason, at: Date.now() };
    if (e.status === "resumed" && typeof setTimeout !== "undefined") setTimeout(redraw, RESUMED_SHOW_MS + 500);
    redraw();
  }));
  hookWakeClick();
  current = s;
  unhookSignOut?.();
  unhookSignOut = registerSignOutHook(async () => {
    if (!current) return true;
    if (CAPTURING_STATES.includes(current.state)) {
      if (typeof window !== "undefined") window.alert("A lesson is being recorded. Stop it before signing out.");
      return false;
    }
    const held = await current.rec.heldAudio().catch(() => []);
    if (held.length && typeof window !== "undefined" && !window.confirm(`${held.length} recording${held.length === 1 ? " has" : "s have"} not reached the school server yet. They stay on this laptop and are sent when you sign in here again. Sign out now?`)) return false;
    const uid = current.userId;
    await current.rec.signOut().catch(() => null);
    clearReady(uid);
    teardown();
    return true;
  });
}

/** How long "RESUMED after the page reloaded" stays on the bar. */
export const RESUMED_SHOW_MS = 60_000;

/** 23 Nov 2026: what to say about a resume now (null once it is old news). Pure. */
export function resumeView(r: Session["resume"], nowMs: number): BarExtra["resume"] {
  if (!r) return null;
  if (r.status === "resumed" && nowMs - r.at > RESUMED_SHOW_MS) return null;
  return { status: r.status, gapSec: r.gapSec, reason: r.reason };
}

/**
 * 23 Nov 2026: after a reload the browser may hold sound back until the page
 * is clicked. Any click or key on ANY page, while the recorder is not
 * hearing anything, is used to let the sound run (no special button to find).
 */
let wakeHooked = false;
/**
 * The browser is holding sound back, as far as anyone knows: the last prepare() said so and the engine's audio is
 * not running now (10 Dec 2026: it can start by itself once the microphones are open, with no click).
 */
function soundHeld(s: Session): boolean { return s.contextRunning === false && s.rec.soundRunning !== true; }
function hookWakeClick() {
  if (wakeHooked || typeof document === "undefined") return;
  wakeHooked = true;
  const wake = () => {
    const c = current;
    if (!c) return;
    if (c.state === "stalled" || soundHeld(c)) void allowSound();
  };
  document.addEventListener("pointerdown", wake, true);
  document.addEventListener("keydown", wake, true);
}

/** What the last prepare() found (the screen's click, or boot after a reload). */
export function setPrepared(p: { contextRunning: boolean; devicesOk: boolean }) {
  if (!current) return;
  current.contextRunning = p.contextRunning;
  current.devicesOk = p.devicesOk;
  redraw();
  void armTick();
}

/** The day's lessons are armed from here. Idempotent: the screen and boot both call it. */
export function startDay(deps: DayDeps) {
  const s = current;
  if (!s) return;
  s.holding = false;
  if (s.day) { s.day.deps = deps; void armTick(); return; }
  const now = deps.now();
  const d: Day = {
    deps, date: hanoiDate(now), lessons: null, lessonsAt: 0, w: DEFAULT_MINUTES, switches: new Map(), arming: false, retryAt: 0,
    lastArmed: null, next: null, problem: null, timer: null, interrupted: false, prepareAt: 0,
    armAttempts: 0, notArmed: null, refusal: null, armedAt: null,
  };
  // A page that died while a lesson was capturing: the rest of that lesson is armed again
  // (the engine finishes the part already recorded). One the teacher Stopped stays done.
  const r = readyFor(s.userId, d.date);
  // 23 Nov 2026: the engine resumed it (recover({ resume: true })): it is still this lesson's recording.
  if (r?.capturing && CAPTURING_STATES.includes(s.state)) d.lastArmed = r.capturing;
  else if (r?.capturing && !CAPTURING_STATES.includes(s.state)) {
    const sid = r.capturing;
    updateReady(s.userId, d.date, (x) => { x.armed = x.armed.filter((a) => a !== sid); x.capturing = null; });
    d.interrupted = true;
  }
  s.day = d;
  if (deps.timer !== false && typeof setInterval !== "undefined") d.timer = setInterval(() => void armTick(), 5000);
  void armTick();
}

/**
 * One pass of the arming rule (every 5 s): the first lesson today that is not
 * over and not already armed today; armed once its arm window opens, with the
 * back-to-back stop at the next lesson's start. Exported for tests.
 */
export async function armTick(): Promise<void> {
  const s = current, d = s?.day;
  if (!s || !d || d.arming) return;
  const now = d.deps.now();
  const date = hanoiDate(now);
  if (date !== d.date) { d.date = date; d.lessons = null; d.interrupted = false; }
  const ready = readyFor(s.userId, date);
  if (!ready) { if (d.next || d.problem) { d.next = null; d.problem = null; redraw(); } return; }
  d.arming = true;
  try {
    if (!d.lessons || now - d.lessonsAt > 60_000) {
      try { d.lessons = await readLessons(d, s.userId, date); d.lessonsAt = now; }
      catch { if (!d.lessons) return; }
    }
    if (current !== s) return;
    if (isBusy(s.state) && d.lastArmed && !s.label) { const l = (d.lessons ?? []).find((x) => x.sessionId === d.lastArmed); if (l) s.label = l.className; }
    // R5-1: a lesson the server refused today stays said, until it is over.
    const refusedNow = (d.lessons ?? []).find((l) => ready.refused?.[l.sessionId] && lessonPhase(l, now, d.w) !== "over");
    d.refusal = refusedNow ? { className: refusedNow.className, reason: ready.refused![refusedNow.sessionId] } : null;
    if (d.armedAt && !(d.lessons ?? []).some((l) => l.sessionId === d.armedAt!.sessionId && lessonPhase(l, now, d.w) !== "over")) d.armedAt = null;
    // 30 Nov 2026 (Mars): a lesson armed today whose recording never started (the microphones were not opened,
    // then the page reloaded) is still to do: the engine kept its armed row and arm() takes it up again. Before
    // this, a reload left it armed on the server with nothing to start it, and the engine was disposed.
    let stillArmed: string[] = [];
    if (!isBusy(s.state) && s.rec.armedSessions) { try { stillArmed = await withTimeout(s.rec.armedSessions(), CALL_LIMIT_MS); } catch { /* none known */ } }
    if (current !== s) return;
    // The first lesson not over, not armed today (or armed and never started), and not switched off (a switched-off class is skipped calmly).
    let todo = (d.lessons ?? []).filter((l) => !ready.armed.includes(l.sessionId) || stillArmed.includes(l.sessionId));
    let lesson: LessonLike | null = null;
    for (;;) {
      lesson = pickLesson(todo, now, d.w);
      if (!lesson) break;
      let sw = d.switches.get(lesson.classId);
      if (!sw || now - sw.at > 60_000) {
        try {
          const on = await withTimeout(d.deps.switchOn(lesson.classId), CALL_LIMIT_MS);
          sw = { on, at: now };
          d.switches.set(lesson.classId, sw);
          writeCachedLessons(s.userId, date, { switches: { [lesson.classId]: on } });
        } catch { /* keep the last or cached answer */ }
      }
      if (!sw || sw.on) break;
      const skip = lesson.sessionId;
      todo = todo.filter((l) => l.sessionId !== skip);
    }
    if (current !== s) return;
    d.next = lesson ? { sessionId: lesson.sessionId, className: lesson.className, at: addMinutes(lesson.startTime, -d.w.preRoll) } : null;
    d.problem = null;
    if (!lesson) return;
    if (!isBusy(s.state)) s.label = lesson.className;
    if (s.rec.durable === false) { d.problem = "this browser cannot keep recordings safely"; return; }
    const phase = lessonPhase(lesson, now, d.w);
    if (phase !== "arming" && phase !== "capturing") return;
    // Microphones and sound are checked again before arming, not trusted from the morning.
    if ((s.devicesOk !== true || s.contextRunning !== true) && now - d.prepareAt > 30_000) {
      d.prepareAt = now;
      try { const p = await withTimeout(s.rec.prepare(), CALL_LIMIT_MS); s.contextRunning = p.contextRunning; s.devicesOk = p.devices.status === "ok"; } catch { /* said by the engine */ }
    }
    if (s.devicesOk === false) { d.problem = "a microphone is not plugged in"; return; }
    if (s.devicesOk !== true) return;
    // 10 Dec 2026 (audit of the recording chain): sound the browser holds back no longer stops the arming. Before,
    // a page reloaded with no click after it armed nothing until someone clicked (Mars, 9 Dec: reloaded 19:28,
    // armed 19:36 on the first click; 6 of 9 lessons that week began 6 to 66 minutes late). The engine opens the
    // microphones first and makes its audio anew while they are live, which Chrome lets run with no click
    // (docs/evidence/C2-capture-core.md, "Arm and start WITHOUT a click"). Never silent: the bar keeps asking
    // for the click, as an alert, until the engine's audio runs (soundHeld).
    if (!CAN_ARM.includes(s.state) || now < d.retryAt) return;
    const next = nextAfter(lesson, d.lessons ?? [], d.w);
    const stopAt = next ? lessonTimes(next, d.w).start : undefined;
    try {
      await withTimeout(s.rec.arm({ sessionId: lesson.sessionId, classId: lesson.classId, className: lesson.className, date: lesson.date, startTime: lesson.startTime, endTime: lesson.endTime, status: lesson.status ?? undefined }, { stopAt }), 2 * CALL_LIMIT_MS + 10_000);
      d.lastArmed = lesson.sessionId; d.retryAt = 0; d.armAttempts = 0; d.notArmed = null;
      d.armedAt = { sessionId: lesson.sessionId, className: lesson.className, at: addMinutes(lesson.startTime, -d.w.preRoll), since: serverNow(s) };
      s.label = lesson.className;
      updateReady(s.userId, date, (x) => { if (!x.armed.includes(lesson.sessionId)) x.armed.push(lesson.sessionId); });
    } catch (e) {
      const err = e as RecorderError;
      if (err?.code === "server_refused" && !!err.refusal && FINAL_ARM_REFUSALS.includes(err.refusal)) {
        // A refusal the server STATED: this lesson is done for today, and the teacher is told why, loudly.
        // 8 Dec 2026 (Jupiter): except "the lesson is over" - nothing is left to record, so nothing is said.
        if (err.refusal === "window_closed") {
          updateReady(s.userId, date, (x) => { if (!x.armed.includes(lesson.sessionId)) x.armed.push(lesson.sessionId); });
          d.armAttempts = 0; d.notArmed = null;
          return;
        }
        const reason = refusalView(err.refusal).title;
        updateReady(s.userId, date, (x) => {
          if (!x.armed.includes(lesson.sessionId)) x.armed.push(lesson.sessionId);
          x.refused = { ...(x.refused ?? {}), [lesson.sessionId]: reason };
        });
        d.refusal = { className: lesson.className, reason };
        d.armAttempts = 0; d.notArmed = null;
      } else {
        // Anything else is retried with backoff (as the Start is) for as long as the lesson lasts, and said meanwhile.
        d.armAttempts += 1;
        d.retryAt = now + backoffDelay(d.armAttempts, { maxMs: 60000 });
        if (err?.code === "storage_low" || err?.code === "not_durable") d.problem = String(err.message).replace(/^Not armed:\s*/i, "");
        else if (err?.code === "server_refused" && err.refusal === "already_live") { d.notArmed = ALREADY_LIVE_NOTE; d.retryAt = now + 15_000; }
        else d.notArmed = err?.code === "offline" ? "no connection" : "the school server has not confirmed it";
      }
    }
  } finally {
    d.arming = false;
    redraw();
    maybeEnd();
  }
}

function onState(s: Session) {
  const d = s.day;
  if (!d) return;
  const date = d.date;
  if (CAPTURING_STATES.includes(s.state) && d.lastArmed) updateReady(s.userId, date, (x) => { x.capturing = d.lastArmed; });
  else if (SAVING_STATES.includes(s.state) || s.state === "complete" || s.state === "abandoned" || s.state === "error") {
    const cleanFinish = SAVING_STATES.includes(s.state) || s.state === "complete";
    updateReady(s.userId, date, (x) => {
      const doneId = x.capturing ?? (cleanFinish ? d.lastArmed : null);
      if (cleanFinish && doneId) x.finished = [...new Set([...(x.finished ?? []), doneId])];
      if (x.capturing) x.capturing = null;
    });
  }
  trackStopped(s, d);
  if (!CAPTURING_STATES.includes(s.state) && s.micsGone.length) s.micsGone = [];   // the next lesson opens its microphones anew
  if (!CAPTURING_STATES.includes(s.state) && s.state !== "armed") void armTick();   // back-to-back: the next lesson at once
}

/** 1 Dec 2026 (lesson highlights): remembers the lesson that was captured, and says when it has stopped. Never throws. */
function trackStopped(s: Session, d: Day) {
  try {
    if (CAPTURING_STATES.includes(s.state)) { const sid = capturingSessionId(s); if (sid) d.capturingSession = sid; return; }
    const ended = SAVING_STATES.includes(s.state) || s.state === "complete" || s.state === "abandoned" || s.state === "error";
    if (ended && d.capturingSession) {
      const sessionId = d.capturingSession;
      d.capturingSession = null;
      publishStrip({ stopped: { sessionId, userId: s.userId, at: Date.now() } });
    }
  } catch { /* the highlights line is optional */ }
}

/** The bar's "Allow sound" button, or the screen's click: resumes sound inside the click. */
export async function allowSound() {
  const s = current;
  if (!s) return;
  try { const p = await s.rec.prepare(); s.contextRunning = p.contextRunning; s.devicesOk = p.devices.status === "ok"; } catch { /* said by the engine */ }
  redraw();
  void armTick();
}

/**
 * Owner, 30 Nov 2026 (Mars): "Start recording now", the teacher's own click, on the bar of any page, on the
 * recorder screen and on Recorded in class. The lesson was armed, the microphones were not opened (the window was
 * not in front) and nothing said so where the teacher was looking. The click lets the sound run (inside it), then
 * begins the armed lesson's capture at once, or arms the lesson whose window is open now and starts it: also one
 * marked "armed today" that never recorded, or one the teacher stopped (a new recording for the rest of the lesson;
 * the server decides whether it may). Returns what to tell the teacher when it could not start (null = started or
 * starting).
 */
export async function startRecordingNow(): Promise<string | null> {
  const s = current;
  if (!s) return "The recorder is not running in this tab: open the recorder.";
  if (CAPTURING_STATES.includes(s.state)) return null;
  try { const p = await s.rec.prepare(); s.contextRunning = p.contextRunning; s.devicesOk = p.devices.status === "ok"; } catch { /* said by the engine */ }
  redraw();
  if (current !== s) return "The recorder restarted: press Start recording now again.";
  if (s.devicesOk === false) return "A microphone is not plugged in: plug it in, or run the microphone check on the recorder.";
  if (s.state === "armed") {
    if (s.rec.startNow?.()) return null;
    return s.day?.armedAt ? `Armed: it starts by itself at ${s.day.armedAt.at}.` : "Armed: it starts by itself at the lesson's start.";
  }
  const d = s.day;
  if (!d) return "Open the recorder and press Ready for today.";
  const now = d.deps.now();
  const date = hanoiDate(now);
  if (!d.lessons || date !== d.date) {
    try { d.date = date; d.lessons = await readLessons(d, s.userId, date); d.lessonsAt = now; }
    catch { return "Today's lessons could not be read: check the internet and try again."; }
  }
  // The lesson on now: of those whose window is open, the one that started last (back-to-back, the earlier one is in its grace).
  const lesson = (d.lessons ?? []).filter((l) => !/cancel/i.test(l.status ?? "") && lessonPhase(l, now, d.w) === "capturing")
    .sort((a, b) => lessonTimes(b, d.w).start - lessonTimes(a, d.w).start)[0];
  if (!lesson) return "No lesson is on now: recording starts by itself 5 minutes before the next one.";
  // The teacher's click outranks "armed today": this lesson is to be armed and started now.
  const r = readyFor(s.userId, date) ?? { date, armed: [] };
  r.armed = r.armed.filter((x) => x !== lesson.sessionId);
  if (r.finished) r.finished = r.finished.filter((x) => x !== lesson.sessionId);
  if (r.refused) delete r.refused[lesson.sessionId];
  writeRaw(s.userId, r);
  d.retryAt = 0; d.prepareAt = 0; d.refusal = null; d.notArmed = null;
  for (let i = 0; i < 50 && d.arming; i++) await new Promise((res) => setTimeout(res, 100));
  await armTick();
  if (current !== s) return "The recorder restarted: press Start recording now again.";
  const after = s.state as RecorderState;   // armTick moved it (TypeScript still holds the earlier test)
  if (CAPTURING_STATES.includes(after)) return null;
  if (after === "armed") return s.rec.startNow?.() === false ? "Armed, but the microphones did not open yet: click anywhere on this page." : null;
  return d.refusal ? `Not recorded: ${d.refusal.reason}.` : d.problem ? `Not started: ${d.problem}.` : d.notArmed ? `Not started yet (${d.notArmed}): it keeps trying.`
    : s.contextRunning !== true ? "The browser has not allowed sound: click Start recording now again." : "Not started: open the recorder to see why.";
}

export function setLessonLabel(label: string) { if (current) { current.label = label; redraw(); } }

/** The recorder screen is showing this engine. */
export function attachScreen() { if (current) { current.attached += 1; redraw(); } }

/** The recorder screen went away: the engine carries on if it is busy or a lesson is waiting. */
export function detachScreen() {
  if (!current) return;
  current.attached = Math.max(0, current.attached - 1);
  redraw();
  maybeEnd();
}

/** For tests and the screen: what the session holds. */
export interface HeldView { recordingId: string; sessionDate: string; onServer: number; total: number; offline: boolean; problem: string | null; finishing: boolean }
export function sessionState(): { userId: string; state: RecorderState; attached: number; next: Day["next"]; problem: string | null; pending: number; notArmed: string | null; refusal: Day["refusal"]; armedAt: Day["armedAt"]; startOverdue: boolean;
  held: HeldView[]; localIds: string[] | null; saved: string | null; resume: Session["resume"] } | null {
  const c = current;
  return c ? { userId: c.userId, state: c.state, attached: c.attached, next: c.day?.next ?? null, problem: c.day?.problem ?? null, pending: c.pending,
    notArmed: c.day?.notArmed ?? null, refusal: c.day?.refusal ?? null, armedAt: c.day?.armedAt ?? null, startOverdue: startOverdue(c),
    held: heldViews(c), localIds: c.heldChecked ? [...c.everHeld] : null, saved: savedText(c.userId), resume: c.resume } : null;
}

// ------------------------------------------------------------ earlier recordings still on this laptop (20 Nov 2026)
//
// Field: the teacher signed in the next day on the laptop that held 48 minutes
// of a lesson; the recorder page sent it in three minutes and said nothing -
// it shows the upload of the lesson being recorded only. These are said now,
// on the screen and on the bar of any page, and the engine starts sending
// them after sign-in on any page (RecorderBoot, through the hint below).
// Everything here is read from the pieces' records (engine.unfinished()),
// never their audio, so it can be asked every few seconds, even mid-lesson.

/** An own recording on this laptop not finished yet (engine.unfinished()). */
export interface Unfinished { recordingId: string; sessionDate: string; phase: string; total: number; confirmed: number; refused: number }

export const UNSENT_PREFIX = "hec-recorder-unsent:";
/** This teacher had a recording on this laptop not finished, last time the engine looked (a count; no names). */
export function unsentHint(userId: string): boolean {
  try { return Number(ls()?.getItem(UNSENT_PREFIX + userId) ?? 0) > 0; } catch { return false; }
}
function writeUnsentHint(userId: string, n: number) {
  try { if (n > 0) ls()?.setItem(UNSENT_PREFIX + userId, String(n)); else ls()?.removeItem(UNSENT_PREFIX + userId); } catch { /* */ }
}

/** Said for a while after a recording finished (or was given up), for the teacher whose it was. */
let lastSaved: { userId: string; text: string; until: number } | null = null;
const SAVED_SHOW_MS = 30_000;
function savedText(userId: string | null): string | null {
  return lastSaved && userId && lastSaved.userId === userId && Date.now() < lastSaved.until ? lastSaved.text : null;
}

/** Pure: what can still be sent from here, and what the server will not take more of. */
export function unfinishedState(u: Unfinished, p: Pick<UploadProgress, "pending" | "refused" | "halted" | "offline"> | undefined): { stuck: boolean; problem: string | null } {
  if (p?.halted) return { stuck: true, problem: "the school server will not take more of it" };
  const refused = Math.max(u.refused, p?.refused ?? 0);
  // Pieces refused for good and nothing else left to send: no amount of retrying finishes it.
  if (refused > 0 && u.total - u.confirmed - refused <= 0) return { stuck: true, problem: `the school server would not take ${refused} ${refused === 1 ? "piece" : "pieces"}` };
  return { stuck: false, problem: null };
}

/** Pure: the earlier recordings to say - finished on this laptop (or left mid-capture by a tab that died), not the lesson being captured, not given up. */
export function stillToSend(all: Unfinished[], capturingId: string | null): Unfinished[] {
  return all.filter((u) => u.recordingId !== capturingId && (u.phase === "stopped" || u.phase === "finalized" || u.phase === "capturing"));
}

function heldViews(s: Session): HeldView[] {
  return s.held.map((u) => {
    const p = s.progress.get(u.recordingId);
    const { problem } = unfinishedState(u, p);
    return { recordingId: u.recordingId, sessionDate: u.sessionDate, onServer: u.confirmed, total: u.total, offline: !!p?.offline, problem,
      finishing: u.total > 0 && u.confirmed === u.total };
  });
}
function sendingView(s: Session): SendingView | null {
  const v = heldViews(s);
  if (!v.length) return null;
  return { count: v.length, dates: [...new Set(v.map((x) => shortDate(x.sessionDate)))], onServer: v.reduce((n, x) => n + x.onServer, 0), total: v.reduce((n, x) => n + x.total, 0),
    offline: v.some((x) => x.offline), problem: v.find((x) => x.problem)?.problem ?? null };
}
/** The engine is kept (and comes up after sign-in) for what can still be sent; not for what the server refused for good. */
function sendable(s: Session): Unfinished[] {
  return s.held.filter((u) => !unfinishedState(u, s.progress.get(u.recordingId)).stuck);
}

/** The pieces' records are looked at every few seconds while anything moves, not after each piece. */
const REFRESH_EVERY_MS = 5000;
function requestRefresh(s: Session) {
  if (s.refreshTimer) return;
  const wait = Math.max(0, s.lastRefresh + REFRESH_EVERY_MS - Date.now());
  if (!wait || typeof setTimeout === "undefined") { void refreshHeld(s); return; }
  s.refreshTimer = setTimeout(() => { s.refreshTimer = null; void refreshHeld(s); }, wait);
}

async function refreshHeld(s: Session): Promise<void> {
  if (s.refreshing) { s.refreshAgain = true; return; }
  s.refreshing = true;
  s.lastRefresh = Date.now();
  try {
    const list = await Promise.resolve().then(() => (s.rec.unfinished ? s.rec.unfinished() : null)).catch(() => null);
    if (!list || current !== s) return;
    s.heldChecked = true;
    for (const u of list) s.everHeld.add(u.recordingId);
    const capturingId = CAPTURING_STATES.includes(s.state) ? s.rec.recordingId : null;
    const now = stillToSend(list, capturingId);
    // A recording that left the list: finished and removed from the laptop (Saved), when its
    // last report had nothing left, refused or halted. One the server gave up (abandoned) is said so.
    const saved: string[] = [], gaveUp: string[] = [];
    for (const before of s.held) {
      const after = list.find((u) => u.recordingId === before.recordingId);
      const p = s.progress.get(before.recordingId);
      if (after?.phase === "abandoned") {
        // A late-stopped recording whose every chunk reached the server IS saved and transcribed (20261130140000);
        // only one with unsent or refused pieces left behind is reported as given up.
        if (after.total > 0 && after.confirmed === after.total && after.refused === 0) saved.push(shortDate(before.sessionDate));
        else gaveUp.push(shortDate(before.sessionDate));
      } else if (!after && (!p || (p.pending === 0 && !p.refused && !p.halted))) {
        saved.push(shortDate(before.sessionDate));
      }
    }
    if (saved.length || gaveUp.length) {
      const text = gaveUp.length
        ? `The school server gave up the recording of ${[...new Set(gaveUp)].join(" and ")}: what did not reach it stays on this laptop. Tell the office.`
        : `Saved: all of the recording of ${[...new Set(saved)].join(" and ")} is on the school server.`;
      lastSaved = { userId: s.userId, text, until: Date.now() + SAVED_SHOW_MS };
      if (typeof setTimeout !== "undefined") setTimeout(redraw, SAVED_SHOW_MS + 500);
    }
    s.held = now;
    // The hint for the next sign-in: everything not finished here (including a prepared/armed lesson so a reload brings it back),
    // the lesson being captured too (a tab that dies mid-lesson leaves it), but not what the server gave up or refused for good.
    const armedCount = s.rec.armedSessions ? (await s.rec.armedSessions().catch(() => [])).length : (s.state === "armed" ? 1 : 0);
    writeUnsentHint(s.userId, armedCount + list.filter((u) => u.phase !== "abandoned" && !unfinishedState(u, s.progress.get(u.recordingId)).stuck).length);
  } finally {
    s.refreshing = false;
    if (s.refreshAgain) { s.refreshAgain = false; void refreshHeld(s); }
    redraw();
    maybeEnd();
  }
}

/** The screen's "Send now". */
export async function resendHeld(): Promise<void> {
  const s = current;
  if (!s) return;
  await s.rec.resend?.().catch(() => null);
  void refreshHeld(s);
}

export async function endSession() {
  const s = current;
  if (!s) return;
  teardown();
  await s.rec.dispose().catch(() => null);
}

function teardown() {
  const s = current;
  current = null;
  unhookSignOut?.(); unhookSignOut = null;
  for (const off of s?.offs ?? []) off();
  if (s?.day?.timer) clearInterval(s.day.timer);
  if (s?.refreshTimer) clearTimeout(s.refreshTimer);
  redraw();
}

/** Kept while busy, while uploads of any recording are pending, or while Ready waits for a lesson today. */
function keep(s: Session) {
  return s.holding || s.attached > 0 || isBusy(s.state) || s.pending > 0 || sendable(s).length > 0 || s.refreshing
    || !!(s.day && readyFor(s.userId, s.day.date) && (s.day.next || s.day.lessons === null || s.day.lessonsFailed || s.day.refusal || unrecordedNow(s)));
}
function maybeEnd() {
  if (current && !keep(current)) void endSession();
}

// ------------------------------------------------------------ boot and the signed-in user

let lastUser: string | null = null;

/**
 * The signed-in user as the auth state says (RecorderBoot). A change of user
 * or a sign-out that bypassed the guard (expiry, another tab) ends the
 * previous teacher's session and clears their Ready.
 */
export function followUser(userId: string | null) {
  if (lastUser && lastUser !== userId) {
    clearReady(lastUser);
    // Another teacher: theirs is ended (dispose() ends a capture properly). Signed out: ended
    // unless a lesson is being captured or saved - an expired token must not cut a lesson; the
    // server refuses what it must, and the audio stays on this laptop under its owner.
    if (current && current.userId !== userId && (userId !== null || !isBusy(current.state))) void endSession();
  } else if (userId !== null && current && current.userId !== userId) {
    // 1 Dec 2026: the teacher signed out while a lesson was still uploading (kept above), then ANOTHER account signed
    // in on this browser. lastUser was null by then, so nothing ended the first teacher's engine, and it went on
    // sending their uploads with the new account's sign-in: 484 confirms refused ("Not your recording") in 21 minutes,
    // and the lesson's upload stood still. The audio stays on this laptop and is sent when its teacher signs in again.
    void endSession();
  }
  lastUser = userId;
}

export interface BootDeps { userId: string; createRecorder(): Promise<RecorderLike>; day: DayDeps; /** For tests. */ recoverWaitMs?: number }
let booting: Promise<void> | null = null;

/** How long the day waits for earlier audio to be looked through before the next lesson is prepared. */
export const RECOVER_WAIT_MS = 45_000;
/**
 * Waits for `recover`, but never for ever (2 Jan 2027): a server that did not answer kept the page here, and the
 * day's lessons were never prepared. `recover` itself is not cut off: it goes on saving what it found.
 */
export function waitForRecover(p: Promise<unknown>, ms = RECOVER_WAIT_MS): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    p.then(() => { clearTimeout(t); resolve(); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/**
 * A page loaded (any page) with this teacher's Ready set for today, or with
 * a recording that was capturing when the page went: the engine is brought
 * back here, so the day's lessons still arm and the interrupted one is saved.
 */
export async function boot(deps: BootDeps): Promise<void> {
  if (current?.userId === deps.userId) { startDay(deps.day); return; }
  const r = readyFor(deps.userId, hanoiDate(deps.day.now()));
  // 20 Nov 2026: no Ready today, but audio of this teacher waits on this laptop: the engine comes up to send it.
  const sendOnly = !r && unsentHint(deps.userId);
  if (!r && !sendOnly) return;
  if (booting) return booting;
  booting = (async () => {
    try {
      const rec = await deps.createRecorder();
      // The recorder page made this teacher's engine meanwhile: that one stays (review, 20 Nov 2026).
      if (current?.userId === deps.userId) {
        await rec.dispose().catch(() => null);
        if (sendOnly) void refreshHeld(current); else startDay(deps.day);
        return;
      }
      if (current && current.userId !== deps.userId) await endSession();
      adopt(deps.userId, rec);
      if (current) current.holding = true;
      try {
        const p = await rec.prepare();
        setPrepared({ contextRunning: p.contextRunning, devicesOk: p.devices.status === "ok" });
      } catch {
        // Another tab holds the recorder (it arms there), or this browser cannot: nothing is armed from this tab.
        await endSession();
        return;
      }
      if (current?.rec !== rec) return;   // replaced while preparing
      // 23 Nov 2026: a lesson that was capturing when the page went carries on (same recording).
      await waitForRecover(rec.recover({ resume: true }), deps.recoverWaitMs).catch(() => null);
      if (current?.rec !== rec) return;
      if (sendOnly) {
        const armed = rec.armedSessions ? await rec.armedSessions().catch(() => []) : [];
        if (armed.length) {
          // A prepared lesson survived the reload even without Ready in storage: keep Ready and run the day.
          pressReady(deps.userId, hanoiDate(deps.day.now()));
          startDay(deps.day);
          return;
        }
        if (current) { current.holding = false; await refreshHeld(current); }
        return;
      }
      startDay(deps.day);
    } catch { /* the engine could not be made here; the recorder page says why */ }
    finally { booting = null; }
  })();
  return booting;
}

// ------------------------------------------------------------ the floating bar (DOM)

const BAR_ID = "hec-recorder-floating";
let stopAsk = 0;   // the Stop button asks again in the bar (no browser dialog)
let fsHooked: Document | null = null;

function fullscreenEl(): Element | null {
  if (typeof document === "undefined") return null;
  const d = document as Document & { webkitFullscreenElement?: Element | null };
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
}

function hookFullscreen() {
  if (typeof document === "undefined" || fsHooked === document) return;
  fsHooked = document;
  const on = () => redraw();
  document.addEventListener("fullscreenchange", on);
  document.addEventListener("webkitfullscreenchange", on);
}

/** External 2-minute unrecorded warning when no recorder engine has been started yet (Ready not pressed). */
let externalUnrecorded: { sessionId: string; className: string; minutesIn: number; onStart?: () => Promise<string | null> } | null = null;
export function setUnrecordedWatch(w: { sessionId: string; className: string; minutesIn: number; onStart?: () => Promise<string | null> } | null) {
  const changed = (externalUnrecorded?.sessionId ?? null) !== (w?.sessionId ?? null)
    || (externalUnrecorded?.minutesIn ?? 0) !== (w?.minutesIn ?? 0)
    || (externalUnrecorded?.className ?? "") !== (w?.className ?? "");
  externalUnrecorded = w;
  if (changed) redraw();
}

function unrecordedNow(s: Session): { sessionId: string; className: string; minutesIn: number } | null {
  const d = s.day;
  if (!d?.lessons || CAPTURING_STATES.includes(s.state) || SAVING_STATES.includes(s.state)) return null;
  const ready = readyFor(s.userId, d.date);
  const now = serverNow(s);
  const candidates = d.lessons.filter((l) => {
    if (ready?.finished?.includes(l.sessionId)) return false;
    if (ready?.refused?.[l.sessionId]) return false;
    const sw = d.switches.get(l.classId);
    if (sw && !sw.on) return false;
    return true;
  });
  const hit = unrecordedLessonNow(candidates, now, d.w);
  return hit ? { sessionId: hit.lesson.sessionId, className: hit.lesson.className, minutesIn: hit.minutesIn } : null;
}

export function barExtra(): BarExtra {
  const s = current;
  if (!s) {
    return externalUnrecorded
      ? { unrecorded: { className: externalUnrecorded.className, minutesIn: externalUnrecorded.minutesIn }, lessonNow: true }
      : {};
  }
  const d = s.day;
  const ready = d ? !!readyFor(s.userId, d.date) : false;
  const unrec = ready ? unrecordedNow(s) : null;
  return {
    next: ready && d?.next ? { className: d.next.className, at: d.next.at } : null,
    problem: d?.problem ?? null,
    needsClick: soundHeld(s),
    micsGone: CAPTURING_STATES.includes(s.state) ? s.micsGone : [],
    fullscreen: !!fullscreenEl(),
    interrupted: d?.interrupted ?? false,
    armedAt: d?.armedAt?.at ?? null,
    notArmed: d?.notArmed ?? null,
    refusal: d?.refusal ?? null,
    startOverdue: startOverdue(s),
    micsOpen: s.state === "armed" ? (s.rec.micsOpen ?? null) : null,
    sending: sendingView(s),
    saved: savedText(s.userId),
    resume: resumeView(s.resume, Date.now()),
    lessonNow: lessonNow(s) || !!unrec,
    unrecorded: unrec ? { className: unrec.className, minutesIn: unrec.minutesIn } : null,
    lessonsFailed: ready && !!d?.lessonsFailed && !d?.lessons,
    captureSessionId: capturingSessionId(s),
  };
}

/** 1 Dec 2026: the lesson this engine is capturing, from the day state (the arm) or the record kept for a reload. */
function capturingSessionId(s: Session): string | null {
  if (!CAPTURING_STATES.includes(s.state)) return null;
  const d = s.day;
  if (!d) return null;
  return d.lastArmed ?? readyFor(s.userId, d.date)?.capturing ?? null;
}

/** 30 Nov 2026: a lesson of today is in its recording window now and this engine is not capturing it. */
function lessonNow(s: Session): boolean {
  const d = s.day;
  if (!d?.lessons || CAPTURING_STATES.includes(s.state)) return false;
  const now = serverNow(s);
  return d.lessons.some((l) => !/cancel/i.test(l.status ?? "") && lessonPhase(l, now, d.w) === "capturing");
}

/** What the last "Start recording now" on the bar could not do (said on the bar for a while). */
let startNote: { text: string; at: number } | null = null;
let startBusy = false;
function startFromBar() {
  if (startBusy) return;
  const run = !current && externalUnrecorded?.onStart ? externalUnrecorded.onStart : startRecordingNow;
  startBusy = true; startNote = { text: "Starting...", at: Date.now() }; redraw();
  void run().then((why) => { startNote = why ? { text: why, at: Date.now() } : null; })
    .catch(() => { startNote = { text: "Not started: open the recorder to see why.", at: Date.now() }; })
    .finally(() => { startBusy = false; redraw(); if (typeof setTimeout !== "undefined") setTimeout(redraw, 20_500); });
}

/** How long after the capture should have begun an armed lesson counts as late to start. */
export const START_OVERDUE_MS = 30_000;

/**
 * Pure: still armed START_OVERDUE_MS after the capture should have begun -
 * `at` ("HH:MM", Hanoi) on `date`, or when it was armed (`since`) if later
 * (Ready pressed after the lesson began).
 */
export function isStartOverdue(state: RecorderState, date: string | null, at: string | null, since: number | null, nowMs: number): boolean {
  if (state !== "armed" || !date || !at) return false;
  return nowMs >= Math.max(hanoiMs(date, at), since ?? 0) + START_OVERDUE_MS;
}

/** The school server's time where the engine has it (a laptop clock that runs fast must not raise the alert). */
function serverNow(s: Session): number {
  try { const t = s.rec.serverNow(); if (Number.isFinite(t)) return t; } catch { /* a stand-in without it */ }
  return s.day?.deps.now() ?? Date.now();
}

function startOverdue(s: Session): boolean {
  const d = s.day;
  return !!d && isStartOverdue(s.state, d.date, d.armedAt?.at ?? null, d.armedAt?.since ?? null, serverNow(s));
}

// 19 Nov 2026: a start held back by the browser is said outside the page too,
// once per lesson, where the browser allows notifications (asked at "Ready").
let notifiedFor: string | null = null;
let notifiedUnrecordedFor: string | null = null;
/** "Ready for today" (a click): ask once whether the recorder may show a notification. */
export function askNotifications() {
  try {
    const N = typeof window !== "undefined" ? (window as any).Notification : undefined;
    if (N && N.permission === "default") void N.requestPermission();
  } catch { /* no notifications here */ }
}
function notifyOverdue(s: Session) {
  const sid = s.day?.armedAt?.sessionId ?? null;
  if (!sid || notifiedFor === sid || !startOverdue(s)) return;
  notifiedFor = sid;
  try {
    const N = typeof window !== "undefined" ? (window as any).Notification : undefined;
    if (!N || N.permission !== "granted") return;
    const n = new N(`Class recorder: ${s.label || "the lesson"} is NOT recording yet`, {
      body: "Click here, then click anywhere on the page, so the browser lets the recorder use the microphones.",
      requireInteraction: true, tag: "hec-recorder-start",
    });
    n.onclick = () => { try { window.focus(); n.close(); } catch { /* */ } };
  } catch { /* notifications refused or unsupported: the bar and the title still say it */ }
}
function notifyUnrecorded(u: { sessionId: string; className: string; minutesIn: number } | null) {
  if (!u || notifiedUnrecordedFor === u.sessionId) return;
  notifiedUnrecordedFor = u.sessionId;
  try {
    const N = typeof window !== "undefined" ? (window as any).Notification : undefined;
    if (!N || N.permission !== "granted") return;
    const n = new N(`Class recorder: ${u.className} is ${u.minutesIn} min in with no recording`, {
      body: "Open HEC Classroom or press Start recording now.",
      requireInteraction: true, tag: "hec-recorder-unrecorded",
    });
    n.onclick = () => { try { window.focus(); n.close(); } catch { /* */ } };
  } catch { /* notifications refused or unsupported */ }
}
const OVERDUE_TITLE = "⚠ NOT RECORDING - ";
const TITLE_PREFIXES = /^(● RECORDING|◌ ARMED|⚠ NOT RECORDING|◌ WAITING FOR THE SERVER) - /;

// ------------------------------------------------------------ the strip on the bar (1 Dec 2026, lesson highlights)
//
// Who's speaking and a star for a great moment ride on the bar of any page (and in full screen). The bar is plain DOM
// and is rebuilt on every redraw, so the strip lives in a HOST NODE that this module keeps: it is put first in the
// bar while the lesson is recording or stalled, moves with the bar into and out of full screen, and is left out of
// the rebuild. React (RecorderBoot) renders the strip into it through a portal and learns of changes through
// `subscribeStrip`. Nothing here calls a recorder API, and nothing in the bar waits on it.

export interface StripView {
  /** The host node, while the strip is wanted (recording or stalled, lesson known, the bar drawn). */
  host: HTMLElement | null;
  sessionId: string | null;
  fullscreen: boolean;
  /** The lesson that was captured and has just stopped (for "Highlights ready"). */
  stopped: { sessionId: string; userId: string; at: number } | null;
}
let stripView: StripView = { host: null, sessionId: null, fullscreen: false, stopped: null };
let stripHostEl: HTMLElement | null = null;
const stripListeners = new Set<() => void>();

export const stripSnapshot = (): StripView => stripView;
export function subscribeStrip(fn: () => void): () => void {
  stripListeners.add(fn);
  return () => { stripListeners.delete(fn); };
}
function publishStrip(next: Partial<StripView>) {
  const n = { ...stripView, ...next };
  if (n.host === stripView.host && n.sessionId === stripView.sessionId && n.fullscreen === stripView.fullscreen && n.stopped === stripView.stopped) return;
  stripView = n;
  const run = () => { for (const fn of [...stripListeners]) { try { fn(); } catch { /* a listener never breaks the bar */ } } };
  if (typeof queueMicrotask === "function") queueMicrotask(run); else run();
}
function stripHost(): HTMLElement {
  if (!stripHostEl) {
    stripHostEl = document.createElement("div");
    stripHostEl.setAttribute("data-speaker-strip-host", "");
    // The bar is a live region (status / alert): the strip's chips must not be read out on every change.
    stripHostEl.setAttribute("aria-live", "off");
  }
  return stripHostEl;
}
/** The host goes first in the bar while wanted, else out of it. Never throws: the bar does not depend on the strip. */
function syncStrip(el: HTMLElement | null, m: BarModel | null) {
  try {
    const sessionId = el && m?.speakers ? m.speakers.sessionId : null;
    let host: HTMLElement | null = null;
    if (sessionId && el) {
      host = stripHost();
      if (host.parentNode !== el || el.firstChild !== host) el.insertBefore(host, el.firstChild);
    } else if (stripHostEl?.parentNode) stripHostEl.parentNode.removeChild(stripHostEl);
    publishStrip({ host, sessionId, fullscreen: !!fullscreenEl() });
  } catch { /* the strip is optional */ }
}

let foldMem: BarFoldMemory = EMPTY_BAR_FOLD;
let foldTimer: ReturnType<typeof setTimeout> | null = null;
let stopObstacles: (() => void) | null = null;
let pendingFocus: "toggle" | "bar" | null = null;

function clearFoldTimer() {
  if (foldTimer !== null) {
    clearTimeout(foldTimer);
    foldTimer = null;
  }
}

function scheduleFoldTimer(changeAt: number | null) {
  clearFoldTimer();
  if (changeAt !== null && typeof setTimeout !== "undefined") {
    foldTimer = setTimeout(() => {
      foldTimer = null;
      redraw();
    }, Math.max(0, changeAt - Date.now()));
  }
}

function currentBarModel(): BarModel {
  return current
    ? floatingBarModel(current.state, current.label, current.attached > 0, barExtra())
    : externalUnrecorded
      ? floatingBarModel("idle", "", false, barExtra())
      : floatingBarModel("idle", "", !savedText(lastUser), { saved: savedText(lastUser) });
}

function actFold(event: BarFoldEvent, focusTarget?: "toggle" | "bar") {
  const d = floatingBarFold(currentBarModel(), foldMem, Date.now(), event);
  foldMem = d.memory;
  if (d.folded || !d.show) stopAsk = 0;
  if (focusTarget) pendingFocus = focusTarget;
  redraw();
}

/**
 * Bottom offset (px) keeping the 44x44 corner button (left: 12..56 px) clear of Pinky's cards,
 * lesson slide controls, and the phone's bottom menu.
 */
export function foldedClearBottomPx(ownEl: Element | null): number {
  if (typeof window === "undefined" || typeof document === "undefined") return 12;
  const vh = window.innerHeight || document.documentElement?.clientHeight || 768;
  let cssBar = 0;
  try {
    cssBar = Number.parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue("--hec-bottom-bar")) || 0;
  } catch { /* ignore */ }
  const mine = (n: Element) => !!ownEl && (n === ownEl || ownEl.contains(n));
  const candidates: Element[] = [];
  const add = (sel: string) => {
    try { for (const n of Array.from(document.querySelectorAll(sel))) if (!mine(n)) candidates.push(n); } catch { /* ignore */ }
  };
  add('[data-voice-card],[data-voice-confirm],[data-voice-confirm-line],[data-pinky-aibar],[data-pinky-answer-card],[data-pinky-plan-strip],[data-pinky-rejected-voice],.pk-strip,.pk-aibar,[data-tools-clear],[data-highlights-ready],nav[aria-label="Slides"]');
  if (!document.querySelector('[data-flipbook-focus="open"]')) {
    for (const dp of Array.from(document.querySelectorAll("[data-deck-player]"))) {
      const last = dp.lastElementChild;
      if (last && !mine(last)) candidates.push(last);
    }
    add('[data-deck-player] [aria-label="Previous slide"]');
  }
  try {
    for (const nav of Array.from(document.querySelectorAll("nav"))) {
      if (mine(nav)) continue;
      const pos = window.getComputedStyle(nav).position;
      if (pos === "fixed" || pos === "sticky") candidates.push(nav);
    }
  } catch { /* ignore */ }
  const rects: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  for (const n of candidates) {
    if ((n as HTMLElement).hidden) continue;
    try {
      const st = window.getComputedStyle(n);
      if (st.display === "none" || st.visibility === "hidden") continue;
    } catch { /* ignore */ }
    const r = n.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  let bottom = Math.max(12, cssBar > 0 ? Math.ceil(cssBar) + 12 : 12);
  for (let pass = 0; pass < 6; pass++) {
    const btnBottom = vh - bottom;
    const btnTop = btnBottom - 44;
    let lifted = bottom;
    for (const r of rects) {
      if (r.right <= 4 || r.left >= 64) continue;
      if (r.bottom <= btnTop - 8 || r.top >= btnBottom + 8) continue;
      const needed = Math.ceil(vh - r.top + 8);
      if (needed > lifted) lifted = needed;
    }
    if (lifted === bottom) break;
    bottom = lifted;
  }
  return vh > 68 ? Math.min(bottom, vh - 56) : bottom;
}

const OBSTACLE_MATCH_SEL = '[data-deck-player],nav,[data-voice-card],[data-voice-confirm],[data-voice-confirm-line],[data-pinky-aibar],[data-pinky-answer-card],[data-pinky-plan-strip],[data-pinky-rejected-voice],.pk-strip,.pk-aibar,[data-tools-clear],[data-highlights-ready]';

function touchesObstacle(nodes: NodeList): boolean {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.nodeType !== 1) continue;
    const el = n as Element;
    if (el.id === BAR_ID || el.hasAttribute("data-recorder-bar")) continue;
    try {
      if (el.matches(OBSTACLE_MATCH_SEL) || el.querySelector(OBSTACLE_MATCH_SEL)) return true;
    } catch { /* ignore */ }
  }
  return false;
}

/** Re-checks corner-button clearance when portals, slide decks or viewport dimensions change. */
export function watchFoldedObstacles(onMove: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  let rafId: number | null = null;
  const schedule = () => {
    if (rafId !== null) return;
    if (typeof window.requestAnimationFrame === "function") {
      rafId = window.requestAnimationFrame(() => { rafId = null; onMove(); });
    } else {
      onMove();
    }
  };
  schedule();
  window.addEventListener("resize", schedule);
  window.addEventListener("popstate", schedule);
  document.addEventListener("click", schedule, true);
  document.addEventListener("keydown", schedule, true);
  const obs = typeof MutationObserver === "function" ? new MutationObserver((records) => {
    for (const r of records) {
      if (touchesObstacle(r.addedNodes) || touchesObstacle(r.removedNodes)) {
        schedule();
        return;
      }
    }
  }) : null;
  if (obs && document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }
  return () => {
    if (rafId !== null && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(rafId);
    window.removeEventListener("resize", schedule);
    window.removeEventListener("popstate", schedule);
    document.removeEventListener("click", schedule, true);
    document.removeEventListener("keydown", schedule, true);
    obs?.disconnect();
  };
}

function foldedIconNode(doc: Document, icon: BarFoldIcon): HTMLElement | SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  if (icon === "dot") {
    const dot = doc.createElement("span");
    dot.className = "h-3 w-3 rounded-full bg-destructive";
    dot.setAttribute("aria-hidden", "true");
    dot.setAttribute("data-red-dot", "");
    return dot;
  }
  const svg = doc.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  if (icon === "warning") {
    svg.setAttribute("data-warning-sign", "");
    const p1 = doc.createElementNS(ns, "path");
    p1.setAttribute("d", "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3");
    const p2 = doc.createElementNS(ns, "path");
    p2.setAttribute("d", "M12 9v4");
    const p3 = doc.createElementNS(ns, "path");
    p3.setAttribute("d", "M12 17h.01");
    svg.appendChild(p1); svg.appendChild(p2); svg.appendChild(p3);
  } else {
    svg.setAttribute("data-quiet-clock", "");
    const c = doc.createElementNS(ns, "circle");
    c.setAttribute("cx", "12"); c.setAttribute("cy", "12"); c.setAttribute("r", "10");
    const p = doc.createElementNS(ns, "polyline");
    p.setAttribute("points", "12 6 12 12 16 14");
    svg.appendChild(c); svg.appendChild(p);
  }
  return svg;
}

function redraw() {
  // 23 Nov 2026: the error boundary does not reload by itself while a lesson is armed, recorded or saved.
  setRecorderBusy(!!current && isBusy(current.state));
  // 5 Dec 2026: the recording's last pieces go on with nobody at the laptop; it must not fall asleep meanwhile.
  keepAwake("recorder-saving", !!current && (SAVING_STATES.includes(current.state) || !!sendingView(current)));
  // The classroom laptop's desktop app (src/lib/desktop.ts): a lesson armed, recorded or saved keeps the app running
  // (and Windows awake) with its window closed; and the Lark mics plugged in after class go to the lesson recorded HERE.
  desktopBusy("recorder", !!current && isBusy(current.state));
  if (current && CAPTURING_STATES.includes(current.state) && current.rec.recordingId) noteRecordedHere(current.rec.recordingId);
  const m = currentBarModel();
  const decision = floatingBarFold(m, foldMem, Date.now());
  foldMem = decision.memory;
  if (decision.folded || !decision.show) stopAsk = 0;
  scheduleFoldTimer(decision.changeAt);
  if (typeof document === "undefined") return;
  hookFullscreen();
  const unrec = current ? unrecordedNow(current) : externalUnrecorded;
  if ((current && startOverdue(current)) || unrec) {
    // The tab title too (the engine rewrites it on its next state change).
    if (!document.title.startsWith(OVERDUE_TITLE)) document.title = OVERDUE_TITLE + document.title.replace(TITLE_PREFIXES, "");
    if (current && startOverdue(current)) notifyOverdue(current);
    if (unrec) notifyUnrecorded(unrec);
  }
  let el = document.getElementById(BAR_ID);
  if (!m.show) {
    stopObstacles?.(); stopObstacles = null;
    pendingFocus = null;
    el?.remove();
    syncStrip(null, null);
    return;
  }
  if (!el) {
    el = document.createElement("div");
    el.id = BAR_ID;
    // Above any dialog or full-screen content, and clickable while a modal dialog disables the page.
    el.style.zIndex = "2147483647";
    el.style.pointerEvents = "auto";
    el.setAttribute("data-recorder-floating", "");
    el.addEventListener("pointerdown", () => {
      if (el?.getAttribute("data-recorder-floating") !== "open") return;
      const d = floatingBarFold(currentBarModel(), foldMem, Date.now(), "touch");
      foldMem = d.memory;
      scheduleFoldTimer(d.changeAt);
    });
    el.addEventListener("keydown", (ev: KeyboardEvent) => {
      if (el?.getAttribute("data-recorder-floating") !== "open") return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        actFold("hide", "toggle");
        return;
      }
      const d = floatingBarFold(currentBarModel(), foldMem, Date.now(), "touch");
      foldMem = d.memory;
      scheduleFoldTimer(d.changeAt);
    });
  }
  // In full screen only the full-screen element is visible: the bar goes inside it, and back to the body after.
  const host = fullscreenEl() ?? document.body;
  if (el.parentNode !== host) host.appendChild(el);
  el.setAttribute("role", m.alert ? "alert" : "status");
  el.setAttribute("aria-live", m.alert ? "assertive" : "polite");
  // Everything but the strip's host node is rebuilt: the host (and the strip in it) must survive every redraw.
  for (const c of Array.from(el.childNodes)) if (c !== stripHostEl) el.removeChild(c);
  syncStrip(el, m);
  if (stripHostEl) {
    stripHostEl.hidden = decision.folded;
    stripHostEl.style.display = decision.folded ? "none" : "";
  }
  if (decision.folded) {
    el.setAttribute("data-recorder-floating", "folded");
    el.className = "fixed left-3 flex items-center justify-center mb-[env(safe-area-inset-bottom,0px)]";
    el.style.width = "44px";
    el.style.height = "44px";
    el.style.bottom = `${foldedClearBottomPx(el)}px`;
    if (!stopObstacles) {
      stopObstacles = watchFoldedObstacles(() => {
        const cur = document.getElementById(BAR_ID);
        if (cur?.getAttribute("data-recorder-floating") === "folded") {
          const next = `${foldedClearBottomPx(cur)}px`;
          if (cur.style.bottom !== next) cur.style.bottom = next;
        }
      });
    }
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.setAttribute("data-recorder-fold-toggle", decision.icon);
    toggleBtn.setAttribute("aria-expanded", "false");
    toggleBtn.setAttribute("aria-label", `${m.text}. Show recording controls`);
    toggleBtn.className = "group h-11 w-11 rounded-full inline-flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";
    toggleBtn.style.width = "44px";
    toggleBtn.style.height = "44px";
    const disc = document.createElement("span");
    disc.style.width = "32px";
    disc.style.height = "32px";
    disc.className = decision.icon === "warning"
      ? "h-8 w-8 rounded-full inline-flex items-center justify-center border-2 border-background bg-destructive text-destructive-foreground shadow-lg transition-transform group-hover:scale-105 motion-reduce:transition-none"
      : decision.icon === "dot"
        ? "h-8 w-8 rounded-full inline-flex items-center justify-center border border-hec-line-strong bg-hec-surface text-hec-ink shadow-hec-2 transition-transform group-hover:scale-105 motion-reduce:transition-none"
        : "h-8 w-8 rounded-full inline-flex items-center justify-center border border-hec-line-strong bg-hec-surface text-hec-ink-soft shadow-hec-2 transition-transform group-hover:scale-105 motion-reduce:transition-none";
    disc.appendChild(foldedIconNode(document, decision.icon));
    toggleBtn.appendChild(disc);
    toggleBtn.onclick = () => {
      const hadFocus = document.activeElement === toggleBtn;
      actFold("open", hadFocus ? "bar" : undefined);
    };
    el.appendChild(toggleBtn);
    if (pendingFocus === "toggle") {
      pendingFocus = null;
      toggleBtn.focus();
    }
    return;
  }

  stopObstacles?.(); stopObstacles = null;
  el.setAttribute("data-recorder-floating", "open");
  el.style.width = "";
  el.style.height = "";
  el.style.bottom = "";
  el.className = "fixed inset-x-0 bottom-0 border-t-2 bg-foreground text-background shadow-lg";
  el.classList.toggle("border-destructive", m.redDot || m.alert);
  el.classList.toggle("border-warning", !m.redDot && !m.alert);
  const row = document.createElement("div");
  row.className = "max-w-3xl mx-auto flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1";
  const text = document.createElement("span");
  text.className = "text-sm font-semibold break-words min-w-0";
  text.textContent = `${m.redDot ? "● " : m.alert ? "⚠ " : ""}${m.text}`;
  row.appendChild(text);
  if (startNote && Date.now() - startNote.at < 20_000 && !m.redDot) {
    const note = document.createElement("span");
    note.className = "text-sm break-words min-w-0";
    note.setAttribute("role", "status");
    note.textContent = startNote.text;
    row.appendChild(note);
  }
  let pushedRight = false;
  const right = (cls: string) => {
    if (pushedRight) return cls;
    pushedRight = true;
    return `ml-auto ${cls}`;
  };
  const button = (label: string, cls: string, fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `h-8 rounded-md px-3 text-sm font-semibold ${cls}`;
    b.textContent = label;
    b.onclick = fn;
    row.appendChild(b);
    return b;
  };
  if (m.startNow) button(startBusy ? "Starting..." : "Start recording now", "bg-background text-foreground", startFromBar);
  else if (m.allowSound) button("Allow sound", "bg-background text-foreground", () => { void allowSound(); });
  if (!fullscreenEl()) button("Open the recorder", right("border border-background"), () => { window.history.pushState({}, "", "/teacher/recorder"); window.dispatchEvent(new PopStateEvent("popstate")); });
  if (m.stop) {
    const asking = Date.now() - stopAsk < 8000;
    if (asking) {
      button("Keep recording", right("border border-background"), () => { stopAsk = 0; redraw(); });
      button("Yes, stop recording", "bg-background text-foreground", () => { stopAsk = 0; if (current) void current.rec.stop("manual"); });
    } else {
      button("Stop", right("bg-background text-foreground"), () => { stopAsk = Date.now(); redraw(); setTimeout(redraw, 8100); });
    }
  }
  const hideBtn = button("Hide", right("border border-background"), () => {
    const hadFocus = el!.contains(document.activeElement);
    actFold("hide", hadFocus ? "toggle" : undefined);
  });
  hideBtn.setAttribute("aria-expanded", "true");
  el.appendChild(row);
  if (pendingFocus === "bar") {
    pendingFocus = null;
    (row.querySelector("button") as HTMLElement | null)?.focus();
  }
}

// Sign-out with no recorder on the page still clears every Ready on this device.
registerSignOutHook(async () => { if (!current) clearReady(); return true; });
