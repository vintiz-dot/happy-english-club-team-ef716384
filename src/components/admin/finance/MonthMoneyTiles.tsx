/**
 * A month's recorded money in a row of tiles: what was recorded, how it came
 * in, what was payable, what is still owed, and the bills by label. Figures
 * come from monthTotals (src/lib/finance/paymentChecks.ts); nothing is
 * worked out here.
 *
 * Every tile says its month and what it counts (C2, R5 Major 1): these are
 * bill-by-bill figures over the month's SAVED bills, and Finance > Summary
 * nets all bills together, so the two screens name and define their figures
 * apart (src/lib/copy/finance.ts RECORDED_TILE / FIGURE).
 */
import { formatVND } from "@/lib/money";
import type { MonthTotals } from "@/lib/finance/paymentChecks";
import { Stat, StatRow, Money } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { RECORDED_TILE } from "@/lib/copy/finance";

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

/** "on 1 partial bill", "on 1 partial and 2 unpaid bills": the labels the Bills tile counts, in words. */
function owedOn(partial: number, issued: number): string | null {
  const parts = [partial > 0 ? `${partial} partial` : null, issued > 0 ? `${issued} unpaid` : null].filter(Boolean);
  if (parts.length === 0) return null;
  return `on ${parts.join(" and ")} bill${partial + issued === 1 ? "" : "s"}`;
}

/** `month` (YYYY-MM) names the period on every tile; without it the tiles carry no period. */
export function MonthMoneyTiles({ totals, month }: { totals: MonthTotals; month?: string }) {
  // Bill by bill: one family paying ahead does not hide another's debt.
  const rate = totals.payable > 0 ? Math.max(0, Math.round(((totals.payable - totals.outstanding) / totals.payable) * 100)) : null;
  const receipts = totals.cash + totals.bank;
  const period = month ? dayjs(`${month}-01`).format("MMMM YYYY") : undefined;
  // The word beside "Still owed" is the bills' own labels (R5 Major 1: "Unpaid" stood
  // beside a total made of one partial bill). Counts already on the Bills tile.
  const owedWhere = owedOn(totals.byLabel.partial, totals.byLabel.issued);
  // Inline figures under hairlines (StatRow), one per line on a phone: an amount
  // is never truncated, and "Total recorded" is ink (green on an amount means fully paid only).
  return (
    <StatRow columns={3} phoneColumns={1}>
      <Stat
        label="Total recorded"
        value={formatVND(totals.recorded)}
        period={period}
        hint={
          <>
            <span className="block">{rate == null ? RECORDED_TILE.nothingPayable : RECORDED_TILE.rate(rate)}</span>
            <span className="block">{RECORDED_TILE.recorded}</span>
          </>
        }
      />
      <Stat
        label="Received this month"
        value={formatVND(receipts)}
        period={period}
        hint={
          <>
            <span className="block tabular-nums">
              Cash <Money amount={totals.cash} /> · Bank <Money amount={totals.bank} />
              {totals.openingBalances ? <> · opening <Money amount={totals.openingBalances} /></> : null}
            </span>
            <span className="block">{RECORDED_TILE.received}</span>
          </>
        }
      />
      <Stat
        label="Payable"
        value={formatVND(totals.payable)}
        period={period}
        hint={
          <>
            <span className="block tabular-nums">Charged <Money amount={totals.charged} /></span>
            <span className="block">{RECORDED_TILE.payable}</span>
          </>
        }
      />
      <Stat
        label="Still owed"
        // The figure stays ink; what it is owed on is said in words (status never
        // colour alone). The figure is formatVND's, as before.
        value={formatVND(totals.outstanding)}
        period={period}
        comparison={totals.outstanding > 0 && owedWhere ? owedWhere : undefined}
        hint={
          <>
            <span className="block tabular-nums">
              {totals.creditAhead ? <>Credit ahead <Money amount={totals.creditAhead} /></> : "No credit ahead"}
            </span>
            <span className="block">{RECORDED_TILE.stillOwed}</span>
          </>
        }
      />
      <Stat
        label={`Bills (${totals.bills})`}
        value={`${totals.byLabel.paid} paid`}
        period={period}
        hint={
          <>
            <span className="block tabular-nums">
              {`${totals.byLabel.partial} partial · ${totals.byLabel.issued} unpaid${totals.byLabel.credit ? ` · ${totals.byLabel.credit} credit` : ""}`}
            </span>
            <span className="block">{RECORDED_TILE.bills}</span>
          </>
        }
      />
    </StatRow>
  );
}
