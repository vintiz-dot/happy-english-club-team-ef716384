/**
 * A month's recorded money in a row of tiles: what was recorded, how it came
 * in, what was payable, what is still owed, and the bills by label. Figures
 * come from monthTotals (src/lib/finance/paymentChecks.ts); nothing is
 * worked out here.
 */
import { AlertCircle } from "lucide-react";
import { formatVND } from "@/lib/money";
import type { MonthTotals } from "@/lib/finance/paymentChecks";
import { Stat, StatRow, Money } from "@/components/aurelia";

/**
 * Kept for ExecutiveReport (it passes its own tones). An amount is never cut
 * (DESIGN_SYSTEM s.14): no `truncate`; the figure stays whole and the tile grows.
 */
export function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: React.ReactNode; tone?: "danger" | "leaf" | "warn" }) {
  const toneClass = tone === "danger" ? "text-hec-danger" : tone === "leaf" ? "text-hec-leaf" : tone === "warn" ? "text-hec-warn" : "text-hec-ink";
  return (
    <div className="min-w-0 rounded-xl border border-hec-line bg-hec-surface p-3">
      <div className="text-hec-caption font-medium uppercase tracking-wide text-hec-ink-soft">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${toneClass}`}>{value}</div>
      {sub && <div className="mt-0.5 text-hec-caption tabular-nums text-hec-ink-soft">{sub}</div>}
    </div>
  );
}

export function MonthMoneyTiles({ totals }: { totals: MonthTotals }) {
  // Bill by bill: one family paying ahead does not hide another's debt.
  const rate = totals.payable > 0 ? Math.max(0, Math.round(((totals.payable - totals.outstanding) / totals.payable) * 100)) : null;
  const receipts = totals.cash + totals.bank;
  // Inline figures under hairlines (StatRow), one per line on a phone: an amount
  // is never truncated, and "Total recorded" is ink (green on an amount means fully paid only).
  return (
    <StatRow columns={3} phoneColumns={1}>
      <Stat
        label="Total recorded"
        value={formatVND(totals.recorded)}
        hint={rate == null ? "nothing payable" : `${rate}% of payable collected`}
      />
      <Stat
        label="Received this month"
        value={formatVND(receipts)}
        hint={<>Cash <Money amount={totals.cash} /> · Bank <Money amount={totals.bank} />{totals.openingBalances ? <> · opening <Money amount={totals.openingBalances} /></> : null}</>}
      />
      <Stat label="Payable" value={formatVND(totals.payable)} hint={<>Charged <Money amount={totals.charged} /> + carry</>} />
      <Stat
        label="Still owed"
        // Unpaid money is one tone and one word across finance (the warning of
        // src/lib/tuitionStatus.tsx, as in every list): the figure stays ink,
        // the word "Unpaid" beside it carries the tone. Not red: it is this
        // month's balance, not an overdue one. The figure is formatVND's, as before.
        value={
          totals.outstanding > 0 ? (
            <span className="inline-flex flex-wrap items-baseline gap-x-2">
              <Money amount={totals.outstanding} />
              <span className="inline-flex items-center gap-1 text-hec-small font-medium text-hec-warn">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Unpaid
              </span>
            </span>
          ) : (
            formatVND(totals.outstanding)
          )
        }
        hint={totals.creditAhead ? <>Credit ahead <Money amount={totals.creditAhead} /></> : "no credit ahead"}
      />
      <Stat
        label={`Bills (${totals.bills})`}
        value={`${totals.byLabel.paid} paid`}
        hint={`${totals.byLabel.partial} partial · ${totals.byLabel.issued} unpaid${totals.byLabel.credit ? ` · ${totals.byLabel.credit} credit` : ""}`}
      />
    </StatRow>
  );
}
