/**
 * The teacher's day as a timeline read at arm's length: every lesson today in
 * start order, each on ONE row grid with fixed edges down the page:
 *
 *   time (tabular, one left edge) | class and its state (second edge) | action (right edge)
 *
 * From `sm` the action sits in the third column, so a row is one line of
 * height (R3 review, Finding 12: the attendance list's grid); on a phone it
 * drops under the class, still on the class's edge. The state is a word with
 * its icon and tone (never colour alone). A cancelled lesson stays visibly
 * cancelled and has no action.
 *
 * The lesson the NOW / NEXT card is about (`focusId`) keeps its row and state
 * and says "Shown above" where its buttons would be: the card holds them, and
 * the page keeps one filled primary.
 *
 * A plain ordered list rather than the aurelia Timeline: the Timeline puts the
 * time above the title, and the day needs the time column beside it.
 * Presentational.
 */
import { Ban, CircleCheck, CircleDot, Clock, TriangleAlert, type LucideIcon } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { LessonActions } from "./LessonActions";
import { StateChange } from "./StateChange";
import { RegisterNoteBadge } from "./RegisterNote";
import { REGISTER_WORDS, lessonState, type DayLessonLike, type LessonKind, type RegisterNote } from "./lessonState";

type Dayjs = ReturnType<typeof dayjs>;

export const KIND_ICON: Record<LessonKind, LucideIcon> = {
  cancelled: Ban,
  held: CircleCheck,
  in_progress: CircleDot,
  unmarked: TriangleAlert,
  upcoming: Clock,
  other: CircleDot,
};

export interface DayTimelineLesson extends DayLessonLike {
  class_name: string;
}

/**
 * The row grid: time | class + state | action. Shared shape with the attendance page's list. The class
 * column keeps at least 10rem from `sm`, so two quiet buttons wrap inside the action column instead of
 * squeezing a class name into a column of letters.
 */
const ROW =
  "grid grid-cols-[4.25rem_minmax(0,1fr)] items-start gap-x-4 gap-y-2 py-3 sm:grid-cols-[5.5rem_minmax(10rem,1fr)_auto] sm:items-center";

export function DayTimeline({
  lessons,
  now,
  focusId,
  notes,
}: {
  lessons: DayTimelineLesson[];
  now: Dayjs;
  /** The lesson shown in the NOW / NEXT card: its row has no buttons. */
  focusId?: string | null;
  /** What this device knows about each register's save, by lesson id (useRegisterNotes): beside the state. */
  notes?: Record<string, RegisterNote>;
}) {
  return (
    <ol aria-label="Today's lessons" className="divide-y divide-hec-line border-y border-hec-line">
      {lessons.map((lesson) => {
        const state = lessonState(lesson, now);
        const isFocus = !!focusId && lesson.id === focusId;
        const cancelled = state.kind === "cancelled";
        // A held lesson that is still running reads as saved too.
        const icon = state.held ? CircleCheck : KIND_ICON[state.kind];
        const start = lesson.start_time.slice(0, 5);
        const end = lesson.end_time.slice(0, 5);
        return (
          <li key={lesson.id} aria-current={isFocus ? "true" : undefined} className={ROW}>
            <p className="tabular-nums sm:self-center">
              <time dateTime={`${lesson.date}T${start}`} className="block text-hec-body font-semibold text-hec-ink">
                {start}
              </time>
              <span className="block text-hec-small text-hec-ink-soft">
                <span aria-hidden="true">– </span><span className="sr-only">to </span><time dateTime={`${lesson.date}T${end}`}>{end}</time>
              </span>
            </p>
            <div className="min-w-0 space-y-1">
              <h3 className="min-w-0 whitespace-normal break-words text-balance text-hec-body font-semibold text-hec-ink [hyphens:none]">
                {lesson.class_name}
              </h3>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {/* Remembered per lesson (the attendance page's rows share it): a change fades in once, never on a revisit. */}
                <StateChange stateKey={`${state.held ? "held" : state.kind}:${state.registerOpen ? "open" : "shut"}`} memoryId={`lesson:${lesson.id}`}>
                  <StatusBadge tone={state.tone} icon={icon}>
                    {state.word}
                  </StatusBadge>
                </StateChange>
                {notes?.[lesson.id] && <RegisterNoteBadge note={notes[lesson.id]} lessonId={lesson.id} />}
              </span>
            </div>
            <div className="col-start-2 min-w-0 sm:col-start-auto sm:justify-self-end">
              {isFocus ? (
                <p className="text-hec-small text-hec-ink-soft sm:text-right">Shown above</p>
              ) : cancelled ? (
                <p className="text-hec-small text-hec-ink-soft sm:text-right">{REGISTER_WORDS.noRegister}</p>
              ) : (
                <LessonActions sessionId={lesson.id} state={state} note={notes?.[lesson.id]} emphasis="secondary" className="sm:justify-end" />
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
