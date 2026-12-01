/**
 * FamilyDashboard — the parents' home, "The Learning Portrait" (Aurelia FAM-HOME).
 *
 * Family-role users previously had NO landing page at all (Dashboard.tsx
 * redirected every other role and left family on a blank screen). This
 * gives parents a per-child portrait — the teacher-approved CEFR level,
 * points, attendance, the latest approved lesson note and practice at home —
 * plus the HEC assistant behind a button for questions in their own words.
 *
 * Every query here runs through the parent's own session, so RLS decides
 * what is visible: their children, and only their children (policies from
 * migration 20260730130000). It never calls a tuition function: the
 * tuition row states no amount (NeedsYouCard).
 *
 * Aurelia FAM-HOME round 2 (29 Nov 2026), the two named read fixes:
 *  - the register: `attendance` has NO date column, so the old `.gte("date", since)` failed on the live database
 *    (the batched read errored, the per-child fallback errored too and every child read as 0 of 0, or after round 1
 *    as a permanent "could not be loaded"). Each mark is now read WITH ITS LESSON
 *    (`status, sessions!inner(date, status)`), filtered on the lesson's date from `since` up to and including today on
 *    the Hanoi clock, and cancelled lessons are left out: a future lesson's placeholder mark or a cancelled lesson
 *    never counts as attended or held.
 *  - the latest lesson: enrolments are read with their dates; notes are asked for only for classes the child is
 *    enrolled in today, and a note is used only when its lesson date falls inside an enrolment of that class.
 * A failed read is shown as a failure with Retry, never as "no children" or an empty part.
 *
 * Round 3: the register reads a mark ONLY when its lesson's stored status is "Held" (`.eq("sessions.status", "Held")`
 * in both paths, and `registerRows`), so a lesson later today or a past lesson whose register was never saved (both
 * carry a seeded "Present" nobody made) counts for nothing.
 *
 * Phone order (the primary canvas, parents mostly read this in the Zalo in-app browser): one greeting line, the
 * children's tabs (2+), then the selected child's portrait: an unread-messages alert only when there is one, the
 * portrait band (name, approved level, this week), then the lesson, the register and the rest.
 *
 * Round 4: the home also SELECTS the child it shows when none is chosen (once; see the effect), the tuition row is one
 * of the portrait's "Elsewhere" rows, the loading state is shaped like the band, and the only arrival motion is the
 * band's once-a-day Welcome (the Page entrance is off; the cross-fade plays only after a tab switch).
 *
 * C1 FAM (R4 Minor 3): the register's select also names `marked_by` and `notes` (columns of attendance.Row), so a held
 * lesson's untouched seed ("Present", nobody's mark, no note) no longer reads as attended: it is left out of every count
 * and the register says how many there are. Same tables, filters and limits; the two added columns are the only read
 * change, and neither leaves fetchChildren (the note is never kept or shown).
 *
 * C2 FAM (QA-ENGINEERING-2, R5 Minors 3, 5, 6): the note's TEXT no longer reaches the browser at all. The register's
 * select is `session_id, status, marked_by, sessions!inner(date, status)`; a second read of the same rows filters
 * `status = Present`, `marked_by is null`, `notes is null` (a held lesson in the window) and selects only which lesson,
 * so the seeds are told apart by the database's filter, not by reading notes. The rule is unchanged: a Present nobody
 * marked and with no note is not counted as attended. Those lessons are now dated on the portrait; the tabs carry each
 * child's age; a switch is announced however it was made (useChildSwitched).
 *
 * C6 FAM (R9 Major 1): with nobody studying now, the home asks Tuition's question (useLeftChildren, for the logins
 * Tuition asks for: childSelection.asksLeftChildren) and decides with Tuition's rule (childSelection.emptyRosterState):
 * a family whose children have all left is told so,
 * with one way to their bills, never "No children are linked"; a failed read says it could not check, with Try again.
 */
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  Page,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { motionDur, useMotionLevel } from "@/components/fx/motion";
import { UnreadAlert } from "@/components/family/NeedsYouCard";
import { greetingKey } from "@/components/family/FamilyGreeting";
import { FamilyBi } from "@/components/family/FamilyBi";
import { ChildPortrait } from "@/components/family/portrait/ChildPortrait";
import { PortraitSkeleton } from "@/components/family/portrait/PortraitSkeleton";
import { FamilyAssistant } from "@/components/family/portrait/FamilyAssistant";
import type { AttendanceMark } from "@/components/family/portrait/AttendanceStrip";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import type { ShortCause } from "@/components/family/weekSentence";
import { useChildSwitched } from "@/components/family/useChildSwitched";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";
import { ageLine } from "@/components/family/SiblingLinks";
import { RetryNote } from "@/components/family/ChildPageStates";
import { AllLeftHome, AllLeftNoBills } from "@/components/family/AllLeftStates";
import { asksLeftChildren, emptyRosterState, leftChildrenWithBills, leftReadOf, monthsOffered } from "@/components/family/childSelection";
import { useLeftChildren } from "@/components/family/tuition/useLeftChildren";
import { billShownInMonth } from "@/lib/finance/monthRoster";
import { dayjs } from "@/lib/date";

