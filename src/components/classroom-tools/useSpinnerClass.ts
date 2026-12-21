/**
 * The Spinner's class: which class it opens on, and who is in it.
 *
 * Which class: the teacher's lesson in progress (pickFocus "Now"), else today's lesson the teacher's day is
 * about (one still to mark, the next one, the last one held). Without a lesson today the teacher picks a class
 * (fetchAccessibleClasses, the same gate as Team maker) or keeps typing their own list.
 *
 * Who: for the lesson the wheel opened on, the children marked Present or Late in THAT lesson's register;
 * for any other class, today's Present/Late marks in that class. When nobody is marked yet, everyone enrolled
 * now, and the card says so. While a lesson is live and its register is still empty the list is read again
 * every 30 seconds, so marking the register switches the wheel to who is present without reopening it.
 *
 * Reads go through the teacher's own session, so RLS decides what they see. Names stay in memory.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dayjs, todayKey } from "@/lib/date";
import { one } from "@/lib/pgrst";
import { fetchAccessibleClasses } from "@/lib/teacherAccess";
import { useTodayLessons } from "@/hooks/useTodayLessons";
import { pickFocus } from "@/components/teacher/day/lessonState";
import { inTheRoom, toSpinnerStudents, type SpinnerSource, type SpinnerStudent } from "./spinnerNames";

// student_nicknames is newer than the generated types.
const db = supabase as any;

export interface SpinnerLesson {
  sessionId: string;
  classId: string;
  className: string;
  /** In progress now. */
  live: boolean;
}

/** The lesson the Spinner opens on, or null when the teacher has none today. */
export function useSpinnerLesson(): { lesson: SpinnerLesson | null; ready: boolean } {
  const day = useTodayLessons();
  const focus = day.data ? pickFocus(day.data, dayjs()) : null;
  return {
    ready: !day.isPending,
    lesson: focus
      ? {
          sessionId: focus.lesson.id,
          classId: focus.lesson.class_id,
          className: focus.lesson.class_name,
          live: focus.state.kind === "in_progress",
        }
      : null,
  };
}

export function useSpinnerClasses() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["spinner-classes", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => (user ? fetchAccessibleClasses(user.id) : []),
  });
}

export interface SpinnerPool {
  students: SpinnerStudent[];
  from: SpinnerSource;
}

/**
 * The children of one class. `sessionId` narrows "present" to that one lesson (the lesson in progress);
 * without it, any of the class's lessons today.
 */
export function useSpinnerPool(classId: string | null, sessionId: string | null, live: boolean) {
  const today = todayKey();
  return useQuery({
    queryKey: ["spinner-pool", classId, sessionId, today],
    enabled: !!classId,
    staleTime: 15_000,
    // Live and nobody marked yet: look again, so the register's marks reach the wheel by themselves.
    refetchInterval: (q) => (live && (q.state.data as SpinnerPool | undefined)?.from === "roster" ? 30_000 : false),
    queryFn: async (): Promise<SpinnerPool> => {
      let sessionIds: string[] = [];
      if (sessionId) {
        sessionIds = [sessionId];
      } else {
        const { data: sessions, error } = await supabase
          .from("sessions")
          .select("id")
          .eq("class_id", classId!)
          .eq("date", today)
          .neq("status", "Canceled");
        if (error) throw error;
        sessionIds = (sessions ?? []).map((s) => s.id);
      }

      let rows: { id: string; name: string; avatarUrl: string | null }[] = [];
      let from: SpinnerSource = "roster";
      if (sessionIds.length > 0) {
        const { data: marks, error } = await supabase
          .from("attendance")
          .select("status, students!inner(id, full_name, avatar_url)")
          .in("session_id", sessionIds);
        if (error) throw error;
        for (const m of marks ?? []) {
          const s = one(m.students) as { id?: string; full_name?: string; avatar_url?: string | null } | null;
          if (s?.id && inTheRoom(m.status)) rows.push({ id: s.id, name: s.full_name ?? "", avatarUrl: s.avatar_url ?? null });
        }
        if (rows.length > 0) from = "present";
      }

      if (from === "roster") {
        const { data: enrolled, error } = await supabase
          .from("enrollments")
          .select("students!inner(id, full_name, is_active, avatar_url)")
          .eq("class_id", classId!)
          .lte("start_date", today)
          .or(`end_date.is.null,end_date.gte.${today}`);
        if (error) throw error;
        rows = [];
        for (const e of enrolled ?? []) {
          const s = one(e.students) as { id?: string; full_name?: string; is_active?: boolean; avatar_url?: string | null } | null;
          if (s?.id && s.is_active !== false) rows.push({ id: s.id, name: s.full_name ?? "", avatarUrl: s.avatar_url ?? null });
        }
      }

      // Class nicknames for the wedges. A failed read only costs the short names, never the wheel.
      const nicknames = new Map<string, string[]>();
      const ids = [...new Set(rows.map((r) => r.id))];
      if (ids.length > 0) {
        const { data: nicks } = await db
          .from("student_nicknames")
          .select("student_id, nickname")
          .in("student_id", ids)
          .order("created_at");
        for (const n of (nicks ?? []) as { student_id: string; nickname: string }[]) {
          nicknames.set(n.student_id, [...(nicknames.get(n.student_id) ?? []), n.nickname]);
        }
      }

      return { students: toSpinnerStudents(rows, nicknames), from };
    },
  });
}
