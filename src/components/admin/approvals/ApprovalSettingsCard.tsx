import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState, Section, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { ReasonField } from "@/components/admin/session-guard/Fields";
import { checkReason, cleanReason, REASON_MIN } from "@/lib/sessionGuard";
import { approvalErrorText, isApprovalRequired, settingsLoosen, type ApprovalSettings } from "@/lib/approvals";
import { approvalStatus, requestApproval, setApprovalSettings } from "./api";
import { formatVND } from "@/lib/money";

/**
 * The approval setting (D4 step 4). Ships OFF; while off nothing waits for a
 * second administrator. Switching on and tightening apply at once (switching
 * on needs two administrators); switching off or loosening while on is sent
 * to the other administrator. The database enforces all of it; this card
 * only shows the setting and sends the change.
 */
export function ApprovalSettingsCard() {
  const qc = useQueryClient();
  const { data: st, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["change-approval-status"],
    queryFn: async () => {
      const r = await approvalStatus();
      if ("error" in r) throw r.error;
      return r.data;
    },
  });
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const inFlight = useRef(false);
  const s: ApprovalSettings | null = st?.settings ?? null;

  const change = async (patch: Partial<ApprovalSettings>) => {
    if (!s || inFlight.current || !checkReason(reason, REASON_MIN).ok) return;
    inFlight.current = true;
    setBusy(true);
    setMsg(null);
    try {
      const why = cleanReason(reason);
      const r = await setApprovalSettings(patch, why);
      if ("error" in r) {
        if (isApprovalRequired(r.error.code, r.error.detail)) {
          const q = await requestApproval("settings", "set_change_approval_settings", { patch, reason: why }, null);
          setMsg("error" in q ? approvalErrorText(q.error.code, q.error.detail) : "Sent to the other administrator: it changes when they approve.");
        } else {
          setMsg(approvalErrorText(r.error.code, r.error.detail));
        }
      } else {
        setMsg("Saved.");
        setReason("");
      }
      void refetch();
      void qc.invalidateQueries({ queryKey: ["change-approvals"] });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const reasonOk = checkReason(reason, REASON_MIN).ok;
  const turnOff = s ? { ...s, enabled: false } : null;
  return (
    <Section
      divided={false}
      size="md"
      title="Second administrator for big money changes"
      description={
        <>
          When this is on, a change that corrects a confirmed month, reaches a closed payroll month, unfreezes a bill, carries pay
          forward, or reaches settled bills of {s?.min_families ?? 3}+ families or {formatVND(Number(s?.min_paid_vnd ?? 5000000))}+
          paid waits until another administrator approves it. The person who asks can never approve it themselves.
        </>
      }
    >
      <div className="space-y-3 text-hec-small">
        {isLoading && <SkeletonRows rows={2} label="Loading the approval setting" />}
        {error && (
          <ErrorState
            title="The setting could not be read"
            body="If the approval step of the database update is not applied yet, approval is simply not there. Nothing was changed."
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        )}
        {st && s && (
          <>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge tone={st.enabled ? "success" : "neutral"}>{st.enabled ? "On" : "Off"}</StatusBadge>
              {st.rolled_back && <StatusBadge tone="warn">Rolled back: reads as off</StatusBadge>}
              <StatusBadge tone="neutral" icon={null}>{st.admin_count} administrator{st.admin_count === 1 ? "" : "s"}</StatusBadge>
              {st.pending > 0 && <StatusBadge tone="warn">{st.pending} waiting</StatusBadge>}
              <StatusBadge tone="neutral" icon={null}>Requests expire after {Math.round(s.expiry_hours / 24)} days</StatusBadge>
              <StatusBadge tone="neutral" icon={null}>{s.solo_release_after_hours ? `Asker may do it alone after ${s.solo_release_after_hours} h` : "Never done alone"}</StatusBadge>
            </div>
            {!st.can_switch_on && !st.enabled && (
              <p className="text-hec-ink-soft">It can be switched on only with two administrators{st.installed ? "" : ", once the approval step is installed"}.</p>
            )}
            <ReasonField label="Why are you changing this? (required)" value={reason} onChange={setReason} min={REASON_MIN} disabled={busy} />
            <div className="flex flex-wrap gap-2">
              {!st.enabled ? (
                <Button className="min-h-11" disabled={busy || !reasonOk || !st.can_switch_on} onClick={() => change({ enabled: true })}>
                  {busy && <Loader2 className="animate-spin" aria-hidden="true" />} Switch on
                </Button>
              ) : (
                <Button variant="outline" className="min-h-11" disabled={busy || !reasonOk} onClick={() => change({ enabled: false })}>
                  {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {turnOff && settingsLoosen(s, turnOff) ? "Ask the other administrator to switch it off" : "Switch off"}
                </Button>
              )}
            </div>
            <details className="text-hec-caption text-hec-ink-soft">
              <summary className="cursor-pointer">If the school is left with one administrator</summary>
              <p className="mt-1 break-words">The owner can switch it off in the SQL editor: <code>{st.off_statement}</code></p>
              <p className="mt-1">Administrators now: check the list on the day it is switched on; a second login held by the same person defeats the rule.</p>
            </details>
          </>
        )}
        {msg && <p role="status" className="break-words font-medium">{msg}</p>}
      </div>
    </Section>
  );
}