// The points history (and its chart library) loads only when a parent opens it.
const PointsHistoryDialog = lazy(() =>
  import("@/components/student/PointsHistoryDialog").then((m) => ({ default: m.PointsHistoryDialog })),
);

interface ChildSummary {
  id: string;
  full_name: string;
  avatar_url: string | null;
  cefr: string | null;
  journey: string | null;
  total_points: number;
  /** The child's level (server), when the summary is available. */
  level?: number;
  attendance: { present: number; total: number };
  lessons: Array<{ lesson_date: string; title: string | null; summary: string | null; homework: string | null }>;
  /** Aurelia FAM-HOME: when the approved level was assessed (cefr_assessments.assessed_at). */
  cefrAt?: string | null;
  /** Aurelia FAM-HOME: the approved-level read failed (not "no level"). */
  levelFailed?: boolean;
  /** Aurelia FAM-HOME: the points read failed, so the figure would not be the child's. */
  pointsFailed?: boolean;
}

// BEGIN fetchChildren
/**
 * Aurelia FAM-HOME: the portrait needs each register row's DATE, and to know when a read failed (so a failure is
 * not drawn as "no marks" or "no note"). Both ride on a symbol key: JSON.stringify skips symbol keys, and object
 * spread (withApprovedLevels, withPoints) carries it along. scripts/familyDashboardBatch.test.ts reads it.
 */
const PORTRAIT_EXTRA = Symbol.for("hec.family.portraitExtra");
type AttRow = { date: string; status: string };
function withPortraitExtra(
  c: ChildSummary,
  attendance: AttRow[] | null,
  lessonsFailed: boolean,
  registerMayBeShort: boolean,
  registerShortCause: ShortCause | null = null,
  registerUnmarkedDays: string[] = [],
): ChildSummary {
  (c as unknown as Record<symbol, unknown>)[PORTRAIT_EXTRA] = {
    attendance: attendance ? attendance.map((r) => ({ date: r.date, status: r.status })) : null,
    lessonsFailed,
    registerMayBeShort,
    // Round 5 (R4 Minor 2): WHY it may be short, so the caveat names a failed read as one ("unread"), not as a class
    // the child left ("ended"). Presentation only: registerMayBeShort itself is unchanged.
    registerShortCause: registerMayBeShort ? registerShortCause ?? "ended" : null,
    // C1 FAM (R4 Minor 3): held lessons whose only row is the seeded "Present" nobody made; 0 when the register failed.
    registerUnmarked: attendance ? registerUnmarkedDays.length : 0,
    // C2 FAM (R5 Minor 5): those lessons' dates, oldest first, so the register can say which lesson to ask about.
    registerUnmarkedDates: attendance ? [...registerUnmarkedDays] : [],
  };
  return c;
}

interface Kid { id: string; full_name: string; avatar_url: string | null }
/** The one thing fetchChildren needs from a client: the caller's own supabase client. */
type Query = any; // PostgREST builder; the generated types do not list every table used here
interface Db { from(table: string): Query }

/** PostgREST returns at most this many rows per request unless told otherwise. */
const POSTGREST_ROW_CAP = 1000;

/**
 * The stored spelling of a lesson that was really held (sessions.status, enum session_status
 * "Scheduled" | "Held" | "Canceled"; the register's save sets it: teacher/AttendanceMarking.tsx `status: 'Held'`).
 * Aurelia FAM-HOME round 3: ONLY a held lesson's mark is read. Every scheduled lesson carries a seeded "Present" row
 * nobody made (supabase/AGENTS.md), so a lesson later today, or a past lesson whose register was never saved, would
 * otherwise count as attended. A scheduled or cancelled lesson contributes nothing, whatever its date and rows.
 */
const HELD = "Held";

/** A calendar day on the Hanoi clock (UTC+7, no daylight saving; the same day as todayKey() in src/lib/date.ts). */
function hanoiDay(now: number, daysBack: number): string {
  return new Date(now + 7 * 3_600_000 - daysBack * 86_400_000).toISOString().slice(0, 10);
}

/**
 * A register mark as read through its lesson. `attendance` has no date column: the date, and whether the lesson was
 * held, are the session's. The read already filters on both; this repeats the rule so a row can never count for a
 * lesson that was not held (scheduled, cancelled) or one outside the window, whatever comes back.
 */
