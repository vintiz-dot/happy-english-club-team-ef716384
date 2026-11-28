import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MonthPicker } from "@/components/MonthPicker";
import { dayjs } from "@/lib/date";
import { toast } from "sonner";
import { AlertCircle, CheckCircle, Loader2, FileText } from "lucide-react";
import { StudentTuitionReviewCard } from "./StudentTuitionReviewCard";
import { Accordion } from "@/components/ui/accordion";
import Layout from "@/components/Layout";
import { useSearchParams } from "react-router-dom";
import { formatVND } from "@/lib/money";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";

export function TuitionReviewQueue() {
  const [searchParams] = useSearchParams();
  const initialMonth = searchParams.get("month") || dayjs().format("YYYY-MM");
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();
  // Stat card label and figure (Ivory: a sans label; counts and amounts ink,
  // sans, tabular - the Total Amount is the largest figure on the page).
  const statLabel = "font-sans text-hec-small font-medium text-hec-ink-soft";
  const statFigure = "whitespace-nowrap font-sans text-hec-h2 font-semibold tabular-nums text-hec-ink";
  const statCaption = "mt-1 text-hec-caption text-hec-ink-soft";

  const { data: reviewData, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["tuition-review-queue", selectedMonth],
    queryFn: async () => {
      // Fetch invoices with review flags
      const { data: invoices, error } = await supabase
        .from("invoices")
        .select(`
          *,
          students!inner(id, full_name, family_id)
        `)
        .eq("month", selectedMonth)
        .order("confirmation_status", { ascending: false });

      if (error) throw error;

      return invoices || [];
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async (invoiceIds: string[]) => {
      const { data, error } = await supabase.functions.invoke("confirm-tuition", {
        body: { invoiceIds, adjustedStatus: "confirmed" },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Tuition confirmed successfully");
      queryClient.invalidateQueries({ queryKey: ["tuition-review-queue"] });
      queryClient.invalidateQueries({ queryKey: ["admin-tuition-list"] });
      setSelectedStudents(new Set());
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to confirm tuition");
    },
  });

  const needsReview = useMemo(
    () => reviewData?.filter((i) => i.confirmation_status === "needs_review") || [],
    [reviewData]
  );

  const confirmed = useMemo(
    () => reviewData?.filter((i) => i.confirmation_status === "confirmed") || [],
    [reviewData]
  );

  const autoApproved = useMemo(
    () => reviewData?.filter((i) => i.confirmation_status === "auto_approved") || [],
    [reviewData]
  );

  // Group by flag type
  const groupedByFlag = useMemo(() => {
    const groups = new Map<string, any[]>();
    
    needsReview.forEach((invoice) => {
      const flags = invoice.review_flags as any[] || [];
      if (flags.length === 0) {
        const existing = groups.get("other") || [];
        groups.set("other", [...existing, invoice]);
      } else {
        flags.forEach((flag) => {
          const existing = groups.get(flag.type) || [];
          groups.set(flag.type, [...existing, invoice]);
        });
      }
    });

    return groups;
  }, [needsReview]);

  const stats = useMemo(() => {
    const totalNeedsReview = needsReview.length;
    const totalVND = needsReview.reduce((sum, i) => sum + (i.total_amount || 0), 0);
    const totalAutoApproved = autoApproved.length;
    
    // Calculate total difference amount (expected - actual)
    const totalDifference = needsReview.reduce((sum, i) => {
      const flags = i.review_flags as any[] || [];
      const adjustmentFlag = flags.find((f) => f.type === "tuition_adjustment");
      return sum + Math.abs(adjustmentFlag?.details?.difference || 0);
    }, 0);
    
    return {
      needsReview: totalNeedsReview,
      autoApproved: totalAutoApproved,
      totalVND,
      totalDifference,
    };
  }, [reviewData, needsReview, autoApproved]);

  const handleConfirmSelected = () => {
    if (selectedStudents.size === 0) {
      toast.error("No students selected");
      return;
    }
    confirmMutation.mutate(Array.from(selectedStudents));
  };

  const handleToggleStudent = (invoiceId: string) => {
    const newSet = new Set(selectedStudents);
    if (newSet.has(invoiceId)) {
      newSet.delete(invoiceId);
    } else {
      newSet.add(invoiceId);
    }
    setSelectedStudents(newSet);
  };

  
  const getFlagLabel = (flagType: string) => {
    const labels: Record<string, string> = {
      tuition_adjustment: "Tuition Adjustments",
      changed_after_confirmation: "Changed after it was confirmed",
      other: "Other Issues",
    };
    return labels[flagType] || flagType;
  };

  const monthLabel = dayjs(selectedMonth).format("MMMM YYYY");

  if (isLoading) {
    return (
      <Layout>
        <div className="space-y-6">
          <h1 className="font-display text-hec-display font-medium text-hec-ink">Tuition Review Queue</h1>
          <SkeletonRows rows={6} label={`Loading the bills to review for ${monthLabel}`} />
        </div>
      </Layout>
    );
  }

  // A failed read is never "All tuition reviewed": that would tell an admin nothing needs them.
  if (isError) {
    return (
      <Layout>
        <div className="space-y-6">
          <h1 className="font-display text-hec-display font-medium text-hec-ink">Tuition Review Queue</h1>
          <div className="flex flex-wrap items-center gap-4">
            <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          </div>
          <ErrorState
            title={`The bills for ${monthLabel} could not be loaded`}
            body="Nothing was confirmed. Try again, or choose another month."
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 pb-24">
        <div>
          <h1 className="font-display text-hec-display font-medium text-hec-ink">Tuition Review Queue</h1>
          <p className="text-hec-body text-hec-ink-soft">Review and confirm student tuition with discounts or anomalies</p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
        </div>

        {/* Stats Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className={statLabel}>Needs Review</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={statFigure}>{stats.needsReview}</div>
              <p className={statCaption}>Students flagged</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className={statLabel}>Auto-Approved</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={statFigure}>{stats.autoApproved}</div>
              <p className={statCaption}>Matches expected</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className={statLabel}>Total Difference</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={statFigure}>{formatVND(stats.totalDifference)}</div>
              <p className={statCaption}>Expected vs Actual</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className={statLabel}>Total Amount</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="whitespace-nowrap border-t-2 border-hec-ink pt-2 font-sans text-hec-h1 font-semibold tabular-nums text-hec-ink">{formatVND(stats.totalVND)}</div>
              <p className={statCaption}>Needs review total</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="needs_review" className="space-y-4">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="needs_review" className="gap-2">
              <AlertCircle className="h-4 w-4" />
              Needs Review
              {stats.needsReview > 0 && <Badge variant="warning" className="tabular-nums">{stats.needsReview}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="confirmed" className="gap-2">
              <CheckCircle className="h-4 w-4" />
              Confirmed
              <Badge variant="outline" className="tabular-nums">{confirmed.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="all" className="gap-2">
              <FileText className="h-4 w-4" />
              All
              <Badge variant="outline" className="tabular-nums">{reviewData?.length || 0}</Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="needs_review" className="space-y-4">
            {needsReview.length === 0 ? (
              <EmptyState
                kind="none"
                title={`No bill needs review for ${monthLabel}`}
                body="Every bill of the month is confirmed or matched what was expected."
              />
            ) : (
              <Accordion type="multiple" className="space-y-4">
                {Array.from(groupedByFlag.entries()).map(([flagType, invoices]) => (
                  <Card key={flagType}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <CardTitle className="">{getFlagLabel(flagType)}</CardTitle>
                          <CardDescription>{invoices.length} students</CardDescription>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-hec-target"
                          onClick={() => {
                            const ids = invoices.map((i) => i.id);
                            confirmMutation.mutate(ids);
                          }}
                          disabled={confirmMutation.isPending}
                        >
                          {confirmMutation.isPending ? "Confirming..." : `Confirm all ${invoices.length} ${invoices.length === 1 ? "bill" : "bills"}`}
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {invoices.map((invoice) => (
                        <StudentTuitionReviewCard
                          key={invoice.id}
                          invoice={invoice}
                          month={selectedMonth}
                          isSelected={selectedStudents.has(invoice.id)}
                          onToggleSelect={() => handleToggleStudent(invoice.id)}
                        />
                      ))}
                    </CardContent>
                  </Card>
                ))}
              </Accordion>
            )}
          </TabsContent>

          <TabsContent value="confirmed" className="space-y-4">
            {confirmed.length === 0 && (
              <EmptyState kind="none" compact title={`No confirmed bills for ${monthLabel} yet`} body="A bill appears here once someone confirms it." />
            )}
            {confirmed.map((invoice) => (
              <StudentTuitionReviewCard
                key={invoice.id}
                invoice={invoice}
                month={selectedMonth}
                isSelected={selectedStudents.has(invoice.id)}
                onToggleSelect={() => handleToggleStudent(invoice.id)}
              />
            ))}
          </TabsContent>

          <TabsContent value="all" className="space-y-4">
            {(reviewData?.length ?? 0) === 0 && (
              <EmptyState kind="none" compact title={`No bills saved for ${monthLabel}`} body="Bills appear here once calculate-tuition has saved them." />
            )}
            {reviewData?.map((invoice) => (
              <StudentTuitionReviewCard
                key={invoice.id}
                invoice={invoice}
                month={selectedMonth}
                isSelected={selectedStudents.has(invoice.id)}
                onToggleSelect={() => handleToggleStudent(invoice.id)}
              />
            ))}
          </TabsContent>
        </Tabs>

        {/* Bulk Actions Sticky Footer */}
        {selectedStudents.size > 0 && (
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hec-line bg-hec-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-hec-2">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <span className="text-hec-small font-medium tabular-nums text-hec-ink" aria-live="polite">{selectedStudents.size} students selected</span>
              <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
                <Button variant="outline" className="min-h-hec-target" onClick={() => setSelectedStudents(new Set())}>
                  Clear the selection
                </Button>
                <Button className="min-h-hec-target" onClick={handleConfirmSelected} disabled={confirmMutation.isPending}>
                  {confirmMutation.isPending && <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden />}
                  {confirmMutation.isPending
                    ? "Confirming..."
                    : `Confirm ${selectedStudents.size} selected ${selectedStudents.size === 1 ? "bill" : "bills"}`}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
