import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { buildEnrolledMonths, defaultMonth, type MonthOption } from "@/lib/enrolledMonths";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Award, DollarSign, AlertTriangle, PlusCircle } from "lucide-react";
import { useStudentMonthFinance, formatVND, getMonthOptions } from "@/hooks/useStudentMonthFinance";
import { InvoiceDownloadButton } from "@/components/invoice/InvoiceDownloadButton";
import { checkStudentFinanceParity } from "@/lib/dev/parityCheck";
import { useAuth } from "@/hooks/useAuth";
import { getPaymentStatus, getTuitionStatusBadge, getIvoryTuitionStatusBadge } from "@/lib/tuitionStatus";
import { useIvory } from "@/hooks/useIvory";
import { cn } from "@/lib/utils";
import { PriorBalanceBreakdown } from "./PriorBalanceBreakdown";
import { BillFreezePanel, useBillFreeze } from "./BillFreezePanel";
import { FreeTrialPanel } from "./FreeTrialPanel";
import { Lock } from "lucide-react";
import { siblingDiscountFor } from "@/lib/tuitionFigures";
import { sincePaidLine } from "@/lib/sincePaidLine";
import { EmptyState, ErrorState } from "@/components/aurelia";
import { TuitionLine, TuitionStatementSkeleton } from "@/components/family/tuition/TuitionStatement";

// Ivory (A4.6) strings. This tab renders on the admin student page only, so it keeps
// the old classes until the staff area flips (useIvory). Amounts: ink, sans, tabular,
// never wrapped (DS s.14); state is carried by the panel tint and the words beside it.
const LABEL = "font-sans text-hec-small font-medium text-hec-ink-soft";
const AMOUNT = "whitespace-nowrap text-hec-h2 font-semibold tabular-nums text-hec-ink";
const CAPTION = "mt-1 text-hec-caption text-hec-ink-soft";

const CURRENT_MONTH = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
})();

