/**
 * This class's next lessons, with the TIME of each, above the class page's calendar (R7 TEACHER Major 3).
 *
 * Why: on the class page the week grid is narrow (Tue/Thu in a column of a few words) and its blocks drop the time to
 * fit; the class name and the teacher are known on this page, the time is what a teacher came for. So the first
 * screen says it in rows: day, time range, state, and the register when it can be opened. Read only: one read of
 * this class's sessions from today on, nothing written here, no pay or register rule of its own (the state is the
 * day's `lessonState`).
 *
 * C5 (R8-TEACHER Major N1):
 *   - The read sits under the day lessons' key (`DAY_LESSONS_KEY`), which the register's save refreshes, so a row
 *     says "Lesson held" as soon as the save is through, wherever on this page it was made. Its key was its own, and
 *     the row kept "Register not marked" beside the toast "Register saved" for up to a minute.
 *   - "Mark attendance" opens the register here, the same sheet as the week grid below (`AttendanceDrawer`, with its
 *     toast), instead of leaving for the attendance page: one act, one route, one confirmation on this screen.
 *
 * C6 (R9-TEACHER N3): the row says what this device knows about the register's save, in the home's and the
 * attendance page's words (useRegisterNotes): "Not saved" with "Open and try again", "N changes not saved" with "Finish
 * marking", "Still saving". A failed save is no longer hidden here once its toast has gone.
 *
 * Four states: loading (skeleton rows), failed (said, with Try again; never "no lessons"), none (a plain sentence),
 * rows. A cancelled lesson stays in the list, worded as cancelled.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, Section, SkeletonRows, StatusBadge, TextLink } from "@/components/aurelia";
import AttendanceDrawer from "@/components/admin/class/AttendanceDrawer";
import { DAY_LESSONS_KEY } from "@/hooks/useTodayLessons";
import { dayjs, todayKey } from "@/lib/date";
import { KIND_ICON } from "./day/DayTimeline";
import { RegisterNoteBadge, useRegisterNotes } from "./day/RegisterNote";
import { lessonState, REGISTER_ACTIONS } from "./day/lessonState";

const HOW_MANY = 6;

/** The columns the register sheet reads from a lesson (the day lists' own: useTodayLessons), on this class's rows. */
const LESSON_SELECT = "id, date, start_time, end_time, status, notes, class_id, teacher_id, classes(id, name)";

interface ClassLesson {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  class_id: string;
  teacher_id: string | null;
  /** The joined class: an object, or a one-item array, as PostgREST returns it. */
  classes: { id: string; name: string } | Array<{ id: string; name: string }> | null;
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

/** The lesson as the register sheet takes it: the day lists' shape (class_name and classes beside the row). */
function forRegister(lesson: ClassLesson) {
  const cls = Array.isArray(lesson.classes) ? lesson.classes[0] ?? null : lesson.classes;
  return { ...lesson, class_name: cls?.name ?? "Class", classes: cls ?? { id: lesson.class_id, name: "Class" } };
}

export function ClassLessonsBlock({ classId }: { classId: string }) {
  const today = todayKey();
  const [open, setOpen] = useState<ClassLesson | null>(null);
  const q = useQuery<ClassLesson[]>({
    // Under the day lessons' key: AttendanceDrawer's save (and its teacher swap, cancel and move) invalidates
    // [DAY_LESSONS_KEY], so this list follows the register (N1). The second part keeps it apart from the day's own
    // lists ([DAY_LESSONS_KEY, userId, day]).
    queryKey: [DAY_LESSONS_KEY, "class-next", classId, today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select(LESSON_SELECT)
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
  // This device's word on each register's save, as the home and the attendance page read it (no read). A register
  // that has closed is not asked to save kept marks.
  const notes = useRegisterNotes(
    (q.data ?? []).map((l) => l.id),
    (id) => {
      const l = q.data?.find((x) => x.id === id);
      return !!l && lessonState(l, now).registerOpen;
    },
  );
  // The open sheet follows the row as the read refreshes it (a lesson cancelled meanwhile is said so in the sheet);
  // the row pressed is kept only while the list no longer holds it. One object while the row is the same, so the
  // sheet is not handed a new lesson on every render.
  const openRow = open ? q.data?.find((lesson) => lesson.id === open.id) ?? open : null;
  const sheetSession = useMemo(() => (openRow ? forRegister(openRow) : null), [openRow]);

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
                  {notes[lesson.id] && <RegisterNoteBadge note={notes[lesson.id]} lessonId={lesson.id} />}
                </span>
                {state.registerOpen && state.kind !== "cancelled" ? (
                  // The same register sheet as the week grid below, opened here (N1); focus comes back to this button
                  // when it closes.
                  <TextLink onClick={() => setOpen(lesson)} className="whitespace-nowrap sm:justify-self-end">
                    {notes[lesson.id]?.action ?? (state.held ? REGISTER_ACTIONS.check : REGISTER_ACTIONS.mark)}
                  </TextLink>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
      {sheetSession ? <AttendanceDrawer session={sheetSession} onClose={() => setOpen(null)} /> : null}
    </Section>
  );
}
