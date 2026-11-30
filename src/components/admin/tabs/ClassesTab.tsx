import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClassForm } from "@/components/admin/ClassForm";
import { ClassesList } from "@/components/admin/ClassesList";
import { CreateDialog } from "@/components/admin/people/CreateDialog";
import { Page, PageHeader } from "@/components/aurelia";
import { returnState } from "@/components/admin/class/returnPath";

const ClassesTab = () => {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  // Enrolment changes offers the way back to this list as it is now (its search kept): Aurelia C1.
  const location = useLocation();
  const here = `${location.pathname}${location.search}`;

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

  return (
    <Page variant="wide">
      <PageHeader
        title="Classes"
        // Round 3 (ruling M1c): the count is open enrolments (no end date yet), so the header says that,
        // not "enrolled now"; a class's own page gives the dated "enrolled today".
        description="Every active class with its weekly timetable, its open enrolments (not yet ended, later starts included) and the session rate."
        actions={
          <>
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              New class
            </Button>
            <Button asChild variant="outline">
              <Link to="/classes" state={returnState(here, "Classes")}>Enrolment changes</Link>
            </Button>
          </>
        }
      />

      <ClassesList onCreate={() => setCreating(true)} />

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
