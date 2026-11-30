import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { fetchBilledStudentIds } from "@/lib/finance/studentsInMonth";
import { salaryForNet, splitExpenditures } from "@/lib/finance/expenditureSplit";
import { forgoneTuition } from "@/lib/lostLessonsView";

/**
 * Drives the rebuilt Admin Finance Summary widget.
 *
 * Architecture:
 *  - Current/open months: live aggregation off calculate-tuition-bulk —
 *    every tuition figure (final_payable, totalAmount, recorded_payment,
 *    carry-out debt) reflects the latest sessions/attendance/discounts.
 *  - Closed months: the same numbers re-aggregated from
 *    monthly_finance_snapshots (audit-grade, frozen).
 *  - Both are fetched in parallel for closed months so the UI can offer
 *    a "live recompute" drift inspection without changing the displayed
 *    truth.
 *
 * No tuition math happens in this hook. It only sums the values returned
 * by calculate-tuition-bulk (single source of truth) and the snapshot
 * table (frozen output of the same).
 */

export const LOST_REVENUE_THRESHOLD_VND = 50_000;
const BULK_CHUNK = 200;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export interface FinanceMetrics {
  totalExpectedRevenue: number;
  totalCollected: number;
  totalOutstanding: number;
  lostRevenueCount: number;
  lostRevenueVnd: number;
  grossTuition: number;
  totalDiscounts: number;
  totalTuitionThisMonth: number;
  collectionRate: number;
  // Number of students included in the calculation.
  studentCount: number;
}

export interface FinanceOverviewData {
  month: string;
  isClosed: boolean;
  closedAt: string | null;
  // Always present.
  live: FinanceMetrics;
  // Only set when the month has snapshots.
  snapshot: FinanceMetrics | null;
  // Drift between live and snapshot when both are present.
  drift: {
    revenueDelta: number;
    collectedDelta: number;
    outstandingDelta: number;
    hasMaterialDrift: boolean;
  } | null;

  // Costs (unchanged semantics — sourced from existing functions/tables).
  totalSalaryActual: number;
  totalSalaryProjected: number;
  /** Sessions whose length disagrees with their class setting. */
  payrollDiscrepancies: number;
  payrollVariance: number;
  /** calculate-payroll did not answer, so there is no salary figure. */
  payrollUnavailable: boolean;
  /** Everything in the ledger this month, payroll included. */
  totalExpenditures: number;
  /** The part of the ledger that is payroll, already counted as salary. */
  payrollExpenditures: number;
  /** totalExpenditures - payrollExpenditures. What net subtracts on top of salary. */
  operatingExpenditures: number;
  /**
   * The month's expenditures could not be read. The three expenditure figures
   * above then fall back exactly as before (to none, so 0), and so do the
   * nets, so a caller that shows costs or a net must read this first.
   */
  expendituresFailed?: boolean;
  /**
   * The month's snapshot rows could not be read. `isClosed`, `closedAt`,
   * `snapshot` and `drift` then fall back exactly as before (to "not closed",
   * no snapshot), which is NOT a finding that the month is open: a caller that
   * says "open", "live" or offers a close must read this first.
   */
  snapshotFailed?: boolean;
  /**
   * How many students the month's billed roster holds (fetchBilledStudentIds),
   * and which of them calculate-tuition-bulk answered with an error or not at
   * all (C2, R5 Major 7). `live` leaves those out of every sum, exactly as
   * before: a caller that shows the live figures or a net must read this.
   * `unpricedOutsideSnapshot` are the ones the closing copy has no row for
   * either (all of them when there is no copy). States only: nothing here is
   * summed, priced or read again.
   */
  billedCount?: number;
  unpricedIds?: string[];
  unpricedOutsideSnapshot?: string[];
  /**
   * The month has a closing copy, and a billed child the tuition function could
   * not price has no row in it (C3, QA-ENGINEERING-3): whether the month is
   * closed for every billed child cannot be told. `isClosed` is then false (no
   * "Closed", the live figures shown, which leave the child out, so the net is
   * withheld on screen), and a caller says "not known" and offers no close.
   * A state only: nothing here is summed, priced or read again.
   */
  closingNotKnown?: boolean;
  /**
   * What calculate-payroll said about the month's payroll period (`locked`,
   * `lockedAt`): true = payroll is closed and Teacher Salary is what was paid
   * at the close; null = not said (an older function, or payroll failed).
   * Passed through as answered; the salary figures are unchanged.
   */
  payrollLocked?: boolean | null;
  payrollLockedAt?: string | null;
  /** calculate-tuition-bulk's excusedLessons summed; null = figure unavailable. */
  excusedLoss: number | null;

