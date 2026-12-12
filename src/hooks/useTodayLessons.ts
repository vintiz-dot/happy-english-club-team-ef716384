/**
 * The signed-in teacher's (or TA's) lessons on one day, in start order.
 *
 * The same two reads the dashboard and the classroom-tools Attendance card
 * each wrote for themselves: as a teacher, sessions.teacher_id = me; as a TA,
 * session_participants (participant_type teaching_assistant) = me. Now one
 * hook, one cache entry per day, and a failed read is an ERROR (isError), never
 * an empty day.
 *
 * Each row carries what the register sheet (AttendanceDrawer) needs to open:
 * id, date, times, status, class_id, teacher_id, class name.
 *
 * Read only.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { todayKey } from "@/lib/date";
import { one } from "@/lib/pgrst";

export interface DayLesson {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  class_id: string;
  teacher_id: string | null;
  class_name: string;
  /** The drawer reads `classes.name` in places; kept in that shape too. */
  classes: { id: string; name: string };
}

export const DAY_LESSONS_KEY = "teacher-lessons-on";

type StaffRoles = { teacherId: string | null; taId: string | null };

async function resolveStaffRoles(userId: string): Promise<StaffRoles> {
  const { data: teacher, error: tErr } = await supabase
    .from("teachers")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (tErr) throw tErr;

  const { data: ta, error: taErr } = await supabase
    .from("teaching_assistants")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (taErr) throw taErr;

  return { teacherId: teacher?.id ?? null, taId: ta?.id ?? null };
}

function toLesson(s: any): DayLesson | null {
  if (!s) return null;
  const cls = one(s.classes) as { id?: string; name?: string } | undefined;
  if (!cls?.id) return null;
  return {
    id: s.id,
    date: s.date,
    start_time: s.start_time,
    end_time: s.end_time,
    status: s.status,
    notes: s.notes ?? null,
    class_id: s.class_id ?? cls.id,
    teacher_id: s.teacher_id ?? null,
    class_name: cls.name || "Class",
    classes: { id: cls.id, name: cls.name || "Class" },
  };
}

/** `date` is YYYY-MM-DD; default today on the Bangkok clock. */
export function useTodayLessons(date?: string) {
  const { user } = useAuth();
  const userId = user?.id;
  const day = date ?? todayKey();
  return useQuery<DayLesson[]>({
    queryKey: [DAY_LESSONS_KEY, userId, day],
    enabled: !!userId,
    queryFn: async () => {
      const { teacherId, taId } = await resolveStaffRoles(userId as string);
      if (!teacherId && !taId) return [];

      const byId = new Map<string, DayLesson>();
      const add = (lesson: DayLesson | null) => {
        if (lesson && !byId.has(lesson.id)) byId.set(lesson.id, lesson);
      };

      if (teacherId) {
        const { data, error } = await supabase
          .from("sessions")
          .select("id, date, start_time, end_time, status, notes, class_id, teacher_id, classes!inner(id, name)")
          .eq("teacher_id", teacherId)
          .eq("date", day)
          .order("start_time", { ascending: true });
        if (error) throw error;
        for (const s of data || []) add(toLesson(s));
      }

      if (taId) {
        const { data, error } = await supabase
          .from("session_participants")
          .select("sessions!inner(id, date, start_time, end_time, status, notes, class_id, teacher_id, classes!inner(id, name))")
          .eq("teaching_assistant_id", taId)
          .eq("participant_type", "teaching_assistant")
          .eq("sessions.date", day);
        if (error) throw error;
        for (const sp of data || []) add(toLesson(one((sp as any).sessions)));
      }

      return [...byId.values()].sort((a, b) => a.start_time.localeCompare(b.start_time));
    },
  });
}
