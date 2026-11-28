import type { HomeworkGroups, HomeworkItem } from "@/lib/studentHomework";

/**
 * Everything a band's home reads. StudentDashboard builds it from the hooks it already runs; the homes only
 * render it (docs/EXPERIENCE_DESIGN_BRIEF.md Part G: same data, new form). Nothing here is computed, priced or
 * ranked in the browser: every figure arrives as the existing hooks and the server gave it.
 */
export interface HomeData {
  studentId: string;
  fullName: string;
  firstName: string;
  avatarUrl?: string | null;
  statusMessage?: string | null;

  level: number;
  /** the level figure has been read (false while the points are loading: level is then a placeholder) */
  levelReady?: boolean;
  /** the points summary read failed (its own query's isError); the progress part then says so with a retry */
  levelError?: boolean;
  /** that query's refetch, and whether it is running */
  onRetryLevel?: () => void;
  levelRetrying?: boolean;
  /** the points summary is still being read for the first time */
  levelLoading?: boolean;
  /** the points read SUCCEEDED (data !== undefined, no error): only then may "no points yet" be said */
  levelAnswered?: boolean;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
  totalXp: number;

  streak: number;
  longestStreak: number;
  /** Monday to Sunday: a day the child's homework check was rewarded */
  weekActivity: boolean[];
  /**
   * The streak read (useLoginChallenge) answered without an error: only then are streak, longestStreak and
   * weekActivity real. Before that they are the hook's zeros (round 4, R3 finding 2): loading = their shape,
   * failed = "could not be loaded" with Retry; "0 days" and "not earned" only after a successful read.
   */
  streakReady: boolean;
  streakFailed: boolean;
  streakRetrying: boolean;
  onRetryStreak: () => void;

  homework: {
    /** not yet answered: pending, paused offline or first fetch (never "done" while this is true) */
    loading: boolean;
    error: boolean;
    fetching: boolean;
    ready: boolean;
    todo: number;
    next: HomeworkItem | null;
    pending: HomeworkItem[];
    groups: HomeworkGroups;
    all: HomeworkItem[];
  };
  /** the next 7 days of lessons, soonest first */
  sessions: any[];
  enrolledClasses: any[];
  isMonitor: boolean;

  challenges: any[];
  achievement: {
    homeworkCompleted: number;
    perfectWeeks: number;
    classesAttended: number;
  };
  featuredBadgeId: string | null;
  onFeatureBadge: (id: string | null) => void;

  onOpenHomework: (hw: HomeworkItem) => void;
  onRetryHomework: () => void;
  onEditProfile: () => void;
  /** the signed-in account, for the once-a-day Welcome record (per person and device) */
  userId?: string | null;
  /**
   * this class's all-time points from the points summary, or null while that read has not answered or has failed
   * (round 3: the class wallet printed "Points 0" for a loading or failed read)
   */
  classPoints: (classId: string) => number | null;
  /** the points summary read failed (the wallet then says its points could not be loaded) */
  classPointsFailed: boolean;
  /**
   * The badges' own read (homework marked, classes attended): answered = it succeeded; failed = its isError. The
   * shelf says "not earned" only after it AND the points read answered (round 3, R2 finding 4).
   */
  achievementAnswered: boolean;
  achievementError: boolean;
  achievementRetrying: boolean;
  onRetryAchievement: () => void;
}
