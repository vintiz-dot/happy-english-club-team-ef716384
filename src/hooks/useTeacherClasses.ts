/**
 * The signed-in teacher's (or TA's) classes: ONE read, cached.
 *
 * A wrapper around fetchAccessibleClasses (src/lib/teacherAccess.ts), which
 * mirrors is_teacher_of_class: the roster (permanent) plus current cover
 * (bounded window, cancelled lessons excluded). It replaces the dashboard's
 * re-derivations from session rows, one of which read every session the
 * teacher ever had with no limit and so lost classes past PostgREST's
 * 1000-row cap.
 *
 * The key starts with "teacher-active-classes" on purpose: TeacherClassDetail
 * reads that cache for the class name while the class page loads (the Carry
 * from the dashboard), and it expects an array of { id, name }.
 *
 * Read only. Since 29 Nov 2026 fetchAccessibleClasses THROWS on a failed read,
 * so a failed roster or cover read is this query's error state, never a shorter
 * list (this note used to say the opposite).
 */
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { fetchAccessibleClasses, type AccessibleClass } from "@/lib/teacherAccess";

export const TEACHER_CLASSES_KEY = "teacher-active-classes";

export function useTeacherClasses() {
  const { user } = useAuth();
  const userId = user?.id;
  return useQuery<AccessibleClass[]>({
    queryKey: [TEACHER_CLASSES_KEY, "accessible", userId],
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const classes = await fetchAccessibleClasses(userId as string);
      return [...classes].sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}
