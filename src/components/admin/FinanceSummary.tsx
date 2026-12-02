import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DurationVarianceNotice } from "@/components/shared/DurationVarianceNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Lock, AlertTriangle, Eye, EyeOff, HelpCircle, RotateCw, ChevronDown } from "lucide-react";
import { Disclosure } from "@/components/fx/Disclosure";
import { useFinanceOverview, LOST_REVENUE_THRESHOLD_VND, FinanceMetrics } from "@/hooks/useFinanceOverview";
import { useEarliestFinanceMonth } from "@/hooks/useEarliestFinanceMonth";
import { MonthPicker } from "@/components/MonthPicker";
import { dayjs, monthKey } from "@/lib/date";
import { formatVND } from "@/lib/money";
import { Section, Stat, StatRow, SkeletonRows, ErrorState, Money, type ActionSpec } from "@/components/aurelia";
import { CLOSING_NOT_KNOWN, FIGURE, SINCE_CLOSE, SOURCE, UNPRICED, type FinanceView } from "@/lib/copy/finance";


/** The supporting figures, one step under Owed / Collected and the Net figure (Stat draws text-hec-figure). Size only. */
const SUPPORTING_FIGURES = "[&_.text-hec-figure]:text-hec-h1";
/** Every definition under a figure keeps a reading measure (C4, R7 Minor 8: ~165 characters a line at 1920). */
const HINT_MEASURE = "[&_dd]:max-w-prose";

function formatClosedDate(iso: string): string {
  // "D MMM YYYY", the one date form across finance (R2 m14).
  return dayjs(iso).format("D MMM YYYY");
}

interface FinanceSummaryProps {
  period?: { value: string; onChange: (month: string) => void };
  /**
   * The address of another Finance view for this month (FinanceTab builds it,
   * keeping the rest of the address). Each figure links to the records behind
   * it through this; without it the figures carry no link.
   */
  viewHref?: (view: FinanceView) => string;
}

