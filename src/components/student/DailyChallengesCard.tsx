/**
 * The day's three challenges on the junior home (Aurelia STU-HOME). Each says what it is and what it is worth, as
 * the home has always listed it; done ones carry the word "Done" and an ink tick.
 * Removed, because nothing on the server stands behind them: the "Bonus Reward Unlocked! +10 XP" panel (no bonus is
 * awarded anywhere) and the summed "N/M XP" badge (a total the page made up from its own labels). The count of
 * challenges done today stays: it is read straight from the list. Emoji icons became drawn icons; the words come
 * from the student dictionary (Vietnamese beneath when the child's page shows it).
 */
import { BookOpen, CheckCircle2, ClipboardCheck, GraduationCap, Target, type LucideIcon } from "lucide-react";
import { Bi } from "@/components/student/band/Bi";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";
import { CARD, CARD_TITLE } from "@/components/student/nova/ivory";

interface Challenge {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  progress: number;
  target: number;
  completed: boolean;
  icon: string;
}

interface DailyChallengesCardProps {
  challenges: Challenge[];
  onChallengeClick?: (challengeId: string) => void;
}

/** The three challenges the home builds, by id: their words and their drawn icon. */
const KNOWN: Record<string, { title: StudentCopyKey; body: StudentCopyKey; icon: LucideIcon }> = {
  "1": { title: "challenge.checkin", body: "challenge.checkin.body", icon: ClipboardCheck },
  "2": { title: "challenge.homework", body: "challenge.homework.body", icon: BookOpen },
  "3": { title: "challenge.class", body: "challenge.class.body", icon: GraduationCap },
};

const defaultChallenges: Challenge[] = [
  { id: '1', title: 'Daily Check-In', description: 'Visit homework page (automatic)', xpReward: 1, progress: 0, target: 1, completed: false, icon: '' },
  { id: '2', title: 'Homework Hero', description: 'Complete 1 homework', xpReward: 20, progress: 0, target: 1, completed: false, icon: '' },
  { id: '3', title: 'Class Champion', description: 'Attend a class session', xpReward: 15, progress: 0, target: 1, completed: false, icon: '' },
];

export function DailyChallengesCard({
  challenges = defaultChallenges,
  onChallengeClick
}: DailyChallengesCardProps) {
  const completedCount = challenges.filter(c => c.completed).length;
  const allCompleted = challenges.length > 0 && completedCount === challenges.length;

  return (
    // No h-full: inside the Split's main column (a stretched grid item) it resolved to the whole column's height
    // and ran about 1,000 px past its content at 1280, over the class block (R1-STUDENT-HOME blocker).
    <section aria-labelledby="daily-challenges" className={CARD}>
      <div className="space-y-4">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
              allCompleted ? "bg-hec-leaf-tint text-hec-leaf" : "bg-hec-sunken text-hec-ink-soft",
            )}
          >
            {allCompleted ? <CheckCircle2 className="h-5 w-5" /> : <Target className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 id="daily-challenges" className={CARD_TITLE}>
              <Bi k="challenges.title" />
            </h2>
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              {allCompleted ? (
                <Bi k="challenges.allDone" />
              ) : (
                <Bi k="challenges.count" vars={{ n: completedCount, total: challenges.length }} />
              )}
            </p>
          </div>
        </div>

        <ul className="divide-y divide-hec-line">
          {challenges.map((challenge) => {
            const known = KNOWN[challenge.id];
            const Icon = known?.icon ?? Target;
            return (
              <li
                key={challenge.id}
                className="flex min-h-hec-target items-center gap-3 py-3"
                onClick={onChallengeClick ? () => onChallengeClick(challenge.id) : undefined}
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                    challenge.completed ? "bg-hec-leaf-tint text-hec-leaf" : "bg-hec-sunken text-hec-ink-soft",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-hec-ink">
                    {known ? <Bi k={known.title} /> : challenge.title}
                  </p>
                  <p className="break-words text-hec-small text-hec-ink-soft">
                    {known ? <Bi k={known.body} /> : challenge.description}
                  </p>
                  {!challenge.completed && challenge.target > 1 && (
                    <p className="mt-1 text-hec-caption tabular-nums text-hec-ink-soft">
                      {challenge.progress}/{challenge.target}
                    </p>
                  )}
                </div>

                {challenge.completed ? (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-hec-small font-medium text-hec-leaf">
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    <Bi k="challenges.done" viClassName="hidden" />
                  </span>
                ) : (
                  <span className="shrink-0 whitespace-nowrap text-hec-small tabular-nums text-hec-ink-soft">
                    +{challenge.xpReward} XP
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
