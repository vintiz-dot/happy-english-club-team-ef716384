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

      // Lead teacher classes
      const { data: teacher } = await supabase
        .from("teachers")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();

      if (teacher?.id) {
        const { data: sessions } = await supabase
          .from("sessions")
          .select("class_id")
          .eq("teacher_id", teacher.id);
        sessions?.forEach((s: any) => s.class_id && ids.add(s.class_id));
      }

      // TA classes
      const { data: ta } = await supabase
        .from("teaching_assistants")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();

      if (ta?.id) {
        const { data: parts } = await supabase
          .from("session_participants")
          .select("sessions!inner(class_id)")
          .eq("teaching_assistant_id", ta.id)
          .eq("participant_type", "teaching_assistant");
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
