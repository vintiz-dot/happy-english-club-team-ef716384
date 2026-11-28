import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ErrorState, Section, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { ConfirmApply, Notice, Step } from "@/components/admin/reports/checkParts";
import { MonthPicker } from "@/components/MonthPicker";
import { dayjs } from "@/lib/date";
import { formatVND } from "@/lib/money";
import { SIBLING_SWAP_ACTION, swapLine, swapsToShow, type SwapResult } from "@/lib/siblingSwaps";

/**
 * Reports > Checks: sibling discounts the app moved to fit what a family paid
 * (owner, 24 Nov 2026).
 *
 * A family sometimes puts the sibling discount on another child than the one
 * the school's rule chose, and pays that way. When every child's payment for
 * the month is, to the dong, their bill with the discount on that other child,
 * compute-sibling-discounts moves it there and saves the bills. It does that
 * every hour for the month that is open (refresh-month-bills); an older month
 * is checked from here. This screen decides nothing: it shows what the
 * function did (audit_log) and asks it to check a month.
 */

const monthLabel = (m?: string) => (m ? dayjs(`${m}-01`).format("MMMM YYYY") : "");

function Line({ r, when }: { r: SwapResult; when?: string }) {
  const line = swapLine(r);
  return (
    <li className="space-y-1 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-hec-ink">{r.family_name ?? "Family"}</span>
        <span className="text-hec-small text-hec-ink-soft">{monthLabel(r.month)}</span>
        {line.tone === "done" && <StatusBadge tone="success">Moved</StatusBadge>}
        {line.tone === "would" && <StatusBadge tone="neutral">Would move</StatusBadge>}
        {line.tone === "problem" && <StatusBadge tone="danger">Needs you</StatusBadge>}
        {when && <span className="text-hec-caption tabular-nums text-hec-ink-soft">{dayjs(when).format("D MMM YYYY, HH:mm")}</span>}
      </div>
      <div className="text-hec-small text-hec-ink">{line.headline}{r.percent ? `, ${r.percent}%` : ""}</div>
      {line.bills.map((b, i) => (
        <div key={i} className="text-hec-small text-hec-ink-soft">
          {b.student_name ?? "Child"}: bill <span className="whitespace-nowrap tabular-nums">{formatVND(b.was)}</span> to{" "}
          <span className="whitespace-nowrap tabular-nums text-hec-ink">{formatVND(b.now)}</span>, paid{" "}
          <span className="whitespace-nowrap tabular-nums">{formatVND(b.paid)}</span>
        </div>
      ))}
      {line.problems.map((p, i) => (
        <div key={i} className="text-hec-small text-hec-danger">{p}</div>
      ))}
    </li>
  );
}

