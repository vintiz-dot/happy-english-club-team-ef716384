/**
 * The classes whose homework this teacher (or TA) grades, and what "to grade" counts: ONE definition for the
 * grading list (HomeworkGradingList) and the teacher home's "N to grade" (C2 TCH, R5 Minor 1 and
 * QA-ENGINEERING-2 item 3: the home counted the active roster and cover classes, and the list's chip counted
 * video work too, so "1 to grade" on the home opened a list that said 2).
 *
 * The class read is the grading list's own, moved here (the same tables, filters and cache key; a teacher's
 * sessions are now read in pages of 1,000 so none are lost past the server's row limit), so the home and the list
 * share one request. A failed read throws (an error state), never "no classes".
 *
 * Kept apart from HomeworkGradingList so the home does not load the grading panel to count.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/** The cache key of the class read (the grading list's, unchanged). */
export const GRADING_CLASS_IDS_KEY = "homework-grading-class-ids";

/**
 * A submission whose homework is video homework (only a read that selects `homeworks.submission_type` knows;
 * elsewhere false). Video work is graded in the video review, never in the text panel, and is not counted as
 * "to grade" anywhere (it is counted as videos to review).
 */
export function isVideoWork(submission: any): boolean {
  return submission?.homeworks?.submission_type === "video";
}

/**
 * The classes whose homework this teacher (or TA) grades. The same reads as before; a failed read throws (an
 * error state) instead of reading as "no classes" and so "nothing to grade".
 */
export async function fetchGradingClassIds(userId: string): Promise<string[]> {
  const { data: teacher, error: teacherError } = await supabase
    .from("teachers")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (teacherError) throw teacherError;

  const { data: ta, error: taError } = await supabase
    .from("teaching_assistants")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (taError) throw taError;

  if (!teacher && !ta) return [];

  const PAGE = 1000;
  const ids = new Set<string>();

  if (teacher) {
    // Read in pages of 1,000 (the server's row limit): one read answered at most 1,000 sessions, so a teacher with
    // more lost the classes of the rest, and their work was neither listed nor counted (C2 TCH code review: the
    // home's "N to grade" and its "All graded" Seal now rest on this read). Same table, column and filter; only
    // paged, in a stable order, until a page comes back short.
    for (let from = 0; ; from += PAGE) {
      const { data: page, error } = await supabase
        .from("sessions")
        .select("class_id")
        .eq("teacher_id", teacher.id)
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      for (const s of page || []) if (s.class_id) ids.add(s.class_id);
      if (!page || page.length < PAGE) break;
    }
  }

  if (ta) {
    // Paged like the teacher's sessions above (same table, columns and filters).
    for (let from = 0; ; from += PAGE) {
      const { data: spData, error } = await supabase
        .from("session_participants")
        .select("sessions!inner(class_id)")
        .eq("teaching_assistant_id", ta.id)
        .eq("participant_type", "teaching_assistant")
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      for (const sp of (spData || []) as any[]) if (sp.sessions?.class_id) ids.add(sp.sessions.class_id);
      if (!spData || spData.length < PAGE) break;
    }

    const { data: standing, error: ctaError } = await (supabase as any)
      .from("class_teaching_assistants")
      .select("class_id")
      .eq("teaching_assistant_id", ta.id);
    if (ctaError) throw ctaError;
    for (const row of standing || []) if (row.class_id) ids.add(row.class_id);
  }

  return Array.from(ids);
}

/** The grading class ids of the person signed in (one cached read, shared by the list and the home). */
export function useGradingClassIds() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [GRADING_CLASS_IDS_KEY, user?.id],
    queryFn: () => fetchGradingClassIds(user!.id),
    enabled: !!user,
  });
}