type AttJoined = {
  session_id?: string;
  status: string;
  marked_by?: string | null;
  sessions: { date: string; status: string } | null;
};
/** A row of the seed read: which lesson only (no status text, no note text). */
type SeedRow = { session_id?: string | null; sessions: { date: string; status: string } | null };
/** A mark of a lesson really held, inside the window (the read's own filters, repeated on what comes back). */
function heldInWindow(r: AttJoined, since: string, today: string): boolean {
  const s = r.sessions;
  if (!s || !s.date || s.status !== HELD) return false;
  return s.date >= since && s.date <= today;
}
/**
 * Aurelia C1 FAM (R4 Minor 3): every lesson is seeded with a "Present" row that NOBODY made (`marked_by` NULL, no note).
 * When one child's mark is saved the lesson becomes Held, so another child's untouched seed would read as "attended".
 * Such a row is therefore not a mark: it is left out of the counts and counted on its own ("no mark from the teacher
 * yet"). A Present row the SYSTEM wrote for a reason carries a note and stays a mark: attendance_apply_evidence and the
 * attendance-proof guard write "Auto-marked from evidence: ..." when a staff award proves the child was in the room,
 * repair-attendance writes its own note, the Stars sync writes "Pixel Pal" with the teacher's id. Only an explicit null
 * `marked_by` counts: a row read without the column (an older select) keeps its old meaning.
 *
 * C2 FAM (QA-ENGINEERING-2): the note's TEXT never reaches the parent's browser. The register's own select no longer
 * names `notes`; the seeds are found by a second read of the same rows that FILTERS on `marked_by is null` and
 * `notes is null` (and Present, a held lesson in the window) and selects only which lesson (`session_id`, the lesson's
 * date and status). `seeds` is that read's lesson ids for this child. A note that is an empty string is not null, so
 * such a row now counts as a mark (the old rule treated a blank note as none); seeds carry NULL.
 */
function isUnmarkedSeed(r: AttJoined, seeds: ReadonlySet<string>): boolean {
  if (r.status !== "Present" || r.marked_by !== null) return false;
  return typeof r.session_id === "string" && seeds.has(r.session_id);
}
function registerRows(rows: AttJoined[], seeds: ReadonlySet<string>, since: string, today: string): AttRow[] {
  const out: AttRow[] = [];
  for (const r of rows) {
    if (!heldInWindow(r, since, today) || isUnmarkedSeed(r, seeds)) continue;
    out.push({ date: r.sessions!.date, status: r.status });
  }
  return out;
}
/** The dates of the held lessons in the window that carry only the untouched seed (see isUnmarkedSeed), oldest first. */
function unmarkedHeldDays(rows: AttJoined[], seeds: ReadonlySet<string>, since: string, today: string): string[] {
  const out: string[] = [];
  for (const r of rows) if (heldInWindow(r, since, today) && isUnmarkedSeed(r, seeds)) out.push(r.sessions!.date);
  return out.sort();
}
/** The lesson ids of a seed read's rows (the read's own filters, the window and Held repeated on what comes back). */
function seedLessons(rows: SeedRow[], since: string, today: string): Set<string> {
  const out = new Set<string>();
  for (const r of rows) {
    const s = r.sessions;
    if (!r.session_id || !s || s.status !== HELD || !s.date || s.date < since || s.date > today) continue;
    out.add(r.session_id);
  }
  return out;
}

/** An enrolment with its dates (start_date is required in the schema; end_date null = still enrolled). */
type Enr = { class_id: string; start_date: string | null; end_date: string | null };
function covers(e: Enr, day: string): boolean {
  return (!e.start_date || e.start_date <= day) && (!e.end_date || e.end_date >= day);
}
/** The classes the child is enrolled in today: only their notes are asked for. */
function currentClassIds(enr: Enr[], today: string): string[] {
  return [...new Set(enr.filter((e) => covers(e, today)).map((e) => e.class_id))];
}
/**
 * Aurelia FAM-HOME round 3: can the register be short? A family reads a lesson (sessions) only through
 * `is_student_enrolled_in_class`, which requires an enrolment in that class with NO end_date
 * (migrations 20260515144649, 20260711235255). A lesson the family cannot read is dropped by `sessions!inner` with no
 * error. So when the child has an enrolment with an end date that reaches into the window (it ended, or is due to end,
 * on or after `since`; it started by today) and no open-ended enrolment in the same class, that class's lessons may be
 * missing. Then the page never presents the register as complete. When the enrolments could not be read, nobody can
 * tell, so it says the same. Conservative on purpose: a sibling's open enrolment can make the lessons readable anyway.
 */
function registerMayBeShort(enr: Enr[] | null, since: string, today: string): boolean {
  if (!enr) return true;
  return enr.some(
    (e) =>
      !!e.end_date &&
      e.end_date >= since &&
      (!e.start_date || e.start_date <= today) &&
      !enr.some((o) => o.class_id === e.class_id && !o.end_date),
  );
}
type NoteRow = { class_id: string; lesson_date: string; title: string | null; summary: string | null; homework: string | null };
/** A note is the child's only when its lesson date falls inside one of the child's enrolments of that class. */
function notesInEnrolment(rows: NoteRow[], enr: Enr[]): ChildSummary["lessons"] {
  return rows
    .filter((n) => enr.some((e) => e.class_id === n.class_id && covers(e, String(n.lesson_date).slice(0, 10))))
    .map((n) => ({ lesson_date: n.lesson_date, title: n.title, summary: n.summary, homework: n.homework }));
}

// C1 FAM: `marked_by` (attendance.Row) is read too, to tell a mark from the untouched seed (isUnmarkedSeed); C2 FAM:
// `session_id` to match a row with the seed read; registerRows keeps date and status alone. No note text is read.
const ATT_COLUMNS = "session_id, status, marked_by, sessions!inner(date, status)";
// The seed read selects which lesson only; its filters (Present, marked_by is null, notes is null) do the telling.
const SEED_COLUMNS = "session_id, sessions!inner(date, status)";
const NOTE_COLUMNS = "class_id, lesson_date, title, summary, homework";

