/**
 * Admin > Fix it, money coming in by bank transfer (owner, 8 Dec 2026: "My bank account is Techcombank. Can you
 * automate inflow?"). Migration 20261208230000_bank_inflow.sql; edge function bank-inflow.
 *
 * SePay reads the Techcombank balance messages and sends each incoming transfer to bank-inflow, which keeps it and
 * guesses who paid. This section:
 *   - connects it: the steps, the address to paste into SePay and a code made here (shown once; only its hash is
 *     kept);
 *   - lists every transfer waiting, with the guess filled in. "Record payment" sends it through the usual payment
 *     function (smart-family-payment for a family, record-payment for a child without one) with THE TRANSFER'S id as
 *     the payment's key, so pressing twice, or again after no clear answer, can never record it twice. Then
 *     bank_transfer_recorded checks on the server that the payment with that id exists before marking it done;
 *   - "Not school fees" sets a transfer aside (and back).
 * A payment that leaves the bill short shows up in "Bills paid short" (PaymentGaps.tsx), where the admin says why.
 */
// The new tables (20261208230000) are not in the generated types yet: rows are read untyped.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Landmark, Loader2 } from "lucide-react";
import { Section, StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatVND } from "@/lib/money";
import { functionErrorMessage } from "@/lib/functionError";

// The new tables are not in the generated types yet.
const db = supabase as any;
const FEED_KEY = ["fix-it", "bank-feed"] as const;
const LIST_KEY = ["fix-it", "bank-transfers"] as const;
const PAYERS_KEY = ["fix-it", "bank-payers"] as const;
const INFLOW_URL = `${getSupabaseBaseUrl()}/functions/v1/bank-inflow`;

interface FeedStatus { connected: boolean; made_at: string | null; last_used_at: string | null; last_transfer_at: string | null; waiting: number }
interface Transfer {
  id: string; happened_at: string; amount: number; content: string | null; bank: string | null; state: "new" | "recorded" | "not_tuition";
  suggest_family_id: string | null; suggest_student_id: string | null; suggest_month: string | null; suggest_why: string | null;
}
interface Payer { value: string; label: string; familyId: string | null; studentId: string | null }

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");
const missing = (e: unknown) => /does not exist|schema cache|PGRST20[02]|42P01|42883/i.test(errText(e)) || ["PGRST202", "PGRST205", "42P01", "42883"].includes(String((e as any)?.code ?? ""));

