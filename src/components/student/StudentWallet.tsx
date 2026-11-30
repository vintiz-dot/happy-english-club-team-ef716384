import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowDownToLine, ArrowUpFromLine, History } from "lucide-react";
import { ErrorState, SkeletonCard, StatusBadge } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { useCopy } from "@/lib/copy/useCopy";
import { WithdrawModal } from "./WithdrawModal";
import { DepositModal } from "./DepositModal";
import { StudentLedger } from "./StudentLedger";

interface StudentWalletProps {
  studentId: string;
  classId: string;
  className: string;
  /**
   * This class's all-time points from the home's points summary, or null while that read has not answered or has
   * failed (STU-HOME round 3, R2 finding 1): the bank then shows the figure's shape, or a dash with "could not be
   * loaded", never 0.
   */
  totalPoints: number | null;
  /** the points summary read failed (its own isError); its retry is in the progress part of the home */
  pointsFailed?: boolean;
  economyMode: boolean;
  pointsToCashRate: number;
}

export function StudentWallet({
  studentId,
  classId,
  className,
  totalPoints,
  pointsFailed = false,
  economyMode,
  pointsToCashRate,
}: StudentWalletProps) {
  const { en } = useCopy();
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showDeposit, setShowDeposit] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const queryClient = useQueryClient();

  const cashQuery = useQuery({
    queryKey: ["student-cash", studentId],
    queryFn: async () => {
      // A failed read is thrown (it used to read as a balance of 0) so the card can say so.
      const { data, error } = await supabase
        .from("students")
        .select("cash_on_hand")
        .eq("id", studentId)
        .single();
      if (error) throw error;
      return data?.cash_on_hand || 0;
    },
  });
  // Only used by the dialogs, which open from buttons that show once the cash is known (data !== undefined).
  const cashOnHand = cashQuery.data ?? 0;

  const { data: pendingCount = 0 } = useQuery({
    queryKey: ["student-pending-tx", studentId, classId],
    queryFn: async () => {
      const { count } = await supabase
        .from("economy_transactions")
        .select("id", { count: "exact", head: true })
        .eq("student_id", studentId)
        .eq("class_id", classId)
        .eq("status", "pending");
      return count || 0;
    },
  });

  if (!economyMode) return null;

  // Known only once the points summary answered: until then nothing is worked out from them (no "withdraw up to 0").
  const pointsKnown = totalPoints !== null && !pointsFailed;
  const points = pointsKnown ? (totalPoints as number) : 0;
  const potentialCash = pointsKnown ? Math.floor(points / pointsToCashRate) : 0;

  return (
    <>
      <section
        aria-label={en("wallet.title", { name: className })}
        // no entrance of its own (R2 finding 6): the wallet remounts on every tab return and teen view switch, and
        // its fade replayed each time; the home's Page carries the one entrance
        className="space-y-4 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1 sm:p-6"
      >
        <div>
          <h3 className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink">
            <Bi k="wallet.title" vars={{ name: className }} />
          </h3>
          <p className="text-hec-caption text-hec-ink-soft">
            <Bi k="wallet.note" viClassName="text-hec-caption" />
          </p>
        </div>

        {cashQuery.isLoading ? (
          <SkeletonCard label={en("wallet.loading")} />
        ) : cashQuery.isError ? (
          <ErrorState
            title={<Bi k="wallet.error" />}
            body={<Bi k="wallet.errorBody" />}
            onRetry={() => { void cashQuery.refetch(); }}
            retrying={cashQuery.isFetching}
            retryLabel={en("next.retry")}
            retryingLabel={en("next.retrying")}
          />
        ) : cashQuery.data === undefined ? (
          // The cash read has not answered and is not failing: the browser is offline and the read is paused (or it
          // has not started). Say so; the balance is not 0, it is not known yet, and no button works from a guess.
          <div role="status" className="rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-small text-hec-ink-soft">
            <p className="font-medium text-hec-ink">Cash not loaded yet</p>
            <p lang="vi" className="text-hec-caption">Chưa tải được số tiền.</p>
            <p className="mt-1">
              {cashQuery.fetchStatus === "paused"
                ? "You seem to be offline. Your cash shows here when you are back online."
                : "Your cash shows here as soon as it loads."}
            </p>
            <p lang="vi" className="text-hec-caption">
              {cashQuery.fetchStatus === "paused"
                ? "Có vẻ em đang ngoại tuyến. Số tiền sẽ hiện khi có mạng lại."
                : "Số tiền sẽ hiện ngay khi tải xong."}
            </p>
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-4">
              <div className="border-t border-hec-line pt-3">
                <dt className="text-hec-caption text-hec-ink-soft">
                  <Bi k="wallet.points" viClassName="text-hec-caption" />
                </dt>
                {pointsKnown ? (
                  <>
                    <dd className="whitespace-nowrap text-hec-figure font-semibold tabular-nums text-hec-ink">{points}</dd>
                    <dd className="text-hec-caption text-hec-ink-soft">
                      <Bi k="wallet.pointsEarned" viClassName="text-hec-caption" />
                    </dd>
                  </>
                ) : pointsFailed ? (
                  // the summary failed: a dash and the reason, never 0 (the progress part of the home has the retry)
                  <>
                    <dd aria-hidden className="whitespace-nowrap text-hec-figure font-semibold text-hec-ink-soft">
                      —
                    </dd>
                    <dd className="text-hec-caption text-hec-ink-soft">
                      <Bi k="wallet.pointsFailed" viClassName="text-hec-caption" />
                    </dd>
                  </>
                ) : (
                  // still being read: the figure's shape in the figure's place
                  <dd role="status" aria-live="polite" className="pt-1">
                    <span className="sr-only">{en("progress.loading")}</span>
                    <span aria-hidden className="hec-skeleton block h-8 w-20 rounded-hec-sm bg-hec-sunken" />
                    <span aria-hidden className="hec-skeleton mt-2 block h-3 w-24 rounded-hec-sm bg-hec-sunken" />
                  </dd>
                )}
              </div>
              <div className="border-t border-hec-line pt-3">
                <dt className="text-hec-caption text-hec-ink-soft">
                  <Bi k="wallet.cash" viClassName="text-hec-caption" />
                </dt>
                <dd className="whitespace-nowrap text-hec-figure font-semibold tabular-nums text-hec-ink">{cashOnHand}</dd>
                <dd className="text-hec-caption text-hec-ink-soft">
                  <Bi k="wallet.cashUnits" viClassName="text-hec-caption" />
                </dd>
              </div>
            </dl>

            <p className="text-hec-caption tabular-nums text-hec-ink-soft">
              <Bi k="wallet.rate" vars={{ n: pointsToCashRate }} viClassName="text-hec-caption" />
              {pointsKnown && potentialCash > 0 && (
                <>
                  {" "}
                  <Bi k="wallet.canWithdraw" vars={{ n: potentialCash }} viClassName="text-hec-caption" />
                </>
              )}
            </p>

            {pendingCount > 0 && (
              <StatusBadge tone="neutral">
                {en(pendingCount > 1 ? "wallet.pendingMany" : "wallet.pendingOne", { n: pendingCount })}
              </StatusBadge>
            )}

            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
              <Button
                variant="default"
                onClick={() => setShowWithdraw(true)}
                disabled={!pointsKnown || potentialCash < 1}
                className="h-auto min-h-hec-target gap-1 py-2"
              >
                <ArrowDownToLine className="h-4 w-4" aria-hidden />
                <Bi k="wallet.withdraw" viClassName="text-hec-caption text-current opacity-80" />
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowDeposit(true)}
                className="h-auto min-h-hec-target gap-1 py-2"
              >
                <ArrowUpFromLine className="h-4 w-4" aria-hidden />
                <Bi k="wallet.deposit" viClassName="text-hec-caption text-current opacity-80" />
              </Button>
              <Button
                variant="ghost"
                onClick={() => setShowLedger(true)}
                className="h-auto min-h-hec-target gap-1 py-2"
              >
                <History className="h-4 w-4" aria-hidden />
                <Bi k="wallet.history" viClassName="text-hec-caption text-current opacity-80" />
              </Button>
            </div>
            {pointsKnown && potentialCash < 1 && (
              <p className="text-hec-caption text-hec-ink-soft">
                <Bi k="wallet.withdrawOpens" vars={{ n: pointsToCashRate }} viClassName="text-hec-caption" />
              </p>
            )}
          </>
        )}
      </section>

      <WithdrawModal
        open={showWithdraw}
        onOpenChange={setShowWithdraw}
        studentId={studentId}
        classId={classId}
        // the dialog opens only from Withdraw, which stays off until the points are known
        totalPoints={points}
        pointsToCashRate={pointsToCashRate}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["student-cash", studentId] });
          queryClient.invalidateQueries({ queryKey: ["student-pending-tx", studentId] });
          queryClient.invalidateQueries({ queryKey: ["student-total-points", studentId] });
        }}
      />

      <DepositModal
        open={showDeposit}
        onOpenChange={setShowDeposit}
        studentId={studentId}
        classId={classId}
        cashOnHand={cashOnHand}
        pointsToCashRate={pointsToCashRate}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["student-cash", studentId] });
          queryClient.invalidateQueries({ queryKey: ["student-pending-tx", studentId] });
        }}
      />

      <StudentLedger
        open={showLedger}
        onOpenChange={setShowLedger}
        studentId={studentId}
        classId={classId}
      />
    </>
  );
}
