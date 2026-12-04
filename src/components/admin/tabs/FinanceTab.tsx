import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation, useSearchParams } from "react-router-dom";
import { AdminTuitionListEnhanced } from "@/components/admin/AdminTuitionListEnhanced";
import { TuitionBulkDownload } from "@/components/admin/TuitionBulkDownload";
import { DiscountManager } from "@/components/admin/DiscountManager";
import { SiblingDiscountCompute } from "@/components/admin/SiblingDiscountCompute";
import { FinanceSummary } from "@/components/admin/FinanceSummary";
import { ExpendituresManager } from "@/components/admin/ExpendituresManager";
import { RecurringExpendituresManager } from "@/components/admin/RecurringExpendituresManager";
import { RecordedPaymentManager } from "@/components/admin/RecordedPaymentManager";
import { ReconciliationRegister } from "@/components/admin/ReconciliationRegister";
import { MonthPicker } from "@/components/MonthPicker";
import { dayjs, monthKey } from "@/lib/date";
import { useEarliestFinanceMonth } from "@/hooks/useEarliestFinanceMonth";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Wallet, Users, Lock, MoreHorizontal } from "lucide-react";
import { useMonthSnapshots } from "@/hooks/useMonthlyFinanceSnapshots";
import { SmartFamilyPaymentModal } from "@/components/admin/SmartFamilyPaymentModal";
import { BatchFamilyPaymentModal } from "@/components/admin/BatchFamilyPaymentModal";
import { QuickPayPanel } from "@/components/admin/QuickPayPanel";
import { CloseMonthDialog, useClosingKnown } from "@/components/admin/CloseMonthDialog";
import { EYEBROW, PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";
import { FINANCE_ACTIONS, FINANCE_GROUPS, isFinanceView, type FinanceView } from "@/lib/copy/finance";

/**
 * The address holds the period (`month=YYYY-MM`) beside the view (`sub=`), so a
 * refresh, Back or a shared link opens the same month (C1). No `month` = this
 * month (Hanoi); a value that is not a month, or is past the pickers' last
 * month, falls back to it and the address drops it. Every other parameter is
 * kept. Display state only: every view receives the month exactly as before.
 */
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const lastPickableMonth = () => dayjs().tz().add(2, "month").format("YYYY-MM");
function readMonth(raw: string | null, earliest?: string | null): string | null {
  if (raw === null || !MONTH_RE.test(raw)) return null;
  if (raw < "2000-01" || raw > lastPickableMonth()) return null;
  // Before the first month with money the pickers offer nothing, so it is not a period to show.
  if (earliest && MONTH_RE.test(earliest) && raw < earliest) return null;
  return raw;
}

const FinanceTab = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pathname } = useLocation();
  // An unknown or empty `?sub=` shows the default view instead of a blank page
  // with no tab selected (R1 m1), and the address is corrected in place.
  const rawSub = searchParams.get("sub");
  const knownSub = isFinanceView(rawSub);
  const sub: FinanceView = knownSub ? (rawSub as FinanceView) : "summary";
  const { data: earliestMonth } = useEarliestFinanceMonth();
  const rawMonth = searchParams.get("month");
  const urlMonth = readMonth(rawMonth, earliestMonth);
  const currentMonth = urlMonth ?? monthKey();
  useEffect(() => {
    const badSub = rawSub !== null && !knownSub;
    const badMonth = rawMonth !== null && urlMonth === null;
    if (!badSub && !badMonth) return;
    const next = new URLSearchParams(window.location.search);
    if (badSub) next.delete("sub");
    if (badMonth) next.delete("month");
    setSearchParams(next, { replace: true });
  }, [rawSub, knownSub, rawMonth, urlMonth, setSearchParams]);

  // One writer for both: a view or a month changes only its own parameter. It
  // starts from the address as it is NOW (BrowserRouter writes it at once),
  // not as last rendered: the router re-renders in a transition, so a month
  // picked and a view opened right after would otherwise put the old month back.
  // A view opened from the tabs is a step Back returns from (R5 m4: it replaced
  // the entry, so Back left Finance); a month picked replaces the entry.
  const setParam = useCallback(
    (key: "sub" | "month", value: string) => {
      const next = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
      if (next.get(key) === value) return;
      next.set(key, value);
      setSearchParams(next, { replace: key === "month" });
    },
    [setSearchParams],
  );
  const openView = useCallback((v: string) => { if (isFinanceView(v)) setParam("sub", v); }, [setParam]);
  const setCurrentMonth = useCallback((m: string) => setParam("month", m), [setParam]);
  // The link to another view for the same month, keeping every other parameter
  // (the Summary's "records behind this figure" links). A link, so Back returns.
  const viewHref = useCallback(
    (view: FinanceView) => {
      const next = new URLSearchParams(searchParams);
      next.set("sub", view);
      next.set("month", currentMonth);
      return `${pathname}?${next.toString()}`;
    },
    [pathname, searchParams, currentMonth],
  );

  const [smartPaymentOpen, setSmartPaymentOpen] = useState(false);
  const [batchPaymentOpen, setBatchPaymentOpen] = useState(false);
  const [closeMonthOpen, setCloseMonthOpen] = useState(false);
  // "Re-close" when the month already has a closing copy (R5 m1). The same read the
  // Close dialog makes (it is always mounted below), so no new request; while it is
  // unread or failed the label stays "Close" and the dialog checks for itself.
  const { data: monthCopy } = useMonthSnapshots(currentMonth);
  // A month whose closing is "not known" (the Summary found a billed child unpriced and missing
  // from the copy) says Close, not Re-close (C4, R7 Minor 2); the dialog says why Close is off.
  const closing = useClosingKnown(currentMonth);
  // The month in words, as the Summary, the month picker and the Close dialog say it (C4, R7 Minor 9:
  // "Close Dec 2026" beside "December 2026"). The actions now have their own row, so it fits.
  const closeLabel = FINANCE_ACTIONS.close(dayjs(currentMonth + "-01").format("MMMM YYYY"), (monthCopy?.length ?? 0) > 0 && closing.notKnown === 0);
  const period ={ value: currentMonth, onChange: setCurrentMonth };
  const monthPicker = (
    <MonthPicker {...period} minMonth={earliestMonth} maxMonth={lastPickableMonth()} />
  );

  // The panels are drawn once, below every group of views (see the nav below).
  const [panelHost, setPanelHost] = useState<HTMLDivElement | null>(null);
  const activeGroup = FINANCE_GROUPS.find((g) => g.views.some((v) => v.value === sub))?.key ?? FINANCE_GROUPS[0].key;
  const viewLabel = FINANCE_GROUPS.flatMap((g) => g.views).find((v) => v.value === sub)?.label ?? "Summary";

  const renderView = (view: FinanceView): ReactNode => {
    switch (view) {
      case "summary":
        return <FinanceSummary period={period} viewHref={viewHref} />;
      case "overview":
        return (
          <>
            {monthPicker}
            <AdminTuitionListEnhanced month={currentMonth} />
          </>
        );
      case "quickpay":
        return (
          <>
            {monthPicker}
            <QuickPayPanel month={currentMonth} />
          </>
        );
      case "bulk":
        return (
          <>
            {monthPicker}
            <TuitionBulkDownload key={currentMonth} month={currentMonth} />
          </>
        );
      case "recorded":
        return <RecordedPaymentManager period={period} />;
      case "audit":
        return <ReconciliationRegister />;
      case "discounts":
        return <DiscountManager />;
      case "expenditures":
        return (
          <>
            {monthPicker}
            <RecurringExpendituresManager selectedMonth={currentMonth} />
            <ExpendituresManager selectedMonth={currentMonth} />
          </>
        );
      case "sibling":
        return <SiblingDiscountCompute />;
      default:
        return null;
    }
  };

  return (
    <>
      <SmartFamilyPaymentModal open={smartPaymentOpen} onClose={() => setSmartPaymentOpen(false)} />
      <BatchFamilyPaymentModal open={batchPaymentOpen} onClose={() => setBatchPaymentOpen(false)} />
      <CloseMonthDialog open={closeMonthOpen} month={currentMonth} onClose={() => setCloseMonthOpen(false)} />

      <PageHeader
        // C11 (R14-FINANCE Minor 8): one eyebrow for the Money pages, as the menu files them (Payroll already said "Money").
        eyebrow="Money"
        title="Tuition & Money"
        // On a phone the description gives way to the month's figures (R5 Major 9).
        description={<span className="hidden sm:inline">Bills, payments, costs and closing, one month at a time.</span>}
        className="mb-6"
        // The actions sit on their own row under the title at every width (C4, R7 Major 1):
        // beside it, at 1024 px with the sidebar, the three buttons left the title ~115 px and
        // it broke letter by letter ("Tuitio / n & / Mone / y").
        actionsPlacement="below"
        actions={
          <>
            {/* Phone and tablet (below lg, also a 1280 screen at 200 % zoom): one row, the
                family payment first and the rest in a menu, so the first screen reaches the
                month's figures (R5 Major 9, R7 Minor 8; C5, R8 Minor 9: at 768 the three buttons
                took two rows). Same handlers. */}
            <div className="flex min-w-full gap-2 lg:hidden">
              <Button onClick={() => setSmartPaymentOpen(true)} className="min-h-hec-target min-w-0 flex-1 gap-2 whitespace-normal">
                <Wallet className="h-4 w-4 shrink-0" aria-hidden />
                {FINANCE_ACTIONS.phonePrimary}
              </Button>
              {/* Not modal: a dialog opened from an item must not inherit the menu's pointer lock. */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="min-h-hec-target shrink-0 gap-1" aria-label={FINANCE_ACTIONS.phoneMoreLabel}>
                    <MoreHorizontal className="h-4 w-4" aria-hidden />
                    {FINANCE_ACTIONS.phoneMore}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[14rem]">
                  <DropdownMenuItem className="min-h-hec-target gap-2" onSelect={() => setBatchPaymentOpen(true)}>
                    <Users className="h-4 w-4" aria-hidden />
                    {FINANCE_ACTIONS.batch}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="min-h-hec-target gap-2" onSelect={() => setCloseMonthOpen(true)}>
                    <Lock className="h-4 w-4" aria-hidden />
                    {closeLabel}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="hidden lg:flex lg:flex-wrap lg:items-center lg:gap-3">
              <Button onClick={() => setSmartPaymentOpen(true)} className="min-h-hec-target gap-2">
                <Wallet className="h-4 w-4" aria-hidden />
                {FINANCE_ACTIONS.single}
              </Button>
              <Button onClick={() => setBatchPaymentOpen(true)} variant="outline" className="min-h-hec-target gap-2">
                <Users className="h-4 w-4" aria-hidden />
                {FINANCE_ACTIONS.batch}
              </Button>
              <Button onClick={() => setCloseMonthOpen(true)} variant="outline" className="min-h-hec-target gap-2">
                <Lock className="h-4 w-4" aria-hidden />
                {closeLabel}
              </Button>
            </div>
          </>
        }
      />

      {/* The nine views grouped by job (C1, R2 "what it would take"): Overview, Bills,
          Money in, Money out, Checks. Same views, same `sub` keys (AdminAlerts deep-links
          ?sub=audit). From sm each group is its own labelled underline strip; a strip
          activates on Enter, Space or a click (manual activation), so tabbing from one
          group to the next never switches the view on its way. On a phone the same
          groups are one labelled select (nine wrapped tabs took a third of the screen).
          Every group's panels are portalled into one place under the nav, so the open
          view always sits below all the groups; Radix keeps the tab/panel wiring. */}
      <nav aria-label="Finance views">
        {/* The view picker below lg too (C5, R8 Minor 9: at 768 the groups took two tab rows). */}
        <div className="space-y-1 lg:hidden">
          <Label htmlFor="finance-view-select" className="text-hec-small font-medium text-hec-ink-soft">
            Finance view
          </Label>
          <Select value={sub} onValueChange={openView}>
            <SelectTrigger id="finance-view-select" className="min-h-hec-target w-full">
              <SelectValue>{viewLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {FINANCE_GROUPS.map((group) => (
                <SelectGroup key={group.key}>
                  <SelectLabel className="text-hec-caption uppercase tracking-wider text-hec-ink-soft">{group.label}</SelectLabel>
                  {group.views.map((v) => (
                    <SelectItem key={v.value} value={v.value}>{v.label}</SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="hidden flex-wrap items-end gap-x-8 gap-y-4 lg:flex">
          {FINANCE_GROUPS.map((group) => (
            <div key={group.key} className="min-w-0 max-w-full">
              <p aria-hidden="true" className={EYEBROW}>{group.label}</p>
              <UnderlineTabs
                label={`${group.label} views`}
                items={group.views}
                activationMode="manual"
                value={group.key === activeGroup ? sub : ""}
                onValueChange={openView}
              >
                {panelHost
                  ? createPortal(
                      <>
                        {group.views.map((v) => (
                          <UnderlineTabsContent key={v.value} value={v.value} className="space-y-4">
                            {renderView(v.value)}
                          </UnderlineTabsContent>
                        ))}
                      </>,
                      panelHost,
                    )
                  : null}
              </UnderlineTabs>
            </div>
          ))}
        </div>
      </nav>
      <div ref={setPanelHost} />
    </>
  );
};

export default FinanceTab;
