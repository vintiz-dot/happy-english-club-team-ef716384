import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { useEffect } from "react";
import { salaryForNet, splitExpenditures } from "@/lib/finance/expenditureSplit";

export interface FinanceSummaryData {
  grossTuition: number;
  totalDiscounts: number;
  totalTuition: number;
  totalCollected: number;
  collectionRate: number;
  totalSalaryActual: number;
  totalSalaryProjected: number;
  totalExpenditures: number;
  payrollExpenditures: number;
  operatingExpenditures: number;
  netActual: number;
  netProjected: number;
  /**
   * The month's bills could not be read. Every figure above then falls back
   * exactly as before (the bills count as none), so a caller that shows them
   * must read this first: "nothing billed" and "bills not read" look the same.
   */
  billsFailed?: boolean;
  /**
   * calculate-payroll could not be read. The salary figures above then fall
   * back exactly as before (to 0), and so do the nets worked out from them,
   * so a caller that shows payroll or a net must read this first.
   */
  payrollUnavailable?: boolean;
  /**
   * The month's expenditures could not be read. The expenditure figures above
   * then fall back exactly as before (to none, so 0), and so do the nets
   * worked out from them, so a caller that shows costs or a net must read
   * this first: "no costs" and "costs not read" look the same.
   */
  expendituresFailed?: boolean;
}

export function useFinanceSummary(month: string) {
  const queryClient = useQueryClient();

  const result = useQuery<FinanceSummaryData>({
    queryKey: ["finance-summary", month],
    queryFn: async () => {
      const startDate = `${month}-01`;
      const nextMonth = new Date(startDate);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const endDate = format(nextMonth, "yyyy-MM-dd");

      const { data: invoices, error: invoicesError } = await supabase
        .from("invoices")
        .select("base_amount, discount_amount, total_amount, recorded_payment")
        .eq("month", month);

      const grossTuition = (invoices || []).reduce((sum, inv) => sum + (inv.base_amount || 0), 0);
      const totalDiscounts = (invoices || []).reduce((sum, inv) => sum + (inv.discount_amount || 0), 0);
      const totalTuition = (invoices || []).reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
      const totalCollected = (invoices || []).reduce((sum, inv) => sum + (inv.recorded_payment || 0), 0);
      const collectionRate = totalTuition > 0 ? Math.round((totalCollected / totalTuition) * 100) : 0;

      const { data: payrollResult, error: payrollError } = await supabase.functions.invoke("calculate-payroll", {
        body: { month },
      });

      const totalSalaryActual = payrollError ? 0 : (payrollResult?.grandTotalActual || 0);
      const totalSalaryProjected = payrollError ? 0 : (payrollResult?.grandTotalProjected || 0);

      // Salary feeds net profit below, and salary is hours x rate. If any
      // session's length disagrees with its class setting, every figure
      // downstream of this one inherits that error - so carry the flag along
      // rather than presenting a net number as if it were settled.
      const payrollDiscrepancies = payrollError ? 0 : (payrollResult?.totalDiscrepancies || 0);
      const payrollVariance = payrollError ? 0 : (payrollResult?.grandTotalVariance || 0);

      const { data: expenditures, error: expendituresError } = await supabase
        .from("expenditures")
        .select("amount, category, source_kind")
        .gte("date", startDate)
        .lt("date", endDate);

      const spend = splitExpenditures(expenditures || []);

      // Excused loss is not worked out here any more: it priced each excused
      // mark at the class's list fee in the browser, and no screen read it
      // (OverviewStats uses the other fields). The Finance tab's card takes
      // it from calculate-tuition-bulk (useFinanceOverview). BROWSER-PRICING.

      // Payroll booked into expenditures is the salary line in a second
      // place, so net subtracts the salary plus the REST of the ledger.
      // See @/lib/finance/expenditureSplit.
      const payrollFailed = !!payrollError;
      const netActual =
        totalTuition - salaryForNet(spend, totalSalaryActual, payrollFailed) - spend.operating;
      const netProjected =
        totalTuition - salaryForNet(spend, totalSalaryProjected, payrollFailed) - spend.operating;

      return {
        grossTuition,
        totalDiscounts,
        totalTuition,
        totalCollected,
        collectionRate,
        totalSalaryActual,
        totalSalaryProjected,
        totalExpenditures: spend.total,
        payrollExpenditures: spend.payroll,
        operatingExpenditures: spend.operating,
        netActual,
        netProjected,
        payrollDiscrepancies,
        payrollVariance,
        billsFailed: !!invoicesError,
        payrollUnavailable: payrollFailed,
        expendituresFailed: !!expendituresError,
      };
    },
    staleTime: 60000,
  });

  // Real-time listeners
  useEffect(() => {
    const invoicesChannel = supabase
      .channel(`invoices-changes-${month}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "invoices", filter: `month=eq.${month}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["finance-summary", month] });
      })
      .subscribe();

    const payrollChannel = supabase
      .channel(`payroll-changes-${month}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "payroll_summaries", filter: `month=eq.${month}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["finance-summary", month] });
      })
      .subscribe();

    const expendituresChannel = supabase
      .channel(`expenditures-changes-${month}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "expenditures" }, () => {
        queryClient.invalidateQueries({ queryKey: ["finance-summary", month] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(invoicesChannel);
      supabase.removeChannel(payrollChannel);
      supabase.removeChannel(expendituresChannel);
    };
  }, [month, queryClient]);

  return result;
}
