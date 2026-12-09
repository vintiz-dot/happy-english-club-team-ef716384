/**
 * Fluency checks (fluency revamp, owner 9 Dec 2026): each child's one-minute Big
 * Question talks, recorded as video homework once every two units, and the three
 * timing measures the app takes from each recording (videoHomework.ts
 * fluencyMeasures: words per minute, long pauses per minute, words between pauses).
 *
 * A check's homework title starts with "Fluency check" (lessonDecks/talk.ts
 * FLUENCY_CHECK_PREFIX), which is how the rows are found; no new column.
 *
 * Reading rules, from the research behind the revamp:
 *  - Pauses usually fall first; speed may even dip while a child tries longer
 *    sentences. So the headline is "fewer long pauses" and "longer runs", and
 *    words per minute is shown beside them, never alone.
 *  - A child is compared only with their own earlier checks, never ranked.
 *  - The numbers come from speech recognition on a child's voice, which is less
 *    reliable than on adults: a guide next to the teacher's ear, not a grade.
 *
 * Pure: no imports.
 */

export interface FluencyCheckRow {
  student_id: string;
  homework_id: string;
  title: string;
  submitted_at: string;
  measures: {
    words_per_minute: number;
    long_pauses_per_minute: number;
    mean_run_words: number;
    speaking_seconds: number;
    words: number;
  } | null;
}

export type Trend = "better" | "steady" | "worse";

export interface ChildChecks {
  studentId: string;
  checks: FluencyCheckRow[]; // oldest first, measured or not
  measured: number;
  /** First measured check against the latest one; null with fewer than two. */
  change: null | {
    pauses: Trend; // fewer long pauses = better
    runs: Trend; // longer runs = better
    speed: Trend; // faster = better
    from: NonNullable<FluencyCheckRow["measures"]>;
    to: NonNullable<FluencyCheckRow["measures"]>;
  };
}

// How big a change must be before it counts as one (measurement noise on short talks).
const PAUSE_STEP = 0.5; // long pauses per minute
const RUN_STEP = 0.5; // words per run
const SPEED_STEP = 8; // words per minute

const trend = (delta: number, step: number): Trend => (delta >= step ? "better" : delta <= -step ? "worse" : "steady");

/** Reads a stored pronunciation summary's fluency_measures, or null. */
export function measuresOf(pronunciation: unknown): FluencyCheckRow["measures"] {
  const m = (pronunciation as { fluency_measures?: unknown } | null)?.fluency_measures as Record<string, unknown> | null | undefined;
  if (!m) return null;
  const n = (k: string) => Number(m[k]);
  const out = {
    words_per_minute: n("words_per_minute"), long_pauses_per_minute: n("long_pauses_per_minute"),
    mean_run_words: n("mean_run_words"), speaking_seconds: n("speaking_seconds"), words: n("words"),
  };
  return Object.values(out).every(Number.isFinite) ? out : null;
}

export function childChecks(rows: FluencyCheckRow[]): ChildChecks[] {
  const by = new Map<string, FluencyCheckRow[]>();
  for (const r of rows) (by.get(r.student_id) ?? by.set(r.student_id, []).get(r.student_id)!).push(r);
  return [...by.entries()].map(([studentId, list]) => {
    const checks = [...list].sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
    const m = checks.filter((c) => c.measures).map((c) => c.measures!);
    const change = m.length >= 2 ? {
      from: m[0], to: m[m.length - 1],
      pauses: trend(m[0].long_pauses_per_minute - m[m.length - 1].long_pauses_per_minute, PAUSE_STEP),
      runs: trend(m[m.length - 1].mean_run_words - m[0].mean_run_words, RUN_STEP),
      speed: trend(m[m.length - 1].words_per_minute - m[0].words_per_minute, SPEED_STEP),
    } : null;
    return { studentId, checks, measured: m.length, change };
  });
}

export const TREND_WORDS: Record<Trend, string> = { better: "better", steady: "about the same", worse: "slipped" };
