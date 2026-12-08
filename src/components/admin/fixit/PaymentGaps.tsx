/**
 * Admin > Fix it, bills paid short (owner, 8 Dec 2026: deals agreed with parents on Zalo, a discount most of all,
 * are forgotten in the app, so the bill and the money paid drift apart).
 *
 * Every bill of a month still open (openMonths: this month, and last month in its first five days) with money
 * recorded on it and something still owed (src/lib/finance/paymentGaps.ts) asks why:
 *   - "It was a discount": the assistant's checked card (CheckedChangesCard) with one change, the amount short off
 *     that month's bill (a "once" discount for that month, assigned on the 2nd, exactly as the assistant's
 *     amount_off). It goes through the school's money check, which asks for a reason or a second admin when it must.
 *   - "They still owe it": bill_gap_answer remembers that amount; the bill is asked about again only if it changes.
 * Cash and bank payments alike: this reads the bills, not the bank.
 */
// The new tables (20261208230000) are not in the generated types yet: rows are read untyped.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Section, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { CheckedChangesCard } from "@/components/chat/CheckedChangesCard";
import { supabase } from "@/integrations/supabase/client";
import { formatVND } from "@/lib/money";
import { todayKey } from "@/lib/date";
import { openMonths, paymentGaps, type PaymentGap } from "@/lib/finance/paymentGaps";
import type { CheckedProposal } from "@/lib/assistantChanges";

const db = supabase as any;
const GAPS_KEY = ["fix-it", "payment-gaps"] as const;

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => ["PGRST202", "PGRST205", "42P01", "42883"].includes(String((e as any)?.code ?? "")) || /does not exist|schema cache/i.test(errText(e));

function monthWords(m: string): string {
  const [y, mm] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mm - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

interface GapRead { gaps: PaymentGap[]; names: Record<string, string>; missing: boolean }

async function readGaps(): Promise<GapRead> {
  const months = openMonths(new Date());
  const [bills, answers] = await Promise.all([
    db.from("invoices").select("student_id, month, total_amount, carry_in_debt, carry_in_credit, recorded_payment").in("month", months).gt("recorded_payment", 0),
    db.from("bill_gap_answers").select("student_id, month, gap").in("month", months),
  ]);
  if (bills.error) throw bills.error;
  let answerRows = answers.data ?? [];
  let noTable = false;
  if (answers.error) {
    if (!missing(answers.error)) throw answers.error;
    noTable = true;
    answerRows = [];
  }
  const gaps = paymentGaps(bills.data ?? [], answerRows);
  const ids = [...new Set(gaps.map((g) => g.studentId))];
  const names: Record<string, string> = {};
  if (ids.length) {
    const kids = await db.from("students").select("id, full_name").in("id", ids);
    if (kids.error) throw kids.error;
    for (const k of kids.data ?? []) names[k.id] = String(k.full_name ?? "").trim();
  }
  return { gaps, names, missing: noTable };
}

/** The one change "It was a discount" makes: the assistant's amount_off, for the amount short. */
function discountProposal(g: PaymentGap, name: string, today: string): CheckedProposal {
  const label = monthWords(g.month);
  const discountName = `${formatVND(g.discountable)} off ${label} - ${name} (agreed with the parent)`.slice(0, 80);
  const on = `${g.month}-02`;
  return {
    proposal_id: `gap-${g.studentId}-${g.month}`,
    instruction: "Bills paid short",
    student: { id: g.studentId, name },
    changes: [{
      id: "c1",
      kind: "amount_off",
      entity: "discount_assignment",
      op: "assign",
      args: { student_id: g.studentId, effective_from: on, effective_to: on, note: "Discount agreed with the parent (Fix it, bills paid short)" },
      definition: { name: discountName, type: "amount", value: g.discountable, cadence: "once", start_month: g.month, end_month: g.month },
      label: `${formatVND(g.discountable)} off the ${label} bill`,
      bill: `${label} now: ${formatVND(g.payable)} to pay, ${formatVND(g.recorded)} paid`,
      needs: g.month < today.slice(0, 7) ? "reason" : "nothing",
    }],
    notes: g.discountable < g.gap
      ? [`Only ${formatVND(g.discountable)} can come off ${label}: the rest is owed from earlier months.`]
      : [],
  };
}

export function PaymentGaps() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: GAPS_KEY, queryFn: readGaps, staleTime: 30_000, refetchInterval: 120_000, retry: false });
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, { ok: boolean; text: string }>>({});
  const today = useMemo(() => todayKey(), []);

  if (q.isLoading) return null;
  if (q.isError) {
    return (
      <Section title="Bills paid short" divided>
        <p className="text-sm text-hec-ink-soft">The bills could not be checked: {errText(q.error)}. Press Check again.</p>
      </Section>
    );
  }
  const { gaps, names, missing: noTable } = q.data!;
  if (!gaps.length) return null;

  const stillOwes = async (g: PaymentGap) => {
    const key = `${g.studentId}|${g.month}`;
    setBusy(key);
    try {
      const { error } = await db.rpc("bill_gap_answer", { p_student: g.studentId, p_month: g.month, p_gap: g.gap });
      if (error) throw error;
      qc.invalidateQueries({ queryKey: GAPS_KEY });
    } catch (e) {
      setNotes((n) => ({ ...n, [key]: { ok: false, text: errText(e) } }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title="Bills paid short"
      description="Money came in, but less than the bill asks. If you agreed a discount with the parent (on Zalo, say), press It was a discount and the bill is fixed. If not, they still owe it."
      divided
    >
      <ul className="space-y-3">
        {gaps.map((g) => {
          const key = `${g.studentId}|${g.month}`;
          const name = names[g.studentId] || "This child";
          return (
            <li key={key}>
              <Surface padding="sm" className="space-y-2">
                <p className="text-sm">
                  <span className="font-semibold">{name}, {monthWords(g.month)}:</span>{" "}
                  {formatVND(g.recorded)} paid, the bill asks {formatVND(g.payable)}.{" "}
                  <span className="font-medium">{formatVND(g.gap)} short.</span>
                </p>
                {open === key ? (
                  <CheckedChangesCard
                    proposal={discountProposal(g, name, today)}
                    heading={`For ${name}: take the discount off the bill`}
                    onClose={() => { setOpen(null); qc.invalidateQueries({ queryKey: GAPS_KEY }); }}
                  />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {g.discountable > 0 ? (
                      <Button size="sm" onClick={() => setOpen(key)} disabled={busy !== null || open !== null}>
                        It was a discount ({formatVND(g.discountable)} off)
                      </Button>
                    ) : null}
                    {!noTable ? (
                      <Button size="sm" variant="outline" onClick={() => stillOwes(g)} disabled={busy !== null} aria-busy={busy === key || undefined}>
                        {busy === key ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                        They still owe it
                      </Button>
                    ) : null}
                  </div>
                )}
                {notes[key] ? <p role="status" className={notes[key].ok ? "text-sm" : "text-sm text-hec-danger"}>{notes[key].text}</p> : null}
              </Surface>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
