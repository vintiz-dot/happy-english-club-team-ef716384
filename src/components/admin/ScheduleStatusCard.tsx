/**
 * Automation > Schedule: run the schedule generator for the month and show its report.
 *
 * This is a WRITE, not a status check (review R1 finding 5). `schedule-sessions`
 * (read-only for this package; mode "future-only" because this card sends no
 * mode) does, for lessons dated today or later and not added by hand:
 *   - creates lessons that are on a class's weekly timetable but missing
 *     (never before today; not when the teacher is archived, missing, or busy);
 *   - sets the teacher of a Scheduled lesson to the timetable's teacher;
 *   - DELETES Scheduled lessons that are no longer on the timetable;
 * and then asks calculate-payroll to recalculate the month. Held, cancelled and
 * hand-added lessons are left alone. The function has no read-only mode, so
 * there is no "check first" step: the button says what it does and asks first.
 * The call itself (`invoke('schedule-sessions', { body: { month } })`) is unchanged.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import {
  ErrorState,
  RowItem,
  RowList,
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
  /** The function sends counts here (created / updated / removed) and the rows in *Sessions. */
  created: number | unknown[];
  updated?: number | unknown[];
  removed?: number | unknown[];
  refresh?: { payroll?: string; tuition?: string };
  skippedConflicts: any[];
  attention: {
    noTeacherExpected: any[];
    noTeacherExisting: any[];
  };
  perTeacher: TeacherReport[];
}

/** A count the function may send as a number or as a list. Until 29 Nov 2026 the card read `created.length` of a number and always showed 0. */
const countOf = (v: number | unknown[] | undefined | null): number =>
  typeof v === "number" ? v : Array.isArray(v) ? v.length : 0;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthWords = (ym: string | undefined): string => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym ?? "");
  return m ? `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}` : "this month";
};

export function ScheduleStatusCard({ month }: { month?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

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
  const running = isLoading || isFetching;
  const which = monthWords(month);
  const payrollNote = report?.refresh?.payroll && report.refresh.payroll !== "ok" ? report.refresh.payroll : null;

  return (
    <section aria-labelledby="schedule-sync-heading" className="min-w-0 space-y-4">
      {/* A sans heading: the card sits in Automation's Schedule tab, among the other tools' headings (review R1 minor 18). */}
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-prose flex-1 space-y-1">
          <h3 id="schedule-sync-heading" className="text-hec-body font-semibold text-hec-ink">
            Sync lessons with the timetable
          </h3>
          <p className="text-hec-small text-hec-ink-soft">
            {`Brings ${which}'s lessons from today on in line with each class's weekly timetable, then recalculates the month's payroll, and reports what it did. It changes lessons: it asks first.`}
          </p>
        </div>
        <Button
          variant="outline"
          className="min-h-hec-target"
          onClick={() => setConfirmOpen(true)}
          disabled={running}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${running ? 'animate-spin' : ''}`} aria-hidden="true" />
          {running ? "Syncing lessons…" : "Sync lessons…"}
        </Button>
      </div>

      <div className="space-y-6" aria-live="polite">
        {running && !report && (
          <SkeletonRows rows={3} avatar={false} figure={false} label="Syncing the lessons" />
        )}

        {isError && !isFetching && (
          <ErrorState
            title="No report came back"
            body="The sync did not finish or its answer was lost. It may have changed some lessons before it stopped: check the Schedule before running it again."
            onRetry={() => setConfirmOpen(true)}
            retryLabel="Run the sync again…"
          />
        )}

        {report && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge tone={report.success ? "success" : "danger"}>
                {report.success ? "Finished" : "Did not finish"}
              </StatusBadge>
              <span className="text-hec-small tabular-nums text-hec-ink-soft">{`Month: ${monthWords(report.month)}`}</span>
            </div>

            <StatRow columns={4} phoneColumns={2}>
              <Stat label="Lessons created" value={countOf(report.created)} />
              <Stat label="Teacher changed" value={countOf(report.updated)} />
              <Stat label="Lessons removed" value={countOf(report.removed)} />
              <Stat label="Skipped: teacher busy" value={report.skippedConflicts?.length || 0} />
            </StatRow>

            {payrollNote ? (
              <p role="alert" className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
                {`The lessons were synced, but the payroll was not recalculated: ${payrollNote}`}
              </p>
            ) : null}

            {attentionCount > 0 && (
              <div className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4">
                <p className="mb-1 font-medium text-hec-ink">{`Needs a teacher: ${attentionCount}`}</p>
                {report.attention.noTeacherExpected?.length > 0 && (
                  <p className="text-hec-small text-hec-ink">
                    {`${report.attention.noTeacherExpected.length} timetable slot${report.attention.noTeacherExpected.length === 1 ? " has" : "s have"} no teacher (or an archived one), so no lesson was created for ${report.attention.noTeacherExpected.length === 1 ? "it" : "them"}.`}
                  </p>
                )}
                {report.attention.noTeacherExisting?.length > 0 && (
                  <p className="text-hec-small text-hec-ink">
                    {`${report.attention.noTeacherExisting.length} existing lesson${report.attention.noTeacherExisting.length === 1 ? " has" : "s have"} no teacher.`}
                  </p>
                )}
              </div>
            )}

            {report.perTeacher && report.perTeacher.length > 0 && (
              <Collapsible open={isOpen} onOpenChange={setIsOpen}>
                <CollapsibleTrigger asChild>
                  <Button variant="outline" className="min-h-hec-target w-full justify-between gap-2 sm:w-auto">
                    <span>{`Hours per teacher (${report.perTeacher.length})`}</span>
                    <span className="text-hec-small text-hec-ink-soft">{isOpen ? 'Hide' : 'Show'}</span>
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-4">
                  <div className="hidden sm:block">
                    <Table caption="Scheduled and held hours per teacher">
                      <Thead>
                        <tr>
                          <Th>Teacher</Th>
                          <Th numeric>Lessons</Th>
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
                          { label: "Lessons", value: teacher.sessions.length, numeric: true },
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

        {!report && !running && !isError && (
          // A plain line: a full empty state with its icon was heavier than this card needs (review R2, interface 3).
          <p className="text-hec-small text-hec-ink-soft">
            Not run from this page yet. The report appears here once you run it; nothing on this card reads the schedule without changing it.
          </p>
        )}
      </div>

      <ConfirmDestructiveDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Sync ${which}'s lessons with the timetable?`}
        description={
          <span className="block space-y-2">
            <span className="block">For lessons from today on that were not added by hand, it may:</span>
            <span className="block">· create lessons that are on a class's weekly timetable but missing;</span>
            <span className="block">· change a scheduled lesson's teacher to the timetable's teacher;</span>
            <span className="block">· delete scheduled lessons that are no longer on the timetable.</span>
            <span className="block">Held, cancelled and hand-added lessons are not changed, and nothing before today is created. Then it recalculates the month's payroll. How many lessons change is known only when it has run: the report says.</span>
          </span>
        }
        keepLabel="Not now"
        actionLabel="Sync the lessons"
        busyLabel="Syncing…"
        onConfirm={async () => { await refetch(); }}
      />
    </section>
  );
}
