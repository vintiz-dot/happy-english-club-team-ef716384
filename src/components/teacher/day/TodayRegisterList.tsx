/**
 * Today's registers, as large calm rows: the time in a fixed tabular column,
 * the class (never cut), the state in words with its icon, ONE action.
 *
 * Order (lead, round 3): finished lessons still not saved first (they are
 * late), then the one in progress, then those still to come; the saved and the
 * cancelled ones last, under "Done today", visibly done with a quiet check.
 *
 * Each row (but a cancelled one) is ONE button: on a phone the whole row is a
 * single thumb-reach target, and its action is a label inside it, never a
 * second button. Only the first register waiting gets the filled label, so the
 * page has one filled call to action. A cancelled lesson is visible, not a
 * button, and says there is no register.
 *
 * "Saved" is the lesson's own status (Held), the rule the register sheet uses.
 * The time a register was saved is not in today's lesson read, so it is not
 * shown (it would need a new read). Presentational; no animation.
 */
import { Ban, CircleCheck } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { KIND_ICON, type DayTimelineLesson } from "./DayTimeline";
import { lessonState, registerWaiting, type LessonState } from "./lessonState";

type Dayjs = ReturnType<typeof dayjs>;

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** The row grid, shared by every row so time, class, state and action line up. */
const ROW_GRID =
  "grid w-full grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-4 py-4 text-left sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:px-5 sm:py-5";

const PILL =
  "inline-flex min-h-hec-target items-center justify-center gap-2 rounded-hec-md px-4 text-hec-small font-semibold transition-colors duration-hec-1 ease-hec";

type Rank = 0 | 1 | 2 | 3 | 4 | 5;

/** Where a lesson sits in the list: lower first. */
function rankOf(state: LessonState): Rank {
  if (state.kind === "cancelled") return 5;
  if (state.held) return 4;
  if (state.kind === "unmarked") return 0;
  if (state.kind === "in_progress") return 1;
  if (state.kind === "upcoming") return 2;
  return 3; // a status this page does not know: after what is still to come, before what is done
}

/** The sentence beside the state, in plain words. */
function sentenceFor(lesson: DayTimelineLesson, state: LessonState): string {
  if (state.kind === "cancelled") return "No register for a cancelled lesson.";
  if (state.held) return state.registerOpen ? "Saved. You can still check or change the marks." : "Saved.";
  if (state.kind === "unmarked") return `Finished at ${lesson.end_time.slice(0, 5)}. Not saved yet.`;
  if (state.kind === "in_progress") {
    return state.registerOpen ? "Register open now. Not saved yet." : `Register opens at ${state.opensAt}.`;
  }
  if (state.kind === "upcoming") return `Register opens at ${state.opensAt}.`;
  return state.registerOpen ? "Register open." : "Register closed.";
}

/** The row's one action, as words (the whole row is the button). */
function actionFor(state: LessonState): string {
  if (state.held) return state.registerOpen ? "Check marks" : "View marks";
  if (registerWaiting(state)) return "Mark attendance";
  return "View class";
}

export function TodayRegisterList<T extends DayTimelineLesson>({
  lessons,
  now,
  onOpen,
}: {
  lessons: T[];
  now: Dayjs;
  onOpen: (lesson: T) => void;
}) {
  // A stable sort by rank keeps start order inside each group (the read is already in start order).
  const rows = lessons
    .map((lesson, i) => ({ lesson, i, state: lessonState(lesson, now) }))
    .sort((a, b) => rankOf(a.state) - rankOf(b.state) || a.i - b.i);
  const todo = rows.filter((r) => rankOf(r.state) < 4);
  const done = rows.filter((r) => rankOf(r.state) >= 4);
  // The one filled label on the page: the first register waiting.
  const firstWaitingId = rows.find((r) => registerWaiting(r.state))?.lesson.id ?? null;

  const renderRow = ({ lesson, state }: { lesson: T; state: LessonState }) => {
    const cancelled = state.kind === "cancelled";
    const Icon = cancelled ? Ban : state.held ? CircleCheck : KIND_ICON[state.kind];
    const action = actionFor(state);
    const filled = lesson.id === firstWaitingId;
    const waiting = registerWaiting(state);

    const time = (
      <span className="self-start pt-0.5 tabular-nums">
        <span className="block text-hec-body font-semibold text-hec-ink">{lesson.start_time.slice(0, 5)}</span>
        <span className="block text-hec-small text-hec-ink-soft">to {lesson.end_time.slice(0, 5)}</span>
      </span>
    );
    const body = (
      <span className="min-w-0 space-y-1.5">
        <span className="block min-w-0 whitespace-normal break-words text-balance text-hec-body font-semibold text-hec-ink [hyphens:none]">
          {lesson.class_name}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusBadge tone={state.held ? "success" : state.tone} icon={Icon}>
            {state.held ? "Saved" : state.word}
          </StatusBadge>
          <span className="text-hec-small text-hec-ink-soft">{sentenceFor(lesson, state)}</span>
        </span>
      </span>
    );

    if (cancelled) {
      return (
        <li key={lesson.id}>
          <div className={ROW_GRID}>
            {time}
            {body}
            <span className="col-start-2 text-hec-small text-hec-ink-soft sm:col-start-auto sm:text-right">No register</span>
          </div>
        </li>
      );
    }

    return (
      <li key={lesson.id}>
        <button
          type="button"
          onClick={() => onOpen(lesson)}
          aria-label={`${lesson.class_name}, ${lesson.start_time.slice(0, 5)} to ${lesson.end_time.slice(0, 5)}. ${state.held ? "Saved" : state.word}. ${action}`}
          className={cn(ROW_GRID, "group transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60", FOCUS)}
        >
          {time}
          {body}
          <span
            aria-hidden="true"
            className={cn(
              PILL,
              "col-start-2 w-full sm:col-start-auto sm:w-auto",
              filled
                ? "bg-hec-action text-hec-on-action group-hover:bg-hec-action/90"
                : waiting
                  ? "border border-hec-line-strong bg-hec-raised text-hec-ink group-hover:bg-hec-sunken"
                  : "text-hec-ink-soft group-hover:text-hec-ink",
            )}
          >
            {action}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-8">
      {todo.length > 0 && (
        <ul className="divide-y divide-hec-line overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface">
          {todo.map(renderRow)}
        </ul>
      )}
      {done.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">Done today</h3>
          <ul className="divide-y divide-hec-line overflow-hidden rounded-hec-lg border border-hec-line">
            {done.map(renderRow)}
          </ul>
        </div>
      )}
    </div>
  );
}
