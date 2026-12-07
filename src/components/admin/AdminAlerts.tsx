/**
 * Admin home > Needs a decision.
 *
 * The rows are grouped by kind (Money, Admissions, Teaching, Front desk), each with an icon, what it is, its figure
 * and where to act. Counts are ITEMS: a row about one family or child is 1, a queue is its count; a group's number
 * is the sum of its rows and is left out when any of them is unknown. A failed read is never an all-clear, and a
 * count that could not be read says "unavailable".
 *
 * C1 AUTH-HOME (KNOWN_ISSUES A15, the owner's server read of 29 Nov 2026): the balances are the SERVER's answer,
 * `public.admin_balances_to_check()` (migration 20261130110000), read as the signed-in admin through
 * `readBalancesToCheck` (src/lib/adminBalances.ts). It replaced this file downloading every past bill and every
 * family and netting them in the browser, which ignored the carried balances (a family in credit could read as
 * overdue) and had to hedge every row as an estimate. Each amount is shown exactly as returned, through `Money`, in the
 * server's order (largest first); nothing here adds, nets or rounds it. Loading is the list's skeleton, a failed
 * read an ErrorState with Retry (never "no balances"), an empty answer says "No balances to check", and the period
 * and the rule are said in words beside the Money group.
 *
 * Every row about one record opens THAT record: a family's page, a child's profile on its Tuition tab (balances)
 * or its Attendance tab (low attendance). The home's "Start here" row is chosen here too (`lead`, from
 * home/leadChoice.ts) and rendered by home/LeadException.tsx; the list leaves it out when it is shown above.
 *
 * C2 ADM (R5): a balance says only what the server reliably returns, the amount, the period, who owes it and what
 * the amount means (H1: no "unpaid since", the function counts months that closed unpaid, not months still unpaid);
 * the balances and the review queues are read again whenever the home opens and when its window is focused, and say
 * when they were read ("As read at 10:42", H3), so coming back from recording a payment never shows the old answer
 * as current; a row about one record shows no figure (the "1" read as a month count).
 */