/** One child at a time: up to five requests per child. The fallback when a batched read fails or is cut at the row cap. */
async function fetchChildrenPerChild(client: Db, children: Kid[], since: string, today: string): Promise<ChildSummary[]> {
  return Promise.all(
    children.map(async (kid): Promise<ChildSummary> => {
      const [points, att, enr, seed] = await Promise.all([
        client
          .from("student_points")
          .select("total_points").eq("student_id", kid.id).maybeSingle(),
        client
          .from("attendance")
          .select(ATT_COLUMNS)
          .eq("student_id", kid.id)
          .gte("sessions.date", since)
          .lte("sessions.date", today)
          .eq("sessions.status", HELD),
        client
          .from("enrollments").select("class_id, start_date, end_date").eq("student_id", kid.id),
        // C2 FAM: the untouched seeds, told apart by the filters alone (no note text is transferred).
        client
          .from("attendance")
          .select(SEED_COLUMNS)
          .eq("student_id", kid.id)
          .eq("status", "Present")
          .is("marked_by", null)
          .is("notes", null)
          .gte("sessions.date", since)
          .lte("sessions.date", today)
          .eq("sessions.status", HELD),
      ]);

      const enrolments: Enr[] = enr.data || [];
      const classIds = currentClassIds(enrolments, today);
      let lessons: ChildSummary["lessons"] = [];
      let lessonsFailed = !!enr.error;
      if (classIds.length) {
        const { data: ov, error: ovError } = await client
          .from("lesson_overviews")
          .select(NOTE_COLUMNS)
          .in("class_id", classIds)
          .order("lesson_date", { ascending: false })
          .limit(3);
        lessons = notesInEnrolment(ov || [], enrolments);
        if (ovError) lessonsFailed = true;
      }

      // Without the seed read nobody can tell a seed from a mark, so the register is reported as not read.
      const attFailed = !!att.error || !!seed.error;
      const seeds = attFailed ? new Set<string>() : seedLessons(seed.data || [], since, today);
      const attRows: AttRow[] = attFailed ? [] : registerRows(att.data || [], seeds, since, today);
      const attUnmarked = attFailed ? [] : unmarkedHeldDays(att.data || [], seeds, since, today);
      return withPortraitExtra({
        id: kid.id,
        full_name: kid.full_name,
        avatar_url: kid.avatar_url,
        // the approved level is set by withApprovedLevels; no AI profile is read (staff-only since 20261117152000)
        cefr: null,
        journey: null,
        total_points: points.data?.total_points ?? 0,
        attendance: {
          present: attRows.filter((a) => a.status === "Present" || a.status === "Late").length,
          total: attRows.length,
        },
        lessons,
      }, attFailed ? null : attRows, lessonsFailed, registerMayBeShort(enr.error ? null : enrolments, since, today), enr.error ? "unread" : "ended", attUnmarked);
    }),
  );
}

/**
 * One request per table (.in("student_id", ids)) instead of one per child.
 * Same tables, same column lists, same caller client (RLS unchanged).
 * lesson_overviews stays one request per distinct class set: its .limit(3)
 * is per child, so it cannot be batched without changing which rows return.
 * Returns null (caller falls back to the per-child path) when a batched
 * request errored or came back as long as PostgREST's row cap allows.
 */
