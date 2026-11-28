/**
 * Admin home > Needs a decision.
 *
 * The reads and the arithmetic below are unchanged (overdue balances are
 * still worked out here from every past bill: see the status file, "Needs
 * backend"). Only the presentation changed: the rows are grouped by kind
 * (Money, Admissions, Teaching, Front desk), each with an icon, what it is,
 * the figure exactly as before and where to act.
 *
 * Round 2: Reports > Checks is a Money row, read through the hook the menu's
 * Reports badge reads (useCheckProblems), so the two numbers are one. Counts
 * are ITEMS: a row about one family is 1, a queue is its count; a group's
 * number is the sum of its rows and is left out when any of them is unknown.
 * Overdue says "may be overdue" in the warn tone, because the browser's sum
 * does not read the carry balances. A failed read is never an all-clear, and
 * a count that could not be read says "unavailable".
 */
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  DollarSign,
  ListChecks,
  MessageSquare,
  Scale,
  UserPlus,
  UserX,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { formatVND } from "@/lib/money";
import { useCheckProblems, type CheckProblems } from "@/hooks/useCheckProblems";
import { EmptyState, ErrorState, FOCUS, NAME, SkeletonRows, StatusBadge } from "@/components/aurelia";

interface Alert {
  id: string;
  type: "overdue" | "ungraded" | "attendance";
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  icon: typeof AlertTriangle;
  link?: string;
  /**
   * How many things this one row stands for (a row about one family is 1; the
   * ungraded row is its submission count). Presentation only: it feeds the
   * row's figure, the group's sum and the header's total.
   */
  count: number;
}

/** "1 billed month", "3 billed months". */
const billedMonths = (n: number) => `${n} billed month${n === 1 ? "" : "s"}`;

