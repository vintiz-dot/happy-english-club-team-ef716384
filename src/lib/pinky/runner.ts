/**
 * Executes validated Pinky plans against HEC LMS classroom systems:
 * points & stars (with Absent/Excused register holding & board celebrations),
 * attendance register, timer, random student picker, teams, dice, random number,
 * generative background music, focus chime, noise meter, reminders, screen navigation,
 * and on-screen control manipulation.
 */
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { playChime } from "@/components/classroom-tools/audio";
import { music, type Mood } from "@/components/classroom-tools/generativeMusic";
import { refusedBatchText, refusedStudentIds } from "@/lib/attendanceProof";
import { functionRefusalText } from "@/lib/moneyGuard";
import { awardPoints, type AwardPointsResult } from "@/lib/pointsHelper";
import { newRowId } from "@/lib/classroomOutboxLive";
import {
  formatConfirmedAward,
  notSavedWords,
  type ConfirmedLegInput,
} from "@/lib/voiceAward/confirmLine";
import { removePoints } from "@/lib/voiceAward/undo";
import { undoDeps } from "@/lib/voiceAward/undoLive";
import { formatNote, saveKey, signed, skillLabel, skillScoreFor, writesSkillRow } from "@/lib/voiceAward/flow";
import { VOICE_AWARD_MAX_POINTS, type VoiceAwardSkill } from "@/lib/voiceAward/types";
import { PINKY_CONFIG, pinkyCopy } from "./brand";
import type { PinkyRosterStudent } from "./names";
import type { PinkyLang } from "./prefs";
import { invalidatePinkyRosterCache } from "./roster";
import { executeScreenDomStep, lookupMappedControlLabel, resolveHecScreenRoute } from "./screenMap";
import { speakPinkyReply } from "./speech";

export interface PinkyTeamGroup {
  label: string;
  refs: string[];
  saved?: boolean;
}

export interface PinkyRunnerBridge {
  userId: string;
  lang: PinkyLang;
  classId: string | null;
  sessionId: string | null;
  roster: PinkyRosterStudent[];
  teams: PinkyTeamGroup[];
  setTeams(teams: PinkyTeamGroup[]): void;
  pickedRef: string | null;
  setPickedRef(ref: string | null): void;
  /** Single-student award bridge into VoiceAwardContext (handles waiting register, VoiceAwardCard, undo stack, and voiceprint learning). */
  awardSingleStudent(opts: {
    student: PinkyRosterStudent;
    points: number;
    skill: VoiceAwardSkill | null;
    heard: string;
    immediate: boolean;
  }): Promise<string>;
  /** Holds points for an Absent/Excused student in VoiceAwardContext's waiting list (returns waiting ID if stored). */
  holdForRegister(opts: {
    student: PinkyRosterStudent;
    points: number;
    skill: VoiceAwardSkill | null;
    heard: string;
    mark: "Absent" | "Excused";
  }): string | void;
  /** Drops a held waiting award by ID when undoing a class/batch award. */
  dropWaitingById?(id: string): void;
  /** Runs a points database write in FIFO order alongside open card saves. */
  runSaveTurn?<T>(fn: () => Promise<T>): Promise<T>;
  /** Shows the 4s corner confirmation line and speaks it once the database accepted a batch award. */
  onAwardConfirmed?(opts: {
    text: string;
    lang: PinkyLang;
    undo: () => Promise<boolean | void>;
  }): void;
  /** Invalidates React Query caches for a class after writes. */
  invalidateClassQueries(classId: string): void;
  /** Checks waiting points right after an attendance mark update. */
  recheckRegisterWaiting(): Promise<void>;
  confirmOpenCard(): void;
  cancelOpenCard(): void;
  undoLastAward(): Promise<void>;
  openClassroomTools(toolId?: string): void;
  navigate(to: string): void;
  timer: {
    start(seconds?: number): void;
    pause(): void;
    resume(): void;
    reset(): void;
  };
  noiseMeter: {
    start(): void;
    stop(): void;
  };
  scheduleWhenTimerEnds(fn: () => void): void;
}

function resolveGroupStudents(
  group: any,
  roster: PinkyRosterStudent[],
  teams: PinkyTeamGroup[],
): PinkyRosterStudent[] {
  let list = [...roster];
  if (!group || typeof group !== "object") return list.filter((s) => s.here !== false);

  if (group.here === true) list = list.filter((s) => s.here !== false);
  else if (group.absent === true) list = list.filter((s) => s.here === false);

  if (Array.isArray(group.except) && group.except.length) {
    const ex = new Set(group.except.map(String));
    list = list.filter((s) => !ex.has(s.ref));
  }
  if (Array.isArray(group.inTeam) && group.inTeam.length) {
    const labels = new Set(group.inTeam.map((t: unknown) => String(t).toLowerCase()));
    const refs = new Set(
      teams.filter((t) => labels.has(t.label.toLowerCase())).flatMap((t) => t.refs),
    );
    list = list.filter((s) => refs.has(s.ref));
  }
  if (Array.isArray(group.notInTeam) && group.notInTeam.length) {
    const labels = new Set(group.notInTeam.map((t: unknown) => String(t).toLowerCase()));
    const refs = new Set(
      teams.filter((t) => labels.has(t.label.toLowerCase())).flatMap((t) => t.refs),
    );
    list = list.filter((s) => !refs.has(s.ref));
  }
  const byKey = group.by === "today" ? "today" : "month";
  // Totals that could not be read rank nobody.
  if ((Number(group.top) > 0 || Number(group.bottom) > 0) && list.some((s) => s.pts?.[byKey] == null)) return [];
  if (Number(group.top) > 0) {
    list.sort((a, b) => (b.pts?.[byKey] ?? 0) - (a.pts?.[byKey] ?? 0));
    list = list.slice(0, Number(group.top));
  } else if (Number(group.bottom) > 0) {
    list.sort((a, b) => (a.pts?.[byKey] ?? 0) - (b.pts?.[byKey] ?? 0));
    list = list.slice(0, Number(group.bottom));
  }
  return list;
}

export function resolvePointsTargets(
  to: any,
  roster: PinkyRosterStudent[],
  teams: PinkyTeamGroup[],
  pickedRef: string | null,
): PinkyRosterStudent[] {
  const byRef = new Map(roster.map((s) => [s.ref, s]));
  if (to === "class") {
    return roster.filter((s) => s.here !== false);
  }
  if (to === "picked") {
    const hit = pickedRef ? byRef.get(pickedRef) : undefined;
    return hit ? [hit] : [];
  }
  if (to === "teams") {
    const refs = new Set(teams.flatMap((t) => t.refs));
    return roster.filter((s) => refs.has(s.ref) && s.here !== false);
  }
  if (to && typeof to === "object") {
    if (Array.isArray(to.students)) {
      return to.students
        .map((r: unknown) => byRef.get(String(r)))
        .filter((s: PinkyRosterStudent | undefined): s is PinkyRosterStudent => !!s);
    }
    if (to.team) {
      const low = String(to.team).toLowerCase();
      const hit = teams.find(
        (t) => t.label.toLowerCase() === low || t.label.toLowerCase().endsWith(low),
      );
      if (!hit) return [];
      return hit.refs
        .map((r) => byRef.get(r))
        .filter((s): s is PinkyRosterStudent => !!s && s.here !== false);
    }
    if (to.group) {
      return resolveGroupStudents(to.group, roster, teams);
    }
  }
  return [];
}

