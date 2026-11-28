/**
 * The teacher's day as a vertical timeline: every lesson today, its time, its
 * class, its state as an icon and a word (a cancelled lesson stays visibly
 * cancelled and has no action), and its two real actions. Presentational.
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

export function DayTimeline({ lessons, now }: { lessons: DayTimelineLesson[]; now: Dayjs }) {
  return (
    <Timeline aria-label="Today's lessons">
      {lessons.map((lesson) => {
        const state = lessonState(lesson, now);
        // A held lesson that is still running reads "Register marked" but its marker shows it is now.
        const icon = state.word === "Register marked" ? CircleCheck : KIND_ICON[state.kind];
        return (
          <TimelineItem
            key={lesson.id}
            date={`${lesson.start_time.slice(0, 5)} – ${lesson.end_time.slice(0, 5)}`}
            dateTime={`${lesson.date}T${lesson.start_time.slice(0, 5)}`}
            title={lesson.class_name}
            tone={state.kind === "in_progress" ? "brass" : state.tone}
            body={
              <div className="space-y-1 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={state.tone} icon={icon}>
                    {state.word}
                  </StatusBadge>
                  {state.kind === "in_progress" && state.word !== "Register marked" && (
                    <span className="text-hec-small text-hec-ink-soft">Happening now</span>
                  )}
                </div>
                {state.kind === "cancelled" && (
                  <p>This lesson was cancelled, so there is no register to mark.</p>
                )}
              </div>
            }
            action={
              state.kind === "cancelled" ? undefined : (
                <LessonActions sessionId={lesson.id} state={state} className="pt-2" />
              )
            }
          />
        );
      })}
    </Timeline>
  );
}
