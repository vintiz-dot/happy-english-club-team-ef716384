/**
 * The class board, as a student or their family sees it.
 *
 * The data comes from the class-leaderboard edge function, which decides
 * whether this viewer may see the class and returns the same calculation
 * the teacher's screen renders (leaderboard_json), with classmates kept to
 * a name, an avatar and points. Ranks, ties, the level, the climber and
 * the streak are the server's; nothing is ranked here.
 *
 * What is genuinely different for a student stays different: no
 * selection, no point controls, no economy actions.
 */
import { useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { EmptyState, SkeletonRows } from "@/components/aurelia";
import { LkText } from "@/components/student/looking/LkText";
import { StudentAnalyticsModal } from "@/components/student/StudentAnalyticsModal";
import { type BoardEntry } from "@/components/shared/PodiumBoard";
import { StyledClassBoard } from "@/components/leaderboard/StyledClassBoard";
import { PeriodPicker, THIS_MONTH } from "@/components/leaderboard/PeriodPicker";
import { useClassMonitor } from "@/hooks/useClassMonitor";
import { BeforeJoinedError, NoTermError, useClassBoard } from "@/hooks/useClassBoard";
import { hanoiToday, SERVER_KEY_OF, shownPoints, type PeriodChoice } from "@/lib/leaderboard/board";
import type { BoardCategory, BoardStyle } from "@/components/leaderboard/types";
import { BiText } from "@/components/student/band/BiText";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { PageError } from "@/components/student/looking/PageError";

interface StudentClassLeaderboardProps {
  classId: string;
  className?: string;
  currentStudentId?: string;
  /** Public parent report link (/r/:token): reads through parent_link_leaderboard without sign-in. */
  parentLinkToken?: string;
  /** Style from parent_link_classes when unauthenticated. */
  boardStyle?: BoardStyle;
  /** Class monitor from parent_link_classes when unauthenticated. */
  monitorStudentId?: string | null;
}

const EMPTY_SELECTION = new Map<
  string,
  { id: string; name: string; avatarUrl?: string | null }
>();
const EMPTY_PENDING = new Map<string, number>();

/** The whole-school line names a position only inside the top ten (owner decision pending, status file). */
const SCHOOL_TOP = 10;

const ordinal = (n: number) => {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`;
};

export function StudentClassLeaderboard({
  classId,
  className,
  currentStudentId,
  parentLinkToken,
  boardStyle,
  monitorStudentId: providedMonitorId,
}: StudentClassLeaderboardProps) {
  const [period, setPeriod] = useState<PeriodChoice>(THIS_MONTH);
  const [tab, setTab] = useState<BoardCategory["key"] | null>(null);
  const [analyticsStudent, setAnalyticsStudent] = useState<{
    id: string;
    name: string;
    avatarUrl?: string | null;
    totalPoints: number;
    homeworkPoints: number;
    participationPoints: number;
    readingTheoryPoints: number;
    vocabularyQuizPoints: number;
    rank: number;
    level?: BoardEntry["level"];
    allTime?: number | null;
  } | null>(null);

  const { data: queriedMonitorId } = useClassMonitor(classId, !parentLinkToken);
  const monitorStudentId = parentLinkToken ? (providedMonitorId ?? null) : queriedMonitorId;
  const { data, isLoading, error, refetch, isFetching } = useClassBoard(classId, period, "family", {
    category: tab ? SERVER_KEY_OF[tab] : null,
    parentLinkToken,
  });
  const board = data?.board ?? null;

  // The function tells us who the viewer is; the prop is a fallback for
  // callers that already know (a parent looking at one of their children).
  const viewerStudentId = currentStudentId ?? data?.currentStudentId ?? undefined;
  const self = useMemo(
    // A family with two children in one class has both marked is_self: the
    // child this page is for comes first.
    () => (viewerStudentId ? board?.rows.find((r) => r.student_id === viewerStudentId) : null)
      ?? board?.rows.find((r) => r.is_self) ?? null,
    [board, viewerStudentId],
  );
  const month = (board?.period?.kind === "month" ? board.period.from : hanoiToday()).slice(0, 7);

  return (
    <div className="relative overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface shadow-hec-1">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-2 pt-2">
          <Trophy className="mt-1 h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
          <h3 className="min-w-0 whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink">
            {className || "Leaderboard"}
          </h3>
        </div>
        {/* An older class-leaderboard only knows months: offer nothing else. */}
        {!data?.legacy && <PeriodPicker value={period} onChange={setPeriod} bilingual={!!parentLinkToken} />}
      </div>

      {/* STU-PAGES-R2 (ruling 4): the whole-school position is shown only to a child in the school's top ten;
          anyone else sees their own points for the period, with no position. A display rule only: the read and
          the server's ranks are unchanged. */}
      {self?.centre && board && (
        <div className="px-4 pb-2 text-hec-small text-hec-ink-soft sm:px-6">
          {self.centre.rank <= SCHOOL_TOP ? (
            <BiText
              entry={P["board.schoolTop"]}
              vars={{ rank: ordinal(self.centre.rank), of: self.centre.of }}
            />
          ) : (
            // The same figure the board shows for this child (tab, per-lesson or total).
            <BiText entry={P["an.points"]} vars={{ n: Math.round(shownPoints(board, self, tab ? SERVER_KEY_OF[tab] : null) * 10) / 10 }} />
          )}
          {board.period?.label ? <span className="block">{board.period.label}</span> : null}
        </div>
      )}

      {isLoading ? (
        <div className="px-4 pb-6 sm:px-6">
          <SkeletonRows rows={5} avatar label="Counting up the points" />
        </div>
      ) : error ? (
        <div className="px-4 pb-6 sm:px-6">
          {error instanceof NoTermError ? (
            <EmptyState kind="none" compact title="No term has been set for that date yet." />
          ) : error instanceof BeforeJoinedError ? (
            <EmptyState kind="none" compact title="This board is from before you joined the class." />
          ) : (
            <PageError
              title={<LkText k="lk.loadFailed" />}
              body="This board could not be loaded right now."
              onRetry={() => { void refetch(); }}
              retrying={isFetching}
            />
          )}
        </div>
      ) : (
        <StyledClassBoard
          board={board}
          activeCategory={tab}
          onCategoryChange={setTab}
          classId={classId}
          periodLabel={board?.period?.label ?? ""}
          currentStudentId={viewerStudentId}
          canManagePoints={false}
          isEconomyMode={false}
          economyCash={undefined}
          pendingByStudent={EMPTY_PENDING}
          selectedStudents={EMPTY_SELECTION}
          monitorStudentId={monitorStudentId}
          overrideStyle={parentLinkToken ? (boardStyle ?? "podium") : undefined}
          overrideName={parentLinkToken ? className : undefined}
          onToggleSelect={() => {}}
          onOpenAnalytics={(entry) => {
            if (parentLinkToken) return;
            setAnalyticsStudent({
              id: entry.student_id,
              name: entry.students?.full_name || "",
              avatarUrl: entry.students?.avatar_url,
              totalPoints: entry.total_points,
              homeworkPoints: entry.homework_points,
              participationPoints: entry.participation_points,
              readingTheoryPoints: entry.reading_theory_points,
              vocabularyQuizPoints: entry.vocabulary_quiz_points ?? 0,
              rank: entry.rank,
              level: entry.level ?? null,
              allTime: entry.all_time ?? null,
            });
          }}
        />
      )}

      {!parentLinkToken && (
        <StudentAnalyticsModal
          open={!!analyticsStudent}
          onOpenChange={(open) => !open && setAnalyticsStudent(null)}
          student={analyticsStudent}
          classId={classId}
          selectedMonth={month}
          childView
        />
      )}
    </div>
  );
}
