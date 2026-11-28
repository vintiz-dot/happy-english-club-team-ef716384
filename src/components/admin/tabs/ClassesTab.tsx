import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClassForm } from "@/components/admin/ClassForm";
import { ArchivedClassesSection } from "@/components/admin/class/ClassAdminActions";
import { ClassesDirectory } from "@/components/admin/people/ClassesDirectory";
import { CreateDialog } from "@/components/admin/people/CreateDialog";
import { Page, PageHeader } from "@/components/aurelia";

const ClassesTab = () => {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);

  // Real-time subscription for enrollment changes
  useEffect(() => {
    const channel = supabase
      .channel('classes-enrollments-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'enrollments',
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["classes"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const { data: classes, isLoading, isError, isFetching, refetch } = useQuery({
    // Its own key (Aurelia ADM r2, ruling 3): rows with counts, not another reader's shape.
    // invalidateQueries({ queryKey: ["classes"] }) still refreshes it by prefix.
    queryKey: ["classes", "tab"],
    queryFn: async () => {
      const { data: classesData, error: classesError } = await supabase
        .from("classes")
        .select("*")
        .eq("is_active", true)
        .order("name");

      if (classesError) throw classesError;

      // Fetch only active enrollments (end_date IS NULL)
      const { data: enrollmentCounts, error: enrollmentError } = await supabase
        .from("enrollments")
        .select("class_id")
        .is("end_date", null);

      if (enrollmentError) throw enrollmentError;

      // Count active enrollments per class
      const countByClass = (enrollmentCounts || []).reduce((acc, e) => {
        acc[e.class_id] = (acc[e.class_id] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      // Merge counts into classes
      return (classesData || []).map(cls => ({
        ...cls,
        activeEnrollmentCount: countByClass[cls.id] || 0
      }));
    },
  });

  return (
    <Page variant="wide">
      <PageHeader
        eyebrow="Curriculum"
        title="Classes"
        description="Every active class with its teacher's timetable slots, how many children are enrolled, and the session rate."
        meta={
          classes && !isLoading ? (
            <span>
              {classes.length} active {classes.length === 1 ? "class" : "classes"}
            </span>
          ) : undefined
        }
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            New class
          </Button>
        }
      />

      <div className="space-y-6">
        <ClassesDirectory
          rows={classes?.map((cls) => ({
            id: cls.id,
            name: cls.name,
            students: cls.activeEnrollmentCount,
            rate: cls.session_rate_vnd,
            scheduleTemplate: cls.schedule_template,
            defaultSessionLengthMinutes: cls.default_session_length_minutes,
          }))}
          isLoading={isLoading}
          isError={isError}
          isFetching={isFetching}
          onRetry={() => void refetch()}
          onCreate={() => setCreating(true)}
          showStudents
        />

        <ArchivedClassesSection />
      </div>

      <CreateDialog
        open={creating}
        onOpenChange={setCreating}
        title="New class"
        description="Name the class, choose its teacher and add its weekly sessions."
      >
        <ClassForm
          embedded
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ["classes"] });
            setCreating(false);
          }}
        />
      </CreateDialog>
    </Page>
  );
};

export default ClassesTab;