import { createContext, useContext, useId, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { Disclosure } from "@/components/fx/Disclosure";
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  ListChecks,
  MessageSquare,
  Scale,
  UserPlus,
  UserX,
  Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { formatVND } from "@/lib/money";
import { useCheckProblems } from "@/hooks/useCheckProblems";
import { EmptyState, ErrorState, FOCUS, Money, NAME, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { useHanoiDayKey } from "@/components/admin/home/useHanoiDay";
import { readAllPages } from "@/components/admin/home/readAllPages";
import { chooseLead, type Lead, type LeadSlot, type LeadSlotStatus } from "@/components/admin/home/leadChoice";
import {
  OWED_BEFORE,
  balanceAction,
  balanceSentence,
  balancesDefinition,
  balancesDefinitionShort,
  monthName,
  owingWords,
  readBalancesToCheck,
  type BalanceToCheck,
  type BalancesToCheck,
} from "@/lib/adminBalances";
import { returnState } from "@/components/admin/class/returnPath";
import { OwingNames } from "@/components/admin/OwingNames";

interface Alert {
  id: string;
  type: "ungraded" | "attendance";
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  icon: typeof AlertTriangle;
  link?: string;
  /**
   * How many things this one row stands for (a row about one child is 1; the
   * ungraded row is its submission count). Presentation only: it feeds the
   * row's figure, the group's sum and the header's total.
   */
  count: number;
}

/**
 * How fresh the home's money and queue answers are kept (C2 H3). The admin is sent from "Start here" to record a
 * payment and comes back: a five-minute cache showed the family still owing. Now every mount of a reader asks
 * again (`refetchOnMount: "always"`; the cached answer stays on screen, marked "Checking again…", meanwhile), and a
 * focused window asks again once the answer is half a minute old (the app turns focus refetching off by default).
 * One STABLE rpc and four head counts: cheap.
 */
export const FRESH_ON_RETURN = {
  staleTime: 30 * 1000,
  refetchOnMount: "always" as const,
  refetchOnWindowFocus: true,
};

/**
 * The balances to check, from the server (see the file's header). Keyed on the Hanoi day like the rest of the home,
 * so it is read again at Hanoi midnight (the function counts "before this month" on the same clock). The family
 * page reads the same key (C2 H2), so a family's balance there is the home's answer, read again on arrival.
 */
export function useBalancesToCheck(day: string, { everyMount = true }: { everyMount?: boolean } = {}) {
  return useQuery<BalancesToCheck>({
    queryKey: ["admin-balances-to-check", day],
    // The one rpc, through the narrow wrapper (types.ts does not list the function yet: "Needs the lead").
    // `(supabase.rpc as any)(fn)` is still a method call on the client, so `this` is kept.
    queryFn: () => readBalancesToCheck((fn) => (supabase.rpc as any)(fn)),
    ...FRESH_ON_RETURN,
    // A page that only looks one family up (FamilyDetail) asks again only once the answer is half a minute old,
    // so working through many families does not read the whole school's balances on every page.
    ...(everyMount ? {} : { refetchOnMount: true as const }),
  });
}

/** "10:42": when an answer was read, on the school's clock (Hanoi), 24 hours. Null before the first answer. */
export function readAtTime(updatedAt: number | null | undefined): string | null {
  if (!updatedAt) return null;
  const t = dayjs(updatedAt);
  return t.isValid() ? t.tz().format("HH:mm") : null;
}

/**
 * "As read at 10:42", or "As read at 10:42. Checking again…" while a fresh read runs over the shown answer. Quiet
 * caption text; the "checking" part is announced politely once. `announce={false}` keeps the words and drops the live
 * region, for a second time line on a screen that already announces (C3, R6 Minor: Start here and the Money list
 * both said "Checking again…" aloud on every arrival).
 */
export function ReadAt({
  at,
  refreshing,
  className,
  announce = true,
}: {
  at: number | null | undefined;
  refreshing?: boolean;
  className?: string;
  announce?: boolean;
}) {
  const time = readAtTime(at);
  if (!time) return null;
  const checking = refreshing ? <span className="whitespace-nowrap">. Checking again…</span> : null;
  return (
    <p className={cn("text-hec-caption tabular-nums text-hec-ink-soft", className)}>
      <span className="whitespace-nowrap">As read at {time}</span>
      {announce ? (
        <span role="status" aria-live="polite">
          {checking}
        </span>
      ) : (
        checking
      )}
    </p>
  );
}

/**
 * Ungraded work and low attendance. Shared with the home's header sentence.
 *
 * "Today" and "this month" are the Hanoi day the agenda uses (`useHanoiDayKey`, passed in by useDecisions), and the
 * day is in the query key, so the list moves to the new day at Hanoi midnight with the agenda. The month's Present
 * marks are read in full, a page of 1000 at a time (readAllPages); a failed page fails the read.
 *
 * C1: the overdue estimate that used to open this read (every past bill and every family) is gone: the balances
 * are the server's (`useBalancesToCheck`).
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

      // 1. Ungraded homework submissions (older than 3 days)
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

      // 2. Students with low attendance this month (< 50% of held sessions)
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
              // C1: the row names the child (its full name is the title) and opens that child's attendance, the
              // record the reason is about, not just the profile.
              results.push({
                id: `low-att-${student.id}`,
                type: "attendance",
                severity: "medium",
                title: student.name,
                detail: "Low attendance: present at fewer than half of this month's held lessons",
                icon: UserX,
                link: `/students/${encodeURIComponent(student.id)}?tab=attendance`,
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
      return results.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
    },
    // C2 H3: a mark or a grade made elsewhere shows when the admin comes back; this read pages the month's marks, so
    // it waits two minutes before a focus or a return asks again.
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Queues that wait for a person. Each count is read on its own, so one that
 * fails shows as "unavailable" and is never mistaken for zero.
 */
export function useAdminQueues(month: string) {
  // The Hanoi month the agenda's day is in (passed in), in the key, so on the 1st "Bills needing review" moves to
  // the new month with the rest of the home.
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
      const [review, recon, feedback, enrol, web] = await Promise.all([
        count(supabase.from("invoices").select("id", head).eq("month", month).eq("confirmation_status", "needs_review")),
        count(db.from("tuition_reconciliation_items").select("id", head).eq("status", "open")),
        count(db.from("reception_feedback").select("id", head).is("approved_at", null)),
        count(supabase.from("enrollment_requests").select("id", head).eq("status", "pending")),
        // hanoienglish.com's camp and enquiry forms (20261207180000); before that migration this is "unavailable".
        count(db.from("website_signups").select("id", head).eq("status", "new")),
      ]);
      return { month, review, recon, feedback, enrol, web };
    },
    // C2 H3: a request just approved, or a bill just reviewed, leaves the queue when the admin comes back.
    ...FRESH_ON_RETURN,
  });
}

