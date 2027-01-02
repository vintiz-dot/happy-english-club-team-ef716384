/**
 * This month's tuition for one child (the family hub at `/`).
 *
 * Aurelia FAM-HOME: presentation only. The call, its body and every figure are
 * exactly as before (calculate-tuition, displayed as given); amounts are now
 * `Money`, the box is the Aurelia `Surface`, and a failed read is said as a
 * failure instead of "No tuition data available". No retry button is added:
 * a retry would be a second calculate-tuition call, and that function saves
 * the bill on every call, so the person reopens the page instead.
 */
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Award, AlertCircle, ReceiptText } from "lucide-react";
import { format } from "date-fns";
import { InvoiceDownloadButton } from "@/components/invoice/InvoiceDownloadButton";
import { EmptyState, ErrorState, Money, SkeletonCard, StatusBadge, Surface } from "@/components/aurelia";
import { functionErrorMessage } from "@/lib/functionError";
import { cn } from "@/lib/utils";

interface TuitionData {
  baseAmount: number;
  discounts: Array<{
    name: string;
    type: string;
    value: number;
    amount: number;
    isSiblingWinner?: boolean;
    appliedToClass?: string;
  }>;
  totalDiscount: number;
  totalAmount: number;
  sessionCount: number;
  siblingState?: {
    status: 'assigned' | 'pending' | 'none';
    percent: number;
    reason?: string;
    isWinner: boolean;
    winnerClassId?: string;
  } | null;
}

function Title({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex min-w-0 items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
      <ReceiptText className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
      <span className="min-w-0 whitespace-normal break-words">{children}</span>
    </h2>
  );
}

