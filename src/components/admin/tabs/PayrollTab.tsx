import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Lock, LockOpen, Receipt } from "lucide-react";
import { dayjs } from "@/lib/date";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  RowItem,
  RowList,
  Section,
  SkeletonCard,
  SkeletonRows,
  Stat,
  StatRow,
  Surface,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { PayrollMonthLock } from "@/components/admin/payroll/PayrollMonthLock";
import { formatMinutes, formatSignedMinutes } from "@/lib/sessionDuration";
import { AlertTriangle } from "lucide-react";
import { describeRate, effectiveRateVnd } from "@/lib/payRate";
import { canBookPayroll } from "@/lib/payrollCalculation";
import { payrollRows } from "@/lib/payrollRows";
import { formatVND } from "@/lib/money";

/**
 * WHERE THE NUMBERS COME FROM.
 *
 * calculate-payroll, and nowhere else. This screen used to recompute the
 * entire month itself - resolving rates per session, judging each session
 * against the timetable in force on its date, totalling it - alongside
 * the edge function doing the same thing from the same tables. They
 * drifted three times, and each time this copy was the one that was wrong
 * in the direction of overpaying: a duration that went negative across
 * midnight, a month priced at today's rate after pay became
 * effective-dated, and assistants paid for lessons they were marked
 * absent for.
 *
 * None of that was a hard bug to make. It was the same bug each time -
 * two implementations of one rule, one of them updated. So the second
 * implementation is gone. @/lib/payrollRows renames the function's answer
 * into the rows below and does arithmetic on figures it has already
 * decided; it prices nothing.
 *
 * ONE THING THIS SCREEN STILL NEEDS DIFFERENTLY. For a closed month the
 * function reports what the month was CLOSED at, which is right for the
 * dashboard. PayrollMonthLock, directly below, compares what this screen
 * shows against those same stored lines to find corrections worth
 * carrying into the next month - so it needs the figures as they
 * recompute now. payrollRows takes those from the function's `live`
 * block, which is why the lock panel keeps working.
 */
