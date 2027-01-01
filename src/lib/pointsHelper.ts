import { supabase } from "@/integrations/supabase/client";
import { dayjs, monthKey, todayKey } from "@/lib/date";
import { shouldTrackInSkillAssessments, formatSkillLabel } from "@/lib/skillConfig";
import { gotNoAnswer, keepOrSendPoints, newRowId, waitSignal } from "@/lib/classroomOutboxLive";
import type { PointsTap } from "@/lib/classroomOutbox";

export interface AwardPointsParams {
  studentIds: string[];
  classId: string;
  skill: string;
  points: number;
  subTag?: string;
  homeworkId?: string;
  homeworkTitle?: string;
  homeworkDueDate?: string;
  notes?: string;
  sessionId?: string;
  /**
   * In class (the student popover, the live grid, voice points): when the server does not answer, keep the
   * award on this device and send it by itself later (src/lib/classroomOutbox.ts). The result then says
   * `kept`. Off by default: an office screen still waits for the server and says what it answered.
   */
  allowOffline?: boolean;
  /** The person giving the points, when the page knows it (no sign-in check over the network then). */
  userId?: string;
  /**
   * Row ids made by the caller, one pair for each child in `studentIds` order (12 Dec 2026, voice points
   * that waited for the register): an award that is tried again after a failed save keeps its ids, so
   * with `allowOffline` the rows are stored once however often they are sent. Left out: new ids here.
   */
  rowIds?: Array<{ point: string; skill: string } | undefined>;
}

export interface AwardPointsResult {
  success: boolean;
  studentIds: string[];
  skill: string;
  points: number;
  /** Kept on this device, not on the server yet: it is sent by itself when the server answers. */
  kept?: boolean;
  /** The ids of the point rows (made on this device). */
  transactionIds: string[];
}

/** The person signed in, read from this browser's session (no network unless the sign-in must be renewed). */
async function signedInUserId(): Promise<string> {
  const got = await Promise.race([
    supabase.auth.getSession(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000)),
  ]);
  const id = got && !got.error ? got.data.session?.user?.id : undefined;
  if (!id) throw new Error("Not signed in. Sign in again, then give the points again.");
  return id;
}

/**
 * Award points to one or more students.
 * Handles dual-insert: skill_assessments (for skills) + point_transactions (always).
 *
 * Every row carries an id made here. With `allowOffline` the rows are inserted "ignoring a row whose id is
 * already stored", so the same award sent twice (a lost answer, then the outbox) is stored once.
 */
export async function awardPoints(params: AwardPointsParams): Promise<AwardPointsResult> {
  const { studentIds, classId, skill, points, subTag, homeworkId, homeworkTitle, homeworkDueDate, notes, sessionId } = params;

  const userId = params.userId || (await signedInUserId());

  const today = todayKey();
  const currentMonth = monthKey();
  
  // For homework, use the due date for month attribution if provided
  const isHomework = skill === "homework";
  const isReadingTheory = skill === "reading_theory";
  const effectiveDate = (isHomework && homeworkDueDate) ? homeworkDueDate : today;
  const effectiveMonth = effectiveDate.slice(0, 7);
  
  // Determine transaction type
  const shouldTrackSkill = shouldTrackInSkillAssessments(skill);
  const isCorrection = skill === "correction";
  const isAdjustment = skill === "adjustment";

  // Keep the lesson link on class points even when awarded after the register is saved (Held)
  // or from a screen that did not pre-read sessionId.
  const isClassPoint = !isHomework && !isCorrection && !isAdjustment && !isReadingTheory;
  const resolvedSessionId = sessionId || (isClassPoint && classId ? await getTodaySession(classId) : null);
  
  // Get type for point_transactions
  let transactionType: string;
  if (isHomework) {
    transactionType = "homework";
  } else if (isCorrection) {
    transactionType = "correction";
  } else if (isAdjustment) {
    transactionType = "adjustment";
  } else if (isReadingTheory) {
    transactionType = "reading_theory";
  } else {
    transactionType = "participation";
  }

  // Build notes/description
  const displayNotes = notes || formatSkillLabel(skill, subTag);

  // Prepare skill_assessments records (for skills AND behaviors like focus/teamwork)
  const skillAssessments = shouldTrackSkill ? studentIds.map((studentId, i) => ({
    id: params.rowIds?.[i]?.skill || newRowId(),
    student_id: studentId,
    class_id: classId,
    session_id: resolvedSessionId || null,
    skill: skill,
    // A skill score is 0 to 100 (the table refuses more); the points row below keeps the whole award.
    score: points > 100 ? 100 : points,
    date: today,
    created_by: userId,
    teacher_comment: subTag || null,
  })) : [];

  // Prepare point_transactions records (always)
  // Use effectiveDate/Month for homework, today/currentMonth for others
  const pointTransactions = studentIds.map((studentId, i) => ({
    id: params.rowIds?.[i]?.point || newRowId(),
    student_id: studentId,
    class_id: classId,
    session_id: resolvedSessionId || null,
    type: transactionType,
    points: points,
    date: effectiveDate,
    month: effectiveMonth,
    notes: displayNotes,
    created_by: userId,
    homework_id: isHomework && homeworkId ? homeworkId : null,
    homework_title: isHomework && homeworkTitle ? homeworkTitle : null,
  }));

  const transactionIds = pointTransactions.map((r) => r.id);

  if (params.allowOffline) {
    const tap: PointsTap = {
      kind: "points",
      id: pointTransactions[0]?.id ?? newRowId(),
      userId,
      classId,
      at: Date.now(),
      tries: 0,
      label: displayNotes,
      points,
      studentIds,
      skillRows: skillAssessments,
      pointRows: pointTransactions,
    };
    if (pointTransactions.length === 0) return { success: true, studentIds, skill, points, transactionIds };
    const result = await keepOrSendPoints(tap);
    if (result.kind === "saved") return { success: true, studentIds, skill, points, transactionIds };
    if (result.kind === "kept") return { success: true, studentIds, skill, points, kept: true, transactionIds };
    if (result.kind === "refused") throw new Error(result.message);
    throw new Error(`${result.why}. These points may or may not have been saved`);
  }

  // Insert skill assessments if applicable
  if (skillAssessments.length > 0) {
    const { error: skillError } = await supabase
      .from("skill_assessments")
      .insert(skillAssessments);
    if (skillError) throw skillError;
  }

  // Insert point transactions
  const { error: pointError } = await supabase
    .from("point_transactions")
    .insert(pointTransactions);
  if (pointError) throw pointError;

  return { success: true, studentIds, skill, points, transactionIds };
}