export function FinanceSummary({ period, viewHref }: FinanceSummaryProps) {
  const { data: earliestMonth } = useEarliestFinanceMonth();
  const [localMonth, setLocalMonth] = useState(monthKey);
  const selectedMonth = period?.value ?? localMonth;
  const setSelectedMonth = period?.onChange ?? setLocalMonth;
  const [showLiveOnClosed, setShowLiveOnClosed] = useState(false);
  // The since-close panel's "Why Recorded shows other figures" (C5, R8 Minor 1): closed at first.
  const [sinceCloseWhy, setSinceCloseWhy] = useState(false);

  const { data, isLoading, isError, refetch, isFetching, dataUpdatedAt } = useFinanceOverview(selectedMonth);

  // Pick the metrics set to display:
  //   - Open month: always live.
  //   - Closed month: snapshot by default; admin can toggle to inspect live.
  const displayed: FinanceMetrics = data
    ? data.isClosed && data.snapshot && !showLiveOnClosed
      ? data.snapshot
      : data.live
    : ({
        totalExpectedRevenue: 0,
        totalCollected: 0,
        totalOutstanding: 0,
        lostRevenueCount: 0,
        lostRevenueVnd: 0,
        grossTuition: 0,
        totalDiscounts: 0,
        totalTuitionThisMonth: 0,
        collectionRate: 0,
        studentCount: 0,
      } as FinanceMetrics);

  const showingMode = data?.isClosed
    ? showLiveOnClosed
      ? "live"
      : "snapshot"
    : "live";

  // A read that failed falls back to 0 inside the hook. Those zeros are never
  // shown as figures and never turned into a net (the Executive report's rule).
  const payrollOut = !!data?.payrollUnavailable;
  const opsOut = !!data?.expendituresFailed;
  const monthLabel = dayjs(selectedMonth).format("MMMM YYYY");

  // Billed children the tuition function could not price (C2, R5 Major 7): the
  // hook leaves them out of every live sum, so the page says who, and how that
  // touches what is on screen. The net is worked from the closing copy when the
  // month is closed, else from the live figures (useFinanceOverview), so it is
  // withheld when the figures it is worked from leave a child out.
  const unpricedIds = data?.unpricedIds ?? [];
  const unpriced = unpricedIds.length;
  const unpricedOutsideCopy = data?.unpricedOutsideSnapshot ?? unpricedIds;
  const netFromCopy = !!data?.isClosed && !!data?.snapshot;
  const unpricedHitsNet = unpriced > 0 && (!netFromCopy || unpricedOutsideCopy.length > 0);
  const netOut = payrollOut || opsOut || unpricedHitsNet;
  const missingParts = [
    payrollOut ? "payroll" : null,
    opsOut ? "the operating costs" : null,
    unpricedHitsNet ? `the tuition of the ${unpriced} billed ${unpriced === 1 ? "child" : "children"} who could not be priced` : null,
  ].filter(Boolean) as string[];
  const missing =
    missingParts.length > 1
      ? `${missingParts.slice(0, -1).join(", ")} and ${missingParts[missingParts.length - 1]}`
      : missingParts.join("");
  // Their names, for the panel: a read of names only, made only when someone is missing.
  const unpricedNames = useQuery({
    queryKey: ["finance-unpriced-names", unpricedIds.join(",")],
    enabled: unpriced > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data: rows, error } = await supabase.from("students").select("id, full_name").in("id", unpricedIds);
      if (error) throw error;
      const byId = new Map((rows ?? []).map((r: { id: string; full_name: string }): [string, string] => [r.id, r.full_name]));
      return unpricedIds.map((id) => byId.get(id) ?? null);
    },
  });

  // The snapshot read failed (C1): the hook then reports "not closed", which is
  // not known. No Closed badge, no "open / live" claim: the figures are said to
  // be live and the month's state unchecked. Close checks again by itself.
  const snapUnknown = !!data?.snapshotFailed;
  // The month has a closing copy that lacks a billed child who could not be priced
  // (C3, QA-ENGINEERING-3): whether it is closed is not known. The hook then reports
  // it not closed, so the live figures show; the page says why and offers no close.
  const closingNotKnown = !!data?.closingNotKnown;
  const closedOn = data?.closedAt ? formatClosedDate(data.closedAt) : null;
  // Every figure's period in words, with where it came from when that is not plain.
  // A closed (or unchecked) month says, figure by figure, which are the closing copy and which are not.
  const sourceMatters = !!data?.isClosed || snapUnknown || closingNotKnown;
  const figurePeriod = showingMode === "snapshot"
    ? `${monthLabel}, ${SOURCE.snapshot}`
    : sourceMatters
      ? `${monthLabel}, ${SOURCE.live}`
      : monthLabel;
  // Excused loss and expenditures are always read live, even for a closed month.
  const livePeriod = sourceMatters ? `${monthLabel}, ${SOURCE.live}` : monthLabel;
  // Teacher salary is Payroll's own figure (frozen once payroll closes), not the tuition snapshot's.
  // When calculate-payroll says whether its month is closed, the period says which (C3, R6 Minor 3).
  const payrollLocked = payrollOut ? null : data?.payrollLocked ?? null;
  const payrollClosedOn = data?.payrollLockedAt ? formatClosedDate(data.payrollLockedAt) : null;
  const payrollPeriod = payrollLocked === true
    ? `${monthLabel}, ${SOURCE.payrollPaid}`
    : payrollLocked === false
      ? `${monthLabel}, ${SOURCE.payrollNow}`
      : sourceMatters ? `${monthLabel}, ${SOURCE.payroll}` : monthLabel;
  const salaryHint = payrollLocked === true
    ? FIGURE.salaryLocked(payrollClosedOn)
    : payrollLocked === false ? FIGURE.salaryOpen : FIGURE.salary;

  // What moved after the close, in words (C3, R6 Major 1): the hook's own drift
  // (live less closing copy, already worked out there) and the live figures as the
  // hook reported them. Shown only for a month that is closed; nothing is added up here.
  // Not when a billed child could not be priced: the live sums leave that child out while
  // the copy holds them, so a "difference" could be the child, not a change, and "a payment
  // was recorded after the close" could be false. The unpriced panel then says the live
  // figures and the drift leave them out (UNPRICED.snapshotHas), and nothing here is claimed.
  const drift = data?.isClosed && data.snapshot && data.drift && data.drift.hasMaterialDrift && unpriced === 0 ? data.drift : null;
  // Each moved figure, kept as numbers so every amount is drawn whole by Money (C5, R8 Minor 1: the
  // panel used to break "(−300.000 / ₫)"). The figures are the hook's, as reported; nothing added up here.
  const sinceClose = drift && data?.snapshot
    ? [
        drift.collectedDelta !== 0
          ? { label: "Total collected", asClosed: data.snapshot.totalCollected, now: data.live.totalCollected, delta: drift.collectedDelta }
          : null,
        drift.outstandingDelta !== 0
          ? { label: "Outstanding, net of credit", asClosed: data.snapshot.totalOutstanding, now: data.live.totalOutstanding, delta: drift.outstandingDelta }
          : null,
        drift.revenueDelta !== 0
          ? { label: "Total expected revenue", asClosed: data.snapshot.totalExpectedRevenue, now: data.live.totalExpectedRevenue, delta: drift.revenueDelta }
          : null,
      ].filter((l): l is { label: string; asClosed: number; now: number; delta: number } => !!l)
    : [];
  // Beside a figure: the other value, when the two differ (the snapshot on screen: today's;
  // the live figures on screen: the closing copy's). Text, never only a tooltip.
  const otherValue = (field: "totalCollected" | "totalOutstanding" | "totalExpectedRevenue", delta: number | undefined): string | undefined => {
    if (!drift || !data?.snapshot || !delta) return undefined;
    if (showingMode === "snapshot") {
      const now = formatVND(data.live[field]);
      return field === "totalCollected" ? SINCE_CLOSE.collectedNow(now, delta > 0) : SINCE_CLOSE.otherNow(now);
    }
    return SINCE_CLOSE.asClosed(formatVND(data.snapshot[field]));
  };
  // Which words a figure's definition takes: the closing copy's, or the live one's.
  const snapshotShown = showingMode === "snapshot";
  // "Still owing over 50.000 ₫" has no drift of its own: the other set's count and sum,
  // as the hook reported them, beside it when either differs. Nothing is added up here.
  const stillOwingOther = (() => {
    if (!drift || !data?.snapshot) return undefined;
    const other = snapshotShown ? data.live : data.snapshot;
    if (other.lostRevenueCount === displayed.lostRevenueCount && other.lostRevenueVnd === displayed.lostRevenueVnd) return undefined;
    const words = `${other.lostRevenueCount} student${other.lostRevenueCount === 1 ? "" : "s"}, ${formatVND(other.lostRevenueVnd)}`;
    return snapshotShown ? SINCE_CLOSE.otherNow(words) : SINCE_CLOSE.asClosed(words);
  })();

  // When the figures were read, and whether the latest read failed after a
  // first success (react-query keeps the old answer): never shown as fresh.
  const readAt = dataUpdatedAt ? dayjs(dataUpdatedAt).tz().format("HH:mm") : null;
  const staleAfterFailure = isError && !!data;
  const readAgain = () => { void refetch(); };

  // The records behind a figure, in this Finance area for the same month.
  const linkTo = (view: FinanceView, label: string): ActionSpec | undefined =>
    viewHref ? { label, to: viewHref(view) } : undefined;
  // Payroll reads the same `?month=` and opens any month this picker offers (C2,
  // R5 Major 2: it used to open this month for anything outside its six).
  const payrollLink: ActionSpec = {
    label: `Payroll for ${monthLabel}`,
    to: `/admin?tab=payroll&month=${encodeURIComponent(selectedMonth)}`,
  };

  // How the figures are shown and when they were read; a failed re-read is said
  // in its own panel, never hidden behind the old answer.
  const headerNotes: ReactNode = (
    <>
      {!snapUnknown && !closingNotKnown && data && (
        <p className="text-hec-small text-hec-ink-soft">
          {showingMode === "snapshot"
            ? `Showing the closing copy saved ${closedOn ?? "at the close"}, as it stood then. Finance > Recorded and each child's bill show today's figures; Show live works the month out again now.`
            : data.isClosed
              ? "Showing live values for a closed month: worked out now, not what was frozen at the close."
              : "Showing live values — every session add/cancel is reflected immediately."}
        </p>
      )}
      {data && !staleAfterFailure && (
        <p className="flex flex-wrap items-center gap-x-2 text-hec-caption tabular-nums text-hec-ink-soft">
          <span>{isFetching ? "Reading the figures again…" : readAt ? `Read at ${readAt}` : null}</span>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-hec-target gap-1 px-2"
            onClick={readAgain}
            disabled={isFetching}
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden />
            Read again
          </Button>
        </p>
      )}
    </>
  );

  // A closed month whose figures moved after the close (C3, R6 Major 1): what moved, in
  // text a keyboard and a screen reader reach, so the Summary and Recorded never show two
  // figures for one month without a sentence saying why. Drawn in one place at a time.
  // C5 (R8 Minor 1): each figure and each change through Money (never split from its ₫), and only the
  // first sentence shown; the rest behind "Why Recorded shows other figures", so the figures below are
  // in the first screen at 1280 as they are on a phone.
  const sinceClosePanel: ReactNode = data && drift ? (
    <div className="max-w-prose rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small" data-since-close="">
      {/* The title is the live region, not the panel: opening "Why" is not read out again (R8 Minor 7). */}
      <p role="status" className="flex items-start gap-2 font-medium text-hec-warn">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span className="min-w-0">{SINCE_CLOSE.title(closedOn)}</span>
      </p>
      {sinceClose.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-hec-ink">
          {sinceClose.map((l) => (
            <li key={l.label} className="tabular-nums">
              {`${l.label}: `}
              <Money amount={l.asClosed} />
              {` ${SINCE_CLOSE.asClosedWord} · `}
              <Money amount={l.now} />
              {` ${SINCE_CLOSE.nowWord} (`}
              <Money amount={l.delta} signed />
              {")"}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-hec-ink-soft">{SINCE_CLOSE.lead(monthLabel)}</p>
      {/* Says which of Recorded's figures differ by what is listed, and which never match (C4, R7 Minor 1), behind a disclosure. */}
      <button
        type="button"
        onClick={() => setSinceCloseWhy((v) => !v)}
        aria-expanded={sinceCloseWhy}
        aria-controls="finance-since-close-why"
        className="mt-1 inline-flex min-h-hec-target items-center gap-1 rounded-hec-sm font-medium text-hec-brass underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
      >
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-hec-tab ease-hec motion-reduce:transition-none ${sinceCloseWhy ? "rotate-180" : ""}`} aria-hidden />
        {sinceCloseWhy ? SINCE_CLOSE.whyHide : SINCE_CLOSE.why}
      </button>
      <Disclosure open={sinceCloseWhy} id="finance-since-close-why">
        <p className="pt-1 text-hec-ink-soft">{SINCE_CLOSE.more(monthLabel, drift.collectedDelta !== 0)}</p>
      </Disclosure>
    </div>
  ) : null;

  return (
    <>
      <div className="space-y-8">
        {/* Header. Every badge is a word on the page, never a hover-only tooltip (C3, R6
            Major 1): what moved since the close is said in its own panel below. */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <h2 className="flex flex-wrap items-center gap-2 font-display text-hec-h1 font-medium text-hec-ink">
              Summary, {monthLabel}
              {data?.isClosed && (
                <Badge variant="outline" className="gap-1 border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf">
                  <Lock className="h-3 w-3" aria-hidden />
                  {closedOn ? `Closed on ${closedOn}` : "Closed"}
                </Badge>
              )}
              {snapUnknown && (
                <Badge variant="warning" className="gap-1">
                  <HelpCircle className="h-3 w-3" aria-hidden />
                  Closing not checked
                </Badge>
              )}
              {closingNotKnown && !snapUnknown && (
                <Badge variant="warning" className="gap-1">
                  <HelpCircle className="h-3 w-3" aria-hidden />
                  {CLOSING_NOT_KNOWN.badge}
                </Badge>
              )}
              {drift && (
                <Badge variant="outline" className="gap-1 border-hec-warn/30 bg-hec-warn-tint text-hec-warn">
                  <AlertTriangle className="h-3 w-3" aria-hidden />
                  Changed since the close
                </Badge>
              )}
            </h2>
            {/* From sm the notes sit under the heading; on a phone they follow the
                first figures, so what is owed and collected is in the first screen
                (R5 Major 9). The same notes, drawn in one place at a time. */}
            <div className="hidden space-y-2 sm:block">{headerNotes}</div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data?.isClosed && (
              <Button
                variant="outline"
                size="sm"
                className="min-h-hec-target gap-2"
                onClick={() => setShowLiveOnClosed((v) => !v)}
              >
                {showLiveOnClosed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showLiveOnClosed ? "Show snapshot" : "Show live"}
              </Button>
            )}
            <MonthPicker
              value={selectedMonth}
              onChange={setSelectedMonth}
              minMonth={earliestMonth}
              maxMonth={dayjs().tz().add(2, "month").format("YYYY-MM")}
            />
          </div>
        </div>

        {/* The month's closed state could not be read: said once, in words, with a way to ask again. */}
        {data && snapUnknown && (
          <div role="status" className="max-w-prose rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small">
            <p className="flex items-center gap-2 font-medium text-hec-warn">
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden />
              Could not check whether {monthLabel} is closed
            </p>
            <p className="mt-1 text-hec-ink-soft">
              The figures below are live, worked out now. If the month was closed, its closing copy could not be
              read, so they may differ from it. Close {monthLabel} checks this again before it saves anything, and
              stays unavailable while it cannot.
            </p>
            <Button variant="outline" size="sm" className="mt-3 min-h-hec-target" onClick={readAgain} disabled={isFetching}>
              {isFetching ? "Checking again…" : "Check again"}
            </Button>
          </div>
        )}

        {/* A closing copy that lacks a billed child who could not be priced: whether the
            month is closed is not known (C3, QA-ENGINEERING-3). Said once; the one Read again
            is the header's (C4, R7 Minor 2: three sat on one screen). */}
        {data && closingNotKnown && !snapUnknown && (
          <div role="status" className="max-w-prose rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small">
            <p className="flex items-start gap-2 font-medium text-hec-warn">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0">{CLOSING_NOT_KNOWN.title(monthLabel)}</span>
            </p>
            <p className="mt-1 text-hec-ink-soft">
              {CLOSING_NOT_KNOWN.body((data.unpricedOutsideSnapshot ?? []).length, monthLabel)}
            </p>
          </div>
        )}

        {/* From sm: what moved since the close, above the figures (on a phone it follows the
            first figures, as the header notes do). */}
        {sinceClosePanel && <div className="hidden sm:block">{sinceClosePanel}</div>}

        {/* The last read failed after an earlier one worked: the earlier figures stay, said to be old. */}
        {staleAfterFailure && (
          <div role="alert" className="max-w-prose rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small">
            <p className="flex items-center gap-2 font-medium text-hec-warn">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
              {readAt ? `Shown as read at ${readAt}; the latest read failed` : "The latest read failed"}
            </p>
            <p className="mt-1 text-hec-ink-soft">
              These figures may be out of date: anything recorded since then is not in them. Nothing was changed.
            </p>
            <Button variant="outline" size="sm" className="mt-3 min-h-hec-target" onClick={readAgain} disabled={isFetching}>
              {isFetching ? "Reading again…" : "Retry"}
            </Button>
          </div>
        )}

        {/* Children the tuition function could not price: named, never a smaller real figure (R5 Major 7). */}
        {data && unpriced > 0 && (
          <div role="status" className="max-w-prose rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small">
            <p className="flex items-start gap-2 font-medium text-hec-warn">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0">{UNPRICED.title(unpriced, data.billedCount ?? unpriced, monthLabel)}</span>
            </p>
            <p className="mt-1 text-hec-ink-soft">
              {/* Chosen by what is on screen AND where the net comes from, so the
                  sentence about Net always matches the Net section below. */}
              {showingMode === "live"
                ? unpricedHitsNet
                  ? UNPRICED.live(unpriced)
                  : UNPRICED.liveOnClosed(unpriced)
                : unpricedOutsideCopy.length > 0
                  ? UNPRICED.snapshotLacks(unpricedOutsideCopy.length)
                  : UNPRICED.snapshotHas(unpriced)}
            </p>
            {unpricedNames.data ? (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-hec-ink">
                {unpricedNames.data.map((name, i) => (
                  <li key={unpricedIds[i]} className="break-words">{name ?? "A child whose name could not be read"}</li>
                ))}
              </ul>
            ) : unpricedNames.isError ? (
              <p className="mt-1 text-hec-ink-soft">{UNPRICED.namesFailed}</p>
            ) : null}
            {/* The one Read again is the header's (C4, R7 Minor 2). */}
          </div>
        )}

        {/* A failed read is never a row of zeros; loading is shaped like the figures. */}
        {isLoading ? (
          <SkeletonRows rows={4} label="Loading the finance summary" />
        ) : isError && !data ? (
          <ErrorState
            title={`The finance summary for ${dayjs(selectedMonth).format("MMMM YYYY")} could not be loaded`}
            body="No figure is shown rather than a zero. Nothing was changed."
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : (
          <>
            {/* What is owed and what came in answer the page first, at figure
                size; the rest of the bills sit one step down (R2 craft). The
                same figures as before, in a new order. Each says its month,
                what it adds up (src/lib/copy/finance.ts, from the hook's code)
                and links to the records behind it for the same month. */}
            <Section title="Owed and collected" size="md" as="h3" divided={false}>
              <div className="space-y-6">
                <StatRow columns={2} phoneColumns={1} className={HINT_MEASURE}>
                  {/* A closed month: the other value beside each figure when they differ, and the
                      definition worded for the closing copy (C3, R6 Major 1). Values unchanged. */}
                  <Stat
                    label="Outstanding, net of credit"
                    value={formatVND(displayed.totalOutstanding)}
                    period={figurePeriod}
                    comparison={otherValue("totalOutstanding", drift?.outstandingDelta)}
                    hint={snapshotShown ? FIGURE.outstandingSnapshot : FIGURE.outstanding}
                    action={linkTo("overview", "Each child's balance")}
                  />
                  <Stat
                    label="Total collected"
                    value={formatVND(displayed.totalCollected)}
                    period={figurePeriod}
                    comparison={otherValue("totalCollected", drift?.collectedDelta)}
                    hint={
                      snapshotShown
                        ? FIGURE.collectedSnapshot(displayed.collectionRate, displayed.studentCount)
                        : FIGURE.collected(displayed.collectionRate, displayed.studentCount)
                    }
                    action={linkTo("recorded", "The recorded payments")}
                  />
                </StatRow>
                {/* On a phone, how these figures are shown and when they were read follows them,
                    and so does what moved since the close. */}
                <div className="space-y-2 sm:hidden">{headerNotes}</div>
                {sinceClosePanel && <div className="sm:hidden">{sinceClosePanel}</div>}
                <StatRow columns={2} phoneColumns={1} className={`${SUPPORTING_FIGURES} ${HINT_MEASURE}`}>
                  <Stat
                    label="Total expected revenue"
                    value={formatVND(displayed.totalExpectedRevenue)}
                    period={figurePeriod}
                    comparison={otherValue("totalExpectedRevenue", drift?.revenueDelta)}
                    hint={snapshotShown ? FIGURE.expectedSnapshot(displayed.studentCount) : FIGURE.expected(displayed.studentCount)}
                    action={linkTo("overview", "The bills")}
                  />
                  {/* Unpaid debt over the threshold: named for what it is, not "lost" (R5 m2). Same figures. */}
                  <Stat
                    label={FIGURE.lostLabel(formatVND(LOST_REVENUE_THRESHOLD_VND))}
                    value={`${displayed.lostRevenueCount} student${displayed.lostRevenueCount === 1 ? "" : "s"}`}
                    period={figurePeriod}
                    comparison={stillOwingOther}
                    hint={
                      <>
                        <span className="block tabular-nums">
                          <Money amount={displayed.lostRevenueVnd} /> still owed
                        </span>
                        <span className="block">{FIGURE.lost(formatVND(LOST_REVENUE_THRESHOLD_VND))}</span>
                      </>
                    }
                    action={linkTo("overview", "Who still owes")}
                  />
                </StatRow>
              </div>
            </Section>

            {/* Secondary: what was billed, what it cost, then the net */}
            <Section title="Billed and costs" size="md" as="h3">
              <StatRow columns={4} phoneColumns={1} className={`${SUPPORTING_FIGURES} ${HINT_MEASURE}`}>
                <Stat
                  label="Billed"
                  value={formatVND(displayed.totalTuitionThisMonth)}
                  period={figurePeriod}
                  hint={
                    <span className="block space-y-1">
                      <span className="block tabular-nums">Gross: <Money amount={displayed.grossTuition} /></span>
                      <span className="block tabular-nums">Discounts: <span className="whitespace-nowrap">{`−${formatVND(displayed.totalDiscounts)}`}</span></span>
                      <span className="block">{FIGURE.billed}</span>
                    </span>
                  }
                  action={linkTo("bulk", `The invoices for ${monthLabel}`)}
                />
                <Stat
                  label="Teacher Salary"
                  // calculate-payroll failed: the hook reports 0, which is not the wage bill. Say so instead.
                  value={payrollOut ? <Unavailable /> : formatVND(data?.totalSalaryActual ?? 0)}
                  period={payrollPeriod}
                  hint={
                    <span className="block space-y-1">
                      <span className="block tabular-nums">
                        Projected: {payrollOut ? "figure unavailable" : <Money amount={data?.totalSalaryProjected ?? 0} />}
                      </span>
                      {payrollOut ? (
                        <span className="block text-hec-warn">
                          Payroll could not be calculated. This is not zero.
                        </span>
                      ) : (
                        <span className="block">{salaryHint}</span>
                      )}
                      <span className="block">
                        <DurationVarianceNotice
                          count={data?.payrollDiscrepancies ?? 0}
                          varianceAmount={data?.payrollVariance}
                        />
                      </span>
                    </span>
                  }
                  action={payrollLink}
                />

                {/* The headline is operating spend, which is what Net Profit
                    subtracts on top of salary - not the whole ledger. Booking the
                    payroll to expenditures puts the wage bill in the ledger as
                    well as on the Teacher Salary card, and for a while net
                    subtracted both, so pressing the button made the month look
                    44M worse. The payroll in the ledger is called out underneath
                    instead, so the two cards still add up to the Expenditures
                    page total.

                    Excused loss is deliberately NOT added in either: it is
                    revenue never earned, not money paid out, and summing the two
                    produced a headline that could read in the millions while
                    actual spend was zero. */}
                <Stat
                  label="Expenditures"
                  // The expenditures read failed: the hook reports none, which is not the month's costs.
                  value={opsOut ? <Unavailable /> : formatVND(data?.operatingExpenditures ?? 0)}
                  period={livePeriod}
                  hint={
                    opsOut ? (
                      <span className="block text-hec-warn">
                        The month's expenditures could not be loaded. This is not zero.
                      </span>
                    ) : (
                      <span className="block space-y-1">
                        <span className="block">{FIGURE.expenditures}</span>
                        {(data?.payrollExpenditures ?? 0) > 0 && (
                          <span className="block tabular-nums">
                            + <Money amount={data?.payrollExpenditures ?? 0} /> payroll booked here, counted once
                            under Teacher Salary
                          </span>
                        )}
                      </span>
                    )
                  }
                  action={
                    opsOut
                      ? { label: isFetching ? "Reading again…" : "Retry", onClick: () => { void refetch(); } }
                      : linkTo("expenditures", "The expenditures")
                  }
                />
                <Stat
                  label="Excused Loss"
                  value={data?.excusedLoss === null ? <Unavailable /> : formatVND(data?.excusedLoss ?? 0)}
                  period={livePeriod}
                  hint={data?.excusedLoss === null ? FIGURE.excusedUnavailable : FIGURE.excused}
                  action={linkTo("overview", "Each child's bill")}
                />
              </StatRow>
            </Section>

            {/* Net: the month's bottom line, the only figure under the 2 px ink rule (DS s.14). */}
            {/* The page's conclusion: the largest figure on it (display size, sans,
                tabular), while the eight figures above sit one step down at h1 size
                (R1 m6). Red only together with the word "Loss". */}
            {/* When payroll or the expenditures could not be read, or a billed
                child could not be priced in the figures the net is worked from
                (C2), no net is drawn at all (the Executive report's rule): a
                sentence says it cannot be worked out yet and why, with Retry.
                The figure is the page's largest only when every part of it was read. */}
            <section aria-labelledby="finance-net" className="border-t-2 border-hec-ink pt-4">
              <h3 id="finance-net" className="text-hec-body font-semibold text-hec-ink">
                Net Profit, {monthLabel}
              </h3>
              <p className="text-hec-small text-hec-ink-soft">
                {FIGURE.net}
              </p>
              {netOut ? (
                <div role="status" className="mt-2 space-y-3">
                  <p className="text-hec-h3 font-semibold text-hec-ink">Cannot be worked out yet</p>
                  <p className="max-w-prose text-hec-small text-hec-ink-soft">
                    Net profit needs {missing}, and that is not available yet. Retry when it is.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-hec-target"
                    onClick={() => { void refetch(); }}
                    disabled={isFetching}
                  >
                    {isFetching ? "Reading again…" : "Retry"}
                  </Button>
                </div>
              ) : (
              <>
              {netFromCopy && (
                // The net's tuition is the closing copy's, even while the figures above
                // show the live recompute; its salary and costs are not frozen with it
                // (C3, R6 Minor 3: "this figure is from the snapshot" overstated it).
                <p className="mt-1 text-hec-small text-hec-ink-soft">
                  {FIGURE.netClosed(payrollLocked === true ? SOURCE.payrollPaid : payrollLocked === false ? SOURCE.payrollNow : null)}
                  {showingMode === "live" ? " The figures above are the live ones." : ""}
                </p>
              )}
              {snapUnknown && (
                // The hook works the net from the live figures when no snapshot was read.
                <p className="mt-1 text-hec-small text-hec-ink-soft">
                  Worked out from the live figures: whether {monthLabel} was closed could not be checked.
                </p>
              )}
              <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-hec-ink">
                <span
                  className={`whitespace-nowrap font-sans text-hec-display font-semibold tabular-nums ${
                    (data?.netActual ?? 0) < 0 ? "text-hec-danger" : "text-hec-ink"
                  }`}
                >
                  {formatVND(data?.netActual ?? 0)}
                </span>
                {(data?.netActual ?? 0) < 0 && (
                  <span className="inline-flex items-center gap-1 text-hec-small font-medium text-hec-danger">
                    <AlertTriangle aria-hidden className="h-4 w-4" />
                    Loss
                  </span>
                )}
              </p>
              <p className="text-hec-small tabular-nums text-hec-ink-soft">
                Projected: <Money amount={data?.netProjected ?? 0} />
              </p>
              </>
              )}
              <div className="mt-1 text-hec-small">
                <DurationVarianceNotice
                  count={data?.payrollDiscrepancies ?? 0}
                  varianceAmount={data?.payrollVariance}
                />
              </div>
            </section>
          </>
        )}
      </div>
    </>
  );
}

/** A figure that did not arrive: a dash for the eye, the words for a screen reader. Never 0. */
function Unavailable() {
  return (
    <>
      <span aria-hidden>—</span>
      <span className="sr-only">Figure unavailable</span>
    </>
  );
}
