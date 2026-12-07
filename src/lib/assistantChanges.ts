/**
 * The assistant's changes that touch a bill, as the browser reads them.
 *
 * The chat function sends a card of changes the school's money check has
 * previewed (supabase/functions/chat/change-tools.ts); it writes nothing.
 * This file only reads that card defensively and words it. Each change is
 * made by the admin pressing its button, through the same paths the admin
 * screens use: mark-attendance for a register mark, money_change_checked for
 * a price per lesson or a discount. Nothing here decides a tier or a figure.
 */

export type ChangeKind = "attendance" | "lesson_price" | "amount_off";
export type ChangeNeeds = "nothing" | "reason" | "second_admin";

export interface AmountOffDefinition {
  name: string;
  type: "amount";
  value: number;
  cadence: "once";
  start_month: string;
  end_month: string;
}

export interface CheckedChange {
  id: string;
  kind: ChangeKind;
  entity: string;
  op: string;
  args: Record<string, unknown>;
  /**
   * attendance only. "register": a lesson of an earlier day, saved by
   * mark-attendance as the Attendance page does. "checked" (also when the
   * card does not say): written by the money check alone, so a lesson still
   * to come is never marked Held by excusing a child in advance.
   */
  via?: "register" | "checked";
  definition?: AmountOffDefinition;
  label: string;
  bill: string | null;
  needs: ChangeNeeds;
}

export interface CheckedProposal {
  proposal_id: string;
  instruction: string;
  student: { id: string; name: string };
  changes: CheckedChange[];
  notes: string[];
}

/** The only (entity, op) pairs a card may carry, per kind. Anything else is dropped. */
const ALLOWED: Record<ChangeKind, { entity: string; op: string }> = {
  attendance: { entity: "attendance", op: "set_marks" },
  lesson_price: { entity: "enrollment", op: "set_terms_from" },
  amount_off: { entity: "discount_assignment", op: "assign" },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const STATUSES = ["Excused", "Absent", "Present", "Late"];
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function readDefinition(v: unknown): AmountOffDefinition | null {
  if (!isObject(v)) return null;
  const value = Number(v.value);
  const name = String(v.name ?? "").trim();
  if (!name || !Number.isInteger(value) || value <= 0) return null;
  if (!MONTH.test(String(v.start_month ?? "")) || !MONTH.test(String(v.end_month ?? ""))) return null;
  return { name: name.slice(0, 120), type: "amount", value, cadence: "once", start_month: String(v.start_month), end_month: String(v.end_month) };
}

function readChange(v: unknown, studentId: string): CheckedChange | null {
  if (!isObject(v) || !isObject(v.args)) return null;
  const kind = String(v.kind ?? "") as ChangeKind;
  const allowed = ALLOWED[kind];
  if (!allowed || v.entity !== allowed.entity || v.op !== allowed.op) return null;
  const label = String(v.label ?? "").trim();
  if (!label) return null;
  const args = v.args;
  if (kind === "attendance") {
    const marks = args.marks;
    if (!UUID.test(String(args.session_id ?? "")) || !Array.isArray(marks) || marks.length !== 1) return null;
    const m = marks[0];
    if (!isObject(m) || m.student_id !== studentId || !STATUSES.includes(String(m.status))) return null;
  }
  if (kind === "lesson_price") {
    const terms = args.terms;
    if (!UUID.test(String(args.enrollment_id ?? "")) || !isObject(terms) || !/^\d{4}-\d{2}-\d{2}$/.test(String(args.effective_date ?? ""))) return null;
    const rate = terms.rate_override_vnd;
    if (Object.keys(terms).length !== 1 || !(rate === null || (Number.isInteger(rate) && Number(rate) > 0))) return null;
  }
  let definition: AmountOffDefinition | undefined;
  if (kind === "amount_off") {
    if (args.student_id !== studentId || !/^\d{4}-\d{2}-\d{2}$/.test(String(args.effective_from ?? ""))) return null;
    const d = readDefinition(v.definition);
    if (!d) return null;
    definition = d;
  }
  const needs: ChangeNeeds = v.needs === "second_admin" ? "second_admin" : v.needs === "reason" ? "reason" : "nothing";
  const via = kind === "attendance" ? (v.via === "register" ? "register" : "checked") : undefined;
  return {
    id: String(v.id ?? ""), kind, entity: allowed.entity, op: allowed.op, args, via, definition, label,
    bill: typeof v.bill === "string" && v.bill.trim() ? v.bill : null, needs,
  };
}

/** The card the chat function sent, or null when it is not one this version can show. */
export function readCheckedProposal(v: unknown): CheckedProposal | null {
  if (!isObject(v) || !isObject(v.student) || !Array.isArray(v.changes)) return null;
  const studentId = String(v.student.id ?? "");
  const name = String(v.student.name ?? "").trim();
  if (!UUID.test(studentId) || !name) return null;
  const changes = v.changes.map((c) => readChange(c, studentId)).filter((c): c is CheckedChange => !!c);
  // A card with a line this version cannot check is not shown in part.
  if (!changes.length || changes.length !== v.changes.length) return null;
  const ids = new Set(changes.map((c) => c.id));
  if (ids.size !== changes.length || ids.has("")) return null;
  return {
    proposal_id: String(v.proposal_id ?? ""),
    instruction: String(v.instruction ?? ""),
    student: { id: studentId, name },
    changes,
    notes: Array.isArray(v.notes) ? v.notes.map((n) => String(n)).filter(Boolean).slice(0, 20) : [],
  };
}

/** What pressing the button will ask for, in the admin's words. */
export function needsText(needs: ChangeNeeds): string | null {
  if (needs === "second_admin") return "Needs your reason, then a second administrator's approval.";
  if (needs === "reason") return "This month is already billed, so you will be asked for a reason.";
  return null;
}

export const BUTTON_TEXT: Record<ChangeKind, string> = {
  attendance: "Change the mark",
  lesson_price: "Change the price",
  amount_off: "Add the discount",
};

export type ChangeState =
  | { status: "waiting" }
  | { status: "working" }
  | { status: "asking" }
  | { status: "done"; note?: string }
  | { status: "sent" }
  | { status: "failed"; message: string };

/** The line under a change once its button was pressed. */
export function stateText(s: ChangeState): string | null {
  switch (s.status) {
    case "working": return "Working...";
    case "asking": return "Waiting for your answer in the box that opened.";
    case "done": return s.note ? `Done. ${s.note}` : "Done.";
    case "sent": return "Sent for approval. Nothing changes until another administrator approves it.";
    case "failed": return `Not changed: ${s.message}`;
    default: return null;
  }
}

/** The request mark-attendance takes for one change of kind "attendance". */
export function markRequest(change: CheckedChange): { sessionId: string; batch: Array<{ studentId: string; status: string }> } {
  const marks = (change.args.marks as Array<{ student_id: string; status: string }>) ?? [];
  return { sessionId: String(change.args.session_id), batch: marks.map((m) => ({ studentId: m.student_id, status: m.status })) };
}
