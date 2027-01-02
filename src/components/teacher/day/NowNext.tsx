/**
 * NOW / NEXT: the answer to "what needs me now?", the hero of the teacher's
 * home. One lesson (pickFocus decides which), its time, its state in words and
 * its ONE filled action (registerWindow decides whether the register can be
 * marked). Everything else on the page is quieter.
 *
 * Composition: the class name is the page's second serif (after the page
 * title); the time is large sans tabular figures. The action sits under the
 * lesson, on the lesson's own left edge (on a phone a full-width button within
 * a thumb's reach): one reading line down the card, the buttons and the links
 * under them starting at the same edge (C2 TCH, R5 Minor 10: right-aligned
 * buttons left the card's left half empty at 1280). It moves to the card's
 * right edge, level with the time, only from `2xl`, so the class name keeps
 * the card's width (the lead's bd8af35d).
 *
 * Motion: none on arrival. When the lesson's state changes while the page is
 * open (it starts, its register opens, it is saved) the state fades in once
 * (StateChange, 200 ms, off at reduced motion) and a screen reader hears it.
 *
 * Beside the state, what this device knows about the register's save (C1
 * TCH-DAY): saving, still saving, not saved, changes kept, saved at; the
 * register button follows that note's own action ("Open and try again",
 * "Finish marking"), as the attendance page does. Under the actions, when the
 * page passes them, four quiet links that carry this lesson's class (and the
 * lesson itself where the page takes it) to its other places: the roster, the
 * lesson deck, resources (the leaderboard in its place while the lesson runs)
 * and homework to grade (C2 TCH, R5 Major 3; quietLinks.ts builds them and
 * says why four, R10 N2). The page leaves them out for a teaching assistant,
 * who sees what they saw before.
 * Presentational: the page passes the lessons.
 */
import { useRef } from "react";
import { Link } from "react-router-dom";
import { StatusBadge, Surface, TextLink } from "@/components/aurelia";
import { LiveDot } from "@/components/fx/LiveDot";
import { NowLine } from "@/components/fx/NowLine";
import { dayjs } from "@/lib/date";
import { RollCallLessonAction } from "@/components/voiceRollCall/RollCallLessonAction";
import { LessonActions } from "./LessonActions";
import { KIND_ICON, type DayTimelineLesson } from "./DayTimeline";
import { StateChange } from "./StateChange";
import { RegisterNoteBadge } from "./RegisterNote";
import { pickFocus, type LessonState, type RegisterNote } from "./lessonState";
import { QUIET_LINKS_GRID, type LessonLink } from "./quietLinks";

export type { LessonLink } from "./quietLinks";

type Dayjs = ReturnType<typeof dayjs>;

const LINK =
  "inline-flex min-h-hec-target items-center font-medium text-hec-ink underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

// A quiet line for the end of the teaching day, by the Hanoi hour.
function endOfDayLine(hour: number): string {
  if (hour < 12) return "No more classes today. The rest of your morning is yours.";
  if (hour < 17) return "No more classes today. Enjoy your afternoon.";
  return "No more classes today. Have a good evening.";
}

