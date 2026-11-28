/**
 * The badge shelf as a set of medallions (Aurelia STU-HOME). Earned: a brass rim and an ink icon, with the word
 * "Earned". Not yet: an outlined medallion with what earns it in words. Nothing is hidden behind a hover: the name
 * and the rule are printed under each medallion, so a phone reads them too.
 *
 * The rules that decide "earned" are unchanged (no new badge logic, no progress figures). An earned badge can be
 * chosen for the profile card (a toggle button, aria-pressed). This component never triggers a celebration: the
 * moment gate (LevelGate, momentGate) decides those.
 */
import { createElement } from "react";
import { Award, BookOpen, CalendarCheck, CalendarDays, Lock, Star, type LucideIcon } from "lucide-react";
import { Bi } from "@/components/student/band/Bi";
import { CARD_TITLE, FOCUS } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";
import { useAgeBand } from "@/hooks/useAgeBand";

interface Badge {
  id: string;
  name: string;
  description: string;
  viName?: string;
  viDescription?: string;
  icon: string;
  earned: boolean;
  earnedAt?: string;
  category: "homework" | "xp" | "attendance" | "streak" | "special";
  rarity: "common" | "rare" | "epic" | "legendary";
}

interface AchievementBadgesProps {
  totalXp: number;
  homeworkCompleted: number;
  perfectAttendanceWeeks: number;
  currentStreak: number;
  longestStreak: number;
  classesAttended: number;
  featuredBadgeId?: string;
  onFeatureBadge?: (badgeId: string | null) => void;
  /**
   * A shelf, not the whole catalogue: the earned badges and at most this many of the nearest unearned ones as
   * outlined empty places (brief G3). Unset: every badge, as before.
   */
  lockedLimit?: number;
  /** the heading element: h1 when the shelf is the page (the Achievements tab), h2 inside a home */
  headingAs?: "h1" | "h2";
}

/**
 * The catalogue. Round 3 (R2 findings 4 and 7): every rule is now worded as the code below counts it (the counts are
 * unchanged), and every name and rule has its Vietnamese (draft), shown beneath for the bands that read it.
 *   homework badges count submissions a teacher has MARKED (status "graded"), so they say "marked", not "complete";
 *   "Perfect Week / Month" count lessons attended (5 and 20 Present marks in all), so they say so;
 *   the streak badges are the best run of days in a row the home shows;
 *   "Early Bird" is counted exactly as "First Steps" in code (a first marked homework; no due date is checked), so it
 *   says that too. Its name and the two "Perfect" names are the owner's to change (status file, round 3).
 */
