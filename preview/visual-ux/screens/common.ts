// Pieces several screens share: a class board in the server's shape, and the shell's quiet rpcs.
import { hanoiToday } from "../helpers";

/** A board as leaderboard_board / class-leaderboard answer it (src/lib/leaderboard/board.ts ServerBoard). */
export function boardOf(classId: string, kids: Array<[id: string, name: string, points: number]>, selfId: string | null = null) {
  const today = hanoiToday();
  const rows = [...kids]
    .sort((a, b) => b[2] - a[2])
    .map(([id, name, pts], i) => ({
      student_id: id, name, avatar_url: null, rank: pts > 0 ? i + 1 : null, points: pts, total: pts, all_time: pts * 3,
      gain_week: Math.round(pts / 6), is_self: id === selfId, lessons: 8, per_lesson: Math.round((pts / 8) * 10) / 10,
      categories: { homework: Math.round(pts * 0.3), class: Math.round(pts * 0.5), video: Math.round(pts * 0.2) },
    }));
  const top = rows[0];
  return {
    period: { kind: "month", from: `${today.slice(0, 7)}-01`, to: today, label: "This month", term_id: null, basis: "total" },
    class_id: classId,
    category: null,
    full: true,
    rows,
    champions: top ? [{ category: "homework", student_id: top.student_id, name: top.name, points: top.categories.homework }] : [],
    climber: rows[1] ? { student_id: rows[1].student_id, name: rows[1].name, gain: 25 } : null,
    streak: rows[2] ? { student_id: rows[2].student_id, name: rows[2].name, lessons: 6 } : null,
  };
}

/** A level row of student_points_summary (the shape the homes read). */
export const levelOf = (all: number) => ({
  all_time: all,
  level: { level: 4, from: 300, next: 600, progress: Math.round(((all - 300) / 300) * 100), to_next: Math.max(0, 600 - all) },
  classes: [],
  month: Math.round(all / 5),
});

/**
 * The shell's own rpcs, answered quietly for every screen (Layout, the register, the admin badge): each answer
 * is what the page reads as "nothing to report". A screen's fixture may replace any of them.
 */
export const SHELL_RPCS: Record<string, (args: any) => any> = {
  attendance_proof_for_session: () => [],
  attendance_evidence_gaps: () => [],
  tuition_bill_gaps: () => [],
  is_teacher_of_class: () => true,
  lesson_speaker_roster: () => [],
  // The teacher's day asks whether a lesson has a daily voice reading (RollCallLessonAction): not here.
  lesson_voice_reading_today: () => ({ applies: false, why_not: "no_monitor", present: 0, done: 0 }),
};