/** Overdue balances, ungraded work and low attendance. Shared with the home's header sentence. */
export function useAdminAlerts() {
  return useQuery({
    queryKey: ["admin-alerts"],
    queryFn: async () => {
      const now = dayjs();
      const currentMonth = now.format("YYYY-MM");
      const results: Alert[] = [];

      // 1. Overdue payments: compute net balance across ALL historical invoices per student
      //    Then net within families so sibling overpayments offset debts.
      const [{ data: allInvoices, error: invErr }, { data: allFamilies, error: famErr }] = await Promise.all([
        supabase
          .from("invoices")
          .select("student_id, month, total_amount, recorded_payment, students:student_id(full_name, family_id)")
          .lt("month", currentMonth),
        supabase
          .from("families")
          .select("id, name"),
      ]);

      if (invErr) throw invErr;
      if (famErr) throw famErr;

      const familyNameMap = new Map<string, string>();
      for (const f of allFamilies || []) {
        familyNameMap.set(f.id, f.name);
      }

      // Per-student totals
      const studentTotals = new Map<string, { name: string; familyId: string | null; charged: number; paid: number; months: Set<string> }>();
      for (const inv of allInvoices || []) {
        const student = inv.students as any;
        const name = student?.full_name || "Unknown";
        const familyId = student?.family_id || null;
        const existing = studentTotals.get(inv.student_id);
        if (existing) {
          existing.charged += inv.total_amount || 0;
          existing.paid += inv.recorded_payment || 0;
          existing.months.add(inv.month);
        } else {
          studentTotals.set(inv.student_id, {
            name,
            familyId,
            charged: inv.total_amount || 0,
            paid: inv.recorded_payment || 0,
            months: new Set([inv.month]),
          });
        }
      }

      // Group by family, net balances within each family
      const familyGroups = new Map<string, { students: { id: string; name: string; netDebt: number; months: Set<string> }[]; netBalance: number }>();

      for (const [sid, info] of studentTotals) {
        const netDebt = info.charged - info.paid;
        if (info.familyId) {
          const group = familyGroups.get(info.familyId) || { students: [], netBalance: 0 };
          group.students.push({ id: sid, name: info.name, netDebt, months: info.months });
          group.netBalance += netDebt; // negative if overpaid
          familyGroups.set(info.familyId, group);
        } else {
          // No family — individual alert if they owe
          if (netDebt > 0) {
            results.push({
              id: `overdue-${sid}`,
              type: "overdue",
              severity: info.months.size >= 2 ? "high" : "medium",
              title: info.name,
              detail: `Bills show ${formatVND(netDebt)} unpaid over ${billedMonths(info.months.size)}.`,
              icon: DollarSign,
              link: `/students/${sid}`,
              count: 1,
            });
          }
        }
      }

      // Family-level alerts (only when family net balance > 0)
      for (const [familyId, group] of familyGroups) {
        if (group.netBalance <= 0) continue; // balanced or overpaid
        const familyName = familyNameMap.get(familyId) || "Family";
        const owingStudents = group.students.filter((s) => s.netDebt > 0);
        const allMonths = new Set(group.students.flatMap((s) => [...s.months]));
        const detail = owingStudents.length > 0
          ? `${owingStudents.map((s) => s.name).join(", ")}: bills show ${formatVND(group.netBalance)} unpaid, net for the family, over ${billedMonths(allMonths.size)}.`
          : `Bills show ${formatVND(group.netBalance)} unpaid over ${billedMonths(allMonths.size)}.`;
        results.push({
          id: `overdue-family-${familyId}`,
          type: "overdue",
          severity: allMonths.size >= 2 ? "high" : "medium",
          title: familyName,
          detail,
          icon: DollarSign,
          link: `/families/${familyId}`,
          count: 1,
        });
      }

      // 2. Ungraded homework submissions (older than 3 days)
      const threeDaysAgo = now.subtract(3, "day").toISOString();
      const { count: ungradedCount, error: ungradedErr } = await supabase
        .from("homework_submissions")
        .select("id", { count: "exact", head: true })
        .eq("status", "submitted")
        .lt("submitted_at", threeDaysAgo);

      if (ungradedErr) throw ungradedErr;
      if (ungradedCount && ungradedCount > 0) {
        results.push({
          id: "ungraded-hw",
          type: "ungraded",
          severity: ungradedCount >= 10 ? "high" : "medium",
          title: "Ungraded submissions",
          detail: "Submitted more than 3 days ago and waiting for review",
          icon: BookOpen,
          link: "/admin?tab=assignments",
          count: ungradedCount,
        });
      }

      // 3. Students with low attendance this month (< 50% of held sessions)
      const monthStart = now.startOf("month").format("YYYY-MM-DD");
      const { data: heldSessions, error: heldErr } = await supabase
        .from("sessions")
        .select("id, class_id")
        .gte("date", monthStart)
        .lte("date", now.format("YYYY-MM-DD"))
        .eq("status", "Held");

      if (heldErr) throw heldErr;
      if (heldSessions && heldSessions.length > 0) {
        const sessionIds = heldSessions.map((s) => s.id);
        const classIds = [...new Set(heldSessions.map((s) => s.class_id))];

        const [enrollmentsRes, attendanceRes] = await Promise.all([
          supabase
            .from("enrollments")
            .select("student_id, class_id, students:student_id(full_name)")
            .in("class_id", classIds)
            .or(`end_date.is.null,end_date.gte.${monthStart}`),
          supabase
            .from("attendance")
            .select("student_id, session_id, status")
            .in("session_id", sessionIds)
            .eq("status", "Present"),
        ]);

        if (enrollmentsRes.error) throw enrollmentsRes.error;
        if (attendanceRes.error) throw attendanceRes.error;

        const sessionsPerClass: Record<string, number> = {};
        for (const s of heldSessions) {
          sessionsPerClass[s.class_id] = (sessionsPerClass[s.class_id] || 0) + 1;
        }

        const presentByStudent: Record<string, number> = {};
        for (const a of attendanceRes.data || []) {
          presentByStudent[a.student_id] = (presentByStudent[a.student_id] || 0) + 1;
        }

        const lowAttendance: { id: string; name: string }[] = [];
        const seen = new Set<string>();
        for (const e of enrollmentsRes.data || []) {
          const totalSessions = sessionsPerClass[e.class_id] || 0;
          if (totalSessions < 3) continue;
          const attended = presentByStudent[e.student_id] || 0;
          const rate = attended / totalSessions;
          if (rate < 0.5 && !seen.has(e.student_id)) {
            seen.add(e.student_id);
            lowAttendance.push({ id: e.student_id, name: (e.students as any)?.full_name || "Unknown" });
          }
        }

        if (lowAttendance.length > 0) {
          // Create individual alerts for up to 3 students, then a summary
          if (lowAttendance.length <= 3) {
            for (const student of lowAttendance) {
              results.push({
                id: `low-att-${student.id}`,
                type: "attendance",
                severity: "medium",
                title: `${student.name} — low attendance`,
                detail: "Present at fewer than half of this month's held lessons",
                icon: UserX,
                link: `/students/${student.id}`,
                count: 1,
              });
            }
          } else {
            const names = lowAttendance.slice(0, 3).map((s) => s.name);
            results.push({
              id: "low-attendance",
              type: "attendance",
              severity: "high",
              title: "Students with low attendance",
              detail: `${names.join(", ")} and ${lowAttendance.length - 3} more, present at fewer than half of this month's held lessons`,
              icon: UserX,
              link: "/students",
              count: lowAttendance.length,
            });
          }
        }
      }

      const severityOrder = { high: 0, medium: 1, low: 2 };
      results.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

      return results;
    },
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Queues that wait for a person. Each count is read on its own, so one that
 * fails shows as "unavailable" and is never mistaken for zero.
 */
export function useAdminQueues() {
  return useQuery({
    queryKey: ["admin-alerts-queues"],
    queryFn: async () => {
      const db = supabase as any;
      const month = dayjs().format("YYYY-MM");
      const count = async (q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number | null> => {
        try {
          const { count: c, error } = await q;
          return error ? null : (c ?? 0);
        } catch {
          return null;
        }
      };
      const head = { count: "exact" as const, head: true };
      const [review, recon, feedback, enrol] = await Promise.all([
        count(supabase.from("invoices").select("id", head).eq("month", month).eq("confirmation_status", "needs_review")),
        count(db.from("tuition_reconciliation_items").select("id", head).eq("status", "open")),
        count(db.from("reception_feedback").select("id", head).is("approved_at", null)),
        count(supabase.from("enrollment_requests").select("id", head).eq("status", "pending")),
      ]);
      return { month, review, recon, feedback, enrol };
    },
    staleTime: 5 * 60 * 1000,
  });
}

type QueueData = { month: string; review: number | null; recon: number | null; feedback: number | null; enrol: number | null };
type GroupKey = "money" | "admissions" | "teaching" | "front-desk";

/** Where the Reports badge in the menu opens when it has problems (Layout's Reports entry): the same page. */
const CHECKS_LINK = "/admin?tab=reports&view=checks";

/**
 * One row of the decision list, whatever it came from (an alert, a review
 * queue, Reports > Checks).
 *
 * `count` is how many things the row stands for: 1 for a row about one family,
 * the queue's count for a queue. null when it is not known: `pending` says it
 * is still being read, otherwise it could not be read.
 */
interface DecisionRow {
  id: string;
  group: GroupKey;
  icon: typeof AlertTriangle;
  iconClass: string;
  title: ReactNode;
  detail?: ReactNode;
  badge?: ReactNode;
  /** The figure column. Absent on a row that is about one thing. */
  figure?: number;
  count: number | null;
  pending?: boolean;
  /** Quieter text: a count that could not be read, or a check still running. */
  muted?: boolean;
  link?: string;
  /** The verb beside the row: what following its link does. */
  action?: string;
}

/** The four review queues. Link targets are exactly the ones the home had. */
function queueRowsOf(queues: QueueData): DecisionRow[] {
  const monthLabel = dayjs(queues.month + "-01").format("MMMM YYYY");
  const defs: { id: string; group: GroupKey; title: string; detail?: string; count: number | null; icon: typeof AlertTriangle; link: string }[] = [
    { id: "q-review", group: "money", title: "Bills needing review", detail: `${monthLabel} bills`, count: queues.review, icon: ClipboardCheck, link: `/admin/tuition-review?month=${queues.month}` },
    { id: "q-recon", group: "money", title: "Open audit items", detail: "Finance > Audit", count: queues.recon, icon: Scale, link: "/admin?tab=finance&sub=audit" },
    { id: "q-enrol", group: "admissions", title: "Pending enrolment requests", count: queues.enrol, icon: UserPlus, link: "/admin/enrollment-requests" },
    { id: "q-feedback", group: "front-desk", title: "Unread reception feedback", detail: "Reception TV", count: queues.feedback, icon: MessageSquare, link: "/admin?tab=reception" },
  ];
  const rows: DecisionRow[] = [];
  for (const d of defs) {
    if (d.count === null) {
      rows.push({
        id: d.id,
        group: d.group,
        icon: d.icon,
        iconClass: "text-hec-ink-faint",
        title: d.title,
        detail: "Count unavailable: this queue could not be read.",
        count: null,
        muted: true,
      });
    } else if (d.count > 0) {
      rows.push({
        id: d.id,
        group: d.group,
        icon: d.icon,
        iconClass: "text-hec-ink-soft",
        title: d.title,
        detail: d.detail,
        figure: d.count,
        count: d.count,
        link: d.link,
        action: "Review",
      });
    }
  }
  return rows;
}

/** The verb on an alert's row: what following its link does. */
function alertAction(a: Alert): string {
  if (!a.link) return "";
  if (a.type === "overdue") return "Check the bills";
  if (a.link.startsWith("/students/")) return "Open the student";
  if (a.link === "/students") return "Open students";
  if (a.link.startsWith("/admin?tab=assignments")) return "Review";
  return "Open";
}

/*
 * Overdue is worked out in the browser from the bills alone (see the header
 * note): it does not read the carry balances, so a family in credit may show.
 * The row therefore says "may be overdue" in the warn tone, never a verdict in
 * red, and sends the reader to the bills to check.
 */
function alertRow(a: Alert): DecisionRow {
  if (a.type === "overdue") {
    return {
      id: a.id,
      group: "money",
      icon: a.icon,
      iconClass: "text-hec-warn",
      title: a.title,
      detail: (
        <>
          {a.detail}
          <span className="block text-hec-ink-faint">
            Estimated from the bills alone; credit carried between months is not counted.
          </span>
        </>
      ),
      badge: <StatusBadge tone="warn">May be overdue</StatusBadge>,
      count: a.count,
      link: a.link,
      action: a.link ? alertAction(a) : undefined,
    };
  }
  // A row standing for several things carries its number in the figure column, like the queues.
  const several = a.type === "ungraded" || a.id === "low-attendance";
  return {
    id: a.id,
    group: "teaching",
    icon: a.icon,
    iconClass: "text-hec-ink-soft",
    title: a.title,
    detail: a.detail,
    figure: several ? a.count : undefined,
    count: a.count,
    link: a.link,
    action: a.link ? alertAction(a) : undefined,
  };
}

/**
 * Reports > Checks, read through the very hook the menu's Reports badge reads
 * (useCheckProblems), so the two numbers are one number. Its own rules: the
 * count is `total`; a check that cannot run is a note, never a number.
 */
function checksRow(checks: CheckProblems): DecisionRow | null {
  if (checks.isLoading) {
    return {
      id: "checks",
      group: "money",
      icon: ListChecks,
      iconClass: "text-hec-ink-faint",
      title: "Problems in Reports > Checks",
      detail: "Still checking the bills, the changes waiting to be repriced and the registers…",
      count: null,
      pending: true,
      muted: true,
      link: CHECKS_LINK,
      action: "Open",
    };
  }
  if (checks.total > 0) {
    return {
      id: "checks",
      group: "money",
      icon: ListChecks,
      iconClass: "text-hec-ink-soft",
      title: "Problems in Reports > Checks",
      detail:
        checks.notes.length > 0
          ? "Bills, changes and lessons waiting for a person. Some checks could not give an answer."
          : "Bills, changes and lessons waiting for a person",
      figure: checks.total,
      count: checks.total,
      link: CHECKS_LINK,
      action: "Review",
    };
  }
  if (checks.notes.length > 0) {
    return {
      id: "checks",
      group: "money",
      icon: ListChecks,
      iconClass: "text-hec-ink-faint",
      title: "Reports > Checks",
      detail: "Some checks could not give an answer, so this is not an all-clear. The page says why.",
      count: null,
      muted: true,
      link: CHECKS_LINK,
      action: "Open",
    };
  }
  return null;
}

export interface Decisions {
  /** The alerts' first read is under way: nothing is listed yet. */
  loading: boolean;
  /** The alerts could not be read: never an all-clear, never a total. */
  alertsFailed: boolean;
  rows: DecisionRow[];
  /** Something is still being read (the review queues or the checks). */
  pending: boolean;
  /** At least one count could not be read. */
  unavailable: boolean;
  /** The number of ITEMS (the sum of the rows' counts); null whenever any of it is unknown. */
  total: number | null;
  retry: () => void;
  retrying: boolean;
}

/** The decision list's rows and totals. Shared by the list and the home's header sentence. */
export function useDecisions(): Decisions {
  const alerts = useAdminAlerts();
  const queues = useAdminQueues();
  const checks = useCheckProblems(true);

  const alertsFailed = alerts.isError;
  const rows: DecisionRow[] = [];
  if (!alertsFailed) for (const a of alerts.data ?? []) rows.push(alertRow(a));
  if (queues.data) rows.push(...queueRowsOf(queues.data));
  else if (queues.isError) {
    rows.push({
      id: "q-all",
      group: "money",
      icon: ClipboardCheck,
      iconClass: "text-hec-ink-faint",
      title: "Review queues",
      detail: "Count unavailable: the review queues could not be read.",
      count: null,
      muted: true,
    });
  }
  const c = checksRow(checks);
  if (c) rows.push(c);

  const pending = alerts.isLoading || (!queues.data && !queues.isError) || checks.isLoading;
  const unavailable = rows.some((r) => r.count === null && !r.pending);
  const total =
    alertsFailed || pending || unavailable ? null : rows.reduce((sum, r) => sum + (r.count ?? 0), 0);

  return {
    loading: alerts.isLoading,
    alertsFailed,
    rows,
    pending,
    unavailable,
    total,
    retry: () => {
      void alerts.refetch();
      void queues.refetch();
    },
    retrying: alerts.isFetching || queues.isFetching,
  };
}

const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "money", title: "Money" },
  { key: "admissions", title: "Admissions" },
  { key: "teaching", title: "Teaching" },
  { key: "front-desk", title: "Front desk" },
];

const ROW_LINK = cn(
  "-mx-2 flex min-h-hec-target min-w-0 items-start gap-3 rounded-hec-md px-2 py-3 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60",
  FOCUS,
);

function RowBody({ row }: { row: DecisionRow }) {
  const Icon = row.icon;
  return (
    <>
      <Icon aria-hidden className={cn("mt-0.5 h-5 w-5 shrink-0", row.iconClass)} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn(NAME, "text-hec-body font-medium", row.muted ? "text-hec-ink-soft" : "text-hec-ink")}>
            {row.title}
          </span>
          {row.badge}
        </span>
        {row.detail ? (
          <span className="mt-0.5 block break-words text-hec-small tabular-nums text-hec-ink-soft">{row.detail}</span>
        ) : null}
      </span>
      {/* The figure column: right-aligned digits, the same width on every row that has one. */}
      {row.figure !== undefined ? (
        <span className="min-w-[2.5rem] shrink-0 whitespace-nowrap pt-0.5 text-right text-hec-h3 font-semibold tabular-nums text-hec-brass">
          {row.figure}
        </span>
      ) : null}
      {row.action ? (
        <>
          <span className="hidden shrink-0 items-center gap-1 pt-0.5 text-hec-small font-medium text-hec-brass sm:inline-flex">
            {row.action}
            <ChevronRight aria-hidden className="h-4 w-4" />
          </span>
          <ChevronRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft sm:hidden" />
        </>
      ) : null}
    </>
  );
}

/** A group's number: the sum of its rows' counts, or none when any of them is unknown. */
function groupSum(rows: DecisionRow[]): number | null {
  let sum = 0;
  for (const r of rows) {
    if (r.count === null) return null;
    sum += r.count;
  }
  return sum;
}

export function AdminAlerts() {
  const d = useDecisions();

  if (d.loading) return <SkeletonRows rows={4} figure={false} label="Checking what needs a decision" />;

  const errorBlock = d.alertsFailed ? (
    <ErrorState
      title="The alerts could not be checked"
      body="This is not an all-clear: overdue balances, ungraded work and attendance were not read. Nothing was changed."
      onRetry={d.retry}
      retrying={d.retrying}
    />
  ) : null;

  const allClear = !d.alertsFailed && !d.pending && !d.unavailable && d.rows.length === 0;

  if (allClear) {
    return (
      <EmptyState
        compact
        title="Nothing needs a decision"
        body="No balances that may be overdue, no work ungraded for more than three days, no low attendance this month, every review queue is empty and Reports > Checks found no problems."
      />
    );
  }

  const groups = GROUPS.map((g) => ({ ...g, rows: d.rows.filter((r) => r.group === g.key) })).filter(
    (g) => g.rows.length > 0,
  );

  return (
    <div className="min-w-0 space-y-8">
      {errorBlock}
      {groups.map((g) => {
        const sum = groupSum(g.rows);
        return (
          <div key={g.key} className="min-w-0">
            <h3 className="flex items-baseline gap-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
              {g.title}
              {sum !== null ? <span className="tabular-nums text-hec-ink-faint">{sum}</span> : null}
            </h3>
            <ul className="mt-2 divide-y divide-hec-line border-t border-hec-line">
              {g.rows.map((r) => (
                <li key={r.id}>
                  {r.link ? (
                    <Link to={r.link} className={ROW_LINK}>
                      <RowBody row={r} />
                    </Link>
                  ) : (
                    <div className="flex min-h-hec-target min-w-0 items-start gap-3 py-3">
                      <RowBody row={r} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {d.pending && !d.alertsFailed ? (
        <p role="status" className="text-hec-small text-hec-ink-soft">Still reading some counts…</p>
      ) : null}
    </div>
  );
}
