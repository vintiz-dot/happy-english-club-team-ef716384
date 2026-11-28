/**
 * The teacher's day as a vertical timeline: every lesson today, its time, its
 * class, its state as an icon and a word (a cancelled lesson stays visibly
 * cancelled and has no action), and its actions as quiet buttons.
 *
 * The lesson the NOW / NEXT card is about (`focusId`) is marked as that lesson
 * here, in words, WITHOUT its buttons: they are in the card above, and the page
 * keeps one filled primary (R1 review, Major 6). Presentational.
 */
import { Ban, CircleCheck, CircleDot, Clock, TriangleAlert, type LucideIcon } from "lucide-react";
import { StatusBadge, Timeline, TimelineItem } from "@/components/aurelia";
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
  focusLabel,
}: {
  lessons: DayTimelineLesson[];
  now: Dayjs;
  /** The lesson shown in the NOW / NEXT card: its row has no buttons. */
  focusId?: string | null;
  /** The card's label ("Now", "Next", "Still to mark", "Last lesson"), said on the row. */
  focusLabel?: string;
}) {
  return (
    <Timeline aria-label="Today's lessons">
      {lessons.map((lesson) => {
        const state = lessonState(lesson, now);
        const isFocus = !!focusId && lesson.id === focusId;
        // A held lesson that is still running reads "Lesson held" but its marker shows it is now.
        const icon = state.held ? CircleCheck : KIND_ICON[state.kind];
        return (
          <TimelineItem
            key={lesson.id}
            date={`${lesson.start_time.slice(0, 5)} – ${lesson.end_time.slice(0, 5)}`}
            dateTime={`${lesson.date}T${lesson.start_time.slice(0, 5)}`}
            title={lesson.class_name}
            tone={state.kind === "in_progress" ? "brass" : state.tone}
            aria-current={isFocus ? "true" : undefined}
            body={
              <div className="space-y-1 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={state.tone} icon={icon}>
                    {state.word}
                  </StatusBadge>
                  {state.kind === "in_progress" && !state.held && (
                    <span className="text-hec-small text-hec-ink-soft">Happening now</span>
                  )}
                  {isFocus && (
                    <span className="text-hec-small font-medium text-hec-ink">
                      {focusLabel ? `${focusLabel} · ` : ""}shown in the card above
                    </span>
                  )}
                </div>
                {state.kind === "cancelled" && (
                  <p>This lesson was cancelled, so there is no register to mark.</p>
                )}
              </div>
            }
            action={
              state.kind === "cancelled" || isFocus ? undefined : (
                <LessonActions sessionId={lesson.id} state={state} emphasis="secondary" className="pt-2" />
              )
            }
          />
        );
      })}
    </Timeline>
  );
}
