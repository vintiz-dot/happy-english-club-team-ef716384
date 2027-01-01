/**
 * LessonReports - shared minimalistic daily class report viewer (rebuilt 21 Dec 2026) used by
 * BOTH the public parent link (/r/<token>) and the signed-in family/student page
 * (/student/lesson-reports), so parents always experience one coherent Learning Portrait flow:
 *
 *   1. Compact lesson header + one-click "Previous lessons" bottom drawer (every stored report
 *      reachable in one tap, with Load more pagination inside the drawer).
 *   2. #1 Priority Homework Card right at the top: active lesson homework + review quiz with live
 *      submission status, the child's most recent graded homework score, and a primary CTA that
 *      opens the homework straight inside the app (or runs 1-tap sign-in on /r/<token>).
 *   3. Parent-chosen content tabs using the existing Aurelia UnderlineTabs (Web Animations FLIP,
 *      zero framer-motion on initial load): Your child · Learned · Media · At home · All.
 *
 * Security & privacy unchanged: rows come from get_lesson_reports_for_student or
 * lesson_reports_by_parent_link (whitelist-cleaned, this child's part only). Pictures and clips
 * go through lesson-report-file.
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight, Award, BookOpen, Camera, ChevronDown, CircleAlert, CircleCheck, CircleDot, Clock,
  HelpCircle, History, Home, Lightbulb, Loader2, NotebookPen, Sparkles, Star, Target, Video,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { EmptyState, StatusBadge, Surface, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BiText } from "@/components/student/lessons/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { PageError } from "@/components/student/looking/PageError";
import { FadeImage, TILE_RATIO } from "@/components/student/looking/Media";
import { MediaLightbox } from "@/components/student/looking/Lightbox";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useAuth } from "@/hooks/useAuth";
import { reviewQuizTarget } from "@/lib/reviewQuizTarget";
import { ReportClips } from "@/components/student/ReportClips";
import { useReportClips } from "@/components/student/useReportClips";
import { useLessonReportPages } from "@/components/student/lessonReportPages";
import type { ReportClip } from "@/lib/reportClips";
import { useCopy } from "@/lib/copy/useCopy";
import { dayjs } from "@/lib/date";
import {
  attendanceLabel, hasLearned, metChip,
  type Bilingual, type LessonReportView,
} from "@/lib/lessonReportView";
import {
  formatHomeworkStatus, pickTopHomework,
  type HomeworkStatusInfo, type LastHomeworkScore, type MergedHomeworkItem,
} from "@/lib/parentReportFlow";
import { BUTTON_SECONDARY, LABEL } from "@/components/student/nova/ivory";
import { shortDate } from "@/components/student/homework/homeworkLook";
import { fillPages, studentPagesCopy as P } from "@/lib/copy/studentPages";

const NO_CLIPS: ReportClip[] = [];

/** Who reads the page: the child's own login ("child") or a family / anyone else ("family", the default). */
export type ReportAudience = "child" | "family";

/** A due date as the homework list prints it ("Tue 1 Dec"); anything that is not a date stays as it came. */
function dueText(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value) && dayjs(value).isValid() ? shortDate(value) : value;
}

const ParentLinkToken = createContext<string | null>(null);
const LinkSignIn = createContext<((next: string) => void) | null>(null);

async function fetchReportFile(kind: "photo" | "work", id: string, studentId: string, linkToken: string | null): Promise<Blob> {
  const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const { data: { session } } = linkToken ? { data: { session: null } } : await supabase.auth.getSession();
  const res = await fetch(`${getSupabaseBaseUrl()}/functions/v1/lesson-report-file`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publicKey,
      Authorization: `Bearer ${linkToken ? publicKey : session?.access_token ?? ""}`,
    },
    body: JSON.stringify(linkToken ? { kind, id, token: linkToken } : { kind, id, student_id: studentId }),
  });
  if (!res.ok) throw new Error(`file ${res.status}`);
  return await res.blob();
}

/** Bilingual text: Vietnamese first when `viFirst` is true (family viewers), otherwise English first. */
function Bi({
  text,
  className,
  viClassName,
  viFirst = false,
}: {
  text: Bilingual | null;
  className?: string;
  viClassName?: string;
  viFirst?: boolean;
}) {
  if (!text) return null;
  if (viFirst && text.vi) {
    return (
      <span className="block min-w-0">
        <span lang="vi" className={cn("block break-words", className)}>{text.vi}</span>
        <span className={cn("block break-words text-hec-ink-soft", viClassName ?? "text-hec-small")}>{text.en}</span>
      </span>
    );
  }
  return (
    <span className="block min-w-0">
      <span className={cn("block break-words", className)}>{text.en}</span>
      {text.vi && <span lang="vi" className={cn("block break-words text-hec-ink-soft", viClassName ?? "text-hec-small")}>{text.vi}</span>}
    </span>
  );
}

function SectionTitle({ icon: Icon, en, vi, viFirst = false }: { icon: typeof BookOpen; en: string; vi: string; viFirst?: boolean }) {
  return (
    <h3 className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
      <span className="min-w-0">
        {viFirst ? (
          <>
            <span lang="vi" className="block text-hec-small font-medium text-hec-ink">{vi}</span>
            <span className={cn(LABEL, "block")}>{en}</span>
          </>
        ) : (
          <>
            <span className={cn(LABEL, "block")}>{en}</span>
            <span lang="vi" className="block text-hec-caption text-hec-ink-faint">{vi}</span>
          </>
        )}
      </span>
    </h3>
  );
}

