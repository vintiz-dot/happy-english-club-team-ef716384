/**
 * This class's next lessons, with the TIME of each, above the class page's calendar (R7 TEACHER Major 3).
 *
 * Why: on the class page the week grid is narrow (Tue/Thu in a column of a few words) and its blocks drop the time to
 * fit; the class name and the teacher are known on this page, the time is what a teacher came for. So the first
 * screen says it in rows: day, time range, state, and the register when it can be opened. Read only: one read of
 * this class's sessions from today on, nothing written, no pay or register rule of its own (the state is the
 * day's `lessonState`, the register link is the day's `registerHref`).
 *
 * Four states: loading (skeleton rows), failed (said, with Try again; never "no lessons"), none (a plain sentence),
 * rows. A cancelled lesson stays in the list, worded as cancelled.
 */
import { useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, Section, SkeletonRows, StatusBadge, TextLink } from "@/components/aurelia";
import { dayjs, todayKey } from "@/lib/date";
import { registerHref } from "./day/LessonActions";
import { KIND_ICON } from "./day/DayTimeline";
import { lessonState, REGISTER_ACTIONS } from "./day/lessonState";

const HOW_MANY = 6;

interface ClassLesson {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
}

/** "Today", "Tomorrow", else "Tue 2 Dec". */
export function dayWord(date: string, today: string): string {
  if (date === today) return "Today";
  const tomorrow = dayjs(today).add(1, "day").format("YYYY-MM-DD");
  if (date === tomorrow) return "Tomorrow";
  return dayjs(date).format("ddd D MMM");
}

/** "17:30 – 18:30": one format for a time range on this page. */
export function timeRange(start: string, end: string): string {
  return `${start.slice(0, 5)} – ${end.slice(0, 5)}`;
}

export function ClassLessonsBlock({ classId }: { classId: string }) {
  const today = todayKey();
  const q = useQuery<ClassLesson[]>({
    queryKey: ["teacher-class-next-lessons", classId, today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("id, date, start_time, end_time, status")
        .eq("class_id", classId)
        .gte("date", today)
        .order("date", { ascending: true })
        .order("start_time", { ascending: true })
        .limit(HOW_MANY);
      if (error) throw error;
      return (data || []) as ClassLesson[];
    },
  });
  const now = dayjs();

  return (
    <Section title="Next lessons" size="md" divided={false} className="mb-4">
      {q.isLoading ? (
        <SkeletonRows rows={2} label="Loading the lessons" />
      ) : q.isError ? (
        <ErrorState
          title="The lessons could not be loaded"
          body="Nothing was changed. The calendar below may still show them."
          onRetry={() => { void q.refetch(); }}
          retrying={q.isFetching}
        />
      ) : !q.data || q.data.length === 0 ? (
        <EmptyState kind="none" compact title="No lessons coming up" body="Lessons appear here once they are on the timetable." />
      ) : (
        <ol aria-label="Next lessons of this class" className="divide-y divide-hec-line border-y border-hec-line">
          {q.data.map((lesson) => {
            const state = lessonState(lesson, now);
            const Icon = state.held ? CircleCheck : KIND_ICON[state.kind];
            const start = lesson.start_time.slice(0, 5);
            const end = lesson.end_time.slice(0, 5);
            return (
              <li key={lesson.id} className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto]">
                <p className="min-w-0 tabular-nums">
                  <span className="block text-hec-small text-hec-ink-soft">{dayWord(lesson.date, today)}</span>
                  <span className="block text-hec-body font-semibold text-hec-ink">
                    <time dateTime={`${lesson.date}T${start}`}>{start}</time>
                    {" – "}
                    <time dateTime={`${lesson.date}T${end}`}>{end}</time>
                  </span>
                </p>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <StatusBadge tone={state.tone} icon={Icon}>{state.word}</StatusBadge>
                </span>
                {state.registerOpen && state.kind !== "cancelled" ? (
                  <TextLink to={registerHref(lesson.id)} className="whitespace-nowrap sm:justify-self-end">
                    {state.held ? REGISTER_ACTIONS.check : REGISTER_ACTIONS.mark}
                  </TextLink>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}
