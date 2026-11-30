import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CircleCheck, Clock, FileText, Loader2, UserCheck, type LucideIcon } from "lucide-react";
import { Section, SkeletonRows } from "@/components/aurelia";
import { ConfirmApply, Notice } from "@/components/admin/reports/checkParts";
import { formatVND } from "@/lib/money";
import { functionErrorMessage } from "@/lib/functionError";
import { functionRefusalText } from "@/lib/moneyGuard";
import { manageSession } from "@/components/admin/session-guard/api";
import { approveClosedBill } from "@/components/admin/reports/approveClosedBill";
import { keepAsCharged, type CheckProblems } from "@/hooks/useCheckProblems";
import { monthName, type Problem, type ProblemAction } from "@/lib/checkProblems";
import { CHECKS_ORDER } from "@/lib/copy/payrollReports";

/**
 * The top of Reports > Checks: every problem the red badge counts, each with what is wrong,
 * why it matters, the figures that show it and the buttons that fix it. The badge is the
 * length of this list (useCheckProblems), so a number in the menu always has its rows here.
 * The list is shown in the order buildProblems gives it and is never counted or filtered here.
 * The cards under it stay as the full detail of each check.
 */
const AREA: Record<Problem["area"], { word: string; icon: LucideIcon }> = {
  bill: { word: "Bill", icon: FileText },
  change: { word: "Change not finished", icon: Clock },
  attendance: { word: "Attendance", icon: UserCheck },
};

/**
 * `primary`: only the first problem on the screen gets a filled button (R2 m10:
 * three dark buttons in view). Every other card's actions are outline. Display only.
 */
function ProblemCard({ p, busy, run, primary = false, position }: { p: Problem; busy: string | null; run: (p: Problem, a: ProblemAction, reason?: string) => Promise<void>; primary?: boolean; position: number }) {
  const [reason, setReason] = useState("");
  const [approving, setApproving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const mine = busy?.startsWith(p.key + "#");
  const approve = p.actions.find((a) => a.kind === "approve_closed");
  const area = AREA[p.area];
  const AreaIcon = area.icon;

  const label = (a: ProblemAction): string => {
    switch (a.kind) {
      case "save_bill": return `Save the ${monthName(a.month)} bill`;
      case "approve_closed": return `Approve today's figure (${formatVND(a.row.newTotal)})`;
      case "keep_closed": return "Keep as charged";
      case "finish_change": return "Finish the change";
      case "mark_present": return `Mark ${a.studentName} present`;
      case "open": return a.label;
    }
  };

  return (
    <li className="space-y-4 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 sm:p-6">
      <div className="flex min-w-0 items-start gap-3">
        {/* Its place in the order to work them (the list is an <ol>, so a screen reader hears it too). */}
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-hec-line-strong text-hec-small font-semibold tabular-nums text-hec-ink"
        >
          {position}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 text-hec-caption font-semibold uppercase tracking-wider text-hec-ink-soft">
            <AreaIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
            {area.word}
          </div>
          <h3 className="min-w-0 whitespace-normal break-words text-hec-body font-semibold text-hec-ink">{p.title}</h3>
        </div>
      </div>

      <p className="text-hec-small text-hec-ink">
        <span className="font-medium">Why it matters: </span>
        {p.why}
      </p>

      <dl className="grid gap-x-4 gap-y-1 rounded-hec-md bg-hec-sunken p-3 text-hec-small sm:grid-cols-[max-content_1fr]">
        {p.evidence.map((e) => (
          <div key={e.label} className="contents">
            <dt className="text-hec-ink-soft">{e.label}</dt>
            <dd className="tabular-nums text-hec-ink sm:text-right">{e.value}</dd>
          </div>
        ))}
      </dl>

      {p.reasons.length > 0 && (
        <div className="text-hec-small text-hec-ink">
          <div className="font-medium">What changed since it was charged</div>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {p.reasons.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </div>
      )}

      <p className="text-hec-small text-hec-ink">
        <span className="font-medium">What to do: </span>
        {p.fix}
      </p>

      {approving && approve && approve.kind === "approve_closed" && (
        <div className="space-y-3">
          <label htmlFor={`reason-${p.key}`} className="block text-hec-small font-medium text-hec-ink">Why should the bill change? (recorded on the bill)</label>
          <Textarea id={`reason-${p.key}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Write the reason" />
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button className="min-h-hec-target" disabled={!!busy || reason.trim().length < 3} onClick={() => setConfirming(true)}>
              {mine ? <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" /> : null}
              {mine ? "Working..." : "Approve with this reason"}
            </Button>
            <Button className="min-h-hec-target" variant="ghost" disabled={!!busy} onClick={() => setApproving(false)}>Close without approving</Button>
          </div>
          <ConfirmApply
            open={confirming}
            onOpenChange={setConfirming}
            title={`Charge ${formatVND(approve.row.newTotal)} for ${monthName(approve.row.month)}?`}
            description={
              <>
                <p>
                  {approve.row.name}'s closed bill changes from {formatVND(approve.row.savedTotal)} to {formatVND(approve.row.newTotal)}.
                  The {formatVND(approve.row.paid)} already recorded stays; the difference becomes credit or a balance owed.
                </p>
                <p>Your reason is recorded on the bill with your name: "{reason.trim()}".</p>
              </>
            }
            keepLabel="Keep the bill as charged"
            actionLabel="Change the bill"
            busyLabel="Working..."
            onConfirm={() => run(p, approve, reason.trim())}
          />
        </div>
      )}

      {!approving && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {p.actions.map((a, i) =>
            a.kind === "open" ? (
              <Button key={i} variant="ghost" asChild className="min-h-hec-target">
                <Link to={a.href}>{a.label}</Link>
              </Button>
            ) : (
              <Button
                key={i}
                variant={primary && i === 0 ? "default" : "outline"}
                disabled={!!busy}
                onClick={() => (a.kind === "approve_closed" ? setApproving(true) : run(p, a))}
                className="min-h-hec-target gap-2"
              >
                {busy === `${p.key}#${a.kind}` && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />}
                {busy === `${p.key}#${a.kind}` ? "Working..." : label(a)}
              </Button>
            ),
          )}
        </div>
      )}
    </li>
  );
}

