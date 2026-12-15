/**
 * LessonReports - the daily class reports a teacher approved, for one child:
 * what the class did and that child's own part. For the child's own login and
 * for a parent (the selected child of a shared login, or the child they open).
 *
 * The rows come from get_lesson_reports_for_student (20261121131000), which
 * returns the class part and THIS child's part only, never the staff part or
 * a classmate's. Pictures (shared lesson photos, the child's own work) arrive
 * only through the lesson-report-file function, which asks the database as
 * this person before it reads anything; no storage policy opens them.
 *
 * "Moments from class" (owner, 10 Dec 2026): the lesson's class clips, where the database allows them for this child
 * (ReportClips; approved, that lesson's, recording consent for the children in the clip). A count of them shows on
 * the closed report.
 *
 * Rendering only: lessonReportView.ts reads the row and tolerates anything
 * missing, so an older or partial report loses a section, never the page.
 *
 * Project Aurelia (STU-LOOKING): each report is an article (date and class, the title, the attendance chip with its
 * icon and word, the approved text), separated by hairlines instead of boxed cards. Child and parent read the same
 * page: it is not banded beyond type and motion, and the attendance chip is drawn for every band (Absent stays red,
 * with its word). The rows carry no per-child speaking figures (staff only) and none is drawn here. The rows carry
 * no teacher name, so none is shown: the page line says only that a teacher checked the report.
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  BookOpen, Camera, ChevronDown, HelpCircle, Home, Lightbulb, Loader2, NotebookPen,
  Sparkles, Star, Target, ArrowRight, CircleCheck, Clock, CircleAlert, CircleDot, Video,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { EmptyState, StatusBadge, Surface } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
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
import type { ReportClip } from "@/lib/reportClips";
import { useCopy } from "@/lib/copy/useCopy";
import { dayjs } from "@/lib/date";
import {
  attendanceLabel, hasLearned, metChip, toLessonReportViews,
  type Bilingual, type LessonReportView,
} from "@/lib/lessonReportView";
import { BUTTON_SECONDARY, LABEL } from "@/components/student/nova/ivory";
import { shortDate } from "@/components/student/homework/homeworkLook";
import { fillPages, studentPagesCopy as P } from "@/lib/copy/studentPages";

const PAGE = 10;
const NO_CLIPS: ReportClip[] = [];

/** Who reads the page: the child's own login ("child") or a family / anyone else ("family", the default). */
export type ReportAudience = "child" | "family";

/** A due date as the homework list prints it ("Tue 1 Dec"); anything that is not a date stays as it came. */
function dueText(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value) && dayjs(value).isValid() ? shortDate(value) : value;
}

/** YYYY-MM-DD of the day after, or null for a date it cannot read. */
function dayAfter(date: string | undefined): string | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * A parent's secret link (/r/<token>, Zalo lesson reports, owner 9 Dec 2026): with a token the rows come from
 * lesson_reports_by_parent_link and the pictures from lesson-report-file with the token, no sign-in. Null: the
 * signed-in reads, unchanged.
 */
const ParentLinkToken = createContext<string | null>(null);

/**
 * On a parent's link page: the one-tap sign-up (owner, 10 Dec 2026). Given a page inside the app, it signs the phone
 * in to the child's account and opens that page. Null where there is no such sign-up (signed-in pages, or the school
 * switched it off): the Review quiz button then goes to the sign-in page, as before.
 */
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

/**
 * A picture fetched through the function only when it scrolls near (img loading=lazy cannot defer a fetch). The box
 * keeps its shape while it loads; a click opens the lightbox (a single picture, Escape or Close returns focus here).
 */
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

/** The attendance chip: icon and word, Vietnamese first for family viewers, English first for child. */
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

/**
 * The report's "Review quiz" button (owner, 10 Dec 2026). The quiz is homework, done in the child's own account
 * (the homework page, opened on that quiz). Signed in as the child or the family: that page, as before. On a parent's
 * secret link (/r/<token>) the reader may be nobody, or whoever is signed in on that device: a teacher who opened a
 * family's Zalo link landed on a child's homework page saying "Choose a child". So on the link page:
 *  - signed in as staff: no link, a line saying the quiz opens only in the child's account;
 *  - signed in as nobody: the button goes to sign-in, worded "Sign in as your child to do the quiz";
 *  - signed in as a child or family: the homework, as before (the homework page itself refuses another family's).
 */
