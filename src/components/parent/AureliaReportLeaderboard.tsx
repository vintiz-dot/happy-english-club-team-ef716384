/**
 * Project Aurelia class leaderboard for the report pages (/r/:token and /student/lesson-reports).
 *
 * Built strictly against docs/project-aurelia/DESIGN_CONTRACT.md, DESIGN_SYSTEM.md and MOTION_SYSTEM.md:
 *   - Ivory / Aurelia tokens only (no raw palette classes, no hex, no dark:, no dark glass, no neon glows);
 *   - Newsreader serif for class/section titles only; SANS tabular-nums for every rank and point figure;
 *   - Names never truncated (NAME: wraps cleanly, preserves Vietnamese stacked diacritics);
 *   - Nothing smaller than text-hec-caption (13 px), 44 px minimum touch targets, visible FOCUS rings;
 *   - UnderlineTabs (200 ms brass underline, instant at reduced motion / Off), StatusBadge (icon + word);
 *   - Four real states (loading skeleton, empty, error with retry, ready);
 *   - Honest server-ranked figures only (no fabricated percentages or trends; classmates trimmed by server).
 */
import { useMemo, useState, type ReactNode } from "react";
import { Award, Star, Trophy, UserCheck } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  SkeletonRows,
  StatusBadge,
  Surface,
  UnderlineTabs,
  type UnderlineTabItem,
} from "@/components/aurelia";
import { EYEBROW, FOCUS, NAME } from "@/components/aurelia/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PeriodPicker, THIS_MONTH } from "@/components/leaderboard/PeriodPicker";
import { toBoardEntries, useBoardRows } from "@/components/leaderboard/useBoardData";
import { BOARD_CATEGORIES, type BoardCategory, type BoardRow } from "@/components/leaderboard/types";
import { ParentBi } from "@/components/parent/ParentBi";
import { StudentAnalyticsModal } from "@/components/student/StudentAnalyticsModal";
import { type BoardEntry } from "@/components/shared/PodiumBoard";
import { BeforeJoinedError, NoTermError, useClassBoard } from "@/hooks/useClassBoard";
import { useClassMonitor } from "@/hooks/useClassMonitor";
import { getAvatarUrl } from "@/lib/avatars";
import {
  hanoiToday,
  isPerLesson,
  SERVER_KEY_OF,
  type PeriodChoice,
  type ServerBoard,
} from "@/lib/leaderboard/board";
import { cn } from "@/lib/utils";

const SCHOOL_TOP = 10;

const CATEGORY_VI: Record<BoardCategory["key"], string> = {
  homework: "Bài tập",
  video: "Video",
  participation: "Trong lớp",
  streak: "Chuyên cần",
  reading_theory: "Đọc",
  vocabulary_quiz: "Từ vựng",
};

