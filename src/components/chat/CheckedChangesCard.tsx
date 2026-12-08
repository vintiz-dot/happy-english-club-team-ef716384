/**
 * The assistant's card for changes that touch a bill: a child's register
 * marks, a child's own price per lesson, a fixed amount off one month.
 *
 * The chat function only PROPOSED these lines (it previewed each through the
 * school's money check and wrote nothing). Each button here makes one change
 * as the signed-in admin, by the same path the admin screens use:
 *   - a register mark of an earlier day: mark-attendance, and when the lesson
 *     is old and its month billed, the money guard's dialog (reason, tick,
 *     second admin); a mark for today or later: the money check alone;
 *   - a price per lesson, an amount off: useMoneyInput (money_change_preview,
 *     then money_change_checked, with the dialog when the server asks).
 * Nothing here decides a tier or a figure, and nothing is written without a press.
 */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ClipboardCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { LiveDot } from "@/components/fx/LiveDot";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import { MoneyGuardDialog } from "@/components/admin/money-guard/MoneyGuardDialog";
import { moneyErrorText, needsMoneyDialog } from "@/lib/moneyGuard";
import { heldRefusedText } from "@/lib/lessonPayGuard";
import { parseProofRefusal, proofRefusalFromBody, refusedBatchText, refusedStudentIds } from "@/lib/attendanceProof";
import {
  BUTTON_TEXT, markRequest, needsText, stateText,
  type ChangeState, type CheckedChange, type CheckedProposal,
} from "@/lib/assistantChanges";

interface Props {
  proposal: CheckedProposal;
  /** Called with one line per change saying what happened to it, when the card is closed. */
  onClose: (outcome: string[]) => void;
  /** The line above the changes. The assistant's own card leaves it out ("For <child>, you asked me to:"). */
  heading?: string;
}

const WAITING: ChangeState = { status: "waiting" };

/** The JSON body of an edge function's refusal, or null. */
async function readBody(error: any): Promise<any> {
  try {
    const ctx = error?.context;
    const src = typeof ctx?.clone === "function" ? ctx.clone() : ctx;
    return (await src?.json?.()) ?? null;
  } catch {
    return null;
  }
}