type QueueData = { month: string; review: number | null; recon: number | null; feedback: number | null; enrol: number | null; web?: number | null };
export type GroupKey = "money" | "admissions" | "teaching" | "front-desk";

/** Where the Reports badge in the menu opens when it has problems (Layout's Reports entry): the same page. */
const CHECKS_LINK = "/admin?tab=reports&view=checks";

/**
 * One row of the decision list, whatever it came from (a balance, a review
 * queue, Reports > Checks, an alert).
 *
 * `count` is how many things the row stands for: 1 for a row about one family,
 * the queue's count for a queue. null when it is not known: `pending` says it
 * is still being read, otherwise it could not be read.
 */
export interface DecisionRow {
  id: string;
  group: GroupKey;
  icon: typeof AlertTriangle;
  iconClass: string;
  title: ReactNode;
  detail?: ReactNode;
  badge?: ReactNode;
  /**
   * A badge only the "Start here" block shows (a balance's "Balance to check"): every row of the Money list is one,
   * so the list does not repeat it on each row (R5 Minor).
   */
  leadBadge?: ReactNode;
  /** A balance to check (one family or child, from the server). The Money group then says what a balance is. */
  balance?: boolean;
  /**
   * The row is about ONE record (a family, a child): no figure is shown for it, in the list or in "Start here" (a "1"
   * beside a balance read as a month count, R5 Minor). It still counts 1 in its group's number and the header's total.
   */
  single?: boolean;
  /**
   * A line that informs and asks nothing ("No balances to check"): no figure, not counted in a group's number, never
   * the lead, and it does not stop the list from being an all-clear.
   */
  info?: boolean;
  /**
   * The figure column. Absent on an informing line. Text, because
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
  /** The whole accessible name, when the row composes its own (a balance: `balanceSentence`). */
  label?: string;
}

/**
 * The row's one accessible name, a single sentence a screen reader hears at
 * once: "<what it is>, <count>, <detail>, <where it goes>", e.g. "Bills needing
 * review, 2, November 2026 bills, Review". The figure column stays as it is on
 * screen; only the name is composed.
 */
export function rowName(r: DecisionRow): string {
  if (r.label) return r.label;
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
    { id: "q-web", group: "admissions", title: "New website sign-ups", detail: "Summer camp and enquiries", count: queues.web ?? null, icon: UserPlus, link: "/admin/website-signups" },
    { id: "q-feedback", group: "front-desk", title: "Unread reception feedback", detail: "Reception TV", count: queues.feedback, icon: MessageSquare, link: "/admin?tab=reception" },
  ];
  const rows: DecisionRow[] = [];
  for (const d of defs) {
    // The website sign-ups table arrives with a migration the owner pastes; until then its count is not a failure.
    if (d.id === "q-web" && d.count === null) continue;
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
  if (a.link.includes("?tab=attendance")) return "Open attendance";
  if (a.link.startsWith("/students/")) return "Open the student";
  if (a.link === "/students") return "Open students";
  if (a.link.startsWith("/admin?tab=assignments")) return "Review";
  return "Open";
}

