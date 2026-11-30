import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import {
  EmptyState,
  ErrorState,
  Money,
  RowActions,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  StatusBadge,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";

interface TeacherProfileClassesProps {
  teacherId: string;
}

/**
 * The classes a teacher leads (default teacher) and the ones they cover now and then.
 * One read, shared by this tab and by the profile page's header (same query key,
 * so the two never fetch twice).
 */
export function useTeacherClassRoles(teacherId: string, enabled: boolean = true) {
  return useQuery({
    queryKey: ["teacher-class-roles", teacherId],
    // Aurelia C1: the profile header asks only once the teacher itself has loaded (as before).
    enabled,
    queryFn: async () => {
      // Get classes where teacher is default
      const { data: defaultClasses, error: defaultError } = await supabase
        .from("classes")
        .select("*")
        .eq("default_teacher_id", teacherId)
        .eq("is_active", true);

      if (defaultError) throw defaultError;

      // Get classes where teacher has sessions (adhoc)
      const { data: sessions, error: sessionsError } = await supabase
        .from("sessions")
        .select("class_id, classes!inner(id, name, is_active)")
        .eq("teacher_id", teacherId);

      if (sessionsError) throw sessionsError;

      // Find adhoc classes (where teacher has sessions but is not default)
      const adhocClassIds = new Set(
        sessions
          .filter((s: any) => !defaultClasses?.some((c) => c.id === s.class_id))
          .map((s: any) => s.class_id)
      );

      const { data: adhocClasses, error: adhocError } = await supabase
        .from("classes")
        .select("*")
        .in("id", Array.from(adhocClassIds))
        .eq("is_active", true);

      if (adhocError) throw adhocError;

      return {
        default: defaultClasses || [],
        adhoc: adhocClasses || [],
      };
    },
  });
}

function ClassRoleList({ classes, role, caption }: { classes: any[]; role: string; caption: string }) {
  return (
    <>
      <div className="hidden sm:block">
        <Table caption={caption}>
          <Thead>
            <tr>
              <Th>Class</Th>
              <Th>Role</Th>
              <Th numeric>Session rate</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </Thead>
          <Tbody>
            {classes.map((cls: any) => (
              <Tr key={cls.id}>
                <Td>{cls.name}</Td>
                <Td>
                  <StatusBadge tone="neutral" icon={null}>
                    {role}
                  </StatusBadge>
                </Td>
                <TdNum>
                  <Money amount={cls.session_rate_vnd} /> / session
                </TdNum>
                <Td>
                  <RowActions>
                    <Button asChild variant="outline" size="sm">
                      <Link to={`/admin/classes/${cls.id}`}>Open class</Link>
                    </Button>
                  </RowActions>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </div>
      <RowList className="sm:hidden">
        {classes.map((cls: any) => (
          <RowItem
            key={cls.id}
            title={cls.name}
            to={`/admin/classes/${cls.id}`}
            trailing={
              <StatusBadge tone="neutral" icon={null}>
                {role}
              </StatusBadge>
            }
            fields={[{ label: "Session rate", value: <Money amount={cls.session_rate_vnd} />, numeric: true }]}
          />
        ))}
      </RowList>
    </>
  );
}

export function TeacherProfileClasses({ teacherId }: TeacherProfileClassesProps) {
  const { data: classRoles, isLoading, isError, refetch, isFetching } = useTeacherClassRoles(teacherId);

  if (isLoading) return <SkeletonRows rows={3} label="Loading the classes" />;

  if (isError) {
    return (
      <ErrorState
        title="The classes could not be loaded"
        body="Nothing was changed."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  return (
    <div className="space-y-10">
      <Section
        title="Default teacher"
        description="Classes where this teacher is the primary instructor"
        divided={false}
        size="md"
      >
        {classRoles?.default && classRoles.default.length > 0 ? (
          <ClassRoleList classes={classRoles.default} role="Default" caption="Classes this teacher leads" />
        ) : (
          <EmptyState kind="none" compact title="Not a default teacher" body="This teacher does not lead any class." />
        )}
      </Section>

      <Section
        title="Adhoc coverage"
        description="Classes where this teacher covers sessions occasionally"
        size="md"
      >
        {classRoles?.adhoc && classRoles.adhoc.length > 0 ? (
          <ClassRoleList classes={classRoles.adhoc} role="Adhoc" caption="Classes this teacher covers" />
        ) : (
          <EmptyState kind="none" compact title="No adhoc coverage" body="This teacher has not covered another teacher's class." />
        )}
      </Section>
    </div>
  );
}
