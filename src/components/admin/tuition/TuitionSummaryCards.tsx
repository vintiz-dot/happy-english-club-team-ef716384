import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Wallet,
  ChevronRight
} from "lucide-react";
import { formatVND } from "@/lib/money";
import { Stat, StatRow } from "@/components/aurelia";

interface TuitionStats {
  totalStudents: number;
  settledCount: number;
  overpaidCount: number;
  underpaidCount: number;
  unpaidCount: number;
  totalBilled: number;
  /** This month's own charges, summed: before any debt or credit carried in. */
  monthCharges: number;
  /** Debt carried in from earlier months, and how many students owe it. */
  carryInDebt: number;
  carryDebtStudents: number;
  /** Credit carried in from earlier months, and how many students hold it. */
  carryInCredit: number;
  carryCreditStudents: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate: number;
  discountStudents: number;
  siblingStudents: number;
}

interface TuitionSummaryCardsProps {
  stats: TuitionStats | null;
  isLoading?: boolean;
  /** Shows (or hides again) the students who have a balance carried in. */
  onShowCarriedOver?: () => void;
  carriedOverActive?: boolean;
}


export function TuitionSummaryCards({ stats, isLoading, onShowCarriedOver, carriedOverActive }: TuitionSummaryCardsProps) {
  // Guard against a null stats object (query still loading, or errored) —
  // the cards below dereference stats.* and would otherwise crash the tab.
  if (isLoading) {
    return (
      <div role="status" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <span className="sr-only">Loading the month's totals</span>
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="hec-skeleton" aria-hidden="true">
            <CardContent className="p-4 sm:p-6">
              <div className="h-20 rounded-hec-md bg-hec-sunken" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }
  // No figures (the read failed): show nothing here rather than a pulse that
  // looks like loading or a row of zeros; the list's error panel says what happened.
  if (!stats) return null;

  // Students whose bill carries a balance in: unpaid debt or credit.
  const carriedCount = stats.carryDebtStudents + stats.carryCreditStudents;

  return (
    <div className="space-y-6">
      {/* Money first: what is owed and what came in answer the view, at the
          largest size under the 2 px ink rule; this month's bill and the
          carry-over follow, then the counts. Same figures, new order (R2 craft).
          Every amount is ink, sans and tabular; the icon and the word carry
          the state, not the colour. */}
      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
            {/* Owed: balances still owed, child by child (credit is not netted) */}
            <div className="min-w-0 space-y-1 border-t-2 border-hec-ink pt-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
                <span className="text-hec-small font-semibold text-hec-ink">Owed by children with a balance</span>
              </div>
              <p className="whitespace-nowrap font-sans text-hec-h1 font-semibold tabular-nums text-hec-ink">{formatVND(stats.totalOutstanding)}</p>
              <p className="text-hec-caption text-hec-ink-soft">Each balance still owed, added up; a credit is not taken off</p>
            </div>

            {/* Collected */}
            <div className="min-w-0 space-y-1 border-t-2 border-hec-ink pt-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                <span className="text-hec-small font-semibold text-hec-ink">Collected</span>
              </div>
              <p className="whitespace-nowrap font-sans text-hec-h1 font-semibold tabular-nums text-hec-ink">{formatVND(stats.totalCollected)}</p>
              <p className="text-hec-caption text-hec-ink-soft">Recorded on this month's bills</p>
            </div>

            {/* This month's bill, what is carried over, then what is payable */}
            <div className="min-w-0 space-y-3 border-t border-hec-line pt-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                  <span className="text-hec-small font-medium text-hec-ink-soft">This month's bill</span>
                </div>
                <p className="whitespace-nowrap font-sans text-hec-h3 font-medium tabular-nums text-hec-ink">{formatVND(stats.monthCharges)}</p>
                <p className="text-hec-caption text-hec-ink-soft">Charged for this month's lessons, before any carry-over</p>
              </div>

              {carriedCount > 0 ? (
                // A row inside the panel, not a box inside a card: a hairline
                // above it and the hover tint carry it.
                <button
                  type="button"
                  onClick={onShowCarriedOver}
                  aria-pressed={!!carriedOverActive}
                  className={`flex min-h-hec-target w-full items-center justify-between gap-2 border-t border-hec-line px-1 py-2 text-left transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hec-ring ${carriedOverActive ? "bg-hec-sunken" : ""}`}
                >
                  <span className="min-w-0 space-y-0.5">
                    <span className="block text-hec-small font-semibold text-hec-ink">Carried over</span>
                    {stats.carryInDebt > 0 && (
                      <span className="block text-hec-caption tabular-nums text-hec-ink-soft">
                        <span className="whitespace-nowrap">+ {formatVND(stats.carryInDebt)}</span> unpaid · {stats.carryDebtStudents} {stats.carryDebtStudents === 1 ? "student" : "students"}
                      </span>
                    )}
                    {stats.carryInCredit > 0 && (
                      <span className="block text-hec-caption tabular-nums text-hec-ink-soft">
                        <span className="whitespace-nowrap">− {formatVND(stats.carryInCredit)}</span> credit · {stats.carryCreditStudents} {stats.carryCreditStudents === 1 ? "student" : "students"}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-hec-small font-medium text-hec-ink">
                    {carriedOverActive ? "Showing" : "View"}
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>
              ) : (
                <p className="text-hec-caption text-hec-ink-soft">Nothing carried over from earlier months.</p>
              )}

              {/* It is carry.payable summed: this month's charges, plus the
                  debt and less the credit carried in. */}
              <div className="flex items-baseline justify-between gap-3 border-t border-hec-line pt-2">
                <span className="text-hec-small font-medium text-hec-ink-soft">Payable incl. carry-over</span>
                <span className="whitespace-nowrap font-sans text-hec-body font-semibold tabular-nums text-hec-ink">{formatVND(stats.totalBilled)}</span>
              </div>
            </div>

            {/* Collection Rate */}
            <div className="min-w-0 space-y-2 border-t border-hec-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <TrendingUp className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                  <span className="text-hec-small font-medium text-hec-ink-soft">Collection Rate</span>
                </div>
                <span className="shrink-0 font-sans text-hec-small font-semibold tabular-nums text-hec-ink">{stats.collectionRate.toFixed(1)}%</span>
              </div>
              <Progress
                value={stats.collectionRate}
                className="h-2 bg-hec-sunken [&>div]:bg-hec-brass"
                aria-label="Collection rate"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Counts as a hairline StatRow, the same form as Finance > Summary.
          The same figures; "Not fully paid" was "Outstanding", which is the
          money figure above (one meaning per word). */}
      <StatRow columns={4} phoneColumns={2}>
        <Stat label="Total Students" value={stats.totalStudents} hint={`${stats.discountStudents} with discounts`} />
        <Stat label="Fully Paid" value={stats.settledCount + stats.overpaidCount} hint={`${stats.overpaidCount} overpaid`} />
        <Stat label="Not fully paid" value={stats.underpaidCount + stats.unpaidCount} hint={`${stats.unpaidCount} unpaid`} />
        <Stat label="Sibling Discounts" value={stats.siblingStudents} hint="Active sibling rates" />
      </StatRow>
    </div>
  );
}
