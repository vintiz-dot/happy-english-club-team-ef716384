// bank-inflow: SePay (sepay.vn) sends each money movement on the school's Techcombank account here (owner, 8 Dec
// 2026: "My bank account is Techcombank. Can you automate inflow?"). Migration 20261208230000_bank_inflow.sql.
//
// WHO MAY CALL. No session (verify_jwt = false): SePay sends the code an admin made on Admin > Fix it in the
// Authorization header ("Apikey <code>"; "Bearer <code>" or the bare code are read the same way). Its SHA-256 must
// equal bank_feed_key.key_hash, compared without stopping early. Anything else is 401 and nothing is kept.
//
// WHAT IT KEEPS. Money in only (transferType "in"; money out is answered OK and dropped). One bank_transfers row per
// SePay transaction id, so SePay's retries and replays keep one row (the unique key; a repeat answers OK). The
// account number is kept as its last 4 digits only.
//
// WHAT IT GUESSES. Who paid, from the children, their families, their open bills for the transfer's Hanoi month and
// the month before, and earlier transfers an admin recorded (_lib/bank-match.ts). A guess that cannot be made
// (a read failed) leaves the row without one; the transfer is still kept and still answered OK.
//
// WHAT IT NEVER DOES. Record a payment, touch a bill or a discount. The admin's button on Fix it does that, through
// record-payment / smart-family-payment with this row's id as the payment's key.
//
// SePay counts a delivery as done only on HTTP 200 with the body {"success": true}; it retries otherwise.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { keysMatch } from "../_lib/auth.ts";
import { monthPayable } from "../_lib/invoice-status.ts";
import { candidateMonths, guessPayer, type MatchBill, type MatchChild, type MatchPast } from "../_lib/bank-match.ts";

const OK = () => new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
const NO = (status: number, error: string) =>
  new Response(JSON.stringify({ success: false, error }), { status, headers: { "Content-Type": "application/json" } });

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The code from the Authorization header: "Apikey X", "Bearer X" or "X". */
export function presentedCode(header: string | null): string {
  const h = (header ?? "").trim();
  const m = /^(?:apikey|bearer)\s+(.+)$/i.exec(h);
  return (m ? m[1] : h).trim();
}

/** SePay's "YYYY-MM-DD HH:mm:ss" is Vietnam time. */
export function sepayTime(s: unknown): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(s ?? "").trim());
  if (!m) return null;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const clip = (v: unknown, n: number): string | null => {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v);
  return s ? s.slice(0, n) : null;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return NO(405, "POST only");

  const service = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

  // ---- The code ---------------------------------------------------------------
  const code = presentedCode(req.headers.get("Authorization"));
  const { data: keyRow, error: keyError } = await service.from("bank_feed_key").select("key_hash").eq("id", 1).maybeSingle();
  if (keyError) {
    console.error("[bank-inflow] the code could not be read:", keyError.message);
    return NO(503, "Try again later");
  }
  if (!keyRow?.key_hash || !code || !keysMatch(await sha256Hex(code), String(keyRow.key_hash))) {
    return NO(401, "Unknown code");
  }

  // ---- The transfer -----------------------------------------------------------
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NO(400, "The body is not JSON");
  }
  void service.from("bank_feed_key").update({ last_used_at: new Date().toISOString() }).eq("id", 1).then(() => {});

  if (String(body?.transferType ?? "").toLowerCase() !== "in") return OK(); // money out: not ours to keep
  const providerId = clip(body?.id, 80);
  const amount = Number(body?.transferAmount);
  const at = sepayTime(body?.transactionDate) ?? new Date();
  if (!providerId || !Number.isSafeInteger(amount) || amount <= 0) return NO(400, "A transfer needs id and transferAmount");

  const content = clip(body?.content, 500) ?? clip(body?.description, 500);
  const account = String(body?.accountNumber ?? "").replace(/\D/g, "").slice(-4) || null;
  const { data: inserted, error: insertError } = await service
    .from("bank_transfers")
    .upsert({
      provider: "sepay",
      provider_id: providerId,
      bank: clip(body?.gateway, 60),
      account_tail: account,
      happened_at: at.toISOString(),
      amount,
      content,
      reference: clip(body?.referenceCode, 80),
    }, { onConflict: "provider,provider_id", ignoreDuplicates: true })
    .select("id");
  if (insertError) {
    console.error("[bank-inflow] could not keep the transfer:", insertError.message);
    return NO(500, "Not kept; send it again");
  }
  const id = inserted?.[0]?.id as string | undefined;
  if (!id) return OK(); // SePay sent it again: already kept

  // ---- The guess (never fails the delivery) -------------------------------------
  try {
    const months = candidateMonths(at);
    const [kids, bills, past] = await Promise.all([
      service.from("students").select("id, full_name, family_id, is_active, families(name)").eq("is_active", true),
      service.from("invoices").select("student_id, month, total_amount, carry_in_debt, carry_in_credit, recorded_payment").in("month", months),
      service.from("bank_transfers").select("content, paid_family_id, paid_student_id")
        .eq("state", "recorded").not("content", "is", null).order("happened_at", { ascending: false }).limit(500),
    ]);
    if (kids.error || bills.error || past.error) throw new Error((kids.error ?? bills.error ?? past.error)!.message);
    const children: MatchChild[] = (kids.data ?? []).map((k: any) => ({
      id: k.id, name: String(k.full_name ?? ""), familyId: k.family_id ?? null,
      familyName: (Array.isArray(k.families) ? k.families[0]?.name : k.families?.name) ?? null,
    }));
    const open: MatchBill[] = (bills.data ?? []).map((b: any) => ({
      studentId: b.student_id, month: b.month, owes: monthPayable(b) - (Number(b.recorded_payment) || 0),
    }));
    const before: MatchPast[] = (past.data ?? []).map((p: any) => ({ content: p.content, familyId: p.paid_family_id, studentId: p.paid_student_id }));
    const g = guessPayer({ content, amount, at }, children, open, before);
    const { error } = await service.from("bank_transfers").update(g
      ? { suggest_family_id: g.familyId, suggest_student_id: g.studentId, suggest_month: g.month, suggest_why: g.why.slice(0, 300) }
      : { suggest_month: months[0] }).eq("id", id);
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error("[bank-inflow] no guess for", id, e instanceof Error ? e.message : e);
  }
  return OK();
});
