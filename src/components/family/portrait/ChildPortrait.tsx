/**
 * The Learning Portrait of one child (Aurelia FAM-HOME): the family home read like a personal report from a school
 * that knows the child.
 *
 * It answers a parent's questions in order (how is my child doing this week, what did they learn, did they come, what
 * else is there) from ONLY what the family home already reads: the name and photo, the approved level with its date,
 * points and the points level, the register rows with their lessons' dates, and the class notes a teacher checked
 * (lesson_overviews). It fetches nothing.
 *
 * Round 4 (design and copy; R3 sections 2, 5, 7):
 *  - The band is the page's peak: the full name in the display serif with air around it, the approved level, and ONE
 *    true sentence about the week (`ThisWeek` / `weekSentence`), English with Vietnamese beneath. From lg the band is
 *    two columns (who | this week) so it is not a wide card with an empty right half. `Welcome` plays on the day's
 *    first arrival for the band only (avatar and name), nothing else on the page enters.
 *  - Every part: a quiet eyebrow where it adds something, ONE serif heading, ONE fact in a full sentence before any
 *    strip or list, at most one action. Different weights: the latest lesson is a letter from the classroom (reading
 *    width, the practice-at-home part set apart as something to do); attendance is a compact strip under its sentence;
 *    points and the other pages are short rows in the aside. Hairlines, not boxes.
 *  - Phone order: [unread alert], band, the latest lesson, attendance, earlier notes, points, homework / reports /
 *    tuition. At 375 x 812 the first screen holds the name, the week's sentence and the start of the lesson note (or the
 *    unread alert that needs the parent). The tuition row moved from under the band to the "Elsewhere" rows.
 *  - Desktop: main = lesson, attendance, earlier notes; aside = points and the rows, sticky from lg; both columns start
 *    on the same line.
 *  - A failed part says what could not be read, and only what the page knows (round 5 wording), with Retry.
 *
 * Not shown because the page does not hold it (status/FAM-HOME.md "Needs backend"): the child's class name, the
 * teacher's name on a note, homework due / handed in, dated points on the home, the next lesson (the home reads no
 * future lesson, so it says nothing about one: C1 FAM, R4 Minor 10).
 *
 * C1 FAM: the parts are the Aurelia `Section` (the local copy is gone); each says its period (attendance: the last 30
 * days; points: every point earned; the tuition row: this month, opening THIS child's statement with ?student=); a
 * held lesson whose only row is the seeded "Present" nobody made is not counted as attended, and the register says how
 * many there are (R4 Minor 3).
 */
import { flushSync } from "react-dom";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Award, CalendarDays, ChevronRight, ClipboardList, GraduationCap, Mic, NotebookPen, Receipt, RotateCw, Sprout } from "lucide-react";
import { ErrorState, EmptyState, Section, Split, Stat, StatusBadge, surfaceClass } from "@/components/aurelia";
import { FOCUS, NAME } from "@/components/aurelia/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { Welcome } from "@/components/fx/Welcome";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { ThisWeek } from "@/components/family/ThisWeek";
import { ChildMore } from "@/components/family/ChildMore";
import { givenName, type ShortCause } from "@/components/family/weekSentence";
import { dayEn, dayVi, longEn, longVi } from "@/components/family/familyDates";
import { AttendanceStrip, type AttendanceMark } from "@/components/family/portrait/AttendanceStrip";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { dayjs } from "@/lib/date";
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

// `lessonDay` was removed in round 5 (R4 Minor 9): no caller (grep of src/, scripts/, preview/).

/**
 * C10 FAM (R13 section 5): the class reports' code, fetched on demand (the same module App.tsx loads lazily, so the same
 * chunk). Asked once per page load; a failure is forgotten so the next intent asks again (the route loads it anyway).
 */
