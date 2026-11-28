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
import { createContext, useContext, useMemo, type ReactNode } from "react";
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
import { useCheckProblems } from "@/hooks/useCheckProblems";
import { EmptyState, ErrorState, FOCUS, Money, NAME, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { useHanoiDayKey } from "@/components/admin/home/useHanoiDay";
import { readAllPages } from "@/components/admin/home/readAllPages";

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
  /**
   * Overdue rows only, for the row's own layout: the figures the sum below
   * already worked out, carried as they are (no new arithmetic). `amount` is
   * the unpaid balance as computed today, `months` the number of past months
   * with any bill, `owing` the children whose own balance is above 0.
   */
  amount?: number;
  months?: number;
  owing?: string[];
}

/** "1 billed month", "3 billed months". */
const billedMonths = (n: number) => `${n} billed month${n === 1 ? "" : "s"}`;

/**
 * Overdue balances, ungraded work and low attendance. Shared with the home's header sentence.
 *
 * Round 5 (R4-ADMIN-HOME, rulings A2 and A3): "today" and "this month" are the Hanoi day the agenda uses
 * (`useHanoiDayKey`, passed in by useDecisions), and the day is in the query key, so the list moves to the new day at
 * Hanoi midnight with the agenda instead of staying on the device's yesterday. The past bills and the month's Present
 * marks are read in full, a page of 1000 at a time (readAllPages): same tables, columns and filters, ordered by id so
 * the pages join; a failed page fails the read.
 */
