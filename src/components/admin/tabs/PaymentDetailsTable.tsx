import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, RowItem, RowList, SkeletonRows, Table, Tbody, Td, TdNum, Th, Thead, Tr } from "@/components/aurelia";
import { formatVND } from "@/lib/money";
import { format } from "date-fns";
import { dayjs } from "@/lib/date";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getAvatarUrl } from "@/lib/avatars";

interface PaymentDetailsTableProps {
  selectedMonth: string;
}

export function PaymentDetailsTable({ selectedMonth }: PaymentDetailsTableProps) {
  const { data: payments, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["recorded-payments", selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("id, recorded_payment, updated_at, student_id, students(full_name, avatar_url)")
        .eq("month", selectedMonth)
        .gt("recorded_payment", 0)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
  });

  const totalPayments = payments?.reduce((sum, p) => sum + (p.recorded_payment || 0), 0) || 0;
  const monthLabel = dayjs(`${selectedMonth}-01`).format("MMMM YYYY");

  const initials = (name?: string) =>
    name?.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase();
  const avatar = (payment: any) => (
    <Avatar className="h-8 w-8 ring-1 ring-hec-line">
      <AvatarImage
        src={getAvatarUrl(payment.students?.avatar_url) || undefined}
        alt=""
        className="object-cover"
      />
      <AvatarFallback className="bg-hec-sunken text-hec-ink text-hec-caption font-medium">
        {initials(payment.students?.full_name)}
      </AvatarFallback>
    </Avatar>
  );

  if (isLoading) return <SkeletonRows rows={5} avatar label="Loading the payments recorded this month" />;
  if (isError) {
    return (
      <ErrorState
        title="The payments could not be loaded"
        body="They are unavailable, not zero."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }
  if (!payments || payments.length === 0) {
    return <EmptyState kind="none" compact title="No payment is recorded on this month's bills" body="When money is recorded on a bill for the month, it is listed here." />;
  }

  return (
    <div className="space-y-4">
      <p className="max-w-prose text-hec-small text-hec-ink-soft">
        Money recorded on each bill for {monthLabel}, in VND. It can include opening balances recorded before 17 November 2026,
        which have no receipt; this is not a list of receipts (Forensic &gt; Payment trail lists those).
      </p>
      <div className="hidden sm:block">
        <Table caption={`Money recorded on each bill for ${monthLabel}`}>
          <Thead>
            <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
              <Th>Bill last updated</Th>
              <Th>Student</Th>
              <Th numeric>Recorded on the bill</Th>
            </Tr>
          </Thead>
          <Tbody>
            {payments.map((payment: any) => (
              <Tr key={payment.id}>
                <Td className="whitespace-nowrap tabular-nums">{format(new Date(payment.updated_at), "d MMM yyyy")}</Td>
                <Td>
                  <div className="flex items-center gap-3">
                    {avatar(payment)}
                    <span className="font-medium">{payment.students?.full_name}</span>
                  </div>
                </Td>
                <TdNum className="font-medium">{formatVND(payment.recorded_payment)}</TdNum>
              </Tr>
            ))}
            <Tr className="border-t-2 border-hec-ink font-semibold">
              <Td colSpan={2}>Total recorded, {monthLabel}</Td>
              <TdNum>{formatVND(totalPayments)}</TdNum>
            </Tr>
          </Tbody>
        </Table>
      </div>
      <div className="space-y-3 sm:hidden">
        <RowList>
          {payments.map((payment: any) => (
            <RowItem
              key={payment.id}
              leading={avatar(payment)}
              title={payment.students?.full_name}
              description={`Bill last updated ${format(new Date(payment.updated_at), "d MMM yyyy")}`}
              trailing={formatVND(payment.recorded_payment)}
            />
          ))}
        </RowList>
        <div className="flex items-baseline justify-between gap-4 border-t-2 border-hec-ink pt-3 font-semibold text-hec-ink">
          <span>Total recorded, {monthLabel}</span>
          <span className="whitespace-nowrap tabular-nums">{formatVND(totalPayments)}</span>
        </div>
      </div>
    </div>
  );
}