export function ProblemsList({ checks }: { checks: CheckProblems }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [shown, setShown] = useState(20);
  // "Check again" after a check could not run: the same refresh a fix runs
  // (the hook's own query keys), nothing else.
  const [rechecking, setRechecking] = useState(false);
  // The last answer a fix button got, in words, beside the toast that carries it.
  const [answer, setAnswer] = useState<{ tone: "success" | "info" | "warning" | "error"; text: string } | null>(null);
  const say = {
    success: (text: string) => { toast.success(text); setAnswer({ tone: "success", text }); },
    info: (text: string) => { toast.info(text); setAnswer({ tone: "info", text }); },
    warning: (text: string) => { toast.warning(text); setAnswer({ tone: "warning", text }); },
    error: (text: string) => { toast.error(text); setAnswer({ tone: "error", text }); },
  };

  const refresh = () =>
    Promise.all(
      [["tuition-bill-gaps"], ["tuition-bill-check-run"], ["pending-change-bills"], ["attendance-evidence-gaps"], ["closed-bill-verdicts"], ["admin-tuition-list"]].map(
        (queryKey) => queryClient.invalidateQueries({ queryKey }),
      ),
    );

  const run = async (p: Problem, a: ProblemAction, reason?: string) => {
    setBusy(`${p.key}#${a.kind}`);
    try {
      if (a.kind === "save_bill") {
        const { data, error } = await supabase.functions.invoke("calculate-tuition", { body: { studentId: a.studentId, month: a.month } });
        if (error) throw new Error(await functionErrorMessage(error, "The bill was not saved"));
        if (data?.error) throw new Error(data.error);
        if (data?.held) say.info(data.held.message ?? "The bill is held as charged; it was not changed.");
        else say.success(`Saved: ${formatVND(Number(data?.totalAmount ?? 0))} to pay for ${monthName(a.month)}.`);
      } else if (a.kind === "approve_closed") {
        const r = await approveClosedBill(a.row, reason ?? "");
        if (r.changed) say.success(`${a.row.name}, ${monthName(a.row.month)}: now ${formatVND(r.total)}`);
        else say.info(r.message);
      } else if (a.kind === "keep_closed") {
        keepAsCharged(a.keepKey);
        say.success("Kept as charged. It comes back here only if the figures change again.");
      } else if (a.kind === "finish_change") {
        let status: string | undefined;
        if (a.changeKind === "money") {
          const { data, error } = await supabase.functions.invoke("guarded-change-refresh", { body: { action: "refresh", override_id: a.overrideId } });
          if (error) throw new Error(await functionErrorMessage(error, "refused"));
          status = data?.tuition?.status;
        } else {
          const res = await manageSession<{ tuition?: { status?: string } }>("refresh-tuition", { override_id: a.overrideId });
          if (!res.ok) throw new Error(res.error.message);
          status = res.data.tuition?.status;
        }
        if (status === "refreshed" || status === "none") say.success("Finished: every bill it touches is worked out again.");
        else say.warning(`Not finished: ${status ?? "no answer"}`);
      } else if (a.kind === "mark_present") {
        const { data, error } = await supabase.functions.invoke("mark-attendance", {
          body: { sessionId: a.sessionId, studentId: a.studentId, status: "Present" },
        });
        if (error) throw new Error(await functionRefusalText(error, "The mark could not be saved"));
        if (data?.error) throw new Error(data.error);
        if (a.currentStatus === "Excused") {
          // Excused was not billed; Present is. Work the bill out again, as this admin.
          const { data: bill, error: billError } = await supabase.functions.invoke("calculate-tuition", { body: { studentId: a.studentId, month: a.month } });
          if (billError || bill?.error) say.warning(`${a.studentName} marked present; the ${monthName(a.month)} bill could not be refreshed. Use "Save the bill" when it shows here.`);
          else if (bill?.held || bill?.tuitionFrozen) say.info(`${a.studentName} marked present. The ${monthName(a.month)} bill is closed or frozen, so it stays as charged.`);
          else say.success(`${a.studentName} marked present, and the ${monthName(a.month)} bill worked out again.`);
        } else {
          say.success(`${a.studentName} marked present.`);
        }
      }
    } catch (e: any) {
      say.error(e?.message || "That did not work");
    } finally {
      setBusy(null);
      await refresh();
    }
  };

  const section = (title: ReactNode, description: ReactNode, body: ReactNode) => (
    <Section title={title} description={description} divided={false}>
      {body}
    </Section>
  );

  if (checks.isLoading && checks.total === 0) {
    return section("Problems", `Checking ${checks.scope}...`, <SkeletonRows rows={3} figure={false} label={`Checking ${checks.scope}`} />);
  }

  const answerLine = answer && (
    <Notice tone={answer.tone === "success" ? "success" : answer.tone === "info" ? "neutral" : "warn"} alert={answer.tone === "error"}>
      <p>{answer.text}</p>
    </Notice>
  );

  // A check that could not run is a note, never a number, and never a clean bill of health:
  // the all-clear appears only when every check ran and found nothing.
  const incomplete = checks.notes.length > 0;
  const checkAgain = () => {
    setRechecking(true);
    void refresh().finally(() => setRechecking(false));
  };
  // Warn, not a neutral note: the list may be missing problems (R5 m12).
  const couldNotRun = incomplete && (
    <Notice tone="warn">
      <p className="font-medium">
        {checks.notes.length === 1 ? "One check could not run" : "Some checks could not run"}, so this is not a full answer:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        {checks.notes.map((n) => <li key={n}>{n}</li>)}
      </ul>
      <div className="pt-2">
        <Button variant="outline" className="min-h-hec-target w-full gap-2 sm:w-auto" disabled={rechecking || !!busy} onClick={checkAgain}>
          {rechecking && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />}
          {rechecking ? "Checking again..." : "Check again"}
        </Button>
      </div>
    </Notice>
  );

  if (checks.total === 0 && incomplete) {
    return section(
      "No problems found so far",
      `Checked ${checks.scope}. The checks that ran found nothing; the ones named below did not run, so they may still hold problems.`,
      <div className="space-y-4">
        {couldNotRun}
        {answerLine}
      </div>,
    );
  }

  if (checks.total === 0) {
    return section(
      "No problems",
      undefined,
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-hec-lg border border-hec-line bg-hec-surface p-4 sm:p-6">
          <CircleCheck aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-hec-leaf" />
          <div className="min-w-0 space-y-1">
            <p className="font-display text-hec-h2 font-medium text-hec-ink">Nothing needs you</p>
            <p className="text-hec-small text-hec-ink-soft">
              Checked {checks.scope}. Every check ran. Every bill, change and mark in that range is as it should be.
            </p>
          </div>
        </div>
        {answerLine}
      </div>,
    );
  }

  const headline = incomplete
    ? checks.total === 1 ? "1 problem found so far" : `${checks.total} problems found so far`
    : checks.total === 1 ? "1 problem needs you" : `${checks.total} problems need you`;

  return section(
    // Polite, so a refresh that finds the same count is not announced as an alarm again (R5 Accessibility).
    <span role="status">{headline}</span>,
    `${CHECKS_ORDER} Each problem says why it matters, shows the figures, and has the button that fixes it; the first is the one to start with.`,
    <div className="space-y-4">
      {couldNotRun}
      {answerLine}
      <ol className="space-y-4" aria-label={`${checks.total} problem${checks.total === 1 ? "" : "s"}, in the order to work them`}>
        {checks.problems.slice(0, shown).map((p, index) => (
          <ProblemCard key={p.key} p={p} busy={busy} run={run} primary={index === 0} position={index + 1} />
        ))}
      </ol>
      {checks.problems.length > shown && (
        <Button variant="ghost" className="min-h-hec-target" onClick={() => setShown((n) => n + 20)}>
          Show more ({checks.problems.length - shown} left)
        </Button>
      )}
    </div>,
  );
}