/** Lazy-loaded report image fetched via lesson-report-file. */
function ReportPicture({ kind, id, studentId, alt, ratio, onOpenBig }: {
  kind: "photo" | "work"; id: string; studentId: string; alt: string; ratio: string;
  onOpenBig: (url: string) => void;
}) {
  const { en } = useCopy();
  const linkToken = useContext(ParentLinkToken);
  const [visible, setVisible] = useState(false);
  const { data: url, isError } = useQuery({
    queryKey: ["lesson-report-file", kind, id, studentId, linkToken],
    enabled: visible,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async () => URL.createObjectURL(await fetchReportFile(kind, id, studentId, linkToken)),
  });
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);
  return (
    <div ref={boxRef} className={cn("relative w-full overflow-hidden rounded-hec-md border border-hec-line bg-hec-sunken", ratio)}>
      {url ? (
        <button
          type="button"
          aria-haspopup="dialog"
          title={en("lk.openPicture")}
          onClick={() => onOpenBig(url)}
          className={cn("absolute inset-0 block h-full w-full", FOCUS, "focus-visible:outline-offset-[-2px]")}
        >
          <FadeImage src={url} alt={alt} missing={en("lk.pictureMissing")} />
        </button>
      ) : isError ? (
        <span className="absolute inset-0 flex items-center justify-center px-2 text-center text-hec-caption text-hec-ink-soft">
          <Camera className="mr-1 h-4 w-4" aria-hidden="true" />{en("lk.pictureMissing")}
        </span>
      ) : (
        <span className="hec-skeleton absolute inset-0 bg-hec-sunken" role="status"><span className="sr-only">{en("lk.loading")}</span></span>
      )}
    </div>
  );
}

function MetChip({ met, viFirst = false }: { met: LessonReportView["objectives"][number]["met"]; viFirst?: boolean }) {
  const chip = metChip(met);
  const tone = chip.tone === "good" ? "success" : chip.tone === "partly" ? "brass" : "neutral";
  return (
    <StatusBadge tone={tone} className="shrink-0">
      {viFirst && chip.label.vi ? (
        <>
          <span lang="vi">{chip.label.vi}</span> · {chip.label.en}
        </>
      ) : (
        <>
          {chip.label.en}{chip.label.vi ? <> · <span lang="vi">{chip.label.vi}</span></> : null}
        </>
      )}
    </StatusBadge>
  );
}

function AttendanceChip({
  attendance,
  viFirst = false,
}: {
  attendance: NonNullable<NonNullable<LessonReportView["child"]>["attendance"]>;
  viFirst?: boolean;
}) {
  const label = attendanceLabel(attendance);
  const tone = attendance === "Present" ? "success" : attendance === "Late" ? "warn" : attendance === "Absent" ? "danger" : "neutral";
  const icon = attendance === "Present" ? CircleCheck : attendance === "Late" ? Clock : attendance === "Absent" ? CircleAlert : CircleDot;
  return (
    <StatusBadge tone={tone} icon={icon}>
      {viFirst && label.vi ? (
        <>
          <span lang="vi">{label.vi}</span> · {label.en}
        </>
      ) : (
        <>
          {label.en}{label.vi ? <> · <span lang="vi">{label.vi}</span></> : null}
        </>
      )}
    </StatusBadge>
  );
}

