import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { TuitionSummaryCards } from "@/components/admin/tuition/TuitionSummaryCards";
import { TuitionToolbar } from "@/components/admin/tuition/TuitionToolbar";
import { TuitionStudentCard } from "@/components/admin/tuition/TuitionStudentCard";
import { TuitionStudentTable } from "@/components/admin/tuition/TuitionStudentTable";
import { dayjs } from "@/lib/date";
import { getPaymentStatus } from "@/lib/tuitionStatus";
import { largestFirst } from "@/lib/tuitionRows";
import { motion, AnimatePresence } from "framer-motion";
import { motionDur, ease, useMotionLevel } from "@/components/fx";
import { CheckSquare, X, CreditCard, LayoutGrid, Rows } from "lucide-react";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";
import { useLiveTuitionData } from "@/hooks/useLiveTuitionData";
import { RecordPaymentDialog } from "@/components/admin/RecordPaymentDialog";
import { BatchPaymentDialog } from "@/components/admin/BatchPaymentDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type Density = "card" | "table";
const DENSITY_KEY = "admin-tuition-density";

// A bill carries a balance in from earlier months: unpaid debt or credit.
const hasCarryIn = (item: { carry_in_debt?: number; carry_in_credit?: number }) =>
  (item.carry_in_debt ?? 0) > 0 || (item.carry_in_credit ?? 0) > 0;

interface AdminTuitionListEnhancedProps {
  month: string;
}