const badgeDefinitions: (Omit<Badge, "earned" | "earnedAt"> & { viName: string; viDescription: string })[] = [
  // Homework badges
  { id: "first_homework", name: "First Steps", viName: "Những bước đầu tiên", description: "Have your first homework marked", viDescription: "Có bài tập đầu tiên được chấm", icon: "📝", category: "homework", rarity: "common" },
  { id: "homework_5", name: "Homework Hero", viName: "Siêu sao bài tập", description: "Have 5 homework marked", viDescription: "Có 5 bài tập được chấm", icon: "📚", category: "homework", rarity: "common" },
  { id: "homework_25", name: "Scholar", viName: "Học giả", description: "Have 25 homework marked", viDescription: "Có 25 bài tập được chấm", icon: "🎓", category: "homework", rarity: "rare" },
  { id: "homework_100", name: "Academic Master", viName: "Bậc thầy học tập", description: "Have 100 homework marked", viDescription: "Có 100 bài tập được chấm", icon: "🏆", category: "homework", rarity: "epic" },

  // XP badges
  { id: "xp_100", name: "Rising Star", viName: "Ngôi sao đang lên", description: "Earn 100 XP", viDescription: "Đạt 100 XP", icon: "⭐", category: "xp", rarity: "common" },
  { id: "xp_500", name: "XP Hunter", viName: "Thợ săn XP", description: "Earn 500 XP", viDescription: "Đạt 500 XP", icon: "🌟", category: "xp", rarity: "rare" },
  { id: "xp_1000", name: "XP Master", viName: "Bậc thầy XP", description: "Earn 1,000 XP", viDescription: "Đạt 1.000 XP", icon: "💫", category: "xp", rarity: "epic" },
  { id: "xp_5000", name: "XP Legend", viName: "Huyền thoại XP", description: "Earn 5,000 XP", viDescription: "Đạt 5.000 XP", icon: "👑", category: "xp", rarity: "legendary" },

  // Attendance badges
  { id: "perfect_week", name: "Perfect Week", viName: "Tuần trọn vẹn", description: "Come to 5 lessons", viDescription: "Đến lớp 5 buổi", icon: "🔥", category: "attendance", rarity: "common" },
  { id: "perfect_month", name: "Perfect Month", viName: "Tháng trọn vẹn", description: "Come to 20 lessons", viDescription: "Đến lớp 20 buổi", icon: "🏅", category: "attendance", rarity: "rare" },
  { id: "class_10", name: "Regular", viName: "Chăm chỉ", description: "Come to 10 lessons", viDescription: "Đến lớp 10 buổi", icon: "✅", category: "attendance", rarity: "common" },
  { id: "class_50", name: "Dedicated", viName: "Bền bỉ", description: "Come to 50 lessons", viDescription: "Đến lớp 50 buổi", icon: "🎯", category: "attendance", rarity: "rare" },

  // Streak badges
  { id: "streak_3", name: "Getting Started", viName: "Khởi đầu", description: "3 days in a row", viDescription: "3 ngày liên tiếp", icon: "🔥", category: "streak", rarity: "common" },
  { id: "streak_7", name: "Week Warrior", viName: "Chiến binh của tuần", description: "7 days in a row", viDescription: "7 ngày liên tiếp", icon: "⚡", category: "streak", rarity: "rare" },
  { id: "streak_30", name: "Consistency King", viName: "Vua kiên trì", description: "30 days in a row", viDescription: "30 ngày liên tiếp", icon: "👑", category: "streak", rarity: "epic" },

  // Special badges
  { id: "early_bird", name: "Early Bird", viName: "Chim sớm", description: "Have your first homework marked", viDescription: "Có bài tập đầu tiên được chấm", icon: "🌅", category: "special", rarity: "common" },
  { id: "level_5", name: "Level 5", viName: "Cấp 5", description: "Earn 1,000 XP", viDescription: "Đạt 1.000 XP", icon: "🚀", category: "special", rarity: "rare" },
  { id: "level_10", name: "Level 10", viName: "Cấp 10", description: "Earn 4,500 XP", viDescription: "Đạt 4.500 XP", icon: "💎", category: "special", rarity: "legendary" },
];

/** One drawn icon per kind of badge, in ink (no emoji on the medallions). */
const KIND_ICON: Record<Badge["category"], LucideIcon> = {
  homework: BookOpen,
  xp: Star,
  attendance: CalendarCheck,
  streak: CalendarDays,
  special: Award,
};

function Medallion({ badge, featured }: { badge: Badge; featured: boolean }) {
  const Icon = KIND_ICON[badge.category];
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full",
        badge.earned
          ? "border-[3px] border-hec-brass bg-hec-surface text-hec-ink shadow-hec-1"
          : "border-2 border-dashed border-hec-line-strong bg-transparent text-hec-ink-faint",
        featured && "outline outline-2 outline-offset-4 outline-hec-brass",
      )}
    >
      {badge.earned ? (
        <>
          {/* the inner ring of a struck medal */}
          <span className="absolute inset-1.5 rounded-full border border-hec-brass/40" />
          <Icon className="relative h-7 w-7" strokeWidth={1.75} />
        </>
      ) : (
        <Lock className="h-5 w-5" />
      )}
    </span>
  );
}

