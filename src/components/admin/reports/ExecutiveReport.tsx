/**
 * Reports > Executive: the month on one screen.
 *
 *   1. Red flags - the discrepancy checks (src/lib/finance/paymentChecks.ts),
 *      counted, with the same list Finance > Recorded shows.
 *   2. Cash in against billed - monthTotals over the month's bills and receipts.
 *   3. Profit and margin - useFinanceSummary: tuition charged is the sum of
 *      the month's SAVED bills (invoices.total_amount, refreshed hourly), less
 *      teacher salary (calculate-payroll, never priced here) and operating
 *      costs. NOT the same figures as Finance > Summary, which takes tuition
 *      from calculate-tuition-bulk over the month's billed roster (or the
 *      closing copy): the two agree once every bill is saved and none exists
 *      outside the roster. The screen says so (C2, R5 Major 8).
 *   4. Trend - the last six months' bills, payable and recorded money.
 *
 * Read only. Every figure comes from a function or helper another screen
 * already uses; this page adds no calculation of its own beyond sums.
 */
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ErrorState, RowItem, RowList, Section, SkeletonRows, Stat, StatRow, Table, Tbody, Td, TdNum, Th, Thead, Tr,
  type StatDirection,
} from "@/components/aurelia";
import { Notice } from "@/components/admin/reports/checkParts";
import { ReportFrame } from "@/components/admin/reports/ReportFrame";
import { REPORT_VIEW } from "@/lib/copy/payrollReports";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { formatVND } from "@/lib/money";
import { monthTotals, type CheckBill, type MonthTotals } from "@/lib/finance/paymentChecks";
import { usePaymentChecks } from "@/hooks/usePaymentChecks";
import { useFinanceSummary } from "@/hooks/useFinanceSummary";
import { MonthMoneyTiles } from "@/components/admin/finance/MonthMoneyTiles";
import { PaymentChecksPanel } from "@/components/admin/finance/PaymentChecksPanel";

const TREND_MONTHS = 6;

export function monthOptions(): { value: string; label: string }[] {
  const now = dayjs().tz().startOf("month");
  return Array.from({ length: 15 }, (_, i) => now.add(2 - i, "month")).map((d) => ({
    value: d.format("YYYY-MM"),
    label: d.format("MMMM YYYY"),
  }));
}

