import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Check, X, Minus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useIvory } from "@/hooks/useIvory";

interface PendingTransaction {
  id: string;
  student_id: string;
  type: string;
  points_impact: number;
  cash_impact: number;
  note: string | null;
  student_name?: string;
}

interface EconomyActionsProps {
  classId: string;
  pendingTransactions: PendingTransaction[];
}

export function EconomyActions({ classId, pendingTransactions }: EconomyActionsProps) {
  const queryClient = useQueryClient();
  const ivory = useIvory();

  const processMutation = useMutation({
    mutationFn: async ({ txId, status }: { txId: string; status: "approved" | "rejected" }) => {
      // One transaction on the server, keyed by the request
      // (economy_process, 20261117130000): the request is claimed, the
      // points move as a ledger row, the cash moves, or none of it does. A
      // request already handled (two teachers, a double click, a retry) is
      // refused, and spending may not take a month below zero.
      const { error } = await supabase.rpc("economy_process" as never, { p_tx: txId, p_status: status } as never);
      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      toast.success(status === "approved" ? "Request approved" : "Request rejected");
      queryClient.invalidateQueries({ queryKey: ["economy-pending", classId] });
      queryClient.invalidateQueries({ queryKey: ["class-board"] });
      queryClient.invalidateQueries({ queryKey: ["economy-cash-data"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to process transaction");
    },
  });

  if (pendingTransactions.length === 0) return null;

  return (
    <div className="space-y-2">
      {pendingTransactions.map((tx) => (
        <div key={tx.id} className={ivory
          ? "flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-hec-md border border-hec-line bg-hec-sunken text-hec-small text-hec-ink"
          : "flex items-center gap-2 p-2 rounded-lg bg-warning/10 border border-warning/30 text-xs"}>
          <div className={ivory ? "min-w-[10rem] flex-1 self-center" : "flex-1 min-w-0"}>
            <span className={ivory ? "font-medium whitespace-normal break-words hyphens-none" : "font-medium"}>{tx.student_name}</span>
            <span className={ivory ? "text-hec-ink-soft ml-1" : "text-muted-foreground ml-1"}>
              {tx.type === "convert_to_cash" ? `asks to withdraw ${tx.cash_impact} cash units` :
               tx.type === "deposit_cash" ? `asks to deposit ${Math.abs(tx.cash_impact)} cash units` :
               `spend ${Math.abs(tx.cash_impact)} cash units`}
            </span>
          </div>
          {ivory ? (
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                onClick={() => processMutation.mutate({ txId: tx.id, status: "approved" })}
                disabled={processMutation.isPending}
                aria-label={`Approve ${tx.student_name}'s request`}
              >
                <Check className="h-4 w-4" aria-hidden /> Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => processMutation.mutate({ txId: tx.id, status: "rejected" })}
                disabled={processMutation.isPending}
                aria-label={`Reject ${tx.student_name}'s request`}
              >
                <X className="h-4 w-4" aria-hidden /> Reject
              </Button>
            </div>
          ) : (
            <>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 text-green-600 hover:bg-green-100"
                onClick={() => processMutation.mutate({ txId: tx.id, status: "approved" })}
                disabled={processMutation.isPending}
              >
                <Check className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 text-red-500 hover:bg-red-100"
                onClick={() => processMutation.mutate({ txId: tx.id, status: "rejected" })}
                disabled={processMutation.isPending}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

// Quick Log Spend component for teacher to deduct cash inline
interface LogSpendProps {
  studentId: string;
  classId: string;
  studentName: string;
  cashOnHand: number;
}

export function LogSpendButton({ studentId, classId, studentName, cashOnHand }: LogSpendProps) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const ivory = useIvory();

  const handleSpend = async () => {
    if (amount < 1 || amount > cashOnHand) return;
    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      // Create approved spend transaction immediately
      const { error: txError } = await supabase
        .from("economy_transactions")
        .insert({
          student_id: studentId,
          class_id: classId,
          type: "spend_cash" as any,
          points_impact: 0,
          cash_impact: -amount,
          status: "approved" as any,
          processed_by: user?.id,
          note: `Teacher logged spend of ${amount} cash`,
        });

      if (txError) throw txError;

      // Update cash_on_hand
      await supabase
        .from("students")
        .update({ cash_on_hand: Math.max(0, cashOnHand - amount) })
        .eq("id", studentId);

      toast.success(`Deducted ${amount} cash units from ${studentName}`);
      queryClient.invalidateQueries({ queryKey: ["economy-cash-data"] });
      queryClient.invalidateQueries({ queryKey: ["class-board"] });
      setOpen(false);
      setAmount(1);
    } catch (err: any) {
      toast.error(err.message || "Failed to log spend");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        className={ivory ? "text-hec-ink-soft hover:text-hec-ink" : "h-6 w-6 text-red-500 hover:bg-red-100"}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        title="Log a spend"
        aria-label={ivory ? `Log spend for ${studentName}` : undefined}
      >
        <Minus className={ivory ? "h-5 w-5" : "h-3.5 w-3.5"} />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xs" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle className={ivory ? "break-words" : undefined}>Log a spend for {studentName}</DialogTitle>
            <DialogDescription>Takes cash units off their cash on hand now. It is class play money, not tuition.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <p className={ivory ? "text-hec-small text-hec-ink-soft" : "text-sm text-muted-foreground"}>Cash on hand: <strong className={ivory ? "tabular-nums text-hec-ink" : undefined}>{cashOnHand}</strong> cash units</p>
            <Label htmlFor="log-spend-amount" className={ivory ? undefined : "sr-only"}>Cash units to deduct</Label>
            <Input
              id="log-spend-amount"
              inputMode="numeric"
              type="number"
              min={1}
              max={cashOnHand}
              value={amount}
              onChange={(e) => setAmount(parseInt(e.target.value) || 1)}
              onKeyDown={(e) => e.key === "Enter" && handleSpend()}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button onClick={handleSpend} disabled={submitting || amount < 1 || amount > cashOnHand} variant={ivory ? "default" : "destructive"}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" aria-hidden /> : <Minus className="h-4 w-4 mr-1" aria-hidden />}
              {submitting ? "Deducting..." : `Deduct ${amount} cash units`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
