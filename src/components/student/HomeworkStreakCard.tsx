import { Flame, Trophy } from "lucide-react";
import { useAgeBand } from "@/hooks/useAgeBand";
import { BiText } from "@/components/student/walls/BiText";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";

interface HomeworkStreakCardProps {
  studentId: string;
  assignments: any[];
}

function calculateStreak(assignments: any[]): { current: number; best: number; total: number } {
  // Sort by due_date descending, only consider assignments with due dates
  const withDue = assignments
    .filter((a) => a.due_date)
    .sort((a, b) => new Date(b.due_date).getTime() - new Date(a.due_date).getTime());

  let current = 0;
  let best = 0;
  let total = 0;
  let streakBroken = false;

  for (const a of withDue) {
    const sub = a.submission;
    if (!sub?.submitted_at) {
      // Not submitted — check if past due
      const isPast = new Date(a.due_date) < new Date();
      if (isPast) {
        streakBroken = true;
      }
      continue;
    }

    const submittedAt = new Date(sub.submitted_at);
    const dueAt = new Date(a.due_date + "T23:59:59");
    const onTime = submittedAt <= dueAt;

    if (onTime) {
      total++;
      if (!streakBroken) {
        current++;
      }
    } else {
      streakBroken = true;
    }
  }

  // Calculate best streak
  let tempStreak = 0;
  for (const a of [...withDue].reverse()) {
    const sub = a.submission;
    if (!sub?.submitted_at) {
      const isPast = new Date(a.due_date) < new Date();
      if (isPast) {
        best = Math.max(best, tempStreak);
        tempStreak = 0;
      }
      continue;
    }
    const submittedAt = new Date(sub.submitted_at);
    const dueAt = new Date(a.due_date + "T23:59:59");
    if (submittedAt <= dueAt) {
      tempStreak++;
    } else {
      best = Math.max(best, tempStreak);
      tempStreak = 0;
    }
  }
  best = Math.max(best, tempStreak, current);

  return { current, best, total };
}

function getStreakXPBonus(streak: number): number {
  if (streak >= 10) return 15;
  if (streak >= 7) return 10;
  if (streak >= 5) return 7;
  if (streak >= 3) return 5;
  return 0;
}

/**
 * Aurelia STU-PAGES-R2 (ruling 7, R1-STUDENT-PAGES finding 7): the card follows the band rules. No emoji and no
 * exclamation marks in any band, no "on time" pressure, one plain sentence that invites ("Hand in your next homework
 * to start a run."), never warns. The early band sees no streak numbers at all (G2): the card is not drawn for it.
 * The counting above (calculateStreak, getStreakXPBonus) is unchanged; only the words and the picture changed.
 */
export default function HomeworkStreakCard({ assignments }: HomeworkStreakCardProps) {
  const { band } = useAgeBand();
  if (band === "early") return null;
  return <StreakCardBody assignments={assignments} />;
}

function StreakCardBody({ assignments }: { assignments: any[] }) {
  const { current, best } = calculateStreak(assignments);
  const bonus = getStreakXPBonus(current);
  const nextMark = current < 3 ? 3 : current < 5 ? 5 : current < 7 ? 7 : 10;
  const fromMark = current < 3 ? 0 : current < 5 ? 3 : current < 7 ? 5 : 7;

  return (
    <div className="rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 sm:p-6">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hec-line bg-hec-sunken text-hec-ink-soft"
        >
          <Flame className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="font-display text-hec-h3 font-medium text-hec-ink">
            <BiText entry={P["streak.title"]} />
          </h3>
          {current > 0 ? (
            <p className="text-hec-body font-semibold tabular-nums text-hec-ink">
              <BiText entry={P["streak.current"]} vars={{ n: current }} />
            </p>
          ) : (
            <p className="text-hec-small text-hec-ink-soft"><BiText entry={P["streak.none"]} /></p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-hec-caption text-hec-ink-soft">
            {best > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <BiText entry={P["streak.best"]} vars={{ n: best }} viClassName="text-hec-caption" />
              </span>
            )}
            {bonus > 0 && <span className="font-medium tabular-nums text-hec-brass">+{bonus} XP</span>}
          </div>
        </div>
      </div>

      {current > 0 && current < 10 && (
        <div className="mt-3" aria-hidden="true">
          <div className="mb-1 flex justify-end text-hec-caption tabular-nums text-hec-ink-soft">{current} / {nextMark}</div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-hec-sunken">
            <div
              className="h-2 rounded-full bg-hec-brass"
              style={{ width: `${((current - fromMark) / (nextMark - fromMark)) * 100}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export { calculateStreak, getStreakXPBonus };
