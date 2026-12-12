/**
 * Pure daily check-in and streak-guard helpers (A34 / QA-3 Minor 5).
 * Imports nothing so Node/PGlite tests can run it directly.
 */

export interface StreakRecord {
  current_streak?: number | null;
  longest_streak?: number | null;
  last_login_date?: string | null;
}

export function computeNextStreak(
  streak: StreakRecord | null | undefined,
  yesterday: string,
): { newStreak: number; newLongest: number } {
  const newStreak = streak?.last_login_date === yesterday ? (streak.current_streak || 0) + 1 : 1;
  const newLongest = Math.max(newStreak, streak?.longest_streak || 0);
  return { newStreak, newLongest };
}

export interface DailyCheckInClient {
  hasRewardToday: (studentId: string, today: string) => Promise<boolean>;
  touchHomeworkCheck: (studentId: string, today: string) => Promise<void>;
  insertDailyReward: (studentId: string, today: string) => Promise<{ error: unknown }>;
  readStreak: (studentId: string) => Promise<{ data: StreakRecord | null; error: unknown }>;
  upsertStreak: (row: {
    student_id: string;
    current_streak: number;
    longest_streak: number;
    last_login_date: string;
    last_homework_check: string;
    updated_at: string;
  }) => Promise<{ error: unknown }>;
}

/**
 * Records today's check-in and updates the student's streak ONLY when the
 * daily_login_rewards insert actually succeeds (no error). A failing or
 * duplicate reward insert throws before reading or overwriting student_login_streaks.
 */
export async function executeDailyCheckIn(
  client: DailyCheckInClient,
  studentId: string,
  today: string,
  yesterday: string,
  nowIso = new Date().toISOString(),
): Promise<{ alreadyClaimed: true } | { xpAwarded: 1; newStreak: number; alreadyClaimed: false }> {
  const claimed = await client.hasRewardToday(studentId, today);
  if (claimed) {
    await client.touchHomeworkCheck(studentId, today);
    return { alreadyClaimed: true };
  }

  const { error: rewardError } = await client.insertDailyReward(studentId, today);
  if (rewardError) throw rewardError;

  const { data: streak, error: streakReadError } = await client.readStreak(studentId);
  if (streakReadError) throw streakReadError;

  const { newStreak, newLongest } = computeNextStreak(streak, yesterday);
  const { error: streakError } = await client.upsertStreak({
    student_id: studentId,
    current_streak: newStreak,
    longest_streak: newLongest,
    last_login_date: today,
    last_homework_check: today,
    updated_at: nowIso,
  });
  if (streakError) throw streakError;

  return { xpAwarded: 1, newStreak, alreadyClaimed: false };
}
