import { useId, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Section, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { ReasonField } from "@/components/admin/session-guard/Fields";
import { checkReason, cleanReason, formatClock, formatDay, REASON_MIN } from "@/lib/sessionGuard";
import {
  approvalErrorText,
  decidedText,
  expiryWords,
  reasonSentence,
  RPC_WORDS,
  sortQueue,
  STATUS_WORDS,
  type ApprovalKind,
  type ApprovalQueueRow,
} from "@/lib/approvals";
import {
  acknowledgeReleased,
  approveRequest,
  loadQueue,
  previewRequest,
  refreshApprovedBills,
  rejectRequest,
  releaseOwnRequest,
  requestApproval,
  withdrawRequest,
  type ApprovalError,
} from "./api";
import { formatVND } from "@/lib/money";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";

const db = supabase as any;

async function loadAll() {
  const [rows, me] = await Promise.all([loadQueue(), supabase.auth.getUser()]);
  const ids = [...new Set(rows.flatMap((r) => [r.requested_by, r.decided_by]).filter(Boolean))] as string[];
  const names: Record<string, string> = {};
  if (ids.length) {
    const { data } = await db.from("profiles").select("id, display_name").in("id", ids);
    for (const p of data ?? []) names[p.id] = p.display_name || "an administrator";
  }
  return { rows, names, me: me.data.user?.id ?? null };
}

/**
 * Changes waiting for a second administrator (D4 step 4), and what happened
 * to the earlier ones. Reads change_approval_queue (admins only, RLS) on the
 * signed-in admin's client. Every decision is one RPC: the database checks
 * who may decide (never the one who asked), recomputes the change and refuses
 * a stale one. Nothing waits here while approval is switched off.
 */
export function ApprovalInbox({ kinds, title = "Waiting for a second administrator" }: { kinds?: ApprovalKind[]; title?: string }) {
  const { data, isLoading, error, refetch, isFetching } = useQuery({ queryKey: ["change-approvals"], queryFn: loadAll, staleTime: 10_000 });
  const decidedId = useId();
  const rows = useMemo(() => sortQueue((data?.rows ?? []).filter((r) => !kinds || kinds.includes(r.kind))), [data, kinds]);
  // C2 (R5 Minor): the list titled "Waiting" opened on a decided request. Waiting requests come first, on their own;
  // decided ones follow under "Decided", in the queue's own order (a change done alone and not read yet first).
  const pendingRows = rows.filter((r) => r.status === "pending");
  const decidedRows = rows.filter((r) => r.status !== "pending");
  const waiting = pendingRows.length;

  return (
    <Section
      divided={false}
      size="md"
      title={title}
      description={
        <>
          A change that needs a second administrator waits here, unchanged, until another administrator approves it.
          {data ? ` ${waiting} waiting.` : ""}
        </>
      }
    >
      {isLoading ? (
        <SkeletonRows rows={3} label="Loading approvals" />
      ) : error ? (
        <ErrorState
          title="The approvals list could not be read"
          body="If the approval step of the database update is not applied yet, there is nothing to show. Nothing was changed."
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : data && rows.length === 0 ? (
        <EmptyState kind="none" compact title="Nothing is waiting for approval" body="Nothing has been sent for approval." />
      ) : data ? (
        <div className="space-y-6">
          {pendingRows.length > 0 ? (
            <ul className="space-y-3" aria-label="Waiting for approval">
              {pendingRows.map((r) => (
                <RequestItem key={r.request_id} row={r} names={data.names} me={data.me} onChanged={() => void refetch()} />
              ))}
            </ul>
          ) : (
            <p className="text-hec-small text-hec-ink-soft">Nothing is waiting for approval now.</p>
          )}
          {decidedRows.length > 0 ? (
            <section aria-labelledby={decidedId} className="space-y-3 border-t border-hec-line pt-4">
              <h3 id={decidedId} className="text-hec-body font-medium text-hec-ink">Decided</h3>
              <ul className="space-y-3" aria-label="Decided requests">
                {decidedRows.map((r) => (
                  <RequestItem key={r.request_id} row={r} names={data.names} me={data.me} onChanged={() => void refetch()} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}

function RequestItem({ row, names, me, onChanged }: { row: ApprovalQueueRow; names: Record<string, string>; me: string | null; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const when = `${formatDay(row.created_at) ?? ""} ${formatClock(row.created_at) ?? ""}`.trim();
  const asker = row.requested_by === me ? "you" : names[row.requested_by] ?? "an administrator";
  const unread = row.released_alone && !row.acknowledged && row.requested_by !== me;
  // Who decided and when, as plain words (C2, R5 Minor: a person's name drawn as a badge).
  const decidedWhen = row.decided_at ? `${formatDay(row.decided_at) ?? ""} ${formatClock(row.decided_at) ?? ""}`.trim() : "";
  const decider = row.decided_by ? (row.decided_by === me ? "you" : names[row.decided_by] ?? "an administrator") : null;
  const decidedLine =
    row.status !== "pending" && (decidedWhen || decider)
      ? `Decided${decidedWhen ? ` ${decidedWhen}` : ""}${decider ? ` by ${decider}` : ""}.`
      : null;
  return (
    <li className="rounded-hec-lg border border-hec-line">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-start gap-3 rounded-hec-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block break-words text-hec-small font-medium text-hec-ink">{RPC_WORDS[row.rpc] ?? row.rpc}{row.batch ? ` (${row.preview?.items?.length ?? "several"} items)` : ""}</span>
          <span className="block break-words text-hec-caption text-hec-ink-soft">Asked {when} by {asker}. {reasonSentence(row.reasons, row.preview?.approval?.thresholds)}</span>
          {decidedLine ? <span className="block break-words text-hec-caption text-hec-ink-soft">{decidedLine}</span> : null}
          <span className="flex flex-wrap gap-1.5">
            <StatusBadge tone={row.status === "pending" ? "warn" : "neutral"}>{STATUS_WORDS[row.status] ?? row.status}</StatusBadge>
            {row.status === "pending" && <StatusBadge tone="neutral">{expiryWords(row.expires_at)}</StatusBadge>}
            {row.released_alone && <StatusBadge tone={unread ? "danger" : "neutral"}>{unread ? "Done alone, please read" : "Done alone"}</StatusBadge>}
          </span>
        </span>
      </button>
      {open && <RequestDetail id={`${id}-body`} row={row} me={me} onChanged={onChanged} />}
    </li>
  );
}

function RequestDetail({ id, row, me, onChanged }: { id: string; row: ApprovalQueueRow; me: string | null; onChanged: () => void }) {
  const qc = useQueryClient();
  const { data: look, isLoading, isError: lookFailed, refetch, isFetching: lookFetching } = useQuery({
    queryKey: ["change-approval", row.request_id],
    queryFn: async () => {
      const r = await previewRequest(row.request_id);
      if ("error" in r) throw r.error;
      return r.data;
    },
  });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [billsLeft, setBillsLeft] = useState(false);
  const inFlight = useRef(false);
  /** Set when the last refusal was "the figures changed" (token_stale / HC011). */
  const staleRefusal = useRef(false);

  /** Runs one decision. Resolves to the server's refusal in words, or null when it was done. */
  const act = async (fn: () => Promise<{ data: any } | { error: ApprovalError }>, done: (d: any) => string, inDialog = false): Promise<string | null> => {
    if (inFlight.current) return "Another decision on this request is still being sent. Wait for it, then try again.";
    inFlight.current = true;
    staleRefusal.current = false;
    setBusy(true);
    setMsg(null);
    let refusal: string | null = null;
    try {
      const r = await fn();
      if ("error" in r) {
        refusal = approvalErrorText(r.error.code, r.error.detail);
        staleRefusal.current = r.error.code === "token_stale" || r.error.code === "HC011" || r.error.sqlstate === "HC011";
        setMsg(refusal);
        // A refusal changed nothing. Inside a confirmation the row stays on screen so the dialog can explain it;
        // otherwise the list is refreshed as before (the request may no longer be waiting).
        void refetch();
        if (!inDialog) { onChanged(); void qc.invalidateQueries(); }
      } else {
        setMsg(done(r.data));
        onChanged();
        void refetch();
        void qc.invalidateQueries();
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    return refusal;
  };

  /** The same decision behind a named confirmation: the dialog stays open and says it when the server refused. */
  const confirmed = async (fn: () => Promise<{ data: any } | { error: ApprovalError }>, done: (d: any) => string) => {
    const refusal = await act(fn, done, true);
    if (refusal) throw new Error(refusal);
  };
  const [confirmFor, setConfirmFor] = useState<"reject" | "release" | "withdraw" | null>(null);
  // QA-ENGINEERING-2 Major: "Do it alone" sends the token of the figures the admin saw when the confirmation opened,
  // never a newer one fetched behind the open dialog. A stale refusal closes the dialog (below) so the fresh figures
  // are read before anything is confirmed again.
  const [releaseToken, setReleaseToken] = useState<string | null | undefined>(undefined);
  const what = RPC_WORDS[row.rpc] ?? row.rpc;

  const items: any[] = look?.now?.items ?? [];
  const noteOk = checkReason(note, REASON_MIN).ok;
  return (
    <div id={id} className="space-y-3 border-t border-hec-line p-3 text-hec-small">
      {isLoading && <p className="text-hec-ink-soft" role="status">Working out the change as it stands now...</p>}
      {lookFailed && (
        <ErrorState
          title="The change could not be worked out"
          body="Nothing was changed. Try again."
          onRetry={() => void refetch()}
          retrying={lookFetching}
        />
      )}
      {look && (
        <>
          <section aria-label="The change now" className="space-y-1.5">
            <h4 className="font-semibold">The change, worked out again now</h4>
            {look.stale && (
              <p role="status" className="rounded-hec-md border border-hec-line bg-hec-sunken p-2">
                Something it reaches has changed since it was asked for, so it can no longer be approved as it is.
                {row.requested_by === me ? " Ask again from the change's screen." : ""}
              </p>
            )}
            <ul className="space-y-1">
              {items.map((it, k) => (
                <li key={`${it.target_key}-${k}`} className="break-words rounded-hec-md border border-hec-line p-2">
                  {it.target_key}: level {it.tier}
                  {it.plan?.refresh_pairs?.length ? `, ${it.plan.refresh_pairs.length} bill(s) to work out again` : ""}
                </li>
              ))}
            </ul>
            {look.now?.approval?.totals && (
              <p className="text-hec-caption text-hec-ink-soft">
                Reaches {String(look.now.approval.totals.families)} famil(ies) with settled bills and {formatVND(Number(look.now.approval.totals.paid_vnd ?? 0))} recorded (with the same person's last 24 hours).
              </p>
            )}
            {look.error && <p className="text-hec-caption text-hec-ink-soft">It could not be worked out now ({look.error.code}).</p>}
          </section>

          {look.can_approve && (
            <section aria-label="Approve" className="space-y-2">
              <ReasonField label="Note (optional)" help="What you checked." value={note} onChange={setNote} min={0} disabled={busy} />
              <Button className="min-h-11 w-full sm:w-auto" disabled={busy || !look.token}
                onClick={() => act(() => approveRequest(row.request_id, look.token, note.trim() ? cleanReason(note) : null),
                  (d) => { const t = decidedText(d?.decision, d?.tuition); setBillsLeft(t.billsLeft); return t.text; })}>
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                Approve and make the change
              </Button>
            </section>
          )}
          {look.can_reject && (
            <section aria-label="Reject" className="space-y-2">
              {!look.can_approve && <ReasonField label="Why not (required to reject)" value={note} onChange={setNote} min={REASON_MIN} disabled={busy} />}
              <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy || !noteOk}
                onClick={() => setConfirmFor("reject")}>
                Reject{noteOk ? "" : " (write why first)"}
              </Button>
            </section>
          )}
          {look.can_release && (
            <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy}
              onClick={() => { setReleaseToken(look?.token); setConfirmFor("release"); }}>
              Do it alone (the other administrator is away)
            </Button>
          )}
          {look.can_withdraw && (
            <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy}
              onClick={() => setConfirmFor("withdraw")}>
              Withdraw my request
            </Button>
          )}
          {look.needs_acknowledgement && (
            <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy}
              onClick={() => act(() => acknowledgeReleased(row.request_id, null), () => "Marked as read.")}>
              I have read this
            </Button>
          )}
          {row.status === "applied" && (row.kind === "session" || (row.kind === "money" && row.rpc !== "carry_payroll_adjustments")) && (
            <section aria-label="Bills" className="space-y-1">
              {billsLeft && <p role="alert" className="text-hec-small">Until its bills are worked out again, families may see a bill that does not include this change.</p>}
              <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy}
                onClick={() => act(() => refreshApprovedBills(row.request_id),
                  (d) => { const t = decidedText(null, d?.tuition); setBillsLeft(t.billsLeft); return t.text; })}>
                Work out the bills again
              </Button>
            </section>
          )}
          {(row.status === "stale" || row.status === "expired") && row.requested_by === me && <AskAgain row={row} onDone={(t) => { setMsg(t); onChanged(); }} />}
          {row.requested_by === me && row.status === "pending" && !look.can_release && (
            <p className="text-hec-caption text-hec-ink-soft">You asked for this; another administrator approves it.</p>
          )}
        </>
      )}
      {msg && <p role="status" className="break-words font-medium">{msg}</p>}
      <ConfirmDestructiveDialog
        open={confirmFor === "reject"}
        onOpenChange={(o) => { if (!o) setConfirmFor(null); }}
        title={`Reject "${what}"?`}
        description="The change is not made and the person who asked is told it was rejected. Your reason is kept with the request."
        keepLabel="Keep it waiting"
        actionLabel="Reject the change"
        busyLabel="Rejecting..."
        onConfirm={() => confirmed(() => rejectRequest(row.request_id, cleanReason(note)), () => "Rejected: nothing was changed.")}
      />
      <ConfirmDestructiveDialog
        open={confirmFor === "release"}
        onOpenChange={(o) => { if (!o) setConfirmFor(null); }}
        title={`Make "${what}" without a second administrator?`}
        description="This skips the second approval because the other administrator is away. The change is made now, it is recorded as done alone, and the other administrator must read it."
        keepLabel="Wait for the other administrator"
        actionLabel="Make the change alone"
        busyLabel="Making the change..."
        onConfirm={async () => {
          const r = await act(() => releaseOwnRequest(row.request_id, releaseToken),
            (d) => { const t = decidedText(d?.decision, d?.tuition, true); setBillsLeft(t.billsLeft); return t.text; }, true);
          if (r === null) return;
          if (staleRefusal.current) {
            // The figures changed since the dialog opened: close it so the admin reads the new ones first.
            staleRefusal.current = false;
            setConfirmFor(null);
            return;
          }
          throw new Error(r);
        }}
      />
      <ConfirmDestructiveDialog
        open={confirmFor === "withdraw"}
        onOpenChange={(o) => { if (!o) setConfirmFor(null); }}
        title={`Withdraw your request for "${what}"?`}
        description="Nothing is changed. The request leaves the waiting list and you would have to ask again."
        keepLabel="Keep my request"
        actionLabel="Withdraw the request"
        busyLabel="Withdrawing..."
        onConfirm={() => confirmed(() => withdrawRequest(row.request_id), () => "Withdrawn: nothing was changed.")}
      />
    </div>
  );
}

/** "Ask again" for a single money change: a fresh preview, then the same request with its new token. */
function AskAgain({ row, onDone }: { row: ApprovalQueueRow; onDone: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const { data: req } = useQuery({
    queryKey: ["change-approval-params", row.request_id],
    queryFn: async () => {
      const { data, error } = await db.from("change_approval_requests").select("params").eq("id", row.request_id).maybeSingle();
      if (error) throw error;
      return data?.params ?? null;
    },
    enabled: row.rpc === "money_change_checked",
  });
  if (row.rpc !== "money_change_checked") {
    return <p className="text-hec-caption text-hec-ink-soft">To ask again, make the change again from its screen: it is checked afresh.</p>;
  }
  const again = async () => {
    if (!req) return;
    setBusy(true);
    try {
      const { data: plan, error } = await db.rpc("money_change_preview", { p_entity: req.entity, p_op: req.op, p_args: req.args });
      if (error) { onDone(approvalErrorText(String(error.code ?? ""), error.details)); return; }
      const r = await requestApproval("money", "money_change_checked", req, plan?.token ?? null);
      onDone("error" in r ? approvalErrorText(r.error.code, r.error.detail) : "Asked again: it waits for a second administrator.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy || !req} onClick={() => again()}>
      Ask again with today's figures
    </Button>
  );
}