export function useAdminAlerts(day: string) {
  return useQuery({
    queryKey: ["admin-alerts", day],
    queryFn: async () => {
      // the instant, for "submitted more than 3 days ago" (a timestamp, not a calendar day)
      const now = dayjs();
      // the calendar: the Hanoi day ("YYYY-MM-DD") and its month
      const currentMonth = day.slice(0, 7);
      const results: Alert[] = [];

      // 1. Overdue payments: compute net balance across ALL historical invoices per student
      //    Then net within families so sibling overpayments offset debts.
      const [{ data: allInvoices, error: invErr }, { data: allFamilies, error: famErr }] = await Promise.all([
        readAllPages<any>((from, to) =>
          supabase
            .from("invoices")
            .select("student_id, month, total_amount, recorded_payment, students:student_id(full_name, family_id)")
            .lt("month", currentMonth)
            .order("id", { ascending: true })
            .range(from, to),
        ),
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
              amount: netDebt,
              months: info.months.size,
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
          amount: group.netBalance,
          months: allMonths.size,
          owing: owingStudents.map((s) => s.name),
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
      const monthStart = `${currentMonth}-01`;
      const { data: heldSessions, error: heldErr } = await supabase
        .from("sessions")
        .select("id, class_id")
        .gte("date", monthStart)
        .lte("date", day)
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
          // every Present mark of the month's held lessons, in pages (a busy month passes 1000)
          readAllPages<any>((from, to) =>
            supabase
              .from("attendance")
              .select("student_id, session_id, status")
              .in("session_id", sessionIds)
              .eq("status", "Present")
              .order("id", { ascending: true })
              .range(from, to),
          ),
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

      // Round 5 (R4 Minor): the balances are listed by the amount unpaid on the bills, largest first, not by how long the
      // account has been billed (that ranked account age as if it were lateness). A presentation order over values
      // already worked out; the other rows keep their order. Groups are shown apart, so the two lists never mix.
      const severityOrder = { high: 0, medium: 1, low: 2 };
      const overdue = results.filter((r) => r.type === "overdue").sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));
      const others = results
        .filter((r) => r.type !== "overdue")
        .sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

      return [...overdue, ...others];
    },
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Queues that wait for a person. Each count is read on its own, so one that
 * fails shows as "unavailable" and is never mistaken for zero.
 */
export function useAdminQueues(month: string) {
  // Round 5 (A2): the Hanoi month the agenda's day is in (passed in), in the key, so on the 1st "Bills needing
  // review" moves to the new month with the rest of the home.
  return useQuery({
    queryKey: ["admin-alerts-queues", month],
    queryFn: async () => {
      const db = supabase as any;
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
  /** A "may be overdue" balance (one family or child): the Money heading carries its caveat. */
  overdue?: boolean;
  /**
   * The figure column. Absent on a row that is about one thing. Text, because
   * the checks row prints it exactly as the menu's Reports badge does ("99+").
   */
  figure?: number | string;
  count: number | null;
  pending?: boolean;
  /** Quieter text: a count that could not be read, or a check still running. */
  muted?: boolean;
  link?: string;
  /** The verb beside the row: what following its link does. */
  action?: string;
  /** The detail in words, for the row's accessible name, when `detail` is not plain text. */
  spoken?: string;
}

/**
 * The row's one accessible name, a single sentence a screen reader hears at
 * once: "<what it is>, <count>, <detail>, <where it goes>", e.g. "Bills needing
 * review, 2, November 2026 bills, Review". The figure column stays as it is on
 * screen; only the name is composed.
 */
function rowName(r: DecisionRow): string {
  const parts: string[] = [];
  if (typeof r.title === "string") parts.push(r.title);
  if (r.figure !== undefined) parts.push(String(r.figure));
  const said = r.spoken ?? (typeof r.detail === "string" ? r.detail : undefined);
  if (said) parts.push(said.replace(/\.$/, ""));
  if (r.action) parts.push(r.action);
  return parts.join(", ");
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
 * Overdue is worked out in the browser (see useAdminAlerts): for each child,
 * every bill of a month BEFORE this one, its `total_amount` minus its
 * `recorded_payment`, added up, then netted across the children of one family
 * (so an overpayment on one bill, or by a sibling, IS counted against a debt).
 * What it leaves out: this month's bill, and any money that never reached a
 * bill's `recorded_payment` (for example a settlement from before Settle Bill
 * was removed, which stays in the ledger only). The family's own page reads the
 * bills' carry balances and may therefore show a different figure. Round 5
 * (R4 4(c), ruling A1): the caveat says exactly that, and that this page made
 * the estimate; the earlier "carried credit is not counted" named the wrong
 * cause. The row says "may be overdue" in the warn tone, never a verdict in
 * red, and sends the reader to the bills to check. The caveat is said ONCE,
 * beside the Money heading (OVERDUE_CAVEAT), not on every row.
 *
 * Each row: the family's or child's full name, the balance as computed today,
 * and how long the family has been billed ("billed for 3 months"), as plain
 * secondary text. That number is every past month with any bill: it measures
 * how long the account has existed, NOT how late the family is, so it carries
 * no emphasis and is never worded as lateness (R3 minor). Months unpaid need
 * the server read (status file, Needs backend).
 */
const OVERDUE_CAVEAT =
  "Estimated by this page from past months' bills minus the payments recorded on them, netted within each family; this month's bill and any money never recorded on a bill are left out, so the family's page may show a different balance.";

/** "billed for 1 month", "billed for 3 months": how long the bills go back, not lateness. */
const billedFor = (n: number) => `billed for ${n} month${n === 1 ? "" : "s"}`;

function overdueDetail(a: Alert): ReactNode {
  if (a.amount === undefined || a.months === undefined) return a.detail;
  return (
    <>
      <span className="block">
        <Money amount={a.amount} /> unpaid on the bills
        {a.owing && a.owing.length > 0 ? ", net for the family" : ""}
      </span>
      {/* Round 5 (R4 Minor): its own line with no separator, so no line ever starts (or ends) on a lone "·". */}
      <span className="block">
        <span className="sr-only">, </span>
        {billedFor(a.months)}
      </span>
      {a.owing && a.owing.length > 0 ? (
        <span className={cn(NAME, "block text-hec-ink-faint")}>{a.owing.join(", ")}</span>
      ) : null}
    </>
  );
}

/** The overdue row's badge and detail in words, for its accessible name (the same values the row shows). */
function overdueSpoken(a: Alert): string {
  if (a.amount === undefined || a.months === undefined) return `may be overdue, ${a.detail}`;
  const family = a.owing && a.owing.length > 0;
  return [
    "may be overdue",
    `${formatVND(a.amount)} unpaid on the bills${family ? ", net for the family" : ""}`,
    billedFor(a.months),
    family ? (a.owing as string[]).join(", ") : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function alertRow(a: Alert): DecisionRow {
  if (a.type === "overdue") {
    return {
      id: a.id,
      group: "money",
      icon: a.icon,
      iconClass: "text-hec-warn",
      title: a.title,
      detail: overdueDetail(a),
      overdue: true,
      spoken: overdueSpoken(a),
      badge: <StatusBadge tone="warn">May be overdue</StatusBadge>,
      // Round 5 (R4 Minor, one rule for a one-item row): every row about one thing shows "1", balances included,
      // as the single child's low-attendance row already does, so the figures a reader sees add up to the header.
      figure: a.count,
      count: a.count,
      link: a.link,
      action: a.link ? alertAction(a) : undefined,
    };
  }
  // Every Teaching row carries its number in the figure column, like the queues, including a
  // single child's low-attendance row (1): the header's total is then exactly the sum of the
  // figures a reader can see (R3 minor). Since round 5 the balances carry their 1 too.
  return {
    id: a.id,
    group: "teaching",
    icon: a.icon,
    iconClass: "text-hec-ink-soft",
    title: a.title,
    detail: a.detail,
    figure: a.count,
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
/** What the checks row needs from useCheckProblems (plain values, so the rows can be memoised on them). */
interface ChecksState {
  isLoading: boolean;
  total: number;
  /** How many notes (checks that could not give an answer). */
  notes: number;
}

/** The number exactly as the menu's Reports badge prints it (CheckBadge: "99+" above 99). */
const badgeFigure = (total: number): number | string => (total > 99 ? "99+" : total);

/*
 * The row says what the badge says, in every state. The badge is
 * `CheckBadge total={checks.total}` (Layout's Reports entry) and shows
 * whenever total > 0, INCLUDING while some checks are still running (total is
 * then the problems found so far). So:
 *   loading, total > 0   the same number, marked "so far" (and no header total yet)
 *   loading, total 0     no number (the badge shows nothing either)
 *   done, total > 0      the number
 *   done, total 0, notes a note, no number (the badge shows nothing)
 *   done, total 0        no row
 */
function checksRow(checks: ChecksState): DecisionRow | null {
  if (checks.isLoading && checks.total > 0) {
    return {
      id: "checks",
      group: "money",
      icon: ListChecks,
      iconClass: "text-hec-ink-soft",
      title: "Problems in Reports > Checks",
      detail: "Found so far; the other checks are still running, so this number may rise.",
      figure: badgeFigure(checks.total),
      count: null,
      pending: true,
      link: CHECKS_LINK,
      action: "Review",
    };
  }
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
        checks.notes > 0
          ? "Bills, changes and lessons waiting for a person. Some checks could not give an answer."
          : "Bills, changes and lessons waiting for a person",
      figure: badgeFigure(checks.total),
      count: checks.total,
      link: CHECKS_LINK,
      action: "Review",
    };
  }
  if (checks.notes > 0) {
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
  /**
   * How many of `total` are "may be overdue" balances (one family or child a
   * row, so no figure on the row). The header names them apart, so the figures
   * a reader can see add up to the rest.
   */
  balances: number;
  retry: () => void;
  retrying: boolean;
}

/** The decision list's rows and totals. Shared by the list and the home's header sentence. */
export function useDecisions(): Decisions {
  // the same Hanoi day as the agenda (round 5, A2): it changes at Hanoi midnight and nowhere else
  const day = useHanoiDayKey();
  const alerts = useAdminAlerts(day);
  const queues = useAdminQueues(day.slice(0, 7));
  const checks = useCheckProblems(true);

  const alertsFailed = alerts.isError;
  const alertsData = alerts.data;
  const queuesData = queues.data;
  const queuesFailed = queues.isError;
  const checksLoading = checks.isLoading;
  const checksTotal = checks.total;
  const checksNotes = checks.notes.length;

  // The rows are rebuilt only when what they are made of changes (not on every render of a reader).
  const rows = useMemo(() => {
    const out: DecisionRow[] = [];
    if (!alertsFailed) for (const a of alertsData ?? []) out.push(alertRow(a));
    if (queuesData) out.push(...queueRowsOf(queuesData));
    else if (queuesFailed) {
      out.push({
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
    const c = checksRow({ isLoading: checksLoading, total: checksTotal, notes: checksNotes });
    if (c) out.push(c);
    return out;
  }, [alertsFailed, alertsData, queuesData, queuesFailed, checksLoading, checksTotal, checksNotes]);

  const pending = alerts.isLoading || (!queuesData && !queuesFailed) || checksLoading;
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
    balances: rows.filter((r) => r.overdue).length,
    retry: () => {
      void alerts.refetch();
      void queues.refetch();
    },
    retrying: alerts.isFetching || queues.isFetching,
  };
}

/**
 * The home reads the decisions ONCE: the provider runs useDecisions and the
 * header sentence and the list read its answer. The provider's children are
 * made by the page, so when a count arrives only those two readers render
 * again, not the whole home.
 */
const DecisionsContext = createContext<Decisions | null>(null);

export function DecisionsProvider({ children }: { children: ReactNode }) {
  const d = useDecisions();
  return <DecisionsContext.Provider value={d}>{children}</DecisionsContext.Provider>;
}

/** The decisions from the nearest DecisionsProvider; null outside one. */
export function useDecisionsFromHome(): Decisions | null {
  return useContext(DecisionsContext);
}

const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "money", title: "Money" },
  { key: "admissions", title: "Admissions" },
  { key: "teaching", title: "Teaching" },
  { key: "front-desk", title: "Front desk" },
];

/**
 * The quiet caption that heads a group of rows ("MONEY 9", and Today's
 * "LESSONS 2" in TodayAgenda): small capitals in soft ink, its number fainter.
 * One class, so both columns of the home start on the same rule.
 */
export const GROUP_CAPTION =
  "flex items-baseline gap-2 text-hec-caption font-semibold uppercase tracking-wider text-hec-ink-soft";

/*
 * Every row is the same four-column grid, in every group, so the icons, the
 * words, the figures and the actions stand in columns down the whole list:
 *   icon 20 px | what it is (wraps, never cut) | figure, right-aligned in a
 *   fixed tabular column | where to act (a fixed column from sm, a chevron on a phone).
 * A row without a figure or an action keeps the empty cell. Cells sit on the
 * title's first baseline; the icon is centred on that first line.
 */
const ROW_GRID =
  "grid min-h-hec-target min-w-0 grid-cols-[1.25rem_minmax(0,1fr)_2.75rem_1rem] items-baseline gap-x-3 py-3 sm:grid-cols-[1.25rem_minmax(0,1fr)_3rem_8.5rem]";

const ROW_LINK = cn(
  ROW_GRID,
  "-mx-2 rounded-hec-md px-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 active:bg-hec-sunken",
  FOCUS,
);

function RowBody({ row }: { row: DecisionRow }) {
  const Icon = row.icon;
  return (
    <>
      <Icon aria-hidden className={cn("mt-0.5 h-5 w-5 self-start", row.iconClass)} />
      <span className="min-w-0">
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
      {/* The figure column: right-aligned tabular digits in a fixed width, empty on a row about one thing. */}
      <span className="whitespace-nowrap text-right text-hec-h3 font-semibold tabular-nums text-hec-brass">
        {row.figure !== undefined ? row.figure : null}
      </span>
      {/* The action column: the verb from sm, a chevron alone on a phone; right-aligned in a fixed width. */}
      <span className="flex justify-end">
        {row.action ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-hec-small font-medium text-hec-brass">
            <span className="hidden sm:inline">{row.action}</span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-hec-ink-soft sm:text-current" />
          </span>
        ) : null}
      </span>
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

/** The decision list. Inside the home it reads the page's one DecisionsProvider; anywhere else it reads its own. */
export function AdminAlerts() {
  const fromHome = useDecisionsFromHome();
  return fromHome ? <DecisionList d={fromHome} /> : <AdminAlertsOnItsOwn />;
}

function AdminAlertsOnItsOwn() {
  const d = useDecisions();
  return <DecisionList d={d} />;
}

function DecisionList({ d }: { d: Decisions }) {
  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({ ...g, rows: d.rows.filter((r) => r.group === g.key) })).filter((g) => g.rows.length > 0),
    [d.rows],
  );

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

  return (
    <div className="min-w-0 space-y-8">
      {errorBlock}
      {groups.map((g) => {
        const sum = groupSum(g.rows);
        // The overdue caveat, said once for the group, on the heading's line (it wraps under it when narrow).
        const caveat = g.rows.some((r) => r.overdue) ? OVERDUE_CAVEAT : null;
        return (
          <div key={g.key} className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h3 className={GROUP_CAPTION}>
                {g.title}
                {sum !== null ? <span className="tabular-nums text-hec-ink-faint">{sum}</span> : null}
              </h3>
              {caveat ? <p className="min-w-0 text-hec-caption text-hec-ink-faint">{caveat}</p> : null}
            </div>
            <ul className="mt-2 divide-y divide-hec-line border-y border-hec-line">
              {g.rows.map((r) => (
                <li key={r.id}>
                  {r.link ? (
                    <Link to={r.link} aria-label={rowName(r)} className={ROW_LINK}>
                      <RowBody row={r} />
                    </Link>
                  ) : (
                    <div className={ROW_GRID}>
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