function useTrend(endMonth: string) {
  return useQuery({
    queryKey: ["executive-trend", endMonth],
    staleTime: 60_000,
    queryFn: async () => {
      const months = Array.from({ length: TREND_MONTHS }, (_, i) =>
        dayjs(`${endMonth}-01`).subtract(TREND_MONTHS - 1 - i, "month").format("YYYY-MM"),
      );
      const rows: CheckBill[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await (supabase as any)
          .from("invoices")
          .select("id, student_id, month, base_amount, total_amount, carry_in_debt, carry_in_credit, recorded_payment, status")
          .in("month", months)
          .order("id")
          .range(from, from + 999);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return months.map((m) => ({ month: m, totals: monthTotals(rows.filter((r) => r.month === m), null, m) }));
    },
  });
}

/** Share of payable collected, bill by bill: one family paying ahead does not hide another's debt. */
const collected = (t: MonthTotals) => (t.payable > 0 ? Math.max(0, Math.round(((t.payable - t.outstanding) / t.payable) * 100)) : null);

/**
 * The change against last month, in words (never colour alone; the arrow is ink). The difference is the
 * same subtraction the page always made; nothing else is derived here.
 */
function deltaOf(now: number, before: number | undefined, money = true): { direction: StatDirection; text: string } | null {
  if (before == null) return null;
  const d = now - before;
  if (d === 0) return { direction: "same", text: "same as last month" };
  const size = money ? formatVND(Math.abs(d)) : String(Math.abs(d));
  return { direction: d > 0 ? "up" : "down", text: `${d > 0 ? "Up" : "Down"} ${size} vs last month` };
}

export default function ExecutiveReport({ onOpenForensic }: { onOpenForensic?: () => void }) {
  // The month is in the address (`?month=YYYY-MM`, the name Finance and Payroll use), so a
  // reload, Back or a link from Finance for October opens October (C3, R6 Minor 10). Any real
  // month from 2000-01 to two months ahead (Finance's range) opens as it is and is added to the
  // picker when it is not one of its fifteen, as Payroll does; anything else falls back to this
  // month (Hanoi). Every other parameter is kept. Display state only: the reads receive the
  // month exactly as before.
  const [searchParams, setSearchParams] = useSearchParams();
  const urlMonth = searchParams.get("month");
  const lastMonth = dayjs().tz().add(2, "month").format("YYYY-MM");
  const urlOk = !!urlMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(urlMonth) && urlMonth >= "2000-01" && urlMonth <= lastMonth;
  const month = urlOk ? (urlMonth as string) : dayjs().tz().format("YYYY-MM");
  const pickerMonths = monthOptions();
  if (!pickerMonths.some((o) => o.value === month)) {
    pickerMonths.push({ value: month, label: dayjs(`${month}-01`).format("MMMM YYYY") });
    pickerMonths.sort((a, b) => (a.value < b.value ? 1 : -1));
  }
  const setMonth = (m: string) => {
    const next = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
    if (next.get("month") === m) return;
    next.set("month", m);
    setSearchParams(next, { replace: true });
  };
  const prevMonth = dayjs(`${month}-01`).subtract(1, "month").format("YYYY-MM");
  const monthLabel = dayjs(`${month}-01`).format("MMMM YYYY");

  const checks = usePaymentChecks(month);
  const finance = useFinanceSummary(month);
  const financePrev = useFinanceSummary(prevMonth);
  const trend = useTrend(month);
  const prevTotals: MonthTotals | undefined = trend.data?.find((t) => t.month === prevMonth)?.totals;

  const f = finance.data;
  const fp = financePrev.data;
  const margin = f && f.totalTuition > 0 ? Math.round((f.netActual / f.totalTuition) * 100) : null;
  const maxPayable = Math.max(1, ...(trend.data ?? []).map((t) => t.totals.payable));
  const monthId = "executive-month";

  // A failed read falls back to 0 inside the hook. Those zeros are never shown,
  // never compared with last month and never turned into a profit or margin.
  const billsOut = !!f?.billsFailed;
  const payrollOut = !!f?.payrollUnavailable;
  const opsOut = !!f?.expendituresFailed;
  const netOut = billsOut || payrollOut || opsOut;
  const prevBillsOut = !!fp?.billsFailed;
  const prevPayrollOut = !!fp?.payrollUnavailable;
  const prevOpsOut = !!fp?.expendituresFailed;
  const missingParts = [
    billsOut ? "the month's bills" : null,
    payrollOut ? "payroll" : null,
    opsOut ? "the operating costs" : null,
  ].filter(Boolean) as string[];
  const missing =
    missingParts.length > 1
      ? `${missingParts.slice(0, -1).join(", ")} and ${missingParts[missingParts.length - 1]}`
      : missingParts.join("");

  const dTuition = f && !billsOut && !prevBillsOut ? deltaOf(f.totalTuition, fp?.totalTuition) : null;
  const dPayroll = f && !payrollOut && !prevPayrollOut ? deltaOf(f.totalSalaryActual, fp?.totalSalaryActual) : null;
  const dOps = f && !opsOut && !prevOpsOut ? deltaOf(f.operatingExpenditures, fp?.operatingExpenditures) : null;
  const dNet = f && !netOut && !prevBillsOut && !prevPayrollOut && !prevOpsOut ? deltaOf(f.netActual, fp?.netActual) : null;

  return (
    <div className="space-y-8 lg:space-y-12">
      <ReportFrame
        answers={REPORT_VIEW.executive}
        period={`Every figure below is for ${monthLabel}, in VND, unless it names another month. Click a flagged student to open the forensic view.`}
        control={
          <div className="space-y-2">
            <label htmlFor={monthId} className="block text-hec-small font-medium text-hec-ink">Month</label>
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger id={monthId} className="w-full min-h-hec-target sm:w-[220px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {pickerMonths.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* 1. Red flags */}
      {checks.data?.month === month ? (
        <PaymentChecksPanel checks={checks.data.checks} names={checks.data.names} monthLabel={monthLabel} compact onSelectStudent={onOpenForensic ? () => onOpenForensic() : undefined} />
      ) : checks.isError ? (
        <ErrorState
          title="The checks could not run"
          body={(checks.error as Error)?.message}
          onRetry={() => { void checks.refetch(); }}
          retrying={checks.isFetching}
        />
      ) : (
        <SkeletonRows rows={3} figure={false} label="Running the payment checks" />
      )}

      {/* 2. Cash in vs billed */}
      <Section
        title="Cash in against billed"
        description={`${monthLabel}, in VND. Recorded = money on ${monthLabel}'s bills. Received = receipts dated in the month (a payment for another month's bill is counted there).`}
      >
        {checks.data?.month === month ? (
          <div className="space-y-4">
            <MonthMoneyTiles totals={checks.data.totals} month={month} />
            {prevTotals && (
              <p className="text-hec-small tabular-nums text-hec-ink-soft">
                Recorded: {deltaOf(checks.data.totals.recorded, prevTotals.recorded)?.text} · Still owed:{" "}
                {deltaOf(checks.data.totals.outstanding, prevTotals.outstanding)?.text}
              </p>
            )}
          </div>
        ) : checks.isError ? (
          <ErrorState
            title="The cash figures could not be loaded"
            body="They are unavailable, not zero."
            onRetry={() => { void checks.refetch(); }}
            retrying={checks.isFetching}
          />
        ) : (
          <SkeletonRows rows={3} label="Loading the cash figures" />
        )}
      </Section>

      {/* 3. Profit and margin */}
      <Section
        title="Profit and margin"
        description={`${monthLabel}, in VND. Tuition charged is the month's saved bills added up (they are refreshed every hour), less teacher salary (from Payroll) and operating costs. Finance > Summary works its net from the tuition function's live figures (or the month's closing copy), so the two can differ for a while after a change, or when a bill exists for a child outside the month's roster.`}
      >
        {f ? (
          <div className="space-y-6">
            <StatRow columns={3} phoneColumns={1}>
              <Stat
                label="Tuition charged"
                period={monthLabel}
                value={billsOut ? "Unavailable" : formatVND(f.totalTuition)}
                comparison={billsOut ? undefined : dTuition?.text}
                direction={billsOut ? undefined : dTuition?.direction}
                hint={billsOut ? "The month's bills could not be read. This is not zero." : "The month's saved bills added up, after discounts. Finance > Summary's \"Billed\" is the tuition function's live figure."}
              />
              <Stat
                label="Teacher salary"
                period={monthLabel}
                value={payrollOut ? "Unavailable" : formatVND(f.totalSalaryActual)}
                comparison={payrollOut ? undefined : dPayroll?.text}
                direction={payrollOut ? undefined : dPayroll?.direction}
                hint={payrollOut ? "Payroll could not be read. This is not zero." : "What Payroll reports for every teacher and assistant: worked out now, or the figures paid once payroll is closed."}
              />
              <Stat
                label="Operating costs"
                period={monthLabel}
                value={opsOut ? "Unavailable" : formatVND(f.operatingExpenditures)}
                comparison={opsOut ? undefined : dOps?.text}
                direction={opsOut ? undefined : dOps?.direction}
                hint={opsOut ? "The month's expenditures could not be loaded. This is not zero." : undefined}
              />
            </StatRow>
            {netOut ? (
              <div className="max-w-md border-t-2 border-hec-ink pt-3">
                <Stat
                  label="Net profit"
                  period={monthLabel}
                  value="Unavailable"
                  hint={`Net profit and margin need ${missing}, which could not be read. Retry when it loads.`}
                />
                <div className="mt-3">
                  <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => { void finance.refetch(); }} disabled={finance.isFetching}>
                    {finance.isFetching ? "Reading again…" : "Retry"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="max-w-md border-t-2 border-hec-ink pt-3">
                <Stat
                  label="Net profit"
                  period={`${monthLabel} · the saved bills less teacher salary and operating costs`}
                  value={formatVND(f.netActual)}
                  comparison={dNet?.text}
                  direction={dNet?.direction}
                  hint={
                    <>
                      {margin == null ? "no tuition" : `${margin}% margin`}
                      {f.netActual < 0 && <span className="ml-2 font-medium text-hec-danger">Loss</span>}
                    </>
                  }
                />
              </div>
            )}
          </div>
        ) : finance.isError ? (
          <ErrorState
            title="The profit figures could not be loaded"
            body="They are unavailable, not zero."
            onRetry={() => { void finance.refetch(); }}
            retrying={finance.isFetching}
          />
        ) : (
          <SkeletonRows rows={3} label="Loading the profit figures" />
        )}
        {f && ((f as any).payrollDiscrepancies ?? 0) > 0 && (
          <Notice tone="warn" className="mt-4">
            <p>
              {(f as any).payrollDiscrepancies} lesson(s) have a length that disagrees with the class setting, so payroll and net profit may move.
            </p>
          </Notice>
        )}
      </Section>

      {/* 4. Trend */}
      <Section
        title={`Last ${TREND_MONTHS} months`}
        description={`Ending ${monthLabel}, in VND: bills, payable and money recorded on each month's bills. The bar is the share of payable collected.`}
      >
        {trend.data ? (
          <>
            <div className="hidden sm:block">
              <Table caption={`The last ${TREND_MONTHS} months of bills, payable, recorded and still owed`}>
                <Thead>
                  <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                    <Th>Month</Th>
                    <Th numeric>Bills</Th>
                    <Th numeric>Payable</Th>
                    <Th numeric>Recorded</Th>
                    <Th numeric>Still owed</Th>
                    <Th className="min-w-[10rem]">Collected</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {trend.data.map(({ month: m, totals: t }) => {
                    const rate = collected(t);
                    return (
                      <Tr key={m} selected={m === month}>
                        <Td className="whitespace-nowrap font-medium">{dayjs(`${m}-01`).format("MMM YYYY")}</Td>
                        <TdNum>{t.bills}</TdNum>
                        <TdNum>{formatVND(t.payable)}</TdNum>
                        <TdNum>{formatVND(t.recorded)}</TdNum>
                        <TdNum>{formatVND(t.outstanding)}</TdNum>
                        <Td>
                          <div className="flex items-center gap-2" title={`${rate ?? 0}% of ${formatVND(t.payable)}`}>
                            <div className="h-2 flex-1 rounded-full bg-hec-sunken" style={{ maxWidth: `${Math.max(8, (t.payable / maxPayable) * 100)}%` }}>
                              <div className="h-2 rounded-full bg-hec-action" style={{ width: `${rate ?? 0}%` }} />
                            </div>
                            <span className="w-10 text-right text-hec-caption tabular-nums text-hec-ink-soft">{rate == null ? "—" : `${rate}%`}</span>
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
                </Tbody>
              </Table>
            </div>
            <RowList className="sm:hidden">
              {trend.data.map(({ month: m, totals: t }) => {
                const rate = collected(t);
                return (
                  <RowItem
                    key={m}
                    selected={m === month}
                    title={dayjs(`${m}-01`).format("MMM YYYY")}
                    description={`${t.bills} bills`}
                    trailing={rate == null ? "—" : `${rate}% collected`}
                    fields={[
                      { label: "Payable", value: formatVND(t.payable), numeric: true },
                      { label: "Recorded", value: formatVND(t.recorded), numeric: true },
                      { label: "Still owed", value: formatVND(t.outstanding), numeric: true },
                    ]}
                  />
                );
              })}
            </RowList>
          </>
        ) : trend.isError ? (
          <ErrorState
            title="The trend could not be loaded"
            body="The figures are unavailable, not zero."
            onRetry={() => { void trend.refetch(); }}
            retrying={trend.isFetching}
          />
        ) : (
          <SkeletonRows rows={6} label="Loading the last six months" />
        )}
      </Section>
    </div>
  );
}