const TODAY_SESSION_PREFIX = "hec-today-session:v1:";

function rememberTodaySession(classId: string, date: string, id: string | null) {
  try {
    window.localStorage.setItem(`${TODAY_SESSION_PREFIX}${classId}`, JSON.stringify({ date, id }));
  } catch {
    /* nothing kept */
  }
}

function rememberedTodaySession(classId: string, date: string): string | null {
  try {
    const raw = window.localStorage.getItem(`${TODAY_SESSION_PREFIX}${classId}`);
    const v = raw ? (JSON.parse(raw) as { date?: unknown; id?: unknown }) : null;
    return v && v.date === date && typeof v.id === "string" && v.id ? v.id : null;
  } catch {
    return null;
  }
}

/**
 * Get the active session for a class today (if any)
 */
export async function getTodaySession(classId: string): Promise<string | null> {
  return (await readTodaySession(classId)).id;
}

/**
 * Pick today's active or most-recently-started lesson (including Held lessons so post-class points keep their link).
 */
export function pickTodaySession<T extends { id: string; start_time?: string | null; end_time?: string | null }>(
  lessons: T[],
  nowTime: string,
): T | null {
  if (!lessons.length) return null;
  const running = lessons.find((l) => !!l.start_time && !!l.end_time && l.start_time <= nowTime && nowTime <= l.end_time);
  if (running) return running;
  const started = lessons.filter((l) => !!l.start_time && l.start_time <= nowTime);
  return started[started.length - 1] ?? lessons[0] ?? null;
}

/**
 * Remember today's lesson of a class from another read that found it (the live strip reads every lesson of the
 * day), so a popover opened for the first time during a freeze still knows its lesson.
 */
export function noteTodaySession(classId: string, id: string | null | undefined): void {
  if (id) rememberTodaySession(classId, todayKey(), id);
}

/**
 * Today's lesson (Scheduled or Held, on the Hanoi clock), read with a time limit; with no answer (a frozen server)
 * this device's last answer for today is used (`noAnswer` then says so), so attendance and points in or after class
 * still keep their lesson link (src/lib/classroomOutbox.ts).
 */
export async function readTodaySession(classId: string): Promise<{ id: string | null; noAnswer: boolean }> {
  const today = todayKey();
  const nowTime = dayjs().tz().format("HH:mm:ss");
  try {
    const { data, error } = await supabase
      .from("sessions")
      .select("id, start_time, end_time")
      .eq("class_id", classId)
      .eq("date", today)
      .in("status", ["Scheduled", "Held"])
      .order("start_time")
      .abortSignal(waitSignal(8_000));
    if (!error) {
      const picked = pickTodaySession(data ?? [], nowTime);
      rememberTodaySession(classId, today, picked?.id || null);
      return { id: picked?.id || null, noAnswer: false };
    }
    if (!gotNoAnswer(error)) return { id: null, noAnswer: false };
  } catch {
    /* no answer */
  }
  return { id: rememberedTodaySession(classId, today), noAnswer: true };
}

export interface ActiveSession {
  id: string;
  start_time: string;
  end_time: string;
  class_id: string;
}

/**
 * Get the currently active session for a class (one that is running right now, in Hanoi time)
 */
export async function getCurrentSession(classId: string): Promise<ActiveSession | null> {
  const today = todayKey();
  const now = dayjs().tz().format("HH:mm:ss");
  
  const { data } = await supabase
    .from("sessions")
    .select("id, start_time, end_time, class_id")
    .eq("class_id", classId)
    .eq("date", today)
    .in("status", ["Scheduled", "Held"])
    .lte("start_time", now)
    .gte("end_time", now)
    .order("start_time")
    .limit(1);
  
  return data?.[0] ?? null;
}
