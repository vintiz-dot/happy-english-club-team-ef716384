import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, FilterBar, RowList, RowItem, Section, SkeletonRows } from "@/components/aurelia";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";

interface Props {
  familyId: string;
  onChanged?: () => void;
}

export function FamilyMembersManager({ familyId, onChanged }: Props) {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();

  const { data: candidates, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["family-candidates", familyId, search],
    queryFn: async () => {
      let query = supabase
        .from("students")
        .select("id, full_name, email, family_id, families(name)")
        .eq("is_active", true)
        .order("full_name")
        .limit(20);

      if (search.trim()) query = query.ilike("full_name", `%${search.trim()}%`);

      const { data, error } = await query;
      if (error) throw error;
      // Round 3 (review finding 13): the same read; it also says whether the 20-row cap was reached,
      // so the count line does not present "at least 20" as the whole answer.
      return {
        rows: (data || []).filter((s: any) => s.family_id !== familyId),
        capped: (data || []).length >= 20,
      };
    },
  });
  const rows: any[] = candidates?.rows ?? [];

  // A child already in another family is MOVED out of it by the same write:
  // the button says so and asks first, naming both families (finding 13).
  const [confirmMove, setConfirmMove] = useState<{ id: string; name: string; from: string } | null>(null);

  // D4 step 3B (G-19): linking a child to a family is a checked change made
  // as the signed-in admin. A child with nothing billed is linked at once
  // (tier 0); when the child, or a child of either family, has billed months
  // the dialog asks for a reason - the sibling discount of all of them can move.
  const linked = () => {
    toast.success("Student added to family");
    queryClient.invalidateQueries({ queryKey: ["family-detail"] });
    queryClient.invalidateQueries({ queryKey: ["family-candidates"] });
    queryClient.invalidateQueries({ queryKey: ["students"] });
    onChanged?.();
  };
  const money = useMoneyInput(linked);

  const linkMutation = useMutation({
    mutationFn: async (studentId: string) => {
      const r = await money.run({ entity: "family_link", op: "set_family", args: { student_id: studentId, family_id: familyId } });
      if (r.status === "refused") throw new Error(r.message);
      return r.status;
    },
    onSuccess: (status) => {
      if (status === "done") linked();
    },
    onError: (e: any) => toast.error(e.message || "Failed to add student"),
  });

  return (
    <Section
      title="Add students to this family"
      description="Search a student and link them as a sibling in this family."
    >
      <div className="space-y-4">
        <FilterBar
          query={search}
          onQueryChange={setSearch}
          searchLabel="Student name"
          placeholder="Search student by name"
          resultCount={isLoading || isError ? undefined : rows.length}
          formatResultCount={
            candidates?.capped
              ? (n) => `Showing the first ${n} - type a name to narrow`
              : undefined
          }
          onReset={search ? () => setSearch("") : undefined}
          resetLabel="Clear search"
        />
        {isLoading ? (
          <SkeletonRows rows={3} label="Searching students" />
        ) : isError ? (
          <ErrorState
            title="Students could not be searched"
            body="Nothing was changed."
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : rows.length > 0 ? (
          <RowList className="max-h-96 overflow-y-auto">
            {rows.map((s: any) => {
              const otherFamily: string | null = s.family_id ? s.families?.name || "another family" : null;
              const running = linkMutation.isPending && linkMutation.variables === s.id;
              return (
                <RowItem
                  key={s.id}
                  title={s.full_name}
                  description={otherFamily ? `Currently in: ${otherFamily}` : "No family"}
                  actions={
                    // Secondary, not a filled primary on every candidate row (review R1). As before, no
                    // second add starts while one runs; only the row being added says so.
                    otherFamily ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={linkMutation.isPending}
                        aria-label={`Move ${s.full_name} to this family`}
                        onClick={() => setConfirmMove({ id: s.id, name: s.full_name, from: otherFamily })}
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        {running ? "Moving..." : "Move to this family..."}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={linkMutation.isPending}
                        aria-label={`Add ${s.full_name} to this family`}
                        onClick={() => linkMutation.mutate(s.id)}
                      >
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        {running ? "Adding..." : "Add to family"}
                      </Button>
                    )
                  }
                />
              );
            })}
          </RowList>
        ) : (
          <EmptyState
            kind={search.trim() ? "filtered" : "none"}
            compact
            title={search.trim() ? "No student matches" : "No students to show"}
            body={search.trim() ? "Try another name." : "Type a name to look for a student outside this family."}
          />
        )}
      </div>
      <ConfirmDestructiveDialog
        open={confirmMove !== null}
        onOpenChange={(next) => {
          if (!next) setConfirmMove(null);
        }}
        title={confirmMove ? `Move ${confirmMove.name} from ${confirmMove.from}?` : "Move this child?"}
        description={
          <>
            {confirmMove?.name ?? "The child"} leaves {confirmMove?.from ?? "their family"} and joins this family. The
            sibling discount of both families can change; if a bill already signed off is reached, you will be asked
            for a reason before anything changes.
          </>
        }
        keepLabel={confirmMove ? `Keep ${confirmMove.name} in ${confirmMove.from}` : "Keep them where they are"}
        actionLabel="Move to this family"
        busyLabel="Moving..."
        onConfirm={() => (confirmMove ? linkMutation.mutateAsync(confirmMove.id) : undefined)}
      />
      <MoneyInputDialog
        guard={money.guard}
        subject={rows.find((s: any) => s.id === money.guard.request?.args?.student_id)?.full_name}
        names={Object.fromEntries(rows.map((s: any) => [s.id, s.full_name]))}
      />
    </Section>
  );
}