async function fetchChildrenBatched(client: Db, children: Kid[], since: string, today: string): Promise<ChildSummary[] | null> {
  const ids = children.map((k) => k.id);
  const [points, att, enr, seed] = await Promise.all([
    client.from("student_points").select("student_id, total_points").in("student_id", ids),
    client
      .from("attendance")
      .select(`student_id, ${ATT_COLUMNS}`)
      .in("student_id", ids)
      .gte("sessions.date", since)
      .lte("sessions.date", today)
      .eq("sessions.status", HELD),
    client.from("enrollments").select("student_id, class_id, start_date, end_date").in("student_id", ids),
    // C2 FAM: the untouched seeds, told apart by the filters alone (no note text is transferred).
    client
      .from("attendance")
      .select(`student_id, ${SEED_COLUMNS}`)
      .in("student_id", ids)
      .eq("status", "Present")
      .is("marked_by", null)
      .is("notes", null)
      .gte("sessions.date", since)
      .lte("sessions.date", today)
      .eq("sessions.status", HELD),
  ]);
  for (const r of [points, att, enr, seed]) {
    if (r.error || !Array.isArray(r.data) || r.data.length >= POSTGREST_ROW_CAP) return null;
  }

  const group = <T extends { student_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) {
      const l = m.get(r.student_id);
      if (l) l.push(r); else m.set(r.student_id, [r]);
    }
    return m;
  };
  const ptsBy = group<{ student_id: string; total_points: number }>(points.data);
  const attBy = group<{ student_id: string } & AttJoined>(att.data);
  const enrBy = group<{ student_id: string } & Enr>(enr.data);
  const seedBy = group<{ student_id: string } & SeedRow>(seed.data);
  // .maybeSingle() yields no data for zero rows AND for more than one row.
  const single = <T,>(m: Map<string, T[]>, id: string): T | null => {
    const l = m.get(id);
    return l && l.length === 1 ? l[0] : null;
  };

  // One lesson_overviews request per distinct class set, shared by children with that set; each child then keeps
  // only the notes inside their own enrolments.
  const lessonsBySet = new Map<string, Promise<{ rows: NoteRow[]; failed: boolean }>>();
  return Promise.all(
    children.map(async (kid): Promise<ChildSummary> => {
      const enrolments: Enr[] = enrBy.get(kid.id) || [];
      const classIds = currentClassIds(enrolments, today);
      let lessons: ChildSummary["lessons"] = [];
      let lessonsFailed = false;
      if (classIds.length) {
        const key = JSON.stringify([...classIds].sort());
        let p = lessonsBySet.get(key);
        if (!p) {
          p = (async () => {
            const { data: ov, error: ovError } = await client
              .from("lesson_overviews")
              .select(NOTE_COLUMNS)
              .in("class_id", classIds)
              .order("lesson_date", { ascending: false })
              .limit(3);
            return { rows: ov || [], failed: !!ovError };
          })();
          lessonsBySet.set(key, p);
        }
        const got = await p;
        lessons = notesInEnrolment(got.rows, enrolments);
        lessonsFailed = got.failed;
      }
      const pts = single(ptsBy, kid.id);
      const seeds = seedLessons(seedBy.get(kid.id) || [], since, today);
      const attRows = registerRows(attBy.get(kid.id) || [], seeds, since, today);
      const attUnmarked = unmarkedHeldDays(attBy.get(kid.id) || [], seeds, since, today);
      return withPortraitExtra({
        id: kid.id,
        full_name: kid.full_name,
        avatar_url: kid.avatar_url,
        cefr: null,
        journey: null,
        total_points: pts?.total_points ?? 0,
        attendance: {
          present: attRows.filter((a) => a.status === "Present" || a.status === "Late").length,
          total: attRows.length,
        },
        lessons,
      }, attRows, lessonsFailed, registerMayBeShort(enrolments, since, today), "ended", attUnmarked);
    }),
  );
}

export async function fetchChildren(client: Db, now: number = Date.now()): Promise<ChildSummary[]> {
  // RLS: a family user's students select returns exactly their children.
  const { data: kids, error: kidsError } = await client
    .from("students")
    .select("id, full_name, avatar_url")
    .eq("is_active", true)
    .order("full_name");
  // A failed lookup is not "no children": let the page say it could not load.
  if (kidsError) throw new Error(kidsError.message || "Could not load the family's students");
  const children: Kid[] = kids || [];
  const today = hanoiDay(now, 0);
  const since = hanoiDay(now, 30);
  if (!children.length) return [];
  return (await fetchChildrenBatched(client, children, since, today)) ?? fetchChildrenPerChild(client, children, since, today);
}
// END fetchChildren

/**
 * Each child's level: the latest APPROVED CEFR level (cefr_assessments holds
 * only published points - a teacher's own, or a model's once a teacher
 * approved it: 20261117151000), and no model-written summary. The learning
 * profile (an AI summary and estimate no teacher approves) is staff-only
 * since 20261117152000; since Aurelia FAM-HOME round 3 fetchChildren no longer
 * asks for it (cefr and journey arrive null), and the level is set only here.
 * Aurelia FAM-HOME: keeps the row's assessed_at (already selected) as the
 * level's date, and marks a failed read instead of showing no level.
 */
