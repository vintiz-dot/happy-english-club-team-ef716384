import { useState, useEffect } from "react";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Users, Percent, Gift, Settings, XCircle, Trash2, Edit } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EditDiscountModal } from "./discount/EditDiscountModal";
import { dayjs } from "@/lib/date";
import { PlaceholderCard } from "@/components/ui/loading";

// Ivory badge classes per status label (DESIGN_SYSTEM s.15); the word carries the state.
const IVORY_STATUS: Record<string, string> = {
  Ended: "border-hec-line bg-hec-sunken text-hec-ink-soft",
  Scheduled: "border-hec-line bg-hec-sunken text-hec-ink",
  Active: "border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf",
};

interface FamilyDiscount {
  id: string;
  family_id: string;
  families: {
    name: string;
    sibling_percent_override: number | null;
  };
  students: Array<{
    id: string;
    full_name: string;
  }>;
}

interface DiscountAssignment {
  id: string;
  student_id: string;
  effective_from: string;
  effective_to: string | null;
  note: string | null;
  students: {
    full_name: string;
  };
  discount_definitions: {
    name: string;
    type: string;
    value: number;
    cadence: string;
  };
}

interface ReferralBonus {
  id: string;
  student_id: string;
  effective_from: string;
  effective_to: string | null;
  note: string | null;
  type: string;
  value: number;
  cadence: string;
  students: {
    full_name: string;
  };
}