export function NowNext<T extends DayTimelineLesson>({
  lessons,
  now,
  notes,
  linksFor,
}: {
  lessons: T[];
  now: Dayjs;
  /** What this device knows about each register's save, by lesson id (useRegisterNotes). */
  notes?: Record<string, RegisterNote>;
  /** Quiet links for the hero lesson (its class's materials, homework, ...), from its state; none when null. */
  linksFor?: (lesson: T, state: LessonState) => LessonLink[] | null;
}) {
  const focus = pickFocus(lessons, now);
  // The state shown when the card mounted: a later, different state is announced once.
  const stateKey = focus ? `${focus.lesson.id}:${focus.state.held ? "held" : focus.state.kind}:${focus.state.registerOpen ? "open" : "shut"}` : "none";
  const firstKey = useRef(stateKey);
  const changed = firstKey.current !== stateKey;
  // When only the register opened (same lesson, same state), say that, not the unchanged state word (R4 Minor 7).
  const onlyRegisterOpened =
    changed && firstKey.current.endsWith(":shut") && stateKey === `${firstKey.current.slice(0, -":shut".length)}:open`;

  if (!focus) {
    const allCancelled = lessons.length > 0 && lessons.every((l) => l.status === "Canceled");
    return (
      <Surface tone="sunken" padding="md">
        <p className="text-hec-body text-hec-ink-soft">
          {allCancelled
            ? `Today's ${lessons.length === 1 ? "lesson was" : "lessons were"} cancelled, so there is no register to mark. `
            : lessons.length === 0
              ? "No lessons today. "
              : `${endOfDayLine(now.tz().hour())} `}
          <Link to="/schedule" className={LINK}>
            See the schedule
          </Link>
        </p>
      </Surface>
    );
  }

  const { lesson, state, label } = focus;
  const live = state.kind === "in_progress";
  const countdown =
    state.minutesToStart !== null && state.minutesToStart >= 1 && state.minutesToStart <= 60
      ? `Starts in ${state.minutesToStart} minute${state.minutesToStart === 1 ? "" : "s"}`
      : null;
  const Icon = state.held ? KIND_ICON.held : KIND_ICON[state.kind];
  const start = lesson.start_time.slice(0, 5);
  const end = lesson.end_time.slice(0, 5);
  const headingId = `now-${lesson.id}`;
  const note = notes?.[lesson.id];
  const links = state.kind === "cancelled" ? null : linksFor?.(lesson, state) ?? null;

  return (
    <Surface as="section" tone="raised" padding="md" className="hec-ink-panel relative overflow-hidden border-transparent shadow-hec-3" aria-labelledby={headingId}>
      {/* Said once when the state changes while the page is open (never on arrival). */}
      <span aria-live="polite" aria-atomic="true" className="sr-only">
        {changed ? `${lesson.class_name}: ${onlyRegisterOpened ? "register open" : state.word}` : ""}
      </span>
      <div className="flex flex-col gap-5 2xl:flex-row 2xl:items-end 2xl:justify-between 2xl:gap-8">
        <div className="min-w-0 flex-1 space-y-2">
          <p className="flex items-center gap-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
            {live && <LiveDot />}
            {label}
          </p>
          <h2
            id={headingId}
            className="min-w-0 whitespace-normal break-words text-balance font-display text-hec-h1 font-medium text-hec-ink [hyphens:none]"
          >
            {lesson.class_name}
          </h2>
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-hec-h2 font-semibold tabular-nums text-hec-ink">
              <time dateTime={`${lesson.date}T${start}`}>{start}</time>
              <span className="text-hec-ink-soft"> – </span>
              <time dateTime={`${lesson.date}T${end}`}>{end}</time>
            </span>
            {countdown && <span className="text-hec-small tabular-nums text-hec-ink-soft">{countdown}</span>}
          </p>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StateChange stateKey={stateKey}>
              <StatusBadge tone={state.tone} icon={Icon}>
                {state.word}
              </StatusBadge>
            </StateChange>
            {note && <RegisterNoteBadge note={note} lessonId={lesson.id} />}
          </span>
          {note?.sentence && <p className="text-pretty text-hec-small text-hec-ink-soft">{note.sentence}</p>}
          {!state.registerOpen && state.window.notYet && !state.held && (
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              The register opens at {state.opensAt}, 5 minutes after the lesson starts.
            </p>
          )}
        </div>
        {/* The page's one filled button lives here; the timeline below repeats this lesson without its buttons. */}
        <div className="flex flex-col gap-1 sm:shrink-0 2xl:items-end">
          <LessonActions sessionId={lesson.id} state={state} note={note} emphasis="primary" stretch className="2xl:justify-end" />
          {/* Four links, always (quietLinks.ts): two rows of two below xl, one row of four from xl, so none stands
              alone and the card keeps R9's height at 1024 (R10 N2). The daily voice reading, when there is one, is
              its own line under them, never a fifth cell. */}
          {links && links.length > 0 && (
            <>
              <p className={QUIET_LINKS_GRID}>
                {links.map((l) => (
                  <TextLink key={l.to} to={l.to}>
                    {l.label}
                  </TextLink>
                ))}
              </p>
              <RollCallLessonAction sessionId={lesson.id} state={state} emphasis="primary" />
            </>
          )}
        </div>
      </div>
      {live && <NowLine start={lesson.start_time} end={lesson.end_time} />}
    </Surface>
  );
}