export function CheckedChangesCard({ proposal, onClose, heading }: Props) {
  const queryClient = useQueryClient();
  const [states, setStates] = useState<Record<string, ChangeState>>({});
  // The change whose dialog is open (or whose button was pressed last).
  const active = useRef<string | null>(null);
  const set = (id: string, s: ChangeState) => setStates((prev) => ({ ...prev, [id]: s }));
  const stateOf = (id: string) => states[id] ?? WAITING;

  const money = useMoneyInput(() => {
    // The dialog's change was confirmed by the database.
    if (active.current) set(active.current, { status: "done" });
    void queryClient.invalidateQueries();
  });
  const { guard } = money;

  // The dialog closed. Confirmed is handled above; here: sent for approval, or put back.
  const wasOpen = useRef(false);
  useEffect(() => {
    const open = !!guard.request;
    if (wasOpen.current && !open && active.current) {
      const id = active.current;
      const sent = guard.notice === "approval_sent";
      setStates((prev) => (prev[id]?.status === "asking" ? { ...prev, [id]: sent ? { status: "sent" } : WAITING } : prev));
    }
    wasOpen.current = open;
  }, [guard.request, guard.notice]);

  const working = Object.values(states).some((s) => s.status === "working" || s.status === "asking");

  const run = async (c: CheckedChange) => {
    if (working) return;
    active.current = c.id;
    set(c.id, { status: "working" });
    try {
      if (c.kind === "attendance" && c.via === "register") {
        // A lesson of an earlier day, exactly as the Past attendance editor: the function first, the
        // reason dialog on its 409. A lesson of today or later goes through the money check alone
        // (below), so excusing a child in advance never marks the lesson Held.
        const { data, error } = await supabase.functions.invoke("mark-attendance", { body: markRequest(c) });
        if (!error) {
          if (refusedStudentIds(data).length > 0) {
            set(c.id, { status: "failed", message: refusedBatchText(data, () => proposal.student.name) ?? "This child was in the lesson, so the mark was kept." });
            return;
          }
          set(c.id, { status: "done", note: heldRefusedText(data) ?? undefined });
          void queryClient.invalidateQueries();
          return;
        }
        const body = await readBody(error);
        const proof = proofRefusalFromBody(body);
        if (proof) {
          set(c.id, { status: "failed", message: proof });
          return;
        }
        if (needsMoneyDialog(body)) {
          set(c.id, { status: "asking" });
          money.openDialog({ entity: c.entity, op: c.op, args: c.args }, body.preview);
          return;
        }
        set(c.id, { status: "failed", message: moneyErrorText(body?.code, body?.kind, body?.error ?? error.message) });
        return;
      }

      let args = c.args;
      if (c.kind === "amount_off" && c.definition) {
        // As the student's Discounts tab does for a custom discount: the discount first, then its
        // checked assignment. One of the same name and amount is reused, so a second press adds no copy.
        const d = c.definition;
        const found = await supabase.from("discount_definitions").select("id")
          .eq("name", d.name).eq("type", "amount").eq("value", d.value).eq("is_active", true).limit(1);
        if (found.error) throw found.error;
        let defId: string | null = found.data?.[0]?.id ?? null;
        if (defId) {
          const on = await supabase.from("discount_assignments").select("id")
            .eq("student_id", proposal.student.id).eq("discount_def_id", defId).limit(1);
          if (on.error) throw on.error;
          if ((on.data ?? []).length > 0) {
            set(c.id, { status: "failed", message: "This discount is already on this child's bill." });
            return;
          }
        } else {
          const made = await supabase.from("discount_definitions")
            .insert({ name: d.name, type: d.type, value: d.value, cadence: d.cadence, start_month: d.start_month, end_month: d.end_month, is_active: true })
            .select("id").single();
          if (made.error) throw made.error;
          defId = made.data.id;
        }
        args = { ...c.args, discount_def_id: defId };
      }

      const r = await money.run({ entity: c.entity, op: c.op, args });
      if (r.status === "dialog") set(c.id, { status: "asking" });
      else if (r.status === "refused") set(c.id, { status: "failed", message: parseProofRefusal(r.message) ?? r.message });
      else {
        set(c.id, { status: "done", note: r.unchanged ? "It was already so." : undefined });
        void queryClient.invalidateQueries();
      }
    } catch (e: any) {
      set(c.id, { status: "failed", message: `${e?.message || "something went wrong"}. Nothing was assumed done.` });
    }
  };

  const close = () => {
    onClose(proposal.changes.map((c) => {
      const s = stateOf(c.id);
      if (s.status === "done") return `Done: ${c.label}`;
      if (s.status === "sent") return `Sent for approval: ${c.label}`;
      if (s.status === "failed") return `Not changed: ${c.label} (${s.message})`;
      return `Not changed: ${c.label}`;
    }));
  };

  const names = { [proposal.student.id]: proposal.student.name };
  const settled = proposal.changes.every((c) => ["done", "sent"].includes(stateOf(c.id).status));

  return (
    <div
      role="group"
      aria-label="Proposed changes, each waiting for your confirmation"
      className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-hec-ink shadow-hec-1"
    >
      <p className="flex items-center gap-2 text-hec-caption font-medium text-hec-ink">
        <ClipboardCheck className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
        {heading ?? `For ${proposal.student.name}, you asked me to:`}
      </p>
      <ul className="space-y-3">
        {proposal.changes.map((c) => {
          const s = stateOf(c.id);
          const line = stateText(s);
          const need = needsText(c.needs);
          const finished = s.status === "done" || s.status === "sent";
          return (
            <li key={c.id} className="space-y-1 rounded-hec-md border border-hec-line bg-hec-raised px-3 py-2">
              <p className="break-words text-hec-small text-hec-ink">{c.label}</p>
              {c.bill && <p className="break-words text-hec-caption text-hec-ink-soft">{c.bill}</p>}
              {need && !finished && <p className="text-hec-caption text-hec-ink-soft">{need}</p>}
              {line && (
                <p role="status" className={s.status === "failed" ? "break-words text-hec-caption text-hec-danger" : "break-words text-hec-caption text-hec-ink"}>
                  {s.status === "done" && <Check className="mr-1 inline h-4 w-4" aria-hidden />}
                  {line}
                </p>
              )}
              {!finished && (
                <Button size="sm" variant="outline" onClick={() => void run(c)} disabled={working}>
                  {s.status === "working" && <LiveDot />}
                  {s.status === "failed" ? "Try again" : BUTTON_TEXT[c.kind]}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {proposal.notes.length > 0 && (
        <div className="space-y-1 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2">
          {proposal.notes.map((n) => (
            <p key={n} className="flex gap-2 text-hec-caption text-hec-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden />
              {n}
            </p>
          ))}
        </div>
      )}
      <p className="text-hec-caption text-hec-ink-soft">
        Nothing changes until you press a button. Each change is recorded under your name, like one made on its own screen.
      </p>
      <Button size="sm" variant={settled ? "default" : "ghost"} onClick={close} disabled={working}>
        {settled ? "Close" : "Close without the rest"}
      </Button>

      {guard.request?.entity === "attendance"
        ? <MoneyGuardDialog guard={guard} names={names} />
        : <MoneyInputDialog guard={guard} names={names} subject={proposal.student.name} />}
    </div>
  );
}
