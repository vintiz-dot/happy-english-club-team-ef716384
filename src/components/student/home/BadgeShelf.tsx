/**
 * The badge shelf with its four states (Aurelia STU-HOME round 3, R2 findings 4 and 10). The medallions read two
 * things: the points summary (XP badges) and the badges' own read (homework marked, classes attended). "Not earned"
 * is said ONLY after both answered:
 *   loading  the heading, then a row of medallion-shaped placeholders (the shape of what replaces them)
 *   failed   the heading, then ErrorState with Retry (each read's own refetch); never a shelf of locked badges
 *   ready    AchievementBadges, unchanged rules
 * The heading is drawn in every state, so the Achievements tab keeps its h1 when a read fails.
 */
import { createElement } from "react";
import { AchievementBadges } from "@/components/student/AchievementBadges";
import { Bi } from "@/components/student/band/Bi";
import { CARD_TITLE, FOCUS } from "@/components/student/nova/ivory";
import { useCopy } from "@/lib/copy/useCopy";
import { cn } from "@/lib/utils";
import { PageError } from "@/components/student/looking/PageError";

export interface BadgeShelfProps {
  /** both reads answered: the figures below are the server's */
  ready: boolean;
  /** either read failed */
  failed: boolean;
  retrying: boolean;
  onRetry: () => void;
  totalXp: number;
  homeworkCompleted: number;
  perfectAttendanceWeeks: number;
  currentStreak: number;
  longestStreak: number;
  classesAttended: number;
  featuredBadgeId?: string;
  onFeatureBadge?: (badgeId: string | null) => void;
  lockedLimit?: number;
  headingAs?: "h1" | "h2";
  /** how many placeholders the loading shelf draws (the young shelf is short) */
  placeholders?: number;
  /**
   * Round 5 (R4 finding 9): the streak read failed while the others answered. The shelf is drawn, with the three
   * streak badges as "could not check" and one Retry for the streak at its foot, instead of hiding all eighteen.
   * Pass `failed` only for the points and badge reads then; `ready` once those answered and the streak read is over.
   */
  streakFailed?: boolean;
  streakRetrying?: boolean;
  onRetryStreak?: () => void;
}

function ShelfHeading({ as }: { as: "h1" | "h2" }) {
  return createElement(as, { className: cn(CARD_TITLE, as === "h1" && "text-hec-display") }, <Bi k="nav.achievements" />);
}

export function BadgeShelf({
  ready,
  failed,
  retrying,
  onRetry,
  headingAs = "h2",
  placeholders = 6,
  streakFailed = false,
  streakRetrying = false,
  onRetryStreak,
  ...badges
}: BadgeShelfProps) {
  const { en } = useCopy();
  if (ready && !failed) {
    return (
      <AchievementBadges
        headingAs={headingAs}
        {...badges}
        streakUnknown={streakFailed}
        streakRetry={
          streakFailed ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-hec-small text-hec-ink-soft">
              <Bi k="badges.streakUnknown" />
              {onRetryStreak ? (
                <button
                  type="button"
                  onClick={onRetryStreak}
                  disabled={streakRetrying}
                  className={cn(
                    "inline-flex min-h-hec-target items-center rounded-hec-sm font-medium text-hec-ink underline decoration-hec-line-strong underline-offset-4 hover:decoration-hec-ink disabled:opacity-60",
                    FOCUS,
                  )}
                >
                  {streakRetrying ? en("next.retrying") : en("next.retry")}
                </button>
              ) : null}
            </p>
          ) : null
        }
      />
    );
  }
  return (
    <div className="space-y-5">
      <ShelfHeading as={headingAs} />
      {failed ? (
        <PageError
          title={<Bi k="badges.error" />}
          body={<Bi k="badges.errorBody" />}
          onRetry={onRetry}
          retrying={retrying}
          retryLabel={en("next.retry")}
          retryingLabel={en("next.retrying")}
        />
      ) : (
        <div role="status" aria-live="polite">
          <span className="sr-only">{en("badges.loading")}</span>
          {/* the same grid as the shelf: a medallion, a name line and a rule line per place */}
          <ul aria-hidden className="grid grid-cols-2 gap-x-4 gap-y-6 min-[480px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: placeholders }, (_, i) => (
              <li key={i} className="flex flex-col items-center gap-2 p-2">
                <span className="hec-skeleton block h-16 w-16 rounded-full bg-hec-sunken" />
                <span className="hec-skeleton block h-3 w-20 rounded-hec-sm bg-hec-sunken" />
                <span className="hec-skeleton block h-3 w-14 rounded-hec-sm bg-hec-sunken" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
