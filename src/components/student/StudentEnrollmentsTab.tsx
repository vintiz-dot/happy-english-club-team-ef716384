import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Settings, Plus } from "lucide-react";
import { ModifyEnrollmentModal } from "@/components/admin/ModifyEnrollmentModal";
import { EnrollStudentDialog } from "@/components/admin/EnrollStudentDialog";
import { useAuth } from "@/hooks/useAuth";
import {
  EmptyState,
  ErrorState,
  RowActions,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { shortDate } from "@/components/admin/profile/profileKit";

interface StudentEnrollmentsTabProps {
  studentId: string;
}

function discountWords(enrollment: any): string | null {
  if (!enrollment.discount_type) return null;
  return `${enrollment.discount_cadence} discount: ${enrollment.discount_value}${
    enrollment.discount_type === "percent" ? "%" : " VND"
  }`;
}

export function StudentEnrollmentsTab({ studentId }: StudentEnrollmentsTabProps) {
  const { user, role } = useAuth();
  const [modifyingEnrollment, setModifyingEnrollment] = useState<any>(null);
  const [enrollDialogOpen, setEnrollDialogOpen] = useState(false);

  const {
    data: enrollments,
    refetch,
    isLoading,
    isError,
    isFetching,
  } = useQuery({
    queryKey: ["student-enrollments", studentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(`
          *,
          students(id, full_name),
          classes(id, name)
        `)
        .eq("student_id", studentId)
        .order("start_date", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const { data: pauseWindows } = useQuery({
    queryKey: ["pause-windows", studentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pause_windows")
        .select(`
          *,
          classes(name)
        `)
        .eq("student_id", studentId)
        .order("from_date", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const isAdmin = role === "admin";
  const active = (enrollments ?? []).filter((e) => !e.end_date);
  const past = (enrollments ?? []).filter((e) => e.end_date);

  return (
    <div className="space-y-10">
      <Section
        title="Active enrollments"
        divided={false}
        action={
          isAdmin ? (
            <Button onClick={() => setEnrollDialogOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Enroll in a class
            </Button>
          ) : undefined
        }
      >
        {isLoading ? (
          <SkeletonRows rows={3} label="Loading the enrollments" />
        ) : isError ? (
          <ErrorState
            title="The enrollments could not be loaded"
            body="Nothing was changed."
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : active.length === 0 ? (
          <EmptyState kind="none" compact title="No active enrollments" body="This child is not in a class now." />
        ) : (
          <>
            <div className="hidden sm:block">
              <Table caption="Active enrollments">
                <Thead>
                  <tr>
                    <Th>Class</Th>
                    <Th>Started</Th>
                    <Th>Discount</Th>
                    {isAdmin ? (
                      <Th>
                        <span className="sr-only">Actions</span>
                      </Th>
                    ) : null}
                  </tr>
                </Thead>
                <Tbody>
                  {active.map((enrollment) => (
                    <Tr key={enrollment.id}>
                      <Td>{enrollment.classes?.name || "Class"}</Td>
                      <Td className="tabular-nums">{shortDate(enrollment.start_date)}</Td>
                      <Td>
                        {discountWords(enrollment) ? (
                          <span className="tabular-nums">{discountWords(enrollment)}</span>
                        ) : (
                          <span className="text-hec-ink-faint">None</span>
                        )}
                      </Td>
                      {isAdmin ? (
                        <Td>
                          <RowActions>
                            <Button variant="outline" size="sm" onClick={() => setModifyingEnrollment(enrollment)}>
                              <Settings className="h-4 w-4" aria-hidden="true" />
                              Modify
                            </Button>
                          </RowActions>
                        </Td>
                      ) : null}
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
            <RowList className="sm:hidden">
              {active.map((enrollment) => (
                <RowItem
                  key={enrollment.id}
                  title={enrollment.classes?.name || "Class"}
                  fields={[
                    { label: "Started", value: shortDate(enrollment.start_date), numeric: true },
                    ...(discountWords(enrollment) ? [{ label: "Discount", value: discountWords(enrollment) }] : []),
                  ]}
                  actions={
                    isAdmin ? (
                      <Button variant="outline" size="sm" onClick={() => setModifyingEnrollment(enrollment)}>
                        <Settings className="h-4 w-4" aria-hidden="true" />
                        Modify
                      </Button>
                    ) : undefined
                  }
                />
              ))}
            </RowList>
          </>
        )}
      </Section>

      {past.length > 0 && (
        <Section title="Past enrollments" size="md">
          <div className="hidden sm:block">
            <Table caption="Past enrollments">
              <Thead>
                <tr>
                  <Th>Class</Th>
                  <Th>From</Th>
                  <Th>To</Th>
                  <Th>State</Th>
                </tr>
              </Thead>
              <Tbody>
                {past.map((enrollment) => (
                  <Tr key={enrollment.id}>
                    <Td>{enrollment.classes?.name || "Class"}</Td>
                    <Td className="tabular-nums">{shortDate(enrollment.start_date)}</Td>
                    <Td className="tabular-nums">{shortDate(enrollment.end_date)}</Td>
                    <Td>
                      <StatusBadge>Ended</StatusBadge>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <RowList className="sm:hidden">
            {past.map((enrollment) => (
              <RowItem
                key={enrollment.id}
                title={enrollment.classes?.name || "Class"}
                trailing={<StatusBadge>Ended</StatusBadge>}
                fields={[
                  { label: "From", value: shortDate(enrollment.start_date), numeric: true },
                  { label: "To", value: shortDate(enrollment.end_date), numeric: true },
                ]}
              />
            ))}
          </RowList>
        </Section>
      )}

      {pauseWindows && pauseWindows.length > 0 && (
        <Section title="Pause history" size="md">
          <ul className="divide-y divide-hec-line">
            {pauseWindows.map((pause) => (
              <li key={pause.id} className="space-y-1 py-3 first:pt-0">
                <p className="whitespace-normal break-words text-hec-body font-medium text-hec-ink">
                  {pause.classes?.name || "Class"}
                </p>
                <p className="text-hec-small tabular-nums text-hec-ink-soft">
                  Paused {shortDate(pause.from_date)} to {shortDate(pause.to_date)}
                </p>
                {pause.memo && <p className="text-hec-small text-hec-ink-soft">{pause.memo}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {modifyingEnrollment && (
        <ModifyEnrollmentModal
          open={!!modifyingEnrollment}
          onOpenChange={(open) => {
            if (!open) {
              setModifyingEnrollment(null);
              refetch();
            }
          }}
          enrollment={modifyingEnrollment}
        />
      )}

      {isAdmin && (
        <EnrollStudentDialog
          open={enrollDialogOpen}
          onOpenChange={setEnrollDialogOpen}
          studentId={studentId}
          existingClassIds={enrollments?.filter(e => !e.end_date).map(e => e.class_id) || []}
          onSuccess={() => refetch()}
        />
      )}
    </div>
  );
}