export const AdminTuitionListEnhanced = ({ month }: AdminTuitionListEnhancedProps) => {
  const [sortBy, setSortBy] = useState<"name" | "balance" | "total" | "class">("name");
  const [activeFilter, setActiveFilter] = useState("all");
  const [confirmationFilter, setConfirmationFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [paymentItem, setPaymentItem] = useState<any>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const motionLevel = useMotionLevel();
  const [density, setDensity] = useState<Density>(() => {
    if (typeof window === "undefined") return "card";
    const saved = localStorage.getItem(DENSITY_KEY) as Density | null;
    return saved === "table" ? "table" : "card";
  });

  useEffect(() => {
    localStorage.setItem(DENSITY_KEY, density);
  }, [density]);

  // Use live tuition data from calculate-tuition edge function
  const { data: tuitionData, isLoading, isError, error, refetch, isRefetching } = useLiveTuitionData(month);

  // Calculate summary statistics
  const stats = useMemo(() => {
    if (!tuitionData) return null;
    
    const getStatus = (item: any) => getPaymentStatus({
      carryOutDebt: item.carry_out_debt ?? 0,
      carryOutCredit: item.carry_out_credit ?? 0,
      totalAmount: item.total_amount ?? 0,
      monthPayments: item.recorded_payment ?? 0,
      settledInMonth: item.settled_in_month,
    });

    const settledCount = tuitionData.filter((i) => getStatus(i) === 'settled').length;
    const overpaidCount = tuitionData.filter((i) => getStatus(i) === 'overpaid').length;
    const underpaidCount = tuitionData.filter((i) => getStatus(i) === 'underpaid').length;
    const unpaidCount = tuitionData.filter((i) => getStatus(i) === 'unpaid').length;
    
    const totalBilled = tuitionData.reduce((sum, i) => sum + i.finalPayable, 0);
    // This month's own charges, and what the bills carry in on top of them.
    const monthCharges = tuitionData.reduce((sum, i) => sum + (i.total_amount ?? 0), 0);
    const withDebt = tuitionData.filter((i) => (i.carry_in_debt ?? 0) > 0);
    const withCredit = tuitionData.filter((i) => (i.carry_in_credit ?? 0) > 0);
    const carryInDebt = withDebt.reduce((sum, i) => sum + (i.carry_in_debt ?? 0), 0);
    const carryInCredit = withCredit.reduce((sum, i) => sum + (i.carry_in_credit ?? 0), 0);
    const totalCollected = tuitionData.reduce((sum, i) => sum + (i.recorded_payment ?? 0), 0);
    const totalOutstanding = tuitionData.reduce((sum, i) => sum + Math.max(0, i.balance), 0);
    const collectionRate = totalBilled > 0 ? (totalCollected / totalBilled) * 100 : 0;

    return {
      totalStudents: tuitionData.length,
      settledCount,
      overpaidCount,
      underpaidCount,
      unpaidCount,
      totalBilled,
      monthCharges,
      carryInDebt,
      carryDebtStudents: withDebt.length,
      carryInCredit,
      carryCreditStudents: withCredit.length,
      totalCollected,
      totalOutstanding,
      collectionRate,
      discountStudents: tuitionData.filter((i) => i.hasDiscount).length,
      siblingStudents: tuitionData.filter((i) => i.hasSiblings).length,
    };
  }, [tuitionData]);

  // Generate filter chips with counts
  const filterChips = useMemo(() => {
    if (!tuitionData) return [];
    
    const getStatus = (item: any) => getPaymentStatus({
      carryOutDebt: item.carry_out_debt ?? 0,
      carryOutCredit: item.carry_out_credit ?? 0,
      totalAmount: item.total_amount ?? 0,
      monthPayments: item.recorded_payment ?? 0,
      settledInMonth: item.settled_in_month,
    });
    
    const overpaid = tuitionData.filter((i) => getStatus(i) === 'overpaid').length;
    const settled = tuitionData.filter((i) => getStatus(i) === 'settled').length;
    const underpaid = tuitionData.filter((i) => getStatus(i) === 'underpaid').length;
    const unpaid = tuitionData.filter((i) => getStatus(i) === 'unpaid').length;
    const paid = settled + overpaid;

    return [
      { key: "all", label: "All", count: tuitionData.length },
      { key: "paid", label: "Paid", count: paid },
      { key: "overpaid", label: "Overpaid", count: overpaid },
      { key: "underpaid", label: "Underpaid", count: underpaid },
      { key: "settled", label: "Settled", count: settled },
      { key: "carried", label: "Carried over", count: tuitionData.filter(hasCarryIn).length },
      { key: "discount", label: "Discount", count: tuitionData.filter((i) => i.hasDiscount).length },
      { key: "siblings", label: "Siblings", count: tuitionData.filter((i) => i.hasSiblings).length },
    ];
  }, [tuitionData]);

  // Filter and sort data
  const filteredAndSortedData = useMemo(() => {
    if (!tuitionData) return [];

    const getStatus = (item: any) => getPaymentStatus({
      carryOutDebt: item.carry_out_debt ?? 0,
      carryOutCredit: item.carry_out_credit ?? 0,
      totalAmount: item.total_amount ?? 0,
      monthPayments: item.recorded_payment ?? 0,
      settledInMonth: item.settled_in_month,
    });

    let filtered = tuitionData;

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((item) => {
        const name = (item.students as any)?.full_name?.toLowerCase() || "";
        const classes = (item as any).classes?.map((c: any) => c.name.toLowerCase()).join(" ") || "";
        return name.includes(query) || classes.includes(query);
      });
    }

    if (activeFilter !== "all") {
      filtered = filtered.filter((item) => {
        const status = getStatus(item);
        switch (activeFilter) {
          case "carried": return hasCarryIn(item);
          case "discount": return item.hasDiscount;
          case "siblings": return item.hasSiblings;
          case "paid": return status === 'settled' || status === 'overpaid';
          case "overpaid": return status === 'overpaid';
          case "underpaid": return status === 'underpaid';
          case "settled": return status === 'settled';
          default: return true;
        }
      });
    }

    if (confirmationFilter !== "all") {
      filtered = filtered.filter((item) => 
        item.confirmation_status === confirmationFilter
      );
    }

    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "name":
          return ((a.students as any)?.full_name || "").localeCompare((b.students as any)?.full_name || "");
        case "balance":
          // Signed: balance is debt less credit, so the largest debt comes
          // first and the largest credit last. Ties keep the name order.
          return largestFirst(a.balance, b.balance)
            || ((a.students as any)?.full_name || "").localeCompare((b.students as any)?.full_name || "");
        case "total":
          return b.total_amount - a.total_amount;
        case "class":
          const aClass = (a as any).classes?.[0]?.name || "";
          const bClass = (b as any).classes?.[0]?.name || "";
          return aClass.localeCompare(bClass);
        default:
          return 0;
      }
    });

    return sorted;
  }, [tuitionData, sortBy, activeFilter, confirmationFilter, searchQuery]);

  // The summary card's "Carried over" link: show those students, or go back
  // to everyone when it is already showing them.
  const showCarriedOver = useCallback(() => {
    if (activeFilter === "carried") {
      setActiveFilter("all");
      return;
    }
    setActiveFilter("carried");
    setSortBy("balance");
    // Land on the toolbar and the list under it (the summary is no longer
    // sticky, so there is nothing to clear but the app bar: `scroll-mt-24`).
    // No smooth scroll when the person asked for less motion.
    toolbarRef.current?.scrollIntoView({ block: "start", behavior: motionLevel === "full" ? "smooth" : "auto" });
  }, [activeFilter, motionLevel]);

  const reviewQueueCount = useMemo(() => {
    return tuitionData?.filter((i) => i.confirmation_status === 'needs_review').length || 0;
  }, [tuitionData]);

  const toggleSelect = useCallback((studentId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (selectedIds.size === filteredAndSortedData.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredAndSortedData.map((i) => i.student_id)));
    }
  }, [filteredAndSortedData, selectedIds.size]);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const selectedItems = useMemo(() => {
    if (!tuitionData) return [];
    return tuitionData.filter((i) => selectedIds.has(i.student_id));
  }, [tuitionData, selectedIds]);

  return (
    // While selecting, the fixed bar sits over the end of the list: room under
    // the last rows so none is hidden behind it.
    <div className={`space-y-6 ${selectionMode ? "pb-28" : ""}`}>
      {/* Header: one title system across the Finance views ("<view>, <month>",
          serif h2 under the page's PageHeader), as on Summary. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-hec-h1 font-medium text-hec-ink">Tuition, {dayjs(month).format("MMMM YYYY")}</h2>
          <p className="text-hec-small text-hec-ink-soft">Every child's bill for the month.</p>
        </div>
        <div className="flex items-center gap-2">
          <ToggleGroup
            type="single"
            size="sm"
            value={density}
            onValueChange={(v) => v && setDensity(v as Density)}
            aria-label="List density"
            className="hidden md:inline-flex"
          >
            <ToggleGroupItem value="card" aria-label="Card view" className="min-h-hec-target min-w-hec-target rounded-hec-md text-hec-ink data-[state=on]:bg-hec-sunken">
              <LayoutGrid className="h-4 w-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="table" aria-label="Table view" className="min-h-hec-target min-w-hec-target rounded-hec-md text-hec-ink data-[state=on]:bg-hec-sunken">
              <Rows className="h-4 w-4" />
            </ToggleGroupItem>
          </ToggleGroup>
          <Button
            variant={selectionMode ? "secondary" : "outline"}
            size="sm"
            onClick={() => selectionMode ? exitSelectionMode() : setSelectionMode(true)}
            className="min-h-hec-target gap-2"
          >
            {selectionMode ? <X className="h-4 w-4" /> : <CheckSquare className="h-4 w-4" />}
            {selectionMode ? "Stop selecting" : "Select"}
          </Button>
        </div>
      </div>

      {/* Error state — surfaces edge-function failures instead of crashing */}
      {isError && (
        <ErrorState
          title={`The bills for ${dayjs(month).format("MMMM YYYY")} could not be loaded`}
          body={
            <>
              {(error as any)?.message || "The tuition calculation service returned an error."}
              {tuitionData ? " The figures below are from the last answer." : " No figure is shown rather than a zero."}
            </>
          }
          onRetry={() => refetch()}
          retrying={isRefetching}
          retryLabel="Retry"
          retryingLabel="Retrying…"
        />
      )}

      {/* Summary: in the flow, not sticky. It is two rows of figures (a whole
          screen at 375 px), so pinned it covered the list and the table's header. */}
      <TuitionSummaryCards
        stats={stats}
        isLoading={isLoading}
        onShowCarriedOver={showCarriedOver}
        carriedOverActive={activeFilter === "carried"}
      />

      {/* Toolbar */}
      <div ref={toolbarRef} className="scroll-mt-24">
      <TuitionToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sortBy={sortBy}
        onSortChange={(s) => setSortBy(s as any)}
        filters={filterChips}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        confirmationFilter={confirmationFilter}
        onConfirmationFilterChange={setConfirmationFilter}
        reviewQueueCount={reviewQueueCount}
        month={month}
        onRefresh={() => refetch()}
        isRefreshing={isRefetching}
        resultCount={isLoading || !tuitionData ? undefined : filteredAndSortedData.length}
        totalCount={tuitionData?.length}
      />
      </div>

      {/* Student List: loading, failed (the panel above; never an empty list), empty, filtered, ready */}
      {isLoading ? (
        <SkeletonRows rows={6} label={`Loading the bills for ${dayjs(month).format("MMMM YYYY")}`} />
      ) : !tuitionData ? (
        isError ? null : (
          <EmptyState kind="failed" title="The bills did not arrive" body="Refresh the bills to ask again." />
        )
      ) : tuitionData.length === 0 ? (
        <EmptyState
          kind="none"
          title={`No bills for ${dayjs(month).format("MMMM YYYY")}`}
          body="No child has an enrolment in this month."
        />
      ) : filteredAndSortedData.length === 0 ? (
        <EmptyState
          kind="filtered"
          title="No bill matches"
          body={
            searchQuery
              ? `No results for "${searchQuery}". Try a different search term.`
              : "No tuition records match your current filters."
          }
          action={
            <Button
              variant="outline"
              className="min-h-hec-target"
              onClick={() => {
                setSearchQuery("");
                setActiveFilter("all");
                setConfirmationFilter("all");
              }}
            >
              Show every bill
            </Button>
          }
        />
      ) : density === "table" ? (
        <TuitionStudentTable
          items={filteredAndSortedData}
          month={month}
          onRecordPay={(item) => setPaymentItem(item)}
          selectionMode={selectionMode}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onToggleAll={toggleSelectAll}
        />
      ) : (
        <div className="space-y-3">
          {filteredAndSortedData.map((item) => (
            <TuitionStudentCard
              key={item.id}
              item={item}
              month={month}
              onRecordPay={() => setPaymentItem(item)}
              selectionMode={selectionMode}
              isSelected={selectedIds.has(item.student_id)}
              onToggleSelect={toggleSelect}
            />
          ))}
        </div>
      )}

      {/* Floating bulk-action bar — visible whenever items are selected,
          regardless of where the user has scrolled. Replaces the legacy
          inline selection bar. */}
      <AnimatePresence>
        {selectionMode && (
          <motion.div
            // A sheet: the overlay token; Calm drops the rise, Off (or the OS
            // reduced-motion request) shows and hides it at once.
            initial={motionLevel === "off" ? false : { y: motionLevel === "full" ? 8 : 0, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={motionLevel === "off" ? { opacity: 0, transition: { duration: 0 } } : { y: motionLevel === "full" ? 8 : 0, opacity: 0 }}
            transition={{ duration: motionLevel === "off" ? 0 : motionDur.overlay, ease }}
            className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-2xl pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex flex-wrap items-center gap-3 rounded-hec-lg border border-hec-line bg-hec-raised px-4 py-3 shadow-hec-2">
              <Checkbox
                checked={selectedIds.size === filteredAndSortedData.length && filteredAndSortedData.length > 0}
                onCheckedChange={toggleSelectAll}
                aria-label="Select all"
              />
              <div className="min-w-0 flex-1">
                <p className="text-hec-body font-semibold text-hec-ink">
                  {selectedIds.size > 0 ? `${selectedIds.size} selected` : "Select students"}
                </p>
                <p className="text-hec-caption text-hec-ink-soft">
                  {filteredAndSortedData.length} visible
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={exitSelectionMode}
                className="min-h-hec-target gap-1.5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Stop selecting
              </Button>
              <Button
                size="sm"
                onClick={() => setBatchDialogOpen(true)}
                disabled={selectedIds.size === 0}
                className="min-h-hec-target gap-2"
              >
                <CreditCard className="h-4 w-4" />
                Batch Pay
                <Badge variant="secondary" className="border-transparent bg-hec-on-action/20 tabular-nums text-hec-on-action">
                  {selectedIds.size}
                </Badge>
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* The result count lives in the toolbar's FilterBar (live, polite). */}

      <RecordPaymentDialog
        open={!!paymentItem}
        onClose={() => setPaymentItem(null)}
        item={paymentItem}
        month={month}
      />

      <BatchPaymentDialog
        open={batchDialogOpen}
        onClose={() => {
          setBatchDialogOpen(false);
          exitSelectionMode();
        }}
        items={selectedItems}
        month={month}
      />
    </div>
  );
};
