/**
 * Today's registers, as a list: one large row per lesson, the class name never
 * cut, the time, the state as an icon and a word, and what tapping it does.
 * A cancelled lesson stays visible and is not a button. Presentational: the
 * page owns the data and opens the register sheet. No animation.
 */
import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { KIND_ICON, type DayTimelineLesson } from "./DayTimeline";
import { lessonState } from "./lessonState";

type Dayjs = ReturnType<typeof dayjs>;

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export function TodayRegisterList<T extends DayTimelineLesson>({
  lessons,
  now,
  onOpen,
}: {
  lessons: T[];
  now: Dayjs;
  onOpen: (lesson: T) => void;
}) {
  return (
    <ul className="divide-y divide-hec-line rounded-hec-lg border border-hec-line bg-hec-surface">
      {lessons.map((lesson) => {
        const state = lessonState(lesson, now);
        const Icon = state.word === "Register marked" ? KIND_ICON.held : KIND_ICON[state.kind];
        const cancelled = state.kind === "cancelled";
        const hint = cancelled
          ? "No register for a cancelled lesson"
          : state.word === "Register marked"
            ? state.registerOpen
              ? "Open to check or change the marks"
              : "Open to see the marks"
            : state.registerOpen
              ? "Open to mark attendance"
              : state.window.notYet
                ? `Register opens at ${state.opensAt}`
                : "Open to see the register";
        const content = (
          <>
            <span className="w-28 shrink-0 pt-0.5 text-hec-body font-semibold tabular-nums text-hec-ink">
              {lesson.start_time.slice(0, 5)}
              <span className="block text-hec-small font-normal text-hec-ink-soft">
                to {lesson.end_time.slice(0, 5)}
              </span>
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block min-w-0 whitespace-normal break-words text-balance text-hec-body font-semibold text-hec-ink [hyphens:none]">
                {lesson.class_name}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={state.tone} icon={Icon}>
                  {state.word}
                </StatusBadge>
                <span className="text-hec-small text-hec-ink-soft">{hint}</span>
              </span>
            </span>
            {!cancelled && (
              <ChevronRight aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-hec-ink-faint" />
            )}
          </>
        );
        return (
          <li key={lesson.id}>
            {cancelled ? (
              <div className="flex min-h-hec-target items-start gap-3 px-4 py-4 opacity-80">{content}</div>
            ) : (
              <button
                type="button"
                onClick={() => onOpen(lesson)}
                className={cn(
                  "flex min-h-hec-target w-full items-start gap-3 px-4 py-4 text-left transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60",
                  FOCUS,
                )}
              >
                {content}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
