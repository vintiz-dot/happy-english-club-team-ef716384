import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArchivedClassesSection } from "@/components/admin/class/ClassAdminActions";
import { ClassesDirectory } from "@/components/admin/people/ClassesDirectory";
import { readAllPages } from "@/components/admin/home/readAllPages";

export function ClassesList({ onCreate }: { onCreate?: () => void }) {
  const { data: classes, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["classes", "directory"],
    queryFn: async () => {
      const [classResult, enrolmentResult] = await Promise.all([
        readAllPages((from, to) => supabase.from("classes")
          .select("id, name, session_rate_vnd, schedule_template, default_session_length_minutes, teachers:default_teacher_id(full_name)")
          .eq("is_active", true)
          .order("name").order("id")
          .range(from, to)),
        readAllPages((from, to) => supabase.from("enrollments")
          .select("class_id").is("end_date", null)
          .order("id").range(from, to)),
      ]);
      if (classResult.error) throw classResult.error;
      if (enrolmentResult.error) throw enrolmentResult.error;

      // Open enrolment rows include later starts, as the directory's column specifies.
      const openCounts = new Map<string, number>();
      for (const row of enrolmentResult.data ?? []) {
        openCounts.set(row.class_id, (openCounts.get(row.class_id) ?? 0) + 1);
      }
      return (classResult.data ?? []).map((cls) => ({
        id: cls.id,
        name: cls.name,
        teacher: cls.teachers?.full_name ?? null,
        students: openCounts.get(cls.id) ?? 0,
        rate: cls.session_rate_vnd,
        scheduleTemplate: cls.schedule_template,
        defaultSessionLengthMinutes: cls.default_session_length_minutes,
      }));
    },
  });

  return (
    <div className="space-y-6">
      <ClassesDirectory
        rows={classes}
        isLoading={isLoading}
        isError={isError}
        isFetching={isFetching}
        onRetry={() => void refetch()}
        onCreate={onCreate}
        showTeacher
        showStudents
      />

      <ArchivedClassesSection />
    </div>
  );
}