function ReviewQuizLink({ homeworkId, viFirst = false }: { homeworkId: string; viFirst?: boolean }) {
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
  const label = viFirst ? <span><span lang="vi">Bài ôn tập</span> · Review quiz</span> : <span>Review quiz · <span lang="vi">Bài ôn tập</span></span>;
  if (target === "signin" && linkSignIn) {
    // The few-tap sign-up: the phone is signed in to the child's account and lands on this quiz.
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => linkSignIn(`/student/assignments?homework=${encodeURIComponent(homeworkId)}`)}
          className={cn(BUTTON_SECONDARY, "gap-2")}
        >
          <Lightbulb className="h-4 w-4" aria-hidden="true" />
          {label}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        <p className="text-hec-caption text-hec-ink-soft">
          {viFirst ? (
            <>
              <span lang="vi" className="block">Bài ôn tập mở trong ứng dụng HEC của con. Một chạm để đăng nhập trên điện thoại này.</span>
              <span className="block">The quiz opens in your child's HEC app. One tap signs this phone in.</span>
            </>
          ) : (
            <>
              <span className="block">The quiz opens in your child's HEC app. One tap signs this phone in.</span>
              <span lang="vi" className="block">Bài ôn tập mở trong ứng dụng HEC của con. Một chạm để đăng nhập trên điện thoại này.</span>
            </>
          )}
        </p>
      </div>
    );
  }
  if (target === "signin") {
    return (
      <div className="space-y-2">
        <Link to="/auth" className={cn(BUTTON_SECONDARY, "gap-2")}>
          <Lightbulb className="h-4 w-4" aria-hidden="true" />
          {label}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <p className="text-hec-caption text-hec-ink-soft">
          {viFirst ? (
            <>
              <span lang="vi" className="block">Đăng nhập bằng tài khoản của con để làm bài.</span>
              <span className="block">Sign in with your child's account to do the quiz.</span>
            </>
          ) : (
            <>
              <span className="block">Sign in with your child's account to do the quiz.</span>
              <span lang="vi" className="block">Đăng nhập bằng tài khoản của con để làm bài.</span>
            </>
          )}
        </p>
      </div>
    );
  }
  return (
    <Link to={`/student/assignments?homework=${encodeURIComponent(homeworkId)}`} className={cn(BUTTON_SECONDARY, "gap-2")}>
      <Lightbulb className="h-4 w-4" aria-hidden="true" />
      {label}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

function LessonReportCard({ v, studentId, open, onToggle, onOpenBig, audience, clips }: {
  v: LessonReportView; studentId: string; open: boolean; onToggle: () => void; onOpenBig: (url: string, alt: string) => void;
  audience: ReportAudience; clips: ReportClip[];
}) {
  const linkToken = useContext(ParentLinkToken);
  const c = v.child;
  // STU-PAGES-R2 (ruling 5): the child's own page speaks to the child; the family's page keeps its words and puts Vietnamese first.
  const kid = audience === "child";
  const viFirst = audience === "family";
  const childToday = kid ? P["rep.child.today"] : { en: "Your child today", vi: "Con hôm nay" };
  const tipsTitle = kid ? P["rep.child.tryAtHome"] : { en: "Tips for home", vi: "Gợi ý ở nhà" };
  // STU-PAGES-R3 (m14): the questions are written for a parent to ask, so the child's page says who asks them.
  const askTitle = kid ? P["rep.child.familyAsks"] : { en: "Ask your child", vi: "Hỏi con" };
  const workAlt = kid ? P["rep.child.work"].en : "Your child's work";
  const bodyId = `report-${v.reportId}`;
  // C11 STU (R14 2.4): the portal's one day line ("Thu 3 Dec", the year only when it is not this year), as the lessons
  // list, the homework and the home write a day
  const when = v.date && dayjs(v.date).isValid() ? shortDate(v.date) : "";
  return (
    <article className="min-w-0 border-t border-hec-line py-6 first:border-t-0 first:pt-0">
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className={cn("flex min-h-hec-target w-full items-start gap-3 rounded-hec-md text-left", FOCUS)}
        >
          <span className="block min-w-0 flex-1 space-y-2">
            <span className="block text-hec-caption font-medium tabular-nums text-hec-ink-soft">
              <time dateTime={v.date}>{when}</time>{v.startTime ? ` · ${v.startTime}` : ""} · {v.className}
            </span>
            <Bi text={v.title} viFirst={viFirst} className="font-display text-hec-h2 font-medium text-hec-ink" />
            {c?.attendance || clips.length > 0 ? (
              <span className="flex flex-wrap items-center gap-2">
                {c?.attendance ? <AttendanceChip attendance={c.attendance} viFirst={viFirst} /> : null}
                {clips.length > 0 ? (
                  <StatusBadge tone="neutral" icon={Video}>
                    {clips.length === 1 ? "1 video" : `${clips.length} videos`}
                  </StatusBadge>
                ) : null}
              </span>
            ) : null}
            {v.summary && (
              <Bi
                text={v.summary}
                viFirst={viFirst}
                className={cn("text-hec-body text-hec-ink", !open && "line-clamp-2")}
                viClassName={cn("text-hec-small", !open && "line-clamp-2")}
              />
            )}
          </span>
          <ChevronDown className={cn("mt-1 h-5 w-5 shrink-0 text-hec-ink-faint transition-transform duration-hec-tab ease-hec", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h2>

      {open && (
        <div id={bodyId} className="mt-6 space-y-8">
          {v.objectives.length > 0 && (
            <section className="space-y-3">
              <SectionTitle icon={Target} en="Today's goals" vi="Mục tiêu hôm nay" viFirst={viFirst} />
              <ul className="divide-y divide-hec-line">
                {v.objectives.map((o, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 py-2">
                    <Bi text={o.text} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" />
                    <MetChip met={o.met} viFirst={viFirst} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {hasLearned(v) && (
            <section className="space-y-4">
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
            </section>
          )}

          {v.photos.length > 0 && (
            <section className="space-y-3">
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
            </section>
          )}

          {clips.length > 0 && (
            <section className="space-y-3">
              <SectionTitle icon={Video} en="Moments from class" vi="Khoảnh khắc trong lớp" viFirst={viFirst} />
              <ReportClips clips={clips} studentId={studentId} linkToken={linkToken} viFirst={viFirst} />
            </section>
          )}

          {c && (
            <Surface tone="sunken" padding="md" className="space-y-4">
              <SectionTitle icon={Star} en={childToday.en} vi={childToday.vi} viFirst={viFirst} />
              {c.points !== null && c.points !== 0 && (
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
              )}
              {c.highlight && <Bi text={c.highlight} viFirst={viFirst} className="text-hec-body text-hec-ink" />}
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
                <div className="border-l-2 border-hec-brass pl-3">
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
                <div>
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
            </Surface>
          )}

          {v.classFocus.length > 0 && (
            <section className="space-y-3">
              <SectionTitle icon={Sparkles} en="What the class is working on" vi="Cả lớp đang luyện" viFirst={viFirst} />
              <ul className="list-disc space-y-1 pl-5">
                {v.classFocus.map((f, i) => <li key={i}><Bi text={f} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" /></li>)}
              </ul>
            </section>
          )}

          {v.tips.length > 0 && (
            <section className="space-y-3">
              <SectionTitle icon={Home} en={tipsTitle.en} vi={tipsTitle.vi} viFirst={viFirst} />
              <ul className="list-disc space-y-1 pl-5">
                {v.tips.map((t, i) => <li key={i}><Bi text={t} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" /></li>)}
              </ul>
            </section>
          )}

          {v.askYourChild.length > 0 && (
            <section className="space-y-3">
              <SectionTitle icon={HelpCircle} en={askTitle.en} vi={askTitle.vi} viFirst={viFirst} />
              <ul className="space-y-2">
                {v.askYourChild.map((t, i) => (
                  <li key={i} className="border-l-2 border-hec-line pl-3">
                    <Bi text={t} viFirst={viFirst} className="text-hec-small font-medium text-hec-ink" viClassName="text-hec-caption" />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(v.homework.length > 0 || v.reviewHomeworkId) && (
            <section className="space-y-3">
              <SectionTitle icon={NotebookPen} en="Homework" vi="Bài tập về nhà" viFirst={viFirst} />
              {v.homework.length > 0 && (
                <ul className="space-y-1">
                  {v.homework.map((h, i) => (
                    <li key={i} className="text-hec-small text-hec-ink">
                      {h.title}{h.dueDate && <span className="tabular-nums text-hec-ink-soft"> · {fillPages(P["rep.due"].en, { date: dueText(h.dueDate) })}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {v.reviewHomeworkId && <ReviewQuizLink homeworkId={v.reviewHomeworkId} viFirst={viFirst} />}
            </section>
          )}

          {v.nextLesson && (
            <section className="space-y-3">
              <SectionTitle icon={ArrowRight} en="Next lesson" vi="Buổi học tới" viFirst={viFirst} />
              <Bi text={v.nextLesson} viFirst={viFirst} className="text-hec-small text-hec-ink" viClassName="text-hec-caption" />
            </section>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * Aurelia C1 FAM: loading, shaped like the reports it stands in for (a date line, the lesson's title, the attendance
 * chip and the first lines of the summary, three times, hairlines between), so a switch to another child holds the
 * reports' place under the new child's name instead of collapsing. One spoken label; the bars are hidden from screen
 * readers; the pulse is `.hec-skeleton` (still under reduced motion).
 */
export function ReportsSkeleton({ label }: { label?: string }) {
  const { en } = useCopy();
  return (
    <div role="status" aria-live="polite" className="min-w-0">
      <span className="sr-only">{label ?? en("lk.loading")}</span>
      <div aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3 border-t border-hec-line py-6 first:border-t-0 first:pt-0">
            <span className="hec-skeleton block h-3 w-40 rounded-hec-sm bg-hec-sunken" />
            <span className={cn("hec-skeleton block h-7 rounded-hec-sm bg-hec-sunken", i === 0 ? "w-3/4" : "w-2/3")} />
            <span className="hec-skeleton block h-6 w-28 rounded-full bg-hec-sunken" />
            <span className="hec-skeleton block h-4 w-full rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-4 w-4/5 rounded-hec-sm bg-hec-sunken" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function LessonReports({ studentId, audience = "family", parentLinkToken, onLinkSignIn }: {
  studentId?: string; audience?: ReportAudience;
  /** A parent's secret link: read by the link instead of the sign-in (`studentId` is then only a cache key). */
  parentLinkToken?: string;
  /** On the link page: sign this phone in to the child's account and open the given page of the app. */
  onLinkSignIn?: (next: string) => void;
}) {
  const { en } = useCopy();
  const { isHydrated } = useStudentProfile();
  const [openId, setOpenId] = useState<string | null>(null);
  const [big, setBig] = useState<{ url: string; alt: string } | null>(null);
  const q = useInfiniteQuery({
    queryKey: ["lesson-reports-for-student", studentId, parentLinkToken ?? null],
    enabled: !!studentId,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      // Not in the generated types yet (parallel stages): narrowed by lessonReportView.
      const rpc = (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> }).rpc
        .bind(supabase);
      const { data, error } = parentLinkToken
        ? await rpc("lesson_reports_by_parent_link", { p_token: parentLinkToken, p_limit: PAGE, p_before: pageParam })
        : await rpc("get_lesson_reports_for_student", { p_student: studentId, p_limit: PAGE, p_before: pageParam });
      if (error) throw error;
      return toLessonReportViews(data);
    },
    // p_before is exclusive by date, so the next page asks from the day after the oldest
    // date seen (two lessons on one day must not fall between pages); repeats are dropped
    // below, and a page that brings nothing new ends the list.
    getNextPageParam: (last, all) => {
      if (last.length < PAGE) return undefined;
      const earlier = new Set(all.slice(0, -1).flat().map((v) => v.reportId));
      if (!last.some((v) => !earlier.has(v.reportId))) return undefined;
      return dayAfter(last[last.length - 1]?.date) ?? undefined;
    },
  });

  // The reports read so far, each once; and their class clips (asked once for the reports on screen).
  const reports = useMemo(() => {
    const seen = new Set<string>();
    return (q.data?.pages ?? []).flat().filter((v) => (seen.has(v.reportId) ? false : (seen.add(v.reportId), true)));
  }, [q.data]);
  const reportIds = useMemo(() => reports.map((v) => v.reportId), [reports]);
  const clips = useReportClips(parentLinkToken ? undefined : studentId, reportIds, parentLinkToken ?? null);

  const viFirst = audience === "family";
  if (!studentId) {
    // Before the saved choice of child has been read, wait; after it, ask for a child.
    return isHydrated
      ? <EmptyState kind="none" title={<LkText k="lk.reports.pickChild" always viFirst={viFirst} />} />
      : <ReportsSkeleton label={en("lk.loading")} />;
  }
  if (q.isLoading) return <ReportsSkeleton label={en("lk.loading")} />;
  if (q.error) {
    return (
      // C11 STU (R14 2.4): Try again in both languages, like the title and body above it (PageError)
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
  const first = openId ?? reports[0].reportId;
  return (
    <ParentLinkToken.Provider value={parentLinkToken ?? null}>
    <LinkSignIn.Provider value={parentLinkToken && onLinkSignIn ? onLinkSignIn : null}>
    <div className="min-w-0">
      {reports.map((v) => (
        <LessonReportCard
          key={v.reportId}
          v={v}
          studentId={studentId}
          open={first === v.reportId}
          onToggle={() => setOpenId(first === v.reportId ? "" : v.reportId)}
          onOpenBig={(url, alt) => setBig({ url, alt })}
          audience={audience}
          clips={clips.get(v.reportId) ?? NO_CLIPS}
        />
      ))}
      {q.hasNextPage && (
        <div className="flex justify-center border-t border-hec-line pt-6">
          <button type="button" className={BUTTON_SECONDARY} disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            {q.isFetchingNextPage ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-label={en("lk.loading")} /> : <BiText k="reports.older" always viFirst={viFirst} />}
          </button>
        </div>
      )}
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
    </div>
    </LinkSignIn.Provider>
    </ParentLinkToken.Provider>
  );
}
