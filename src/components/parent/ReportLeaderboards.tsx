/**
 * Enrolled class leaderboards for the report pages (owner, 21 Dec 2026; rebuilt in HEC Ivory
 * editorial style per Project Aurelia DESIGN_CONTRACT.md):
 *   - `ParentLinkLeaderboards`: public parent report link (/r/:token, including older Zalo links).
 *     Reads active classes via `parent_link_classes` and each board via `parent_link_leaderboard`.
 *     Degrades silently (returns null) if the migration has not landed yet.
 *   - `StudentReportLeaderboards`: signed-in Class reports page (/student/lesson-reports) for
 *     families and students.
 *
 * Uses pure HEC Ivory / Night tokens (`hec-*`), Aurelia `Section` / `Surface` / `UnderlineTabs`
 * (Web Animations FLIP, zero framer-motion), Vietnamese-first bilingual labels for families,
 * 44 px touch targets, never-truncated names, and zero overlapping tabs or dark neon slabs.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, Section, SkeletonRows, StatusBadge, Surface } from "@/components/aurelia";
import { UnderlineTabs } from "@/components/aurelia/UnderlineTabs";
import { FOCUS, NAME } from "@/components/aurelia/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ParentBi } from "@/components/parent/ParentBi";
import { Bi } from "@/components/student/band/Bi";
import { BiText } from "@/components/student/band/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { PageError } from "@/components/student/looking/PageError";
import { StudentAnalyticsModal } from "@/components/student/StudentAnalyticsModal";
import { type BoardEntry } from "@/components/shared/PodiumBoard";
import { PeriodPicker, THIS_MONTH } from "@/components/leaderboard/PeriodPicker";
import { toBoardEntries, useBoardRows } from "@/components/leaderboard/useBoardData";
import { BOARD_CATEGORIES, type BoardCategory, type BoardRow } from "@/components/leaderboard/types";
import { useClassMonitor } from "@/hooks/useClassMonitor";
import { BeforeJoinedError, NoTermError, useClassBoard } from "@/hooks/useClassBoard";
import { getAvatarUrl } from "@/lib/avatars";
import {
  hanoiToday,
  isMissingFunction,
  isPerLesson,
  SERVER_KEY_OF,
  type PeriodChoice,
} from "@/lib/leaderboard/board";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { cn } from "@/lib/utils";

interface LinkClass {
  id: string;
  name: string;
  leaderboard_style?: string | null;
  monitor_student_id?: string | null;
}

const SCHOOL_TOP = 10;

const CATEGORY_VI: Record<BoardCategory["key"], string> = {
  homework: "Bài tập",
  video: "Video",
  participation: "Trên lớp",
  streak: "Chuyên cần",
  reading_theory: "Đọc hiểu",
  vocabulary_quiz: "Từ vựng",
};

const ordinal = (n: number) => {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`;
};

function fmtPoints(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded)
    ? rounded.toLocaleString("en-US")
    : rounded.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

function EditorialClassLeaderboard({
  classId,
  className,
  currentStudentId,
  parentLinkToken,
  monitorStudentId: providedMonitorId,
  viFirst = true,
}: {
  classId: string;
  className?: string;
  currentStudentId?: string;
  parentLinkToken?: string;
  monitorStudentId?: string | null;
  viFirst?: boolean;
}) {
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
  const viewerStudentId = currentStudentId ?? data?.currentStudentId ?? undefined;
  const rows = useBoardRows(board, tab, {
    monitorStudentId,
    currentStudentId: viewerStudentId,
  });
  const entries = useMemo(() => toBoardEntries(board), [board]);

  const selfServerRow = useMemo(
    () =>
      (viewerStudentId ? board?.rows.find((r) => r.student_id === viewerStudentId) : null) ??
      board?.rows.find((r) => r.is_self) ??
      null,
    [board, viewerStudentId],
  );
  const selfRow = useMemo(() => rows.find((r) => r.isSelf) ?? null, [rows]);
  const selfIdx = selfRow ? rows.indexOf(selfRow) : -1;
  const aheadRow = selfIdx > 0 ? rows[selfIdx - 1] : null;
  const ptsToPass =
    selfRow && aheadRow && aheadRow.points > selfRow.points
      ? Math.max(1, Math.ceil(aheadRow.points - selfRow.points))
      : null;

  const leaderPoints = rows.reduce((max, r) => (r.points > max ? r.points : max), 0);
  const perLesson = isPerLesson(board);
  const month = (board?.period?.kind === "month" ? board.period.from : hanoiToday()).slice(0, 7);

  const tabItems = useMemo(
    () => [
      {
        value: "all",
        label: viFirst ? <span lang="vi">Tất cả</span> : "Overall",
      },
      ...BOARD_CATEGORIES.map((c) => ({
        value: c.key,
        label: viFirst ? <span lang="vi">{CATEGORY_VI[c.key]}</span> : c.label,
      })),
    ],
    [viFirst],
  );

  const openAnalytics = (row: BoardRow) => {
    if (parentLinkToken) return;
    const entry = entries.find((e) => e.student_id === row.studentId);
    if (!entry) return;
    setAnalyticsStudent({
      id: entry.student_id,
      name: entry.students?.full_name || row.name,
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
  };

  return (
    <Surface tone="plain" padding="md" className="min-w-0 space-y-4">
      {/* Single clean editorial header (no duplicate board header below) */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Trophy className="mt-1 h-5 w-5 shrink-0 text-hec-brass" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className={cn(NAME, "font-display text-hec-h2 font-medium leading-snug text-hec-ink")}>
              {className || (viFirst ? "Bảng xếp hạng" : "Leaderboard")}
            </h3>
            {board?.period?.label ? (
              <p className="text-hec-caption text-hec-ink-soft">
                {board.period.label}
                {perLesson ? (viFirst ? " · Điểm mỗi buổi" : " · Points per lesson") : ""}
              </p>
            ) : null}
          </div>
        </div>
        {!data?.legacy && <PeriodPicker value={period} onChange={setPeriod} bilingual={viFirst} />}
      </div>

      {/* Scrollable hairline category tabs (Aurelia UnderlineTabs: 44 px, shrink-0, zero overlap) */}
      <UnderlineTabs
        items={tabItems}
        value={tab ?? "all"}
        onValueChange={(v) => setTab(v === "all" ? null : (v as BoardCategory["key"]))}
        label={viFirst ? "Hạng mục điểm" : "Leaderboard categories"}
        listClassName="min-h-11 gap-x-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      />

      {isLoading ? (
        <SkeletonRows rows={5} avatar label={viFirst ? "Đang tải bảng xếp hạng" : "Counting up the points"} />
      ) : error ? (
        error instanceof NoTermError ? (
          <EmptyState
            kind="none"
            compact
            title={
              viFirst
                ? "Chưa có học kỳ cho mốc thời gian này · No term has been set for that date yet."
                : "No term has been set for that date yet."
            }
          />
        ) : error instanceof BeforeJoinedError ? (
          <EmptyState
            kind="none"
            compact
            title={
              viFirst
                ? "Bảng này trước thời điểm con vào lớp · This board is from before joining the class."
                : "This board is from before you joined the class."
            }
          />
        ) : (
          <PageError
            title={<LkText k="lk.loadFailed" always={viFirst} viFirst={viFirst} />}
            body={
              viFirst
                ? "Chưa tải được bảng xếp hạng lúc này. · This board could not be loaded right now."
                : "This board could not be loaded right now."
            }
            onRetry={() => {
              void refetch();
            }}
            retrying={isFetching}
          />
        )
      ) : rows.length === 0 ? (
        <EmptyState
          kind="none"
          compact
          title={
            viFirst
              ? "Chưa có điểm trong giai đoạn này · No points recorded in this period yet."
              : "No points recorded in this period yet."
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Calm Ivory highlight for the viewer's own child */}
          {selfRow ? (
            <div className="space-y-2.5 rounded-hec-md border border-hec-line border-l-4 border-l-hec-brass-fill bg-hec-raised px-3.5 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Avatar className="mt-0.5 h-10 w-10 shrink-0 border border-hec-line">
                    <AvatarImage src={getAvatarUrl(selfRow.avatarUrl) || undefined} alt="" />
                    <AvatarFallback
                      className="text-hec-small font-semibold text-white"
                      style={{ backgroundColor: selfRow.color }}
                    >
                      {selfRow.initial}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={cn(NAME, "text-hec-body font-semibold text-hec-ink")}>
                        {selfRow.name}
                      </span>
                      {selfRow.rank > 0 ? (
                        <StatusBadge tone={selfRow.rank === 1 ? "brass" : "neutral"} className="tabular-nums">
                          {viFirst ? (
                            <span lang="vi">
                              Hạng {selfRow.tied ? "=" : "#"}
                              {selfRow.rank} / {rows.length}
                            </span>
                          ) : (
                            <span>
                              Rank {selfRow.tied ? "=" : "#"}
                              {selfRow.rank} of {rows.length}
                            </span>
                          )}
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="text-hec-caption leading-snug text-hec-ink-soft">
                      {selfRow.level > 0 ? (
                        <>
                          {viFirst ? <span lang="vi">Cấp {selfRow.level}</span> : `Level ${selfRow.level}`}
                          {" · "}
                        </>
                      ) : null}
                      {selfRow.rank === 1 ? (
                        viFirst ? (
                          <span lang="vi">Đang dẫn đầu lớp</span>
                        ) : (
                          "Leading the class"
                        )
                      ) : ptsToPass !== null && aheadRow ? (
                        viFirst ? (
                          <span lang="vi">
                            Còn {fmtPoints(ptsToPass)} điểm nữa vượt {aheadRow.name}
                          </span>
                        ) : (
                          `${fmtPoints(ptsToPass)} pts to pass ${aheadRow.name}`
                        )
                      ) : viFirst ? (
                        <span lang="vi">Vị trí của con trong lớp</span>
                      ) : (
                        "Your standing in class"
                      )}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span className="block font-sans text-hec-h1 font-semibold leading-tight tabular-nums text-hec-ink">
                    {fmtPoints(selfRow.points)}
                  </span>
                  <span className="block text-hec-caption text-hec-ink-soft">
                    {perLesson
                      ? viFirst
                        ? "điểm / buổi"
                        : "pts / lesson"
                      : viFirst
                        ? "điểm"
                        : "points"}
                  </span>
                </div>
              </div>

              {leaderPoints > 0 ? (
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-hec-sunken"
                  role="progressbar"
                  aria-label={viFirst ? "Tiến độ so với bạn dẫn đầu" : "Progress toward class leader"}
                  aria-valuenow={Math.round(selfRow.points)}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(leaderPoints)}
                >
                  <div
                    className="h-full rounded-full bg-hec-brass-fill transition-[width] duration-hec-data ease-hec"
                    style={{ width: `${Math.min(100, Math.max(4, Math.round((selfRow.points / leaderPoints) * 100)))}%` }}
                  />
                </div>
              ) : null}

              {selfServerRow?.centre && selfServerRow.centre.rank <= SCHOOL_TOP ? (
                <p className="text-hec-caption text-hec-brass">
                  <BiText
                    entry={P["board.schoolTop"]}
                    vars={{ rank: ordinal(selfServerRow.centre.rank), of: selfServerRow.centre.of }}
                  />
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Full class standings in server rank order — clean hairlines, zero neon clutter */}
          <ol
            aria-label={viFirst ? "Danh sách xếp hạng cả lớp" : "Class standings"}
            className="divide-y divide-hec-line"
          >
            {rows.map((row) => {
              const interactive = !parentLinkToken;
              const pct = leaderPoints > 0 ? Math.min(100, Math.max(row.points > 0 ? 4 : 0, Math.round((row.points / leaderPoints) * 100))) : 0;
              const inner = (
                <>
                  <span className="flex w-8 shrink-0 items-center justify-center">
                    {row.rank === 1 ? (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-hec-brass-fill text-hec-caption font-semibold tabular-nums text-hec-on-brass">
                        {row.tied ? "=1" : "1"}
                      </span>
                    ) : row.rank === 2 || row.rank === 3 ? (
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-hec-sunken text-hec-caption font-semibold tabular-nums text-hec-ink">
                        {row.tied ? `=${row.rank}` : row.rank}
                      </span>
                    ) : (
                      <span className="text-hec-small font-medium tabular-nums text-hec-ink-soft">
                        {row.rank > 0 ? `${row.tied ? "=" : ""}${row.rank}` : "–"}
                      </span>
                    )}
                  </span>

                  <Avatar className="h-9 w-9 shrink-0 border border-hec-line">
                    <AvatarImage src={getAvatarUrl(row.avatarUrl) || undefined} alt="" />
                    <AvatarFallback
                      className="text-hec-caption font-semibold text-white"
                      style={{ backgroundColor: row.color }}
                    >
                      {row.initial}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{row.name}</span>
                      {row.isSelf ? (
                        <span className="rounded-hec-sm bg-hec-sunken px-1.5 py-0.5 text-hec-caption font-medium text-hec-brass">
                          {viFirst ? <span lang="vi">Con</span> : "You"}
                        </span>
                      ) : null}
                      {row.isMonitor ? (
                        <span className="inline-flex items-center gap-1 text-hec-caption text-hec-ink-soft">
                          <Star className="h-3.5 w-3.5 text-hec-brass" aria-hidden="true" />
                          {viFirst ? <span lang="vi">Lớp trưởng</span> : "Monitor"}
                        </span>
                      ) : null}
                    </div>
                    {leaderPoints > 0 ? (
                      <div className="h-1 w-full max-w-[14rem] overflow-hidden rounded-full bg-hec-sunken" aria-hidden="true">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            row.isSelf || row.rank === 1 ? "bg-hec-brass-fill" : "bg-hec-line-strong/60",
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    ) : null}
                  </div>

                  <span className="shrink-0 text-right font-sans text-hec-body font-semibold tabular-nums text-hec-ink">
                    {fmtPoints(row.points)}
                  </span>
                </>
              );

              return (
                <li key={row.studentId} className="py-1 first:pt-0 last:pb-0">
                  {interactive ? (
                    <button
                      type="button"
                      onClick={() => openAnalytics(row)}
                      className={cn(
                        "flex min-h-12 w-full min-w-0 items-center gap-3 rounded-hec-md px-2 py-2 text-left transition-colors",
                        row.isSelf ? "bg-hec-honey/60" : "hover:bg-hec-sunken",
                        FOCUS,
                      )}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div
                      className={cn(
                        "flex min-h-12 w-full min-w-0 items-center gap-3 rounded-hec-md px-2 py-2",
                        row.isSelf && "bg-hec-honey/60",
                      )}
                    >
                      {inner}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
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
    </Surface>
  );
}

export function ParentLinkLeaderboards({ token }: { token: string }) {
  const { data: classes = [] } = useQuery<LinkClass[]>({
    queryKey: ["parent-link-classes", token],
    enabled: !!token,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("parent_link_classes" as never, { p_token: token } as never);
      if (error) {
        if (isMissingFunction(error)) return [];
        throw error;
      }
      return Array.isArray(data) ? (data as unknown as LinkClass[]).filter((c) => c && typeof c.id === "string") : [];
    },
  });

  if (classes.length === 0) return null;

  return (
    <Section title={<ParentBi vi="Bảng xếp hạng của lớp" en="Class leaderboard" />}>
      <div className="space-y-5">
        {classes.map((c) => (
          <EditorialClassLeaderboard
            key={c.id}
            classId={c.id}
            className={c.name}
            parentLinkToken={token}
            monitorStudentId={c.monitor_student_id ?? null}
            viFirst
          />
        ))}
      </div>
    </Section>
  );
}

export function StudentReportLeaderboards({ studentId, viFirst = false }: { studentId: string; viFirst?: boolean }) {
  const { data: enrolledClasses = [] } = useQuery({
    queryKey: ["student-enrolled-classes", studentId],
    enabled: !!studentId,
    staleTime: 2 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("enrollments")
        .select(`
          id,
          class_id,
          classes(id, name, economy_mode, points_to_cash_rate)
        `)
        .eq("student_id", studentId)
        .is("end_date", null);
      return data || [];
    },
  });

  const seen = new Set<string>();
  const classes = (enrolledClasses as any[]).filter((e) => {
    const id = e?.classes?.id;
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  if (classes.length === 0) return null;

  return (
    <Section
      title={
        viFirst ? (
          <ParentBi vi="Bảng xếp hạng của lớp" en="Class leaderboard" />
        ) : (
          <Bi k="class.leaderboard" />
        )
      }
    >
      <div className="space-y-5">
        {classes.map((e) => (
          <EditorialClassLeaderboard
            key={e.classes.id}
            classId={e.classes.id}
            className={e.classes.name}
            currentStudentId={studentId}
            viFirst={viFirst}
          />
        ))}
      </div>
    </Section>
  );
}
