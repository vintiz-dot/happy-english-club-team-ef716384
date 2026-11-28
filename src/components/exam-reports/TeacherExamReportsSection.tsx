import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ExamReportsManager } from "@/components/exam-reports/ExamReportsManager";
import { ErrorState, SkeletonRows } from "@/components/aurelia";

/**
 * Wraps ExamReportsManager for teachers / TAs:
 * automatically restricts class options to those they teach.
 */
export function TeacherExamReportsSection() {
  const { user } = useAuth();

  const { data: staffClassIds, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["teacher-class-ids", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const ids = new Set<string>();

      // Every read throws on failure (R2 ruling M3), so isError can fire: a failed
      // read is an error with Retry, never "no classes" (which used to list every report).

      // Lead teacher classes
      const { data: teacher, error: teacherError } = await supabase
        .from("teachers")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (teacherError) throw teacherError;

      if (teacher?.id) {
        const { data: sessions, error: sessionsError } = await supabase
          .from("sessions")
          .select("class_id")
          .eq("teacher_id", teacher.id);
        if (sessionsError) throw sessionsError;
        sessions?.forEach((s: any) => s.class_id && ids.add(s.class_id));
      }

      // TA classes
      const { data: ta, error: taError } = await supabase
        .from("teaching_assistants")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (taError) throw taError;

      if (ta?.id) {
        const { data: parts, error: partsError } = await supabase
          .from("session_participants")
          .select("sessions!inner(class_id)")
          .eq("teaching_assistant_id", ta.id)
          .eq("participant_type", "teaching_assistant");
        if (partsError) throw partsError;
        parts?.forEach((p: any) => p.sessions?.class_id && ids.add(p.sessions.class_id));
      }

      return Array.from(ids);
    },
  });

  if (isLoading) {
    return <SkeletonRows rows={3} figure={false} label="Loading your classes" />;
  }

  // A failed read of the teacher's classes must not turn into "no classes"
  // (the list below would then read as unfiltered), so it stops here.
  if (isError) {
    return (
      <ErrorState
        title="Your classes could not be loaded"
        body="Nothing was changed. The exam reports are not shown until your classes are known."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  return (
    <ExamReportsManager
      staffClassIds={staffClassIds || []}
      isAdmin={false}
      currentUserId={user?.id}
      pageHeading
    />
  );
}