export function StudentTuitionTab({ studentId }: { studentId: string }) {
  const [selectedMonth, setSelectedMonth] = useState(CURRENT_MONTH);
  const [userPicked, setUserPicked] = useState(false);

  const { data: monthOptions } = useQuery({
    queryKey: ["student-enrolled-months", studentId],
    queryFn: async (): Promise<MonthOption[]> => {
      const [enr, inv, att] = await Promise.all([
        supabase.from("enrollments").select("start_date, end_date, classes(name)").eq("student_id", studentId),
        supabase.from("invoices").select("month").eq("student_id", studentId),
        supabase.from("attendance").select("sessions(date, classes(name))").eq("student_id", studentId).limit(5000),
      ]);
      const one = (x: any) => (Array.isArray(x) ? x[0] : x);
      const spans = (enr.data ?? []).map((e: any) => ({
        start_date: e.start_date, end_date: e.end_date, className: one(e.classes)?.name ?? null,
      }));
      const extra = [
        ...(inv.data ?? []).filter((i: any) => i.month).map((i: any) => ({ month: i.month as string })),
        ...(att.data ?? []).map((a: any) => one(a.sessions)).filter((s: any) => s?.date)
          .map((s: any) => ({ month: s.date as string, className: one(s.classes)?.name ?? null })),
      ];
      return buildEnrolledMonths(spans, extra, CURRENT_MONTH);
    },
  });

  useEffect(() => {
    if (!userPicked && monthOptions?.length) setSelectedMonth(defaultMonth(monthOptions, CURRENT_MONTH));
  }, [monthOptions, userPicked]);

  const pickerOptions: MonthOption[] = monthOptions?.length
    ? monthOptions
    : getMonthOptions().map((o) => ({ ...o, classes: [] }));
  
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const ivory = useIvory();

  // Fetch invoice data - same as PDF download
  const { data: tuitionData, isLoading, isError, refetch, isFetching } = useStudentMonthFinance(studentId, selectedMonth);
  const { data: freezeBills = [] } = useBillFreeze(studentId);
  const lockedMonths = new Set(freezeBills.filter((b) => b.tuition_frozen).map((b) => b.month.slice(0, 7)));

  // Real-time sync - invalidate on changes
  useEffect(() => {
    const paymentsChannel = supabase
      .channel("student-payments-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
          filter: `student_id=eq.${studentId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["student-month-finance", studentId] });
        }
      )
      .subscribe();

    const invoicesChannel = supabase
      .channel("student-invoices-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "invoices",
          filter: `student_id=eq.${studentId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["student-month-finance", studentId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(paymentsChannel);
      supabase.removeChannel(invoicesChannel);
    };
  }, [studentId, queryClient]);

  // Dev-only parity check - compare Admin vs Student data
  useEffect(() => {
    if (import.meta.env.DEV && tuitionData) {
      checkStudentFinanceParity(studentId, selectedMonth, {
        cumulativePaidAmount: tuitionData.cumulativePaidAmount,
        totalAmount: tuitionData.totalAmount,
        baseAmount: tuitionData.baseAmount,
        totalDiscount: tuitionData.totalDiscount,
        balance: tuitionData.balance,
      });
    }
  }, [tuitionData, studentId, selectedMonth]);


  // Status badge - using shared utility
  const statusBadge = tuitionData ? (ivory ? getIvoryTuitionStatusBadge : getTuitionStatusBadge)(getPaymentStatus({
    carryOutDebt: tuitionData.carryOutDebt,
    carryOutCredit: tuitionData.carryOutCredit,
    totalAmount: tuitionData.totalAmount,
    monthPayments: tuitionData.monthPayments,
    settledInMonth: tuitionData.settledInMonth,
  }), tuitionData.settledInMonth) : null;

  if (isLoading) {
    return <TuitionStatementSkeleton label="Loading this child's tuition" />;
  }

  // A failed read is never "no data": the admin would read it as nothing billed.
  if (isError && !tuitionData) {
    return (
      <ErrorState
        title="This child's tuition could not be loaded"
        body="calculate-tuition did not answer. No figure is shown rather than a zero; nothing was changed."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  if (!tuitionData) {
    return (
      <EmptyState
        kind="none"
        title="No tuition data for this month"
        body="calculate-tuition returned no bill for the month chosen."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Month Selector and Filters - Match Admin Finance */}
      <div className="space-y-4">
        <div className={cn(ivory ? "flex flex-wrap items-center justify-between gap-3" : "flex items-center justify-between")}>
          <div className="flex items-center gap-2">
            <DollarSign className={cn("h-5 w-5", ivory && "shrink-0 text-hec-ink-soft")} />
            <h2 className={cn(ivory ? "font-display text-hec-h2 font-medium text-hec-ink" : "text-2xl font-bold")}>Tuition Overview</h2>
          </div>
          <Select value={selectedMonth} onValueChange={(v) => { setUserPicked(true); setSelectedMonth(v); }}>
            <SelectTrigger aria-label={ivory ? "Month" : undefined} className={cn(ivory ? "w-full sm:w-[280px]" : "w-[280px]")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              {pickerOptions.map(({ value, label, classes }) => (
                <SelectItem key={value} value={value}>
                  {lockedMonths.has(value) && <Lock className="inline h-3 w-3 mr-1" aria-label="Locked" />}
                  {label}
                  {classes.length > 0 && (
                    <span className={cn(ivory ? "text-hec-ink-soft" : "text-muted-foreground")}> · {classes.join(", ")}</span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

      </div>

      {/* Status and Invoice - Match Admin Finance */}
      <div className={cn(ivory ? "flex flex-wrap items-center justify-between gap-3 rounded-hec-md bg-hec-sunken p-4" : "flex items-center justify-between p-4 bg-muted/50 rounded-lg")}>
        <div className={cn(ivory ? "flex flex-wrap items-center gap-2" : "flex items-center gap-2")}>
          {statusBadge}
          {lockedMonths.has(selectedMonth) && (
            <Badge className="gap-1"><Lock className="h-3 w-3" /> Bill locked</Badge>
          )}
          {tuitionData.totalDiscount > 0 && (
            <Badge variant="outline">Discount Applied</Badge>
          )}
          {tuitionData.siblingState?.status === 'assigned' && tuitionData.siblingState?.isWinner && (
            <Badge variant="secondary" className="gap-1">
              <Award className="h-3 w-3" />
              Sibling {tuitionData.siblingState.percent}%
              {tuitionData.siblingState.winnerClassId && ' (1 class)'}
            </Badge>
          )}
          {tuitionData.siblingState?.status === 'pending' && (
            <Badge variant="outline" className={cn(ivory ? "border-hec-warn/30 bg-hec-warn-tint text-hec-warn" : "text-yellow-600 border-yellow-600")}>
              Sibling Pending
            </Badge>
          )}
        </div>
        <div className={cn(ivory ? "flex flex-wrap items-center gap-2" : "flex items-center gap-2")}>
          {/* No bill while the family discount is unresolved: the PDF would print a total
              that may still change (the panel below says so in words). */}
          {tuitionData.siblingState?.status === 'unresolved' ? (
            <span className={cn(ivory ? "text-hec-small text-hec-ink-soft" : "text-sm text-muted-foreground")}>
              Bill available once the family discount is worked out
            </span>
          ) : (
            <InvoiceDownloadButton
              studentId={studentId}
              month={selectedMonth}
              variant="default"
              size="sm"
            />
          )}
        </div>
      </div>

      {/* What this month's payment paid for, in one sentence (the function's own answer, worded by sincePaidLine). */}
      {(() => {
        const line = sincePaidLine(tuitionData.sincePaid);
        if (!line && !tuitionData.heldMessage) return null;
        return (
          <div
            role="note"
            className={cn(
              ivory ? "rounded-hec-md border border-hec-line bg-hec-surface p-4 text-hec-small" : "rounded-lg border p-4 text-sm",
              line?.tone === "check" && (ivory ? "border-hec-warn/40" : "border-yellow-600"),
            )}
          >
            {line && (
              <>
                <p>{line.en}</p>
                <p className={cn(ivory ? "text-hec-ink-soft mt-1" : "text-muted-foreground mt-1")}>{line.vi}</p>
              </>
            )}
            {tuitionData.heldMessage && (
              <p className={cn(line && "mt-2", ivory ? "text-hec-ink-soft" : "text-muted-foreground")}>
                This month is closed, so the bill stays as it was charged.
              </p>
            )}
          </div>
        );
      })()}

      {/* Family discount still being worked out: said in words (the hook asks again by itself, lib/siblingRetry). */}
      {tuitionData.siblingState?.status === 'unresolved' && (
        <div role="status" className="flex items-start gap-3 rounded-hec-lg border border-hec-warn/30 bg-hec-warn-tint p-4">
          <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-hec-warn" />
          <div className="min-w-0 space-y-1 text-hec-small text-hec-ink">
            <p className="font-semibold">The family discount for this month is still being worked out.</p>
            <p className="text-hec-ink-soft">The figures below are provisional and may change; this page asks calculate-tuition again by itself.</p>
          </div>
        </div>
      )}

      {/* The statement (DS s.14): what is outstanding is the largest figure, the one under the 2 px ink rule,
          with its state in words; then the lines that make it up, in the function's order. Every figure is
          calculate-tuition's, printed exactly as this tab printed it before. */}
      <section aria-labelledby="student-tuition-total" className="space-y-6">
        <div className="border-t-2 border-hec-ink pt-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            {/* The heading names the figure under it (R1 m2): what is due, a credit, or
                nothing. The state badge is shown once, in the bar above. */}
            <h3 id="student-tuition-total" className="min-w-0 text-hec-body font-semibold text-hec-ink">
              {tuitionData.carryOutDebt > 0
                ? "Amount due"
                : tuitionData.carryOutCredit > 0
                  ? "Credit carried to next month"
                  : "Nothing outstanding"}
            </h3>
          </div>
          <p className="mt-2 whitespace-nowrap font-sans text-hec-display font-semibold tabular-nums text-hec-ink">
            {formatVND(tuitionData.carryOutDebt > 0 ? tuitionData.carryOutDebt : tuitionData.carryOutCredit)}
          </p>
        </div>

        <dl className="space-y-3 text-hec-body text-hec-ink">
          <TuitionLine
            label={<>Sessions<span className="block text-hec-caption text-hec-ink-soft">Scheduled this month</span></>}
            value={tuitionData.sessionCount}
          />
          <TuitionLine
            label={<>Base Tuition<span className="block text-hec-caption text-hec-ink-soft">Before discounts</span></>}
            value={formatVND(tuitionData.baseAmount)}
          />
          <TuitionLine
            label="Discounts"
            value={`-${formatVND(tuitionData.totalDiscount)}`}
            detail={
              tuitionData.discounts && tuitionData.discounts.length > 0 ? (
                <span className="mt-1 block space-y-1">
                  {tuitionData.discounts.map((d: any, i) => (
                    <span key={i} className="block text-hec-caption tabular-nums text-hec-ink">
                      {d.name}: <span className="whitespace-nowrap">-{formatVND(d.amount)}</span>
                      {d.appliedToClass && (
                        <span className="ml-1 text-hec-caption text-hec-ink-soft">
                          ({d.appliedToClass})
                        </span>
                      )}
                      {d.isRateAdjustment && d.overrideRate && d.defaultRate && (
                        <span className="block text-hec-caption text-hec-ink">
                          Custom: <span className="whitespace-nowrap">{formatVND(d.overrideRate)}</span>/session (saves <span className="whitespace-nowrap">{formatVND(d.savingsPerSession || 0)}</span>/session from <span className="whitespace-nowrap">{formatVND(d.defaultRate)}</span>)
                        </span>
                      )}
                      {d.isSiblingWinner && d.appliedToClass && (
                        <span className="block text-hec-caption text-hec-ink-soft">
                          Applied to one class only
                        </span>
                      )}
                    </span>
                  ))}
                </span>
              ) : null
            }
          />
          <TuitionLine
            label={<>Current Charges<span className="block text-hec-caption text-hec-ink-soft">This month only</span></>}
            value={formatVND(tuitionData.totalAmount)}
          />
          <TuitionLine
            label={
              <>
                Prior Balance
                <span className="mt-0.5 flex items-center gap-1 text-hec-caption font-medium text-hec-ink-soft">
                  {tuitionData.carryInCredit > 0 ? (
                    <><PlusCircle aria-hidden className="h-3.5 w-3.5 shrink-0" /> Credit (Family overpaid)</>
                  ) : tuitionData.carryInDebt > 0 ? (
                    <><AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0" /> Debt (Family owes)</>
                  ) : 'No carry-over'}
                </span>
              </>
            }
            value={
              tuitionData.carryInCredit > 0
                ? `+${formatVND(tuitionData.carryInCredit)}`
                : tuitionData.carryInDebt > 0
                  ? `-${formatVND(tuitionData.carryInDebt)}`
                  : formatVND(0)
            }
          />
        </dl>

        {/* Prior Balance Breakdown */}
        {tuitionData.priorBalanceBreakdown && (
          <PriorBalanceBreakdown breakdown={tuitionData.priorBalanceBreakdown} studentId={studentId} />
        )}

        <dl className="space-y-3 text-hec-body text-hec-ink">
          <TuitionLine
            strong
            label={<>Final Payable<span className="block text-hec-caption font-normal text-hec-ink-soft">Current + Prior Balance</span></>}
            value={
              // calculate-tuition's carry.payable, not added up here.
              tuitionData.payable === null ? (
                <>
                  <span aria-hidden>—</span>
                  <span className="sr-only">Figure unavailable</span>
                </>
              ) : formatVND(tuitionData.payable)
            }
          />
          <TuitionLine
            label={<>Recorded Payment<span className="block text-hec-caption text-hec-ink-soft">Paid this month</span></>}
            value={formatVND(tuitionData.monthPayments)}
          />
        </dl>
      </section>

      {/* Class Breakdown - Show per-class tuition */}
      {tuitionData.classBreakdown && tuitionData.classBreakdown.length > 0 && (
        <Card className="md:col-span-2 lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className={cn(ivory ? LABEL : "text-sm font-medium text-muted-foreground")}>
              Tuition by Class
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {tuitionData.classBreakdown.map((classItem) => {
                // Check if this is the winner class for sibling discount
                const isWinnerClass = tuitionData.siblingState?.isWinner && 
                                     tuitionData.siblingState?.winnerClassId === classItem.class_id;
                // The sibling discount calculate-tuition applied to this class
                // (its `discounts` line), not re-priced here as amount x percent.
                const siblingDiscountAmount = isWinnerClass
                  ? siblingDiscountFor(tuitionData.discounts, classItem.class_id)
                  : 0;
                const finalAmount = classItem.amount_vnd - siblingDiscountAmount;

                return (
                  <div
                    key={classItem.class_id}
                    className={ivory
                      ? `flex items-start justify-between gap-3 rounded-hec-md border p-3 ${isWinnerClass ? 'border-hec-line-strong bg-hec-sunken' : 'border-hec-line'}`
                      : `flex items-center justify-between p-3 border rounded-lg ${
                      isWinnerClass ? 'bg-green-50/50 border-green-200 dark:bg-green-950/20 dark:border-green-800' : ''
                    }`}
                  >
                    <div className={cn(ivory ? "min-w-0 flex-1 space-y-1" : "space-y-1")}>
                      <div className={cn(ivory ? "flex flex-wrap items-center gap-2" : "flex items-center gap-2")}>
                        <p className={cn(ivory ? "min-w-0 whitespace-normal break-words hyphens-none font-semibold text-hec-ink" : "font-semibold")}>{classItem.class_name}</p>
                        {isWinnerClass && (
                          <Badge variant="default" className={cn(ivory ? "border-hec-line bg-hec-raised text-hec-ink" : "bg-green-600 text-xs")}>
                            Sibling Winner
                          </Badge>
                        )}
                      </div>
                      <p className={cn(ivory ? "text-hec-caption tabular-nums text-hec-ink" : "text-xs text-muted-foreground")}>
                        {classItem.sessions_count} sessions × <span className="whitespace-nowrap">{formatVND(classItem.session_rate_vnd)}</span>
                      </p>
                    </div>
                    <div className={cn(ivory ? "shrink-0 text-right tabular-nums text-hec-ink" : "text-right")}>
                      <p className={cn(ivory ? "whitespace-nowrap font-semibold" : "font-semibold")}>{formatVND(classItem.amount_vnd)}</p>
                      {isWinnerClass && siblingDiscountAmount > 0 && (
                        <>
                          <p className={cn(ivory ? "whitespace-nowrap text-hec-caption" : "text-xs text-green-600 dark:text-green-400")}>
                            -{formatVND(siblingDiscountAmount)} ({tuitionData.siblingState?.percent}%)
                          </p>
                          <p className={cn(ivory ? "whitespace-nowrap text-hec-small font-semibold" : "text-sm font-bold text-green-600 dark:text-green-400")}>
                            = {formatVND(finalAmount)}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Session Details - Match Admin display */}
      {tuitionData.sessionDetails && tuitionData.sessionDetails.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Session Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {tuitionData.sessionDetails.map((session, idx) => (
                <div key={idx} className={cn(ivory ? "flex items-start justify-between gap-3 rounded-hec-md border border-hec-line p-3" : "flex items-center justify-between p-3 border rounded-lg")}>
                  <div className={cn(ivory && "min-w-0")}>
                    <p className={cn(ivory ? "font-medium tabular-nums text-hec-ink" : "font-medium")}>
                      {new Date(session.date).toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric'
                      })}
                    </p>
                    <p className={cn(ivory ? "text-hec-small text-hec-ink-soft" : "text-sm text-muted-foreground")}>
                      Status: {session.status}
                    </p>
                  </div>
                  <p className={cn(ivory ? "shrink-0 whitespace-nowrap font-semibold tabular-nums text-hec-ink" : "font-semibold")}>
                    {formatVND(session.rate)}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {role === "admin" && (
        <FreeTrialPanel studentId={studentId} month={selectedMonth} lessons={tuitionData.lessons} canEdit={role === "admin"} />
      )}

      {role === "admin" && (
        <BillFreezePanel studentId={studentId} canEdit={role === "admin"} />
      )}
    </div>
  );
}