/**
 * Minor/simple actions execute immediately with NO verification/confirmation step,
 * even when `autoDo` is off or voice confidence is unsure.
 * Only database-mutating actions (`points`, `register`, `homework`, `undo`) and
 * any unrecognized step type ask to confirm when safety confirmation is active.
 */
export const MUTATING_PINKY_STEPS = new Set([
  "points",
  "register",
  "homework",
  "undo",
  "press",
  "fill",
]);

export const SIMPLE_PINKY_STEPS = new Set([
  "open",
  "close",
  "confirm_card",
  "cancel_card",
  "timer",
  "timer_control",
  "pick",
  "dice",
  "number",
  "teams",
  "music",
  "chime",
  "noise",
  "leaderboard",
  "screen",
  "remind",
  "scroll",
]);

export function isSimplePinkyStep(step: unknown): boolean {
  if (!step || typeof step !== "object") return false;
  const action = String((step as { do?: unknown }).do ?? "");
  return SIMPLE_PINKY_STEPS.has(action);
}

export const PINKY_HITL_MAX_TURN_POINTS = 30;
export const PINKY_HITL_MAX_DEDUCT_TARGETS = 3;

export interface PinkyHitlCheckOptions {
  /** When true, routine single-turn points within HITL bounds and undo may auto-run; batch bounds, register, homework, and unknown steps still require confirmation. */
  autoDo?: boolean;
  roster?: PinkyRosterStudent[];
  teams?: PinkyTeamGroup[];
  pickedRef?: string | null;
  defaultClassSize?: number;
}

function estimatePointsStepTargetCount(
  to: any,
  opts?: Omit<PinkyHitlCheckOptions, "autoDo">,
): number {
  if (to === "picked") {
    if (opts?.roster?.length) {
      const resolved = resolvePointsTargets(to, opts.roster, opts.teams ?? [], opts.pickedRef ?? null);
      return resolved.length || 1;
    }
    return 1;
  }
  if (to && typeof to === "object" && Array.isArray(to.students)) {
    const explicitCount = to.students.length;
    if (opts?.roster?.length) {
      const resolvedCount = resolvePointsTargets(
        to,
        opts.roster,
        opts.teams ?? [],
        opts.pickedRef ?? null,
      ).length;
      return Math.max(explicitCount, resolvedCount);
    }
    return explicitCount;
  }
  if (opts?.roster && opts.roster.length > 0) {
    const resolved = resolvePointsTargets(to, opts.roster, opts.teams ?? [], opts.pickedRef ?? null);
    if (resolved.length > 0) return resolved.length;
  }
  const classFallback = Math.max(1, opts?.defaultClassSize ?? 10);
  if (to === "class" || to === "teams") return classFallback;
  if (to && typeof to === "object" && to.team) {
    if (opts?.teams?.length) {
      const low = String(to.team).toLowerCase();
      const hit = opts.teams.find(
        (t) => t.label.toLowerCase() === low || t.label.toLowerCase().endsWith(low),
      );
      if (hit) return Math.max(1, hit.refs.length);
    }
    return 4;
  }
  if (to && typeof to === "object" && to.group) {
    const cap = Number(to.group.top || to.group.bottom || 0);
    return cap > 0 ? cap : classFallback;
  }
  return 1;
}

/**
 * Deterministic Layer-3 client HITL bounds check:
 * requires confirmation when total points impact exceeds 30, negative deductions target > 3 students,
 * or any attendance register, homework assignment, points set-override, or unknown action is present.
 */
export function evaluatePinkyHitlBounds(
  steps: unknown[],
  opts?: Omit<PinkyHitlCheckOptions, "autoDo">,
): { hitlRequired: boolean; hitlReason?: string } {
  if (!Array.isArray(steps) || steps.length === 0) return { hitlRequired: false };

  let totalPointsImpact = 0;
  let totalDeductTargets = 0;
  let deductOverLimit = false;
  let hasPointsOverride = false;
  let hasRegister = false;
  let hasHomework = false;
  let hasDomControl = false;
  let hasUnknown = false;

  for (const raw of steps) {
    if (!raw || typeof raw !== "object") {
      hasUnknown = true;
      continue;
    }
    const st = raw as Record<string, any>;
    const action = String(st.do ?? "");
    if (action === "register") {
      hasRegister = true;
      continue;
    }
    if (action === "homework") {
      hasHomework = true;
      continue;
    }
    if (action === "press" || action === "fill") {
      hasDomControl = true;
      continue;
    }
    if (action === "points") {
      if (st.set != null && st.set !== "" && Number.isFinite(Number(st.set))) {
        hasPointsOverride = true;
      }
      const pts = Number(st.points ?? 0);
      const count = estimatePointsStepTargetCount(st.to, opts);
      if (Number.isFinite(pts) && pts !== 0) {
        totalPointsImpact += Math.abs(pts) * count;
        if (pts < 0) {
          totalDeductTargets += count;
          if (count > PINKY_HITL_MAX_DEDUCT_TARGETS) deductOverLimit = true;
        }
      }
      continue;
    }
    if (!isSimplePinkyStep(st) && !MUTATING_PINKY_STEPS.has(action)) {
      hasUnknown = true;
    }
  }

  if (totalDeductTargets > PINKY_HITL_MAX_DEDUCT_TARGETS) {
    deductOverLimit = true;
  }

  if (totalPointsImpact > PINKY_HITL_MAX_TURN_POINTS) {
    return { hitlRequired: true, hitlReason: "points_batch_exceeds_30" };
  }
  if (deductOverLimit) {
    return { hitlRequired: true, hitlReason: "negative_deduction_exceeds_3_students" };
  }
  if (hasPointsOverride) {
    return { hitlRequired: true, hitlReason: "points_set_override" };
  }
  if (hasRegister) {
    return { hitlRequired: true, hitlReason: "attendance_mutation" };
  }
  if (hasHomework) {
    return { hitlRequired: true, hitlReason: "homework_mutation" };
  }
  if (hasDomControl) {
    return { hitlRequired: true, hitlReason: "dom_control_mutation" };
  }
  if (hasUnknown) {
    return { hitlRequired: true, hitlReason: "unknown_step" };
  }
  return { hitlRequired: false };
}