/** Every Teaching row carries its number in the figure column, like the queues; a row about one child shows none. */
function alertRow(a: Alert): DecisionRow {
  const single = a.type === "attendance" && a.count === 1;
  return {
    id: a.id,
    group: "teaching",
    icon: a.icon,
    iconClass: "text-hec-ink-soft",
    title: a.title,
    detail: a.detail,
    single,
    figure: single ? undefined : a.count,
    count: a.count,
    link: a.link,
    action: a.link ? alertAction(a) : undefined,
  };
}

/**
 * One balance's lines, the server's values as given: the amount (Money, never animated), the period it covers, and
 * for a family who owes it ("Owing: ..."). Nothing about how long (C2 H1). Names are never cut; the month and ", for
 * the family" never break, so no word is left alone on a line.
 */
export function BalanceDetail({ b, thisMonth }: { b: BalanceToCheck; thisMonth: string }) {
  const month = monthName(thisMonth);
  const owing = owingWords(b);
  return (
    <>
      <span className="block text-pretty">
        <Money amount={b.amount} /> {month ? <>{OWED_BEFORE} <span className="whitespace-nowrap">{month}</span></> : "owed from past months' bills"}
        {b.kind === "family" ? <span className="whitespace-nowrap">, for the family</span> : null}
      </span>
      {/* C4 (R7-ADMIN Minor): each child's name kept whole ("Nguyễn Hoàng / Phương Thảo Nguyên" split a name). The
          words are owingWords' ("Owing: " and the server's list), one name to a block. */}
      {owing && b.owingChildren ? (
        <span className="block text-balance text-hec-ink-soft">
          <OwingNames names={b.owingChildren} />
        </span>
      ) : null}
    </>
  );
}

/** A balance as a decision row: the record's full name, the reason in words, the exact record it opens. */
function balanceRow(b: BalanceToCheck, thisMonth: string): DecisionRow {
  return {
    id: `balance-${b.key}`,
    group: "money",
    icon: Wallet,
    iconClass: "text-hec-warn",
    title: b.name,
    // Only on "Start here": every row of the Money list is a balance to check. Not "Unpaid": the amount is what the
    // latest past bill closed with, and a payment recorded on this month's bill is not counted (C2 H1).
    leadBadge: <StatusBadge tone="warn">Balance to check</StatusBadge>,
    detail: <BalanceDetail b={b} thisMonth={thisMonth} />,
    balance: true,
    // About one record: no figure (C2, R5 Minor); it counts 1 in the group's number and the header's total.
    single: true,
    count: 1,
    link: b.link,
    action: balanceAction(b.kind),
    label: balanceSentence(b, formatVND(b.amount), thisMonth),
  };
}

