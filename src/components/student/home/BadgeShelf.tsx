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
import { ErrorState } from "@/components/aurelia";
import { AchievementBadges } from "@/components/student/AchievementBadges";
import { Bi } from "@/components/student/band/Bi";
import { CARD_TITLE } from "@/components/student/nova/ivory";
import { useCopy } from "@/lib/copy/useCopy";
import { cn } from "@/lib/utils";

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
}

function ShelfHeading({ as }: { as: "h1" | "h2" }) {
  return createElement(as, { className: cn(CARD_TITLE, as === "h1" && "text-hec-display") }, <Bi k="nav.achievements" />);
}

export function BadgeShelf({ ready, failed, retrying, onRetry, headingAs = "h2", placeholders = 6, ...badges }: BadgeShelfProps) {
  const { en } = useCopy();
  if (ready && !failed) return <AchievementBadges headingAs={headingAs} {...badges} />;
  return (
    <div className="space-y-5">
      <ShelfHeading as={headingAs} />
      {failed ? (
        <ErrorState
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
