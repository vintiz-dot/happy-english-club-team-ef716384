import { Flame, Trophy } from "lucide-react";
import { useAgeBand } from "@/hooks/useAgeBand";
import { BiText } from "@/components/student/walls/BiText";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { useChildAudience } from "@/components/student/familyAudience";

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

/**
 * Aurelia STU-PAGES-R2 (ruling 7, R1-STUDENT-PAGES finding 7): the card follows the band rules. No emoji and no
 * exclamation marks in any band, no "on time" pressure, one plain sentence that invites ("Hand in your next homework
 * to start a run."), never warns. The early band sees no streak numbers at all (G2): the card is not drawn for it.
 *
 * Aurelia STU-PAGES-R3 (ruling M1): the card printed "+5 / +7 / +10 / +15 XP" for a run of 3 / 5 / 7 / 10. No code
 * records a homework-streak bonus (no writer in supabase/functions or the migrations, no such row in the points
 * table), so the figure, the bonus table behind it (getStreakXPBonus) and the "{n} / {next mark}" bar that counted
 * towards the next bonus are gone. The card shows the run itself and invites the next hand-in. calculateStreak is
 * unchanged.
 */
export default function HomeworkStreakCard({ assignments }: HomeworkStreakCardProps) {
  const { band } = useAgeBand();
  if (band === "early") return null;
  return <StreakCardBody assignments={assignments} />;
}

function StreakCardBody({ assignments }: { assignments: any[] }) {
  const { current, best } = calculateStreak(assignments);
  // STU-PAGES-R3 (m15): a family sign-in is told about the run, not asked to hand anything in.
  const { family } = useChildAudience();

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
            <>
              <p className="text-hec-body font-semibold tabular-nums text-hec-ink">
                <BiText entry={P["streak.current"]} vars={{ n: current }} />
              </p>
              <p className="text-hec-small text-hec-ink-soft"><BiText entry={family ? P["streak.keepGoing.family"] : P["streak.keepGoing"]} always={family} /></p>
            </>
          ) : (
            <p className="text-hec-small text-hec-ink-soft"><BiText entry={family ? P["streak.none.family"] : P["streak.none"]} always={family} /></p>
          )}
          {best > 0 && (
            <p className="inline-flex items-center gap-1 text-hec-caption tabular-nums text-hec-ink-soft">
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <BiText entry={P["streak.best"]} vars={{ n: best }} viClassName="text-hec-caption" />
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export { calculateStreak };
