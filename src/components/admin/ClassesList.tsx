import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ArchivedClassesSection } from "@/components/admin/class/ClassAdminActions";
import { ClassesDirectory } from "@/components/admin/people/ClassesDirectory";
import { readAllPages } from "@/components/admin/home/readAllPages";
import { rememberClassesDirectory } from "@/components/admin/class/returnPath";
import { useParamState } from "@/components/calendar/lib/searchState";

const readQuery = (raw: string | null) => raw ?? "";

export function ClassesList({ onCreate }: { onCreate?: () => void }) {
  // Aurelia C1: the search is in the address (?q=, replace), so a class opened from a filtered list and
  // left again (Back, or the class page's "Back to Classes") finds the list as it was, and a reload too.
  // It searches the rows already held (class or teacher name); nothing is fetched for it.
  const [query, setQuery] = useParamState<string>("q", readQuery, "");
  // The list as it is now is where "Back to Classes" goes, for this browser tab.
  const location = useLocation();
  useEffect(() => {
    rememberClassesDirectory(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search]);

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

  // The search kept in the address reaches the directory through these two props. ClassesDirectory
  // (src/components/admin/people, ADM-PEOPLE's file) takes them once the lead's edit lands (status file
  // C1-ADM-CLASSES, "Needs the lead" 1); until then it keeps its own search and ignores them, so this
  // file type-checks either way (a spread's extra properties are not an error). Once ClassesDirectory
  // takes them, they can be written as plain props.
  const searchInAddress: { query: string; onQueryChange: (next: string) => void } = {
    query,
    onQueryChange: setQuery,
  };

  return (
    <div className="space-y-6">
      <ClassesDirectory
        {...searchInAddress}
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
