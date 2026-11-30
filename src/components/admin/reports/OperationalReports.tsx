/**
 * The school-wide operational reports: cancelled sessions and the profit
 * lost to them, excused absences, family payment activity, and class P&L.
 *
 * Lifted out of ReportsTab unchanged when that page gained the per-student
 * audit. Two reasons it is a separate file rather than a second block on
 * one page: these are school-wide questions and the audit is a per-person
 * one, which are different jobs; and as its own component inside a tab it
 * only mounts when looked at, so its three month-wide queries no longer
 * run every time somebody opens Reports to check one student.
 */
import { Download, ChevronRight, ChevronDown } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { splitPayrollByClass } from "@/lib/finance/classPayroll";
import { fetchEnrollmentsInMonth, fetchStudentsInMonth } from "@/lib/finance/studentsInMonth";
import { tuitionByClass, type ClassTuitionResult } from "@/lib/finance/classTuition";
import {
  cancelledPayTotal,
  difference,
  forgoneByLesson,
  forgoneTuition,
  type BulkTuitionResult,
} from "@/lib/lostLessonsView";
import { breakEven, describeGap } from "@/lib/finance/breakEven";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Fragment, useState } from "react";
import { monthKey } from "@/lib/date";
import { formatVND } from "@/lib/money";
import {
  EmptyState, ErrorState, RowItem, RowList, Section, SkeletonRows, Stat, StatRow, Table, Tbody, Td, TdNum, Th, Thead, Tr,
} from "@/components/aurelia";
import { Notice } from "@/components/admin/reports/checkParts";
import { ReportFrame } from "@/components/admin/reports/ReportFrame";
import { REPORT_VIEW } from "@/lib/copy/payrollReports";
import { PaymentDetailsTable } from "@/components/admin/tabs/PaymentDetailsTable";
import { FamilyPaymentActivityLog } from "@/components/admin/FamilyPaymentActivityLog";
import { BulkReportExport } from "@/components/reports/BulkReportExport";

/** One cost's contribution to one class, from class_overhead_breakdown. */
interface OverheadLine {
  class_id: string;
  category: string;
  memo: string | null;
  allocation_mode: string;
  cost_vnd: number | string;
  share_vnd: number | string;
}

/** Why this cost landed here, in the words the admin chose it with. */
function describeAim(mode: string, cost: number, share: number): string {
  if (mode === "class") return "charged to this class";
  if (mode === "staff") return `follows the staff member${share < cost ? " · shared with their other classes" : ""}`;
  return share < cost ? "shared across the classes that ran" : "shared — this was the only class that ran";
}

/** A figure the function did not send: a dash, and words for a screen reader. */
const Unavailable = () => (
  <>
    <span aria-hidden>—</span>
    <span className="sr-only">Figure unavailable</span>
  </>
);
const vnd = (v: number | null) => (v === null ? <Unavailable /> : formatVND(v));

/** calculate-payroll for the month, as { data, error } - never throws. */
interface PayrollAnswer {
  data: { payrollData?: unknown[]; locked?: boolean } | null;
  error: unknown;
}
/** calculate-tuition-bulk over the month's billed roster; results null when any chunk failed. */
interface TuitionAnswer {
  ids: string[];
  /** student -> the classes they were enrolled in that month (archived since or not). */
  enrolledClasses: Map<string, string[]>;
  results: (BulkTuitionResult & ClassTuitionResult)[] | null;
}
const BULK_CHUNK = 200;