/**
 * True when a plan requires confirmation:
 * - Always false for minor/simple classroom actions (`open`, `close`, `timer`, `pick`, etc.).
 * - Always true when Layer-3 HITL bounds trigger (`sum(|points| * refs) > 30`, negative deduction on `> 3` refs, `register`, `homework`, or unknown steps).
 * - When `opts?.autoDo` is not `true` (default), true whenever any non-simple (DB-mutating or unknown) step is present.
 */
export function planNeedsConfirmation(
  steps: unknown[],
  opts?: PinkyHitlCheckOptions,
): boolean {
  if (!Array.isArray(steps) || steps.length === 0) return false;
  const hitl = evaluatePinkyHitlBounds(steps, opts);
  if (hitl.hitlRequired) return true;
  if (opts?.autoDo === true) return false;
  return steps.some((step) => !isSimplePinkyStep(step));
}

type ExplicitAttendanceStatus = "Present" | "Late" | "Absent" | "Excused";

function isExplicitAttendanceStatus(value: unknown): value is ExplicitAttendanceStatus {
  return value === "Present" || value === "Late" || value === "Absent" || value === "Excused";
}

interface RegisterUndoSnapshot {
  userId: string;
  sessionId: string;
  classId: string | null;
  at: number;
  restorable: Array<{ studentId: string; status: ExplicitAttendanceStatus; name: string }>;
  skippedNoPrior: string[];
}

interface BatchPointsUndoLeg {
  students: Array<{ id: string; name: string }>;
  points: number;
  skill: VoiceAwardSkill | null;
  skillKey: string;
  heardText: string;
  waitingIds: string[];
  inFlight: Promise<AwardPointsResult | null>;
  /** Exact skill_assessments row ids made on this device for this leg. */
  skillRowIds?: string[];
  /** The ids of the opposite rows, by child, when undo had to write them: the same at every try. */
  undoRowIds?: Record<string, { point: string; skill: string }>;
}

export interface BatchPointsUndoSnapshot {
  turnId: string;
  userId: string;
  sessionId: string;
  classId: string;
  at: number;
  summary: string;
  legs: BatchPointsUndoLeg[];
}

let lastRegisterUndo: RegisterUndoSnapshot | null = null;
let batchPointsUndoStack: BatchPointsUndoSnapshot[] = [];

export function clearPinkyUndoState(keepUserId?: string | null): void {
  if (!keepUserId) {
    lastRegisterUndo = null;
    batchPointsUndoStack = [];
    return;
  }
  if (lastRegisterUndo && lastRegisterUndo.userId !== keepUserId) {
    lastRegisterUndo = null;
  }
  batchPointsUndoStack = batchPointsUndoStack.filter((b) => b.userId === keepUserId);
}

export function getLastPinkyRegisterUndoMeta(
  userId: string | null | undefined,
  sessionId: string | null | undefined,
): { at: number } | null {
  if (
    !lastRegisterUndo ||
    !userId ||
    !sessionId ||
    lastRegisterUndo.userId !== userId ||
    lastRegisterUndo.sessionId !== sessionId
  ) {
    return null;
  }
  return { at: lastRegisterUndo.at };
}

export function getLastPinkyBatchPointsUndoMeta(
  userId: string | null | undefined,
  sessionId: string | null | undefined,
): { at: number; summary: string } | null {
  if (!userId || !sessionId) return null;
  for (let i = batchPointsUndoStack.length - 1; i >= 0; i--) {
    const snap = batchPointsUndoStack[i];
    if (snap.userId === userId && snap.sessionId === sessionId) {
      return { at: snap.at, summary: snap.summary };
    }
  }
  return null;
}

export function recordPinkyBatchPointsForTest(snap: BatchPointsUndoSnapshot): void {
  batchPointsUndoStack.push(snap);
  if (batchPointsUndoStack.length > 10) {
    batchPointsUndoStack = batchPointsUndoStack.slice(-10);
  }
}

async function undoTakenPinkyBatchSnap(
  snap: BatchPointsUndoSnapshot,
  bridge: PinkyRunnerBridge,
): Promise<string> {
  const vi = bridge.lang === "vi";

  for (const leg of snap.legs) {
    for (const wid of leg.waitingIds) {
      bridge.dropWaitingById?.(wid);
    }
    if (!leg.students.length) continue;

    const settled = await leg.inFlight.catch(() => null);
    const txIds = settled?.transactionIds ?? [];
    // The rows that could not be deleted and are truly there, or still wait on this device (voiceAward/undo.ts).
    let stillThere = new Set<string>();
    if (txIds.length > 0) {
      try {
        stillThere = await removePoints(txIds, undoDeps(bridge.userId));
      } catch (e) {
        // Nothing could be found out: this undo, from this part on, may be asked again.
        batchPointsUndoStack.push({ ...snap, legs: snap.legs.slice(snap.legs.indexOf(leg)) });
        throw e;
      }
    }

    if (writesSkillRow({ points: leg.points, skill: leg.skill }) && leg.skill && !settled?.kept) {
      if (leg.skillRowIds && leg.skillRowIds.length > 0) {
        await supabase.from("skill_assessments").delete().in("id", leg.skillRowIds);
      } else {
        const studentIds = leg.students.map((s) => s.id);
        const { data: skillRows } = await supabase
          .from("skill_assessments")
          .select("id, student_id, created_at")
          .in("student_id", studentIds)
          .eq("class_id", snap.classId)
          .eq("session_id", snap.sessionId)
          .eq("skill", leg.skill)
          .eq("score", skillScoreFor(leg.points))
          .eq("created_by", bridge.userId)
          .order("created_at", { ascending: false })
          .limit(Math.max(10, studentIds.length * 2));
        const matchedSkillIds: string[] = [];
        const claimedStudentIds = new Set<string>();
        for (const row of (skillRows ?? []) as Array<{ id?: string; student_id?: string; created_at?: string }>) {
          if (!row?.id || !row?.student_id || claimedStudentIds.has(row.student_id)) continue;
          const createdMs = row.created_at ? Date.parse(row.created_at) : NaN;
          if (Number.isFinite(createdMs) && Math.abs(createdMs - snap.at) <= 20_000) {
            claimedStudentIds.add(row.student_id);
            matchedSkillIds.push(row.id);
          }
        }
        if (matchedSkillIds.length > 0) {
          await supabase.from("skill_assessments").delete().in("id", matchedSkillIds);
        }
      }
    }

    // A child whose point is still there (not deletable, or waiting on this device) gets its exact opposite
    const unremovedStudentIds: string[] = [];
    leg.students.forEach((stu, idx) => {
      const txId = txIds[idx];
      if (txId && stillThere.has(txId)) {
        unremovedStudentIds.push(stu.id);
      }
    });
    if (unremovedStudentIds.length > 0) {
      leg.undoRowIds ??= Object.fromEntries(leg.students.map((s) => [s.id, { point: newRowId(), skill: newRowId() }]));
      await awardPoints({
        studentIds: unremovedStudentIds,
        classId: snap.classId,
        skill: "participation",
        points: -leg.points,
        sessionId: snap.sessionId,
        notes: `Undo: ${snap.summary}`.slice(0, 120),
        allowOffline: true,
        rowIds: unremovedStudentIds.map((id) => leg.undoRowIds?.[id]),
        userId: bridge.userId,
      });
    }
  }

  invalidatePinkyRosterCache();
  bridge.invalidateClassQueries(snap.classId);

  return vi ? `Đã hoàn tác: ${snap.summary}.` : `Undid ${snap.summary}.`;
}

