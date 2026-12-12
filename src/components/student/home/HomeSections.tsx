/**
 * The smaller parts of the junior and teen homes (Aurelia STU-HOME), each drawn only from what the home already holds:
 *   StreakLine        the streak in kind words: "N days in a row" with the best run, or "Welcome back" after a
 *                     break; it never says a streak was lost (brief G4, I4)
 *   JourneyLink       the quiet way to "My journey"
 *   AchievementsLink  the quiet way to Achievements, where the rest of the child's progress is
 * UX audit (owner, 12 Dec 2026: "implement any fixes"): the home is three things, the next thing, the teacher's game
 * and the child's stars. "Also open" (the other open homework, at most four rows) and "Up next" (the coming lessons)
 * were drawn here and are gone from every home: the next thing ends with "All homework", the finish line names the
 * next class, and the homework page and My classes hold the lists. The week strip that carries StreakLine moved to
 * Me > Achievements (MeMore.tsx).
 */
import { TextLink } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { cn } from "@/lib/utils";
import type { HomeData } from "./types";

export function StreakLine({ data, className }: { data: HomeData; className?: string }) {
  // Only from an answered streak read (round 4, R3 finding 2): its zeros otherwise mean "not read", not "no streak".
  // The week strip around this line shows the loading shape or the failure in that case.
  if (!data.streakReady) return null;
  // After a break the line welcomes the child back and starts counting again; it never says a streak was lost.
  const welcomeBack = data.streak === 0 && data.longestStreak > 0;
  if (welcomeBack) {
    return (
      <p className={cn("text-hec-body text-hec-ink", className)}>
        <Bi k="streak.welcome" vars={{ n: data.longestStreak }} />
      </p>
    );
  }
  if (data.streak <= 0) return null;
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums", className)}>
      <span className="text-hec-body font-semibold text-hec-ink">
        <Bi k="streak.days" vars={{ n: data.streak }} />
      </span>
      {data.longestStreak > 0 && (
        <span className="text-hec-small text-hec-ink-soft">
          <Bi k="streak.best" vars={{ n: data.longestStreak }} />
        </span>
      )}
    </p>
  );
}

/**
 * The way to "My journey" (owner, 7 Dec 2026): the child's speaking, milestones and everything a teacher checked.
 * One quiet link in the home's progress column, under the level ring. (The games link that stood beside it went in
 * Dec 2026: a game shows on the home only when the teacher sets one, as the "game from your teacher" card.)
 */
export function JourneyLink({ className }: { className?: string }) {
  return (
    <p className={cn("text-hec-body", className)}>
      <TextLink to="/student/journey" arrow>
        <Bi k="nav.journey" viClassName="hidden" />
      </TextLink>
    </p>
  );
}

/**
 * The way to what left the junior and teen homes (UX audit, owner, 12 Dec 2026): the week and the streak, the
 * challenges, the level journey and the class are on Achievements (MeMore.tsx), one quiet link beside "My journey".
 */
export function AchievementsLink({ className }: { className?: string }) {
  return (
    <p className={cn("text-hec-body", className)}>
      <TextLink to="/student/dashboard?tab=achievements" arrow>
        <Bi k="nav.achievements" viClassName="hidden" />
      </TextLink>
    </p>
  );
}