  // Net profit computed from billed revenue (accrual). Keeps parity with
  // the previous widget's net definition.
  netActual: number;
  netProjected: number;
}

function emptyMetrics(): FinanceMetrics {
  return {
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
  };
}

function aggregateLive(rows: any[]): FinanceMetrics {
  const m = emptyMetrics();
  for (const r of rows) {
    if (!r || r.error) continue;
    const totalAmount = Number(r.totalAmount ?? 0);
    const carryInDebt = Number(r.carry?.carryInDebt ?? 0);
    const carryInCredit = Number(r.carry?.carryInCredit ?? 0);
    const monthPayments = Number(r.payments?.monthPayments ?? 0);
    const carryOutDebt = Number(r.carry?.carryOutDebt ?? 0);

    // final_payable formula — locked, sourced from the edge function.
    const finalPayable = totalAmount + carryInDebt - carryInCredit;

    m.totalExpectedRevenue += finalPayable;
    m.totalCollected += monthPayments;
    m.grossTuition += Number(r.baseAmount ?? 0);
    m.totalDiscounts += Number(r.totalDiscount ?? 0);
    m.totalTuitionThisMonth += totalAmount;
    m.studentCount += 1;

    if (carryOutDebt > LOST_REVENUE_THRESHOLD_VND) {
      m.lostRevenueCount += 1;
      m.lostRevenueVnd += carryOutDebt;
    }
  }
  m.totalOutstanding = m.totalExpectedRevenue - m.totalCollected;
  m.collectionRate = m.totalExpectedRevenue > 0
    ? Math.round((m.totalCollected / m.totalExpectedRevenue) * 1000) / 10
    : 0;
  return m;
}

function aggregateSnapshot(rows: any[]): FinanceMetrics {
  const m = emptyMetrics();
  for (const r of rows) {
    m.totalExpectedRevenue += Number(r.final_payable ?? 0);
    m.totalCollected += Number(r.recorded_payment ?? 0);
    m.grossTuition += Number(r.base_amount ?? 0);
    m.totalDiscounts += Number(r.total_discount ?? 0);
    m.totalTuitionThisMonth += Number(r.total_amount ?? 0);
    m.studentCount += 1;

    const carryOutDebt = Number(r.carry_out_debt ?? 0);
    if (carryOutDebt > LOST_REVENUE_THRESHOLD_VND) {
      m.lostRevenueCount += 1;
      m.lostRevenueVnd += carryOutDebt;
    }
  }
  m.totalOutstanding = m.totalExpectedRevenue - m.totalCollected;
  m.collectionRate = m.totalExpectedRevenue > 0
    ? Math.round((m.totalCollected / m.totalExpectedRevenue) * 1000) / 10
    : 0;
  return m;
}

const MATERIAL_DRIFT_VND = 1;