/** Homework & review quiz CTA — single gate through reviewQuizTarget (preserves review-quiz-target.test.mjs). */
function ReviewQuizLink({
  homeworkId,
  viFirst = false,
  customLabel,
  quiet = false,
}: {
  homeworkId: string | null;
  viFirst?: boolean;
  customLabel?: React.ReactNode;
  quiet?: boolean;
}) {
  const linkToken = useContext(ParentLinkToken);
  const linkSignIn = useContext(LinkSignIn);
  const { user, role, loading } = useAuth();
  const target = loading && linkToken ? "wait" : reviewQuizTarget(linkToken, !!user, role);
  if (target === "wait") return null;
  if (target === "staff") {
    return (
      <p className="text-hec-small text-hec-ink-soft">
        {viFirst ? (
          <>
            <span lang="vi" className="block">Bài ôn tập: học sinh làm trong tài khoản của con. Thiết bị này đang đăng nhập bằng tài khoản giáo viên nên không mở được ở đây.</span>
            <span className="block text-hec-caption">Review quiz: the child does it in their own account. You are signed in as staff on this device, so it does not open here.</span>
          </>
        ) : (
          <>
            <span className="block">Review quiz: the child does it in their own account. You are signed in as staff on this device, so it does not open here.</span>
            <span lang="vi" className="block text-hec-caption">Bài ôn tập: học sinh làm trong tài khoản của con. Thiết bị này đang đăng nhập bằng tài khoản giáo viên nên không mở được ở đây.</span>
          </>
        )}
      </p>
    );
  }
  const label = customLabel ?? (viFirst ? <span><span lang="vi">Bài ôn tập</span> · Review quiz</span> : <span>Review quiz · <span lang="vi">Bài ôn tập</span></span>);
  const toneClass = quiet
    ? "border border-hec-line-strong bg-hec-sunken text-hec-ink hover:bg-hec-line/50"
    : "bg-hec-brass-fill text-hec-on-brass hover:bg-hec-brass-fill/90";
  const btnClass = cn(
    "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-hec-md px-4 py-2.5 text-hec-small font-semibold transition-transform active:scale-[0.99] sm:w-auto",
    toneClass,
    FOCUS,
  );
  if (target === "signin" && linkSignIn) {
    return (
      <button
        type="button"
        onClick={() => linkSignIn(homeworkId ? `/student/assignments?homework=${encodeURIComponent(homeworkId)}` : "/student/assignments")}
        className={btnClass}
      >
        {!customLabel ? <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
        {label}
        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
    );
  }
  if (target === "signin") {
    return (
      <Link to="/auth" className={cn(BUTTON_SECONDARY, "min-h-11 w-full justify-center gap-2 sm:w-auto")}>
        {!customLabel ? <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
        {label}
        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </Link>
    );
  }
  return (
    <Link
      to={homeworkId ? `/student/assignments?homework=${encodeURIComponent(homeworkId)}` : "/student/assignments"}
      className={btnClass}
    >
      {!customLabel ? <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
      {label}
      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

/** #1 Priority Homework Card: live status, last graded homework score, and primary CTA into the app. */
function PriorityHomeworkCard({
  items,
  reviewHomeworkId,
  lastScore,
  viFirst,
  hasPendingGuide,
}: {
  items: MergedHomeworkItem[];
  reviewHomeworkId: string | null;
  lastScore: LastHomeworkScore | null;
  viFirst: boolean;
  hasPendingGuide: boolean;
}) {
  const linkToken = useContext(ParentLinkToken);
  const { user, role, loading } = useAuth();
  const target = loading && linkToken ? "wait" : reviewQuizTarget(linkToken, !!user, role);

  if (!items.length && !lastScore) return null;

  // Compact last-score strip when the lesson itself has no homework attached.
  if (!items.length && lastScore) {
    return (
      <Surface tone="sunken" padding="sm" className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-hec-small text-hec-ink">
          <Award className="h-4 w-4 shrink-0 text-hec-brass" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {viFirst ? (
              <>
                <span lang="vi" className="font-medium">Điểm bài gần nhất:</span> {lastScore.title}
              </>
            ) : (
              <>
                <span className="font-medium">Last homework score:</span> {lastScore.title}
              </>
            )}
          </span>
        </div>
        <StatusBadge tone="brass" className="shrink-0 tabular-nums font-semibold">
          {lastScore.grade}
        </StatusBadge>
      </Surface>
    );
  }

  const primaryHwId = reviewHomeworkId ?? items.find((i) => i.homeworkId)?.homeworkId ?? null;
  const hasUrgent = items.some((i) => i.status === "overdue" || i.status === "pending");
  const isPureReviewQuiz =
    !!reviewHomeworkId && items.length === 1 && items[0].isReviewQuiz && items[0].homeworkId === reviewHomeworkId;

  const customLabel = isPureReviewQuiz
    ? undefined
    : target === "signin"
      ? (
        <span>
          {viFirst
            ? (hasUrgent ? "Vào ứng dụng để xem & làm bài" : "Xem chi tiết bài tập trong app")
            : (hasUrgent ? "Open app to do homework" : "View homework in app")}
        </span>
      )
      : (
        <span>
          {viFirst
            ? (hasUrgent ? "Mở bài tập trong ứng dụng" : "Xem bài đã nộp trong ứng dụng")
            : (hasUrgent ? "Open homework in app" : "View submission in app")}
        </span>
      );

  return (
    <Surface
      as="section"
      tone="raised"
      padding="md"
      aria-label={viFirst ? "Bài tập về nhà ưu tiên" : "Priority homework"}
      className="space-y-3.5 border-l-4 border-l-hec-brass-fill"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <NotebookPen className="h-4 w-4 shrink-0 text-hec-brass" aria-hidden="true" />
          <h3 className="text-hec-caption font-semibold text-hec-brass">
            {viFirst ? (
              <>
                <span lang="vi">Bài tập về nhà</span> · Homework
              </>
            ) : (
              <>
                Homework · <span lang="vi">Bài tập về nhà</span>
              </>
            )}
          </h3>
        </div>
        {lastScore ? (
          <StatusBadge tone="neutral" icon={Award} className="tabular-nums">
            {viFirst ? (
              <>
                <span lang="vi">Gần nhất:</span> {lastScore.grade}
              </>
            ) : (
              <>Last: {lastScore.grade}</>
            )}
          </StatusBadge>
        ) : null}
      </div>

      <ul className="divide-y divide-hec-line">
        {items.map((item, idx) => {
          const badge = formatHomeworkStatus(item.status, item.grade);
          return (
            <li key={item.homeworkId ?? `hw-${idx}`} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 space-y-0.5">
                <p className="break-words text-hec-body font-medium text-hec-ink">{item.title}</p>
                {item.dueDate ? (
                  <p className="text-hec-caption tabular-nums text-hec-ink-soft">
                    {viFirst ? `Hạn: ${dueText(item.dueDate)}` : fillPages(P["rep.due"].en, { date: dueText(item.dueDate) })}
                  </p>
                ) : null}
              </div>
              <StatusBadge tone={badge.tone} className="shrink-0 tabular-nums">
                {viFirst ? <span lang="vi">{badge.vi}</span> : badge.en}
              </StatusBadge>
            </li>
          );
        })}
      </ul>

      {lastScore ? (
        <p className="border-t border-hec-line pt-2.5 text-hec-caption text-hec-ink-soft">
          {viFirst ? (
            <>
              <span lang="vi">Bài gần nhất đã chấm:</span>{" "}
              <span className="font-medium text-hec-ink">{lastScore.title}</span>{" "}
              <span className="tabular-nums font-semibold text-hec-brass">({lastScore.grade})</span>
            </>
          ) : (
            <>
              Last graded: <span className="font-medium text-hec-ink">{lastScore.title}</span>{" "}
              <span className="tabular-nums font-semibold text-hec-brass">({lastScore.grade})</span>
            </>
          )}
        </p>
      ) : null}

      <ReviewQuizLink
        homeworkId={primaryHwId}
        viFirst={viFirst}
        customLabel={customLabel}
        quiet={hasPendingGuide && !isPureReviewQuiz}
      />
    </Surface>
  );
}

export function ChildSection({ v, studentId, onOpenBig, audience }: {
  v: LessonReportView; studentId: string; onOpenBig: (url: string, alt: string) => void; audience: ReportAudience;
}) {
  const c = v.child;
  const kid = audience === "child";
  const viFirst = audience === "family";
  const childToday = kid ? P["rep.child.today"] : { en: "Your child today", vi: "Con hôm nay" };
  const workAlt = kid ? P["rep.child.work"].en : "Your child's work";

  if (!c) {
    return (
      <p className="py-4 text-hec-small text-hec-ink-soft">
        {viFirst
          ? "Chưa có ghi chú riêng cho con trong buổi học này."
          : "No individual note was added for this lesson."}
      </p>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {c.attendance ? <AttendanceChip attendance={c.attendance} viFirst={viFirst} /> : null}
        {c.points !== null && c.points !== 0 ? (
          <StatusBadge tone="brass" icon={Star} className="tabular-nums">
            {viFirst ? (
              <>
                {c.points > 0 ? `+${c.points}` : c.points} <span lang="vi">điểm</span> · points
              </>
            ) : (
              <>
                {c.points > 0 ? `+${c.points}` : c.points} points · <span lang="vi">điểm</span>
              </>
            )}
          </StatusBadge>
        ) : null}
      </div>

      {c.highlight ? (
        <blockquote className="hang-quote border-l-2 border-hec-brass-fill pl-4 py-0.5">
          <Bi text={c.highlight} viFirst={viFirst} className="font-display text-hec-h3 font-medium leading-snug text-hec-ink" />
        </blockquote>
      ) : (
        <SectionTitle icon={Star} en={childToday.en} vi={childToday.vi} viFirst={viFirst} />
      )}

      {c.progress && (
        <div className="border-t border-hec-line pt-3.5 space-y-1">
          <p className={LABEL}>
            {viFirst ? (
              <>
                <span lang="vi" className="normal-case">Tiến bộ</span> · Moving forward
              </>
            ) : (
              <>
                Moving forward · <span lang="vi" className="normal-case">Tiến bộ</span>
              </>
            )}
          </p>
          <Bi text={c.progress} viFirst={viFirst} className="text-hec-body text-hec-ink" />
        </div>
      )}

      {c.workIds.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {c.workIds.map((id) => (
            <li key={id} className="min-w-0">
              <ReportPicture
                kind="work" id={id} studentId={studentId} ratio="aspect-square" alt={workAlt}
                onOpenBig={(url) => onOpenBig(url, workAlt)}
              />
            </li>
          ))}
        </ul>
      )}

      {c.teacherComment && (
        <div className="border-t border-hec-line pt-3.5 space-y-1">
          <p className={LABEL}>
            {viFirst ? (
              <>
                <span lang="vi" className="normal-case">Lời cô/thầy</span> · From the teacher
              </>
            ) : (
              <>
                From the teacher · <span lang="vi" className="normal-case">Lời cô/thầy</span>
              </>
            )}
          </p>
          <Bi text={c.teacherComment} viFirst={viFirst} className="text-hec-body text-hec-ink" />
        </div>
      )}

      {c.focusNext && (
        <div className="border-t border-hec-line pt-3.5 space-y-1">
          <p className={LABEL}>
            {viFirst ? (
              <>
                <span lang="vi" className="normal-case">Cần chú ý</span> · Next focus
              </>
            ) : (
              <>
                Next focus · <span lang="vi" className="normal-case">Cần chú ý</span>
              </>
            )}
          </p>
          <Bi text={c.focusNext} viFirst={viFirst} className="text-hec-small text-hec-ink" />
        </div>
      )}

      {c.home && (
        <div className="border-t border-hec-line pt-3.5 space-y-1">
          <p className={LABEL}>
            {viFirst ? (
              <>
                <span lang="vi" className="normal-case">Ở nhà</span> · At home
              </>
            ) : (
              <>
                At home · <span lang="vi" className="normal-case">Ở nhà</span>
              </>
            )}
          </p>
          <Bi text={c.home} viFirst={viFirst} className="text-hec-small text-hec-ink" />
        </div>
      )}
    </section>
  );
}

function LearnedSection({ v, viFirst }: { v: LessonReportView; viFirst: boolean }) {
  const any = v.summary || v.objectives.length > 0 || hasLearned(v) || v.classFocus.length > 0;
  if (!any) {
    return (
      <p className="py-4 text-hec-small text-hec-ink-soft">
        {viFirst ? "Chưa có nội dung bài học chi tiết cho buổi này." : "No detailed lesson notes for this session."}
      </p>
    );
  }
  return (
    <section className="space-y-5">
      {v.summary && (
        <Bi text={v.summary} viFirst={viFirst} className="text-hec-body text-hec-ink" viClassName="text-hec-small" />
      )}
      {v.objectives.length > 0 && (
        <div className="space-y-2.5 border-t border-hec-line pt-4">
          <SectionTitle icon={Target} en="Today's goals" vi="Mục tiêu hôm nay" viFirst={viFirst} />
          <ul className="divide-y divide-hec-line">
            {v.objectives.map((o, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-2">
                <Bi text={o.text} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" />
                <MetChip met={o.met} viFirst={viFirst} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {hasLearned(v) && (
        <div className="space-y-4 border-t border-hec-line pt-4">
          <SectionTitle icon={BookOpen} en="What we learned" vi="Chúng con đã học" viFirst={viFirst} />
          {v.taught.length > 0 && (
            <ul className="space-y-2">
              {v.taught.map((t, i) => (
                <li key={i} className="text-hec-small text-hec-ink">
                  <span className="font-medium">{t.topic}</span>
                  {t.detail && <Bi text={t.detail} viFirst={viFirst} className="text-hec-small text-hec-ink-soft" viClassName="text-hec-caption" />}
                </li>
              ))}
            </ul>
          )}
          {v.words.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {v.words.map((w, i) => (
                <li key={i} className="rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-1.5" title={w.example ?? undefined}>
                  {viFirst && w.vi ? (
                    <>
                      <span lang="vi" className="block text-hec-small font-medium text-hec-ink">{w.vi}</span>
                      <span className="block text-hec-caption text-hec-ink-soft">{w.en}</span>
                    </>
                  ) : (
                    <>
                      <span className="block text-hec-small font-medium text-hec-ink">{w.en}</span>
                      {w.vi && <span lang="vi" className="block text-hec-caption text-hec-ink-soft">{w.vi}</span>}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {v.structures.length > 0 && (
            <ul className="space-y-2">
              {v.structures.map((s, i) => (
                <li key={i} className="border-l-2 border-hec-line pl-3">
                  <span className="block text-hec-small font-medium text-hec-ink">{s.pattern}</span>
                  {s.example && <span className="block text-hec-small italic text-hec-ink-soft">“{s.example}”</span>}
                </li>
              ))}
            </ul>
          )}
          {v.activities.length > 0 && (
            <ul className="space-y-2">
              {v.activities.map((a, i) => (
                <li key={i} className="text-hec-small text-hec-ink">
                  <span className="font-medium">{a.name}</span>
                  {a.description && <Bi text={a.description} viFirst={viFirst} className="text-hec-small text-hec-ink-soft" viClassName="text-hec-caption" />}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {v.classFocus.length > 0 && (
        <div className="space-y-2.5 border-t border-hec-line pt-4">
          <SectionTitle icon={Sparkles} en="What the class is working on" vi="Cả lớp đang luyện" viFirst={viFirst} />
          <ul className="list-disc space-y-1 pl-5">
            {v.classFocus.map((f, i) => <li key={i}><Bi text={f} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" /></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

function MediaSection({ v, studentId, clips, onOpenBig, viFirst }: {
  v: LessonReportView; studentId: string; clips: ReportClip[]; onOpenBig: (url: string, alt: string) => void; viFirst: boolean;
}) {
  const linkToken = useContext(ParentLinkToken);
  if (!v.photos.length && !clips.length) {
    return (
      <p className="py-4 text-hec-small text-hec-ink-soft">
        {viFirst ? "Buổi học này chưa có ảnh hoặc video." : "No photos or video clips for this lesson."}
      </p>
    );
  }
  return (
    <section className="space-y-5">
      {clips.length > 0 && (
        <div className="space-y-3">
          <SectionTitle icon={Video} en="Moments from class" vi="Khoảnh khắc trong lớp" viFirst={viFirst} />
          <ReportClips clips={clips} studentId={studentId} linkToken={linkToken} viFirst={viFirst} />
        </div>
      )}
      {v.photos.length > 0 && (
        <div className="space-y-3">
          <SectionTitle icon={Camera} en="Photos from class" vi="Hình ảnh buổi học" viFirst={viFirst} />
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {v.photos.map((p) => (
              <li key={p.id} className="min-w-0 space-y-1">
                <ReportPicture
                  kind="photo" id={p.id} studentId={studentId} ratio={TILE_RATIO}
                  alt={p.caption?.en ?? "Class photo"}
                  onOpenBig={(url) => onOpenBig(url, p.caption?.en ?? "Class photo")}
                />
                {p.caption && <Bi text={p.caption} viFirst={viFirst} className="text-hec-caption text-hec-ink" viClassName="text-hec-caption" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function HomeSection({ v, audience, viFirst }: { v: LessonReportView; audience: ReportAudience; viFirst: boolean }) {
  const kid = audience === "child";
  const tipsTitle = kid ? P["rep.child.tryAtHome"] : { en: "Tips for home", vi: "Gợi ý ở nhà" };
  const askTitle = kid ? P["rep.child.familyAsks"] : { en: "Ask your child", vi: "Hỏi con" };
  const any = v.tips.length > 0 || v.askYourChild.length > 0 || !!v.nextLesson;
  if (!any) {
    return (
      <p className="py-4 text-hec-small text-hec-ink-soft">
        {viFirst ? "Chưa có gợi ý thêm cho buổi học này." : "No extra home tips for this lesson."}
      </p>
    );
  }
  return (
    <section className="space-y-5">
      {v.askYourChild.length > 0 && (
        <div className="space-y-3">
          <SectionTitle icon={HelpCircle} en={askTitle.en} vi={askTitle.vi} viFirst={viFirst} />
          <ul className="space-y-2">
            {v.askYourChild.map((t, i) => (
              <li key={i} className="border-l-2 border-hec-brass-fill pl-3">
                <Bi text={t} viFirst={viFirst} className="text-hec-small font-medium text-hec-ink" viClassName="text-hec-caption" />
              </li>
            ))}
          </ul>
        </div>
      )}
      {v.tips.length > 0 && (
        <div className="space-y-3 border-t border-hec-line pt-4">
          <SectionTitle icon={Home} en={tipsTitle.en} vi={tipsTitle.vi} viFirst={viFirst} />
          <ul className="list-disc space-y-1 pl-5">
            {v.tips.map((t, i) => <li key={i}><Bi text={t} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" /></li>)}
          </ul>
        </div>
      )}
      {v.nextLesson && (
        <div className="space-y-2 border-t border-hec-line pt-4">
          <SectionTitle icon={ArrowRight} en="Next lesson" vi="Buổi học tới" viFirst={viFirst} />
          <Bi text={v.nextLesson} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" />
        </div>
      )}
    </section>
  );
}

/** Loading skeleton shaped like the active report view. */
export function ReportsSkeleton({ label }: { label?: string }) {
  const { en } = useCopy();
  return (
    <div role="status" aria-live="polite" className="min-w-0 space-y-4">
      <span className="sr-only">{label ?? en("lk.loading")}</span>
      <div aria-hidden="true" className="space-y-4">
        <div className="space-y-2">
          <span className="hec-skeleton block h-3 w-44 rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-7 w-3/4 rounded-hec-sm bg-hec-sunken" />
        </div>
        <div className="space-y-2 rounded-hec-md border border-hec-line bg-hec-raised p-4">
          <span className="hec-skeleton block h-3 w-28 rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-5 w-4/5 rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-11 w-full rounded-hec-md bg-hec-sunken" />
        </div>
        <div className="flex gap-4 border-b border-hec-line pb-2">
          <span className="hec-skeleton block h-4 w-20 rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-4 w-16 rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-4 w-16 rounded-hec-sm bg-hec-sunken" />
        </div>
        <div className="space-y-2">
          <span className="hec-skeleton block h-4 w-full rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-4 w-5/6 rounded-hec-sm bg-hec-sunken" />
        </div>
      </div>
    </div>
  );
}

/**
 * One report drawn: the homework card, then its tabs. Shared by LessonReports and the student's page of one lesson
 * (StudentLessonDetail), which draw the lesson's day, class and title themselves.
 */
export function LessonReportBody({ active, clips, studentId, audience, homeworkStatuses, lastHomeworkScore = null, hasPendingGuide = false }: {
  active: LessonReportView;
  clips: ReportClip[];
  studentId: string;
  audience: ReportAudience;
  homeworkStatuses?: Record<string, HomeworkStatusInfo>;
  lastHomeworkScore?: LastHomeworkScore | null;
  hasPendingGuide?: boolean;
}) {
  const { en } = useCopy();
  const [activeTab, setActiveTab] = useState<string>("child");
  const [big, setBig] = useState<{ url: string; alt: string } | null>(null);
  const viFirst = audience === "family";
  const mediaCount = active.photos.length + clips.length;
  const hwItems = pickTopHomework(
    { homework: active.homework, reviewHomeworkId: active.reviewHomeworkId },
    homeworkStatuses,
  );

  const tabItems = [
    { value: "child", label: viFirst ? <span lang="vi">Con hôm nay</span> : audience === "child" ? "You" : "Your child" },
    { value: "learned", label: viFirst ? <span lang="vi">Đã học</span> : "Learned" },
    {
      value: "media",
      label: viFirst ? <span lang="vi">Ảnh &amp; Video</span> : "Media",
      count: mediaCount > 0 ? mediaCount : undefined,
      countSuffix: viFirst ? "ảnh và video" : "items",
    },
    { value: "home", label: viFirst ? <span lang="vi">Ở nhà</span> : "At home" },
    { value: "all", label: viFirst ? <span lang="vi">Tất cả</span> : "All" },
  ];

  return (
    <>
      {/* 2. #1 Priority Homework Card + Last Homework Score */}
      <PriorityHomeworkCard
        items={hwItems}
        reviewHomeworkId={active.reviewHomeworkId}
        lastScore={lastHomeworkScore}
        viFirst={viFirst}
        hasPendingGuide={hasPendingGuide}
      />

      {/* 3. Parent chooses what to see (existing Aurelia UnderlineTabs — Web Animations FLIP) */}
      <UnderlineTabs
        items={tabItems}
        value={activeTab}
        onValueChange={setActiveTab}
        label={viFirst ? "Nội dung buổi học" : "Lesson report sections"}
        listClassName="min-h-11"
      >
        <UnderlineTabsContent value="child" className="pt-5">
          <ChildSection
            v={active}
            studentId={studentId}
            audience={audience}
            onOpenBig={(url, alt) => setBig({ url, alt })}
          />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="learned" className="pt-5">
          <LearnedSection v={active} viFirst={viFirst} />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="media" className="pt-5">
          <MediaSection
            v={active}
            studentId={studentId}
            clips={clips}
            viFirst={viFirst}
            onOpenBig={(url, alt) => setBig({ url, alt })}
          />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="home" className="pt-5">
          <HomeSection v={active} audience={audience} viFirst={viFirst} />
        </UnderlineTabsContent>

        <UnderlineTabsContent value="all" className="space-y-7 pt-5">
          <ChildSection
            v={active}
            studentId={studentId}
            audience={audience}
            onOpenBig={(url, alt) => setBig({ url, alt })}
          />
          <div className="border-t border-hec-line pt-6">
            <LearnedSection v={active} viFirst={viFirst} />
          </div>
          {(active.photos.length > 0 || clips.length > 0) && (
            <div className="border-t border-hec-line pt-6">
              <MediaSection
                v={active}
                studentId={studentId}
                clips={clips}
                viFirst={viFirst}
                onOpenBig={(url, alt) => setBig({ url, alt })}
              />
            </div>
          )}
          {(active.askYourChild.length > 0 || active.tips.length > 0 || active.nextLesson) && (
            <div className="border-t border-hec-line pt-6">
              <HomeSection v={active} audience={audience} viFirst={viFirst} />
            </div>
          )}
        </UnderlineTabsContent>
      </UnderlineTabs>

      <MediaLightbox
        items={big ? [{ id: big.url, src: big.url, alt: big.alt }] : []}
        index={big ? 0 : null}
        onIndexChange={() => {}}
        onClose={() => setBig(null)}
        title={big?.alt ?? ""}
        closeLabel={en("lk.close")}
        prevLabel={en("lk.prevPicture")}
        nextLabel={en("lk.nextPicture")}
        countLabel={() => ""}
      />
    </>
  );
}

export function LessonReports({
  studentId,
  audience = "family",
  parentLinkToken,
  onLinkSignIn,
  homeworkStatuses,
  lastHomeworkScore = null,
  hasPendingGuide = false,
}: {
  studentId?: string;
  audience?: ReportAudience;
  /** A parent's secret link: read by the link instead of the sign-in (`studentId` is then only a cache key). */
  parentLinkToken?: string;
  /** On the link page: sign this phone in to the child's account and open the given page of the app. */
  onLinkSignIn?: (next: string) => void;
  /** Live submission status & grade map keyed by lowercase homework UUID. */
  homeworkStatuses?: Record<string, HomeworkStatusInfo>;
  /** Most recent graded homework score for this child. */
  lastHomeworkScore?: LastHomeworkScore | null;
  /** Slightly tones down the homework CTA when an onboarding step owns the primary spotlight above it. */
  hasPendingGuide?: boolean;
}) {
  const { en } = useCopy();
  const { isHydrated } = useStudentProfile();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  const { q, reports } = useLessonReportPages(studentId, parentLinkToken);
  const reportIds = useMemo(() => reports.map((v) => v.reportId), [reports]);
  const clips = useReportClips(parentLinkToken ? undefined : studentId, reportIds, parentLinkToken ?? null);

  const viFirst = audience === "family";
  if (!studentId) {
    return isHydrated
      ? <EmptyState kind="none" title={<LkText k="lk.reports.pickChild" always viFirst={viFirst} />} />
      : <ReportsSkeleton label={en("lk.loading")} />;
  }
  if (q.isLoading) return <ReportsSkeleton label={en("lk.loading")} />;
  if (q.error) {
    return (
      <PageError
        always
        title={<BiText k="reports.error" always viFirst={viFirst} />}
        body={<LkText k="lk.loadFailedBody" always viFirst={viFirst} />}
        onRetry={() => { void q.refetch(); }}
        retrying={q.isFetching}
      />
    );
  }
  if (!reports.length) {
    return (
      <EmptyState
        kind="none"
        title={<BiText k="reports.empty" always viFirst={viFirst} />}
        body={<BiText k="reports.emptyHelp" always viFirst={viFirst} />}
      />
    );
  }

  const active = reports.find((r) => r.reportId === selectedId) ?? reports[0];
  const activeClips = clips.get(active.reportId) ?? NO_CLIPS;
  const when = active.date && dayjs(active.date).isValid() ? shortDate(active.date) : "";
  const olderCount = reports.length - 1 + (q.hasNextPage ? 1 : 0);

  function selectLesson(reportId: string) {
    setSelectedId(reportId);
    setDrawerOpen(false);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <ParentLinkToken.Provider value={parentLinkToken ?? null}>
      <LinkSignIn.Provider value={parentLinkToken && onLinkSignIn ? onLinkSignIn : null}>
        <div ref={topRef} data-active-report-id={active.reportId} className="min-w-0 space-y-5">
          {/* 1. Active lesson line + one-click Previous lessons button */}
          <div className="flex items-start justify-between gap-3 border-b border-hec-line pb-3.5">
            <div className="min-w-0 space-y-1">
              <p className="text-hec-caption font-medium tabular-nums text-hec-ink-soft">
                <time dateTime={active.date}>{when}</time>
                {active.startTime ? ` · ${active.startTime}` : ""}
                {` · ${active.className}`}
                {viFirst ? <> · <span lang="vi">Giáo viên đã duyệt</span></> : " · Teacher-approved"}
              </p>
              <h2>
                <Bi text={active.title} viFirst={viFirst} className="font-display text-hec-h2 font-medium leading-snug text-hec-ink" viClassName="text-hec-small" />
              </h2>
            </div>

            {olderCount > 0 ? (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-hec-line-strong bg-hec-raised px-3 text-hec-caption font-semibold text-hec-ink transition-colors hover:bg-hec-sunken",
                  FOCUS,
                )}
              >
                <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  {viFirst ? `Buổi cũ (${reports.length - 1}${q.hasNextPage ? "+" : ""})` : `Past (${reports.length - 1}${q.hasNextPage ? "+" : ""})`}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* 2 and 3. The report itself */}
          <LessonReportBody
            active={active}
            clips={activeClips}
            studentId={studentId}
            audience={audience}
            homeworkStatuses={homeworkStatuses}
            lastHomeworkScore={lastHomeworkScore}
            hasPendingGuide={hasPendingGuide}
          />

          {/* One-click Previous Lessons Drawer */}
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetContent side="bottom" className="max-h-[82vh] overflow-y-auto rounded-t-3xl bg-hec-raised text-hec-ink data-[state=open]:duration-200">
              <SheetHeader className="border-b border-hec-line pb-3 pr-10 text-left">
                <SheetTitle className="font-display text-hec-h2 font-medium text-hec-ink">
                  {viFirst ? (
                    <>
                      <span lang="vi">Các buổi học trước</span> · Previous lessons
                    </>
                  ) : (
                    <>
                      Previous lessons · <span lang="vi">Các buổi học trước</span>
                    </>
                  )}
                </SheetTitle>
                <SheetDescription className="sr-only">
                  Choose any previous teacher-approved lesson report to view it.
                </SheetDescription>
              </SheetHeader>

              <ul className="mt-2 divide-y divide-hec-line">
                {reports.map((item, idx) => {
                  const isCurrent = item.reportId === active.reportId;
                  const itemDate = item.date && dayjs(item.date).isValid() ? shortDate(item.date) : item.date;
                  const itemClips = clips.get(item.reportId) ?? NO_CLIPS;
                  const hasHw = item.homework.length > 0 || !!item.reviewHomeworkId;
                  const meta = [
                    hasHw ? (viFirst ? "Bài tập" : "Homework") : "",
                    itemClips.length ? `${itemClips.length} video` : "",
                    item.photos.length ? `${item.photos.length} ${viFirst ? "ảnh" : "photos"}` : "",
                  ].filter(Boolean).join(" · ");

                  return (
                    <li key={item.reportId}>
                      <button
                        type="button"
                        data-report-id={item.reportId}
                        aria-current={isCurrent ? "true" : undefined}
                        onClick={() => selectLesson(item.reportId)}
                        className={cn(
                          "flex min-h-14 w-full items-start justify-between gap-3 rounded-hec-md px-2 py-3 text-left transition-colors",
                          isCurrent ? "bg-hec-honey" : "hover:bg-hec-sunken",
                          FOCUS,
                        )}
                      >
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="flex flex-wrap items-center gap-2 text-hec-caption">
                            <span className="font-semibold tabular-nums text-hec-brass">{itemDate}</span>
                            {idx === 0 ? (
                              <span className="font-semibold text-hec-ink">
                                {viFirst ? "Mới nhất" : "Latest"}
                              </span>
                            ) : null}
                            {item.child?.attendance ? (
                              <span className="text-hec-ink-soft">
                                {viFirst ? attendanceLabel(item.child.attendance).vi : attendanceLabel(item.child.attendance).en}
                              </span>
                            ) : null}
                          </span>
                          <Bi text={item.title} viFirst={viFirst} className="text-hec-body font-medium text-hec-ink" viClassName="text-hec-caption" />
                          {meta ? <span className="block text-hec-caption text-hec-ink-soft">{meta}</span> : null}
                        </span>
                        <ArrowRight className={cn("mt-1 h-4 w-4 shrink-0", isCurrent ? "text-hec-brass" : "text-hec-ink-faint")} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {q.hasNextPage ? (
                <div className="mt-4 flex justify-center border-t border-hec-line pt-4">
                  <button
                    type="button"
                    className={cn(BUTTON_SECONDARY, "min-h-11")}
                    disabled={q.isFetchingNextPage}
                    onClick={() => q.fetchNextPage()}
                  >
                    {q.isFetchingNextPage
                      ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-label={en("lk.loading")} />
                      : <BiText k="reports.older" always viFirst={viFirst} />}
                  </button>
                </div>
              ) : null}
            </SheetContent>
          </Sheet>
        </div>
      </LinkSignIn.Provider>
    </ParentLinkToken.Provider>
  );
}