export function AchievementBadges({
  totalXp,
  homeworkCompleted,
  perfectAttendanceWeeks,
  currentStreak,
  longestStreak,
  classesAttended,
  featuredBadgeId,
  onFeatureBadge,
  lockedLimit,
  headingAs = "h2",
}: AchievementBadgesProps) {
  // the names and rules carry their Vietnamese beneath for the bands that read it (round 3, R2 finding 7)
  const { viBeneath } = useAgeBand();
  // Calculate which badges are earned (unchanged rules)
  const badges: Badge[] = badgeDefinitions.map((def) => {
    let earned = false;

    switch (def.id) {
      // Homework
      case "first_homework": earned = homeworkCompleted >= 1; break;
      case "homework_5": earned = homeworkCompleted >= 5; break;
      case "homework_25": earned = homeworkCompleted >= 25; break;
      case "homework_100": earned = homeworkCompleted >= 100; break;

      // XP
      case "xp_100": earned = totalXp >= 100; break;
      case "xp_500": earned = totalXp >= 500; break;
      case "xp_1000": earned = totalXp >= 1000; break;
      case "xp_5000": earned = totalXp >= 5000; break;

      // Attendance
      case "perfect_week": earned = perfectAttendanceWeeks >= 1; break;
      case "perfect_month": earned = perfectAttendanceWeeks >= 4; break;
      case "class_10": earned = classesAttended >= 10; break;
      case "class_50": earned = classesAttended >= 50; break;

      // Streak
      case "streak_3": earned = longestStreak >= 3; break;
      case "streak_7": earned = longestStreak >= 7; break;
      case "streak_30": earned = longestStreak >= 30; break;

      // Special
      case "early_bird": earned = homeworkCompleted >= 1; break; // Simplified
      case "level_5": earned = totalXp >= 1000; break; // Level 5 threshold
      case "level_10": earned = totalXp >= 4500; break; // Level 10 threshold
    }

    return { ...def, earned };
  });

  const earnedCount = badges.filter((b) => b.earned).length;
  // The shelf: earned ones, then the first unearned badges in each kind's order (the nearest ones), up to the limit.
  const shelf = lockedLimit === undefined
    ? badges
    : [
        ...badges.filter((b) => b.earned),
        // the nearest one of each kind (the catalogue lists each kind from easiest to hardest), then up to the limit
        ...(["homework", "xp", "attendance", "streak", "special"] as const)
          .map((kind) => badges.find((b) => b.category === kind && !b.earned))
          .filter((b): b is Badge => !!b)
          .slice(0, lockedLimit),
      ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {createElement(
          headingAs,
          { className: cn(CARD_TITLE, headingAs === "h1" && "text-hec-display") },
          <Bi k="nav.achievements" />,
        )}
        <span className="text-hec-small tabular-nums text-hec-ink-soft">
          {lockedLimit === undefined ? (
            <Bi k="badges.earnedOf" vars={{ n: earnedCount, total: badges.length }} viClassName="text-hec-caption" />
          ) : (
            <Bi k="badges.earnedCount" vars={{ n: earnedCount }} viClassName="text-hec-caption" />
          )}
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 min-[480px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">
        {shelf.map((badge) => {
          const featured = featuredBadgeId === badge.id;
          const canFeature = badge.earned && !!onFeatureBadge;
          const words = (
            <>
              <Medallion badge={badge} featured={featured} />
              <span className="min-w-0 space-y-0.5">
                <span className="block whitespace-normal break-words text-hec-small font-semibold text-hec-ink">
                  {badge.name}
                  {viBeneath && badge.viName ? (
                    <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{badge.viName}</span>
                  ) : null}
                </span>
                {badge.earned ? (
                  <span className="block text-hec-caption font-medium text-hec-brass">
                    {featured ? <Bi k="badges.featured" viClassName="text-hec-caption text-hec-brass" /> : <Bi k="badges.earned" viClassName="text-hec-caption text-hec-brass" />}
                  </span>
                ) : (
                  <>
                    <span className="sr-only">
                      <Bi k="badges.notYet" viClassName="hidden" />:{" "}
                    </span>
                    <span className="block whitespace-normal break-words text-hec-caption text-hec-ink-soft">
                      {badge.description}
                      {viBeneath && badge.viDescription ? <span lang="vi" className="block">{badge.viDescription}</span> : null}
                    </span>
                  </>
                )}
              </span>
            </>
          );
          return (
            <li key={badge.id} className="min-w-0">
              {canFeature ? (
                <button
                  type="button"
                  aria-pressed={featured}
                  onClick={() => onFeatureBadge!(featured ? null : badge.id)}
                  className={cn(
                    "flex min-h-hec-target w-full flex-col items-center gap-2 rounded-hec-md p-2 text-center transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken",
                    FOCUS,
                  )}
                >
                  {words}
                </button>
              ) : (
                <div className="flex w-full flex-col items-center gap-2 p-2 text-center">{words}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
