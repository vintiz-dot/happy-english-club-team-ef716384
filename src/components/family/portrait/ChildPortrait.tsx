/**
 * The Learning Portrait of one child (Aurelia FAM-HOME): the family home read like a personal report.
 *
 * It answers a parent's questions in order (how is my child doing, what did they learn, where do they need support,
 * what should I do next) from ONLY what the family home already reads: the name and photo, the approved level with its
 * date, points and level, the register rows with their dates, and the approved lesson notes (lesson_overviews). It
 * fetches nothing. Order on a phone: who, the latest lesson and practice at home, attendance, homework, points, the
 * class reports link, then "More about" (earlier lessons). From `lg` a `Split`: the story on the left, figures on
 * the right.
 *
 * Not shown because the page does not hold it (see docs/project-aurelia/status/FAM-HOME.md "Needs backend"): the
 * child's class name, the teacher's name on a note, homework due / handed in, dated points on the home (the dated
 * series is in the points history dialog), teacher_notes.
 */
import { flushSync } from "react-dom";
import { useState } from "react";
import { BadgeCheck, ClipboardList, GraduationCap, NotebookPen, Star } from "lucide-react";
import {
  ErrorState,
  EmptyState,
  Section,
  Split,
  Stat,
  StatusBadge,
  Surface,
  SurfaceLink,
} from "@/components/aurelia";
import { FOCUS, NAME } from "@/components/aurelia/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { FamilyBi } from "@/components/family/FamilyBi";
import { ThisWeek } from "@/components/family/ThisWeek";
import { ChildMore } from "@/components/family/ChildMore";
import { AttendanceStrip, type AttendanceMark } from "@/components/family/portrait/AttendanceStrip";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { cn } from "@/lib/utils";

export interface PortraitLesson {
  lesson_date: string;
  title: string | null;
  summary: string | null;
  homework: string | null;
}

export interface PortraitChild {
  id: string;
  full_name: string;
  avatar_url: string | null;
  /** the latest APPROVED level (cefr_assessments), or null */
  cefr: string | null;
  /** when that level was assessed ("2026-11-02..."), when the row carries it */
  cefrAt?: string | null;
  /** the approved-level read failed (not "no level") */
  levelFailed?: boolean;
  total_points: number;
  level?: number;
  /** the points read failed: the figure on the card would not be the child's */
  pointsFailed?: boolean;
  attendance: { present: number; total: number };
  lessons: PortraitLesson[];
}

/** "2026-11-20" -> "Fri 20 Nov" (a calendar date, read at local midnight; never shifted by time zone). */
export function lessonDay(d: string): string {
  const t = new Date(`${d.slice(0, 10)}T00:00:00`);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** "2026-11-20..." -> "20 November 2026". */
function longDate(d: string): string {
  const t = new Date(`${d.slice(0, 10)}T00:00:00`);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function initials(name: string): string {
  return name.split(" ").filter(Boolean).map((n) => n[0]).join("").toUpperCase().slice(0, 2);
}

/** The newest lesson first (lesson_overviews arrive newest first; sort anyway). */
function byNewest(lessons: PortraitLesson[]): PortraitLesson[] {
  return [...lessons].sort((a, b) => (a.lesson_date < b.lesson_date ? 1 : a.lesson_date > b.lesson_date ? -1 : 0));
}

function LessonNote({ id, summary }: { id: string; summary: string }) {
  const [open, setOpen] = useState(false);
  const long = summary.length > 280 || summary.split("\n").length > 4;
  return (
    <div>
      <p id={id} className={cn("whitespace-pre-line text-hec-body text-hec-ink", long && !open && "line-clamp-4")}>
        {summary}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "mt-1 inline-flex min-h-hec-target items-center rounded-hec-sm px-1 text-hec-small font-medium text-hec-brass underline-offset-4 hover:underline",
            FOCUS,
          )}
        >
          {open ? familyCopy["lesson.readLess"].en : familyCopy["lesson.readMore"].en}
        </button>
      )}
    </div>
  );
}

const EYEBROW_BI = "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft";

