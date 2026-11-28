import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
import { dayjs } from "@/lib/date";
import { useEarliestFinanceMonth } from "@/hooks/useEarliestFinanceMonth";
import { Button } from "@/components/ui/button";
import { Wallet, Users, Lock } from "lucide-react";
import { SmartFamilyPaymentModal } from "@/components/admin/SmartFamilyPaymentModal";
import { BatchFamilyPaymentModal } from "@/components/admin/BatchFamilyPaymentModal";
import { QuickPayPanel } from "@/components/admin/QuickPayPanel";
import { CloseMonthDialog } from "@/components/admin/CloseMonthDialog";
import { PageHeader, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";

// The nine views, ordered by use (R2 "what it would take"): money in (Summary,
// Tuition, Recorded, Quick Pay), money out (Expenditures), then the tools
// (Audit, Discounts, Siblings, Bulk Download). Only the order changed: the
// `sub` values are deep-link contracts (AdminAlerts: ?sub=audit).
const FINANCE_VIEWS = [
  { value: "summary", label: "Summary" },
  { value: "overview", label: "Tuition" },
  { value: "recorded", label: "Recorded" },
  { value: "quickpay", label: "Quick Pay" },
  { value: "expenditures", label: "Expenditures" },
  { value: "audit", label: "Audit" },
  { value: "discounts", label: "Discounts" },
  { value: "sibling", label: "Siblings" },
  { value: "bulk", label: "Bulk Download" },
];

const FinanceTab = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  // An unknown or empty `?sub=` shows the default view instead of a blank page
  // with no tab selected (R1 m1), and the address is corrected in place.
  const rawSub = searchParams.get("sub");
  const knownSub = rawSub !== null && FINANCE_VIEWS.some((v) => v.value === rawSub);
  const sub = knownSub ? (rawSub as string) : "summary";
  useEffect(() => {
    if (rawSub === null || knownSub) return;
    const next = new URLSearchParams(searchParams);
    next.delete("sub");
    setSearchParams(next, { replace: true });
  }, [rawSub, knownSub, searchParams, setSearchParams]);
  const [smartPaymentOpen, setSmartPaymentOpen] = useState(false);
  const [batchPaymentOpen, setBatchPaymentOpen] = useState(false);
  const [closeMonthOpen, setCloseMonthOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(dayjs().format("YYYY-MM"));
  const { data: earliestMonth } = useEarliestFinanceMonth();


  return (
    <>
      <SmartFamilyPaymentModal open={smartPaymentOpen} onClose={() => setSmartPaymentOpen(false)} />
      <BatchFamilyPaymentModal open={batchPaymentOpen} onClose={() => setBatchPaymentOpen(false)} />
      <CloseMonthDialog open={closeMonthOpen} month={currentMonth} onClose={() => setCloseMonthOpen(false)} />

      <PageHeader
        eyebrow="Finance"
        title="Tuition & Money"
        description="Live billing, payments, payroll, and audit-grade closes."
        className="mb-6"
        actions={
          <>
            <Button onClick={() => setSmartPaymentOpen(true)} className="min-h-hec-target gap-2">
              <Wallet className="h-4 w-4" aria-hidden />
              Single Family
            </Button>
            <Button onClick={() => setBatchPaymentOpen(true)} variant="outline" className="min-h-hec-target gap-2">
              <Users className="h-4 w-4" aria-hidden />
              Batch Payment
            </Button>
            <Button onClick={() => setCloseMonthOpen(true)} variant="outline" className="min-h-hec-target gap-2">
              <Lock className="h-4 w-4" aria-hidden />
              Close Month
            </Button>
          </>
        }
      />

      <UnderlineTabs
        label="Finance views"
        items={FINANCE_VIEWS}
        // Below sm the nine views wrap onto rows instead of scrolling off the
        // edge cut mid-word ("Bulk Downlo", R1 m9); every label stays whole.
        listClassName="max-sm:flex-wrap max-sm:gap-x-4"
        value={sub}
        onValueChange={(v) => { const next = new URLSearchParams(searchParams); next.set("sub", v); setSearchParams(next, { replace: true }); }}
      >
      <UnderlineTabsContent value="summary" className="space-y-4">
        <FinanceSummary />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="overview" className="space-y-4">
        <MonthPicker value={currentMonth} onChange={setCurrentMonth} minMonth={earliestMonth} maxMonth={dayjs().add(2, "month").format("YYYY-MM")} />
        <AdminTuitionListEnhanced month={currentMonth} />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="quickpay" className="space-y-4">
        <MonthPicker value={currentMonth} onChange={setCurrentMonth} minMonth={earliestMonth} maxMonth={dayjs().add(2, "month").format("YYYY-MM")} />
        <QuickPayPanel month={currentMonth} />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="bulk">
        <TuitionBulkDownload month={currentMonth} />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="recorded">
        <RecordedPaymentManager />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="audit">
        <ReconciliationRegister />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="discounts">
        <DiscountManager />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="expenditures" className="space-y-4">
        <MonthPicker value={currentMonth} onChange={setCurrentMonth} minMonth={earliestMonth} maxMonth={dayjs().add(2, "month").format("YYYY-MM")} />
        <RecurringExpendituresManager selectedMonth={currentMonth} />
        <ExpendituresManager selectedMonth={currentMonth} />
      </UnderlineTabsContent>

      <UnderlineTabsContent value="sibling">
        <SiblingDiscountCompute />
      </UnderlineTabsContent>
      </UnderlineTabs>
    </>
  );
};

export default FinanceTab;