export function PayrollTab() {
  const [selectedMonth, setSelectedMonth] = useState(dayjs().format("YYYY-MM"));
  const queryClient = useQueryClient();

  const { data: period, isSuccess: periodLoaded, isError: periodFailed } = useQuery({
    queryKey: ["payroll-period", selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase.from("payroll_periods")
        .select("month, status, locked_at, locked_by, reopened_at, reopen_reason")
        .eq("month", selectedMonth).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const bookingAllowed = canBookPayroll(period?.status, periodLoaded);

  const { data: payrollData, isLoading, error: payrollError, refetch: refetchPayroll, isFetching: payrollFetching } = useQuery({
    queryKey: ["admin-payroll", selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("calculate-payroll", {
        body: { month: selectedMonth },
      });
      if (error) throw error;
      // A 200 carrying an error field: the function answered, and what it
      // answered was that it could not work the month out.
      if (data?.error) throw new Error(data.error);
      return payrollRows(data?.payrollData);
    },
  });

  const addToExpendituresMutation = useMutation({
    mutationFn: async () => {
      // Re-read on click: another admin may have closed the month since render.
      const { data: currentPeriod, error: periodError } = await supabase.from("payroll_periods")
        .select("status").eq("month", selectedMonth).maybeSingle();
      if (periodError) throw periodError;
      if (!canBookPayroll(currentPeriod?.status, true)) {
        throw new Error("Payroll is closed. Reopen the month before changing its expenditures.");
      }
      if (!payrollData) return;
      const items = payrollData.filter(p => p.totalEarned > 0);
      if (items.length === 0) throw new Error("No earned payroll to record");

      const lastDayOfMonth = dayjs(`${selectedMonth}-01`).endOf("month").format("YYYY-MM-DD");

      const rows = items.map(p => ({
        amount: p.totalEarned,
        category: p.staffType === "ta" ? "TA Payroll" : "Teacher Payroll",
        memo: `${p.staff.full_name} – ${selectedMonth}`,
        date: lastDayOfMonth,
        // What this row is, so booking it twice updates it instead of
        // charging the school twice. source_kind + source_key carry a
        // unique constraint (20261021092000); hand-entered expenditures
        // leave both NULL and stay freely repeatable, because a UNIQUE
        // constraint treats NULLs as distinct.
        source_kind: "payroll",
        source_key: `${selectedMonth}:${p.staffType === "ta" ? "assistant" : "teacher"}:${p.staff.id}`,
      }));

      const { error } = await supabase
        .from("expenditures")
        .upsert(rows, { onConflict: "source_kind,source_key", ignoreDuplicates: false });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Payroll booked to expenditures");
      queryClient.invalidateQueries({ queryKey: ["expenditures"] });
      queryClient.invalidateQueries({ queryKey: ["finance-summary"] });
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const exportPayroll = () => {
    const csv = [
      ["Staff", "Type", "Status", "Paid", "Rate (VND)", "Held Sessions", "Scheduled Sessions", "Earned", "Projected", "Total Projected", "At Class Settings", "Variance", "Mismatched Sessions"].join(","),
      ...(payrollData || []).map((p) => [
        p.staff.full_name,
        p.staffType === "ta" ? "TA" : "Teacher",
        p.staff.is_active === false ? "Archived" : "Active",
        // The basis that applied in this month, not the one on the staff
        // row today - the money in the columns beside it is dated.
        p.payBasisInMonth,
        effectiveRateVnd(p.staff),
        p.heldSessions,
        p.scheduledSessions,
        p.totalEarned,
        p.projectedEarnings,
        p.totalProjected,
        p.expectedProjected,
        p.varianceAmount,
        p.mismatchedSessions.length,
      ].join(",")),
      ["", "", "", "", "", "", "",
        (payrollData || []).reduce((sum, p) => sum + p.totalEarned, 0),
        (payrollData || []).reduce((sum, p) => sum + p.projectedEarnings, 0),
        (payrollData || []).reduce((sum, p) => sum + p.totalProjected, 0),
        (payrollData || []).reduce((sum, p) => sum + p.expectedProjected, 0),
        (payrollData || []).reduce((sum, p) => sum + p.varianceAmount, 0),
        (payrollData || []).reduce((sum, p) => sum + p.mismatchedSessions.length, 0),
      ].join(",")
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `staff-payroll-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthOptions = Array.from({ length: 6 }, (_, i) => {
    const month = dayjs().subtract(i, "month");
    return { value: month.format("YYYY-MM"), label: month.format("MMMM YYYY") };
  });

  const grandTotalEarned = payrollData?.reduce((sum, p) => sum + p.totalEarned, 0) || 0;
  const grandTotalProjected = payrollData?.reduce((sum, p) => sum + p.totalProjected, 0) || 0;
  const grandTotalExpected = payrollData?.reduce((sum, p) => sum + p.expectedProjected, 0) || 0;
  const grandVariance = grandTotalProjected - grandTotalExpected;
  const allMismatches = payrollData?.flatMap((p) =>
    p.mismatchedSessions.map((m) => ({
      ...m,
      staffName: p.staff.full_name,
      // Whether this particular mismatch costs anything depends on how the
      // person teaching it is paid, not on the session.
      costsMoney: p.lengthCostsMoney,
    })),
  ) || [];
  const freeMismatches = allMismatches.filter((m) => !m.costsMoney).length;

  const monthLabel = dayjs(selectedMonth).format("MMMM YYYY");

  // The month's state, in words: the sentence the earlier pass put above
  // the rows, now in the header so it is read before any figure.
  // For a closed month every figure on this screen is the one payroll works
  // out TODAY (payrollRows reads the function's `live` block, which the
  // month-close panel compares against what was paid). The words say so.
  const isClosed = periodLoaded && period?.status === "locked";
  const closedOn = period?.locked_at ? dayjs(period.locked_at).format("D MMMM YYYY") : null;
  const periodState = !periodLoaded ? (
    periodFailed ? "Could not check whether this month is closed" : "Checking whether this month is closed…"
  ) : isClosed ? (
    `Closed${closedOn ? ` on ${closedOn}` : ""}. The figures below are worked out today; what was paid at the close, and any difference, is in the month-close panel`
  ) : (
    "Open - figures can still change"
  );
  // No write and no export while the figures are not on screen or the read failed:
  // React Query keeps the last answer after a failed refetch, and that answer is stale.
  const figuresUnsafe = isLoading || payrollFetching || !!payrollError;
  const PeriodIcon = periodLoaded && period?.status === "locked" ? Lock : LockOpen;

  // The "vs schedule" cell, shared by the table and the phone list. Same
  // words, same figure (the function's varianceAmount), same tooltips.
  const vsSchedule = (payroll: NonNullable<typeof payrollData>[number]) =>
    payroll.mismatchedSessions.length === 0 ? (
      <span className="text-hec-caption text-hec-ink-soft">matches</span>
    ) : !payroll.lengthCostsMoney ? (
      <span
        className="inline-flex items-center gap-1 whitespace-nowrap text-hec-caption text-hec-ink-soft"
        title={`${payroll.mismatchedSessions.length} session(s) differ from the configured class length, but this person is paid per session so the pay is unaffected`}
      >
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        {payroll.mismatchedSessions.length} off-length
      </span>
    ) : (
      <span
        className="inline-flex items-center gap-1 whitespace-nowrap text-hec-caption font-semibold tabular-nums text-hec-warn"
        title={`${payroll.mismatchedSessions.length} session(s) differ from the configured class length`}
      >
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        {payroll.varianceAmount > 0 ? "+" : "−"}
        {formatVND(Math.abs(payroll.varianceAmount))}
      </span>
    );

  return (
    <Page variant="wide">
      <PageHeader
        eyebrow="People"
        title="Payroll"
        description="Earned vs projected pay for teachers and assistants."
        meta={
          <>
            <span className="font-semibold text-hec-ink">{monthLabel}</span>
            <span role="status" className="inline-flex min-w-0 items-center gap-1.5">
              <PeriodIcon className="h-4 w-4 shrink-0 text-hec-ink" aria-hidden="true" />
              <span className="min-w-0 whitespace-normal break-words">{periodState}</span>
            </span>
          </>
        }
        actions={
          <>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="min-h-hec-target w-full sm:w-[200px]" aria-label="Month">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={() => addToExpendituresMutation.mutateAsync().catch(() => {})} variant="outline" size="sm" className="min-h-hec-target" disabled={figuresUnsafe || !bookingAllowed || addToExpendituresMutation.isPending || !payrollData?.some(p => p.totalEarned > 0)}>
              <Receipt className="h-4 w-4 mr-2" aria-hidden="true" />
              Add to Expenditures
            </Button>
            {/* Not offered until the figures are on screen: before this pass
                the button did not exist while loading or after a failure. */}
            <Button onClick={exportPayroll} variant="outline" size="sm" className="min-h-hec-target" disabled={figuresUnsafe || !payrollData}>
              <Download className="h-4 w-4 mr-2" aria-hidden="true" />
              Export CSV
            </Button>
          </>
        }
      />

      {isLoading ? (
        // Shaped like what follows: the month panel, three totals, the staff rows.
        <div className="space-y-6">
          <p className="text-hec-small text-hec-ink-soft" role="status">
            Waiting for the payroll function to work out {monthLabel}…
          </p>
          <SkeletonCard lines={1} label="Loading the month's close panel" />
          <div className="grid gap-6 md:grid-cols-3">
            <SkeletonCard figure lines={0} label="Loading the total earned" />
            <SkeletonCard figure lines={0} label="Loading the total projected" />
            <SkeletonCard figure lines={0} label="Loading the projection at scheduled lengths" />
          </div>
          <Surface padding="sm">
            <SkeletonRows rows={6} label="Loading the staff payroll" />
          </Surface>
        </div>
      ) : payrollError ? (
        // Every figure on this screen comes from one call, so a failed call
        // has to say so. Rendering the empty state instead would tell an
        // admin that nobody worked this month.
        <ErrorState
          title="Payroll could not be calculated"
          body={
            <>
              {payrollError instanceof Error ? payrollError.message : "The payroll service did not answer."}
              {" "}No figures are shown rather than figures that might be wrong.
            </>
          }
          onRetry={() => { void refetchPayroll(); }}
          retrying={payrollFetching}
          retryLabel="Ask the payroll function again"
          retryingLabel="Asking again…"
        />
      ) : (
        <>
          <PayrollMonthLock
            month={selectedMonth}
            liveReady={!!payrollData}
            live={(payrollData ?? []).map((p) => ({
              id: p.staff.id,
              staffType: p.staffType,
              name: p.staff.full_name,
              totalEarned: p.totalEarned,
            }))}
          />

          <Section
            title="This month"
            description={isClosed ? `${monthLabel}, worked out today (not the figures as closed)` : monthLabel}
            divided={false}
          >
            <StatRow columns={3} phoneColumns={1}>
              <Stat label="Total Earned (Held Sessions)" value={formatVND(grandTotalEarned)} />
              <Stat label="Total Projected (Held + Scheduled)" value={formatVND(grandTotalProjected)} />
              {/* The same month with every wrong-length session re-costed at the
                  length its day is scheduled for. When this differs from Projected,
                  a session runs a length its class never holds, and either the
                  times or the weekly schedule is wrong. */}
              <Stat
                label={
                  <span className="inline-flex items-center gap-1.5">
                    {grandVariance !== 0 && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-hec-warn" aria-hidden="true" />}
                    Projected at scheduled lengths
                  </span>
                }
                value={formatVND(grandTotalExpected)}
                comparison={
                  grandVariance !== 0 ? (
                    <span className="font-medium text-hec-warn">
                      <span className="whitespace-nowrap tabular-nums">
                        {grandVariance > 0 ? "+" : "−"}
                        {formatVND(Math.abs(grandVariance))}
                      </span>{" "}
                      against the scheduled lengths
                    </span>
                  ) : undefined
                }
              />
            </StatRow>
          </Section>

          {allMismatches.length > 0 && (
            <section
              aria-labelledby="payroll-mismatch-title"
              className="space-y-3 rounded-hec-lg border border-hec-warn/30 bg-hec-warn-tint p-4 sm:p-6"
            >
              <h3 id="payroll-mismatch-title" className="flex items-start gap-2 text-hec-h3 font-semibold text-hec-ink">
                <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
                {allMismatches.length} session{allMismatches.length === 1 ? "" : "s"} do not match their
                class length
              </h3>
              <p className="text-hec-small text-hec-ink-soft">
                {grandVariance !== 0 ? (
                  <>
                    For staff paid by the hour these change this month's total by{" "}
                    <strong className="whitespace-nowrap tabular-nums text-hec-ink">
                      {grandVariance > 0 ? "+" : "−"}
                      {formatVND(Math.abs(grandVariance))}
                    </strong>
                    .{" "}
                  </>
                ) : null}
                {freeMismatches > 0 && (
                  <>
                    {freeMismatches === allMismatches.length ? "These" : `${freeMismatches} of these`}{" "}
                    cost nothing extra — that staff member is paid per session — but the
                    times still disagree with the schedule.{" "}
                  </>
                )}
                Either the session times or the class setting is wrong.
              </p>
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {allMismatches.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-hec-sm bg-hec-surface px-3 py-1.5 text-hec-caption text-hec-ink"
                  >
                    <span className="min-w-0 break-words font-medium">
                      {dayjs(m.date).format("ddd D MMM")} · {m.className}
                    </span>
                    <span className="min-w-0 break-words text-hec-ink-soft">{m.staffName}</span>
                    <span className="tabular-nums">
                      {formatMinutes(m.actualMinutes)} vs {formatMinutes(m.expectedMinutes)} set
                    </span>
                    <span className="whitespace-nowrap font-semibold tabular-nums text-hec-warn">
                      {formatSignedMinutes(m.deltaMinutes)}
                      {/* No money shown for per-session staff: "+0 ₫" would
                          read as a rounding artefact rather than as "the
                          length does not change what this costs". */}
                      {m.costsMoney ? (
                        <>
                          {" · "}
                          {m.deltaAmount > 0 ? "+" : "−"}
                          {formatVND(Math.abs(m.deltaAmount))}
                        </>
                      ) : (
                        <span className="font-normal text-hec-ink-soft"> · no cost</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Section
            title="Staff Payroll Summary"
            description={
              isClosed
                ? `Payroll for ${monthLabel}, worked out today. What each person was paid at the close is in the month-close panel above.`
                : `Payroll for ${monthLabel}`
            }
          >
            {!payrollData || payrollData.length === 0 ? (
              <EmptyState
                title="No payroll data available"
                body={`The payroll function returned no staff for ${monthLabel}.`}
              />
            ) : (
              <>
                {/* From lg: the table. Below lg: one row per person (eight
                    columns of figures do not fit a phone or a narrow window). */}
                <div className="hidden lg:block">
                  <Table caption={`Staff payroll for ${monthLabel}`}>
                    <Thead>
                      <tr>
                        {/* Bottom-aligned, so a two-line heading sits on the same line as the one-line ones. */}
                        <Th className="align-bottom">Staff</Th>
                        <Th className="align-bottom">Rate</Th>
                        <Th numeric className="align-bottom">Held</Th>
                        <Th numeric className="align-bottom">Scheduled</Th>
                        <Th numeric className="align-bottom">Earned</Th>
                        <Th numeric className="align-bottom">Projected</Th>
                        <Th numeric className="align-bottom">Total Projected</Th>
                        <Th numeric className="align-bottom pr-6">vs schedule</Th>
                      </tr>
                    </Thead>
                    <Tbody>
                      {payrollData.map((payroll) => (
                        <Tr key={`${payroll.staffType}-${payroll.staff.id}`}>
                          <Td className="min-w-40 font-medium">
                            {payroll.staff.full_name}
                            <span className="mt-0.5 block text-hec-caption font-normal text-hec-ink-soft">
                              {payroll.staffType === "ta" ? "TA" : "Teacher"}
                              {payroll.staff.is_active === false && " · Archived"}
                            </span>
                          </Td>
                          <Td className="whitespace-nowrap text-hec-caption text-hec-ink-soft tabular-nums">
                            {describeRate(payroll.staff)}
                          </Td>
                          <TdNum>{payroll.heldSessions}</TdNum>
                          <TdNum className="text-hec-ink-soft">{payroll.scheduledSessions}</TdNum>
                          <TdNum>{formatVND(payroll.totalEarned)}</TdNum>
                          <TdNum className="text-hec-ink-soft">
                            +{formatVND(payroll.projectedEarnings)}
                          </TdNum>
                          <TdNum className="font-semibold">
                            {formatVND(payroll.totalProjected)}
                          </TdNum>
                          <TdNum className="pr-6">{vsSchedule(payroll)}</TdNum>
                        </Tr>
                      ))}
                      <Tr className="border-t-2 border-hec-ink font-semibold">
                        <Td colSpan={2}>Total</Td>
                        <TdNum>
                          {payrollData.reduce((sum, p) => sum + p.heldSessions, 0)}
                        </TdNum>
                        <TdNum>
                          {payrollData.reduce((sum, p) => sum + p.scheduledSessions, 0)}
                        </TdNum>
                        <TdNum>{formatVND(grandTotalEarned)}</TdNum>
                        <TdNum>
                          +{formatVND(grandTotalProjected - grandTotalEarned)}
                        </TdNum>
                        <TdNum>{formatVND(grandTotalProjected)}</TdNum>
                        <TdNum className="pr-6">
                          {grandVariance === 0 ? (
                            <span className="text-hec-caption font-normal text-hec-ink-soft">matches</span>
                          ) : (
                            <span className="whitespace-nowrap tabular-nums text-hec-warn">
                              {grandVariance > 0 ? "+" : "−"}
                              {formatVND(Math.abs(grandVariance))}
                            </span>
                          )}
                        </TdNum>
                      </Tr>
                    </Tbody>
                  </Table>
                </div>

                <div className="space-y-4 lg:hidden">
                  <RowList aria-label={`Staff payroll for ${monthLabel}`}>
                    {payrollData.map((payroll) => (
                      <RowItem
                        key={`${payroll.staffType}-${payroll.staff.id}`}
                        title={payroll.staff.full_name}
                        description={
                          <>
                            {payroll.staffType === "ta" ? "TA" : "Teacher"}
                            {payroll.staff.is_active === false && " · Archived"}
                          </>
                        }
                        trailing={
                          <div className="text-right">
                            <p className="text-hec-caption font-medium text-hec-ink-soft">Earned</p>
                            <p className="whitespace-nowrap text-hec-body font-semibold tabular-nums text-hec-ink">{formatVND(payroll.totalEarned)}</p>
                          </div>
                        }
                        fields={[
                          { label: "Rate", value: describeRate(payroll.staff), numeric: true },
                          { label: "Held", value: payroll.heldSessions, numeric: true },
                          { label: "Scheduled", value: payroll.scheduledSessions, numeric: true },
                          { label: "Projected", value: `+${formatVND(payroll.projectedEarnings)}`, numeric: true },
                          { label: "Total Projected", value: formatVND(payroll.totalProjected), numeric: true },
                          { label: "vs schedule", value: vsSchedule(payroll), numeric: true },
                        ]}
                      />
                    ))}
                  </RowList>

                  <Surface padding="sm" aria-label={`Totals for ${monthLabel}`}>
                    <dl className="space-y-2 text-hec-small text-hec-ink">
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="min-w-0 text-hec-ink-soft">Held</dt>
                        <dd className="shrink-0 whitespace-nowrap tabular-nums">
                          {payrollData.reduce((sum, p) => sum + p.heldSessions, 0)}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="min-w-0 text-hec-ink-soft">Scheduled</dt>
                        <dd className="shrink-0 whitespace-nowrap tabular-nums">
                          {payrollData.reduce((sum, p) => sum + p.scheduledSessions, 0)}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="min-w-0 text-hec-ink-soft">Projected</dt>
                        <dd className="shrink-0 whitespace-nowrap tabular-nums">
                          +{formatVND(grandTotalProjected - grandTotalEarned)}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="min-w-0 text-hec-ink-soft">Total Projected</dt>
                        <dd className="shrink-0 whitespace-nowrap tabular-nums">{formatVND(grandTotalProjected)}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="min-w-0 text-hec-ink-soft">vs schedule</dt>
                        <dd className="shrink-0">
                          {grandVariance === 0 ? (
                            <span className="text-hec-caption font-normal text-hec-ink-soft">matches</span>
                          ) : (
                            <span className="whitespace-nowrap tabular-nums text-hec-warn">
                              {grandVariance > 0 ? "+" : "−"}
                              {formatVND(Math.abs(grandVariance))}
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 border-t-2 border-hec-ink pt-3">
                        <dt className="min-w-0 font-semibold">Total Earned</dt>
                        <dd className="shrink-0 whitespace-nowrap text-hec-h2 font-semibold tabular-nums">{formatVND(grandTotalEarned)}</dd>
                      </div>
                    </dl>
                  </Surface>
                </div>
              </>
            )}
          </Section>
        </>
      )}
    </Page>
  );
}