export function DiscountManager() {
  const [selectedTab, setSelectedTab] = useState("family");
  const [selectedAssignments, setSelectedAssignments] = useState<string[]>([]);
  const [endingAssignment, setEndingAssignment] = useState<string | null>(null);
  const [removingAssignment, setRemovingAssignment] = useState<string | null>(null);
  const [editingAssignment, setEditingAssignment] = useState<any | null>(null);
  const [bulkEndDialogOpen, setBulkEndDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch family discounts (sibling discounts)
  const { data: familyDiscounts, isLoading: loadingFamily } = useQuery({
    queryKey: ["family-discounts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("families")
        .select(`
          id,
          name,
          sibling_percent_override,
          students:students!inner(
            id,
            full_name
          )
        `)
        .eq("is_active", true)
        .gte("students.is_active", true);

      if (error) throw error;
      return data;
    },
  });

  // Fetch special discount assignments
  const { data: specialDiscounts, isLoading: loadingSpecial } = useQuery({
    queryKey: ["special-discount-assignments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("discount_assignments")
        .select(`
          *,
          students(full_name),
          discount_definitions(name, type, value, cadence)
        `)
        .order("effective_from", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  // Fetch referral bonuses
  const { data: referralBonuses, isLoading: loadingReferral } = useQuery({
    queryKey: ["referral-bonuses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("referral_bonuses")
        .select(`
          *,
          students(full_name)
        `)
        .order("effective_from", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const getStatus = (effectiveFrom: string, effectiveTo: string | null) => {
    const today = dayjs().tz().format("YYYY-MM-DD");
    if (effectiveTo && effectiveTo < today) {
      return { label: "Ended" };
    }
    if (effectiveFrom > today) {
      return { label: "Scheduled" };
    }
    return { label: "Active" };
  };

  // D4 step 3B (G-15): ending or removing a discount or a referral bonus is a
  // checked change made as the signed-in admin. Ending from today reaches
  // nothing billed (tier 0, no dialog); a change that reaches a billed month
  // asks for a reason. Each change leaves its own row.
  const entityOf = (table: string) => (table === "referral_bonuses" ? "referral_bonus" : "discount_assignment");
  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ["special-discount-assignments"] });
    queryClient.invalidateQueries({ queryKey: ["referral-bonuses"] });
  };
  const changed = (op: string) => {
    refreshLists();
    toast({
      title: "Success",
      description: op === "remove" ? "Discount removed successfully" : "Discount ended successfully",
    });
    setEndingAssignment(null);
    setRemovingAssignment(null);
  };
  const money = useMoneyInput((_result, request) => changed(request.op));
  const change = async (table: string, op: "set_end" | "remove", args: Record<string, unknown>) => {
    const r = await money.run({ entity: entityOf(table), op, args });
    if (r.status === "refused") throw new Error(r.message);
    if (r.status === "dialog") {
      // the confirmation dialog steps aside for the reason dialog
      setEndingAssignment(null);
      setRemovingAssignment(null);
    }
    return r.status;
  };

  const endAssignmentMutation = useMutation({
    mutationFn: async ({ id, table }: { id: string; table: string }) => {
      const yesterday = dayjs().tz().subtract(1, "day").format("YYYY-MM-DD");
      return change(table, "set_end", { id, effective_to: yesterday });
    },
    onSuccess: (status) => {
      if (status === "done") changed("set_end");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const removeAssignmentMutation = useMutation({
    mutationFn: async ({ id, table }: { id: string; table: string }) => change(table, "remove", { id }),
    onSuccess: (status) => {
      if (status === "done") changed("remove");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const bulkEndMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const yesterday = dayjs().tz().subtract(1, "day").format("YYYY-MM-DD");
      const table = selectedTab === "special" ? "discount_assignments" : "referral_bonuses";
      const out = await money.runMany(ids.map((id) => ({
        entity: entityOf(table),
        op: "set_end",
        args: { id, effective_to: yesterday },
      })));
      if (out.error) throw new Error(out.error);
      return out;
    },
    onSuccess: (out) => {
      refreshLists();
      if (out.done > 0) {
        toast({
          title: "Success",
          description: `${out.done} discounts ended successfully`,
        });
      }
      if (out.refused.length > 0) {
        toast({
          title: `${out.refused.length} could not be ended`,
          description: out.refused[0].message,
          variant: "destructive",
        });
      }
      if (out.needReason.length > 0) {
        toast({
          title: `${out.needReason.length} reach months already billed`,
          description: "A reason is asked for each.",
        });
      }
      setSelectedAssignments([]);
      setBulkEndDialogOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const renderFamilyDiscounts = () => {
    if (loadingFamily) return <PlaceholderCard rows={2} />;
    if (!familyDiscounts || familyDiscounts.length === 0) {
      return (
        <div className="text-center py-8">
          <p className="text-hec-body text-hec-ink-soft">No active family discounts</p>
          <p className="text-hec-small text-hec-ink-soft mt-2">
            Family sibling discounts are applied automatically based on enrollment count
          </p>
        </div>
      );
    }

    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Family</TableHead>
            <TableHead>Students</TableHead>
            <TableHead>Sibling Discount %</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {familyDiscounts.map((family: any) => {
            // 0 means the family's sibling discount is switched off; only "not set" is the default 5.
            const siblingPercent = family.sibling_percent_override ?? 5;
            const siblingOff = Number(siblingPercent) === 0;
            return (
              <TableRow key={family.id}>
                <TableCell className="font-medium whitespace-normal break-words hyphens-none">{family.name}</TableCell>
                <TableCell className="whitespace-normal break-words hyphens-none">
                  {family.students.map((s: any) => s.full_name).join(", ")}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{siblingOff ? "Off (0%)" : `${siblingPercent}%`}</TableCell>
                <TableCell>
                  {siblingOff ? <Badge variant="outline">Off</Badge> : <Badge className={IVORY_STATUS.Active}>Active</Badge>}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  };

  const renderDiscountAssignments = (
    assignments: any[],
    loading: boolean,
    table: string,
    emptyMessage: string
  ) => {
    if (loading) return <PlaceholderCard rows={2} />;
    if (!assignments || assignments.length === 0) {
      return (
        <div className="text-center py-8">
          <p className="text-hec-body text-hec-ink-soft">{emptyMessage}</p>
        </div>
      );
    }

    const activeAssignments = assignments.filter((a) => {
      const status = getStatus(a.effective_from, a.effective_to);
      return status.label === "Active";
    });

    return (
      <div className="space-y-4">
        {selectedAssignments.length > 0 && (
          <div className="flex gap-2">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setBulkEndDialogOpen(true)}
              className="border border-hec-danger bg-transparent text-hec-danger hover:bg-hec-danger-tint"
            >
              <XCircle className="h-4 w-4 mr-2" />
              End Selected ({selectedAssignments.length})
            </Button>
          </div>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40px]">
                <Checkbox
                  aria-label="Select every active discount"
                  className="relative after:absolute after:-inset-3.5 after:content-['']"
                  checked={
                    activeAssignments.length > 0 &&
                    activeAssignments.every((a) => selectedAssignments.includes(a.id))
                  }
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setSelectedAssignments(activeAssignments.map((a) => a.id));
                    } else {
                      setSelectedAssignments([]);
                    }
                  }}
                />
              </TableHead>
              <TableHead>Student</TableHead>
              <TableHead>Definition</TableHead>
              <TableHead>Type/Value</TableHead>
              <TableHead>Effective Period</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {assignments.map((assignment: any) => {
              const status = getStatus(assignment.effective_from, assignment.effective_to);
              const isActive = status.label === "Active";
              const discountInfo =
                table === "discount_assignments"
                  ? assignment.discount_definitions
                  : assignment;
              
              return (
                <TableRow key={assignment.id}>
                  <TableCell>
                    {isActive && (
                      <Checkbox
                        aria-label={`Select ${assignment.students.full_name}`}
                        className="relative after:absolute after:-inset-3.5 after:content-['']"
                        checked={selectedAssignments.includes(assignment.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedAssignments([...selectedAssignments, assignment.id]);
                          } else {
                            setSelectedAssignments(
                              selectedAssignments.filter((id) => id !== assignment.id)
                            );
                          }
                        }}
                      />
                    )}
                  </TableCell>
                  <TableCell className="font-medium whitespace-normal break-words hyphens-none">
                    {assignment.students.full_name}
                  </TableCell>
                  <TableCell className="whitespace-normal break-words">
                    {table === "discount_assignments" ? discountInfo.name : "Referral Bonus"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {discountInfo.value}
                    {discountInfo.type === "percent" ? "%" : " VND"} - {discountInfo.cadence}
                  </TableCell>
                  <TableCell>
                    <div className="text-hec-small tabular-nums">
                      {assignment.effective_from}
                      {assignment.effective_to && ` to ${assignment.effective_to}`}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge className={IVORY_STATUS[status.label]}>{status.label}</Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Discount actions for ${assignment.students.full_name}`}>
                          <Settings className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {isActive && (
                          <DropdownMenuItem
                            onClick={() => setEndingAssignment(assignment.id)}
                          >
                            <XCircle className="h-4 w-4 mr-2" />
                            End Now
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => setEditingAssignment(assignment)}>
                          <Edit className="h-4 w-4 mr-2" />
                          Modify Dates/Memo
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setRemovingAssignment(assignment.id)}
                          className="text-hec-danger"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Remove Assignment
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  };

  // Display only: the child named in a confirm dialog, found in the lists already loaded.
  const assignmentName = (id: string | null): string | undefined => {
    if (!id) return undefined;
    const all = [...((specialDiscounts as any[]) ?? []), ...((referralBonuses as any[]) ?? [])];
    return all.find((a) => a?.id === id)?.students?.full_name ?? undefined;
  };

  return (
    <div className="space-y-6">
      <Tabs value={selectedTab} onValueChange={setSelectedTab}>
        <TabsList className="grid w-full grid-cols-1 min-[480px]:grid-cols-3 h-auto">
          <TabsTrigger value="family">Family Discounts</TabsTrigger>
          <TabsTrigger value="special">Special Discounts</TabsTrigger>
          <TabsTrigger value="referral">Referral Bonuses</TabsTrigger>
        </TabsList>

        <TabsContent value="family">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Family Sibling Discounts
              </CardTitle>
              <CardDescription>
                Families with multiple active students receive automatic sibling discounts
              </CardDescription>
            </CardHeader>
            <CardContent>{renderFamilyDiscounts()}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="special">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Percent className="h-5 w-5" />
                Special Discount Assignments
              </CardTitle>
              <CardDescription>
                Current beneficiaries of special discounts
              </CardDescription>
            </CardHeader>
            <CardContent>
              {renderDiscountAssignments(
                specialDiscounts || [],
                loadingSpecial,
                "discount_assignments",
                "No active beneficiaries"
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="referral">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Gift className="h-5 w-5" />
                Referral Bonus Assignments
              </CardTitle>
              <CardDescription>
                Current beneficiaries of referral bonuses
              </CardDescription>
            </CardHeader>
            <CardContent>
              {renderDiscountAssignments(
                referralBonuses || [],
                loadingReferral,
                "referral_bonuses",
                "No active beneficiaries"
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* End Discount Dialog */}
      <AlertDialog open={!!endingAssignment} onOpenChange={() => setEndingAssignment(null)}>
        <AlertDialogContent className="grid-cols-[minmax(0,1fr)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {assignmentName(endingAssignment)
                ? `End ${assignmentName(endingAssignment)}'s discount now?`
                : "End this discount now?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will set the effective end date to yesterday, stopping this discount from
              applying to future tuition calculations. A discount counts for a month when it is in
              force on at least one day of it, so this month's bill may still carry it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:flex-wrap">
            <AlertDialogCancel>{"Keep the discount"}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90"
              onClick={() =>
                endingAssignment &&
                endAssignmentMutation.mutate({
                  id: endingAssignment,
                  table:
                    selectedTab === "special" ? "discount_assignments" : "referral_bonuses",
                })
              }
            >
              {"End the discount"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remove Assignment Dialog */}
      <AlertDialog
        open={!!removingAssignment}
        onOpenChange={() => setRemovingAssignment(null)}
      >
        <AlertDialogContent className="grid-cols-[minmax(0,1fr)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {assignmentName(removingAssignment)
                ? `Remove ${assignmentName(removingAssignment)}'s discount assignment?`
                : "Remove this discount assignment?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this discount assignment. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:flex-wrap">
            <AlertDialogCancel>{"Keep the assignment"}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                removingAssignment &&
                removeAssignmentMutation.mutate({
                  id: removingAssignment,
                  table:
                    selectedTab === "special" ? "discount_assignments" : "referral_bonuses",
                })
              }
              className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90"
            >
              {"Remove the assignment"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk End Dialog */}
      <AlertDialog open={bulkEndDialogOpen} onOpenChange={setBulkEndDialogOpen}>
        <AlertDialogContent className="grid-cols-[minmax(0,1fr)]">
          <AlertDialogHeader>
            <AlertDialogTitle>End {selectedAssignments.length} discount{selectedAssignments.length === 1 ? "" : "s"} now?</AlertDialogTitle>
            <AlertDialogDescription>
              This will end all selected discount assignments by setting their effective end date
              to yesterday.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:flex-wrap">
            <AlertDialogCancel>{"Keep the discounts"}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90"
              onClick={() => bulkEndMutation.mutateAsync(selectedAssignments).catch(() => {})}
            >
              {"End the selected discounts"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Assignment Modal */}
      {editingAssignment && (
        <EditDiscountModal
          open={!!editingAssignment}
          onOpenChange={(open) => !open && setEditingAssignment(null)}
          assignment={editingAssignment}
          studentId={editingAssignment.student_id}
        />
      )}
      <MoneyInputDialog guard={money.guard} />
    </div>
  );
}