export function useFinanceOverview(month: string) {
  const queryClient = useQueryClient();

  const result = useQuery<FinanceOverviewData>({
    queryKey: ["finance-overview", month],
    queryFn: async (): Promise<FinanceOverviewData> => {
      const monthStart = `${month}-01`;
      const nextMonth = new Date(monthStart);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const nextMonthStart = format(nextMonth, "yyyy-MM-dd");

      // 1) The billable roster for this month — shared with
      //    AdminTuitionListEnhanced and CloseMonthDialog, so the live
      //    aggregation matches the per-student cards and what a close
      //    would freeze. Month-aware: a student who has since been
      //    deactivated still counts toward the months they were here for.
      const enrolledIds = await fetchBilledStudentIds(month);

      let liveMetrics = emptyMetrics();
      const liveRows: any[] = [];
      if (enrolledIds.length > 0) {
        for (const ids of chunk(enrolledIds, BULK_CHUNK)) {
          const { data, error } = await supabase.functions.invoke(
            "calculate-tuition-bulk",
            { body: { studentIds: ids, month } },
          );
          if (error) throw error;
          if (data?.results) liveRows.push(...data.results);
        }
        liveMetrics = aggregateLive(liveRows);
      }

      // 2) Snapshot rows for this month — drives the "closed" indicator.
      const { data: snapRows, error: snapError } = await supabase
        .from("monthly_finance_snapshots" as any)
        .select(
          "student_id, final_payable, base_amount, total_discount, total_amount, recorded_payment, carry_out_debt, closed_at",
        )
        .eq("month", month)
        .is("superseded_at", null);

      const snapshotMetrics = (snapRows && snapRows.length > 0)
        ? aggregateSnapshot(snapRows)
        : null;

      const closedAt = (snapRows && snapRows.length > 0)
        ? (snapRows
            .map((r: any) => r.closed_at)
            .sort()
            .pop() as string)
        : null;

      // Who the live sums above left out (aggregateLive skips an error row, and
      // a student with no row at all adds nothing): said on the screen, never
      // shown as a smaller real figure. Reads nothing new.
      const pricedIds = new Set(
        liveRows.filter((r: any) => r && !r.error && r.studentId).map((r: any) => String(r.studentId)),
      );
      const unpricedIds = enrolledIds.filter((id) => !pricedIds.has(id));
      const snapshotIds = new Set((snapRows ?? []).map((r: any) => String(r.student_id)));
      const unpricedOutsideSnapshot = unpricedIds.filter((id) => !snapshotIds.has(id));
      // A closing copy exists but lacks a billed child who could not be priced:
      // the count below compares the copy with the PRICED rows only, so it would
      // call the month closed although the copy may be missing that child
      // (C3, QA-ENGINEERING-3). Not known, rather than "Closed".
      const closingNotKnown = !!snapshotMetrics && unpricedOutsideSnapshot.length > 0;

      // A month is "closed" when the snapshot covers every live target.
      // Partial coverage (some students snapshotted, others not) keeps the
      // displayed value live but still surfaces drift on the snapshot
      // subset.
      const isClosed =
        !!snapshotMetrics &&
        snapshotMetrics.studentCount > 0 &&
        snapshotMetrics.studentCount >= liveMetrics.studentCount &&
        !closingNotKnown;

      const drift = snapshotMetrics
        ? {
            revenueDelta: liveMetrics.totalExpectedRevenue - snapshotMetrics.totalExpectedRevenue,
            collectedDelta: liveMetrics.totalCollected - snapshotMetrics.totalCollected,
            outstandingDelta: liveMetrics.totalOutstanding - snapshotMetrics.totalOutstanding,
            hasMaterialDrift: false,
          }
        : null;
      if (drift) {
        drift.hasMaterialDrift =
          Math.abs(drift.revenueDelta) > MATERIAL_DRIFT_VND ||
          Math.abs(drift.collectedDelta) > MATERIAL_DRIFT_VND ||
          Math.abs(drift.outstandingDelta) > MATERIAL_DRIFT_VND;
      }

      // 3) Costs — payroll + expenditures + excused loss. Same sources as
      //    the legacy widget so net profit numbers stay stable.
      const { data: payrollResult, error: payrollError } = await supabase.functions.invoke(
        "calculate-payroll",
        { body: { month } },
      );
      const totalSalaryActual = payrollError ? 0 : Number(payrollResult?.grandTotalActual ?? 0);
      const totalSalaryProjected = payrollError ? 0 : Number(payrollResult?.grandTotalProjected ?? 0);
      // Salary is hours x rate, so a wrong session length propagates into net
      // profit below. Carried through rather than silently absorbed.
      const payrollDiscrepancies = payrollError ? 0 : Number(payrollResult?.totalDiscrepancies ?? 0);
      const payrollVariance = payrollError ? 0 : Number(payrollResult?.grandTotalVariance ?? 0);

      // category and source_kind come back so the payroll rows can be told
      // apart from the rest - see expenditureSplit for why that matters.
      const { data: expenditures, error: expendituresError } = await supabase
        .from("expenditures")
        .select("amount, category, source_kind")
        .gte("date", monthStart)
        .lt("date", nextMonthStart);
      const spend = splitExpenditures(expenditures ?? []);

      // What excused lessons forgo, from the same calculate-tuition-bulk
      // answer as the revenue above (excusedLessons, BROWSER-PRICING): each
      // on the student's own enrollment and rate. This used to price every
      // excused mark at the class's list fee of today. Null = figure
      // unavailable (the function predates the field, or a student was not
      // answered).
      const excusedLoss = forgoneTuition(liveRows, "excusedLessons", enrolledIds).total;

      // Net = displayed (canonical) revenue − salary − everything else.
      //
      // "Everything else" and not the whole ledger: once the payroll is
      // booked to expenditures it appears in both terms, and subtracting
      // both charged the month twice for one wage bill.
      const displayed = isClosed && snapshotMetrics ? snapshotMetrics : liveMetrics;
      const payrollFailed = !!payrollError;
      const netActual =
        displayed.totalTuitionThisMonth
        - salaryForNet(spend, totalSalaryActual, payrollFailed)
        - spend.operating;
      const netProjected =
        displayed.totalTuitionThisMonth
        - salaryForNet(spend, totalSalaryProjected, payrollFailed)
        - spend.operating;

      return {
        month,
        isClosed,
        closedAt,
        live: liveMetrics,
        snapshot: snapshotMetrics,
        drift,
        totalSalaryActual,
        totalSalaryProjected,
        payrollDiscrepancies,
        payrollVariance,
        payrollUnavailable: payrollFailed,
        totalExpenditures: spend.total,
        payrollExpenditures: spend.payroll,
        operatingExpenditures: spend.operating,
        expendituresFailed: !!expendituresError,
        snapshotFailed: !!snapError,
        billedCount: enrolledIds.length,
        unpricedIds,
        unpricedOutsideSnapshot,
        closingNotKnown,
        payrollLocked: payrollError || typeof payrollResult?.locked !== "boolean" ? null : payrollResult.locked,
        payrollLockedAt: payrollError ? null : (typeof payrollResult?.lockedAt === "string" ? payrollResult.lockedAt : null),
        excusedLoss,
        netActual,
        netProjected,
      };
    },
    staleTime: 30_000,
  });

  // Live invalidation: any of these tables changing implies the displayed
  // figures may be stale. Snapshots are also watched so closing a month
  // immediately re-renders.
  useEffect(() => {
    const channels = [
      supabase
        .channel(`fin-overview-invoices-${month}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "invoices", filter: `month=eq.${month}` }, () => {
          queryClient.invalidateQueries({ queryKey: ["finance-overview", month] });
        })
        .subscribe(),
      supabase
        .channel(`fin-overview-payments-${month}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, () => {
          queryClient.invalidateQueries({ queryKey: ["finance-overview", month] });
        })
        .subscribe(),
      supabase
        .channel(`fin-overview-attendance-${month}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "attendance" }, () => {
          queryClient.invalidateQueries({ queryKey: ["finance-overview", month] });
        })
        .subscribe(),
      supabase
        .channel(`fin-overview-sessions-${month}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "sessions" }, () => {
          queryClient.invalidateQueries({ queryKey: ["finance-overview", month] });
        })
        .subscribe(),
      supabase
        .channel(`fin-overview-snapshots-${month}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "monthly_finance_snapshots", filter: `month=eq.${month}` },
          () => {
            queryClient.invalidateQueries({ queryKey: ["finance-overview", month] });
          },
        )
        .subscribe(),
      supabase
        .channel(`fin-overview-expenditures-${month}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "expenditures" }, () => {
          queryClient.invalidateQueries({ queryKey: ["finance-overview", month] });
        })
        .subscribe(),
    ];

    return () => {
      channels.forEach((c) => supabase.removeChannel(c));
    };
  }, [month, queryClient]);

  // Memoised passthrough — keeps reference stable for downstream selectors.
  return useMemo(() => result, [result]);
}
