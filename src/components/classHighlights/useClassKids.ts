/**
 * The children enrolled in a class now (the ones a clip may name). Its own file so the card file only exports the card.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type EnrolledRow = { students: { id: string; full_name: string } };

export function useClassKids(classId: string) {
  return useQuery({
    queryKey: ["highlight-kids", classId],
    enabled: !!classId,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await supabase.from("enrollments").select("student_id, students!inner(id, full_name)")
        .eq("class_id", classId).lte("start_date", today).or(`end_date.is.null,end_date.gte.${today}`);
      const seen = new Map<string, string>();
      for (const r of (data ?? []) as unknown as EnrolledRow[]) seen.set(r.students.id, r.students.full_name);
      return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}
