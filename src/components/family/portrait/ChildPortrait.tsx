/**
 * The Learning Portrait of one child (Aurelia FAM-HOME): the family home read like a personal report.
 *
 * It answers a parent's questions in order (how is my child doing, what did they learn, where do they need support,
 * what should I do next) from ONLY what the family home already reads: the name and photo, the approved level with its
 * date, points and the points level, the register rows with their lessons' dates, and the class notes a teacher
 * checked (lesson_overviews). It fetches nothing.
 *
 * Round 2 (R1 Majors 3, 5, 6, 7):
 *  - The top is ONE band, the cover of the report: the child's full name in the display serif at display size (never
 *    cut, line height for Vietnamese marks), the approved English level with its date (or "No approved level yet"),
 *    and "This week" in one or two plain lines. The approved CEFR level is the only thing called a level up here.
 *  - Then the `Split` starts at once: "The latest lesson" and the points card share the same top edge.
 *  - Phone order: [unread alert], band, [tuition row], the latest lesson, attendance, points, homework, class
 *    reports, earlier lesson notes (round 3: homework joined the aside so the desktop columns balance; the aside
 *    stays in view from lg). Nothing is orphaned: the aside's items follow the main column directly.
 *  - Round 3: the band is a lifted surface with one brass rule (the page's visual peak); "This week" sits inside it
 *    and states only the register, so the lesson's date is said once, in "The latest lesson".
 *  - Points carry their ladder as "Points level 4", visually below the figure, never beside the approved level.
 *  - Every visible label and control has its Vietnamese; dates in a Vietnamese line are numeric ("29/11/2026").
 *
 * Not shown because the page does not hold it (see docs/project-aurelia/status/FAM-HOME.md "Needs backend"): the
 * child's class name, the teacher's name on a note, homework due / handed in, dated points on the home (the dated
 * series is in the points history dialog), teacher_notes.
 */
import { flushSync } from "react-dom";
import { useState, type ReactNode } from "react";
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
  surfaceClass,
} from "@/components/aurelia";
import { FOCUS, NAME } from "@/components/aurelia/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { ThisWeek } from "@/components/family/ThisWeek";
import { ChildMore } from "@/components/family/ChildMore";
import { dayEn, dayVi, longEn, longVi } from "@/components/family/familyDates";
import { AttendanceStrip, ROWS_UP_TO, type AttendanceMark } from "@/components/family/portrait/AttendanceStrip";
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
  /** the POINTS level (the points ladder), not an English level */
  level?: number;
  /** the points read failed: the figure on the card would not be the child's */
  pointsFailed?: boolean;
  attendance: { present: number; total: number };
  lessons: PortraitLesson[];
}

/** "2026-11-20" -> "Fri 20 Nov" (kept for callers; the Vietnamese line uses dayVi). */
export function lessonDay(d: string): string {
  return dayEn(d);
}

/**
 * The initial a family uses: a Vietnamese name is family name first and given name last ("Lê Minh Khôi" is Khôi), so
 * the fallback is the LAST word's initial, not "LM" (R2 Minor 5).
 */
function initials(name: string): string {
  const words = name.split(" ").filter(Boolean);
  const given = words[words.length - 1] ?? "";
  return given.charAt(0).toUpperCase();
}

/** The newest lesson first (lesson_overviews arrive newest first; sort anyway). */
function byNewest(lessons: PortraitLesson[]): PortraitLesson[] {
  return [...lessons].sort((a, b) => (a.lesson_date < b.lesson_date ? 1 : a.lesson_date > b.lesson_date ? -1 : 0));
}

/** A date for reading, English with the Vietnamese numeric form after it. */
function BiDay({ d, className, bare = false }: { d: string; className?: string; bare?: boolean }) {
  const text = (
    <>
      {dayEn(d)}
      <span lang="vi" className="font-normal normal-case tracking-normal text-hec-ink-faint"> · {dayVi(d)}</span>
    </>
  );
  // `bare`: the caller already wraps it in <time> (TimelineItem does)
  if (bare) return <span className={className}>{text}</span>;
  return (
    <time dateTime={d.slice(0, 10)} className={className}>
      {text}
    </time>
  );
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
          <FamilyBi k={open ? "lesson.readLess" : "lesson.readMore"} inline viClassName="text-hec-brass/80" />
        </button>
      )}
    </div>
  );
}

