/**
 * Pure, zero-dependency audience filter for Admin Zalo Bot custom broadcasts.
 * Supports composable filters across:
 *   - Base scope: all parents, specific classes, specific families, specific students
 *   - Tuition status for a selected billing month (paid, unpaid/owed, unpaid only, partial, credit, no bill)
 *   - Class schedule (today, tomorrow, this week)
 *   - Pre-class homework & parent-help check (needs help, not done, not done/unknown, partial, done)
 *   - Parent engagement (opened report in 7d, opened ever, never opened)
 *   - Family size (multi-child sibling families, single-child families)
 *   - Active vs include inactive students
 *   - Per-chat exclusion checkboxes (exclude_chat_ids)
 *
 * Siblings sharing one connected parent Zalo chat are deduplicated so each parent receives
 * at most one message per broadcast.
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

export interface BroadcastFilter {
  scope: BroadcastBaseScope;
  class_ids: string[];
  family_ids: string[];
  student_ids: string[];
  tuition_status: TuitionFilter;
  tuition_month: string; // YYYY-MM
  schedule: ScheduleFilter;
  homework: HomeworkFilter;
  engagement: EngagementFilter;
  family_size: FamilySizeFilter;
  include_inactive: boolean;
  exclude_chat_ids: string[];
}

export interface BroadcastStudentCandidate {
  id: string;
  full_name: string;
  is_active: boolean;
  family_id: string | null;
  family_name: string | null;
  sibling_count: number;
  class_ids: string[];
  class_names: string[];
  invoice_status: string | null; // "paid" | "partial" | "issued" | "credit" | "draft" | null
  invoice_total: number;
  invoice_paid: number;
  has_class_today: boolean;
  has_class_tomorrow: boolean;
  has_class_week: boolean;
  homework_status: "done" | "partial" | "not_done" | "unknown";
  needs_parent_help: boolean;
  link_opened_ever: boolean;
  link_opened_7d: boolean;
}

export interface BroadcastChatLink {
  student_id: string;
  chat_pk: string;
  bot: number;
  chat_id: string;
  display_name: string | null;
  blocked_at: string | null;
}

export interface MatchedChatStudent {
  id: string;
  name: string;
  classes: string[];
  tuition_status: string | null;
  homework_status: string;
  needs_parent_help: boolean;
}

export interface ResolvedBroadcastChat {
  id: string; // zalo_bot_chats.id
  bot: number;
  chat_id: string;
  display_name: string | null;
  family_names: string[];
  students: MatchedChatStudent[];
  excluded: boolean;
}

export interface BroadcastAudienceResult {
  matched_students: BroadcastStudentCandidate[];
  unconnected_students: Array<{ id: string; full_name: string; classes: string[]; tuition_status: string | null }>;
  all_chats: ResolvedBroadcastChat[];
  active_chats: ResolvedBroadcastChat[];
  filter_summary: string;
}

const VALID_SCOPES = new Set<BroadcastBaseScope>(["all", "classes", "families", "students"]);
const VALID_TUITION = new Set<TuitionFilter>(["any", "paid", "unpaid_any", "unpaid_only", "partial", "credit", "no_invoice"]);
const VALID_SCHEDULE = new Set<ScheduleFilter>(["any", "today", "tomorrow", "this_week"]);
const VALID_HOMEWORK = new Set<HomeworkFilter>(["any", "needs_parent_help", "not_done", "not_done_or_unknown", "partial", "done"]);
const VALID_ENGAGEMENT = new Set<EngagementFilter>(["any", "opened_7d", "opened_ever", "never_opened"]);
const VALID_FAMILY_SIZE = new Set<FamilySizeFilter>(["any", "multi_child", "single_child"]);

const UUID_LIKE = /^[0-9a-f-]{16,64}$/i;
const MONTH_RE = /^\d{4}-\d{2}$/;

function cleanIds(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const x of arr) {
    if (typeof x === "string" && UUID_LIKE.test(x.trim()) && !seen.has(x.trim())) {
      seen.add(x.trim());
      out.push(x.trim());
    }
  }
  return out;
}

export function normalizeBroadcastFilter(raw: Record<string, unknown> | null | undefined, defaultMonth: string): BroadcastFilter {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const nested = (src.filters && typeof src.filters === "object" ? src.filters : src) as Record<string, unknown>;

  const rawScope = String(nested.scope ?? src.target_scope ?? "all") as BroadcastBaseScope;
  const scope: BroadcastBaseScope = VALID_SCOPES.has(rawScope) ? rawScope : "all";

  const rawTuition = String(nested.tuition_status ?? "any") as TuitionFilter;
  const tuition_status: TuitionFilter = VALID_TUITION.has(rawTuition) ? rawTuition : "any";

  const rawMonth = String(nested.tuition_month ?? "").trim();
  const tuition_month = MONTH_RE.test(rawMonth) ? rawMonth : defaultMonth;

  const rawSched = String(nested.schedule ?? "any") as ScheduleFilter;
  const schedule: ScheduleFilter = VALID_SCHEDULE.has(rawSched) ? rawSched : "any";

  const rawHw = String(nested.homework ?? "any") as HomeworkFilter;
  const homework: HomeworkFilter = VALID_HOMEWORK.has(rawHw) ? rawHw : "any";

  const rawEng = String(nested.engagement ?? "any") as EngagementFilter;
  const engagement: EngagementFilter = VALID_ENGAGEMENT.has(rawEng) ? rawEng : "any";

  const rawFam = String(nested.family_size ?? "any") as FamilySizeFilter;
  const family_size: FamilySizeFilter = VALID_FAMILY_SIZE.has(rawFam) ? rawFam : "any";

  return {
    scope,
    class_ids: cleanIds(nested.class_ids ?? src.target_class_ids),
    family_ids: cleanIds(nested.family_ids ?? src.target_family_ids),
    student_ids: cleanIds(nested.student_ids ?? src.target_student_ids),
    tuition_status,
    tuition_month,
    schedule,
    homework,
    engagement,
    family_size,
    include_inactive: nested.include_inactive === true,
    exclude_chat_ids: cleanIds(nested.exclude_chat_ids),
  };
}

export function matchesTuitionFilter(status: string | null | undefined, filter: TuitionFilter): boolean {
  if (filter === "any") return true;
  const s = (status || "").toLowerCase();
  if (filter === "paid") return s === "paid" || s === "credit";
  if (filter === "unpaid_any") return s === "issued" || s === "partial";
  if (filter === "unpaid_only") return s === "issued";
  if (filter === "partial") return s === "partial";
  if (filter === "credit") return s === "credit";
  if (filter === "no_invoice") return !s || s === "draft";
  return true;
}

export function matchesStudentFilter(c: BroadcastStudentCandidate, f: BroadcastFilter): boolean {
  if (!f.include_inactive && !c.is_active) return false;

  if (f.scope === "classes") {
    if (!f.class_ids.length) return false;
    if (!c.class_ids.some((cid) => f.class_ids.includes(cid))) return false;
  } else if (f.scope === "families") {
    if (!f.family_ids.length) return false;
    if (!c.family_id || !f.family_ids.includes(c.family_id)) return false;
  } else if (f.scope === "students") {
    if (!f.student_ids.length) return false;
    if (!f.student_ids.includes(c.id)) return false;
  }

  // Optional secondary class filter if passed alongside another scope (e.g. families + classes)
  if (f.scope !== "classes" && f.class_ids.length > 0) {
    if (!c.class_ids.some((cid) => f.class_ids.includes(cid))) return false;
  }

  if (!matchesTuitionFilter(c.invoice_status, f.tuition_status)) return false;

  if (f.schedule === "today" && !c.has_class_today) return false;
  if (f.schedule === "tomorrow" && !c.has_class_tomorrow) return false;
  if (f.schedule === "this_week" && !c.has_class_week) return false;

  if (f.homework === "needs_parent_help" && !c.needs_parent_help) return false;
  if (f.homework === "not_done" && c.homework_status !== "not_done") return false;
  if (f.homework === "not_done_or_unknown" && c.homework_status !== "not_done" && c.homework_status !== "unknown") return false;
  if (f.homework === "partial" && c.homework_status !== "partial") return false;
  if (f.homework === "done" && c.homework_status !== "done") return false;

  if (f.engagement === "opened_7d" && !c.link_opened_7d) return false;
  if (f.engagement === "opened_ever" && !c.link_opened_ever) return false;
  if (f.engagement === "never_opened" && c.link_opened_ever) return false;

  if (f.family_size === "multi_child" && c.sibling_count < 2) return false;
  if (f.family_size === "single_child" && c.sibling_count >= 2) return false;

  return true;
}

const TUITION_LABELS: Record<TuitionFilter, string> = {
  any: "",
  paid: "Tuition paid",
  unpaid_any: "Tuition unpaid or partial",
  unpaid_only: "Tuition unpaid",
  partial: "Tuition partially paid",
  credit: "Tuition credit",
  no_invoice: "No bill",
};

const SCHEDULE_LABELS: Record<ScheduleFilter, string> = {
  any: "",
  today: "Class today",
  tomorrow: "Class tomorrow",
  this_week: "Class this week",
};

const HOMEWORK_LABELS: Record<HomeworkFilter, string> = {
  any: "",
  needs_parent_help: "Needs parent help",
  not_done: "Homework not done",
  not_done_or_unknown: "Homework not done/unchecked",
  partial: "Homework partial",
  done: "Homework done",
};

const ENGAGEMENT_LABELS: Record<EngagementFilter, string> = {
  any: "",
  opened_7d: "Opened report (7d)",
  opened_ever: "Opened report",
  never_opened: "Never opened report",
};

const FAMILY_LABELS: Record<FamilySizeFilter, string> = {
  any: "",
  multi_child: "Sibling families",
  single_child: "Single-child families",
};

export function summarizeBroadcastFilter(f: BroadcastFilter): string {
  const parts: string[] = [];
  if (f.scope === "classes") parts.push(`${f.class_ids.length} class${f.class_ids.length === 1 ? "" : "es"}`);
  else if (f.scope === "families") parts.push(`${f.family_ids.length} famil${f.family_ids.length === 1 ? "y" : "ies"}`);
  else if (f.scope === "students") parts.push(`${f.student_ids.length} student${f.student_ids.length === 1 ? "" : "s"}`);
  else parts.push("All parents");

  if (f.tuition_status !== "any") parts.push(`${TUITION_LABELS[f.tuition_status]} (${f.tuition_month})`);
  if (f.schedule !== "any") parts.push(SCHEDULE_LABELS[f.schedule]);
  if (f.homework !== "any") parts.push(HOMEWORK_LABELS[f.homework]);
  if (f.engagement !== "any") parts.push(ENGAGEMENT_LABELS[f.engagement]);
  if (f.family_size !== "any") parts.push(FAMILY_LABELS[f.family_size]);
  if (f.include_inactive) parts.push("Includes inactive");
  if (f.exclude_chat_ids.length > 0) parts.push(`${f.exclude_chat_ids.length} excluded`);

  return parts.join(" · ").slice(0, 300);
}

export function filterBroadcastAudience(
  candidates: BroadcastStudentCandidate[],
  links: BroadcastChatLink[],
  filter: BroadcastFilter,
): BroadcastAudienceResult {
  const matched = candidates.filter((c) => matchesStudentFilter(c, filter));
  const matchedById = new Map(matched.map((s) => [s.id, s]));
  const excludedSet = new Set(filter.exclude_chat_ids);

  const byChat = new Map<string, ResolvedBroadcastChat>();
  const connectedStudentIds = new Set<string>();

  for (const l of links) {
    if (l.blocked_at) continue;
    const stu = matchedById.get(l.student_id);
    if (!stu) continue;
    connectedStudentIds.add(stu.id);

    const existing = byChat.get(l.chat_pk) ?? {
      id: l.chat_pk,
      bot: l.bot,
      chat_id: l.chat_id,
      display_name: l.display_name,
      family_names: [],
      students: [],
      excluded: excludedSet.has(l.chat_pk),
    };

    if (stu.family_name && !existing.family_names.includes(stu.family_name)) {
      existing.family_names.push(stu.family_name);
    }
    if (!existing.students.some((s) => s.id === stu.id)) {
      existing.students.push({
        id: stu.id,
        name: stu.full_name,
        classes: stu.class_names,
        tuition_status: stu.invoice_status,
        homework_status: stu.homework_status,
        needs_parent_help: stu.needs_parent_help,
      });
    }
    byChat.set(l.chat_pk, existing);
  }

  const all_chats = [...byChat.values()].sort((a, b) => {
    const an = (a.display_name || a.students[0]?.name || "").toLowerCase();
    const bn = (b.display_name || b.students[0]?.name || "").toLowerCase();
    return an.localeCompare(bn);
  });

  const active_chats = all_chats.filter((c) => !c.excluded);
  const unconnected_students = matched
    .filter((s) => !connectedStudentIds.has(s.id))
    .map((s) => ({
      id: s.id,
      full_name: s.full_name,
      classes: s.class_names,
      tuition_status: s.invoice_status,
    }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  return {
    matched_students: matched,
    unconnected_students,
    all_chats,
    active_chats,
    filter_summary: summarizeBroadcastFilter(filter),
  };
}