/** The balances part of the list, in every state of the server's answer that is not loading or failed. */
function balanceRowsOf(data: BalancesToCheck, thisMonth: string): DecisionRow[] {
  const rows = data.rows.map((b) => balanceRow(b, thisMonth));
  if (data.mayBeCut) {
    rows.push({
      id: "balance-cut",
      group: "money",
      icon: Wallet,
      iconClass: "text-hec-ink-faint",
      title: "Not every balance may be listed",
      detail: "The answer reached the most rows the server sends at once, so the list may stop short. Finance shows every bill.",
      count: null,
      muted: true,
      link: "/admin?tab=finance",
      action: "Open Finance",
    });
  }
  if (data.unreadable > 0) {
    const n = data.unreadable;
    rows.push({
      id: "balance-unreadable",
      group: "money",
      icon: Wallet,
      iconClass: "text-hec-ink-faint",
      title: `${n} ${n === 1 ? "balance" : "balances"} could not be shown`,
      detail: "The answer gave a row with no name, no record or no amount, so it is not listed as a figure.",
      count: null,
      muted: true,
    });
  }
  if (data.rows.length === 0 && !data.mayBeCut && data.unreadable === 0) {
    const month = monthName(thisMonth);
    rows.push({
      id: "balance-none",
      group: "money",
      icon: CircleCheck,
      iconClass: "text-hec-leaf",
      title: "No balances to check",
      detail: `No family, and no child without a family, owes money from bills before ${month ?? "this month"}.`,
      count: 0,
      info: true,
    });
  }
  return rows;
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

/** May this row be the home's "Start here"? Verified, about something, and it opens a record. */
const canLead = (r: DecisionRow): boolean =>
  !!r.link && !r.muted && !r.pending && !r.info && r.count !== null && r.count > 0;

export interface Decisions {
  /** The first reads (balances, alerts) are under way: nothing is listed yet. */
  loading: boolean;
  /** Ungraded work and attendance could not be read: never an all-clear, never a total. */
  alertsFailed: boolean;
  /** The balances to check could not be read: never "no balances", never a total. */
  balancesFailed: boolean;
  rows: DecisionRow[];
  /** Something is still being read (the review queues or the checks). */
  pending: boolean;
  /** At least one count could not be read. */
  unavailable: boolean;
  /** The number of ITEMS (the sum of the rows' counts); null whenever any of it is unknown. */
  total: number | null;
  /** How many of `total` are balances to check (one family or child a row). The header names them apart. */
  balances: number;
  /** The home's "Start here" row (home/leadChoice.ts). */
  lead: Lead<DecisionRow>;
  /** The Hanoi month ("YYYY-MM") the balances are counted before. */
  thisMonth: string;
  /**
   * When each answer on screen was read (react-query's `dataUpdatedAt`, 0 before the first), and whether a fresh read
   * is running over it (C2 H3: "As read at 10:42. Checking again…").
   */
  readAt: Record<"balances" | "queues" | "alerts", { at: number; refreshing: boolean }>;
  retry: () => void;
  retrying: boolean;
  retryBalances: () => void;
  retryingBalances: boolean;
  retryAlerts: () => void;
  retryingAlerts: boolean;
}

/** The decision list's rows and totals. Shared by the list and the home's header sentence. */
export function useDecisions(): Decisions {
  // the same Hanoi day as the agenda: it changes at Hanoi midnight and nowhere else
  const day = useHanoiDayKey();
  const thisMonth = day.slice(0, 7);
  const balances = useBalancesToCheck(day);
  const alerts = useAdminAlerts(day);
  const queues = useAdminQueues(thisMonth);
  const checks = useCheckProblems(true);

  const balancesFailed = balances.isError;
  const balancesData = balances.data;
  const alertsFailed = alerts.isError;
  const alertsData = alerts.data;
  const queuesData = queues.data;
  const queuesFailed = queues.isError;
  const checksLoading = checks.isLoading;
  const checksTotal = checks.total;
  const checksNotes = checks.notes.length;
  const balancesLoading = balances.isLoading;
  const alertsLoading = alerts.isLoading;

  // The rows are rebuilt only when what they are made of changes (not on every render of a reader). Their order is
  // the order of importance inside each group: balances, Reports > Checks, then the review queues.
  const { rows, lead } = useMemo(() => {
    const balanceRows = !balancesFailed && balancesData ? balanceRowsOf(balancesData, thisMonth) : [];
    const checksR = checksRow({ isLoading: checksLoading, total: checksTotal, notes: checksNotes });
    const queueRows = queuesData ? queueRowsOf(queuesData) : [];
    const alertRows = !alertsFailed ? (alertsData ?? []).map(alertRow) : [];

    const out: DecisionRow[] = [...balanceRows];
    if (checksR) out.push(checksR);
    if (queuesData) out.push(...queueRows);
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
    out.push(...alertRows);

    // "Start here": the reads in the order of importance; a read still running above the first candidate holds it.
    const queueStatus = (count: number | null | undefined): LeadSlotStatus =>
      queuesData ? (count === null ? "failed" : "ready") : queuesFailed ? "failed" : "pending";
    const queueSlot = (name: string, id: string, count: number | null | undefined): LeadSlot<DecisionRow> => ({
      name,
      status: queueStatus(count),
      rows: queueRows.filter((r) => r.id === id),
    });
    const slots: LeadSlot<DecisionRow>[] = [
      {
        name: "the balances to check",
        status: balancesLoading ? "pending" : balancesFailed ? "failed" : "ready",
        rows: balanceRows,
      },
      {
        name: "Reports > Checks",
        status: checksLoading ? "pending" : checksTotal === 0 && checksNotes > 0 ? "failed" : "ready",
        rows: checksR ? [checksR] : [],
      },
      queueSlot("the bills needing review", "q-review", queuesData?.review),
      queueSlot("the open audit items", "q-recon", queuesData?.recon),
      queueSlot("the enrolment requests", "q-enrol", queuesData?.enrol),
      {
        name: "the ungraded work and attendance",
        status: alertsLoading ? "pending" : alertsFailed ? "failed" : "ready",
        rows: alertRows,
      },
      queueSlot("the reception feedback", "q-feedback", queuesData?.feedback),
    ];
    return { rows: out, lead: chooseLead(slots, canLead) };
  }, [
    balancesFailed, balancesData, balancesLoading, thisMonth,
    alertsFailed, alertsData, alertsLoading,
    queuesData, queuesFailed,
    checksLoading, checksTotal, checksNotes,
  ]);

  const pending = balancesLoading || alertsLoading || (!queuesData && !queuesFailed) || checksLoading;
  const unavailable = rows.some((r) => r.count === null && !r.pending);
  const total =
    alertsFailed || balancesFailed || pending || unavailable
      ? null
      : rows.reduce((sum, r) => sum + (r.info ? 0 : r.count ?? 0), 0);

  return {
    loading: balancesLoading || alertsLoading,
    alertsFailed,
    balancesFailed,
    rows,
    pending,
    unavailable,
    total,
    balances: rows.filter((r) => r.balance).length,
    lead,
    thisMonth,
    readAt: {
      balances: { at: balances.dataUpdatedAt, refreshing: balances.isFetching && balances.data !== undefined },
      queues: { at: queues.dataUpdatedAt, refreshing: queues.isFetching && queues.data !== undefined },
      alerts: { at: alerts.dataUpdatedAt, refreshing: alerts.isFetching && alerts.data !== undefined },
    },
    retry: () => {
      void balances.refetch();
      void alerts.refetch();
      void queues.refetch();
    },
    retrying: balances.isFetching || alerts.isFetching || queues.isFetching,
    retryBalances: () => {
      void balances.refetch();
    },
    retryingBalances: balances.isFetching,
    retryAlerts: () => {
      void alerts.refetch();
    },
    retryingAlerts: alerts.isFetching,
  };
}

/**
 * The home reads the decisions ONCE: the provider runs useDecisions and the
 * header sentence, the "Start here" block and the list read its answer. The
 * provider's children are made by the page, so when a count arrives only those
 * readers render again, not the whole home.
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

/** Which read a row's figures came from, for its "As read at" line (Reports > Checks keeps its own page's time). */
export function readAtOfRow(d: Decisions, row: DecisionRow): { at: number; refreshing: boolean } | null {
  if (row.balance || row.id.startsWith("balance-")) return d.readAt.balances;
  if (row.id.startsWith("q-")) return d.readAt.queues;
  if (row.group === "teaching") return d.readAt.alerts;
  return null;
}

/**
 * History state for a link that leaves the home for a record, so the record's page offers "Back to Home" instead
 * of "Back to families" (R5 Minor: one return rule, `returnTo` first; read by the profiles and the class page).
 */
export const HOME_RETURN = returnState("/admin", "Home");

/**
 * "What a balance is": one line, and the full rule behind "How this is worked out" (R5 Minor: the five-line
 * paragraph sat before the first balance on a phone). Used beside the Money caption and on "Start here".
 */
export function BalancesDefinition({ thisMonth, className }: { thisMonth: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={cn("min-w-0 max-w-prose text-hec-caption text-hec-ink-soft", className)}>
      <p className="text-pretty">
        {balancesDefinitionShort(thisMonth)}{" "}
        {/* C3 (R6 Minor): the button's padding gives the 44 px target and an equal negative margin takes it back out
            of the line (an inline-flex 44 px box made the second line 44 px tall and left "credit." alone above a
            gap). The words stay together. */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "-my-[0.875rem] inline-block whitespace-nowrap rounded-hec-sm py-[0.875rem] font-medium text-hec-brass underline-offset-4 transition-colors duration-hec-hover ease-hec hover:underline",
            FOCUS,
          )}
        >
          {open ? "Hide how this is worked out" : "How this is worked out"}
        </button>
      </p>
      <Disclosure id={id} open={open}>
        <p className="pb-1 text-pretty">{balancesDefinition(thisMonth)}</p>
      </Disclosure>
    </div>
  );
}