const OperationalReports = () => {
  const [selectedMonth, setSelectedMonth] = useState(monthKey());
  const queryClient = useQueryClient();

  // Every money figure on this page comes from one of these two answers,
  // fetched once per month and shared by the cards below.
  const payrollFor = (month: string) =>
    queryClient.fetchQuery<PayrollAnswer>({
      queryKey: ["ops-payroll", month],
      staleTime: 30_000,
      queryFn: async () => {
        const res = await supabase.functions.invoke("calculate-payroll", { body: { month } });
        return { data: (res.data ?? null) as PayrollAnswer["data"], error: res.error ?? null };
      },
    });
  const tuitionFor = (month: string) =>
    queryClient.fetchQuery<TuitionAnswer>({
      queryKey: ["ops-tuition-bulk", month],
      staleTime: 30_000,
      queryFn: async () => {
        // The same roster the Finance tab and the tuition list price
        // (fetchBilledStudentIds, kept apart here for the class map).
        let ids: string[] = [];
        const enrolledClasses = new Map<string, string[]>();
        try {
          const students = await fetchStudentsInMonth(month);
          const enrollments = await fetchEnrollmentsInMonth(month, students.map((s) => s.id));
          for (const e of enrollments) {
            const list = enrolledClasses.get(e.student_id) ?? [];
            if (!list.includes(e.class_id)) list.push(e.class_id);
            enrolledClasses.set(e.student_id, list);
          }
          ids = students.map((s) => s.id).filter((id) => enrolledClasses.has(id));
        } catch {
          return { ids, enrolledClasses, results: null };
        }
        const results: (BulkTuitionResult & ClassTuitionResult)[] = [];
        for (let i = 0; i < ids.length; i += BULK_CHUNK) {
          const { data, error } = await supabase.functions.invoke("calculate-tuition-bulk", {
            body: { studentIds: ids.slice(i, i + BULK_CHUNK), month },
          });
          if (error || !Array.isArray(data?.results)) return { ids, enrolledClasses, results: null };
          results.push(...data.results);
        }
        return { ids, enrolledClasses, results };
      },
    });
  const [openRows, setOpenRows] = useState<Set<string>>(new Set());
  const toggleRow = (id: string) =>
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const getMonthOptions = () => {
    const options = [];
    const today = new Date();
    for (let i = -6; i <= 2; i++) {
      const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      options.push({ value: ym, label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) });
    }
    return options;
  };

  // Cancelled sessions & lost profit
  const { data: lostRevenue, isLoading: lostLoading, isError: lostError, refetch: refetchLost, isFetching: lostFetching } = useQuery({
    queryKey: ["lost-revenue", selectedMonth],
    queryFn: async () => {
      const monthStart = `${selectedMonth}-01`;
      const nextMonth = new Date(monthStart);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const monthEnd = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`;

      // Only the count is read here. What the lessons would have charged and
      // paid is the functions' (BROWSER-PRICING): this used to multiply the
      // class's list fee of today by a head count, and price the lesson's
      // teacher - never its assistant - at the teacher row's rate of today.
      const { data: cancelledSessions, error } = await supabase
        .from("sessions")
        .select("id")
        .eq("status", "Canceled")
        .gte("date", monthStart)
        .lt("date", monthEnd);

      if (error) throw error;
      // No cancelled lesson: nothing was lost or saved. A count, not a price.
      if (!cancelledSessions?.length) return { lostProfit: 0, lostTuition: 0, savedPayroll: 0, sessionCount: 0 };

      const [payroll, tuition] = await Promise.all([payrollFor(selectedMonth), tuitionFor(selectedMonth)]);
      // calculate-tuition-bulk's cancelledLessons: what each cancelled lesson
      // would have added to each enrolled student's month.
      const lostTuition = forgoneTuition(tuition.results, "cancelledLessons", tuition.ids).total;
      // calculate-payroll's lostIncomeTotal: what they would have paid,
      // teachers and assistants (staff with no payroll row that month
      // included), at the rate in force on each lesson's date.
      const savedPayroll = payroll.error ? null : cancelledPayTotal(payroll.data as Parameters<typeof cancelledPayTotal>[0]);

      return {
        lostProfit: difference(lostTuition, savedPayroll),
        lostTuition,
        savedPayroll,
        sessionCount: cancelledSessions.length,
      };
    },
  });

  // Excused absences
  const { data: excusedData, isLoading: excusedLoading, isError: excusedError, refetch: refetchExcused, isFetching: excusedFetching } = useQuery({
    queryKey: ["excused-absences", selectedMonth],
    queryFn: async () => {
      const monthStart = `${selectedMonth}-01`;
      const nextMonth = new Date(monthStart);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const monthEnd = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`;

      // The marks give the names and dates; what each one forgoes is
      // calculate-tuition-bulk's excusedLessons, on the student's own
      // enrollment, weekdays and rate override. This used to price every
      // excused mark at the class's list fee of today, enrolled or not.
      const { data: excused, error } = await supabase
        .from("attendance")
        .select(`id, status, student_id, students(id, full_name), sessions!inner(id, date, class_id, classes(id, name))`)
        .eq("status", "Excused")
        .gte("sessions.date", monthStart)
        .lt("sessions.date", monthEnd);

      if (error) throw error;

      const tuition = excused?.length ? await tuitionFor(selectedMonth) : { ids: [] as string[], results: [] };
      const forgone = forgoneTuition(tuition.results, "excusedLessons", tuition.ids);
      const byLesson = forgoneByLesson(forgone);

      const rows = (excused || []).map((a: any) => {
        const studentId = a.student_id ?? a.students?.id ?? "";
        const amount = byLesson.get(`${a.sessions?.id}:${studentId}`);
        return {
          id: a.id,
          studentName: a.students?.full_name || "Unknown",
          className: a.sessions?.classes?.name || "Unknown",
          date: a.sessions?.date,
          // The function's figure; null when it did not answer for this
          // student. Answered but not listed: the lesson is outside the
          // student's enrollment or weekdays, so nothing would have been
          // charged for it.
          rate: amount ?? null,
          notCharged: amount === undefined && forgone.answered.has(studentId),
        };
      });

      rows.sort((a: any, b: any) => (b.date || "").localeCompare(a.date || ""));
      const totalLoss = excused?.length ? forgone.total : 0;
      return { rows, totalLoss, count: rows.length };
    },
  });

  // Class finance - BULK queries instead of per-class waterfall.
  //
  // WHAT A CLASS COSTS, as of 21 Oct 2026. Two things were missing and
  // both of them flattered every class:
  //
  //   Teaching assistants. Pay was priced here from the session's teacher
  //   alone, so a class with a TA in every lesson showed none of that
  //   cost - while the Payroll tab paid it and the expenditure booking
  //   charged the school for it. Pay now comes from calculate-payroll,
  //   which covers both and prices each session at the rate that applied
  //   on its own date (staff_pay_rates), rather than at whatever the
  //   teacher row happens to say when the report is opened.
  //
  //   Rent, electricity and the rest. A class also consumes the standing
  //   costs of the school. Those are split across the classes that ran,
  //   by session count, in SQL - see 20261021097000. The arithmetic is
  //   not repeated here: the same split has to be reproducible when the
  //   month is closed, and two copies would become two answers.
  const { data: classFinance, isLoading: classLoading, isError: classError, refetch: refetchClass, isFetching: classFetching } = useQuery({
    queryKey: ["class-finance", selectedMonth],
    queryFn: async () => {
      const monthStart = `${selectedMonth}-01`;
      const nextMonth = new Date(monthStart);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const monthEnd = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`;

      // Tuition per class is calculate-tuition-bulk's `classNet`: each
      // student's charge split by class after EVERY discount, live, on the
      // billed roster - the same answer the Tuition tab shows. It used to be
      // read off invoices.class_breakdown, whose net leaves out sibling and
      // student discounts and is only as fresh as the bill's last save.
      const [classesRes, sessionsRes, tuition, payrollRes, overheadRes, poolRes, breakdownRes, periodRes] = await Promise.all([
        // No is_active filter. A class archived since the month ran
        // still held its lessons and still used the room; dropping it
        // would hand its share of the rent to the classes still open.
        // Dormant active classes are filtered out further down instead.
        supabase.from("classes").select("id, name, is_active"),
        supabase
          .from("sessions")
          .select("id, class_id, status")
          .in("status", ["Scheduled", "Held"])
          .gte("date", monthStart)
          .lt("date", monthEnd),
        tuitionFor(selectedMonth),
        payrollFor(selectedMonth),
        // Cast on purpose: src/integrations/supabase/types.ts is
        // regenerated from the live database by the other agent working
        // on this repo, and a regeneration that lands before the
        // migration does would drop these two names and break the build.
        supabase.rpc("class_overhead_for_month" as never, { p_month: selectedMonth } as never),
        supabase.rpc("class_overhead_pool" as never, { p_month: selectedMonth } as never),
        supabase.rpc("class_overhead_breakdown" as never, { p_month: selectedMonth } as never),
        supabase.from("payroll_periods").select("status").eq("month", selectedMonth).maybeSingle(),
      ]);

      const classes = classesRes.data || [];
      const sessions = sessionsRes.data || [];
      const tuitionSplit = tuitionByClass(tuition.results, tuition.ids, tuition.enrolledClasses);
      const locked = (periodRes.data as { status?: string } | null)?.status === "locked";

      // Pay, per class, from the function that owns pricing. If it cannot
      // be reached the report still renders and says so: Payroll and Profit
      // read "figure unavailable". (It used to fall back to pricing the
      // teacher row's rate of today in the browser - no TAs, wrong dates.)
      const payrollRows = (payrollRes as { data?: { payrollData?: unknown[] } }).data?.payrollData;
      const payrollEstimated = !!payrollRes.error || !Array.isArray(payrollRows);
      const paySplit = payrollEstimated
        ? null
        : splitPayrollByClass(payrollRows as Parameters<typeof splitPayrollByClass>[0], { locked });

      // Standing costs, split in SQL. Unavailable until 20261021097000 is
      // applied, which is a state worth naming rather than showing as a
      // row of zeros that reads as "there is no rent".
      const overheadRows = (overheadRes.data ?? []) as Array<{
        class_id: string;
        share_vnd: number | string;
        sessions_count: number;
        frozen: boolean;
      }>;
      const overheadUnavailable = !!overheadRes.error;
      const overheadByClass = new Map<string, number>(
        overheadRows.map((r) => [r.class_id, Number(r.share_vnd ?? 0)]),
      );
      const overheadFrozen = overheadRows.some((r) => r.frozen);
      const overheadPool = Number(poolRes.error ? 0 : (poolRes.data ?? 0));

      // What each class's overhead is made of, so the column can be
      // opened up rather than taken on trust.
      const breakdownByClass = new Map<string, OverheadLine[]>();
      for (const line of (breakdownRes.data ?? []) as OverheadLine[]) {
        const list = breakdownByClass.get(line.class_id);
        if (list) list.push(line);
        else breakdownByClass.set(line.class_id, [line]);
      }
      for (const list of breakdownByClass.values()) {
        list.sort((a, b) => Number(b.share_vnd) - Number(a.share_vnd));
      }

      const sessionsByClass: Record<string, typeof sessions> = {};
      for (const s of sessions) {
        if (!sessionsByClass[s.class_id]) sessionsByClass[s.class_id] = [];
        sessionsByClass[s.class_id].push(s);
      }

      const rows = classes.map((cls) => {
        const classSessions = sessionsByClass[cls.id] || [];

        // Null (figure unavailable) when the function did not answer for
        // the roster, or for a student enrolled in this class.
        const known =
          tuitionSplit !== null && !tuitionSplit.allUnknown && !tuitionSplit.unknownClasses.has(cls.id);
        const t = known ? (tuitionSplit.byClass.get(cls.id) ?? { gross: 0, net: 0, students: 0 }) : null;

        const payroll: number | null = paySplit ? (paySplit.byClass.get(cls.id) ?? 0) : null;

        const overhead = overheadByClass.get(cls.id) ?? 0;
        const net = payroll === null || t === null ? null : t.net - payroll - overhead;

        return {
          id: cls.id,
          name: cls.name,
          isActive: cls.is_active !== false,
          sessionCount: classSessions.length,
          // Students billed for this class this month, not every enrollment
          // that touches it: a child with no charge here is not revenue.
          studentCount: t === null ? null : t.students,
          grossTuition: t === null ? null : Math.round(t.gross),
          discounts: t === null ? null : Math.round(t.gross - t.net),
          tuition: t === null ? null : Math.round(t.net),
          payroll: payroll === null ? null : Math.round(payroll),
          overhead: Math.round(overhead),
          net: net === null ? null : Math.round(net),
        };
      })
        // An archived class appears only for the months it actually ran.
        // An active one appears even when it ran nothing, as before.
        .filter((row) => row.isActive || row.sessionCount > 0);

      return {
        rows,
        locked,
        tuitionUnavailable: tuitionSplit === null || tuitionSplit.allUnknown,
        tuitionUnanswered: tuitionSplit?.unanswered.length ?? 0,
        tuitionProvisional: tuitionSplit?.provisional ?? 0,
        unattributedTuition: tuitionSplit?.unattributed ?? 0,
        payrollEstimated,
        overheadUnavailable,
        overheadFrozen,
        overheadPool,
        overheadAllocated: [...overheadByClass.values()].reduce((n, v) => n + v, 0),
        unattributedPayroll: paySplit?.unattributed ?? 0,
        breakdownByClass,
        staffByClass: paySplit?.staffByClass ?? new Map(),
      };
    },
  });

  const classRows = classFinance?.rows ?? [];
  // Null (figure unavailable) when pay or tuition could not be loaded: one
  // unknown row makes the total unknown.
  const sumKnown = (values: Array<number | null>): number | null =>
    values.some((v) => v === null) ? null : values.reduce<number>((sum, v) => sum + (v as number), 0);
  const totalGrossTuition = sumKnown(classRows.map((c) => c.grossTuition));
  const totalDiscounts = sumKnown(classRows.map((c) => c.discounts));
  const totalTuition = sumKnown(classRows.map((c) => c.tuition));
  const totalPayroll = sumKnown(classRows.map((c) => c.payroll));
  const totalOverhead = classRows.reduce((sum, c) => sum + c.overhead, 0);
  const totalNet = sumKnown(classRows.map((c) => c.net));
  /** Break-even needs the pay and the tuition; without either there is no answer to give. */
  const breakEvenOf = (c: (typeof classRows)[number]) =>
    c.payroll === null || c.tuition === null || c.studentCount === null
      ? null
      : breakEven({ tuition: c.tuition, studentCount: c.studentCount, payroll: c.payroll, overhead: c.overhead });
  const minus = (v: number | null) => (v === null ? <Unavailable /> : v > 0 ? `-${formatVND(v)}` : "-");
  // Standing costs that belong to the month but are not in the column
  // above. Measured against the DISPLAYED total, not against the full
  // RPC result: a share belonging to a class the table filtered out would
  // otherwise count as allocated and disappear with no warning. Named
  // rather than dropped, so the Expenditures page and this table never
  // differ without saying why.
  const unallocatedOverhead = Math.max(0, (classFinance?.overheadPool ?? 0) - totalOverhead);

  const exportClassFinanceCSV = () => {
    if (classRows.length === 0) return;
    const csv = [
      ["Class", "Status", "Sessions", "Students", "Gross Tuition", "Discounts", "Net Tuition", "Payroll", "Overhead", "Profit", "Break-even students"].join(","),
      ...classRows.map(c => [
        `"${c.name}"`,
        c.isActive ? "Active" : "Archived",
        c.sessionCount,
        // Empty, not 0, when a figure could not be loaded.
        c.studentCount ?? "",
        c.grossTuition ?? "",
        c.discounts ?? "",
        c.tuition ?? "",
        c.payroll ?? "",
        c.overhead,
        c.net ?? "",
        breakEvenOf(c)?.students ?? "",
      ].join(",")),
      ["TOTAL", "-", "-", "-", totalGrossTuition ?? "", totalDiscounts ?? "", totalTuition ?? "", totalPayroll ?? "", totalOverhead, totalNet ?? "", ""].join(","),
      ...(unallocatedOverhead > 0
        ? [["UNALLOCATED OVERHEAD", "-", "-", "-", "", "", "", "", unallocatedOverhead, "", ""].join(",")]
        : []),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `class-finance-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthLabel = getMonthOptions().find((o) => o.value === selectedMonth)?.label;

  // The pay, overhead and break-even breakdown of one class, opened under its row (or card).
  const classDetail = (cls: (typeof classRows)[number]) => {
    const be = breakEvenOf(cls);
    const lines = classFinance?.breakdownByClass.get(cls.id) ?? [];
    const staff = classFinance?.staffByClass.get(cls.id) ?? [];
    return (
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <p className="mb-2 text-hec-caption font-semibold text-hec-ink">
            Pay — what the <span className="whitespace-nowrap">{vnd(cls.payroll)}</span> is made of
          </p>
          {staff.length === 0 ? (
            <p className="text-hec-caption text-hec-ink-soft">
              {classFinance?.payrollEstimated
                ? "Payroll could not be loaded, so there is nobody to list."
                : "Nobody was paid for this class this month."}
            </p>
          ) : (
            <ul className="space-y-1">
              {staff.map((person) => (
                <li key={person.id} className="flex justify-between gap-3 text-hec-caption">
                  <span className="min-w-0 break-words">
                    <span className="font-medium">{person.name}</span>
                    <span className="text-hec-ink-soft">
                      {" "}· {person.isAssistant ? "assistant" : "teacher"}
                    </span>
                  </span>
                  <span className="tabular-nums whitespace-nowrap">{formatVND(person.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-hec-caption text-hec-ink-soft">
            {classFinance?.locked
              ? "What this class was paid when the month was closed."
              : "Every session on the calendar that was not cancelled, priced at the rate that applied on its date. An assistant marked absent for a lesson is not in here."}
          </p>
        </div>
        <div>
          <p className="mb-2 text-hec-caption font-semibold text-hec-ink">
            Overhead — what the <span className="whitespace-nowrap">{formatVND(cls.overhead)}</span> is made of
          </p>
          {lines.length === 0 ? (
            <p className="text-hec-caption text-hec-ink-soft">
              No shared costs reached this class this month.
            </p>
          ) : (
            <ul className="space-y-1">
              {lines.map((l) => (
                <li key={`${l.class_id}-${l.category}-${l.cost_vnd}`} className="flex justify-between gap-3 text-hec-caption">
                  <span className="min-w-0 break-words">
                    <span className="font-medium">{l.category}</span>
                    {l.memo ? <span className="text-hec-ink-soft"> · {l.memo}</span> : null}
                    <span className="text-hec-ink-soft">
                      {" "}· {describeAim(l.allocation_mode, Number(l.cost_vnd), Number(l.share_vnd))}
                    </span>
                  </span>
                  <span className="tabular-nums whitespace-nowrap">
                    {formatVND(Number(l.share_vnd))}
                    {Number(l.share_vnd) < Number(l.cost_vnd) && (
                      <span className="text-hec-ink-soft"> of <span className="whitespace-nowrap">{formatVND(Number(l.cost_vnd))}</span></span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-2 text-hec-caption font-semibold text-hec-ink">Break-even</p>
          {be === null ? (
            <p className="text-hec-caption text-hec-ink-soft">
              {cls.payroll === null
                ? "Payroll could not be loaded, so what this class costs is unknown."
                : "Tuition could not be loaded, so what a student here is worth is unknown."}
            </p>
          ) : be.students === null ? (
            <p className="text-hec-caption text-hec-ink-soft">
              No students billed this month, so there is nothing to work out what one is worth.
            </p>
          ) : (
            <div className="space-y-1 text-hec-caption">
              <p>
                One student here is worth{" "}
                <span className="whitespace-nowrap font-medium tabular-nums">{formatVND(Math.round(be.revenuePerStudent))}</span>
                <span className="text-hec-ink-soft">
                  {" "}— this class's own net tuition over its {cls.studentCount} billed student
                  {cls.studentCount === 1 ? "" : "s"}, every discount included (sibling and student ones too).
                </span>
              </p>
              <p>
                It costs <span className="whitespace-nowrap font-medium tabular-nums">{formatVND(be.cost)}</span>
                <span className="text-hec-ink-soft">
                  {" "}— <span className="whitespace-nowrap">{vnd(cls.payroll)}</span> of pay and <span className="whitespace-nowrap">{formatVND(cls.overhead)}</span> of overhead.
                </span>
              </p>
              <p className="font-medium">
                Needs {be.students} student{be.students === 1 ? "" : "s"} · {describeGap(be)}
              </p>
              <p className="text-hec-ink-soft">
                An estimate at today's prices. It assumes one more student costs nothing extra to
                teach, which stops being true once the room is full.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  const lossWord = (v: number | null) =>
    v !== null && v < 0 ? <span className="ml-1 text-hec-caption font-medium text-hec-danger">Loss</span> : null;
  const gapText = (be: ReturnType<typeof breakEvenOf>) => {
    if (be === null || be.students === null) return null;
    // The same words as the class's detail line ("2 clear", "3 students short").
    const words = describeGap(be);
    return words ? `(${words})` : null;
  };
  const breakEvenCell = (cls: (typeof classRows)[number]) => {
    const be = breakEvenOf(cls);
    if (be === null) return <span className="text-hec-ink-soft"><Unavailable /></span>;
    if (be.students === null) return <span className="text-hec-ink-soft">—</span>;
    return (
      <span className="whitespace-nowrap tabular-nums">
        {be.students}
        <span className={`ml-1 text-hec-caption ${(be.gap ?? 0) > 0 ? "font-medium text-hec-danger" : "text-hec-ink-soft"}`}>{gapText(be)}</span>
      </span>
    );
  };

  const classNotes = (
    <div className="space-y-3">
      {classFinance?.overheadUnavailable && (
        <Notice tone="warn">
          <p>Standing costs are not included: the class-overhead migration has not been applied yet.</p>
        </Notice>
      )}
      {classFinance?.tuitionUnavailable && (
        <Notice tone="warn">
          <p>
            Tuition could not be loaded from the tuition calculation, so the tuition columns, Profit and
            break-even read as figure unavailable.
          </p>
        </Notice>
      )}
      {!classFinance?.tuitionUnavailable && (classFinance?.tuitionUnanswered ?? 0) > 0 && (
        <Notice tone="warn">
          <p>
            {classFinance?.tuitionUnanswered} student{classFinance?.tuitionUnanswered === 1 ? "" : "s"} could
            not be priced, so the classes they are in read as figure unavailable.
          </p>
        </Notice>
      )}
      {classFinance?.payrollEstimated && (
        <Notice tone="warn">
          <p>Payroll could not be loaded, so Payroll, Profit and break-even read as figure unavailable.</p>
        </Notice>
      )}
      <div className="space-y-1 text-hec-small text-hec-ink-soft">
        {(classFinance?.tuitionProvisional ?? 0) > 0 && (
          <p>
            {classFinance?.tuitionProvisional} student{classFinance?.tuitionProvisional === 1 ? "'s" : "s'"} family
            discount is still being decided, so their tuition here leaves it out for now.
          </p>
        )}
        {(classFinance?.unattributedTuition ?? 0) > 0 && (
          <p>
            <span className="whitespace-nowrap">{formatVND(classFinance?.unattributedTuition ?? 0)}</span> of tuition is on frozen bills saved without a
            class breakdown and is not in the rows below.
          </p>
        )}
        {(classFinance?.unattributedPayroll ?? 0) !== 0 && (
          <p>
            <span className="whitespace-nowrap">{formatVND(classFinance?.unattributedPayroll ?? 0)}</span> of pay belongs to no class and is not
            in the rows below.
          </p>
        )}
        {unallocatedOverhead > 0 && (
          <p>
            <span className="whitespace-nowrap">{formatVND(unallocatedOverhead)}</span> of standing costs is not in the Overhead column — either no
            class ran this month, or it belongs to a class not listed above.
          </p>
        )}
        {/* The bottom line here is structurally higher than the
            Finance Summary's net, and saying so beats letting
            someone discover it by subtraction. */}
        <p>
          Click a class to see what its overhead is made of and what it needs to break even. Overhead
          covers costs aimed at a class; unaimed spend is not shared,
          so this TOTAL is higher than Net Profit on the Finance tab by whatever else was spent.
          {!classFinance?.locked &&
            " An open month prices every scheduled session; the Finance tab's actual figure counts only lessons already held."}
        </p>
      </div>
    </div>
  );

  return (
    <div className="space-y-8 lg:space-y-12">
      {/* The month first, as on every Reports view: every section below reads it.
          The progress-report export does not, so it sits at the end. */}
      <ReportFrame
        answers={REPORT_VIEW.top}
        period={`Every figure below is for ${monthLabel ?? selectedMonth}, in VND or in lessons as labelled.`}
        control={
          <div className="space-y-2">
            <label htmlFor="ops-month" className="block text-hec-small font-medium text-hec-ink">Month</label>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger id="ops-month" className="min-h-hec-target w-full sm:w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {getMonthOptions().map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* Cancelled Sessions & Lost Profit */}
      <Section
        title="Cancelled lessons and lost profit"
        description={`${monthLabel}, in VND and lessons. What the cancelled lessons would have charged and paid, from the tuition and payroll calculations.`}
        divided={false}
      >
        {lostError ? (
          <ErrorState
            title="The cancelled lessons could not be loaded"
            body="The figures are unavailable, not zero."
            onRetry={() => { void refetchLost(); }}
            retrying={lostFetching}
          />
        ) : lostLoading ? (
          <SkeletonRows rows={2} label="Loading the cancelled lessons" />
        ) : (
          <StatRow columns={4} phoneColumns={1}>
            <Stat label="Cancelled sessions" unit="lessons" period={monthLabel} value={lostRevenue?.sessionCount || 0} hint={`Total sessions cancelled in ${monthLabel}`} />
            <Stat
              label="Lost profit"
              period={monthLabel}
              value={vnd(lostRevenue?.lostProfit ?? null)}
              hint="Lost tuition less saved payroll: the profit the cancelled lessons would have made."
            />
            <Stat label="Lost tuition" period={monthLabel} value={vnd(lostRevenue?.lostTuition ?? null)} hint="What the cancelled lessons would have charged, from the tuition calculation." />
            <Stat label="Saved payroll" period={monthLabel} value={vnd(lostRevenue?.savedPayroll ?? null)} hint="What they would have paid teachers and assistants, from calculate-payroll." />
          </StatRow>
        )}
      </Section>

      {/* Excused Absences */}
      <Section
        title="Excused absences"
        description={
          excusedData
            ? <>{monthLabel}, in VND. Students excused — tuition lost: <span className="whitespace-nowrap">{vnd(excusedData?.totalLoss ?? null)}</span> ({excusedData?.count || 0} absences)</>
            : `${monthLabel}, in VND.`
        }
      >
        {excusedError ? (
          <ErrorState
            title="The excused absences could not be loaded"
            body="The list is unavailable; this does not mean there were none."
            onRetry={() => { void refetchExcused(); }}
            retrying={excusedFetching}
          />
        ) : excusedLoading ? (
          <SkeletonRows rows={4} label="Loading the excused absences" />
        ) : excusedData?.rows && excusedData.rows.length > 0 ? (
          <>
            <div className="hidden sm:block">
              <Table caption={`Excused absences in ${monthLabel}`}>
                <Thead>
                  <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                    <Th>Date</Th>
                    <Th>Student</Th>
                    <Th>Class</Th>
                    <Th numeric>Tuition Lost</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {excusedData.rows.map((row: any) => (
                    <Tr key={row.id}>
                      <Td className="whitespace-nowrap tabular-nums">{row.date}</Td>
                      <Td className="font-medium">{row.studentName}</Td>
                      <Td>{row.className}</Td>
                      <TdNum className="font-medium">{row.notCharged ? "not charged" : vnd(row.rate)}</TdNum>
                    </Tr>
                  ))}
                  <Tr className="border-t-2 border-hec-ink font-semibold">
                    <Td colSpan={3}>Total, {monthLabel}</Td>
                    <TdNum>{vnd(excusedData.totalLoss)}</TdNum>
                  </Tr>
                </Tbody>
              </Table>
            </div>
            <div className="space-y-3 sm:hidden">
              <RowList>
                {excusedData.rows.map((row: any) => (
                  <RowItem
                    key={row.id}
                    title={row.studentName}
                    description={`${row.className} · ${row.date}`}
                    trailing={row.notCharged ? "not charged" : vnd(row.rate)}
                  />
                ))}
              </RowList>
              <div className="flex items-baseline justify-between gap-4 border-t-2 border-hec-ink pt-3 font-semibold text-hec-ink">
                <span>Total, {monthLabel}</span>
                <span className="whitespace-nowrap tabular-nums">{vnd(excusedData.totalLoss)}</span>
              </div>
            </div>
          </>
        ) : (
          <EmptyState kind="none" compact title="No excused absences this month" body="Nothing was forgone to excused absences in this month." />
        )}
      </Section>

      {/* Family Payment Activity Log */}
      <FamilyPaymentActivityLog selectedMonth={selectedMonth} />

      {/* Payment Details */}
      <Section title="Payment details" description={`All payments for ${monthLabel}`}>
        <PaymentDetailsTable selectedMonth={selectedMonth} />
      </Section>

      {/* Class Finance Report */}
      <Section
        title="Class finance"
        description={
          <>
            Financial breakdown by class for {monthLabel}, in VND
            {classFinance?.overheadFrozen ? " \u00b7 overhead frozen at what this month was closed at" : ""}
          </>
        }
        action={
          <Button onClick={exportClassFinanceCSV} variant="outline" size="sm" className="min-h-hec-target shrink-0" disabled={!classRows.length}>
            <Download className="h-4 w-4" aria-hidden />
            Export CSV
          </Button>
        }
      >
        {classError ? (
          <ErrorState
            title="The class finance report could not be loaded"
            body="The figures are unavailable, not zero."
            onRetry={() => { void refetchClass(); }}
            retrying={classFetching}
          />
        ) : classLoading ? (
          <SkeletonRows rows={6} label="Loading the class finance report" />
        ) : (
          <div className="space-y-6">
            {classNotes}

            {classRows.length === 0 ? (
              <EmptyState kind="none" compact title="No class ran this month" body="Classes appear here for the months they had lessons." />
            ) : (
              <>
                <div className="hidden lg:block">
                  <Table caption={`Class finance for ${monthLabel}`}>
                    <Thead>
                      <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                        <Th>Class Name</Th>
                        <Th numeric>Sessions</Th>
                        <Th numeric>Students</Th>
                        <Th numeric>Gross Tuition</Th>
                        <Th numeric>Discounts</Th>
                        <Th numeric>Net Tuition</Th>
                        <Th numeric>Payroll</Th>
                        <Th numeric>Overhead</Th>
                        <Th numeric>Profit</Th>
                        <Th numeric>Break-even</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {classRows.map((cls) => {
                        const open = openRows.has(cls.id);
                        return (
                          <Fragment key={cls.id}>
                            <Tr interactive onClick={() => toggleRow(cls.id)}>
                              <Td className="min-w-[10rem] font-medium">
                                <button
                                  type="button"
                                  aria-expanded={open}
                                  aria-controls={`class-finance-${cls.id}`}
                                  onClick={(e) => { e.stopPropagation(); toggleRow(cls.id); }}
                                  className="inline-flex min-h-hec-target items-start gap-1 rounded-hec-sm text-left font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                                >
                                  {open ? (
                                    <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                                  ) : (
                                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                                  )}
                                  <span className="min-w-0 break-words">{cls.name}</span>
                                </button>
                                {!cls.isActive && (
                                  <span className="ml-2 text-hec-caption font-normal text-hec-ink-soft">archived</span>
                                )}
                              </Td>
                              <TdNum>{cls.sessionCount}</TdNum>
                              <TdNum>{cls.studentCount ?? <Unavailable />}</TdNum>
                              <TdNum>{vnd(cls.grossTuition)}</TdNum>
                              <TdNum className="text-hec-ink-soft">{minus(cls.discounts)}</TdNum>
                              <TdNum className="font-medium">{vnd(cls.tuition)}</TdNum>
                              <TdNum>{vnd(cls.payroll)}</TdNum>
                              <TdNum className="text-hec-ink-soft">{cls.overhead > 0 ? formatVND(cls.overhead) : "-"}</TdNum>
                              <TdNum className="font-semibold">
                                {vnd(cls.net)}
                                {lossWord(cls.net)}
                              </TdNum>
                              <TdNum>{breakEvenCell(cls)}</TdNum>
                            </Tr>
                            {open && (
                              <Tr key={`${cls.id}-detail`} className="bg-hec-sunken/60 hover:bg-hec-sunken/60">
                                <Td colSpan={10} className="py-3" id={`class-finance-${cls.id}`}>
                                  {classDetail(cls)}
                                </Td>
                              </Tr>
                            )}
                          </Fragment>
                        );
                      })}
                      {/* Nine cells, matching the nine headers. Count them when
                          adding a column: an extra one here shifts every total
                          under the wrong heading and the rows above still look
                          right, so it reads as the totals contradicting them. */}
                      <Tr className="border-t-2 border-hec-ink font-semibold">
                        <Td>Total, {monthLabel}</Td>
                        <TdNum>-</TdNum>
                        <TdNum>-</TdNum>
                        <TdNum>{vnd(totalGrossTuition)}</TdNum>
                        <TdNum className="text-hec-ink-soft">{minus(totalDiscounts)}</TdNum>
                        <TdNum>{vnd(totalTuition)}</TdNum>
                        <TdNum>{vnd(totalPayroll)}</TdNum>
                        <TdNum className="text-hec-ink-soft">{totalOverhead > 0 ? formatVND(totalOverhead) : "-"}</TdNum>
                        <TdNum>
                          {vnd(totalNet)}
                          {lossWord(totalNet)}
                        </TdNum>
                        <TdNum>-</TdNum>
                      </Tr>
                    </Tbody>
                  </Table>
                </div>

                <div className="space-y-3 lg:hidden">
                  <RowList>
                    {classRows.map((cls) => {
                      const open = openRows.has(cls.id);
                      return (
                        <RowItem
                          key={cls.id}
                          title={
                            <>
                              {cls.name}
                              {!cls.isActive && <span className="ml-2 text-hec-caption font-normal text-hec-ink-soft">archived</span>}
                            </>
                          }
                          description={<>Profit <span className="whitespace-nowrap">{vnd(cls.net)}</span>{lossWord(cls.net)}</>}
                          fields={[
                            { label: "Sessions", value: cls.sessionCount, numeric: true },
                            { label: "Students", value: cls.studentCount ?? <Unavailable />, numeric: true },
                            { label: "Gross Tuition", value: vnd(cls.grossTuition), numeric: true },
                            { label: "Discounts", value: minus(cls.discounts), numeric: true },
                            { label: "Net Tuition", value: vnd(cls.tuition), numeric: true },
                            { label: "Payroll", value: vnd(cls.payroll), numeric: true },
                            { label: "Overhead", value: cls.overhead > 0 ? formatVND(cls.overhead) : "-", numeric: true },
                            { label: "Break-even", value: breakEvenCell(cls), numeric: true },
                          ]}
                          actions={
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="min-h-hec-target gap-1"
                                aria-expanded={open}
                                aria-controls={`class-finance-phone-${cls.id}`}
                                onClick={() => toggleRow(cls.id)}
                              >
                                {open ? "Hide the breakdown" : "Show the breakdown"}
                                <span className="sr-only"> for {cls.name}</span>
                              </Button>
                              {open && (
                                <div id={`class-finance-phone-${cls.id}`} className="w-full rounded-hec-md bg-hec-sunken p-3">
                                  {classDetail(cls)}
                                </div>
                              )}
                            </>
                          }
                        />
                      );
                    })}
                  </RowList>
                  <div className="border-t-2 border-hec-ink pt-3">
                  <p className="font-semibold text-hec-ink">Total, {monthLabel}</p>
                  <dl className="mt-2 space-y-2 text-hec-small text-hec-ink">
                    <div className="flex items-baseline justify-between gap-4"><dt className="text-hec-ink-soft">Gross Tuition</dt><dd className="whitespace-nowrap tabular-nums">{vnd(totalGrossTuition)}</dd></div>
                    <div className="flex items-baseline justify-between gap-4"><dt className="text-hec-ink-soft">Discounts</dt><dd className="whitespace-nowrap tabular-nums">{minus(totalDiscounts)}</dd></div>
                    <div className="flex items-baseline justify-between gap-4"><dt className="text-hec-ink-soft">Net Tuition</dt><dd className="whitespace-nowrap tabular-nums">{vnd(totalTuition)}</dd></div>
                    <div className="flex items-baseline justify-between gap-4"><dt className="text-hec-ink-soft">Payroll</dt><dd className="whitespace-nowrap tabular-nums">{vnd(totalPayroll)}</dd></div>
                    <div className="flex items-baseline justify-between gap-4"><dt className="text-hec-ink-soft">Overhead</dt><dd className="whitespace-nowrap tabular-nums">{totalOverhead > 0 ? formatVND(totalOverhead) : "-"}</dd></div>
                    <div className="flex items-baseline justify-between gap-4 font-semibold"><dt>Profit</dt><dd className="whitespace-nowrap tabular-nums">{vnd(totalNet)}{lossWord(totalNet)}</dd></div>
                  </dl>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </Section>

      {/* Student progress reports — pick a class and students, export PDFs. Not tied to the month above. */}
      <BulkReportExport />
    </div>
  );
};

export default OperationalReports;
