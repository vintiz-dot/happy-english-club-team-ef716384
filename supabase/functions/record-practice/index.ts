/**
 * record-practice Edge Function
 * ===============================
 * Records a single practice answer for a vocabulary word. Awards +20
 * `vocabulary_quiz` points on a correct answer via point_transactions —
 * the aggregation trigger then rolls this into
 * student_points.vocabulary_quiz_points and student_points.total_points.
 *
 * Idempotency: practice attempts are append-only (the activity log is a
 * historical record). Points stack up across attempts.
 *
 * AUTH: requires a signed-in user (verify_jwt + authenticateUser). Points
 * are awarded to the CALLER, whose identity comes from the JWT — never from
 * the body. Passing a `user_id` field has no effect; it is ignored.
 *
 * Input: {
 *   word: string,
 *   correct: boolean,
 *   class_id?: string,    // optional override for multi-class students
 * }
 *
 * Output: {
 *   success: boolean,
 *   points_awarded: number,
 *   class_id?: string,
 *   reason?: "missing_class_choice"|"unknown_student"|...,
 *   classes?: Array<{ id: string; name: string }>,
 * }
 */

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { authenticateUser } from "../_lib/auth.ts";
import { checkRateLimit, rateLimitResponse } from "../_lib/rate-limit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const CORRECT_POINTS = 20;
const MAX_POINTS_PER_WORD = 30;
const DAILY_PRACTICE_POINTS_CAP = 200; // 10 practiced words/day, matching save-word's 10-word daily cap
const MAX_WORD_LENGTH = 60;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// deno-lint-ignore no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

function hanoiToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function awardVocabularyPoints(
  sb: SupabaseClient,
  studentId: string,
  classId: string,
  userId: string,
  delta: number,
  word: string | null,
  today: string,
): Promise<void> {
  const { error } = await sb.from("point_transactions").insert({
    student_id: studentId,
    class_id: classId,
    points: delta,
    type: "vocabulary_quiz",
    date: today,
    created_by: userId,
    notes: word ? `vocab practice: ${word}` : "vocab practice",
  });
  if (error) throw error;
}

async function getWordPointsEarned(
  sb: SupabaseClient,
  studentId: string,
  word: string,
): Promise<number> {
  const { data, error } = await sb
    .from("point_transactions")
    .select("points")
    .eq("student_id", studentId)
    .eq("type", "vocabulary_quiz")
    .in("notes", [`vocab save: ${word}`, `vocab practice: ${word}`]);
  if (error) throw error;
  return (data || []).reduce((sum: number, r: any) => sum + (r.points || 0), 0);
}

async function getPracticePointsToday(
  sb: SupabaseClient,
  studentId: string,
  today: string,
): Promise<number> {
  const { data, error } = await sb
    .from("point_transactions")
    .select("points")
    .eq("student_id", studentId)
    .eq("type", "vocabulary_quiz")
    .eq("date", today)
    .like("notes", "vocab practice:%");
  if (error) throw error;
  return (data || []).reduce((sum: number, r: any) => sum + (r.points || 0), 0);
}

async function isWordInStudentBank(
  sb: SupabaseClient,
  userId: string,
  studentId: string,
  word: string,
): Promise<boolean> {
  const { data: byUser, error: userErr } = await sb
    .from("student_vocabulary_entries")
    .select("id")
    .eq("user_id", userId)
    .eq("word", word)
    .limit(1);
  if (userErr) throw userErr;
  if (byUser && byUser.length > 0) return true;

  const { data: byStudent, error: studentErr } = await sb
    .from("student_vocabulary_entries")
    .select("id")
    .eq("student_id", studentId)
    .eq("word", word)
    .limit(1);
  if (studentErr) throw studentErr;
  return !!(byStudent && byStudent.length > 0);
}

async function resolveStudentAndClass(
  sb: SupabaseClient,
  userId: string,
  classIdHint: string | undefined,
  studentIdHint: string | undefined,
  today: string,
): Promise<
  | { kind: "ok"; studentId: string; classId: string | null; classes: Array<{ id: string; name: string }> }
  | { kind: "need_class"; classes: Array<{ id: string; name: string }> }
  | { kind: "unknown_student" }
