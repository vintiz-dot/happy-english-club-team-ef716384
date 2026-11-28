/**
 * The teacher's day: every lesson today in start order, each on ONE row grid
 * so the columns line up down the page: the time (fixed width, tabular), then
 * the class (never cut), its state as an icon and a word, and its actions as
 * quiet buttons. A cancelled lesson stays visibly cancelled and has no action.
 *
 * The lesson the NOW / NEXT card is about (`focusId`) is marked here with its
 * state and "Shown in the card above", WITHOUT its buttons: they are in the
 * card, and the page keeps one filled primary (R1 review, Major 6; R2 Minor 9:
 * "now" is said once, by the badge).
 *
 * A plain ordered list rather than the aurelia Timeline: the Timeline puts the
 * time above the title, and the lead asked for a fixed time column with the
 * class, state and actions aligned beside it (round 3). Presentational.
 */
import { Ban, CircleCheck, CircleDot, Clock, TriangleAlert, type LucideIcon } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { LessonActions } from "./LessonActions";
import { lessonState, type DayLessonLike, type LessonKind } from "./lessonState";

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

export function DayTimeline({
  lessons,
  now,
  focusId,
}: {
  lessons: DayTimelineLesson[];
  now: Dayjs;
  /** The lesson shown in the NOW / NEXT card: its row has no buttons. */
  focusId?: string | null;
  /** Kept for callers; the row no longer repeats the card's label (the badge already says it). */
  focusLabel?: string;
}) {
  return (
    <ol aria-label="Today's lessons" className="divide-y divide-hec-line border-y border-hec-line">
      {lessons.map((lesson) => {
        const state = lessonState(lesson, now);
        const isFocus = !!focusId && lesson.id === focusId;
        const cancelled = state.kind === "cancelled";
        // A held lesson that is still running reads "Lesson held".
        const icon = state.held ? CircleCheck : KIND_ICON[state.kind];
        return (
          <li
            key={lesson.id}
            aria-current={isFocus ? "true" : undefined}
            className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-4 py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)]"
          >
            <p className="pt-0.5 tabular-nums">
              <time dateTime={`${lesson.date}T${lesson.start_time.slice(0, 5)}`} className="block text-hec-body font-semibold text-hec-ink">
                {lesson.start_time.slice(0, 5)}
              </time>
              <span className="block text-hec-small text-hec-ink-soft">to {lesson.end_time.slice(0, 5)}</span>
            </p>
            <div className="min-w-0 space-y-2">
              <h3 className="min-w-0 whitespace-normal break-words text-balance text-hec-body font-semibold text-hec-ink [hyphens:none]">
                {lesson.class_name}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <StatusBadge tone={state.tone} icon={icon}>
                  {state.word}
                </StatusBadge>
                {isFocus ? (
                  <span className="text-hec-small text-hec-ink-soft">Shown in the card above</span>
                ) : cancelled ? (
                  <span className="text-hec-small text-hec-ink-soft">No register to mark.</span>
                ) : null}
              </div>
              {!cancelled && !isFocus && (
                <LessonActions sessionId={lesson.id} state={state} emphasis="secondary" />
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
