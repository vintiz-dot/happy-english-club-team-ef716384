/**
 * The day's challenges on the junior home (Aurelia STU-HOME). Each says what it is; done ones carry the word "Done"
 * and an ink tick.
 *
 * Only what is true (R1-STUDENT-HOME finding 7, round 2):
 *   - an XP figure is shown only for a challenge whose award really reaches the child's points. None does today:
 *     the check-in's point_transactions insert (src/hooks/useLoginChallenge.ts, `type: "engagement"`) is refused by
 *     point_transactions_type_check (R3 finding 1, round 4), so the check-in NEVER prints an XP figure here, whatever
 *     it is passed; it is today's thing to do that keeps the streak. The owner decides whether it should pay.
 *   - a challenge the page cannot check (`tracked: false`, e.g. coming to today's lesson: the page knows a lesson was
 *     held, not that this child was in it) is never marked "Done" and is left out of the "N of M done" count.
 * Removed in round 1: the "Bonus Reward Unlocked! +10 XP" panel and the summed "N/M XP" badge.
 *
 * No h-full: inside the Split's main column (a stretched grid item) it resolved to the whole column's height and ran
 * about 1,000 px past its content at 1280, over the class block (round 1 blocker). `bare` draws it as a section with a
 * hairline (like the `Section` beside it) instead of a card.
 */
import { Link } from "react-router-dom";
import { BookOpen, CheckCircle2, ChevronRight, ClipboardCheck, GraduationCap, Target, type LucideIcon } from "lucide-react";
import { Bi } from "@/components/student/band/Bi";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";
import { CARD, CARD_TITLE, FOCUS } from "@/components/student/nova/ivory";

export interface Challenge {
  id: string;
  title: string;
  description: string;
  /** shown only when set: the award must exist in code (see the header) */
  xpReward?: number | null;
  progress: number;
  target: number;
  completed: boolean;
  /** false: the page cannot tell whether it was done; never shown as done, not counted */
  tracked?: boolean;
  /** a short plain fact shown instead of "Done" for an untracked challenge (e.g. today's lesson time) */
  note?: string | null;
  icon?: string;
}

interface DailyChallengesCardProps {
  challenges: Challenge[];
  onChallengeClick?: (challengeId: string) => void;
  /** a hairline section instead of a card (beside another Section) */
  bare?: boolean;
}

/** The three challenges the home builds, by id: their words and their drawn icon. */
const KNOWN: Record<string, { title: StudentCopyKey; body: StudentCopyKey; icon: LucideIcon }> = {
  "1": { title: "challenge.checkin", body: "challenge.checkin.body", icon: ClipboardCheck },
  "2": { title: "challenge.homework", body: "challenge.homework.body", icon: BookOpen },
  "3": { title: "challenge.class", body: "challenge.class.body", icon: GraduationCap },
};

export function DailyChallengesCard({ challenges, onChallengeClick, bare = false }: DailyChallengesCardProps) {
  const counted = challenges.filter((c) => c.tracked !== false);
  const completedCount = counted.filter((c) => c.completed).length;
  const allCompleted = counted.length > 0 && completedCount === counted.length;

  return (
    <section
      aria-labelledby="daily-challenges"
      className={bare ? "min-w-0 border-t border-hec-line pt-6 lg:pt-8" : cn(CARD, "min-w-0")}
    >
      <div className="space-y-3">
        <div className="min-w-0">
          <h2 id="daily-challenges" className={CARD_TITLE}>
            <Bi k="challenges.title" />
          </h2>
          {counted.length > 0 && (
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              {allCompleted ? (
                <Bi k="challenges.allDone" />
              ) : (
                <Bi k="challenges.count" vars={{ n: completedCount, total: counted.length }} />
              )}
            </p>
          )}
        </div>

        <ul className="divide-y divide-hec-line">
          {challenges.map((challenge) => {
            const known = KNOWN[challenge.id];
            const Icon = known?.icon ?? Target;
            const done = challenge.tracked !== false && challenge.completed;
            // the check-in (id "1") never shows XP: its point is refused by the database (header)
            const xp =
              challenge.id !== "1" && typeof challenge.xpReward === "number" && challenge.xpReward > 0
                ? challenge.xpReward
                : null;
            return (
              <li
                key={challenge.id}
                className="flex min-h-hec-target items-center gap-3 py-2.5"
                onClick={onChallengeClick ? () => onChallengeClick(challenge.id) : undefined}
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                    done ? "bg-hec-leaf-tint text-hec-leaf" : "bg-hec-sunken text-hec-ink-soft",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-hec-ink">
                    {/* the check-in says "open your homework page": while it is not done, it IS the way there
                        (R2 finding 5; that visit is what records the check-in, StudentAssignments) */}
                    {challenge.id === "1" && !done ? (
                      <Link
                        to="/student/assignments"
                        className={cn(
                          "inline-flex min-h-hec-target items-center gap-1 rounded-hec-sm underline decoration-hec-line-strong underline-offset-4 hover:decoration-hec-ink",
                          FOCUS,
                        )}
                      >
                        {known ? <Bi k={known.title} /> : challenge.title}
                        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                      </Link>
                    ) : known ? (
                      <Bi k={known.title} />
                    ) : (
                      challenge.title
                    )}
                  </p>
                  <p className="break-words text-hec-small text-hec-ink-soft">
                    {known ? <Bi k={known.body} /> : challenge.description}
                  </p>
                  {!done && challenge.tracked !== false && challenge.target > 1 && (
                    <p className="mt-1 text-hec-caption tabular-nums text-hec-ink-soft">
                      {challenge.progress}/{challenge.target}
                    </p>
                  )}
                </div>

                {done ? (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-hec-small font-medium text-hec-leaf">
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    <Bi k="challenges.done" viClassName="hidden" />
                  </span>
                ) : challenge.tracked === false && challenge.note ? (
                  <span className="shrink-0 whitespace-nowrap text-hec-small tabular-nums text-hec-ink-soft">{challenge.note}</span>
                ) : xp !== null ? (
                  <span className="shrink-0 whitespace-nowrap text-hec-small tabular-nums text-hec-ink-soft">+{xp} XP</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