export function SiblingSwaps() {
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(dayjs().subtract(1, "month").format("YYYY-MM"));
  const [busy, setBusy] = useState<"check" | "move" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [checked, setChecked] = useState<{ month: string; dryRun: boolean; results: SwapResult[] } | null>(null);

  const log = useQuery({
    queryKey: ["sibling-swaps-log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_log")
        .select("id, occurred_at, diff")
        .eq("action", SIBLING_SWAP_ACTION)
        .order("occurred_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; occurred_at: string; diff: SwapResult | null }>;
    },
  });

  const run = async (dryRun: boolean) => {
    setBusy(dryRun ? "check" : "move");
    try {
      const { data, error } = await supabase.functions.invoke("compute-sibling-discounts", {
        body: { month, swapByPayments: true, dryRun },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.reason || data?.error || "The check did not run");
      if (data.swapByPayments !== true) {
        throw new Error("The sibling function on the server is older than this screen: it has not been deployed yet.");
      }
      const results = swapsToShow(data.results as SwapResult[]);
      setChecked({ month, dryRun, results });
      if (!dryRun) {
        await queryClient.invalidateQueries({ queryKey: ["sibling-swaps-log"] });
        await queryClient.invalidateQueries({ queryKey: ["admin-tuition-list"] });
        toast.success(`${monthLabel(month)}: ${results.filter((r) => r.status === "swapped").length} sibling discount(s) moved`);
      }
    } catch (e: any) {
      toast.error(e?.message || "The check did not run");
    } finally {
      setBusy(null);
    }
  };

  const wouldMove = checked?.dryRun ? checked.results.filter((r) => r.status === "would_swap").length : 0;

  const moveLabel = `Move ${wouldMove} and save the bills`;

  return (
    <Section
      title="Sibling discounts moved to fit the payments"
      description="A family sometimes puts the sibling discount on the other child and pays that way. When every child's payment for a month is exactly their bill with the discount on that other child, the app moves the discount there for that month and saves the bills. It does this by itself every hour for the open month; check an older month here."
    >
      <div className="space-y-8">
        <Step n={1} title="Check a month (changes nothing)">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <MonthPicker value={month} onChange={(m) => { setMonth(m); setChecked(null); }} maxMonth={dayjs().format("YYYY-MM")} minMonth="2025-08" />
            <Button onClick={() => run(true)} disabled={busy !== null} variant="outline" className="min-h-hec-target gap-2">
              {busy === "check" && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />}
              Check {monthLabel(month)}
            </Button>
          </div>

          {checked && (
            <div className="space-y-2">
              <p className="text-hec-small text-hec-ink-soft">
                {checked.results.length === 0
                  ? `${monthLabel(checked.month)}: no family paid as if the discount were on another child.`
                  : checked.dryRun
                    ? `${monthLabel(checked.month)}: nothing has been changed yet.`
                    : `${monthLabel(checked.month)}: done.`}
              </p>
              {checked.results.length > 0 && (
                <ul className="divide-y divide-hec-line rounded-hec-md border border-hec-line bg-hec-surface px-4">
                  {checked.results.map((r, i) => <Line key={i} r={r} />)}
                </ul>
              )}
            </div>
          )}
        </Step>

        {wouldMove > 0 && checked?.month === month && (
          <Step n={2} title="Move the discounts">
            <p className="text-hec-small text-hec-ink-soft">Nothing moves until you confirm.</p>
            <Button onClick={() => setConfirming(true)} disabled={busy !== null} className="min-h-hec-target gap-2">
              {busy === "move" && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />}
              {moveLabel}
            </Button>
            <ConfirmApply
              open={confirming}
              onOpenChange={setConfirming}
              title={`${moveLabel} for ${monthLabel(month)}?`}
              description={
                <>
                  <p>
                    The sibling discount moves to the other child for {monthLabel(month)} in {wouldMove} {wouldMove === 1 ? "family" : "families"}, and the bills
                    that change are saved so each equals what was paid.
                  </p>
                  <p>Each move is written to the audit log. A family whose changing bill is locked is skipped.</p>
                </>
              }
              keepLabel="Do not move them"
              actionLabel={moveLabel}
              busyLabel="Moving..."
              onConfirm={() => run(false)}
            />
          </Step>
        )}

        <div className="space-y-3">
          <h3 className="text-hec-body font-semibold text-hec-ink">Moved so far</h3>
          {log.isLoading ? (
            <SkeletonRows rows={3} figure={false} label="Reading the moves so far" />
          ) : log.isError ? (
            <ErrorState
              title="The list of moves could not be read"
              body="This does not mean nothing has moved."
              onRetry={() => { void log.refetch(); }}
              retrying={log.isFetching}
            />
          ) : (log.data ?? []).length === 0 ? (
            <Notice tone="neutral">
              <p>Nothing has been moved yet.</p>
            </Notice>
          ) : (
            <ul className="divide-y divide-hec-line rounded-hec-md border border-hec-line bg-hec-surface px-4">
              {(log.data ?? []).map((row) => <Line key={row.id} r={row.diff ?? {}} when={row.occurred_at} />)}
            </ul>
          )}
        </div>
      </div>
    </Section>
  );
}
