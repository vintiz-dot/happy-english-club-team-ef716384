/**
 * Admin home > Needs a decision.
 *
 * The reads and the arithmetic below are unchanged (overdue balances are
 * still worked out here from every past bill: see the status file, "Needs
 * backend / lead"). Only the presentation changed: the rows are grouped by
 * kind (Money, Admissions, Teaching, Front desk), each with an icon, what it
 * is, the figure exactly as before and where to act. Overdue money is the one
 * danger tone; review queues are neutral with a brass count. A failed read is
 * never an all-clear, and a count that could not be read says "unavailable".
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
  MessageSquare,
  Scale,
  UserPlus,
  UserX,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { formatVND } from "@/lib/money";
import { EmptyState, ErrorState, FOCUS, NAME, SkeletonRows, StatusBadge } from "@/components/aurelia";

interface Alert {
  id: string;
  type: "overdue" | "ungraded" | "attendance";
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  icon: typeof AlertTriangle;
  link?: string;
}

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
              title: `${info.name} — overdue payment`,
              detail: `${formatVND(netDebt)} across ${info.months.size} month(s)`,
              icon: DollarSign,
              link: `/students/${sid}`,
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
          ? `${owingStudents.map((s) => s.name).join(", ")} — net ${formatVND(group.netBalance)}`
          : `${formatVND(group.netBalance)} across ${allMonths.size} month(s)`;
        results.push({
          id: `overdue-family-${familyId}`,
          type: "overdue",
          severity: allMonths.size >= 2 ? "high" : "medium",
          title: `${familyName} — overdue payment`,
          detail,
          icon: DollarSign,
          link: `/families/${familyId}`,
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
          title: `${ungradedCount} ungraded submission${ungradedCount > 1 ? "s" : ""}`,
          detail: `Submitted more than 3 days ago and waiting for review`,
          icon: BookOpen,
          link: "/admin?tab=assignments",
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
                detail: `Below 50% attendance rate this month`,
                icon: UserX,
                link: `/students/${student.id}`,
              });
            }
          } else {
            const names = lowAttendance.slice(0, 3).map((s) => s.name);
            results.push({
              id: "low-attendance",
              type: "attendance",
              severity: "high",
              title: `${lowAttendance.length} students with low attendance`,
              detail: names.join(", ") + ` and ${lowAttendance.length - 3} more`,
              icon: UserX,
              link: "/students",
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

interface QueueRow {
  id: string;
  group: GroupKey;
  label: string;
  detail?: string;
  count: number | null;
  icon: typeof AlertTriangle;
  link: string;
}

/** The four review queues. Link targets are exactly the ones the home had. */
function queueRowsOf(queues: QueueData | undefined): QueueRow[] {
  if (!queues) return [];
  return [
    { id: "q-review", group: "money", label: "Bills needing review", detail: `${dayjs(queues.month + "-01").format("MMMM")} bills`, count: queues.review, icon: ClipboardCheck, link: `/admin/tuition-review?month=${queues.month}` },
    { id: "q-recon", group: "money", label: "Open audit items", detail: "Finance > Audit", count: queues.recon, icon: Scale, link: "/admin?tab=finance&sub=audit" },
    { id: "q-enrol", group: "admissions", label: "Pending enrolment requests", count: queues.enrol, icon: UserPlus, link: "/admin/enrollment-requests" },
    { id: "q-feedback", group: "front-desk", label: "Unread reception feedback", detail: "Reception TV", count: queues.feedback, icon: MessageSquare, link: "/admin?tab=reception" },
  ];
}

/**
 * How many rows need a decision, as the list below shows them: one per alert
 * and one per queue with something in it. null while unknown (loading or failed).
 */
export function decisionCount(
  alerts: Alert[] | undefined,
  alertsFailed: boolean,
  queues: QueueData | undefined,
): number | null {
  if (alertsFailed || !alerts || !queues) return null;
  const open = queueRowsOf(queues).filter((r) => r.count !== null && r.count > 0).length;
  return alerts.length + open;
}

const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "money", title: "Money" },
  { key: "admissions", title: "Admissions" },
  { key: "teaching", title: "Teaching" },
  { key: "front-desk", title: "Front desk" },
];

const groupOfAlert = (a: Alert): GroupKey => (a.type === "overdue" ? "money" : "teaching");

/** The verb on a row: what following its link does. */
function alertAction(a: Alert): string {
  if (!a.link) return "";
  if (a.link.startsWith("/families/")) return "Open the family";
  if (a.link.startsWith("/students/")) return "Open the student";
  if (a.link === "/students") return "Open students";
  if (a.link.startsWith("/admin?tab=assignments")) return "Open assignments";
  return "Open";
}

const ROW_LINK = cn(
  "-mx-2 flex min-h-hec-target min-w-0 items-start gap-3 rounded-hec-md px-2 py-3 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60",
  FOCUS,
);