/** "3 Dec, 10:05" in Hanoi. */
function when(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
function monthWords(m: string): string {
  const [y, mm] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mm - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
function hanoiMonth(at: Date, back = 0): string {
  const d = new Date(at.getTime() + 7 * 3600 * 1000);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function readFeed(): Promise<FeedStatus | "missing"> {
  const { data, error } = await db.rpc("bank_feed_status");
  if (error) { if (missing(error)) return "missing"; throw error; }
  return data as FeedStatus;
}
async function readTransfers(): Promise<Transfer[]> {
  const { data, error } = await db.from("bank_transfers")
    .select("id, happened_at, amount, content, bank, state, suggest_family_id, suggest_student_id, suggest_month, suggest_why")
    .in("state", ["new", "not_tuition"]).order("happened_at", { ascending: false }).limit(60);
  if (error) throw error;
  return (data ?? []) as Transfer[];
}
async function readPayers(): Promise<Payer[]> {
  const [kids, fams] = await Promise.all([
    db.from("students").select("id, full_name, family_id").eq("is_active", true),
    db.from("families").select("id, name").eq("is_active", true),
  ]);
  if (kids.error) throw kids.error;
  if (fams.error) throw fams.error;
  const kidsOf = new Map<string, string[]>();
  const alone: Payer[] = [];
  for (const k of kids.data ?? []) {
    const name = String(k.full_name ?? "").trim();
    if (k.family_id) kidsOf.set(k.family_id, [...(kidsOf.get(k.family_id) ?? []), name]);
    else alone.push({ value: `s:${k.id}`, label: name, familyId: null, studentId: k.id });
  }
  const families: Payer[] = (fams.data ?? [])
    .filter((f: any) => kidsOf.has(f.id))
    .map((f: any) => ({ value: `f:${f.id}`, label: `${String(f.name ?? "").trim()} (${kidsOf.get(f.id)!.join(", ")})`, familyId: f.id, studentId: null }));
  return [...families, ...alone].sort((a, b) => a.label.localeCompare(b.label));
}

export function BankTransfers() {
  const qc = useQueryClient();
  const feed = useQuery({ queryKey: FEED_KEY, queryFn: readFeed, staleTime: 30_000, refetchInterval: 60_000, retry: false });
  const ready = !!feed.data && feed.data !== "missing";
  const list = useQuery({ queryKey: LIST_KEY, queryFn: readTransfers, enabled: ready, staleTime: 30_000, refetchInterval: 60_000, retry: false });
  const payers = useQuery({ queryKey: PAYERS_KEY, queryFn: readPayers, enabled: ready && (list.data?.length ?? 0) > 0, staleTime: 5 * 60_000, retry: false });
  const [code, setCode] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [makeError, setMakeError] = useState<string | null>(null);
  const [showAside, setShowAside] = useState(false);
  const [askNew, setAskNew] = useState(false);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: FEED_KEY });
    qc.invalidateQueries({ queryKey: LIST_KEY });
    qc.invalidateQueries({ queryKey: ["fix-it", "payment-gaps"] });
  };

  const makeCode = async () => {
    setMaking(true);
    setMakeError(null);
    try {
      const { data, error } = await db.rpc("bank_feed_make_key");
      if (error) throw error;
      setCode(String(data));
      refresh();
    } catch (e) {
      setMakeError(errText(e));
    } finally {
      setMaking(false);
    }
  };

  if (feed.isLoading || feed.data === "missing" || (!feed.data && !feed.isError)) return null;
  if (feed.isError) {
    return (
      <Section title="Bank transfers" description="Money parents send to the school's Techcombank account." divided>
        <p className="text-sm text-hec-ink-soft">The bank connection could not be checked: {errText(feed.error)}. Press Check again.</p>
      </Section>
    );
  }
  const f = feed.data as FeedStatus;
  const waiting = (list.data ?? []).filter((t) => t.state === "new");
  const aside = (list.data ?? []).filter((t) => t.state === "not_tuition");

  return (
    <Section
      title="Bank transfers"
      description="Money parents send to the school's Techcombank account arrives here by itself. Check who paid and press Record payment."
      divided
    >
      {!f.connected || code ? (
        <Setup code={code} making={making} error={makeError} onMake={makeCode} connected={f.connected} />
      ) : (
        <Surface padding="sm" className="mb-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge tone={f.last_transfer_at ? "success" : "neutral"}>{f.last_transfer_at ? "Connected" : "Waiting for the first transfer"}</StatusBadge>
            <span className="text-hec-ink-soft">
              {f.last_transfer_at ? `Last transfer arrived ${when(f.last_transfer_at)}.` : "Send 1,000 ₫ to the account to test it. It should appear here within a minute or two."}
            </span>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setAskNew(true)} disabled={making}>
              Make a new code
            </Button>
          </div>
        </Surface>
      )}

      {list.isError ? (
        <p className="text-sm text-hec-ink-soft">The transfers could not be read: {errText(list.error)}. Press Check again.</p>
      ) : waiting.length === 0 && f.connected ? (
        <p className="text-sm text-hec-ink-soft">No transfers waiting. Every one that came in has been recorded or set aside.</p>
      ) : (
        <ul className="space-y-3">
          {waiting.map((t) => (
            <li key={t.id}><TransferCard t={t} payers={payers.data ?? []} payersLoading={payers.isLoading} onDone={refresh} /></li>
          ))}
        </ul>
      )}

      {aside.length ? (
        <div className="mt-4">
          <Button size="sm" variant="ghost" onClick={() => setShowAside((v) => !v)}>
            {showAside ? "Hide" : "Show"} {aside.length} set aside as not school fees
          </Button>
          {showAside ? (
            <ul className="mt-2 space-y-2">
              {aside.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{formatVND(t.amount)}</span>
                  <span className="text-hec-ink-soft">{when(t.happened_at)}: {t.content || "no message"}</span>
                  <Button size="sm" variant="outline" onClick={async () => { await db.rpc("bank_transfer_set_aside", { p_id: t.id, p_not_tuition: false }); refresh(); }}>
                    It is school fees
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <ConfirmDestructiveDialog
        open={askNew}
        onOpenChange={setAskNew}
        title="Make a new code?"
        description="The old code stops working at once. SePay cannot send transfers here until you paste the new code there."
        keepLabel="Keep the old code"
        actionLabel="Make a new code"
        busyLabel="Making…"
        tone="confirm"
        onConfirm={async () => { await makeCode(); setAskNew(false); }}
      />
    </Section>
  );
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-hec-md border border-hec-line bg-hec-raised px-2 py-1 text-xs">{value}</code>
        <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 2000); }}>
          {done ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
          {done ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

function Setup({ code, making, error, onMake, connected }: { code: string | null; making: boolean; error: string | null; onMake: () => void; connected: boolean }) {
  return (
    <Surface padding="sm" className="mb-4 space-y-3">
      <div className="flex items-center gap-2">
        <Landmark aria-hidden="true" className="h-5 w-5 text-hec-ink-soft" />
        <p className="font-medium">{connected && code ? "Your new code" : "Connect your Techcombank account (once)"}</p>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Sign up at <a className="underline" href="https://my.sepay.vn" target="_blank" rel="noreferrer">my.sepay.vn</a> and add your Techcombank account. Choose the balance message (SMS) way.</li>
        <li>SePay gives you a phone number. Call Techcombank or visit a branch and ask them to send balance messages to that number too. Say it is for balance messages only, not for OTP codes.</li>
        <li>Press Make the code below. In SePay, open Webhooks, add one for money in ("Tiền vào"), paste the address and choose API Key, then paste the code.</li>
        <li>Send 1,000 ₫ to the account. It should appear on this page within a minute or two.</li>
      </ol>
      {code ? (
        <div className="space-y-3">
          <CopyLine label="Address to paste into SePay" value={INFLOW_URL} />
          <CopyLine label="Code (API Key). Copy it now: it is shown only once." value={code} />
        </div>
      ) : (
        <div className="space-y-2">
          <CopyLine label="Address to paste into SePay" value={INFLOW_URL} />
          <Button size="sm" onClick={onMake} disabled={making} aria-busy={making || undefined}>
            {making ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
            {making ? "Making…" : "Make the code"}
          </Button>
        </div>
      )}
      {error ? <p className="text-sm text-hec-danger" role="status">The code could not be made: {error}</p> : null}
    </Surface>
  );
}

function TransferCard({ t, payers, payersLoading, onDone }: { t: Transfer; payers: Payer[]; payersLoading: boolean; onDone: () => void }) {
  const guess = t.suggest_family_id ? `f:${t.suggest_family_id}` : t.suggest_student_id ? `s:${t.suggest_student_id}` : "";
  const [who, setWho] = useState(guess);
  const months = useMemo(() => {
    const at = new Date(t.happened_at);
    return [...new Set([t.suggest_month, hanoiMonth(at), hanoiMonth(at, 1), hanoiMonth(at, -1)].filter(Boolean) as string[])];
  }, [t.happened_at, t.suggest_month]);
  const [month, setMonth] = useState(months[0]);
  const [busy, setBusy] = useState<"record" | "aside" | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const payer = payers.find((p) => p.value === who) ?? null;

  const record = async () => {
    if (!payer) return;
    setBusy("record");
    setNote(null);
    const memo = `Techcombank${t.content ? `: ${t.content}` : ""}`.slice(0, 500);
    let said: string | null = null;
    try {
      // The transfer's id is the payment's key: sent again, it is recorded once.
      const { error } = payer.familyId
        ? await supabase.functions.invoke("smart-family-payment", {
          body: { familyId: payer.familyId, amount: t.amount, method: "Bank Transfer", occurredAt: new Date(t.happened_at).toISOString(), memo, month, leftoverHandling: "credit_next_bill", idempotencyKey: t.id },
        })
        : await supabase.functions.invoke("record-payment", {
          body: { studentId: payer.studentId, month, kind: "payment", amount: t.amount, method: "Bank Transfer", occurredAt: new Date(t.happened_at).toISOString(), memo, idempotencyKey: t.id },
        });
      if (error) said = await functionErrorMessage(error, "No clear answer from the server");
    } catch (e) {
      said = errText(e);
    }
    // Whatever the answer said, the server decides whether the payment with this id now exists.
    try {
      const { data, error } = await db.rpc("bank_transfer_recorded", { p_id: t.id, p_family: payer.familyId, p_student: payer.studentId, p_month: month });
      if (error) throw error;
      if (data?.ok) {
        setNote({ ok: true, text: `Recorded for ${payer.label}, ${monthWords(month)}.` });
        onDone();
      } else {
        setNote({ ok: false, text: `Not recorded. ${said ?? "The payment did not go in."} Nothing was paid twice: press Record payment again when ready.` });
      }
    } catch (e) {
      setNote({ ok: false, text: `${said ? `${said} ` : ""}Could not check whether it went in (${errText(e)}). Press Record payment again: it cannot be recorded twice.` });
    } finally {
      setBusy(null);
    }
  };

  const setAside = async () => {
    setBusy("aside");
    try {
      const { error } = await db.rpc("bank_transfer_set_aside", { p_id: t.id, p_not_tuition: true });
      if (error) throw error;
      onDone();
    } catch (e) {
      setNote({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  };

  const select = "h-9 min-w-0 rounded-md border border-input bg-background px-2 text-sm";
  return (
    <Surface padding="sm" className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-base font-semibold">{formatVND(t.amount)}</span>
        <span className="text-sm text-hec-ink-soft">{when(t.happened_at)}</span>
      </div>
      <p className="break-words text-sm">
        <span className="text-hec-ink-soft">The parent wrote: </span>{t.content ? `"${t.content}"` : "nothing"}
      </p>
      <p className="text-sm text-hec-ink-soft">
        {t.suggest_why ? `Looks like ${payers.find((p) => p.value === guess)?.label ?? "a payer below"}: ${t.suggest_why}` : "No guess for who paid. Pick the family or child."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`who-${t.id}`}>Who paid</label>
        <select id={`who-${t.id}`} className={`${select} max-w-[22rem] flex-1`} value={who} onChange={(e) => setWho(e.target.value)} disabled={busy !== null || payersLoading}>
          <option value="">{payersLoading ? "Loading families…" : "Who paid?"}</option>
          {payers.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <label className="sr-only" htmlFor={`month-${t.id}`}>For which month</label>
        <select id={`month-${t.id}`} className={select} value={month} onChange={(e) => setMonth(e.target.value)} disabled={busy !== null}>
          {months.map((m) => <option key={m} value={m}>{monthWords(m)}</option>)}
        </select>
        <Button size="sm" onClick={record} disabled={!payer || busy !== null} aria-busy={busy === "record" || undefined}>
          {busy === "record" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
          {busy === "record" ? "Recording…" : "Record payment"}
        </Button>
        <Button size="sm" variant="ghost" onClick={setAside} disabled={busy !== null}>Not school fees</Button>
      </div>
      {note ? <p role="status" className={note.ok ? "text-sm" : "text-sm text-hec-danger"}>{note.text}</p> : null}
    </Surface>
  );
}
