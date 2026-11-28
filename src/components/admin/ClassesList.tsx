import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArchivedClassesSection } from "@/components/admin/class/ClassAdminActions";
import { ClassesDirectory } from "@/components/admin/people/ClassesDirectory";

export function ClassesList({ onCreate }: { onCreate?: () => void }) {
  const { data: classes, isLoading, isError, isFetching, refetch } = useQuery({
    // Its own key (Aurelia ADM r2, ruling 3): rows with the teacher's name, not another reader's shape.
    // invalidateQueries({ queryKey: ["classes"] }) still refreshes it by prefix.
    queryKey: ["classes", "list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select(`
          *,
          teachers:default_teacher_id(full_name)
        `)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="space-y-6">
      <ClassesDirectory
        rows={classes?.map((cls: any) => ({
          id: cls.id,
          name: cls.name,
          teacher: cls.teachers?.full_name ?? null,
          rate: cls.session_rate_vnd,
          scheduleTemplate: cls.schedule_template,
          defaultSessionLengthMinutes: cls.default_session_length_minutes,
        }))}
        isLoading={isLoading}
        isError={isError}
        isFetching={isFetching}
        onRetry={() => void refetch()}
        onCreate={onCreate}
        showTeacher
      />

      <ArchivedClassesSection />
    </div>
  );
}
