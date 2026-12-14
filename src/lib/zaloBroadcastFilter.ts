/**
 * Client-side types, defaults, smart presets, billing-month choices, and human-readable
 * labels for the Admin Zalo Bot Broadcast audience filter.
 */

export type BroadcastBaseScope = "all" | "classes" | "families" | "students";

export type TuitionFilter =
  | "any"
  | "paid"
  | "unpaid_any"
  | "unpaid_only"
  | "partial"
  | "credit"
  | "no_invoice";

export type ScheduleFilter = "any" | "today" | "tomorrow" | "this_week";

export type HomeworkFilter =
  | "any"
  | "needs_parent_help"
  | "not_done"
  | "not_done_or_unknown"
  | "partial"
  | "done";

export type EngagementFilter = "any" | "opened_7d" | "opened_ever" | "never_opened";

export type FamilySizeFilter = "any" | "multi_child" | "single_child";

export interface BroadcastFilterState {
  scope: BroadcastBaseScope;
  class_ids: string[];
  family_ids: string[];
  student_ids: string[];
  tuition_status: TuitionFilter;
  tuition_month: string;
  schedule: ScheduleFilter;
  homework: HomeworkFilter;
  engagement: EngagementFilter;
  family_size: FamilySizeFilter;
  include_inactive: boolean;
  exclude_chat_ids: string[];
}

export function currentHanoiMonth(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3600 * 1000).toISOString().slice(0, 7);
}

export function recentBillingMonths(count = 6, nowMs = Date.now()): Array<{ value: string; label: string }> {
  const hanoi = new Date(nowMs + 7 * 3600 * 1000);
  const year = hanoi.getUTCFullYear();
  const month = hanoi.getUTCMonth(); // 0-indexed
  const out: Array<{ value: string; label: string }> = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(year, month - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const label = d.toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    out.push({
      value: `${y}-${m}`,
      label: i === 0 ? `${label} (this month)` : i === 1 ? `${label} (last month)` : label,
    });
  }
  return out;
}

export function createDefaultBroadcastFilter(month = currentHanoiMonth()): BroadcastFilterState {
  return {
    scope: "all",
    class_ids: [],
    family_ids: [],
    student_ids: [],
    tuition_status: "any",
    tuition_month: month,
    schedule: "any",
    homework: "any",
    engagement: "any",
    family_size: "any",
    include_inactive: false,
    exclude_chat_ids: [],
  };
}

export interface BroadcastPreset {
  id: string;
  label: string;
  apply: (month: string) => BroadcastFilterState;
}

export const BROADCAST_PRESETS: BroadcastPreset[] = [
  {
    id: "all",
    label: "All parents",
    apply: (m) => createDefaultBroadcastFilter(m),
  },
  {
    id: "unpaid",
    label: "Unpaid tuition",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), tuition_status: "unpaid_any" }),
  },
  {
    id: "paid",
    label: "Paid tuition",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), tuition_status: "paid" }),
  },
  {
    id: "partial",
    label: "Partial payment",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), tuition_status: "partial" }),
  },
  {
    id: "needs_help",
    label: "Need parent help",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), homework: "needs_parent_help" }),
  },
  {
    id: "hw_not_done",
    label: "Homework not done",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), homework: "not_done" }),
  },
  {
    id: "today",
    label: "Class today",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), schedule: "today" }),
  },
  {
    id: "never_opened",
    label: "Never opened report",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), engagement: "never_opened" }),
  },
  {
    id: "siblings",
    label: "Sibling families",
    apply: (m) => ({ ...createDefaultBroadcastFilter(m), family_size: "multi_child" }),
  },
];

export function countActiveBroadcastFilters(f: BroadcastFilterState): number {
  let n = 0;
  if (f.scope !== "all") n++;
  if (f.tuition_status !== "any") n++;
  if (f.schedule !== "any") n++;
  if (f.homework !== "any") n++;
  if (f.engagement !== "any") n++;
  if (f.family_size !== "any") n++;
  if (f.include_inactive) n++;
  if (f.exclude_chat_ids.length > 0) n++;
  return n;
}

export function tuitionStatusBadge(status: string | null | undefined): {
  label: string;
  tone: "success" | "warn" | "danger" | "brass" | "neutral";
} {
  const s = (status || "").toLowerCase();
  if (s === "paid") return { label: "Paid", tone: "success" };
  if (s === "credit") return { label: "Credit", tone: "success" };
  if (s === "partial") return { label: "Partial", tone: "warn" };
  if (s === "issued") return { label: "Unpaid", tone: "danger" };
  if (s === "draft") return { label: "Draft bill", tone: "neutral" };
  return { label: "No bill", tone: "neutral" };
}
