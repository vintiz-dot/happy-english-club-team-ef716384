import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  EmptyState,
  ErrorState,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  Stat,
  StatRow,
  StatusBadge,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";

interface TeacherReport {
  teacher_id: string | null;
  teacher_name: string;
  scheduled_minutes: number;
  held_minutes: number;
  sessions: Array<{
    id: string;
    class_id: string;
    class_name: string;
    date: string;
    start_time: string;
    end_time: string;
    status: string;
  }>;
}

interface ScheduleReport {
  success: boolean;
  month: string;
  normalized: number;
  created: number[];
  skippedConflicts: any[];
  attention: {
    noTeacherExpected: any[];
    noTeacherExisting: any[];
  };
  perTeacher: TeacherReport[];
}

export function ScheduleStatusCard({ month }: { month?: string }) {
  const [isOpen, setIsOpen] = useState(false);

  const { data: report, refetch, isLoading, isError, isFetching } = useQuery({
    queryKey: ['schedule-status', month],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('schedule-sessions', {
        body: { month },
      });
      if (error) throw error;
      return data as ScheduleReport;
    },
    enabled: false, // Only fetch when explicitly triggered
  });

  const formatHours = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  const attentionCount =
    (report?.attention?.noTeacherExpected?.length || 0) + (report?.attention?.noTeacherExisting?.length || 0);

  return (
    <Section
      title="Schedule status"
      size="md"
      divided={false}
      action={
        <Button
          variant="outline"
          className="min-h-hec-target"
          onClick={() => refetch()}
          disabled={isLoading || isFetching}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${isLoading || isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
          Check status
        </Button>
      }
      description="Counts the lessons created, normalised and in conflict for the month, and the lessons that still need a teacher. Running the check can create lessons that are missing; the report says how many."
    >
      <div className="space-y-6">
        {(isLoading || isFetching) && !report && (
          <SkeletonRows rows={3} avatar={false} figure={false} label="Checking the schedule" />
        )}

        {isError && !isFetching && (
          <ErrorState
            title="The schedule status could not be checked"
            body="No result came back, so this says nothing about the schedule. Nothing was changed by this screen."
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        )}

        {report && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge tone={report.success ? "success" : "danger"}>
                {report.success ? "Success" : "Failed"}
              </StatusBadge>
              <span className="text-hec-small tabular-nums text-hec-ink-soft">Month: {report.month}</span>
            </div>

            <StatRow columns={4} phoneColumns={2}>
              <Stat label="Created" value={report.created?.length || 0} />
              <Stat label="Normalized" value={report.normalized || 0} />
              <Stat label="Conflicts" value={report.skippedConflicts?.length || 0} />
              <Stat label="Attention needed" value={attentionCount} />
            </StatRow>

            {attentionCount > 0 && (
              <div className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4">
                <p className="mb-1 font-medium text-hec-warn">Attention required</p>
                {report.attention.noTeacherExpected?.length > 0 && (
                  <p className="text-hec-small text-hec-ink">
                    {report.attention.noTeacherExpected.length} template slots have no teacher assigned
                  </p>
                )}
                {report.attention.noTeacherExisting?.length > 0 && (
                  <p className="text-hec-small text-hec-ink">
                    {report.attention.noTeacherExisting.length} existing sessions need teacher assignment
                  </p>
                )}
              </div>
            )}

            {report.perTeacher && report.perTeacher.length > 0 && (
              <Collapsible open={isOpen} onOpenChange={setIsOpen}>
                <CollapsibleTrigger asChild>
                  <Button variant="outline" className="min-h-hec-target w-full justify-between gap-2 sm:w-auto">
                    <span>Teacher schedule ({report.perTeacher.length})</span>
                    <span className="text-hec-small text-hec-ink-soft">{isOpen ? 'Hide' : 'Show'} details</span>
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-4">
                  <div className="hidden sm:block">
                    <Table caption="Scheduled and held hours per teacher">
                      <Thead>
                        <tr>
                          <Th>Teacher</Th>
                          <Th numeric>Sessions</Th>
                          <Th numeric>Scheduled</Th>
                          <Th numeric>Held</Th>
                        </tr>
                      </Thead>
                      <Tbody>
                        {report.perTeacher.map((teacher) => (
                          <Tr key={teacher.teacher_id || 'unassigned'}>
                            <Td className="whitespace-normal break-words">{teacher.teacher_name}</Td>
                            <TdNum>{teacher.sessions.length}</TdNum>
                            <TdNum>{formatHours(teacher.scheduled_minutes)}</TdNum>
                            <TdNum>{formatHours(teacher.held_minutes)}</TdNum>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </div>
                  <RowList className="sm:hidden">
                    {report.perTeacher.map((teacher) => (
                      <RowItem
                        key={teacher.teacher_id || 'unassigned'}
                        title={teacher.teacher_name}
                        fields={[
                          { label: "Sessions", value: teacher.sessions.length, numeric: true },
                          { label: "Scheduled", value: formatHours(teacher.scheduled_minutes), numeric: true },
                          { label: "Held", value: formatHours(teacher.held_minutes), numeric: true },
                        ]}
                      />
                    ))}
                  </RowList>
                </CollapsibleContent>
              </Collapsible>
            )}
          </>
        )}

        {!report && !isLoading && !isFetching && !isError && (
          <EmptyState
            kind="none"
            compact
            title="Not checked yet"
            body='Press "Check status" to see the current schedule state.'
          />
        )}
      </div>
    </Section>
  );
}