export const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "money", title: "Money" },
  { key: "admissions", title: "Admissions" },
  { key: "teaching", title: "Teaching" },
  { key: "front-desk", title: "Front desk" },
];

/** A group's name, for the "Start here" block's eyebrow. */
export function groupTitle(key: GroupKey): string {
  return GROUPS.find((g) => g.key === key)?.title ?? "";
}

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
 * The detail line is the grid's second row, spanning the words, figure and
 * action columns (C11, R14 H11): the figure and the action stand beside the
 * title only. In the title's cell a detail had about 280 px at 1280 and broke
 * as "waiting for a / person" beside two empty cells. Every cell is placed
 * explicitly, so the detail keeps its place in the reading order (after the
 * title) while it is drawn under the figure and the action.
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
      <Icon aria-hidden className={cn("col-start-1 row-start-1 mt-0.5 h-5 w-5 self-start", row.iconClass)} />
      <span className="col-start-2 row-start-1 min-w-0">
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn(NAME, "text-hec-body font-medium", row.muted || row.info ? "text-hec-ink-soft" : "text-hec-ink")}>
            {row.title}
          </span>
          {row.badge}
        </span>
      </span>
      {/* The detail: the second row, from the words' column to the row's end (H11); `text-pretty` keeps a last word
          from standing alone on its line. */}
      {row.detail ? (
        <span className="col-start-2 col-end-5 row-start-2 mt-0.5 block min-w-0 break-words text-pretty text-hec-small tabular-nums text-hec-ink-soft">
          {row.detail}
        </span>
      ) : null}
      {/* The figure column: right-aligned tabular digits in a fixed width, empty on an informing line and on a row
          about one record (C2: a "1" beside a balance read as a month count). */}
      <span className="col-start-3 row-start-1 whitespace-nowrap text-right text-hec-h3 font-semibold tabular-nums text-hec-brass">
        {row.figure !== undefined && !row.single ? row.figure : null}
      </span>
      {/* The action column: the verb from sm, a chevron alone on a phone; right-aligned in a fixed width. */}
      <span className="col-start-4 row-start-1 flex justify-end">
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