export async function undoPinkyBatchByTurnId(
  turnId: string,
  bridge: PinkyRunnerBridge,
): Promise<boolean> {
  const matchIdx = batchPointsUndoStack.findIndex(
    (item) => item.turnId === turnId && item.userId === bridge.userId,
  );
  if (matchIdx < 0) return false;
  const [snap] = batchPointsUndoStack.splice(matchIdx, 1);
  await undoTakenPinkyBatchSnap(snap, bridge);
  return true;
}

/**
 * Undoes the most recent class/team/batch points award in the active lesson session
 * for the signed-in teacher: awaits any in-flight save, deletes its `point_transactions`
 * and matching `skill_assessments` rows (or writes a compensating entry if offline/immutable),
 * drops any waiting absent-student awards from the same batch, and refreshes class queries.
 */
export async function undoLastPinkyBatchPoints(bridge: PinkyRunnerBridge): Promise<string | null> {
  if (!bridge.userId || !bridge.sessionId) return null;
  let matchIdx = -1;
  for (let i = batchPointsUndoStack.length - 1; i >= 0; i--) {
    const item = batchPointsUndoStack[i];
    if (item.userId === bridge.userId && item.sessionId === bridge.sessionId) {
      matchIdx = i;
      break;
    }
  }
  if (matchIdx < 0) return null;
  const [snap] = batchPointsUndoStack.splice(matchIdx, 1);
  return undoTakenPinkyBatchSnap(snap, bridge);
}

/**
 * Restores prior explicit attendance marks for the last Pinky `register` step in the active session
 * exclusively through `mark-attendance` (never writing or deleting `attendance` rows from the browser),
 * skipping and noting any students that had no prior mark.
 */