export function ChildPortrait({
  child,
  marks,
  attendanceFailed,
  lessonsFailed,
  onOpenPoints,
  onRetry,
  retrying,
}: {
  child: PortraitChild;
  /** the register rows the page holds for this child, with dates */
  marks: AttendanceMark[];
  /** the register read failed for this child (not "no marks") */
  attendanceFailed?: boolean;
  /** the lesson-note read failed for this child (not "no note") */
  lessonsFailed?: boolean;
  onOpenPoints: () => void;
  onRetry: () => void;
  retrying: boolean;
}) {
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState(false);
  const lessons = byNewest(child.lessons);
  const latest = lessons[0] ?? null;
  const earlier = lessons.slice(1);
  const reportsTo = `/student/lesson-reports?student=${child.id}`;

  // ---- who
  const who = (
    <header className="flex min-w-0 items-start gap-4">
      <Avatar className="h-16 w-16 shrink-0 border border-hec-line">
        <AvatarImage src={child.avatar_url || undefined} alt="" />
        <AvatarFallback className="bg-hec-sunken text-hec-body font-medium text-hec-ink-soft">{initials(child.full_name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 space-y-2">
        <h2
          className={cn(NAME, "font-display text-hec-h1 font-medium text-hec-ink")}
          style={carrying ? { viewTransitionName: carry(`child-${child.id}`) } : undefined}
        >
          {child.full_name}
        </h2>
        {child.cefr ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusBadge tone="brass" icon={GraduationCap}>
              {child.cefr}
            </StatusBadge>
            <span className="text-hec-small text-hec-ink-soft">
              {familyCopy["portrait.level"].en}
              {child.cefrAt ? ` · ${fill(familyCopy["portrait.levelOn"].en, { date: longDate(child.cefrAt) })}` : ""}
              <span lang="vi" className="block text-hec-caption">
                {familyCopy["portrait.level"].vi}
                {child.cefrAt ? ` · ${fill(familyCopy["portrait.levelOn"].vi, { date: longDate(child.cefrAt) })}` : ""}
              </span>
            </span>
          </div>
        ) : child.levelFailed ? (
          <p className="text-hec-small text-hec-ink-soft"><FamilyBi k="err.level" viClassName="text-hec-caption" /></p>
        ) : null}
      </div>
    </header>
  );

  // ---- the latest lesson
  const lessonPart = (
    <Section as="h3" size="md" divided={false} title={<FamilyBi k="lesson.title" viClassName="font-sans text-hec-caption" />}>
      {lessonsFailed ? (
        <ErrorState title={<FamilyBi k="err.lessons" viClassName="text-hec-caption" />} body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />} retryLabel={familyCopy["home.retry"].en} retryingLabel={familyCopy["home.retrying"].en} onRetry={onRetry} retrying={retrying} />
      ) : latest ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className={EYEBROW_BI}>
              <time dateTime={latest.lesson_date}>{lessonDay(latest.lesson_date)}</time>
            </p>
            <StatusBadge tone="neutral" icon={BadgeCheck}>
              {familyCopy["lesson.approved"].en}
            </StatusBadge>
          </div>
          {latest.title ? <p className={cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink")}>{latest.title}</p> : null}
          {latest.summary ? <LessonNote id={`note-${child.id}`} summary={latest.summary} /> : null}
          {latest.homework ? (
            <Surface tone="sunken" padding="sm">
              <p className="flex items-start gap-2 text-hec-small font-medium text-hec-ink-soft">
                <NotebookPen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <FamilyBi k="lesson.practice" viClassName="text-hec-caption" />
              </p>
              <p className="mt-2 whitespace-pre-line text-hec-body text-hec-ink">{latest.homework}</p>
            </Surface>
          ) : null}
        </div>
      ) : (
        <EmptyState
          compact
          kind="none"
          title={<FamilyBi k="lesson.none" viClassName="font-sans text-hec-caption" />}
          body={<FamilyBi k="lesson.noneBody" viClassName="text-hec-caption" />}
        />
      )}
    </Section>
  );

  // ---- attendance
  const attendancePart = (
    <Section
      as="h3"
      size="md"
      title={<FamilyBi k="att.title" viClassName="font-sans text-hec-caption" />}
      description={<FamilyBi k="att.period" viClassName="text-hec-caption" />}
    >
      {attendanceFailed ? (
        <ErrorState title={<FamilyBi k="err.register" viClassName="text-hec-caption" />} body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />} retryLabel={familyCopy["home.retry"].en} retryingLabel={familyCopy["home.retrying"].en} onRetry={onRetry} retrying={retrying} />
      ) : (
        <AttendanceStrip marks={marks} present={child.attendance.present} total={child.attendance.total} />
      )}
    </Section>
  );

  // ---- homework: the page holds no homework rows, so it says where they are, for this child
  const homeworkPart = (
    <Section as="h3" size="md" title={<FamilyBi k="links.homework" viClassName="font-sans text-hec-caption" />}>
      <SurfaceLink to="/student/assignments" tone="quiet" padding="sm" className="flex items-center gap-3">
        <NotebookPen className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
        <span className="min-w-0 flex-1 text-hec-body">
          <FamilyBi k="links.homeworkNote" viClassName="text-hec-caption" />
        </span>
        <span aria-hidden="true" className="shrink-0 text-hec-ink-faint">→</span>
      </SurfaceLink>
    </Section>
  );

  // ---- points
  const pointsPart = child.pointsFailed ? (
    <ErrorState title={<FamilyBi k="err.points" viClassName="text-hec-caption" />} body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />} retryLabel={familyCopy["home.retry"].en} retryingLabel={familyCopy["home.retrying"].en} onRetry={onRetry} retrying={retrying} />
  ) : (
    <Stat
      label={
        <span className="inline-flex items-center gap-2">
          <Star className="h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
          <FamilyBi k="portrait.pointsLabel" viClassName="text-hec-caption" />
        </span>
      }
      value={child.total_points.toLocaleString("en-US")}
      unit="points"
      period={<FamilyBi k="portrait.pointsPeriod" viClassName="text-hec-caption" />}
      hint={child.level ? fill(familyCopy["portrait.pointsLevel"].en, { level: child.level }) : undefined}
      action={{ label: familyCopy["portrait.pointsOpen"].en, onClick: onOpenPoints }}
    />
  );

  // ---- class reports (carried to the reports page)
  const reportsPart = (
    <SurfaceLink
      to={reportsTo}
      tone="plain"
      padding="sm"
      className="flex items-center gap-3"
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        flushSync(() => setCarrying(true));
        carryNavigate(reportsTo);
      }}
    >
      <ClipboardList className="h-5 w-5 shrink-0 text-hec-brass" aria-hidden />
      <span className="min-w-0 flex-1">
        <FamilyBi k="child.reports" className="block text-hec-body font-medium text-hec-ink" viClassName="text-hec-caption" />
      </span>
      <span aria-hidden="true" className="shrink-0 text-hec-ink-faint">→</span>
    </SurfaceLink>
  );

  const marksThisWeek = attendanceFailed ? undefined : marks;

  return (
    <article aria-label={child.full_name} className="min-w-0 space-y-8">
      {who}
      <ThisWeek latestLessonDate={latest?.lesson_date ?? null} formatDay={lessonDay} attendance={marksThisWeek} />
      <Split
        phoneOrder="main-first"
        ratio="8-4"
        asideLabel={`${child.full_name}: points and reports`}
        main={
          <>
            {lessonPart}
            {attendancePart}
            {homeworkPart}
          </>
        }
        aside={
          <>
            <Surface tone="plain" padding="md">{pointsPart}</Surface>
            {reportsPart}
          </>
        }
      />
      <ChildMore
        name={child.full_name}
        earlier={earlier.map((l, k) => ({
          key: `${child.id}-${k}`,
          title: l.title || "Lesson",
          day: lessonDay(l.lesson_date),
          dateTime: l.lesson_date,
          summary: l.summary,
          homework: l.homework,
        }))}
      />
    </article>
  );
}
