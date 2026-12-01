/**
 * One child's chip in Live engagement (LiveEngagementHUD): its look and its words (C7 TCH, R10 N5 and N6), from the
 * child's mark in today's register, the minutes since their last point today, their points today, and whether a
 * lesson of the class is running now. Pure, imports nothing, so `scripts/pgtest/teacher-pages-c1.test.mjs` reads it.
 *
 * - Absent and Excused are facts from the register, shown in both states with the register's own look and word
 *   (MarkChip): Absent in the danger tone with its ×, Excused neutral with its ⊖. Never struck through: Excused was
 *   drawn as Absent, faint and crossed out, and the word itself was crossed out with it (R10 N6).
 * - Engagement (who took part lately) is judged only while a lesson runs: hot, warm, cold, none, with a dot.
 *   Between lessons every other chip is still: neutral, no dot, and its words are the day's points. A child who took
 *   part in the morning lesson turned amber after it, while one who never did stayed neutral (R10 N5).
 * - Recency is the running lesson's own (R11 N6): only a point given at or after that lesson's start counts as "lately".
 *   On a day with two lessons of a class, a child who took part in the first is not "Last engaged 180 min ago" from the
 *   second's first minute while a child with no point all day looks fine (`pointsByChild`). The words keep the day's
 *   points.
 */

/** A child with no point for longer than this, during a lesson, is quiet. */
export const QUIET_MINUTES = 10;

/** One point row of today, as the HUD reads it (point_transactions: student_id, points, created_at). */
export interface PointRow {
  student_id: string;
  points: number | null;
  created_at: string | null;
}

/**
 * Each child's points today (every row of the day) and the time of their last point IN THE LESSON RUNNING NOW: a row
 * created at or after `lessonStartMs` (the running lesson's start, epoch ms on the school's clock). With no lesson
 * running (`lessonStartMs` null) there is no recency: `last` is null and the chips are still (liveChip). A row whose
 * time cannot be read counts for the day's points, never for recency.
 */
export function pointsByChild(
  rows: ReadonlyArray<PointRow>,
  lessonStartMs: number | null,
): Map<string, { points: number; last: string | null }> {
  const out = new Map<string, { points: number; last: string | null; lastMs: number }>();
  for (const r of rows) {
    const cur = out.get(r.student_id) ?? { points: 0, last: null, lastMs: Number.NEGATIVE_INFINITY };
    cur.points += r.points || 0;
    if (lessonStartMs !== null && r.created_at) {
      const at = Date.parse(r.created_at);
      if (Number.isFinite(at) && at >= lessonStartMs && at > cur.lastMs) {
        cur.last = r.created_at;
        cur.lastMs = at;
      }
    }
    out.set(r.student_id, cur);
  }
  return new Map([...out].map(([id, v]) => [id, { points: v.points, last: v.last }]));
}

export type ChipTone = "hot" | "warm" | "cold" | "none" | "still" | "absent" | "excused";

export interface LiveChip {
  tone: ChipTone;
  /** The register's word shown on the chip (with its icon), or null. */
  mark: "Absent" | "Excused" | null;
  /** The chip's state in words: its tooltip, and what a screen reader hears after the name. */
  hint: string;
  /** A recency dot: only while a lesson runs, only for a child who is not Absent or Excused. */
  dot: boolean;
}

/** "No points today", "1 point today", "12 points today". */
export function pointsTodayWords(points: number): string {
  if (points === 0) return "No points today";
  return `${points} point${Math.abs(points) === 1 ? "" : "s"} today`;
}

export function liveChip(input: {
  attendance: string | null;
  minutesSinceLast: number | null;
  pointsToday: number;
  running: boolean;
}): LiveChip {
  const att = (input.attendance || "").toLowerCase();
  if (att === "absent") return { tone: "absent", mark: "Absent", hint: "Absent today", dot: false };
  if (att === "excused") return { tone: "excused", mark: "Excused", hint: "Excused today", dot: false };
  if (!input.running) return { tone: "still", mark: null, hint: pointsTodayWords(input.pointsToday), dot: false };
  const m = input.minutesSinceLast;
  if (m === null) return { tone: "none", mark: null, hint: "No activity yet this lesson", dot: true };
  return {
    tone: m <= 5 ? "hot" : m <= QUIET_MINUTES ? "warm" : "cold",
    mark: null,
    hint: `Last engaged ${m} min ago · ${pointsTodayWords(input.pointsToday).toLowerCase()}`,
    dot: true,
  };
}