function formatPoints(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded)
    ? rounded.toLocaleString()
    : rounded.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function ordinalEn(n: number): string {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`;
}

function StudentAvatar({ row, size = "h-10 w-10" }: { row: BoardRow; size?: string }) {
  return (
    <Avatar className={cn(size, "shrink-0 border border-hec-line bg-hec-sunken")}>
      <AvatarImage src={getAvatarUrl(row.avatarUrl) || undefined} alt="" />
      <AvatarFallback className="bg-hec-sunken text-hec-small font-semibold text-hec-ink">
        {row.initial}
      </AvatarFallback>
    </Avatar>
  );
}

export interface AureliaReportLeaderboardViewProps {
  className: string;
  board: ServerBoard | null | undefined;
  activeCategory: BoardCategory["key"] | null;
  onCategoryChange: (key: BoardCategory["key"] | null) => void;
  currentStudentId?: string;
  monitorStudentId?: string | null;
  /** Vietnamese first (public /r/:token and family logins). */
  viFirst?: boolean;
  /** Optional period picker slot rendered in the card header. */
  periodControl?: ReactNode;
  isLoading?: boolean;
  error?: Error | null;
  isFetching?: boolean;
  onRetry?: () => void;
  /** Optional tap handler (signed-in pages open StudentAnalyticsModal; omitted on public /r/:token). */
  onSelectStudent?: (studentId: string) => void;
}

export function AureliaReportLeaderboardView({
  className,
  board,
  activeCategory,
  onCategoryChange,
  currentStudentId,
  monitorStudentId,
  viFirst = true,
  periodControl,
  isLoading = false,
  error = null,
  isFetching = false,
  onRetry,
  onSelectStudent,
}: AureliaReportLeaderboardViewProps) {
  const rows = useBoardRows(board, activeCategory, {
    monitorStudentId,
    currentStudentId,
  });

  const perLesson = isPerLesson(board);
  const unitEn = perLesson ? "pts / lesson" : "pts";
  const unitVi = perLesson ? "điểm / buổi" : "điểm";

  const selfIndex = useMemo(
    () => rows.findIndex((r) => (currentStudentId ? r.studentId === currentStudentId : !!r.isSelf)),
    [rows, currentStudentId],
  );
  const selfRow = selfIndex >= 0 ? rows[selfIndex] : null;
  const selfServerRow = useMemo(() => {
    if (!board?.rows) return null;
    return (
      (currentStudentId ? board.rows.find((r) => r.student_id === currentStudentId) : null) ??
      board.rows.find((r) => r.is_self) ??
      null
    );
  }, [board, currentStudentId]);

  const aheadRow = useMemo(() => {
    if (!selfRow || selfIndex <= 0) return null;
    for (let i = selfIndex - 1; i >= 0; i -= 1) {
      if (rows[i].rank > 0 && rows[i].rank < selfRow.rank) return rows[i];
    }
    return null;
  }, [rows, selfRow, selfIndex]);

  const gapToAhead =
    selfRow && aheadRow
      ? Math.max(0, Math.round((aheadRow.points - selfRow.points) * 10) / 10)
      : 0;

  const rankedRows = useMemo(() => rows.filter((r) => r.rank > 0), [rows]);
  const top3 = useMemo(() => rankedRows.slice(0, 3), [rankedRows]);
  const top3Ids = useMemo(() => new Set(top3.map((r) => r.studentId)), [top3]);
  const restRows = useMemo(() => rows.filter((r) => !top3Ids.has(r.studentId)), [rows, top3Ids]);
  const maxPoints = useMemo(() => Math.max(1, ...rows.map((r) => r.points)), [rows]);
  const totalPoints = useMemo(
    () => Math.round(rows.reduce((sum, r) => sum + r.points, 0) * 10) / 10,
    [rows],
  );

  const tabItems = useMemo<UnderlineTabItem[]>(() => {
    const overall: UnderlineTabItem = {
      value: "all",
      label: viFirst ? (
        <span>
          <span lang="vi">Tổng hợp</span>
          <span className="ml-1.5 text-hec-caption font-normal text-hec-ink-soft">Overall</span>
        </span>
      ) : (
        "Overall"
      ),
    };
    const cats: UnderlineTabItem[] = BOARD_CATEGORIES.map((c) => ({
      value: c.key,
      label:
        viFirst && CATEGORY_VI[c.key] !== c.label ? (
          <span>
            <span lang="vi">{CATEGORY_VI[c.key]}</span>
            <span className="ml-1.5 text-hec-caption font-normal text-hec-ink-soft">{c.label}</span>
          </span>
        ) : (
          c.label
        ),
    }));
    return [overall, ...cats];
  }, [viFirst]);

  const periodSubtitle = board?.period?.label
    ? perLesson
      ? viFirst
        ? `${board.period.label} · Điểm mỗi buổi · Points per lesson`
        : `${board.period.label} · Points per lesson`
      : board.period.label
    : null;

  const interactive = typeof onSelectStudent === "function";

  return (
    <Surface tone="plain" padding="none" className="overflow-hidden">
      {/* Header: class name in Newsreader display serif, period picker beside it */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hec-line px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-hec-md border border-hec-brass/40 bg-hec-raised text-hec-brass"
          >
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0 space-y-1">
            <h3 className={cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink")}>
              {className || "Leaderboard"}
            </h3>
            {periodSubtitle ? (
              <p className="text-hec-caption text-hec-ink-soft">{periodSubtitle}</p>
            ) : null}
          </div>
        </div>
        {periodControl ? <div className="min-w-0 shrink-0">{periodControl}</div> : null}
      </div>

      {/* Category tabs: Aurelia UnderlineTabs (200 ms brass underline, no pills, no framer-motion) */}
      <div className="px-4 pt-1 sm:px-6">
        <UnderlineTabs
          label={viFirst ? "Danh mục điểm · Point categories" : "Point categories"}
          items={tabItems}
          value={activeCategory ?? "all"}
          onValueChange={(v) => onCategoryChange(v === "all" ? null : (v as BoardCategory["key"]))}
          listClassName="min-h-11 gap-x-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        />
      </div>

      {/* Four real states: loading, error, empty, ready */}
      {isLoading ? (
        <div className="px-4 py-6 sm:px-6">
          <SkeletonRows
            rows={5}
            avatar
            label={viFirst ? "Đang tính điểm · Counting up the points" : "Counting up the points"}
          />
        </div>
      ) : error ? (
        <div className="px-4 py-6 sm:px-6">
          {error instanceof NoTermError ? (
            <EmptyState
              kind="none"
              compact
              title={
                viFirst ? (
                  <ParentBi vi="Chưa có học kỳ cho thời gian này." en="No term has been set for that date yet." />
                ) : (
                  "No term has been set for that date yet."
                )
              }
            />
          ) : error instanceof BeforeJoinedError ? (
            <EmptyState
              kind="none"
              compact
              title={
                viFirst ? (
                  <ParentBi
                    vi="Bảng này thuộc thời gian trước khi con vào lớp."
                    en="This board is from before your child joined the class."
                  />
                ) : (
                  "This board is from before you joined the class."
                )
              }
            />
          ) : (
            <ErrorState
              title={
                viFirst ? (
                  <ParentBi vi="Chưa tải được bảng xếp hạng" en="This board could not be loaded" />
                ) : (
                  "This board could not be loaded"
                )
              }
              body={
                viFirst ? (
                  <ParentBi
                    vi="Vui lòng kiểm tra mạng và thử lại."
                    en="Check the internet connection and try again."
                    enClassName="text-hec-caption"
                  />
                ) : (
                  "Check the internet connection and try again."
                )
              }
              onRetry={onRetry}
              retrying={isFetching}
              retryLabel={viFirst ? "Thử lại · Try again" : "Try again"}
              retryingLabel={viFirst ? "Đang thử… · Trying…" : "Trying…"}
            />
          )}
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 py-6 sm:px-6">
          <EmptyState
            kind="none"
            compact
            title={
              viFirst ? (
                <ParentBi vi="Chưa có điểm trong kỳ này." en="No points in this period yet." />
              ) : (
                "No points in this period yet."
              )
            }
            body={
              viFirst ? (
                <ParentBi
                  vi="Điểm thầy cô thưởng trong kỳ này sẽ hiện tại đây."
                  en="Points awarded in this period will appear here."
                  enClassName="text-hec-caption"
                />
              ) : (
                "Points awarded in this period will appear here."
              )
            }
          />
        </div>
      ) : (
        <div>
          {/* Child's own standing: warm, calm editorial summary at the top */}
          {selfRow ? (
            <div className="border-b border-hec-line bg-hec-raised px-4 py-4 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <StudentAvatar row={selfRow} size="h-12 w-12" />
                  <div className="min-w-0 space-y-1">
                    <p className={EYEBROW}>
                      {viFirst ? (
                        <span lang="vi" className="normal-case tracking-normal font-medium text-hec-ink-soft">
                          Vị trí của con · <span lang="en">Your child&apos;s standing</span>
                        </span>
                      ) : (
                        "Your standing"
                      )}
                    </p>
                    <p className={cn(NAME, "text-hec-body font-semibold text-hec-ink")}>
                      {selfRow.name}
                    </p>
                    <div className="text-hec-small text-hec-ink-soft">
                      {selfRow.rank <= 0 ? (
                        viFirst ? (
                          <ParentBi
                            vi="Chưa có điểm trong kỳ này"
                            en="No points in this period yet"
                            enClassName="text-hec-caption"
                          />
                        ) : (
                          "No points in this period yet"
                        )
                      ) : aheadRow && gapToAhead > 0 ? (
                        viFirst ? (
                          <ParentBi
                            vi={`Cần thêm ${formatPoints(gapToAhead)} ${unitVi} để lên hạng #${aheadRow.rank}`}
                            en={`${formatPoints(gapToAhead)} more ${unitEn} to reach #${aheadRow.rank}`}
                            enClassName="text-hec-caption"
                          />
                        ) : (
                          `${formatPoints(gapToAhead)} more ${unitEn} to reach #${aheadRow.rank}`
                        )
                      ) : selfRow.rank === 1 && selfRow.tied ? (
                        viFirst ? (
                          <ParentBi vi="Đang đồng hạng nhất" en="Tied for 1st in class" enClassName="text-hec-caption" />
                        ) : (
                          "Tied for 1st in class"
                        )
                      ) : selfRow.rank === 1 ? (
                        viFirst ? (
                          <ParentBi vi="Đang dẫn đầu lớp" en="Leading the class" enClassName="text-hec-caption" />
                        ) : (
                          "Leading the class"
                        )
                      ) : (
                        viFirst ? (
                          <ParentBi
                            vi={`Hạng #${selfRow.rank} trên ${rows.length} học sinh`}
                            en={`Rank #${selfRow.rank} of ${rows.length}`}
                            enClassName="text-hec-caption"
                          />
                        ) : (
                          `Rank #${selfRow.rank} of ${rows.length}`
                        )
                      )}
                    </div>
                    {selfServerRow?.centre && selfServerRow.centre.rank <= SCHOOL_TOP ? (
                      <div className="text-hec-caption text-hec-brass">
                        {viFirst ? (
                          <ParentBi
                            vi={`Top 10 toàn trường: hạng #${selfServerRow.centre.rank}/${selfServerRow.centre.of}`}
                            en={`${ordinalEn(selfServerRow.centre.rank)} of ${selfServerRow.centre.of} across the school`}
                            enClassName="text-hec-caption"
                          />
                        ) : (
                          `${ordinalEn(selfServerRow.centre.rank)} of ${selfServerRow.centre.of} across the school`
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Key figures: SANS tabular-nums (never serif for compared numbers) */}
                <dl className="flex shrink-0 items-baseline gap-6 border-t border-hec-line pt-3 sm:border-t-0 sm:pt-0">
                  <div>
                    <dt className="text-hec-caption text-hec-ink-soft">
                      {viFirst ? "Hạng · Rank" : "Rank"}
                    </dt>
                    <dd className="text-hec-figure font-semibold tabular-nums text-hec-ink">
                      {selfRow.rank > 0 ? `#${selfRow.rank}` : "–"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-hec-caption text-hec-ink-soft">
                      {viFirst ? "Điểm · Points" : "Points"}
                    </dt>
                    <dd className="flex items-baseline gap-1.5">
                      <span className="text-hec-figure font-semibold tabular-nums text-hec-ink">
                        {formatPoints(selfRow.points)}
                      </span>
                      <span className="text-hec-caption text-hec-ink-soft">
                        {viFirst ? unitVi : unitEn}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : null}

          {/* Top 3 Honours: dignified Ivory editorial podium */}
          {top3.length > 0 ? (
            <div className="border-b border-hec-line px-4 py-5 sm:px-6">
              <p className="mb-3 text-hec-caption font-medium text-hec-ink-soft">
                {viFirst ? (
                  <span>
                    <span lang="vi">Ba bạn dẫn đầu</span> · Top three
                  </span>
                ) : (
                  "Top three"
                )}
              </p>
              <ol
                aria-label={viFirst ? "Ba bạn dẫn đầu · Top three" : "Top three"}
                className="grid grid-cols-1 gap-3 sm:grid-cols-3"
              >
                {top3.map((row) => {
                  const isFirst = row.rank === 1;
                  const isSelf = currentStudentId ? currentStudentId === row.studentId : !!row.isSelf;
                  const rankText = row.tied
                    ? viFirst
                      ? `Đồng hạng #${row.rank}`
                      : `Tied #${row.rank}`
                    : viFirst
                      ? `Hạng ${row.rank}`
                      : ordinalEn(row.rank);

                  const cardInner = (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge tone={isFirst ? "brass" : "neutral"} icon={isFirst ? Award : null}>
                          {rankText}
                        </StatusBadge>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isSelf ? (
                            <StatusBadge tone="success" icon={UserCheck}>
                              {viFirst ? "Con" : "You"}
                            </StatusBadge>
                          ) : null}
                          {row.isMonitor ? (
                            <StatusBadge tone="brass" icon={Star}>
                              {viFirst ? "Lớp trưởng" : "Monitor"}
                            </StatusBadge>
                          ) : null}
                          {row.isNew ? (
                            <StatusBadge tone="neutral" icon={null}>
                              {viFirst ? "Mới" : "New"}
                            </StatusBadge>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-auto space-y-3 pt-3">
                        <div className="flex min-h-[3rem] items-center gap-3">
                          <StudentAvatar row={row} size={isFirst ? "h-12 w-12" : "h-10 w-10"} />
                          <p className={cn(NAME, "flex-1 text-hec-body font-semibold text-hec-ink")}>
                            {row.name}
                          </p>
                        </div>

                        <div className="flex items-baseline justify-between gap-2 border-t border-hec-line pt-2.5">
                          <span className="text-hec-caption text-hec-ink-soft">
                            {viFirst ? "Điểm" : "Points"}
                          </span>
                          <span className="flex items-baseline gap-1 whitespace-nowrap">
                            <span className="text-hec-h1 font-semibold tabular-nums text-hec-ink">
                              {formatPoints(row.points)}
                            </span>
                            <span className="text-hec-caption text-hec-ink-soft">
                              {viFirst ? unitVi : unitEn}
                            </span>
                          </span>
                        </div>
                      </div>
                    </>
                  );

                  const cardClass = cn(
                    "flex h-full flex-col justify-between rounded-hec-md border p-4 text-left transition-colors duration-hec-hover",
                    isFirst
                      ? "border-hec-brass/50 bg-hec-raised"
                      : isSelf
                        ? "border-hec-line-strong bg-hec-sunken/70"
                        : "border-hec-line bg-hec-paper",
                  );

                  return (
                    <li key={row.studentId} className="min-w-0">
                      {interactive ? (
                        <button
                          type="button"
                          onClick={() => onSelectStudent?.(row.studentId)}
                          className={cn(cardClass, "w-full cursor-pointer hover:bg-hec-sunken", FOCUS)}
                        >
                          {cardInner}
                        </button>
                      ) : (
                        <div className={cardClass}>{cardInner}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {/* Remaining students (or all unranked students): clean hairline-divided list */}
          {restRows.length > 0 ? (
            <div>
              {top3.length === 0 ? (
                <p className="border-b border-hec-line px-4 py-2.5 text-hec-caption text-hec-ink-soft sm:px-6">
                  {viFirst ? (
                    <span>
                      <span lang="vi">Chưa có điểm trong kỳ này</span> · No points yet ({restRows.length})
                    </span>
                  ) : (
                    `No points yet (${restRows.length})`
                  )}
                </p>
              ) : null}
              <ol
                aria-label={viFirst ? "Danh sách lớp · Class standings" : "Class standings"}
                className="divide-y divide-hec-line"
              >
                {restRows.map((row) => {
                  const isSelf = currentStudentId ? currentStudentId === row.studentId : !!row.isSelf;
                  const pct = row.points > 0 ? Math.max(4, Math.round((row.points / maxPoints) * 100)) : 0;
                  const rankLabel =
                    row.rank > 0 ? (row.tied ? `=${row.rank}` : `#${row.rank}`) : "–";

                  const rowInner = (
                    <>
                      <span className="w-9 shrink-0 text-hec-small font-semibold tabular-nums text-hec-ink-soft">
                        {rankLabel}
                      </span>
                      <StudentAvatar row={row} size="h-9 w-9" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>
                            {row.name}
                          </span>
                          {isSelf ? (
                            <StatusBadge tone="success" icon={UserCheck}>
                              {viFirst ? "Con" : "You"}
                            </StatusBadge>
                          ) : null}
                          {row.isMonitor ? (
                            <StatusBadge tone="brass" icon={Star}>
                              {viFirst ? "Lớp trưởng" : "Monitor"}
                            </StatusBadge>
                          ) : null}
                          {row.isNew ? (
                            <StatusBadge tone="neutral" icon={null}>
                              {viFirst ? "Mới" : "New"}
                            </StatusBadge>
                          ) : null}
                        </div>
                        <div
                          aria-hidden="true"
                          className="h-1.5 w-full overflow-hidden rounded-full bg-hec-chart-track"
                        >
                          <div
                            className={cn(
                              "h-full rounded-full transition-[width] duration-hec-data ease-hec",
                              isSelf ? "bg-hec-brass-fill" : "bg-hec-chart-1",
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="block whitespace-nowrap text-hec-body font-semibold tabular-nums text-hec-ink">
                          {formatPoints(row.points)}
                        </span>
                        <span className="block whitespace-nowrap text-hec-caption text-hec-ink-soft">
                          {viFirst ? unitVi : unitEn}
                        </span>
                      </div>
                    </>
                  );

                  const rowClass = cn(
                    "flex min-h-hec-target w-full items-center gap-3 px-4 py-3 text-left sm:px-6",
                    isSelf && "bg-hec-sunken/70",
                  );

                  return (
                    <li key={row.studentId}>
                      {interactive ? (
                        <button
                          type="button"
                          onClick={() => onSelectStudent?.(row.studentId)}
                          className={cn(
                            rowClass,
                            "cursor-pointer transition-colors duration-hec-hover hover:bg-hec-sunken",
                            FOCUS,
                          )}
                        >
                          {rowInner}
                        </button>
                      ) : (
                        <div className={rowClass}>{rowInner}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}

          {/* Quiet editorial footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hec-line bg-hec-sunken/40 px-4 py-3 text-hec-caption text-hec-ink-soft sm:px-6">
            <span className="tabular-nums">
              {viFirst
                ? `${rows.length} học sinh · ${rows.length} students`
                : `${rows.length} students`}
            </span>
            {totalPoints > 0 && !perLesson ? (
              <span className="tabular-nums">
                {viFirst
                  ? `Tổng điểm cả lớp: ${formatPoints(totalPoints)} · Class total: ${formatPoints(totalPoints)}`
                  : `Class total: ${formatPoints(totalPoints)}`}
              </span>
            ) : null}
          </div>
        </div>
      )}
    </Surface>
  );
}

export interface AureliaReportLeaderboardProps {
  classId: string;
  className?: string;
  currentStudentId?: string;
  /** Public parent report link (/r/:token): reads via parent_link_leaderboard without sign-in. */
  parentLinkToken?: string;
  /** Class monitor from parent_link_classes when unauthenticated. */
  monitorStudentId?: string | null;
  /** Vietnamese first (public /r/:token and family logins). */
  viFirst?: boolean;
}

export function AureliaReportLeaderboard({
  classId,
  className = "",
  currentStudentId,
  parentLinkToken,
  monitorStudentId: providedMonitorId,
  viFirst = true,
}: AureliaReportLeaderboardProps) {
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
  const entries = useMemo(() => toBoardEntries(board), [board]);
  const month = (board?.period?.kind === "month" ? board.period.from : hanoiToday()).slice(0, 7);

  return (
    <>
      <AureliaReportLeaderboardView
        className={className}
        board={board}
        activeCategory={tab}
        onCategoryChange={setTab}
        currentStudentId={viewerStudentId}
        monitorStudentId={monitorStudentId}
        viFirst={viFirst}
        isLoading={isLoading}
        error={error instanceof Error ? error : error ? new Error(String(error)) : null}
        isFetching={isFetching}
        onRetry={() => {
          void refetch();
        }}
        periodControl={
          !data?.legacy ? (
            <PeriodPicker value={period} onChange={setPeriod} bilingual={viFirst || !!parentLinkToken} />
          ) : null
        }
        onSelectStudent={
          parentLinkToken
            ? undefined
            : (studentId) => {
                const entry = entries.find((e) => e.student_id === studentId);
                if (!entry) return;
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
              }
        }
      />

      {!parentLinkToken ? (
        <StudentAnalyticsModal
          open={!!analyticsStudent}
          onOpenChange={(open) => !open && setAnalyticsStudent(null)}
          student={analyticsStudent}
          classId={classId}
          selectedMonth={month}
          childView
        />
      ) : null}
    </>
  );
}