const EYEBROW = "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft";

export function ChildPortrait({
  child,
  marks,
  attendanceFailed,
  lessonsFailed,
  registerMayBeShort = false,
  onOpenPoints,
  onRetry,
  retrying,
  alert,
  afterBand,
  headingLevel = "h2",
}: {
  child: PortraitChild;
  /** the register rows the page holds for this child, with their lessons' dates */
  marks: AttendanceMark[];
  /** the register read failed for this child (not "no marks") */
  attendanceFailed?: boolean;
  /** some of the child's lessons may be hidden from the family's read: the register is never presented as complete */
  registerMayBeShort?: boolean;
  /** the lesson-note read failed for this child (not "no note") */
  lessonsFailed?: boolean;
  onOpenPoints: () => void;
  onRetry: () => void;
  retrying: boolean;
  /** something that needs the parent now (the unread-messages alert); renders nothing when there is nothing */
  alert?: ReactNode;
  /** a quiet row after the band (the tuition link) */
  afterBand?: ReactNode;
  /** the child's name is the page's display line; h2 under the page's h1 */
  headingLevel?: "h1" | "h2";
}) {
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState(false);
  const lessons = byNewest(child.lessons);
  const latest = lessons[0] ?? null;
  const earlier = lessons.slice(1);
  const reportsTo = `/student/lesson-reports?student=${child.id}`;
  const Name = headingLevel;
  const retryLabel = biText("home.retry");
  const retryingLabel = biText("home.retrying");

  // ---- the band: who, the approved level, this week
  const levelLine = child.cefr ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <StatusBadge tone="brass" icon={GraduationCap} className="text-hec-small">
        {child.cefr}
      </StatusBadge>
      <span className="min-w-0 text-hec-small text-hec-ink-soft">
        {familyCopy["portrait.level"].en}
        {child.cefrAt ? ` · ${fill(familyCopy["portrait.levelOn"].en, { date: longEn(child.cefrAt) })}` : ""}
        <span lang="vi" className="block text-hec-caption">
          {familyCopy["portrait.level"].vi}
          {child.cefrAt ? ` · ${fill(familyCopy["portrait.levelOn"].vi, { date: longVi(child.cefrAt) })}` : ""}
        </span>
      </span>
    </div>
  ) : child.levelFailed ? (
    <p className="text-hec-small text-hec-ink-soft">
      <FamilyBi k="err.level" viClassName="text-hec-caption" />
    </p>
  ) : (
    <p className="text-hec-small text-hec-ink-soft">
      <FamilyBi k="portrait.noLevel" viClassName="text-hec-caption" />
    </p>
  );

  // Round 3: the band is the cover of the report and the page's visual peak: a lifted surface with the one brass rule,
  // the name at display size, the approved level, then "This week" under a hairline.
  const band = (
    <header className={cn(surfaceClass("raised", "lg"), "relative overflow-hidden")}>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-hec-brass" />
      <div className="flex min-w-0 items-start gap-4 sm:gap-6">
        <Avatar className="mt-1 h-14 w-14 shrink-0 border border-hec-line sm:h-20 sm:w-20">
          <AvatarImage src={child.avatar_url || undefined} alt="" />
          <AvatarFallback className="bg-hec-sunken text-hec-body font-medium text-hec-ink-soft">{initials(child.full_name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-3">
          <Name
            className={cn(NAME, "font-display text-hec-display font-medium leading-[1.2] text-hec-ink")}
            style={carrying ? { viewTransitionName: carry(`child-${child.id}`) } : undefined}
          >
            {child.full_name}
          </Name>
          {levelLine}
        </div>
      </div>
      <div className="mt-6 border-t border-hec-line pt-5">
        <ThisWeek
          fullName={child.full_name}
          latestLessonDate={latest?.lesson_date ?? null}
          attendance={attendanceFailed ? undefined : marks}
          mayBeShort={registerMayBeShort}
        />
      </div>
    </header>
  );

  // ---- the latest lesson
  const lessonPart = (
    <Section as="h3" size="md" divided={false} title={<FamilyBi k="lesson.title" viClassName="font-sans text-hec-caption" />}>
      {lessonsFailed ? (
        <ErrorState title={<FamilyBi k="err.lessons" viClassName="text-hec-caption" />} body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />} retryLabel={retryLabel} retryingLabel={retryingLabel} onRetry={onRetry} retrying={retrying} />
      ) : latest ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className={EYEBROW}>
              <BiDay d={latest.lesson_date} />
            </p>
            <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <StatusBadge tone="neutral" icon={BadgeCheck}>
                {familyCopy["lesson.approved"].en}
              </StatusBadge>
              <span lang="vi" className="text-hec-caption text-hec-ink-faint">{familyCopy["lesson.approved"].vi}</span>
            </span>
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
      description={
        <FamilyBi k={marks.length > ROWS_UP_TO ? "att.period" : "att.periodRows"} viClassName="text-hec-caption" />
      }
    >
      {attendanceFailed ? (
        <ErrorState title={<FamilyBi k="err.register" viClassName="text-hec-caption" />} body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />} retryLabel={retryLabel} retryingLabel={retryingLabel} onRetry={onRetry} retrying={retrying} />
      ) : (
        <AttendanceStrip
          marks={marks}
          present={child.attendance.present}
          total={child.attendance.total}
          mayBeShort={registerMayBeShort}
        />
      )}
    </Section>
  );

  // ---- homework: the page holds no homework rows, so it says where they are, for this child
  const homeworkPart = (
    <Section as="h3" size="md" divided={false} title={<FamilyBi k="links.homework" viClassName="font-sans text-hec-caption" />}>
      <SurfaceLink to="/student/assignments" tone="quiet" padding="sm" className="flex items-center gap-3">
        <NotebookPen className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
        <span className="min-w-0 flex-1 text-balance text-hec-body">
          <FamilyBi k="links.homeworkNote" viClassName="text-hec-caption" />
        </span>
        <span aria-hidden="true" className="shrink-0 text-hec-ink-faint">→</span>
      </SurfaceLink>
    </Section>
  );

  // ---- points: the figure first; its ladder ("Points level 4") below it in the quiet hint, never called "Level"
  const pointsPart = child.pointsFailed ? (
    <ErrorState title={<FamilyBi k="err.points" viClassName="text-hec-caption" />} body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />} retryLabel={retryLabel} retryingLabel={retryingLabel} onRetry={onRetry} retrying={retrying} />
  ) : (
    <Stat
      label={
        <span className="inline-flex items-center gap-2">
          <Star className="h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
          <FamilyBi k="portrait.pointsLabel" viClassName="text-hec-caption" />
        </span>
      }
      value={child.total_points.toLocaleString("en-US")}
      unit={<FamilyBi k="portrait.pointsUnit" inline />}
      period={<FamilyBi k="portrait.pointsPeriod" viClassName="text-hec-caption" />}
      hint={child.level ? <FamilyBi k="portrait.pointsLevel" vars={{ level: child.level }} inline /> : undefined}
      action={{ label: biText("portrait.pointsOpen"), onClick: onOpenPoints }}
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

  return (
    <article aria-label={child.full_name} className="min-w-0 space-y-6">
      {alert}
      {band}
      {afterBand}
      <Split
        className="pt-2"
        phoneOrder="main-first"
        ratio="8-4"
        asideLabel={fill(familyCopy["portrait.asideLabel"].en, { name: child.full_name })}
        stickyAside
        main={
          <>
            {lessonPart}
            {attendancePart}
          </>
        }
        aside={
          <>
            <Surface tone="plain" padding="md">{pointsPart}</Surface>
            {homeworkPart}
            {reportsPart}
          </>
        }
      />
      <ChildMore
        name={child.full_name}
        earlier={earlier.map((l, k) => ({
          key: `${child.id}-${k}`,
          title: l.title || <FamilyBi k="lesson.untitled" inline />,
          day: <BiDay d={l.lesson_date} bare />,
          dateTime: l.lesson_date,
          summary: l.summary,
          homework: l.homework,
        }))}
      />
    </article>
  );
}
