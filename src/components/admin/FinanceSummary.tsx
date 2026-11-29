import { useState } from "react";
import { DurationVarianceNotice } from "@/components/shared/DurationVarianceNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Lock, AlertTriangle, Eye, EyeOff } from "lucide-react";
import { useFinanceOverview, LOST_REVENUE_THRESHOLD_VND, FinanceMetrics } from "@/hooks/useFinanceOverview";
import { useEarliestFinanceMonth } from "@/hooks/useEarliestFinanceMonth";
import { MonthPicker } from "@/components/MonthPicker";
import { dayjs, monthKey } from "@/lib/date";
import { formatVND } from "@/lib/money";
import { Section, Stat, StatRow, SkeletonRows, ErrorState, Money } from "@/components/aurelia";


/** The supporting figures, one step under Owed / Collected and the Net figure (Stat draws text-hec-figure). Size only. */
const SUPPORTING_FIGURES = "[&_.text-hec-figure]:text-hec-h1";

function formatClosedDate(iso: string): string {
  // "D MMM YYYY", the one date form across finance (R2 m14).
  return dayjs(iso).format("D MMM YYYY");
}

export function FinanceSummary({ period }: { period?: { value: string; onChange: (month: string) => void } }) {
  const { data: earliestMonth } = useEarliestFinanceMonth();
  const [localMonth, setLocalMonth] = useState(monthKey);
  const selectedMonth = period?.value ?? localMonth;
  const setSelectedMonth = period?.onChange ?? setLocalMonth;
  const [showLiveOnClosed, setShowLiveOnClosed] = useState(false);

  const { data, isLoading, isError, refetch, isFetching } = useFinanceOverview(selectedMonth);

  // Pick the metrics set to display:
  //   - Open month: always live.
  //   - Closed month: snapshot by default; admin can toggle to inspect live.
  const displayed: FinanceMetrics = data
    ? data.isClosed && data.snapshot && !showLiveOnClosed
      ? data.snapshot
      : data.live
    : ({
        totalExpectedRevenue: 0,
        totalCollected: 0,
        totalOutstanding: 0,
        lostRevenueCount: 0,
        lostRevenueVnd: 0,
        grossTuition: 0,
        totalDiscounts: 0,
        totalTuitionThisMonth: 0,
        collectionRate: 0,
        studentCount: 0,
      } as FinanceMetrics);

  const showingMode = data?.isClosed
    ? showLiveOnClosed
      ? "live"
      : "snapshot"
    : "live";

  // A read that failed falls back to 0 inside the hook. Those zeros are never
  // shown as figures and never turned into a net (the Executive report's rule).
  const payrollOut = !!data?.payrollUnavailable;
  const opsOut = !!data?.expendituresFailed;
  const netOut = payrollOut || opsOut;
  const missing = [payrollOut ? "payroll" : null, opsOut ? "the operating costs" : null]
    .filter(Boolean)
    .join(" and ");
  const monthLabel = dayjs(selectedMonth).format("MMMM YYYY");

  return (
    <TooltipProvider>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex flex-wrap items-center gap-2 font-display text-hec-h1 font-medium text-hec-ink">
              Summary, {monthLabel}
              {data?.isClosed && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge variant="outline" className="gap-1 border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf">
                      <Lock className="h-3 w-3" />
                      Closed
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="text-xs">
                      All {displayed.studentCount} students snapshotted. Closed{" "}
                      {data.closedAt ? formatClosedDate(data.closedAt) : "—"}.
                    </p>
                  </TooltipContent>
                </Tooltip>
              )}
              {data?.drift?.hasMaterialDrift && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge variant="outline" className="gap-1 border-hec-warn/30 bg-hec-warn-tint text-hec-warn">
                      <AlertTriangle className="h-3 w-3" />
                      Drift
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    <div className="text-xs space-y-1 max-w-[260px]">
                      <p className="font-semibold">Live recompute differs from snapshot</p>
                      {Math.abs(data.drift.revenueDelta) > 0 && (
                        <p>Revenue: {data.drift.revenueDelta > 0 ? "+" : ""}{formatVND(data.drift.revenueDelta)}</p>
                      )}
                      {Math.abs(data.drift.collectedDelta) > 0 && (
                        <p>Collected: {data.drift.collectedDelta > 0 ? "+" : ""}{formatVND(data.drift.collectedDelta)}</p>
                      )}
                      <p className="opacity-80">
                        Sessions/attendance/payments were edited after this month closed.
                      </p>
                    </div>
                  </TooltipContent>
                </Tooltip>
              )}
            </h2>
            <p className="mt-1 text-hec-small text-hec-ink-soft">
              {showingMode === "snapshot"
                ? "Showing audit-grade snapshot. Toggle to live to inspect drift."
                : "Showing live values — every session add/cancel is reflected immediately."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data?.isClosed && (
              <Button
                variant="outline"
                size="sm"
                className="min-h-hec-target gap-2"
                onClick={() => setShowLiveOnClosed((v) => !v)}
              >
                {showLiveOnClosed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showLiveOnClosed ? "Show snapshot" : "Show live"}
              </Button>
            )}
            <MonthPicker
              value={selectedMonth}
              onChange={setSelectedMonth}
              minMonth={earliestMonth}
              maxMonth={dayjs().tz().add(2, "month").format("YYYY-MM")}
            />
          </div>
        </div>

        {/* A failed read is never a row of zeros; loading is shaped like the figures. */}
        {isLoading ? (
          <SkeletonRows rows={4} label="Loading the finance summary" />
        ) : isError && !data ? (
          <ErrorState
            title={`The finance summary for ${dayjs(selectedMonth).format("MMMM YYYY")} could not be loaded`}
            body="No figure is shown rather than a zero. Nothing was changed."
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : (
          <>
            {/* What is owed and what came in answer the page first, at figure
                size; the rest of the bills sit one step down (R2 craft). The
                same figures as before, in a new order. */}
            <Section title="Owed and collected" size="md" as="h3" divided={false}>
              <div className="space-y-6">
                <StatRow columns={2} phoneColumns={1}>
                  <Stat
                    label="Outstanding, net of credit"
                    value={formatVND(displayed.totalOutstanding)}
                    hint="Expected − Collected, so credit and overpayments are already taken off"
                  />
                  <Stat
                    label="Total Collected"
                    value={formatVND(displayed.totalCollected)}
                    hint={`${displayed.collectionRate}% of expected`}
                  />
                </StatRow>
                <StatRow columns={2} phoneColumns={1} className={SUPPORTING_FIGURES}>
                  <Stat
                    label="Total Expected Revenue"
                    value={formatVND(displayed.totalExpectedRevenue)}
                    hint={`${displayed.studentCount} student${displayed.studentCount === 1 ? "" : "s"} • includes carry-in`}
                  />
                  <Stat
                    label="Lost Revenues"
                    value={`${displayed.lostRevenueCount} student${displayed.lostRevenueCount === 1 ? "" : "s"}`}
                    hint={
                      <>
                        <Money amount={displayed.lostRevenueVnd} /> • debt &gt; <Money amount={LOST_REVENUE_THRESHOLD_VND} />
                      </>
                    }
                  />
                </StatRow>
              </div>
            </Section>

            {/* Secondary: what was billed, what it cost, then the net */}
            <Section title="Billed and costs" size="md" as="h3">
              <StatRow columns={4} phoneColumns={1} className={SUPPORTING_FIGURES}>
                <Stat
                  label="Billed (this month)"
                  value={formatVND(displayed.totalTuitionThisMonth)}
                  hint={
                    <span className="block space-y-1 tabular-nums">
                      <span className="block">Gross: <Money amount={displayed.grossTuition} /></span>
                      <span className="block">Discounts: <span className="whitespace-nowrap">{`−${formatVND(displayed.totalDiscounts)}`}</span></span>
                    </span>
                  }
                />
                <Stat
                  label="Teacher Salary"
                  // calculate-payroll failed: the hook reports 0, which is not the wage bill. Say so instead.
                  value={payrollOut ? <Unavailable /> : formatVND(data?.totalSalaryActual ?? 0)}
                  hint={
                    <span className="block space-y-1">
                      <span className="block tabular-nums">
                        Projected: {payrollOut ? "figure unavailable" : <Money amount={data?.totalSalaryProjected ?? 0} />}
                      </span>
                      {payrollOut && (
                        <span className="block text-hec-warn">
                          Payroll could not be calculated. This is not zero.
                        </span>
                      )}
                      <span className="block">
                        <DurationVarianceNotice
                          count={data?.payrollDiscrepancies ?? 0}
                          varianceAmount={data?.payrollVariance}
                        />
                      </span>
                    </span>
                  }
                />

                {/* The headline is operating spend, which is what Net Profit
                    subtracts on top of salary - not the whole ledger. Booking the
                    payroll to expenditures puts the wage bill in the ledger as
                    well as on the Teacher Salary card, and for a while net
                    subtracted both, so pressing the button made the month look
                    44M worse. The payroll in the ledger is called out underneath
                    instead, so the two cards still add up to the Expenditures
                    page total.

                    Excused loss is deliberately NOT added in either: it is
                    revenue never earned, not money paid out, and summing the two
                    produced a headline that could read in the millions while
                    actual spend was zero. */}
                <Stat
                  label="Expenditures"
                  // The expenditures read failed: the hook reports none, which is not the month's costs.
                  value={opsOut ? <Unavailable /> : formatVND(data?.operatingExpenditures ?? 0)}
                  hint={
                    opsOut ? (
                      <span className="block text-hec-warn">
                        The month's expenditures could not be loaded. This is not zero.
                      </span>
                    ) : (
                      <span className="block space-y-1">
                        <span className="block">Operating costs • subtracted from net</span>
                        {(data?.payrollExpenditures ?? 0) > 0 && (
                          <span className="block tabular-nums">
                            + <Money amount={data?.payrollExpenditures ?? 0} /> payroll booked here, counted once
                            under Teacher Salary
                          </span>
                        )}
                      </span>
                    )
                  }
                  action={opsOut ? { label: isFetching ? "Reading again…" : "Retry", onClick: () => { void refetch(); } } : undefined}
                />
                <Stat
                  label="Excused Loss"
                  value={data?.excusedLoss === null ? <Unavailable /> : formatVND(data?.excusedLoss ?? 0)}
                  hint="Revenue forgone to excused absences • not a cost"
                />
              </StatRow>
            </Section>

            {/* Net: the month's bottom line, the only figure under the 2 px ink rule (DS s.14). */}
            {/* The page's conclusion: the largest figure on it (display size, sans,
                tabular), while the eight figures above sit one step down at h1 size
                (R1 m6). Red only together with the word "Loss". */}
            {/* When payroll or the expenditures could not be read, no net is
                drawn at all (the Executive report's rule): a sentence says it
                cannot be worked out yet and why, with Retry. The figure is the
                page's largest only when every part of it was read. */}
            <section aria-labelledby="finance-net" className="border-t-2 border-hec-ink pt-4">
              <h3 id="finance-net" className="text-hec-body font-semibold text-hec-ink">
                Net Profit, {monthLabel}
              </h3>
              <p className="text-hec-small text-hec-ink-soft">
                Billed this month less teacher salary and operating costs.
              </p>
              {netOut ? (
                <div role="status" className="mt-2 space-y-3">
                  <p className="text-hec-h3 font-semibold text-hec-ink">Cannot be worked out yet</p>
                  <p className="max-w-prose text-hec-small text-hec-ink-soft">
                    Net profit needs {missing}, which could not be read. Retry when it loads.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-hec-target"
                    onClick={() => { void refetch(); }}
                    disabled={isFetching}
                  >
                    {isFetching ? "Reading again…" : "Retry"}
                  </Button>
                </div>
              ) : (
              <>
              {showingMode === "live" && data?.isClosed && (
                // The net is always the closed month's (snapshot) figure, even
                // while the eight figures above show the live recompute.
                <p className="mt-1 text-hec-small text-hec-ink-soft">
                  As closed: this figure is from the month's snapshot, not the live values shown above.
                </p>
              )}
              <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-hec-ink">
                <span
                  className={`whitespace-nowrap font-sans text-hec-display font-semibold tabular-nums ${
                    (data?.netActual ?? 0) < 0 ? "text-hec-danger" : "text-hec-ink"
                  }`}
                >
                  {formatVND(data?.netActual ?? 0)}
                </span>
                {(data?.netActual ?? 0) < 0 && (
                  <span className="inline-flex items-center gap-1 text-hec-small font-medium text-hec-danger">
                    <AlertTriangle aria-hidden className="h-4 w-4" />
                    Loss
                  </span>
                )}
              </p>
              <p className="text-hec-small tabular-nums text-hec-ink-soft">
                Projected: <Money amount={data?.netProjected ?? 0} />
              </p>
              </>
              )}
              <div className="mt-1 text-hec-small">
                <DurationVarianceNotice
                  count={data?.payrollDiscrepancies ?? 0}
                  varianceAmount={data?.payrollVariance}
                />
              </div>
            </section>
          </>
        )}
      </div>
    </TooltipProvider>
  );
}

/** A figure that did not arrive: a dash for the eye, the words for a screen reader. Never 0. */
function Unavailable() {
  return (
    <>
      <span aria-hidden>—</span>
      <span className="sr-only">Figure unavailable</span>
    </>
  );
}