function RowBody({
  icon: Icon,
  iconClass,
  title,
  detail,
  figure,
  badge,
  action,
}: {
  icon: typeof AlertTriangle;
  iconClass: string;
  title: ReactNode;
  detail?: ReactNode;
  figure?: ReactNode;
  badge?: ReactNode;
  action?: string;
}) {
  return (
    <>
      <Icon aria-hidden className={cn("mt-0.5 h-5 w-5 shrink-0", iconClass)} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{title}</span>
          {badge}
        </span>
        {detail ? (
          <span className="mt-0.5 block break-words text-hec-small tabular-nums text-hec-ink-soft">{detail}</span>
        ) : null}
      </span>
      {figure ? <span className="shrink-0 whitespace-nowrap pt-0.5 text-hec-h3 font-semibold tabular-nums">{figure}</span> : null}
      {action ? (
        <>
          <span className="hidden shrink-0 items-center gap-1 pt-0.5 text-hec-small font-medium text-hec-brass sm:inline-flex">
            {action}
            <ChevronRight aria-hidden className="h-4 w-4" />
          </span>
          <ChevronRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft sm:hidden" />
        </>
      ) : null}
    </>
  );
}

export function AdminAlerts() {
  const { data: alerts, isLoading, isError, isFetching, refetch } = useAdminAlerts();
  const { data: queues, refetch: refetchQueues } = useAdminQueues();

  if (isLoading) return <SkeletonRows rows={4} figure={false} label="Checking what needs a decision" />;

  const queueRows = queueRowsOf(queues);
  const queueOpen = queueRows.filter((r) => r.count !== null && r.count > 0);
  const queueUnavailable = queueRows.filter((r) => r.count === null);
  const queuesLoading = !queues;
  const shownAlerts = isError ? [] : alerts ?? [];

  const errorBlock = isError ? (
    <ErrorState
      title="The alerts could not be checked"
      body="This is not an all-clear: overdue balances, ungraded work and attendance were not read. Nothing was changed."
      onRetry={() => { void refetch(); void refetchQueues(); }}
      retrying={isFetching}
    />
  ) : null;

  const allClear =
    !isError && shownAlerts.length === 0 && !queuesLoading && queueOpen.length === 0 && queueUnavailable.length === 0;

  if (allClear) {
    return (
      <EmptyState
        compact
        title="Nothing needs a decision"
        body="No overdue balances, no work ungraded for more than three days, no low attendance this month, and every review queue is empty."
      />
    );
  }

  const groups = GROUPS.map((g) => {
    const items: ReactNode[] = [];
    for (const a of shownAlerts) {
      if (groupOfAlert(a) !== g.key) continue;
      const overdue = a.type === "overdue";
      const body = (
        <RowBody
          icon={a.icon}
          iconClass={overdue ? "text-hec-danger" : "text-hec-ink-soft"}
          title={a.title}
          detail={a.detail}
          badge={overdue ? <StatusBadge tone="danger">Overdue</StatusBadge> : undefined}
          action={a.link ? alertAction(a) : undefined}
        />
      );
      items.push(
        <li key={a.id}>
          {a.link ? (
            <Link to={a.link} className={ROW_LINK}>{body}</Link>
          ) : (
            <div className="flex min-w-0 items-start gap-3 py-3">{body}</div>
          )}
        </li>,
      );
    }
    for (const r of queueOpen) {
      if (r.group !== g.key) continue;
      items.push(
        <li key={r.id}>
          <Link to={r.link} className={ROW_LINK}>
            <RowBody
              icon={r.icon}
              iconClass="text-hec-ink-soft"
              title={r.label}
              detail={r.detail}
              figure={<span className="text-hec-brass">{r.count}</span>}
              action="Review"
            />
          </Link>
        </li>,
      );
    }
    for (const r of queueUnavailable) {
      if (r.group !== g.key) continue;
      items.push(
        <li key={r.id} className="flex min-h-hec-target min-w-0 items-start gap-3 py-3">
          <RowBody
            icon={r.icon}
            iconClass="text-hec-ink-faint"
            title={<span className="text-hec-ink-soft">{r.label}</span>}
            detail="Count unavailable: this queue could not be read."
          />
        </li>,
      );
    }
    return { ...g, items };
  }).filter((g) => g.items.length > 0);

  return (
    <div className="min-w-0 space-y-8">
      {errorBlock}
      {groups.map((g) => (
        <div key={g.key} className="min-w-0">
          <h3 className="flex items-baseline gap-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
            {g.title}
            <span className="tabular-nums text-hec-ink-faint">{g.items.length}</span>
          </h3>
          <ul className="mt-2 divide-y divide-hec-line border-t border-hec-line">{g.items}</ul>
        </div>
      ))}
      {queuesLoading && (
        <p role="status" className="text-hec-small text-hec-ink-soft">Checking the review queues…</p>
      )}
    </div>
  );
}
