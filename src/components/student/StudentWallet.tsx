import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowDownToLine, ArrowUpFromLine, History } from "lucide-react";
import { ErrorState, SkeletonCard, StatusBadge } from "@/components/aurelia";
import { WithdrawModal } from "./WithdrawModal";
import { DepositModal } from "./DepositModal";
import { StudentLedger } from "./StudentLedger";

interface StudentWalletProps {
  studentId: string;
  classId: string;
  className: string;
  totalPoints: number;
  economyMode: boolean;
  pointsToCashRate: number;
}

export function StudentWallet({ studentId, classId, className, totalPoints, economyMode, pointsToCashRate }: StudentWalletProps) {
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

  const potentialCash = Math.floor(totalPoints / pointsToCashRate);

  return (
    <>
      <section
        aria-label={`My bank, ${className}`}
        className="hec-page-enter space-y-4 rounded-hec-lg border border-hec-line bg-hec-surface p-4 shadow-hec-1"
      >
        <div>
          <h3 className="whitespace-normal break-words text-hec-h2 font-display font-medium text-hec-ink">My bank: {className}</h3>
          <p className="text-hec-caption text-hec-ink-soft">Class play money. It is not tuition and it has nothing to do with school fees.</p>
        </div>

        {cashQuery.isLoading ? (
          <SkeletonCard label="Loading your bank" />
        ) : cashQuery.isError ? (
          <ErrorState
            title="Your bank could not be loaded"
            body="Your points and cash are safe. Nothing was changed."
            onRetry={() => { void cashQuery.refetch(); }}
            retrying={cashQuery.isFetching}
          />
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-4">
              <div className="border-t border-hec-line pt-3">
                <dt className="text-hec-caption text-hec-ink-soft">Points</dt>
                <dd className="whitespace-nowrap text-hec-figure font-semibold tabular-nums text-hec-ink">{totalPoints}</dd>
                <dd className="text-hec-caption text-hec-ink-soft">points earned</dd>
              </div>
              <div className="border-t border-hec-line pt-3">
                <dt className="text-hec-caption text-hec-ink-soft">Cash on hand</dt>
                <dd className="whitespace-nowrap text-hec-figure font-semibold tabular-nums text-hec-ink">{cashOnHand}</dd>
                <dd className="text-hec-caption text-hec-ink-soft">cash units</dd>
              </div>
            </dl>

            <p className="text-hec-caption tabular-nums text-hec-ink-soft">
              Rate: {pointsToCashRate} points = 1 cash unit
              {potentialCash > 0 && `. You can withdraw up to ${potentialCash} cash units.`}
            </p>

            {pendingCount > 0 && (
              <StatusBadge tone="neutral">
                {pendingCount} request{pendingCount > 1 ? "s" : ""} waiting for your teacher
              </StatusBadge>
            )}

            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
              <Button
                variant="default"
                onClick={() => setShowWithdraw(true)}
                disabled={potentialCash < 1}
                className="gap-1"
              >
                <ArrowDownToLine className="h-4 w-4" aria-hidden />
                <span>Withdraw</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowDeposit(true)}
                className="gap-1"
              >
                <ArrowUpFromLine className="h-4 w-4" aria-hidden />
                <span>Deposit</span>
              </Button>
              <Button
                variant="ghost"
                onClick={() => setShowLedger(true)}
                className="gap-1"
              >
                <History className="h-4 w-4" aria-hidden />
                <span>History</span>
              </Button>
            </div>
            {potentialCash < 1 && (
              <p className="text-hec-caption text-hec-ink-soft">Withdraw opens when you have at least {pointsToCashRate} points.</p>
            )}
          </>
        )}
      </section>

      <WithdrawModal
        open={showWithdraw}
        onOpenChange={setShowWithdraw}
        studentId={studentId}
        classId={classId}
        totalPoints={totalPoints}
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