/** A group's number: the sum of its rows' counts (informing lines aside), or none when any of them is unknown. */
function groupSum(rows: DecisionRow[]): number | null {
  let sum = 0;
  let counted = 0;
  for (const r of rows) {
    if (r.info) continue;
    if (r.count === null) return null;
    sum += r.count;
    counted++;
  }
  return counted > 0 ? sum : null;
}

/**
 * The decision list. Inside the home it reads the page's one DecisionsProvider; anywhere else it reads its own.
 * `leadShownAbove`: the home shows the "Start here" row above, so the list leaves it out (said once, not twice);
 * each group's number then counts the rows listed under it.
 */
export function AdminAlerts({ leadShownAbove = false }: { leadShownAbove?: boolean }) {
  const fromHome = useDecisionsFromHome();
  return fromHome ? <DecisionList d={fromHome} leadShownAbove={leadShownAbove} /> : <AdminAlertsOnItsOwn />;
}

function AdminAlertsOnItsOwn() {
  const d = useDecisions();
  return <DecisionList d={d} leadShownAbove={false} />;
}

function DecisionList({ d, leadShownAbove }: { d: Decisions; leadShownAbove: boolean }) {
  const leadId = leadShownAbove && d.lead.state === "chosen" ? d.lead.row.id : null;
  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({ ...g, rows: d.rows.filter((r) => r.group === g.key && r.id !== leadId) })).filter(
        (g) => g.rows.length > 0,
      ),
    [d.rows, leadId],
  );

  if (d.loading) return <SkeletonRows rows={4} figure={false} label="Checking what needs a decision" />;

  const failures = (
    <>
      {d.balancesFailed ? (
        <ErrorState
          title="The balances to check could not be read"
          body="This is not an all-clear: no family's balance was read, so none is listed. Nothing was changed."
          onRetry={d.retryBalances}
          retrying={d.retryingBalances}
        />
      ) : null}
      {d.alertsFailed ? (
        <ErrorState
          title="Ungraded work and attendance could not be checked"
          body="This is not an all-clear: they were not read. Nothing was changed."
          onRetry={d.retryAlerts}
          retrying={d.retryingAlerts}
        />
      ) : null}
    </>
  );

  const anyFailed = d.balancesFailed || d.alertsFailed;
  const asksSomething = d.rows.some((r) => !r.info);
  const allClear = !anyFailed && !d.pending && !d.unavailable && !asksSomething;

  if (allClear) {
    return (
      <EmptyState
        compact
        title="Nothing needs a decision"
        body={`No balances to check from bills before ${monthName(d.thisMonth) ?? "this month"}, no work ungraded for more than three days, no low attendance this month, every review queue is empty and Reports > Checks found no problems.`}
      />
    );
  }

  // Everything that asks something is the "Start here" row above, and nothing else is waiting or unread.
  const onlyTheLead = !anyFailed && !d.pending && groups.every((g) => g.rows.every((r) => r.info));

  return (
    <div className="min-w-0 space-y-8">
      {failures}
      {groups.map((g) => {
        const sum = groupSum(g.rows);
        // What a balance is, said once for the group, under its heading: one line and the full rule behind a
        // disclosure, then when the balances were read (C2 H3).
        const withBalances = g.rows.some((r) => r.balance || r.id === "balance-none");
        return (
          <div key={g.key} className="min-w-0">
            <h3 className={GROUP_CAPTION}>
              {g.title}
              {sum !== null ? <span className="tabular-nums text-hec-ink-faint">{sum}</span> : null}
            </h3>
            {withBalances ? (
              <div className="mt-1 min-w-0 space-y-0">
                <BalancesDefinition thisMonth={d.thisMonth} />
                <ReadAt at={d.readAt.balances.at} refreshing={d.readAt.balances.refreshing} />
              </div>
            ) : null}
            <ul className="mt-2 divide-y divide-hec-line border-y border-hec-line">
              {g.rows.map((r) => (
                <li key={r.id}>
                  {r.link ? (
                    <Link to={r.link} state={leadShownAbove ? HOME_RETURN : undefined} aria-label={rowName(r)} className={ROW_LINK}>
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
      {onlyTheLead ? <p className="text-hec-small text-hec-ink-soft">Nothing else is waiting for a decision.</p> : null}
      {d.pending && !anyFailed ? (
        <p role="status" className="text-hec-small text-hec-ink-soft">Still reading some counts…</p>
      ) : null}
    </div>
  );
}