let reportsCode: Promise<unknown> | null = null;
/** C11 FAM (R14 Minor 5): the code is here, so a tap carries at once instead of waiting. */
let reportsReady = false;
function loadReportsCode(): Promise<unknown> {
  if (!reportsCode) {
    reportsCode = import("@/pages/StudentLessonReports").then(
      () => {
        reportsReady = true;
      },
      () => {
        reportsCode = null;
      },
    );
  }
  return reportsCode;
}
/** How long the reports row waits for that code before it opens the page anyway (a slow network never holds the tap). */
const REPORTS_WAIT_MS = 1500;

/** The initial a family uses: the given name's (the last word), not the family name's (R2 Minor 5). */
function initials(name: string): string {
  return givenName(name).charAt(0).toUpperCase();
}

/** The newest lesson first (lesson_overviews arrive newest first; sort anyway). */
function byNewest(lessons: PortraitLesson[]): PortraitLesson[] {
  return [...lessons].sort((a, b) => (a.lesson_date < b.lesson_date ? 1 : a.lesson_date > b.lesson_date ? -1 : 0));
}

/** A date for reading, Vietnamese numeric form first with the English form after it. */
function BiDay({ d, className, bare = false }: { d: string; className?: string; bare?: boolean }) {
  const text = (
    <>
      <span lang="vi">{dayVi(d)}</span>
      <span className="font-normal normal-case tracking-normal text-hec-ink-faint"> · {dayEn(d)}</span>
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
      <p
        id={id}
        className={cn("max-w-prose whitespace-pre-line text-pretty text-hec-body leading-relaxed text-hec-ink", long && !open && "line-clamp-4")}
      >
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

/** Vietnamese eyebrow first (never uppercased) with its short English label after it. */
function Eyebrow({ k, className }: { k: FamilyCopyKey; className?: string }) {
  return (
    <p className={cn("text-hec-caption font-medium text-hec-ink-soft", className)}>
      <span lang="vi">{familyCopy[k].vi}</span>
      <span className="font-normal uppercase tracking-wider text-hec-ink-faint"> · {familyCopy[k].en}</span>
    </p>
  );
}

/**
 * One part of the portrait, as the Aurelia `Section` (C1 FAM: the portal-local `Part` copy is gone, R4 design
 * consistency). `lead` is the letter from the classroom (the `lg` heading, with its eyebrow above the section);
 * the attendance and the aside parts are `md`. A heading in the school's own words sets Vietnamese first and
 * carries its English beneath in the sans, smaller and quieter (a teacher's lesson title has no Vietnamese subline).
 * `divided="phone"` draws the hairline only below lg, where the aside follows the main column.
 */
function PartTitle({ title, titleVi }: { title: ReactNode; titleVi?: string }) {
  if (!titleVi) return <>{title}</>;
  return (
    <>
      <span lang="vi">{titleVi}</span>
      <span className="mt-1 block font-sans text-hec-small font-normal text-hec-ink-soft">
        {title}
      </span>
    </>
  );
}

function Part({
  eyebrow,
  title,
  titleVi,
  fact,
  weight = "main",
  divided = true,
  children,
}: {
  eyebrow?: FamilyCopyKey;
  title: ReactNode;
  /** the heading's Vietnamese, when the heading is the school's own words (a teacher's title has none) */
  titleVi?: string;
  /** one fact in a sentence (the period, the lesson's date), under the heading */
  fact?: ReactNode;
  weight?: "lead" | "main" | "aside";
  divided?: boolean | "phone";
  children?: ReactNode;
}) {
  const section = (
    <Section
      as="h3"
      size={weight === "lead" ? "lg" : "md"}
      divided={divided === true && !eyebrow}
      className={cn(divided === "phone" && "border-t border-hec-line pt-6 lg:border-t-0 lg:pt-0")}
      title={<PartTitle title={title} titleVi={titleVi} />}
      description={fact}
    >
      {children}
    </Section>
  );
  if (!eyebrow) return section;
  // The eyebrow sits above the Section's heading (the primitive has no eyebrow slot; asking the lead for one).
  return (
    <div className={cn("min-w-0", divided === true && "border-t border-hec-line pt-6 lg:pt-8")}>
      <Eyebrow k={eyebrow} className="mb-2" />
      {section}
    </div>
  );
}

type BiVars = { en: Record<string, string | number>; vi: Record<string, string | number> };

/** One quiet link row: icon, label (English over Vietnamese), arrow. A hairline list, not cards. */
function PageRow({
  to,
  icon: Icon,
  label,
  labelVars,
  note,
  noteVars,
  onClick,
  onIntent,
  busy = false,
}: {
  to: string;
  icon: typeof NotebookPen;
  label: FamilyCopyKey;
  /** values for the label's {placeholders}, English and Vietnamese (a month is "December 2026" / "12/2026") */
  labelVars?: BiVars;
  note?: FamilyCopyKey;
  noteVars?: BiVars;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
  /** C10 FAM: the parent is about to open it (a pointer over it or pressing it, or focus): fetch its page's code now */
  onIntent?: () => void;
  /** C11 FAM (R14 Minor 5): the tap was taken and the page is on its way: the row says so (pressed, turning arrow) */
  busy?: boolean;
}) {
  return (
    <li>
      <Link
        to={to}
        onClick={onClick}
        onPointerEnter={onIntent}
        onPointerDown={onIntent}
        onFocus={onIntent}
        aria-busy={busy || undefined}
        className={cn(
          "flex min-h-hec-target min-w-0 items-center gap-3 py-3 text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
          busy && "bg-hec-sunken",
          FOCUS,
        )}
      >
        <Icon className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
        <span className="min-w-0 flex-1">
          <FamilyBi
            k={label}
            vars={labelVars?.en}
            viVars={labelVars?.vi}
            className="block text-hec-body font-medium"
            viClassName="text-hec-caption text-hec-ink-faint"
          />
          {note ? (
            <span className="mt-1 block text-hec-small text-hec-ink-soft">
              {/* stacked, like every other pair on the page (round 5, R4 design consistency) */}
              <FamilyBi k={note} vars={noteVars?.en} viVars={noteVars?.vi} viClassName="text-hec-caption text-hec-ink-faint" />
            </span>
          ) : null}
        </span>
        {busy ? (
          <RotateCw className="h-5 w-5 shrink-0 text-hec-ink-soft motion-safe:animate-spin" aria-hidden />
        ) : (
          <ChevronRight className="h-5 w-5 shrink-0 text-hec-ink-faint" aria-hidden />
        )}
      </Link>
    </li>
  );
}

export function ChildPortrait({
  child,
  userId,
  marks,
  attendanceFailed,
  lessonsFailed,
  registerMayBeShort = false,
  registerShortCause = null,
  registerUnmarked = 0,
  registerUnmarkedDates = [],
  onOpenPoints,
  onRetry,
  retrying,
  alert,
  headingLevel = "h2",
  onOpenHomework,
}: {
  child: PortraitChild;
  /** the signed-in parent, for the band's once-a-day Welcome */
  userId: string | null | undefined;
  /** the register rows the page holds for this child, with their lessons' dates */
  marks: AttendanceMark[];
  /** the register read failed for this child (not "no marks") */
  attendanceFailed?: boolean;
  /** some of the child's lessons may be hidden from the family's read: the register is never presented as complete */
  registerMayBeShort?: boolean;
  /** why (round 5): "unread" = the enrolments could not be read; "ended" = a class with an end date */
  registerShortCause?: ShortCause | null;
  /** C1 FAM (R4 Minor 3): held lessons in the window whose only row is the seeded "Present" nobody made (not counted) */
  registerUnmarked?: number;
  /** C2 FAM (R5 Minor 5): those lessons' dates, so the register says which lesson has no mark yet */
  registerUnmarkedDates?: string[];
  /** the lesson-note read failed for this child (not "no note") */
  lessonsFailed?: boolean;
  onOpenPoints: () => void;
  onRetry: () => void;
  retrying: boolean;
  /** something that needs the parent now (the unread-messages alert); renders nothing when there is nothing */
  alert?: ReactNode;
  /** the child's name is the page's display line; h2 under the page's h1 */
  headingLevel?: "h1" | "h2";
  /**
   * C10 FAM (R13 section 5, the Homework row carries the child): called as the Homework row is opened, so the page it
   * opens is THIS child's (the home selects him through the app's one selection, as its tabs do). Homework reads no
   * child from its address, so the row cannot carry him in the link as the reports and tuition rows do.
   */
  onOpenHomework?: () => void;
}) {
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState(false);
  // C11 FAM (R14 Minor 5): a tap on the reports row that waits for the page's code: the row says so while it waits
  // (openingReports), a second tap does nothing, and the wait never outlives the place it was made from. Its timer is
  // kept and cleared, and the wait is called off, when the portrait goes, the address changes (the parent tapped
  // somewhere else) or the child shown changes, so a late answer never carries the parent to the reports afterwards.
  const [openingReports, setOpeningReports] = useState(false);
  const pendingReports = useRef<{ timer: number; cancelled: boolean } | null>(null);
  const { key: locationKey } = useLocation();
  useEffect(
    () => () => {
      const p = pendingReports.current;
      if (p) {
        p.cancelled = true;
        window.clearTimeout(p.timer);
        pendingReports.current = null;
      }
      setOpeningReports(false);
    },
    [locationKey, child.id],
  );
  // C3 FAM (R6 Minor 2): the class reports are a lazy page (App.tsx) and Carry waits at most 300 ms for the new page,
  // so on a cold chunk the first carry would land on nothing. C10 FAM (R13 section 5, the reports chunk on demand): the
  // page's code is no longer fetched on every visit to the home, only when the parent is about to open it (a pointer
  // over the row, pressing it, or focus), and the carry waits for it (at most REPORTS_WAIT_MS), so it still lands.
  // C11 FAM (R14 Minor 5): when the code is already here the carry is at once; while it waits the row is drawn busy.
  const lessons = byNewest(child.lessons);
  const latest = lessons[0] ?? null;
  const earlier = lessons.slice(1);
  const reportsTo = `/student/lesson-reports?student=${child.id}`;
  // C1 FAM: the tuition statement for this child; its month is the one the Tuition page opens on (this month).
  const tuitionTo = `/tuition?student=${child.id}`;
  const now = dayjs();
  const monthEn = now.format("MMMM YYYY");
  const monthVi = now.format("MM/YYYY");
  const given = givenName(child.full_name);
  const retryLabel = biText("home.retry");
  const retryingLabel = biText("home.retrying");

  /** A failed part: what could not be read, and that this page changed nothing (it cannot know more). */
  const failed = (k: FamilyCopyKey) => (
    <ErrorState
      title={<FamilyBi k={k} viClassName="text-hec-caption" />}
      body={<FamilyBi k="err.recordSafe" vars={{ name: given }} viClassName="text-hec-caption" />}
      retryLabel={retryLabel}
      retryingLabel={retryingLabel}
      onRetry={onRetry}
      retrying={retrying}
    />
  );

  // ---- the band: who, approved level or good news first, this week
  const levelLine = child.cefr ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <StatusBadge tone="brass" icon={GraduationCap} className="text-hec-small">
        {child.cefr}
      </StatusBadge>
      <span className="min-w-0 text-hec-small text-hec-ink-soft">
        <span lang="vi">
          {familyCopy["portrait.level"].vi}
          {child.cefrAt ? ` · ${fill(familyCopy["portrait.levelOn"].vi, { date: longVi(child.cefrAt) })}` : ""}
        </span>
        <span className="mt-0.5 block text-hec-caption text-hec-ink-faint">
          {familyCopy["portrait.level"].en}
          {child.cefrAt ? ` · ${fill(familyCopy["portrait.levelOn"].en, { date: longEn(child.cefrAt) })}` : ""}
        </span>
      </span>
    </div>
  ) : child.levelFailed ? (
    <p className="text-hec-small text-hec-ink-soft">
      <FamilyBi k="err.level" enClassName="mt-0.5 text-hec-caption text-hec-ink-faint" />
    </p>
  ) : !child.pointsFailed && child.total_points > 0 ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <StatusBadge tone="brass" icon={Award} className="text-hec-small">
        <FamilyBi k="portrait.goodNews.pointsBadge" vars={{ points: child.total_points.toLocaleString("en-US") }} inline />
      </StatusBadge>
      <span className="min-w-0 text-hec-small text-hec-ink-soft">
        <FamilyBi
          k={child.total_points === 1 ? "portrait.goodNews.pointsOne" : "portrait.goodNews.points"}
          vars={{ name: given, points: child.total_points.toLocaleString("en-US") }}
          enClassName="mt-0.5 text-hec-caption text-hec-ink-faint"
        />
      </span>
    </div>
  ) : !attendanceFailed && child.attendance.present > 0 ? (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <StatusBadge tone="success" icon={CalendarDays} className="text-hec-small">
        <FamilyBi k="portrait.goodNews.attendedBadge" vars={{ present: child.attendance.present }} inline />
      </StatusBadge>
      <span className="min-w-0 text-hec-small text-hec-ink-soft">
        <FamilyBi
          k={child.attendance.present === 1 ? "portrait.goodNews.attendedOne" : "portrait.goodNews.attended"}
          vars={{ name: given, present: child.attendance.present }}
          enClassName="mt-0.5 text-hec-caption text-hec-ink-faint"
        />
      </span>
    </div>
  ) : latest ? (
    <p className="text-hec-small text-hec-ink-soft">
      <FamilyBi k="portrait.goodNews.lesson" enClassName="mt-0.5 text-hec-caption text-hec-ink-faint" />
    </p>
  ) : (
    <p className="text-hec-small text-hec-ink-soft">
      <FamilyBi k="portrait.goodNews.ready" vars={{ name: given }} enClassName="mt-0.5 text-hec-caption text-hec-ink-faint" />
    </p>
  );

  const band = (
    // Round 5 (R4 Minor 9): no aria-label here; the article around the portrait carries the child's name and the
    // band's own heading names it, so two regions no longer share one name.
    <section className={cn(surfaceClass("raised", "lg"), "relative overflow-hidden")}>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-hec-brass-fill" />
      <div className="lg:grid lg:grid-cols-12 lg:gap-12">
        {/* Welcome: on the day's first arrival the avatar settles and the name rises once; every other visit it is there. */}
        <Welcome
          scope="family-home"
          userId={userId}
          as={headingLevel}
          className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-4 space-y-0 lg:col-span-7 lg:self-center"
          headingClassName={cn(NAME, "min-w-0 flex-1 font-display text-hec-display font-medium leading-[1.2] text-hec-ink")}
          mark={
            <Avatar className="h-14 w-14 shrink-0 border border-hec-line lg:h-16 lg:w-16">
              <AvatarImage src={child.avatar_url || undefined} alt="" />
              <AvatarFallback className="bg-hec-sunken font-display text-hec-h3 text-hec-ink-soft">{initials(child.full_name)}</AvatarFallback>
            </Avatar>
          }
          lines={[
            // C2 FAM (R5 Minor 7): the class reports' heading now carries the same name, so the name travels there.
            // A block, so the carried box is one piece however a long name wraps.
            <span key="name" className="block" style={carrying ? { viewTransitionName: carry(`child-${child.id}`) } : undefined}>
              {child.full_name}
            </span>,
          ]}
        >
          <div className="basis-full">{levelLine}</div>
        </Welcome>
        <ThisWeek
          fullName={child.full_name}
          latestLessonDate={latest?.lesson_date ?? null}
          attendance={attendanceFailed ? undefined : marks}
          mayBeShort={registerMayBeShort}
          shortCause={registerShortCause}
          className="mt-6 border-t border-hec-line pt-6 lg:col-span-5 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0"
        />
      </div>
    </section>
  );

  // ---- the latest lesson: a letter from the classroom
  const lessonPart = lessonsFailed ? (
    <Part eyebrow="sec.lesson" weight="lead" divided={false} title={familyCopy["lesson.title"].en} titleVi={familyCopy["lesson.title"].vi}>
      {failed("err.lessons")}
    </Part>
  ) : latest ? (
    <Part
      eyebrow="sec.lesson"
      weight="lead"
      divided={false}
      title={latest.title || familyCopy["lesson.title"].en}
      titleVi={latest.title ? undefined : familyCopy["lesson.title"].vi}
      fact={
        <p className="text-hec-small text-hec-ink-soft">
          <time dateTime={latest.lesson_date.slice(0, 10)} lang="vi">
            {fill(familyCopy["sec.lessonFact"].vi, { day: dayVi(latest.lesson_date) })}
          </time>
          <span className="mt-0.5 block text-hec-caption text-hec-ink-faint">
            {fill(familyCopy["sec.lessonFact"].en, { day: dayEn(latest.lesson_date) })}
          </span>
        </p>
      }
    >
      {latest.summary || latest.homework ? (
        <div className="space-y-6">
          {latest.summary ? <LessonNote id={`note-${child.id}`} summary={latest.summary} /> : null}
          {latest.homework ? (
            // set apart as something to do: a quiet card with the one brass rule on its edge. C10 FAM (R13 Minor 3): it was a
            // sunken well, and `--hec-sunken` is darker than the paper in dark (about 1.05:1), so the box vanished and
            // left loose text beside a bar. The card's surface and its hairline hold in both themes (light: a white card
            // on the linen page; dark: one step above the paper, edged).
            <div data-portrait-practice="" className="max-w-prose rounded-r-hec-md border border-l-2 border-hec-line border-l-hec-brass bg-hec-surface px-4 py-4 sm:px-6">
              <p className="flex items-center gap-2 text-hec-caption font-medium text-hec-ink-soft">
                <NotebookPen className="h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
                <span lang="vi">{familyCopy["sec.practice"].vi}</span>
                <span className="font-normal uppercase tracking-wider text-hec-ink-faint">· {familyCopy["sec.practice"].en}</span>
              </p>
              <p className="mt-3 whitespace-pre-line text-pretty text-hec-body leading-relaxed text-hec-ink">{latest.homework}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </Part>
  ) : (
    <Part eyebrow="sec.lesson" weight="lead" divided={false} title={familyCopy["lesson.title"].en} titleVi={familyCopy["lesson.title"].vi}>
      <EmptyState
        compact
        kind="none"
        title={<FamilyBi k="lesson.none" viClassName="font-sans text-hec-caption" />}
        body={<FamilyBi k="lesson.noneBody" viClassName="text-hec-caption" />}
      />
    </Part>
  );

  // ---- attendance: its period under the heading, its sentence first, then the compact strip and its key
  const attendancePart = (
    <Part
      title={familyCopy["att.title"].en}
      titleVi={familyCopy["att.title"].vi}
      fact={<FamilyBi k="sec.attendance" inline viClassName="text-hec-ink-faint" />}
    >
      {attendanceFailed ? (
        failed("err.register")
      ) : (
        <AttendanceStrip
          marks={marks}
          present={child.attendance.present}
          total={child.attendance.total}
          mayBeShort={registerMayBeShort}
          shortCause={registerShortCause}
          unmarked={registerUnmarked}
          unmarkedDates={registerUnmarkedDates}
          name={given}
        />
      )}
    </Part>
  );

  // ---- points: one short figure, its ladder below it ("Points level 4", never called "Level"), one action
  const pointsPart = (
    <Part weight="aside" divided="phone" title={familyCopy["portrait.pointsLabel"].en} titleVi={familyCopy["portrait.pointsLabel"].vi}>
      {child.pointsFailed ? (
        failed("err.points")
      ) : (
        <Stat
          label={<FamilyBi k="portrait.pointsPeriod" viClassName="text-hec-caption font-normal text-hec-ink-faint" />}
          value={child.total_points.toLocaleString("en-US")}
          unit={<FamilyBi k="portrait.pointsUnit" inline />}
          hint={child.level ? <FamilyBi k="portrait.pointsLevel" vars={{ level: child.level }} inline /> : undefined}
          action={{ label: biText("portrait.pointsOpen"), onClick: onOpenPoints }}
        />
      )}
    </Part>
  );

  // ---- the other pages: homework and daily reports for this child, tuition for the family (no amount is read here)
  // Round 5 (R4 Minor 7): one heading and the three rows; the eyebrow and the framing sentence went (four text levels
  // for three links). Each row still says what it opens.
  const pagesPart = (
    <Part
      weight="aside"
      title={familyCopy["sec.pagesTitle"].en}
      titleVi={familyCopy["sec.pagesTitle"].vi}
    >
      <ul className="divide-y divide-hec-line border-b border-hec-line">
        {/* C10 FAM (R13 section 5): the Homework row names the child it opens and selects him as it opens (onOpenHomework),
            so the homework shown is THIS child's, never the picker's question or another child's list. */}
        <PageRow
          to="/student/assignments"
          icon={NotebookPen}
          label="links.homework"
          note="links.homeworkNoteNamed"
          noteVars={{ en: { name: given }, vi: { name: given } }}
          onClick={() => onOpenHomework?.()}
        />
        <PageRow
          to={reportsTo}
          icon={ClipboardList}
          label="child.reports"
          busy={openingReports}
          onIntent={() => {
            void loadReportsCode();
          }}
          onClick={(e) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            // a second tap while the first one waits does not open the page twice
            if (pendingReports.current) return;
            const carryNow = () => {
              flushSync(() => setCarrying(true));
              carryNavigate(reportsTo);
            };
            // the page's code is already here (fetched on the intent before): carry at once
            if (reportsReady) {
              carryNow();
              return;
            }
            // else the row says it is opening, and the carry waits for the code, at most REPORTS_WAIT_MS; called off
            // (cancelled, timer cleared) by the effect above if the parent leaves first
            const p = { timer: 0, cancelled: false };
            const go = () => {
              if (p.cancelled || pendingReports.current !== p) return;
              window.clearTimeout(p.timer);
              pendingReports.current = null;
              setOpeningReports(false);
              carryNow();
            };
            pendingReports.current = p;
            setOpeningReports(true);
            p.timer = window.setTimeout(go, REPORTS_WAIT_MS);
            void loadReportsCode().then(go, go);
          }}
        />
        {/* The learning journey (owner, 7 Dec 2026): speaking, milestones and what a teacher checked, for this child. */}
        <PageRow
          to={`/student/journey?student=${child.id}`}
          icon={Sprout}
          label="links.journey"
          note="links.journeyNote"
          noteVars={{ en: { name: given }, vi: { name: given } }}
        />
        {/* Speaking games (owner, 10 Dec 2026): the parent opens them and hands the phone to this child. */}
        <PageRow
          to={`/student/games?student=${child.id}`}
          icon={Mic}
          label="links.games"
          note="links.gamesNote"
          noteVars={{ en: { name: given }, vi: { name: given } }}
        />
        {/* C1 FAM: the tuition row names its period and opens THIS child's statement (?student=, the same name the
            reports use); still no amount is read here. */}
        <PageRow
          to={tuitionTo}
          icon={Receipt}
          label="needs.tuitionMonth"
          labelVars={{ en: { month: monthEn }, vi: { month: monthVi } }}
          note="needs.tuitionMonthNote"
          noteVars={{ en: { name: given, month: monthEn }, vi: { name: given, month: monthVi } }}
        />
      </ul>
    </Part>
  );

  return (
    <article aria-label={child.full_name} className="min-w-0 space-y-8 lg:space-y-12">
      {alert}
      {band}
      <Split
        phoneOrder="main-first"
        ratio="8-4"
        asideLabel={biText("portrait.asideLabel", { name: child.full_name })}
        stickyAside
        main={
          <>
            {lessonPart}
            {attendancePart}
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
          </>
        }
        aside={
          <>
            {pointsPart}
            {pagesPart}
          </>
        }
      />
    </article>
  );
}