export async function undoLastPinkyRegister(bridge: PinkyRunnerBridge): Promise<string | null> {
  if (
    !lastRegisterUndo ||
    !bridge.sessionId ||
    lastRegisterUndo.sessionId !== bridge.sessionId ||
    lastRegisterUndo.userId !== bridge.userId
  ) {
    return null;
  }
  const snap = lastRegisterUndo;
  lastRegisterUndo = null;
  const vi = bridge.lang === "vi";

  if (snap.restorable.length === 0) {
    return vi
      ? "Các học sinh vừa điểm danh chưa có trạng thái trước đó để hoàn tác tự động. Vui lòng kiểm tra trên trang Điểm danh."
      : "Those students had no prior attendance status to restore automatically. Please review and update marks on the Attendance page.";
  }

  const { data, error } = await supabase.functions.invoke("mark-attendance", {
    body: {
      sessionId: snap.sessionId,
      batch: snap.restorable.map((r) => ({ studentId: r.studentId, status: r.status })),
    },
  });

  if (error || (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string")) {
    const fallback = vi ? "Không thể hoàn tác điểm danh" : "Could not undo attendance";
    const refusal = error
      ? await functionRefusalText(error, fallback)
      : String(
          (data as { message?: unknown; error?: unknown }).message ||
            (data as { error?: unknown }).error ||
            fallback,
        );
    const cleanRefusal = refusal.replace(/[.\s]+$/, "");
    return vi
      ? `Chưa hoàn tác được điểm danh: ${cleanRefusal}. Vui lòng kiểm tra và xác nhận trên trang Điểm danh.`
      : `${cleanRefusal}. Please review and confirm on the Attendance page.`;
  }

  invalidatePinkyRosterCache();
  if (bridge.classId) bridge.invalidateClassQueries(bridge.classId);
  await bridge.recheckRegisterWaiting();

  const skipNote =
    snap.skippedNoPrior.length > 0
      ? vi
        ? ` Giữ nguyên ${snap.skippedNoPrior.length} học sinh chưa có điểm danh trước đó.`
        : ` Skipped ${snap.skippedNoPrior.length} student${snap.skippedNoPrior.length === 1 ? "" : "s"} with no prior mark.`
      : "";

  return vi
    ? `Đã khôi phục điểm danh trước đó cho ${snap.restorable.length} học sinh.${skipNote}`
    : `Restored previous attendance for ${snap.restorable.length} student${snap.restorable.length === 1 ? "" : "s"}.${skipNote}`;
}

function formatAttendanceMarkLabel(mark: ExplicitAttendanceStatus, vi: boolean): string {
  if (!vi) return mark;
  switch (mark) {
    case "Present":
      return "Có mặt";
    case "Late":
      return "Đi muộn";
    case "Excused":
      return "Nghỉ có phép";
    case "Absent":
      return "Vắng";
  }
}

function summarizeRegisterStep(st: any, roster: PinkyRosterStudent[], vi: boolean): string {
  const byRef = new Map(roster.map((s) => [s.ref, s.name]));
  const absentRefs: string[] = Array.isArray(st.absent) ? st.absent.map(String) : [];
  const excusedRefs: string[] = Array.isArray(st.excused) ? st.excused.map(String) : [];
  const lateRefs: string[] = Array.isArray(st.late) ? st.late.map(String) : [];
  const absentSet = new Set(absentRefs);
  const excusedSet = new Set(excusedRefs);
  const lateSet = new Set(lateRefs);
  const presentRefs: string[] =
    st.present === "rest"
      ? roster
          .map((s) => s.ref)
          .filter((r) => !absentSet.has(r) && !excusedSet.has(r) && !lateSet.has(r))
      : Array.isArray(st.present)
        ? st.present.map(String)
        : [];

  // Same final-mark precedence as executePinkySteps (`absent` > `excused` > `late` > `present`), ordered with exceptions first
  const finalByRef = new Map<string, ExplicitAttendanceStatus>();
  for (const r of presentRefs) finalByRef.set(r, "Present");
  for (const r of lateRefs) finalByRef.set(r, "Late");
  for (const r of excusedRefs) finalByRef.set(r, "Excused");
  for (const r of absentRefs) finalByRef.set(r, "Absent");

  const priority: Record<ExplicitAttendanceStatus, number> = {
    Absent: 0,
    Excused: 1,
    Late: 2,
    Present: 3,
  };
  const entries = Array.from(finalByRef.entries()).sort((a, b) => priority[a[1]] - priority[b[1]]);
  if (!entries.length) {
    return vi ? "Cập nhật điểm danh" : "Update attendance";
  }
  const pairs = entries.map(
    ([ref, status]) => `${byRef.get(ref) || ref}: ${formatAttendanceMarkLabel(status, vi)}`,
  );
  return `${vi ? "Điểm danh" : "Attendance"} — ${pairs.join(", ")}`;
}

/** Human-readable preview of a planned turn (used when mutating or on-screen control plans need confirmation). */
export function summarizePinkyPlan(
  steps: any[],
  roster: PinkyRosterStudent[],
  lang: PinkyLang,
): string {
  const vi = lang === "vi";
  const byRef = new Map(roster.map((s) => [s.ref, s.name]));
  const parts: string[] = [];

  for (const st of steps) {
    if (!st || typeof st !== "object") continue;
    if (st.do === "points") {
      const pts = Number(st.points || 0);
      const sk = st.skill ? ` (${skillLabel(st.skill as VoiceAwardSkill)})` : "";
      let who = "";
      if (st.to === "class") who = vi ? "cả lớp" : "everyone present";
      else if (st.to === "picked") who = vi ? "bạn vừa chọn" : "picked student";
      else if (st.to?.team) who = String(st.to.team);
      else if (Array.isArray(st.to?.students)) {
        who = st.to.students.map((r: string) => byRef.get(r) || r).join(", ");
      } else if (st.to?.group && Array.isArray(st.to.group.except) && st.to.group.except.length) {
        const exNames = st.to.group.except.map((r: string) => byRef.get(r) || r).join(", ");
        who = vi ? `cả lớp trừ ${exNames}` : `everyone except ${exNames}`;
      } else {
        who = vi ? "nhóm học sinh" : "selected group";
      }
      parts.push(`${who}: ${signed(pts)}${sk}`);
    } else if (st.do === "timer") {
      const mins = Math.floor(st.seconds / 60);
      const secs = st.seconds % 60;
      const dur = mins > 0 ? `${mins}m${secs ? ` ${secs}s` : ""}` : `${secs}s`;
      parts.push(vi ? `Hẹn giờ ${dur}` : `Timer ${dur}`);
    } else if (st.do === "register") {
      parts.push(summarizeRegisterStep(st, roster, vi));
    } else if (st.do === "homework") {
      const title = st.title ? ` “${String(st.title).slice(0, 60)}”` : "";
      parts.push(vi ? `Giao bài tập${title}` : `Create homework${title}`);
    } else if (st.do === "press") {
      const label = st.part || lookupMappedControlLabel(st.id) || st.id || (vi ? "nút" : "button");
      const where = st.on ? (vi ? ` trên ${st.on}` : ` on ${st.on}`) : "";
      parts.push(vi ? `Bấm “${label}”${where}` : `Press “${label}”${where}`);
    } else if (st.do === "fill") {
      const label = st.part || lookupMappedControlLabel(st.id) || st.id || (vi ? "ô nhập" : "field");
      const val = String(st.text ?? "").slice(0, 40);
      parts.push(vi ? `Điền “${val}” vào “${label}”` : `Fill “${label}” with “${val}”`);
    } else if (st.do === "open") {
      parts.push(vi ? `Mở ${st.tab}` : `Open ${st.tab}`);
    } else if (st.do === "pick") {
      parts.push(vi ? "Chọn ngẫu nhiên 1 học sinh" : "Pick a random student");
    } else if (st.do === "teams") {
      parts.push(vi ? "Chia đội" : "Make teams");
    } else {
      parts.push(String(st.do));
    }
  }
  return parts.join(" • ");
}

function delayMsUntilTime(hm: string): number {
  const [hh, mm] = hm.split(":").map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(hh, mm, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return Math.max(1000, target.getTime() - now.getTime());
}

export async function executePinkySteps(opts: {
  steps: any[];
  heardText: string;
  immediate: boolean;
  bridge: PinkyRunnerBridge;
}): Promise<{ summary: string; spokeCustom: boolean; saveRefused?: boolean; cardDeferred?: boolean }> {
  const { steps, heardText, immediate, bridge } = opts;
  const vi = bridge.lang === "vi";
  const copy = pinkyCopy(bridge.lang, PINKY_CONFIG);
  const outcomes: string[] = [];
  let navigated = false;
  let spokeCustom = false;
  let saveRefused = false;
  let cardDeferred = false;
  const confirmedLegs: ConfirmedLegInput[] = [];
  const totalImmediatePointsSteps = steps.filter(
    (s) => s && typeof s === "object" && s.do === "points" && !s.in && !s.at && !s.when,
  ).length;
  const turnUndoId = `pk_batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  let currentTurnBatchSnap: BatchPointsUndoSnapshot | null = null;

  const runSingleStep = async (st: any): Promise<void> => {
    if (!st || typeof st !== "object") return;

    // Handle delayed scheduling (`in`, `at`, `when === "timer_end"`)
    if (Number(st.in) > 0 && st.do !== "remind") {
      const waitSec = Number(st.in);
      const clone = { ...st };
      delete clone.in;
      window.setTimeout(() => {
        void runSingleStep(clone);
      }, waitSec * 1000);
      outcomes.push(
        vi ? `Đã hẹn sau ${waitSec} giây` : `Scheduled in ${waitSec}s`,
      );
      return;
    }
    if (typeof st.at === "string" && st.at && st.do !== "remind") {
      const waitMs = delayMsUntilTime(st.at);
      const clone = { ...st };
      delete clone.at;
      window.setTimeout(() => {
        void runSingleStep(clone);
      }, waitMs);
      outcomes.push(vi ? `Đã hẹn lúc ${st.at}` : `Scheduled for ${st.at}`);
      return;
    }
    if (st.when === "timer_end") {
      const clone = { ...st };
      delete clone.when;
      bridge.scheduleWhenTimerEnds(() => {
        void runSingleStep(clone);
      });
      outcomes.push(
        vi ? "Sẽ thực hiện khi đồng hồ hết giờ" : "Scheduled for when the timer ends",
      );
      return;
    }

    switch (st.do) {
      case "confirm_card":
        bridge.confirmOpenCard();
        spokeCustom = true;
        cardDeferred = true;
        return;

      case "cancel_card":
      case "close":
        bridge.cancelOpenCard();
        outcomes.push(copy.cancelledSpoken);
        return;

      case "undo": {
        const regMeta = getLastPinkyRegisterUndoMeta(bridge.userId, bridge.sessionId);
        const batchMeta = getLastPinkyBatchPointsUndoMeta(bridge.userId, bridge.sessionId);
        if (regMeta && (!batchMeta || regMeta.at >= batchMeta.at)) {
          const regUndone = await undoLastPinkyRegister(bridge);
          if (regUndone) {
            outcomes.push(regUndone);
            return;
          }
        }
        if (batchMeta) {
          const batchUndone = await undoLastPinkyBatchPoints(bridge);
          if (batchUndone) {
            outcomes.push(batchUndone);
            return;
          }
        }
        await bridge.undoLastAward();
        return;
      }

      case "points": {
        if (!bridge.classId || !bridge.sessionId) {
          outcomes.push(
            vi
              ? "Chưa có buổi học nào đang mở để cộng điểm."
              : "No active lesson is open for points right now.",
          );
          return;
        }
        const targets = resolvePointsTargets(
          st.to,
          bridge.roster,
          bridge.teams,
          bridge.pickedRef,
        );
        if (!targets.length) {
          outcomes.push(
            vi
              ? "Không tìm thấy học sinh phù hợp trong lớp hiện tại."
              : "Could not find matching students in this class.",
          );
          return;
        }
        const pts = Math.max(-VOICE_AWARD_MAX_POINTS, Math.min(VOICE_AWARD_MAX_POINTS, Math.round(Number(st.points || 0))));
        if (pts === 0) return;
        const skill = (st.skill as VoiceAwardSkill | null) ?? null;

        if (targets.length === 1 && totalImmediatePointsSteps <= 1 && st.to !== "class") {
          await bridge.awardSingleStudent({
            student: targets[0],
            points: pts,
            skill,
            heard: heardText,
            immediate,
          });
          spokeCustom = true;
          cardDeferred = true;
          return;
        }

        // Batch award for multiple students / whole class / team / multi-student turn
        const presentStudents: PinkyRosterStudent[] = [];
        const awayStudents: Array<{ student: PinkyRosterStudent; mark: "Absent" | "Excused" }> = [];
        for (const student of targets) {
          if (student.mark === "Absent" || student.mark === "Excused") {
            awayStudents.push({ student, mark: student.mark });
          } else {
            presentStudents.push(student);
          }
        }

        if (presentStudents.length > 0 || awayStudents.length > 0) {
          const targetClassId = bridge.classId;
          const targetSessionId = bridge.sessionId;
          const skillKey = saveKey({ points: pts, skill });
          let savedResult: AwardPointsResult | null = null;
          const rowIds = presentStudents.map(() => ({ point: newRowId(), skill: newRowId() }));

          if (presentStudents.length > 0) {
            const writeFn = () =>
              awardPoints({
                studentIds: presentStudents.map((s) => s.id),
                classId: targetClassId,
                skill: skillKey,
                points: pts,
                sessionId: targetSessionId,
                notes: formatNote(skill, heardText),
                allowOffline: true,
                rowIds,
                userId: bridge.userId,
              });
            try {
              savedResult = bridge.runSaveTurn ? await bridge.runSaveTurn(writeFn) : await writeFn();
              invalidatePinkyRosterCache();
              bridge.invalidateClassQueries(targetClassId);
            } catch {
              saveRefused = true;
              spokeCustom = true;
              return;
            }
          }

          const waitingIds: string[] = [];
          for (const away of awayStudents) {
            const wid = bridge.holdForRegister({
              student: away.student,
              points: pts,
              skill,
              heard: heardText,
              mark: away.mark,
            });
            if (typeof wid === "string" && wid) waitingIds.push(wid);
          }

          const label =
            presentStudents.length > 0
              ? presentStudents.length <= 3
                ? presentStudents.map((s) => s.name).join(", ")
                : vi
                  ? `${presentStudents.length} học sinh`
                  : `${presentStudents.length} students`
              : vi
                ? `${waitingIds.length} học sinh đang chờ điểm danh`
                : `${waitingIds.length} waiting student${waitingIds.length === 1 ? "" : "s"}`;
          const stepSummary = `${label} ${signed(pts)}${skill ? ` ${skillLabel(skill)}` : ""}`.trim();

          if (presentStudents.length > 0 && savedResult && !savedResult.kept) {
            confirmedLegs.push({
              names: presentStudents.map((s) => s.name),
              points: pts,
              wholeClass: st.to === "class",
            });
          } else {
            outcomes.push(stepSummary);
          }

          const leg: BatchPointsUndoLeg = {
            students: presentStudents.map((s) => ({ id: s.id, name: s.name })),
            points: pts,
            skill,
            skillKey,
            heardText,
            waitingIds,
            inFlight: Promise.resolve(savedResult),
            skillRowIds:
              writesSkillRow({ points: pts, skill }) && savedResult && !savedResult.kept
                ? rowIds.map((r) => r.skill)
                : [],
          };
          if (!currentTurnBatchSnap) {
            currentTurnBatchSnap = {
              turnId: turnUndoId,
              userId: bridge.userId,
              sessionId: targetSessionId,
              classId: targetClassId,
              at: Date.now(),
              summary: stepSummary,
              legs: [leg],
            };
            recordPinkyBatchPointsForTest(currentTurnBatchSnap);
          } else {
            currentTurnBatchSnap.legs.push(leg);
            currentTurnBatchSnap.summary = `${currentTurnBatchSnap.summary}, ${stepSummary}`;
          }
        }
        return;
      }

      case "register": {
        if (!bridge.sessionId) {
          outcomes.push(
            vi ? "Chưa có buổi học đang mở để điểm danh." : "No active lesson session for attendance.",
          );
          return;
        }
        const byRef = new Map(bridge.roster.map((s) => [s.ref, s]));
        const byId = new Map(bridge.roster.map((s) => [s.id, s]));
        const absentSet = new Set<string>(Array.isArray(st.absent) ? st.absent.map(String) : []);
        const excusedSet = new Set<string>(Array.isArray(st.excused) ? st.excused.map(String) : []);
        const lateSet = new Set<string>(Array.isArray(st.late) ? st.late.map(String) : []);
        const presentRefs: string[] =
          st.present === "rest"
            ? bridge.roster
                .map((s) => s.ref)
                .filter((r) => !absentSet.has(r) && !excusedSet.has(r) && !lateSet.has(r))
            : Array.isArray(st.present)
              ? st.present.map(String)
              : [];

        const plannedMarks = new Map<
          string,
          { student: PinkyRosterStudent; status: ExplicitAttendanceStatus }
        >();
        for (const r of presentRefs) {
          const s = byRef.get(r);
          if (s) plannedMarks.set(s.id, { student: s, status: "Present" });
        }
        for (const r of lateSet) {
          const s = byRef.get(r);
          if (s) plannedMarks.set(s.id, { student: s, status: "Late" });
        }
        for (const r of excusedSet) {
          const s = byRef.get(r);
          if (s) plannedMarks.set(s.id, { student: s, status: "Excused" });
        }
        for (const r of absentSet) {
          const s = byRef.get(r);
          if (s) plannedMarks.set(s.id, { student: s, status: "Absent" });
        }

        if (plannedMarks.size === 0) return;

        const batch = Array.from(plannedMarks.values()).map(({ student, status }) => ({
          studentId: student.id,
          status,
        }));

        const { data, error } = await supabase.functions.invoke("mark-attendance", {
          body: {
            sessionId: bridge.sessionId,
            batch,
          },
        });

        if (
          error ||
          (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string")
        ) {
          const fallback = vi ? "Điểm danh chưa được lưu" : "Attendance was not saved";
          const refusal = error
            ? await functionRefusalText(error, fallback)
            : String(
                (data as { message?: unknown; error?: unknown }).message ||
                  (data as { error?: unknown }).error ||
                  fallback,
              );
          const cleanRefusal = refusal.replace(/[.\s]+$/, "");
          outcomes.push(
            vi
              ? `Điểm danh chưa được lưu: ${cleanRefusal}. Vui lòng kiểm tra và xác nhận trên trang Điểm danh.`
              : `${cleanRefusal}. Please review and confirm on the Attendance page.`,
          );
          return;
        }

        const refusedIds = new Set(refusedStudentIds(data));
        const applied = Array.from(plannedMarks.values()).filter(
          ({ student }) => !refusedIds.has(student.id),
        );

        if (applied.length > 0) {
          const restorable: RegisterUndoSnapshot["restorable"] = [];
          const skippedNoPrior: string[] = [];
          for (const { student } of applied) {
            if (isExplicitAttendanceStatus(student.mark)) {
              restorable.push({ studentId: student.id, status: student.mark, name: student.name });
            } else {
              skippedNoPrior.push(student.name);
            }
          }
          lastRegisterUndo = {
            userId: bridge.userId,
            sessionId: bridge.sessionId,
            classId: bridge.classId,
            at: Date.now(),
            restorable,
            skippedNoPrior,
          };
          invalidatePinkyRosterCache();
          if (bridge.classId) bridge.invalidateClassQueries(bridge.classId);
          await bridge.recheckRegisterWaiting();
        }

        if (refusedIds.size > 0) {
          const enPartial = refusedBatchText(data, (id) => byId.get(id)?.name);
          const refusedNames = [...refusedIds]
            .map((id) => byId.get(id)?.name || (vi ? "Học sinh" : "Student"))
            .join(", ");
          outcomes.push(
            vi
              ? `Đã lưu ${applied.length} học sinh; giữ nguyên ${refusedNames} vì có bằng chứng có mặt trong lớp. Vui lòng kiểm tra và xác nhận trên trang Điểm danh.`
              : `${(enPartial || `Saved ${applied.length} mark(s); kept ${refusedNames}`).replace(/[.\s]+$/, "")}. Please review and confirm on the Attendance page.`,
          );
        } else {
          const savedCount = applied.length;
          outcomes.push(
            vi
              ? `Đã cập nhật điểm danh (${savedCount} học sinh).`
              : `Updated attendance (${savedCount} student${savedCount === 1 ? "" : "s"}).`,
          );
        }
        return;
      }

      case "timer": {
        const secs = Math.max(1, Math.min(7200, Number(st.seconds || 60)));
        bridge.timer.start(secs);
        if (st.start === false) bridge.timer.pause();
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        const txt =
          mins > 0
            ? vi
              ? `Đã bật hẹn giờ ${mins} phút${rem ? ` ${rem} giây` : ""}.`
              : `Started a ${mins} minute${mins === 1 ? "" : "s"}${rem ? ` ${rem} second` : ""} timer.`
            : vi
              ? `Đã bật hẹn giờ ${rem} giây.`
              : `Started a ${rem} second timer.`;
        outcomes.push(txt);
        return;
      }

      case "timer_control": {
        if (st.action === "pause") {
          bridge.timer.pause();
          outcomes.push(vi ? "Đã tạm dừng đồng hồ." : "Paused the timer.");
        } else if (st.action === "resume") {
          bridge.timer.resume();
          outcomes.push(vi ? "Đã tiếp tục đồng hồ." : "Resumed the timer.");
        } else {
          bridge.timer.reset();
          outcomes.push(vi ? "Đã đặt lại đồng hồ." : "Reset the timer.");
        }
        return;
      }

      case "pick": {
        const pool = bridge.roster.filter((s) => s.here !== false);
        if (!pool.length) {
          bridge.openClassroomTools("spinner");
          outcomes.push(vi ? "Đã mở vòng quay tên." : "Opened the name spinner.");
          return;
        }
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        bridge.setPickedRef(chosen.ref);
        const display = chosen.nicknames[0] ? `${chosen.name} (${chosen.nicknames[0]})` : chosen.name;
        const line = vi ? `Bạn được chọn: ${display}!` : `Picked ${display}!`;
        outcomes.push(line);
        void speakPinkyReply(line, { lang: bridge.lang });
        spokeCustom = true;
        return;
      }

      case "dice": {
        const count = Number(st.count) === 2 ? 2 : 1;
        const d1 = 1 + Math.floor(Math.random() * 6);
        const d2 = 1 + Math.floor(Math.random() * 6);
        const line =
          count === 2
            ? vi
              ? `Xúc xắc: ${d1} và ${d2} (tổng ${d1 + d2}).`
              : `Rolled ${d1} and ${d2} (total ${d1 + d2}).`
            : vi
              ? `Xúc xắc ra số ${d1}!`
              : `Rolled a ${d1}!`;
        outcomes.push(line);
        void speakPinkyReply(line, { lang: bridge.lang });
        spokeCustom = true;
        return;
      }

      case "number": {
        const max = Math.max(2, Number(st.max || 10));
        const val = 1 + Math.floor(Math.random() * max);
        const line = vi ? `Số ngẫu nhiên (1–${max}): ${val}!` : `Random number (1–${max}): ${val}!`;
        outcomes.push(line);
        void speakPinkyReply(line, { lang: bridge.lang });
        spokeCustom = true;
        return;
      }

      case "teams": {
        const pool = [...bridge.roster.filter((s) => s.here !== false)];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const customNames: string[] = Array.isArray(st.names) ? st.names.map(String) : [];
        let built: PinkyTeamGroup[] = [];
        if (Array.isArray(st.groups) && st.groups.length) {
          built = st.groups.map((refs: string[], idx: number) => ({
            label: customNames[idx] || (vi ? `Đội ${idx + 1}` : `Team ${idx + 1}`),
            refs,
          }));
        } else if (pool.length > 0) {
          const count = st.size
            ? Math.max(2, Math.ceil(pool.length / Number(st.size)))
            : Math.max(2, Math.min(pool.length, Number(st.count || 2)));
          built = Array.from({ length: count }, (_, idx) => ({
            label: customNames[idx] || (vi ? `Đội ${idx + 1}` : `Team ${idx + 1}`),
            refs: [],
          }));
          pool.forEach((student, idx) => {
            built[idx % count].refs.push(student.ref);
          });
        }
        if (built.length) {
          bridge.setTeams(built);
          const byRef = new Map(bridge.roster.map((s) => [s.ref, s.nicknames[0] || s.name.split(/\s+/).slice(-1)[0]]));
          const preview = built
            .map((t) => `${t.label}: ${t.refs.map((r) => byRef.get(r) || r).join(", ")}`)
            .join(" | ");
          outcomes.push(preview);
        } else {
          bridge.openClassroomTools("teams");
          outcomes.push(vi ? "Đã mở chia đội." : "Opened Team Maker.");
        }
        return;
      }

      case "music": {
        if (st.mood === "off") {
          music.stop();
          outcomes.push(vi ? "Đã tắt nhạc nền." : "Stopped background music.");
        } else {
          const mood = (["calm", "energetic", "space"].includes(st.mood) ? st.mood : "calm") as Mood;
          music.play(mood);
          outcomes.push(vi ? `Đang phát nhạc nền (${mood}).` : `Playing ${mood} music.`);
        }
        return;
      }

      case "chime":
        playChime();
        outcomes.push(vi ? "Đã rung chuông tập trung." : "Rang the focus chime.");
        return;

      case "noise":
        if (st.on !== false) {
          bridge.noiseMeter.start();
          outcomes.push(vi ? "Đã bật đo tiếng ồn." : "Started the noise meter.");
        } else {
          bridge.noiseMeter.stop();
          outcomes.push(vi ? "Đã tắt đo tiếng ồn." : "Stopped the noise meter.");
        }
        return;

      case "leaderboard":
        bridge.navigate("/teacher/leaderboards");
        navigated = true;
        outcomes.push(vi ? "Đã mở bảng xếp hạng." : "Opened the leaderboard.");
        return;

      case "screen": {
        const toolMap: Record<string, string> = {
          timer: "timer",
          teams: "teams",
          pick: "spinner",
          dice: "dice",
          number: "number",
          board: "board",
        };
        bridge.openClassroomTools(toolMap[st.tool] || "timer");
        outcomes.push(vi ? "Đã mở công cụ lớp học." : "Opened Classroom Tools.");
        return;
      }

      case "open": {
        const route = resolveHecScreenRoute(st.tab, bridge.classId);
        if (route === "__OPEN_TOOLS__") {
          bridge.openClassroomTools();
          outcomes.push(vi ? "Đã mở công cụ lớp học." : "Opened Classroom Tools.");
        } else if (route) {
          bridge.navigate(route);
          navigated = true;
          outcomes.push(vi ? `Đã mở ${st.tab}.` : `Opened ${st.tab}.`);
        }
        return;
      }

      case "homework": {
        if (!bridge.classId) {
          bridge.navigate("/teacher/assignments");
          outcomes.push(vi ? "Đã mở trang bài tập." : "Opened Assignments.");
          return;
        }
        const homeworkTitle = String(st.title || "").trim().slice(0, 140);
        if (!homeworkTitle) {
          bridge.navigate("/teacher/assignments");
          outcomes.push(vi ? "Đã mở trang bài tập." : "Opened Assignments.");
          return;
        }
        const dueDate =
          typeof st.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(st.due)
            ? st.due
            : new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
        const bodyText = st.details ? String(st.details).trim().slice(0, 1200) || null : null;
        const byRef = new Map(bridge.roster.map((s) => [s.ref, s.id]));
        const scopedStudentIds =
          st.for && typeof st.for === "object" && Array.isArray(st.for.students)
            ? st.for.students
                .map((r: unknown) => byRef.get(String(r)))
                .filter((id: string | undefined): id is string => typeof id === "string" && id.length > 0)
            : [];

        const basePayload: TablesInsert<"homeworks"> = {
          class_id: bridge.classId,
          title: homeworkTitle,
          body: bodyText,
          due_date: dueDate,
          created_by: bridge.userId || null,
        };
        const insertPayload: TablesInsert<"homeworks"> =
          scopedStudentIds.length > 0
            ? ({ ...basePayload, student_ids: scopedStudentIds } as TablesInsert<"homeworks">)
            : basePayload;

        const { error } = await supabase.from("homeworks").insert(insertPayload);
        if (!error) {
          bridge.invalidateClassQueries(bridge.classId);
          outcomes.push(
            vi ? `Đã tạo bài tập “${homeworkTitle}”.` : `Created homework “${homeworkTitle}”.`,
          );
        } else {
          bridge.navigate("/teacher/assignments");
          outcomes.push(vi ? "Đã mở trang bài tập để kiểm tra." : "Opened Assignments to finish setup.");
        }
        return;
      }

      case "remind": {
        const text = String(st.text || "").trim();
        if (!text) return;
        const ms = Number(st.in) > 0 ? Number(st.in) * 1000 : typeof st.at === "string" ? delayMsUntilTime(st.at) : 60_000;
        window.setTimeout(() => {
          playChime();
          const msg = `${PINKY_CONFIG.assistantName}: ${text}`;
          toast.info(msg);
          void speakPinkyReply(text, { lang: bridge.lang });
        }, ms);
        outcomes.push(
          vi ? `Đã đặt lời nhắc: “${text}”.` : `Reminder set: “${text}”.`,
        );
        return;
      }

      case "press":
      case "scroll":
      case "fill": {
        if (navigated || st.on) {
          await new Promise((r) => window.setTimeout(r, 420));
        }
        const ok = executeScreenDomStep(st);
        if (ok) {
          outcomes.push(copy.doneSpoken);
        }
        return;
      }
    }
  };

  for (const st of steps) {
    await runSingleStep(st);
    if (saveRefused) break;
  }

  if (saveRefused) {
    return {
      summary: notSavedWords(bridge.lang),
      spokeCustom: true,
      saveRefused: true,
    };
  }

  if (confirmedLegs.length > 0 && currentTurnBatchSnap) {
    const confirmText = formatConfirmedAward(confirmedLegs, bridge.lang);
    const snapTurnId = currentTurnBatchSnap.turnId;
    bridge.onAwardConfirmed?.({
      text: confirmText,
      lang: bridge.lang,
      undo: () => undoPinkyBatchByTurnId(snapTurnId, bridge),
    });
    outcomes.push(confirmText);
    spokeCustom = true;
  }

  return {
    summary: outcomes.filter(Boolean).join(" • ") || (cardDeferred ? "" : copy.doneSpoken),
    spokeCustom,
    cardDeferred,
  };
}
