import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { format } from "date-fns";
import { Trash2, Edit, Plus } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PlaceholderCard } from "@/components/ui/loading";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ALLOCATION_MODES, describeAllocation, staffKey, splitStaffKey } from "@/lib/finance/allocationTarget";
import { formatVND } from "@/lib/money";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { EmptyState, ErrorState, Money, RowActions, RowItem, RowList, Table, Tbody, Td, TdNum, Th, Thead, Tr } from "@/components/aurelia";

export function ExpendituresManager({ selectedMonth }: { selectedMonth: string }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  // The row whose delete is waiting for the admin's answer in the confirm dialog.
  const [pendingDelete, setPendingDelete] = useState<any | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [memo, setMemo] = useState("");
  const [date, setDate] = useState<Date>(new Date());
  // Who carries this cost in the class report. A one-off could not reach
  // a class at all before - only recurring templates could - so a repair
  // to one room, or a course fee for one assistant, was always billed to
  // the school and that class kept looking cheaper than it was.
  const [allocationMode, setAllocationMode] = useState("none");
  const [allocationClassId, setAllocationClassId] = useState("");
  const [allocationStaff, setAllocationStaff] = useState("");

  const queryClient = useQueryClient();

  const { data: targets } = useQuery({
    queryKey: ["allocation-targets"],
    enabled: dialogOpen,
    queryFn: async () => {
      const [classes, teachers, assistants] = await Promise.all([
        supabase.from("classes").select("id, name, is_active").order("name"),
        supabase.from("teachers").select("id, full_name, is_active").order("full_name"),
        supabase.from("teaching_assistants").select("id, full_name, is_active").order("full_name"),
      ]);
      if (classes.error) throw classes.error;
      if (teachers.error) throw teachers.error;
      if (assistants.error) throw assistants.error;
      return {
        classes: classes.data ?? [],
        staff: [
          ...(teachers.data ?? []).map((x) => ({ key: staffKey(x.id, null), name: x.full_name, kind: "Teacher", active: x.is_active !== false })),
          ...(assistants.data ?? []).map((x) => ({ key: staffKey(null, x.id), name: x.full_name, kind: "Assistant", active: x.is_active !== false })),
        ],
      };
    },
  });

  const { data: expenditures, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["expenditures", selectedMonth],
    queryFn: async () => {
      const startDate = `${selectedMonth}-01`;
      const nextMonth = new Date(startDate);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const endDate = format(nextMonth, "yyyy-MM-dd");

      const { data, error } = await supabase
        .from("expenditures")
        .select("*")
        .gte("date", startDate)
        .lt("date", endDate)
        .order("date", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data: any) => {
      if (editingId) {
        const { error } = await supabase
          .from("expenditures")
          .update(data)
          .eq("id", editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("expenditures")
          .insert(data);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editingId ? "Expenditure updated" : "Expenditure created");
      queryClient.invalidateQueries({ queryKey: ["expenditures"] });
      queryClient.invalidateQueries({ queryKey: ["finance-summary"] });
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
      queryClient.invalidateQueries({ queryKey: ["class-finance"] });
      handleCloseDialog();
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to save expenditure");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("expenditures")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Expenditure deleted");
      queryClient.invalidateQueries({ queryKey: ["expenditures"] });
      queryClient.invalidateQueries({ queryKey: ["finance-summary"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to delete expenditure");
    },
  });

  const handleSave = () => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    if (!category.trim()) {
      toast.error("Please enter a category");
      return;
    }
    if (allocationMode === "class" && !allocationClassId) {
      toast.error("Choose which class carries this cost");
      return;
    }
    if (allocationMode === "staff" && !allocationStaff) {
      toast.error("Choose whose classes carry this cost");
      return;
    }

    const staff = splitStaffKey(allocationStaff);
    saveMutation.mutate({
      amount: Math.round(parseFloat(amount)),
      category: category.trim(),
      memo: memo.trim() || null,
      date: format(date, "yyyy-MM-dd"),
      allocation_mode: allocationMode,
      allocation_class_id: allocationMode === "class" ? allocationClassId || null : null,
      allocation_teacher_id: allocationMode === "staff" ? staff.teacherId : null,
      allocation_assistant_id: allocationMode === "staff" ? staff.assistantId : null,
    });
  };

  const handleEdit = (exp: any) => {
    setEditingId(exp.id);
    setAmount(exp.amount.toString());
    setCategory(exp.category);
    setMemo(exp.memo || "");
    setDate(new Date(exp.date));
    setAllocationMode(exp.allocation_mode ?? "none");
    setAllocationClassId(exp.allocation_class_id ?? "");
    setAllocationStaff(staffKey(exp.allocation_teacher_id, exp.allocation_assistant_id));
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingId(null);
    setAmount("");
    setCategory("");
    setMemo("");
    setDate(new Date());
    setAllocationMode("none");
    setAllocationClassId("");
    setAllocationStaff("");
  };

  
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Expenditures</CardTitle>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Add Expenditure
            </Button>
          </DialogTrigger>
          <DialogContent className="grid-cols-[minmax(0,1fr)]">
            <DialogHeader>
              <DialogTitle>{editingId ? "Edit" : "Add"} Expenditure</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="expenditure-amount">Amount (VND)</Label>
                <Input
                  id="expenditure-amount"
                  type="number"
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="text-hec-body tabular-nums"
                  aria-describedby="expenditure-amount-help"
                />
                <p id="expenditure-amount-help" className="text-hec-caption text-hec-ink-soft">
                  Whole đồng, more than 0.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="expenditure-category">Category</Label>
                <Input
                  id="expenditure-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g., Supplies, Utilities, etc."
                  className="text-hec-body"
                />
              </div>
              <div className="space-y-2 rounded-hec-md border border-hec-line p-3">
                <Label id="expenditure-allocation-label">Who pays for this?</Label>
                <Select value={allocationMode} onValueChange={setAllocationMode}>
                  <SelectTrigger aria-labelledby="expenditure-allocation-label"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ALLOCATION_MODES.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-hec-caption text-hec-ink-soft">
                  {ALLOCATION_MODES.find((m) => m.value === allocationMode)?.hint}
                </p>
                {allocationMode === "class" && (
                  <Select value={allocationClassId} onValueChange={setAllocationClassId}>
                    <SelectTrigger aria-label="Class that carries this cost"><SelectValue placeholder="Choose a class" /></SelectTrigger>
                    <SelectContent>
                      {(targets?.classes ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}{c.is_active === false ? " (archived)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {allocationMode === "staff" && (
                  <Select value={allocationStaff} onValueChange={setAllocationStaff}>
                    <SelectTrigger aria-label="Teacher or assistant whose classes carry this cost"><SelectValue placeholder="Choose a teacher or assistant" /></SelectTrigger>
                    <SelectContent>
                      {(targets?.staff ?? []).map((x) => (
                        <SelectItem key={x.key} value={x.key}>
                          {x.name} · {x.kind}{x.active ? "" : " (archived)"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="expenditure-memo">Memo (optional)</Label>
                <Input
                  id="expenditure-memo"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="Additional notes"
                  className="text-hec-body"
                />
              </div>
              <div className="space-y-2">
                <Label id="expenditure-date-label">Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      aria-labelledby="expenditure-date-label"
                      aria-describedby="expenditure-date-value"
                      className={cn("w-full justify-start text-left font-normal")}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" aria-hidden="true" />
                      <span id="expenditure-date-value">{format(date, "PPP")}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={(d) => d && setDate(d)}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="outline" onClick={handleCloseDialog} className="w-full sm:w-auto">
                  Close without saving
                </Button>
                <Button onClick={handleSave} disabled={saveMutation.isPending} className="w-full sm:flex-1">
                  {saveMutation.isPending ? "Saving..." : editingId ? "Save changes" : "Add expenditure"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <PlaceholderCard rows={4} />
        ) : isError ? (
          <ErrorState
            title="This month's expenditures could not be loaded"
            body="Nothing was changed. The list is not empty; it did not arrive."
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : expenditures && expenditures.length > 0 ? (
          <>
            <div className="hidden sm:block">
              <Table caption="Expenditures this month">
                <Thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Category</Th>
                    <Th>Memo</Th>
                    <Th numeric>Amount</Th>
                    <Th numeric>Actions</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {expenditures.map((exp) => (
                    <Tr key={exp.id}>
                      <Td className="whitespace-nowrap">{format(new Date(exp.date), "MMM d, yyyy")}</Td>
                      <Td>
                        {exp.category}
                        {exp.allocation_mode && exp.allocation_mode !== "none" && (
                          <span className="block text-hec-caption text-hec-ink-soft">
                            {describeAllocation(exp.allocation_mode)}
                          </span>
                        )}
                      </Td>
                      <Td className="text-hec-ink-soft">{exp.memo || "—"}</Td>
                      <TdNum className="font-medium">
                        <Money amount={exp.amount} />
                      </TdNum>
                      <Td>
                        <RowActions>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleEdit(exp)}
                            aria-label={`Edit ${exp.category}, ${formatVND(exp.amount)}, ${format(new Date(exp.date), "d MMM yyyy")}`}
                          >
                            <Edit className="h-4 w-4" aria-hidden="true" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setPendingDelete(exp)}
                            aria-label={`Delete ${exp.category}, ${formatVND(exp.amount)}, ${format(new Date(exp.date), "d MMM yyyy")}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </RowActions>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
            <RowList className="sm:hidden" aria-label="Expenditures this month">
              {expenditures.map((exp) => (
                <RowItem
                  key={exp.id}
                  title={exp.category}
                  description={
                    exp.allocation_mode && exp.allocation_mode !== "none"
                      ? describeAllocation(exp.allocation_mode)
                      : undefined
                  }
                  trailing={<Money amount={exp.amount} className="font-medium" />}
                  fields={[
                    { label: "Date", value: format(new Date(exp.date), "MMM d, yyyy") },
                    { label: "Memo", value: exp.memo || "—" },
                  ]}
                  actions={
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(exp)}
                        aria-label={`Edit ${exp.category}, ${formatVND(exp.amount)}, ${format(new Date(exp.date), "d MMM yyyy")}`}
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        variant="destructive-quiet"
                        size="sm"
                        onClick={() => setPendingDelete(exp)}
                        aria-label={`Delete ${exp.category}, ${formatVND(exp.amount)}, ${format(new Date(exp.date), "d MMM yyyy")}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Delete
                      </Button>
                    </>
                  }
                />
              ))}
            </RowList>
          </>
        ) : (
          <EmptyState
            kind="none"
            compact
            title="No expenditures recorded for this month"
            body="Costs you add here count towards this month's operating costs."
          />
        )}
      </CardContent>
      <ConfirmDestructiveDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
        title={
          pendingDelete
            ? `Delete the ${pendingDelete.category} expenditure of ${formatVND(pendingDelete.amount)}?`
            : "Delete this expenditure?"
        }
        description={
          pendingDelete ? (
            <span className="block space-y-2">
              <span className="block">
                {format(new Date(pendingDelete.date), "d MMMM yyyy")}
                {pendingDelete.memo ? ` · ${pendingDelete.memo}` : ""}. This cannot be undone.
              </span>
              <span className="block rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
                <span className="block font-medium text-hec-danger">What will change</span>
                <span className="block">
                  <span className="whitespace-nowrap">{formatVND(pendingDelete.amount)}</span> stops counting in this month's operating costs
                  {pendingDelete.allocation_mode && pendingDelete.allocation_mode !== "none"
                    ? " and in the class report it was allocated to"
                    : ""}
                  .
                </span>
                {pendingDelete.source_kind === "payroll" ? (
                  <span className="mt-1 block">
                    This row was booked from Payroll. If its payroll month is closed, the database refuses the delete and nothing changes.
                  </span>
                ) : null}
              </span>
            </span>
          ) : (
            "This cannot be undone."
          )
        }
        keepLabel="Keep the expenditure"
        actionLabel="Delete the expenditure"
        busyLabel="Deleting..."
        onConfirm={() => (pendingDelete ? deleteMutation.mutateAsync(pendingDelete.id) : undefined)}
      />
    </Card>
  );
}