> {
  const { data: students, error: stuErr } = await sb
    .from("students")
    .select("id")
    .eq("linked_user_id", userId)
    .order("created_at", { ascending: true })
    .limit(10);
  if (stuErr) throw stuErr;
  if (!students || students.length === 0) return { kind: "unknown_student" };

  const student =
    (studentIdHint && UUID_RE.test(studentIdHint) && students.find((s: any) => s.id === studentIdHint))
    || students[0];

  const { data: enrolls, error: enrErr } = await sb
    .from("enrollments")
    .select("class_id, classes!inner(id, name, is_active)")
    .eq("student_id", student.id)
    .or(`end_date.is.null,end_date.gte.${today}`);
  if (enrErr) throw enrErr;

  const activeClasses: Array<{ id: string; name: string }> = (enrolls || [])
    .map((e: any) => e.classes)
    .filter((c: any) => c && c.is_active)
    .map((c: any) => ({ id: c.id, name: c.name }));

  if (activeClasses.length === 0) {
    return { kind: "ok", studentId: student.id, classId: null, classes: [] };
  }
  if (activeClasses.length === 1) {
    return { kind: "ok", studentId: student.id, classId: activeClasses[0].id, classes: activeClasses };
  }
  if (classIdHint && activeClasses.some((c) => c.id === classIdHint)) {
    return { kind: "ok", studentId: student.id, classId: classIdHint, classes: activeClasses };
  }
  return { kind: "need_class", classes: activeClasses };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const { word, correct, class_id, student_id } = await req.json().catch(() => ({}));

    if (typeof correct !== "boolean") {
      return respond({ success: false, reason: "missing_correct" }, 400);
    }

    const cleanWord = typeof word === "string"
      ? word.replace(/\s+/g, " ").trim().toLowerCase()
      : "";
    if (!cleanWord || cleanWord.length > MAX_WORD_LENGTH || CONTROL_CHAR_RE.test(cleanWord)) {
      return respond({ success: false, reason: "invalid_word" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !supabaseKey) {
      return respond({ success: false, reason: "db_unconfigured" }, 503);
    }
    const sb = createClient(supabaseUrl, supabaseKey);

    // ── Identity comes from the verified JWT, never the request body ────
    // This was an unauthenticated endpoint that took `user_id` from the
    // payload and awarded points for it — anyone could inflate any
    // student's score. body.user_id is now ignored entirely.
    const caller = await authenticateUser(req, sb);
    if (!caller || caller.isServiceRole) {
      return respond({ success: false, reason: "unauthorized" }, 401);
    }
    const user_id = caller.userId;

    const rl = checkRateLimit(`record-practice:${user_id}`, 60, 10 * 60_000, "user");
    if (rl.limited) return rateLimitResponse(rl.resetAt, corsHeaders);

    const today = hanoiToday();
    const resolved = await resolveStudentAndClass(
      sb,
      user_id,
      typeof class_id === "string" ? class_id : undefined,
      typeof student_id === "string" ? student_id : undefined,
      today,
    );
    if (resolved.kind === "need_class") {
      return respond({
        success: false,
        reason: "missing_class_choice",
        classes: resolved.classes,
        message: "You're in multiple classes. Pick which class earns the points.",
      });
    }

    const studentId = resolved.kind === "ok" ? resolved.studentId : null;
    const chosenClassId = resolved.kind === "ok" ? resolved.classId : null;

    if (!studentId) {
      return respond({ success: true, points_awarded: 0, class_id: null, reason: "unknown_student" });
    }

    // Only words actually present in the student's vocabulary bank can earn practice points or be logged.
    const inBank = await isWordInStudentBank(sb, user_id, studentId, cleanWord);
    if (!inBank) {
      return respond({ success: true, points_awarded: 0, class_id: chosenClassId, reason: "word_not_in_bank" });
    }

    let pointsAwarded = 0;
    if (correct && chosenClassId) {
      try {
        const [alreadyEarned, todayEarned] = await Promise.all([
          getWordPointsEarned(sb, studentId, cleanWord),
          getPracticePointsToday(sb, studentId, today),
        ]);
        const wordBudget = Math.max(0, MAX_POINTS_PER_WORD - alreadyEarned);
        const dailyBudget = Math.max(0, DAILY_PRACTICE_POINTS_CAP - todayEarned);
        const pointsToAward = Math.min(CORRECT_POINTS, wordBudget, dailyBudget);
        if (pointsToAward > 0) {
          await awardVocabularyPoints(sb, studentId, chosenClassId, user_id, pointsToAward, cleanWord, today);
          pointsAwarded = pointsToAward;
        }
      } catch (e) {
        console.error("award points failed:", e);
      }
    }

    try {
      const { error: logErr } = await sb.from("vocab_activity_log").insert({
        user_id,
        student_id: studentId,
        class_id: chosenClassId,
        word: cleanWord,
        activity_type: correct ? "practice_correct" : "practice_incorrect",
        points_awarded: pointsAwarded,
      });
      if (logErr) console.warn("activity log:", logErr.message);
    } catch (e) {
      console.warn("activity log:", e);
    }

    return respond({
      success: true,
      points_awarded: pointsAwarded,
      class_id: chosenClassId,
    });
  } catch (error: any) {
    console.error("record-practice error:", error);
    return respond({ success: false, reason: "internal_error" }, 500);
  }
});
