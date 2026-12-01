import { useQuery } from "@tanstack/react-query";
import { DurationVarianceNotice } from "@/components/shared/DurationVarianceNotice";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import {
  EmptyState,
  ErrorState,
  FOCUS,
  RowItem,
  RowList,
  SkeletonCard,
  SkeletonRows,
  Surface,
  Table,
  Tbody,
  Td,
  TdNum,
  TextLink,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { TeacherBankingInfo } from "@/components/teacher/TeacherBankingInfo";
import { ChevronDown, Lock, LockOpen, School, TrendingUp } from "lucide-react";
import { dayjs } from "@/lib/date";
import { MonthPicker } from "@/components/MonthPicker";
import { teacherPayrollView } from "@/lib/teacherPayrollView";
import { formatVND } from "@/lib/money";
import { PROFILE_PAY_FIGURE, WITHHELD } from "@/lib/copy/payrollReports";

/** A payroll total calculate-payroll sent as a number (C5): anything else is said as "Figure unavailable". */
const totalKnown = (v: unknown): boolean => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

interface TeacherProfilePayrollProps {
  teacherId: string;
  selectedMonth: string;
  onMonthChange?: (month: string) => void;
}

/**
 * The admin's view of one teacher's month. Every figure is calculate-payroll's
 * (through teacherPayrollView): this used to price each lesson itself at the
 * teacher row's rate of today, applying sessions.rate_override_vnd that the
 * function - and so the actual pay - ignores, and read a `sessions` field the
 * function does not return, so its table was always empty. The class summary
 * is grouped from the same response, so it counts exactly the lessons paid.
 */
export function TeacherProfilePayroll({ teacherId, selectedMonth, onMonthChange }: TeacherProfilePayrollProps) {
  const { data: payrollData, isLoading, isError, error: loadError, refetch, isFetching } = useQuery({
    queryKey: ["teacher-payroll-detail", teacherId, selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("calculate-payroll", {
        body: { month: selectedMonth, teacherId },
      });
      if (error) throw error;
      return teacherPayrollView(data, teacherId);
    },
  });

  const classBreakdown = payrollData?.classes;
  const totalClasses = classBreakdown?.length || 0;
  const totalSessions = classBreakdown?.reduce((sum, c) => sum + c.total, 0) || 0;

  const monthLabel = dayjs(`${selectedMonth}-01`).format("MMMM YYYY");

  // Which state the figures are in. The `|| 0` fallbacks below are only
  // reached once the function has answered: while it is loading, after it
  // failed, or when it sent no list at all, no figure is drawn (each of
  // those used to print 0 ₫). A response with a list but no row for this
  // teacher is a real zero (no lessons this month) and still shows 0.
  const figuresState: "loading" | "failed" | "unavailable" | "ready" = isLoading
    ? "loading"
    : isError
      ? "failed"
      : !payrollData || (!payrollData.found && !payrollData.answered)
        ? "unavailable"
        : "ready";

  // A closed month corrected after the close: teacherPayrollView withholds the
  // per-lesson amounts (null). Said in a sentence, and a dash says "withheld".
  const withheld = !!payrollData?.closed && !payrollData.perSessionAvailable;
  const missingWord = withheld ? "Figure withheld for this closed month" : "Figure unavailable";
  const missing = (
    <span title={missingWord}><span aria-hidden="true">—</span><span className="sr-only">{missingWord}</span></span>
  );
  // The admin Payroll screen opens any month from 2000-01 to two months ahead
  // from its ?month= (C2); a month outside that would open on this month.
  const onPayrollScreen =
    /^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth) &&
    selectedMonth >= "2000-01" &&
    selectedMonth <= dayjs().tz().add(2, "month").format("YYYY-MM");
  const payrollLink = onPayrollScreen ? (
    <TextLink to={`/admin?tab=payroll&month=${selectedMonth}`} arrow>Payroll for {monthLabel}</TextLink>
  ) : null;
  const sessionDate = (date: string) => (date ? dayjs(date).format("D MMM YYYY") : "—");

  return (
    <div className="space-y-6">
      {/* Month Picker Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-hec-h2 font-medium text-hec-ink">Payroll Summary</h2>
        {onMonthChange && (
          <MonthPicker value={selectedMonth} onChange={onMonthChange} />
        )}
      </div>

      {figuresState === "loading" && (
        <div className="space-y-4">
          <p className="text-hec-small text-hec-ink-soft" role="status">Waiting for the payroll function to work out {monthLabel}…</p>
          <div className="grid gap-4 md:grid-cols-2">
            {/* The order the figures arrive in: paid / current first, then projected (C3, R6 Minor 8). */}
            <SkeletonCard figure lines={1} label="Loading the current total" />
            <SkeletonCard figure lines={1} label="Loading the projected total" />
          </div>
          <SkeletonCard lines={3} label="Loading the class summary" />
          <Surface padding="sm">
            <SkeletonRows rows={5} label="Loading the sessions" />
          </Surface>
        </div>
      )}

      {figuresState === "failed" && (
        <ErrorState
          title={`Payroll could not be calculated for ${monthLabel}`}
          body={
            <>
              {loadError instanceof Error ? loadError.message : "The payroll service did not answer."}
              {" "}No figures are shown rather than figures that might be wrong.
            </>
          }
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      )}

      {figuresState === "unavailable" && (
        <ErrorState
          title={`Figures unavailable for ${monthLabel}`}
          body="The payroll function answered without a list of staff, so there is nothing to show for this teacher. No figures are shown rather than zeros."
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      )}

      {figuresState === "ready" && (
        <>
          {/* The month's state, read before any figure. */}
          <div className="space-y-2">
            {payrollData?.closed ? (
              <p className="flex items-start gap-1.5 text-hec-small text-hec-ink-soft" role="status">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink" aria-hidden="true" />
                <span>
                  {monthLabel} is closed: the earned total is what this teacher was paid at; the projected total is worked out today.
                  {withheld ? ` ${WITHHELD.admin}` : " Corrections since the close are in the month-close panel on Payroll."}
                </span>
              </p>
            ) : payrollData?.monthLocked ? (
              <p className="flex items-start gap-1.5 text-hec-small text-hec-ink-soft" role="status">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink" aria-hidden="true" />
                <span>{monthLabel} is closed with no line for this teacher: these figures are calculated now, not what was paid.</span>
              </p>
            ) : (
              <p className="flex items-start gap-1.5 text-hec-small text-hec-ink-soft">
                <LockOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink" aria-hidden="true" />
                <span>{monthLabel} is open: these figures move as lessons are held, cancelled or corrected.</span>
              </p>
            )}
            {payrollLink}
          </div>

          {/* What was paid (or earned so far) first, then the projection (R5 m9). Same figures. */}
          <div className="grid gap-4 md:grid-cols-2">
            <Surface>
              <p className="text-hec-small font-medium text-hec-ink-soft">{payrollData?.closed ? "Paid at the close" : "Current (Actual)"}</p>
              {/* C4 (A38): a total calculate-payroll did not send reads "Figure unavailable", never 0.
                  C5 (R7 Minor 7 carried in R8): said at body size, so it is never set or clipped as a figure. */}
              {payrollData && !totalKnown(payrollData.earned) ? (
                <p className="mt-1 text-hec-body font-medium text-hec-ink-soft">Figure unavailable</p>
              ) : (
                <p className="mt-1 whitespace-nowrap font-sans text-hec-figure font-semibold tabular-nums text-hec-ink">
                  {formatVND(payrollData ? payrollData.earned : 0, { fallback: "Figure unavailable" })}
                </p>
              )}
              <div className="mt-2 space-y-1">
                <p className="text-hec-small tabular-nums text-hec-ink-soft">
                  {monthLabel} · From {payrollData?.heldSessions || 0} held lesson{(payrollData?.heldSessions || 0) === 1 ? "" : "s"}
                </p>
                <p className="text-hec-caption text-hec-ink-soft">
                  {payrollData?.closed ? PROFILE_PAY_FIGURE.earnedClosed : PROFILE_PAY_FIGURE.earnedOpen}
                </p>
              </div>
            </Surface>

            <Surface>
              <p className="text-hec-small font-medium text-hec-ink-soft">Projected Total</p>
              {payrollData && !totalKnown(payrollData.projectedTotal) ? (
                <p className="mt-1 text-hec-body font-medium text-hec-ink-soft">Figure unavailable</p>
              ) : (
                <p className="mt-1 whitespace-nowrap font-sans text-hec-figure font-semibold tabular-nums text-hec-ink">
                  {formatVND(payrollData ? payrollData.projectedTotal : 0, { fallback: "Figure unavailable" })}
                </p>
              )}
              <div className="mt-2 space-y-2">
                {/* Held and scheduled together, said as both (it read "N scheduled sessions"). */}
                <p className="text-hec-small tabular-nums text-hec-ink-soft">
                  {monthLabel} · Based on {(payrollData?.heldSessions || 0) + (payrollData?.scheduledSessions || 0)} lessons
                  ({payrollData?.heldSessions || 0} held, {payrollData?.scheduledSessions || 0} scheduled)
                </p>
                <p className="text-hec-caption text-hec-ink-soft">{PROFILE_PAY_FIGURE.projected}</p>
                <DurationVarianceNotice
                  variant="block"
                  count={payrollData?.discrepancyCount || 0}
                  varianceAmount={payrollData?.varianceAmount}
                />
              </div>
            </Surface>
          </div>

          {/* Class Teaching Summary */}
          <Surface padding="none">
            <div className="flex items-start justify-between gap-3 border-b border-hec-line p-4 sm:p-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="shrink-0 rounded-hec-md bg-hec-sunken p-2">
                  <School className="h-5 w-5 text-hec-ink-soft" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-hec-h2 font-medium text-hec-ink">Class Teaching Summary</h3>
                  <p className="text-hec-small text-hec-ink-soft">Lessons per class in {monthLabel}, as payroll counts them</p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-sans text-hec-h2 font-semibold tabular-nums text-hec-ink">{totalSessions}</p>
                <p className="whitespace-nowrap text-hec-caption text-hec-ink-soft">across {totalClasses} classes</p>
              </div>
            </div>
            <div className="p-4">
              {classBreakdown && classBreakdown.length > 0 ? (
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {classBreakdown.map((cls, index) => {
                    const heldPercent = cls.total > 0 ? (cls.held / cls.total) * 100 : 0;
                    return (
                      <li
                        key={cls.id}
                        className="relative rounded-hec-md border border-hec-line bg-hec-surface p-4"
                      >
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-1 items-start gap-2">
                            <span className="shrink-0 text-hec-caption text-hec-ink-soft tabular-nums">#{index + 1}</span>
                            <h4 className="min-w-0 whitespace-normal break-words hyphens-none text-balance text-hec-small font-semibold text-hec-ink" title={cls.name}>
                              {cls.name}
                            </h4>
                          </div>
                          <div className="flex shrink-0 items-center gap-1 text-hec-ink">
                            <TrendingUp className="h-3 w-3 text-hec-ink-soft" aria-hidden="true" />
                            <span className="text-hec-body font-semibold tabular-nums">{cls.total}</span>
                          </div>
                        </div>

                        {/* Held share of the class's lessons (a count, not money). */}
                        <div className="mb-2 h-2 overflow-hidden rounded-full bg-hec-sunken" aria-hidden="true">
                          <div
                            className="h-full rounded-full bg-hec-leaf"
                            style={{ width: `${heldPercent}%` }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-hec-caption tabular-nums">
                          <span className="font-medium text-hec-leaf">
                            {cls.held} held
                          </span>
                          <span className="text-hec-ink-soft">
                            {cls.scheduled} scheduled
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState compact title="No sessions recorded this month" body={`Payroll has no lessons for this teacher in ${monthLabel}.`} />
              )}
            </div>
          </Surface>

          <section aria-labelledby={`teacher-payroll-sessions-${teacherId}`} className="space-y-3">
            <div>
              <h3 id={`teacher-payroll-sessions-${teacherId}`} className="font-display text-hec-h2 font-medium text-hec-ink">Session Details</h3>
              <p className="text-hec-small text-hec-ink-soft">
                Each lesson in {monthLabel} as payroll prices it, at the rate in force on its date. Held lessons are paid; scheduled ones are still to come.
              </p>
            </div>
            {withheld && payrollData && payrollData.sessions.length > 0 && (
              <p className="rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink" role="note">
                {WITHHELD.short}
              </p>
            )}
            {payrollData && payrollData.sessions.length > 0 ? (
              <>
                <div className="hidden sm:block">
                  <Table caption={`Sessions in ${monthLabel}`}>
                    <Thead>
                      <tr>
                        <Th>Date</Th>
                        <Th>Class</Th>
                        <Th>Time</Th>
                        <Th>Duration</Th>
                        <Th>Status</Th>
                        <Th numeric>Amount</Th>
                      </tr>
                    </Thead>
                    <Tbody>
                      {payrollData.sessions.map((session) => {
                        const amount = session.amount;
                        return (
                          <Tr key={session.id}>
                            <Td className="whitespace-nowrap tabular-nums">{sessionDate(session.date)}</Td>
                            <Td>{session.className}</Td>
                            <Td className="whitespace-nowrap tabular-nums">
                              {session.startTime.slice(0, 5)} - {session.endTime.slice(0, 5)}
                            </Td>
                            <Td className="whitespace-nowrap tabular-nums">
                              {session.minutes === null ? "—" : `${(session.minutes / 60).toFixed(1)}h`}
                            </Td>
                            <Td>
                              <Badge variant={session.status === "Held" ? "default" : "secondary"} className={session.status === "Held" ? "border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf" : ""}>
                                {session.status}
                              </Badge>
                            </Td>
                            <TdNum className="font-medium">
                              {amount === null ? missing : `${formatVND(amount)}`}
                            </TdNum>
                          </Tr>
                        );
                      })}
                    </Tbody>
                  </Table>
                </div>
                <RowList className="sm:hidden" aria-label={`Sessions in ${monthLabel}`}>
                  {payrollData.sessions.map((session) => {
                    const amount = session.amount;
                    return (
                      <RowItem
                        key={session.id}
                        title={session.className}
                        description={`${sessionDate(session.date)} · ${session.startTime.slice(0, 5)} - ${session.endTime.slice(0, 5)}`}
                        trailing={
                          <span className="text-hec-body font-semibold text-hec-ink">
                            {amount === null ? missing : `${formatVND(amount)}`}
                          </span>
                        }
                        fields={[
                          {
                            label: "Duration",
                            value: session.minutes === null ? "—" : `${(session.minutes / 60).toFixed(1)}h`,
                            numeric: true,
                          },
                          {
                            label: "Status",
                            value: (
                              <Badge variant={session.status === "Held" ? "default" : "secondary"} className={session.status === "Held" ? "border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf" : ""}>
                                {session.status}
                              </Badge>
                            ),
                          },
                        ]}
                      />
                    );
                  })}
                </RowList>
              </>
            ) : (
              <EmptyState compact title="No sessions this month" body={`Payroll has no lessons for this teacher in ${monthLabel}.`} />
            )}
          </section>
        </>
      )}

      {/* The teacher's bank details: after the figures and closed until asked for (R5
          Major 10), so the admin lands on what the teacher is owed, not on an empty form.
          The form inside is the teacher's own component, worded to the teacher. */}
      <details className="group rounded-hec-lg border border-hec-line bg-hec-surface">
        <summary className={`flex min-h-hec-target cursor-pointer list-none items-center justify-between gap-3 rounded-hec-lg px-4 py-3 text-hec-body font-medium text-hec-ink [&::-webkit-details-marker]:hidden ${FOCUS}`}>
          <span className="min-w-0">This teacher's bank details</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-hec-ink-soft group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-3 border-t border-hec-line p-4">
          <p className="text-hec-small text-hec-ink-soft">
            Where this teacher's pay is sent. The form below is the one the teacher sees on their own payroll page, so
            it speaks to them; change it only when the teacher has given you the details.
          </p>
          <TeacherBankingInfo teacherId={teacherId} />
        </div>
      </details>
    </div>
  );
}