export function TuitionCard({ studentId }: { studentId: string }) {
  const [currentMonth, setCurrentMonth] = useState<TuitionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [waitBody, setWaitBody] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (studentId) {
      loadTuition();
    }
  }, [studentId]);

  const loadTuition = async () => {
    try {
      setLoading(true);
      setFailed(false);
      setWaitBody(null);
      const month = format(new Date(), "yyyy-MM");

      // Call calculate-tuition to get accurate data with carry-in balance
      const { data, error } = await supabase.functions.invoke('calculate-tuition', {
        body: { studentId, month }
      });

      if (error) {
        const status = (error as { context?: { status?: number } })?.context?.status ?? null;
        const message = await functionErrorMessage(error, "This month's tuition could not be loaded");
        if (status === 429) setWaitBody(message);
        throw new Error(message);
      }

      if (data) {
        setCurrentMonth({
          baseAmount: data.baseAmount ?? 0,
          discounts: data.discounts ?? [],
          totalDiscount: data.totalDiscount ?? 0,
          totalAmount: data.totalAmount ?? 0,
          sessionCount: data.sessionCount ?? 0,
          siblingState: data.siblingState,
        });
      }
    } catch (error: any) {
      setFailed(true);
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <SkeletonCard figure lines={3} label="Loading this month's tuition" />;
  }

  if (!currentMonth) {
    return (
      <Surface tone="plain" padding="md" className="space-y-4">
        <Title>Tuition</Title>
        {failed ? (
          <ErrorState
            title="This month's tuition could not be loaded"
            body={waitBody ?? "This is a connection problem, not an empty bill. Nothing was changed. Open the page again to retry."}
          />
        ) : (
          <EmptyState compact kind="none" title="No tuition data available" body="There is no figure for this month yet." />
        )}
      </Surface>
    );
  }

  return (
    <Surface tone="plain" padding="md" className="space-y-6">
      <div className={cn("flex flex-wrap items-start justify-between gap-3")}>
        <div className={cn("min-w-0 space-y-1")}>
          <Title>Tuition - {format(new Date(), "MMMM yyyy")}</Title>
          <p className="text-hec-small tabular-nums text-hec-ink-soft">{currentMonth.sessionCount} sessions this month</p>
        </div>
        <InvoiceDownloadButton
          studentId={studentId}
          month={format(new Date(), "yyyy-MM")}
          variant="outline"
          size="sm"
        />
      </div>

      {currentMonth.siblingState && (
        currentMonth.siblingState.status === 'assigned' && currentMonth.siblingState.isWinner ? (
          <div className="flex items-start gap-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3">
            <Award className={cn("mt-0.5 h-5 w-5 shrink-0 text-hec-ink-soft")} aria-hidden />
            <div className={cn("min-w-0 flex-1")}>
              <p className={cn("text-hec-small font-medium text-hec-ink")}>Sibling Discount Recipient ({currentMonth.siblingState.percent}%)</p>
              <p className={cn("text-hec-caption text-hec-ink-soft")}>
                You have the lowest tuition among siblings
                {currentMonth.siblingState.winnerClassId && ' - Applied to highest-tuition class'}
              </p>
            </div>
          </div>
        ) : currentMonth.siblingState.status === 'pending' ? (
          <div className="flex items-start gap-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3">
            <AlertCircle className={cn("mt-0.5 h-5 w-5 shrink-0 text-hec-warn")} aria-hidden />
            <div className={cn("min-w-0 flex-1")}>
              <p className={cn("text-hec-small font-medium text-hec-warn")}>
                Sibling Discount Pending
              </p>
              <p className={cn("text-hec-caption text-hec-ink")}>
                Requires ≥2 siblings with tuition this month
              </p>
            </div>
          </div>
        ) : null
      )}

      <dl className="space-y-2 text-hec-body text-hec-ink">
        <div className={cn("flex items-baseline justify-between gap-4 text-hec-small")}>
          <dt className={cn("min-w-0 text-hec-ink-soft")}>Base Amount</dt>
          <dd className={cn("shrink-0 font-medium text-hec-ink")}><Money amount={currentMonth.baseAmount} /></dd>
        </div>

        {currentMonth.discounts.length > 0 && (
          <>
            <div className={cn("flex items-start justify-between gap-4 text-hec-small")}>
              <dt className={cn("min-w-0 text-hec-ink-soft")}>Discounts</dt>
              <dd className={cn("min-w-0 space-y-1 text-right")}>
                {currentMonth.discounts.map((discount, idx) => (
                  <div key={idx} className={cn("text-hec-caption tabular-nums text-hec-ink")}>
                    {discount.name}:{" "}
                    {/* the figure as given, with the minus sign this card has always printed before it */}
                    <span className="whitespace-nowrap">-<Money amount={discount.amount} /></span>
                    <StatusBadge tone="neutral" icon={null} className="ml-2 whitespace-nowrap tabular-nums text-hec-ink">
                      {discount.type === 'percent' ? `${discount.value}%` : <Money amount={discount.value} />}
                    </StatusBadge>
                    {discount.isSiblingWinner && discount.appliedToClass && (
                      <span className={cn("mt-0.5 block text-hec-caption text-hec-ink-soft")}>
                        Applied to one class only
                      </span>
                    )}
                  </div>
                ))}
              </dd>
            </div>

            <div className={cn("flex items-baseline justify-between gap-4 border-t border-hec-line pt-2 text-hec-small")}>
              <dt className={cn("min-w-0 text-hec-ink-soft")}>Total Discount</dt>
              <dd className={cn("shrink-0 font-medium text-hec-ink")}>
                <span className="whitespace-nowrap">-<Money amount={currentMonth.totalDiscount} /></span>
              </dd>
            </div>
          </>
        )}

        <div className={cn("flex items-baseline justify-between gap-4 border-t-2 border-hec-ink pt-3 text-hec-ink")}>
          <dt className={cn("min-w-0 text-hec-body font-semibold")}>Total Due</dt>
          <dd className={cn("shrink-0 text-hec-h1 font-semibold")}><Money amount={currentMonth.totalAmount} /></dd>
        </div>
      </dl>
    </Surface>
  );
}
