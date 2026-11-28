/**
 * Reports > Forensic > Payment trail: every payment row of a month, each
 * traced to the bills it landed on (public.payment_bill_amounts) and to its
 * cash / bank ledger legs, beside the findings of the month's checks.
 * Read only; the same loader as Finance > Recorded (usePaymentChecks).
 */
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  EmptyState, ErrorState, FilterBar, RowItem, RowList, Section, SkeletonRows, StatusBadge, Table, Tbody, Td, TdNum, Th, Thead, Tr,
} from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { formatVND } from "@/lib/money";
import { CHECK_INFO, ledgerByPayment } from "@/lib/finance/paymentChecks";
import { usePaymentChecks } from "@/hooks/usePaymentChecks";
import { PaymentChecksPanel, SEVERITY_BADGE } from "@/components/admin/finance/PaymentChecksPanel";
import { monthOptions } from "./ExecutiveReport";

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function ForensicPaymentTrail() {
  const [month, setMonth] = useState(() => dayjs().tz().format("YYYY-MM"));
  const [search, setSearch] = useState("");
  const q = usePaymentChecks(month);
  const d = q.data?.month === month ? q.data : undefined;

  const rows = useMemo(() => {
    if (!d?.payments) return [];
    const onBills = new Map<string, { month: string; amount: number }[]>();
    for (const r of d.billAmounts ?? []) onBills.set(r.payment_id, [...(onBills.get(r.payment_id) ?? []), { month: r.month, amount: Number(r.amount) }]);
    const ledger = d.cashLegs && d.knownPaymentIds ? ledgerByPayment(d.cashLegs, d.knownPaymentIds).legsByPayment : null;
    const flagsByPayment = new Map<string, string[]>();
    for (const f of d.checks.findings) if (f.paymentId) flagsByPayment.set(f.paymentId, [...(flagsByPayment.get(f.paymentId) ?? []), f.kind]);
    const needle = search.trim().toLowerCase();
    return d.payments
      .map((p) => {
        const legs = ledger?.get(p.id.toLowerCase());
        const historical = p.source === "historical";
        const ledgerState = historical ? "opening balance (no legs by design)" : !ledger ? "not checked" : !legs ? "missing" : legs.net === Number(p.amount) ? "matches" : `differs (${formatVND(legs.net)})`;
        return { p, name: d.names.get(p.student_id) ?? "Unknown student", bills: onBills.get(p.id) ?? [], ledgerState, flags: flagsByPayment.get(p.id) ?? [] };
      })
      .filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.p.id.startsWith(needle))
      .sort((a, b) => a.p.occurred_at.localeCompare(b.p.occurred_at));
  }, [d, search]);

  const exportCsv = () => {
    const head = ["occurred_at", "student", "amount_vnd", "method", "source", "on_bills", "ledger", "flags", "payment_id"];
    const lines = rows.map((r) => [
      r.p.occurred_at, r.name, r.p.amount, r.p.method, r.p.source,
      r.bills.map((b) => `${b.month}:${b.amount}`).join(" "), r.ledgerState, r.flags.join(" "), r.p.id,
    ].map(csvCell).join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `payment-trail-${month}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const total = rows.reduce((s, r) => s + (r.p.source === "historical" ? 0 : Number(r.p.amount)), 0);

  const monthLabel = dayjs(`${month}-01`).format("MMMM YYYY");
  const monthId = "trail-month";

  type TrailRow = (typeof rows)[number];
  const whenOf = (r: TrailRow) =>
    r.p.source === "historical" ? <span className="text-hec-ink-soft">before 17 Nov 2026</span> : dayjs(r.p.occurred_at).tz().format("DD MMM HH:mm");
  // A historical row is an opening balance, never cash received: said in words, not only in a badge.
  const howOf = (r: TrailRow) =>
    r.p.source === "historical" ? (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge tone="neutral">Opening balance</StatusBadge>
        <span className="text-hec-caption text-hec-ink-soft">not cash received</span>
      </span>
    ) : (
      r.p.method
    );
  const onBillsOf = (r: TrailRow) =>
    r.bills.length === 0 ? (
      <span className="text-hec-ink-soft">none (credit / leftover)</span>
    ) : (
      r.bills.map((b) => (
        <div key={b.month}>{dayjs(`${b.month}-01`).format("MMM YYYY")}: <span className="whitespace-nowrap">{formatVND(b.amount)}</span></div>
      ))
    );
  const ledgerOf = (r: TrailRow) => {
    const tone = r.ledgerState === "matches" ? "success" : r.ledgerState.startsWith("opening") || r.ledgerState === "not checked" ? "neutral" : "danger";
    return <StatusBadge tone={tone} className="whitespace-normal text-left">Ledger: {r.ledgerState}</StatusBadge>;
  };
  const flagsOf = (r: TrailRow) =>
    r.flags.length === 0 ? (
      <span className="text-hec-ink-soft">none</span>
    ) : (
      <div className="flex flex-wrap gap-1">
        {r.flags.map((k) => (
          <Badge key={k} variant={SEVERITY_BADGE[CHECK_INFO[k as keyof typeof CHECK_INFO].severity]}>{CHECK_INFO[k as keyof typeof CHECK_INFO].title}</Badge>
        ))}
      </div>
    );

  return (
    <div className="space-y-8 lg:space-y-12">
      <FilterBar
        query={search}
        onQueryChange={setSearch}
        searchLabel="Student or payment id"
        placeholder="Name, or the first letters of a payment id"
        resultCount={d?.payments ? rows.length : undefined}
        formatResultCount={(n) => `${n === 1 ? "1 payment" : `${n.toLocaleString("en-US")} payments`} shown for ${monthLabel}`}
        onReset={search ? () => setSearch("") : undefined}
        resetLabel="Clear the filter"
      >
        <div className="space-y-2">
          <label htmlFor={monthId} className="block text-hec-small font-medium text-hec-ink">Month</label>
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger id={monthId} className="min-h-hec-target w-full sm:w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>{monthOptions().map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </FilterBar>

      {d && (
        <PaymentChecksPanel checks={d.checks} names={d.names} monthLabel={monthLabel} onSelectStudent={(id) => setSearch(d.names.get(id) ?? "")} />
      )}

      <Section
        title="Payment trail"
        description={
          <>
            {monthLabel}, in VND. Every receipt dated in the month and every opening balance on its bills: where the money landed and whether the cash / bank ledger agrees.
            {d && <> Receipts shown: <span className="tabular-nums"><span className="whitespace-nowrap">{formatVND(total)}</span></span> (opening balances are not receipts and are left out of this sum).</>}
          </>
        }
        action={
          <Button variant="outline" size="sm" className="min-h-hec-target gap-1.5" onClick={exportCsv} disabled={!rows.length}>
            <Download className="h-4 w-4" aria-hidden /> Export CSV
          </Button>
        }
      >
        {!d ? (
          q.isError ? (
            <ErrorState
              title="The trail could not be loaded"
              body={(q.error as Error)?.message}
              onRetry={() => { void q.refetch(); }}
              retrying={q.isFetching}
            />
          ) : (
            <SkeletonRows rows={6} label="Loading the payment trail" />
          )
        ) : !d.payments ? (
          <ErrorState
            title="The payments list did not load"
            body="The trail is unavailable; this does not mean there were no payments."
            onRetry={() => { void q.refetch(); }}
            retrying={q.isFetching}
          />
        ) : rows.length === 0 ? (
          search ? (
            <EmptyState
              kind="filtered"
              title="No payment matches"
              body={`Nothing in ${monthLabel} matches "${search}".`}
              action={<Button variant="outline" className="min-h-hec-target" onClick={() => setSearch("")}>Clear the filter</Button>}
            />
          ) : (
            <EmptyState kind="none" title="No payments for this month" body="No receipt is dated in this month and no opening balance sits on its bills." />
          )
        ) : (
          <>
            <div className="hidden lg:block">
              <Table caption={`Payment trail for ${monthLabel}`}>
                <Thead>
                  <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                    <Th>When</Th>
                    <Th>Student</Th>
                    <Th numeric>Amount</Th>
                    <Th>How</Th>
                    <Th>On bills</Th>
                    <Th>Ledger</Th>
                    <Th>Flags</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {rows.map((r) => (
                    <Tr key={r.p.id}>
                      <Td className="whitespace-nowrap tabular-nums">
                        {whenOf(r)}
                        <div className="font-mono text-hec-caption text-hec-ink-soft">{r.p.id.slice(0, 8)}</div>
                      </Td>
                      <Td className="font-medium">{r.name}</Td>
                      <TdNum>{formatVND(r.p.amount)}</TdNum>
                      <Td>{howOf(r)}</Td>
                      <Td className="whitespace-nowrap tabular-nums">{onBillsOf(r)}</Td>
                      <Td>{ledgerOf(r)}</Td>
                      <Td>{flagsOf(r)}</Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
            <RowList className="lg:hidden">
              {rows.map((r) => (
                <RowItem
                  key={r.p.id}
                  title={r.name}
                  description={<><span className="tabular-nums">{whenOf(r)}</span> · <span className="font-mono">{r.p.id.slice(0, 8)}</span></>}
                  trailing={formatVND(r.p.amount)}
                  fields={[
                    { label: "How", value: howOf(r) },
                    { label: "On bills", value: onBillsOf(r) },
                    { label: "Ledger", value: ledgerOf(r) },
                    { label: "Flags", value: flagsOf(r) },
                  ]}
                />
              ))}
            </RowList>
          </>
        )}
      </Section>
    </div>
  );
}
