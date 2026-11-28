import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";
import {
  EmptyState,
  ErrorState,
  RowItem,
  RowList,
  SkeletonRows,
  StatusBadge,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";

interface StudentLedgerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentId: string;
  classId: string;
}

const typeConfig = {
  convert_to_cash: { label: "Withdrawal" },
  spend_cash: { label: "Spend" },
  deposit_cash: { label: "Deposit" },
};

const statusConfig = {
  pending: { label: "Waiting for your teacher", tone: "neutral" as const },
  approved: { label: "Approved", tone: "success" as const },
  rejected: { label: "Rejected", tone: "warn" as const },
};

/** "+5 points", "-10 points": signed as the row stores it, with the unit written out. */
const signed = (n: number, unit: string) => `${n > 0 ? "+" : ""}${n} ${unit}`;

export function StudentLedger({ open, onOpenChange, studentId, classId }: StudentLedgerProps) {
  const { data: transactions = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-ledger", studentId, classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("economy_transactions")
        .select("*")
        .eq("student_id", studentId)
        .eq("class_id", classId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
    enabled: open,
  });

  const rows = (transactions as any[]).map((tx) => {
    const typeInfo = typeConfig[tx.type as keyof typeof typeConfig] || typeConfig.convert_to_cash;
    const statusInfo = statusConfig[tx.status as keyof typeof statusConfig] || statusConfig.pending;
    return {
      tx,
      type: typeInfo.label,
      status: statusInfo,
      when: format(new Date(tx.created_at), "MMM d, yyyy h:mm a"),
      points: tx.points_impact !== 0 ? signed(tx.points_impact, "points") : "",
      cash: tx.cash_impact !== 0 ? signed(tx.cash_impact, "cash units") : "",
    };
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Transaction history</DialogTitle>
          <DialogDescription>
            Your last 50 requests in this class. Points and cash units are different things: points are what you earn, cash units are class play money.
          </DialogDescription>
        </DialogHeader>

        {/* Radix's viewport wraps content in a display:table div that grows with the row,
            which pushed the amounts past the dialog edge at 375 (R08): make it a block. */}
        <ScrollArea className="max-h-[60vh] [&>[data-radix-scroll-area-viewport]>div]:!block">
          {isLoading ? (
            <SkeletonRows rows={4} label="Loading your history" />
          ) : isError ? (
            <ErrorState
              title="Your history could not be loaded"
              body="Nothing was changed."
              onRetry={() => { void refetch(); }}
              retrying={isFetching}
            />
          ) : rows.length === 0 ? (
            <EmptyState kind="none" compact title="No transactions yet" body="Withdrawals and deposits you ask for appear here." />
          ) : (
            <>
              <div className="hidden sm:block">
                <Table caption="Your economy transactions in this class">
                  <Thead>
                    <tr>
                      <Th>When</Th>
                      <Th>What</Th>
                      <Th numeric>Points</Th>
                      <Th numeric>Cash units</Th>
                      <Th>Status</Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {rows.map((r) => (
                      <Tr key={r.tx.id}>
                        <Td className="whitespace-nowrap tabular-nums">{r.when}</Td>
                        <Td>
                          {r.type}
                          {r.tx.note ? <span className="block break-words text-hec-caption text-hec-ink-soft">{r.tx.note}</span> : null}
                        </Td>
                        <TdNum>{r.points}</TdNum>
                        <TdNum>{r.cash}</TdNum>
                        <Td><StatusBadge tone={r.status.tone}>{r.status.label}</StatusBadge></Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </div>
              <RowList className="sm:hidden">
                {rows.map((r) => (
                  <RowItem
                    key={r.tx.id}
                    title={r.type}
                    description={r.tx.note || r.when}
                    trailing={<StatusBadge tone={r.status.tone}>{r.status.label}</StatusBadge>}
                    fields={[
                      ...(r.points ? [{ label: "Points", value: r.points, numeric: true }] : []),
                      ...(r.cash ? [{ label: "Cash units", value: r.cash, numeric: true }] : []),
                      { label: "When", value: r.when },
                    ]}
                  />
                ))}
              </RowList>
            </>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
