/**
 * The classes whose homework this teacher (or TA) grades, and what "to grade" counts: ONE definition for the
 * grading list (HomeworkGradingList) and the teacher home's "N to grade" (C2 TCH, R5 Minor 1 and
 * QA-ENGINEERING-2 item 3: the home counted the active roster and cover classes, and the list's chip counted
 * video work too, so "1 to grade" on the home opened a list that said 2).
 *
 * The class read is the grading list's own, moved here unchanged (the same reads, the same cache key), so the
 * home and the list share one request. A failed read throws (an error state), never "no classes".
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
  // Try teacher first
  const { data: teacher, error: teacherError } = await supabase
    .from("teachers")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (teacherError) throw teacherError;

  if (teacher) {
    const { data: teacherSessionsData, error } = await supabase
      .from("sessions")
      .select("class_id")
      .eq("teacher_id", teacher.id);
    if (error) throw error;
    return Array.from(new Set(teacherSessionsData?.map((s) => s.class_id) || []));
  }

  // Try TA
  const { data: ta, error: taError } = await supabase
    .from("teaching_assistants")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (taError) throw taError;

  if (!ta) return [];

  const { data: spData, error } = await supabase
    .from("session_participants")
    .select("sessions!inner(class_id)")
    .eq("teaching_assistant_id", ta.id)
    .eq("participant_type", "teaching_assistant");
  if (error) throw error;

  return Array.from(new Set((spData || []).map((sp: any) => sp.sessions?.class_id).filter(Boolean))) as string[];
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
