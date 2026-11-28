/**
 * NOW / NEXT: the one lesson that needs the teacher, with its one true primary
 * action (pickFocus decides which lesson; registerWindow decides whether the
 * register can be marked). Presentational: the page passes the lessons.
 */
import { Link } from "react-router-dom";
import { StatusBadge, Surface } from "@/components/aurelia";
import { LiveDot } from "@/components/fx/LiveDot";
import { NowLine } from "@/components/fx/NowLine";
import { dayjs } from "@/lib/date";
import { LessonActions } from "./LessonActions";
import { KIND_ICON, type DayTimelineLesson } from "./DayTimeline";
import { pickFocus } from "./lessonState";

type Dayjs = ReturnType<typeof dayjs>;

const LINK =
  "inline-flex min-h-hec-target items-center font-medium text-hec-ink underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

// A quiet line for the end of the teaching day, by the Hanoi hour.
function endOfDayLine(hour: number): string {
  if (hour < 12) return "No more classes today. The rest of your morning is yours.";
  if (hour < 17) return "No more classes today. Enjoy your afternoon.";
  return "No more classes today. Have a good evening.";
}

export function NowNext({ lessons, now }: { lessons: DayTimelineLesson[]; now: Dayjs }) {
  const focus = pickFocus(lessons, now);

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

  return (
    <Surface tone="raised" padding="md" className="relative overflow-hidden" aria-label={`${label}: ${lesson.class_name}`}>
      <div className="flex flex-col gap-4">
        <div className="min-w-0 space-y-1">
          <p className="flex items-center gap-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
            {live && <LiveDot />}
            {label}
          </p>
          <h2 className="min-w-0 whitespace-normal break-words text-balance font-display text-hec-h1 font-medium text-hec-ink [hyphens:none]">
            {lesson.class_name}
          </h2>
          <p className="text-hec-body tabular-nums text-hec-ink-soft">
            {lesson.start_time.slice(0, 5)} – {lesson.end_time.slice(0, 5)}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <StatusBadge tone={state.tone} icon={Icon}>
              {state.word}
            </StatusBadge>
            {countdown && <span className="text-hec-small text-hec-ink-soft">{countdown}</span>}
          </div>
          {!state.registerOpen && state.window.notYet && !state.held && (
            <p className="pt-1 text-hec-small text-hec-ink-soft">
              The register opens at {state.opensAt}, 5 minutes after the lesson starts.
            </p>
          )}
        </div>
        {/* The page's one filled button lives here; the timeline below repeats this lesson without its buttons. */}
        <LessonActions sessionId={lesson.id} state={state} emphasis="primary" stretch />
      </div>
      {live && <NowLine start={lesson.start_time} end={lesson.end_time} />}
    </Surface>
  );
}