export async function withApprovedLevels(client: Db, children: ChildSummary[]): Promise<ChildSummary[]> {
  const cleared = children.map((c) => ({ ...c, cefr: null, journey: null, cefrAt: null }));
  if (!cleared.length) return cleared;
  const { data, error } = await client
    .from("cefr_assessments")
    .select("student_id, level, assessed_at, created_at")
    .in("student_id", cleared.map((c) => c.id))
    .order("assessed_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(POSTGREST_ROW_CAP);
  if (error || !Array.isArray(data)) return cleared.map((c) => ({ ...c, levelFailed: true }));
  const latest = new Map<string, { level: string; at: string | null }>();
  for (const r of data as Array<{ student_id: string; level: string; assessed_at: string | null }>) {
    if (!latest.has(r.student_id)) latest.set(r.student_id, { level: r.level, at: r.assessed_at ?? null });
  }
  return cleared.map((c) => {
    const l = latest.get(c.id);
    return { ...c, cefr: l?.level ?? null, cefrAt: l?.at ?? null };
  });
}

/**
 * Each child's points: every point ever earned, every class, with the
 * level, from student_points_summary (20261117120000). fetchChildren read
 * "the" student_points row with maybeSingle, but there is one per class
 * per month, so any child with two came back as 0 - 51 of 57 children on
 * 17 Nov 2026. The figure shown is only ever this summary's.
 * Aurelia FAM-HOME: a failed read, or a summary with no entry for a child, is marked, so the portrait says the
 * points could not be loaded instead of showing the old per-row figure.
 */
async function withPoints(children: ChildSummary[]): Promise<ChildSummary[]> {
  if (!children.length) return children;
  const { data, error } = await supabase.rpc("student_points_summary" as never, {
    p_students: children.map((c) => c.id),
  } as never);
  if (error || !data) return children.map((c) => ({ ...c, pointsFailed: true }));
  const byId = data as unknown as Record<string, { all_time: number; level: { level: number } }>;
  return children.map((c) =>
    byId[c.id]
      ? { ...c, total_points: Number(byId[c.id].all_time) || 0, level: byId[c.id].level?.level }
      : { ...c, pointsFailed: true },
  );
}

function useChildren(userId?: string) {
  return useQuery<ChildSummary[]>({
    queryKey: ["family-children", userId],
    enabled: !!userId,
    // Round 4 (R3 performance): the level and points reads are independent, so they run together after fetchChildren
    // (the same two requests as before, one step shorter). Each keeps its own failure mark; object spread carries the
    // portrait extras (a symbol key) along.
    queryFn: async () => {
      const kids = await fetchChildren(supabase);
      const [levelled, pointed] = await Promise.all([withApprovedLevels(supabase, kids), withPoints(kids)]);
      return levelled.map((c, i) => {
        const p = pointed[i];
        return { ...c, total_points: p.total_points, level: p.level, pointsFailed: p.pointsFailed };
      });
    },
  });
}

/** The register rows and read failures fetchChildren carried on its symbol key (see PORTRAIT_EXTRA). */
type PortraitExtra = {
  attendance: AttendanceMark[] | null;
  lessonsFailed: boolean;
  registerMayBeShort: boolean;
  registerShortCause?: ShortCause | null;
  registerUnmarked?: number;
  registerUnmarkedDates?: string[];
};
function portraitExtraOf(c: ChildSummary): PortraitExtra {
  const raw = (c as unknown as Record<symbol, unknown>)[PORTRAIT_EXTRA] as PortraitExtra | undefined;
  // No extras at all: nothing was read about the register, so it is never presented as complete (and the page could
  // not check, round 5).
  if (!raw) return { attendance: [], lessonsFailed: false, registerMayBeShort: true, registerShortCause: "unread", registerUnmarked: 0, registerUnmarkedDates: [] };
  const unmarked = typeof raw.registerUnmarked === "number" && raw.registerUnmarked > 0 ? raw.registerUnmarked : 0;
  return {
    attendance: raw.attendance,
    lessonsFailed: raw.lessonsFailed,
    registerMayBeShort: raw.registerMayBeShort === true,
    registerShortCause: raw.registerShortCause ?? null,
    registerUnmarked: unmarked,
    registerUnmarkedDates: unmarked && Array.isArray(raw.registerUnmarkedDates) ? raw.registerUnmarkedDates : [],
  };
}

/** A bill holds money for a child who was not enrolled that month (lib/finance/monthRoster's one rule, as on Tuition). */
const NOT_ENROLLED: Set<string> = new Set();

const RETRY_LABEL = `${familyCopy["home.retry"].en} · ${familyCopy["home.retry"].vi}`;
const RETRYING_LABEL = `${familyCopy["home.retrying"].en} · ${familyCopy["home.retrying"].vi}`;
const CHECK_AGAIN_LABEL = `${familyCopy["home.checkAgain"].en} · ${familyCopy["home.checkAgain"].vi}`;

export default function FamilyDashboard() {
  const { user, role, loading: authLoading } = useAuth();
  const { studentId, setStudentId, isHydrated } = useStudentProfile();
  const { data: children = [], isLoading, isError, refetch, isFetching } = useChildren(user?.id);
  const [historyFor, setHistoryFor] = useState<{ id: string; name: string } | null>(null);
  const motionLevel = useMotionLevel();
  // Round 5 (R4 Minor 5): while loading, hold the tab row's place when the shell already knows this login has two or
  // more children. C2 FAM (R5 Minor 3): each tab carries the age the Tuition and reports links carry, from the date of
  // birth the shell's roster holds (the date itself is never shown). C3 FAM (R6 Minor 1): the roster is now SUBSCRIBED
  // to (useFamilyRoster: the shell's own cached question, the one the switcher and the picker ask, so no new request
  // when it is cached), so the ages arrive with it instead of on whatever render happens next; and the age line's
  // place is held while the roster is out or when it holds a date for any child, so the row does not grow under the
  // parent's thumb.
  const shellRoster = useFamilyRoster();
  const expectTabs = shellRoster.expected > 1;
  const dobOf = (id: string): string | null => shellRoster.kids.find((k) => k.id === id)?.date_of_birth ?? null;
  // C5 FAM (R8): once the age line's place has been held it stays held for this visit, so the tabs never shrink by a
  // line when the roster answers with no date of birth for anyone (the row would jump under the parent's thumb).
  // C6 FAM (R9 Minor 8): remembered in state from an effect (no ref written during render); it only ever turns on.
  const reserveNow = shellRoster.roster.status === "pending" || shellRoster.kids.some((k) => ageLine(k.date_of_birth) !== null);
  const [reserveHeld, setReserveHeld] = useState(false);
  const holdReserve = reserveNow && !isLoading && !isError;
  useEffect(() => {
    if (holdReserve) setReserveHeld(true);
  }, [holdReserve]);
  const reserveAge = reserveNow || reserveHeld;

  // The selected child is the app's one selection (StudentProfileContext, the header switcher's), so the tabs,
  // the switcher and the student pages a parent opens from here all name the same child.
  const selected = children.find((c) => c.id === studentId) ?? children[0] ?? null;
  const ready = !isLoading && !isError;

  // C6 FAM (R9 Major 1): nobody on the account studies now. Before "No children are linked" can be said, the home asks
  // Tuition's own question (useLeftChildren: this family's children who have left and their bills in the twelve months
  // Tuition offers; the logins Tuition asks for; the same cache entry Tuition reads) and decides with Tuition's own rule
  // (childSelection.emptyRosterState), so the two pages never contradict each other. A bill's figures stay Tuition's.
  const noneStudying = ready && children.length === 0;
  // A family login, or one whose role could not be read once the sign-in settled: Tuition's own rule.
  const familyLogin = asksLeftChildren(role, authLoading);
  const offered = monthsOffered(dayjs().format("YYYY-MM"));
  const leftQuery = useLeftChildren({
    userId: user?.id,
    first: offered?.first ?? null,
    last: offered?.last ?? null,
    enabled: noneStudying && familyLogin,
  });
  const leftKids =
    noneStudying && leftQuery.data && offered
      ? leftChildrenWithBills({
          students: leftQuery.data.students,
          bills: leftQuery.data.bills,
          rosterIds: [],
          months: offered,
          holdsMoney: (bill) => billShownInMonth(bill, NOT_ENROLLED),
        })
      : [];
  const emptyState = noneStudying
    ? emptyRosterState({
        left: leftReadOf({
          settling: authLoading,
          asked: familyLogin,
          answered: !!leftQuery.data,
          failed: leftQuery.isError,
          ids: leftKids.map((k) => k.id),
        }),
        leftCount: leftKids.length,
        leftOnRecord: leftQuery.data?.students.length ?? 0,
      })
    : null;
  // C2 FAM (R5 Minor 6): a switch is a switch however it was made (a tab, the picker, Back): the shared rule that
  // Tuition and the reports use, so the announcement and the cross-fade follow the child, not the tabs alone.
  const switched = useChildSwitched(ready && children.length > 1 ? selected?.id ?? null : null);

  // Round 4 (R3 Major 2): the home SHOWS the first child when nothing is chosen; it now also SELECTS it, through the
  // context's own setter (the one the tabs and the header switcher call; no new storage key), so the next tap to
  // Homework, Schedule or Reports does not ask "Who is this for?" about the child the parent was just reading.
  // Guards: only after the stored choice has been read (isHydrated), only once the family's children have loaded,
  // only when NO child is selected (an existing choice is never overridden, valid or not: ProfilePicker clears a stale
  // one itself, after which this may run), and at most once per visit (the ref), so it cannot loop with anything that
  // clears the choice.
  const firstChildId = ready && children.length > 0 ? children[0].id : null;
  const autoSelected = useRef(false);
  useEffect(() => {
    if (autoSelected.current) return;
    if (!isHydrated) return;
    if (!firstChildId) return;
    if (studentId) return;
    autoSelected.current = true;
    setStudentId(firstChildId);
  }, [isHydrated, firstChildId, studentId, setStudentId]);

  const portraitOf = (kid: ChildSummary) => {
    const extra = portraitExtraOf(kid);
    return (
      <ChildPortrait
        child={kid}
        userId={user?.id}
        marks={extra.attendance ?? []}
        attendanceFailed={extra.attendance === null}
        lessonsFailed={extra.lessonsFailed}
        registerMayBeShort={extra.registerMayBeShort}
        registerShortCause={extra.registerShortCause ?? null}
        registerUnmarked={extra.registerUnmarked ?? 0}
        registerUnmarkedDates={extra.registerUnmarkedDates ?? []}
        onOpenPoints={() => setHistoryFor({ id: kid.id, name: kid.full_name })}
        onRetry={() => refetch()}
        retrying={isFetching}
        // The bell's unread count follows the selected child, so it sits with that child's portrait, above it, and
        // only when there is something unread. Round 4: the tuition link is one of the portrait's "Elsewhere" rows.
        alert={<UnreadAlert />}
        headingLevel="h2"
      />
    );
  };

  return (
    <Layout title="Family Dashboard">
      {historyFor && (
        <Suspense fallback={null}>
          <PointsHistoryDialog
            studentId={historyFor.id}
            studentName={historyFor.name}
            open={!!historyFor}
            onOpenChange={(o) => !o && setHistoryFor(null)}
          />
        </Suspense>
      )}
      {/* Round 4: no page entrance; the only arrival motion is the band's Welcome (once a day). The shell's <main>
          already sets the 16 px gutter, so the Page adds none of its own. */}
      <Page variant="workspace" enter={false} className="space-y-6 px-0 pt-0 sm:px-0 lg:space-y-8 lg:px-0 lg:pt-4">
        {/* One quiet greeting line, not a hero: the child's name in the band is the page's display line. */}
        <h1 className="text-hec-small font-medium text-hec-ink-soft">
          {familyCopy[greetingKey()].en}
          <span lang="vi" className="font-normal text-hec-ink-faint"> · {familyCopy[greetingKey()].vi}</span>
          <span className="sr-only"> · {familyCopy["home.srTitle"].en}</span>
        </h1>

        {/* C6 FAM: also while the home asks whether children who have left are on record (never a guess meanwhile). */}
        {(isLoading || emptyState === "pending") && (
          <PortraitSkeleton
            label={`${familyCopy["home.loading"].en} · ${familyCopy["home.loading"].vi}`}
            tabs={expectTabs}
          />
        )}

        {!isLoading && isError && (
          <ErrorState
            as="h2"
            title={<FamilyBi k="home.failed" viClassName="text-hec-small" />}
            body={<FamilyBi k="home.failedSafe" viClassName="text-hec-caption" />}
            onRetry={() => refetch()}
            retrying={isFetching}
            retryLabel={RETRY_LABEL}
            retryingLabel={RETRYING_LABEL}
          />
        )}

        {/* C6 FAM (R9 Major 1): every child on the account has left: said, with one way to their bills on Tuition. */}
        {emptyState === "allLeft" && <AllLeftHome kids={leftKids} />}

        {/* R9 Minor 1: they have left, and none has a bill holding money in the twelve months read. */}
        {emptyState === "allLeftNoBills" && <AllLeftNoBills students={leftQuery.data?.students ?? []} />}

        {/* The read of children who have left failed: it cannot be said that nobody is linked; Try again. */}
        {emptyState === "unchecked" && (
          <RetryNote onRetry={() => { void leftQuery.refetch(); }} retrying={leftQuery.isFetching}>
            <FamilyBi k="left.allLeftUnchecked" viClassName="mt-1 text-hec-caption text-hec-ink-soft" />
          </RetryNote>
        )}

        {/* "No children are linked" only when NEITHER a child studying now nor one who has left is on record. */}
        {emptyState === "noChildren" && (
          <EmptyState
            as="h2"
            kind="none"
            title={<FamilyBi k="home.noChildren" viClassName="font-sans text-hec-small" />}
            body={<FamilyBi k="home.noChildrenSteps" viClassName="text-hec-caption" />}
            // The one thing the page can do: look again once the office has linked the account (no contact is
            // invented: the app holds no school phone or Zalo link). C6 FAM: "nobody linked" rests on both reads, so
            // both are asked again.
            action={
              <Button
                type="button"
                variant="outline"
                className="min-h-hec-target"
                onClick={() => {
                  void refetch();
                  if (familyLogin) void leftQuery.refetch();
                }}
                disabled={isFetching || leftQuery.isFetching}
              >
                {isFetching || leftQuery.isFetching ? RETRYING_LABEL : CHECK_AGAIN_LABEL}
              </Button>
            }
          />
        )}

        {ready && children.length === 1 && selected && portraitOf(selected)}

        {/* C1 FAM (R4 accessibility): the panel changes wholesale on a tab switch, so the new child is said once. */}
        {ready && children.length > 1 && selected ? (
          <p className="sr-only" aria-live="polite">
            {switched ? fill(familyCopy["home.showing"].en, { name: selected.full_name }) : ""}
          </p>
        ) : null}

        {ready && children.length > 1 && selected && (
          <UnderlineTabs
            label={`${familyCopy["home.chooseChild"].en} · ${familyCopy["home.chooseChild"].vi}`}
            items={children.map((kid) => {
              const age = ageLine(dobOf(kid.id));
              return {
                value: kid.id,
                // the full name (never cut), the age under it as on the Tuition and reports links
                label: (
                  <span className="block py-1 text-left">
                    <span className="block">{kid.full_name}</span>
                    {age ? (
                      <span className="block text-hec-caption font-normal tabular-nums text-hec-ink-faint">
                        {age.en}
                        <span lang="vi"> · {age.vi}</span>
                      </span>
                    ) : reserveAge ? (
                      // R6 Minor 1: the age line's place, held (empty), so the tabs keep one height
                      <span aria-hidden="true" className="block text-hec-caption">&nbsp;</span>
                    ) : null}
                  </span>
                ),
              };
            })}
            value={selected.id}
            onValueChange={(id) => setStudentId(id)}
          >
            {children.map((kid) => (
              <UnderlineTabsContent key={kid.id} value={kid.id} className="mt-6">
                {/* A calm cross-fade between children: opacity only, the tab duration; at once when motion is off.
                    Round 4: only after a switch, so the first child is simply there on arrival (the band's Welcome is
                    the only arrival motion). */}
                <motion.div
                  initial={motionLevel === "off" || !switched ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: motionLevel === "off" ? 0 : motionDur.tab }}
                >
                  {portraitOf(kid)}
                </motion.div>
              </UnderlineTabsContent>
            ))}
          </UnderlineTabs>
        )}

        {ready && children.length > 0 && <FamilyAssistant className="border-t border-hec-line pt-8" />}
      </Page>
    </Layout>
  );
}
