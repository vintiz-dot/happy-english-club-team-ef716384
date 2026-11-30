import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  RowList,
  RowItem,
  Section,
  SkeletonRows,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { DIRECTORY_ACTIONS_CELL, searchingCount } from "@/components/admin/people/directoryStyles";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";

interface Props {
  familyId: string;
  onChanged?: () => void;
  /** The section's id, so the family page can bring it into view ("Add a child" in its decision line). */
  id?: string;
}

/** How long the typing must pause before the search is asked (the same read, once per pause). */
const SEARCH_PAUSE_MS = 300;

export function FamilyMembersManager({ familyId, onChanged, id }: Props) {
  // Aurelia C1: what is typed shows at once; the list is asked for after a pause, so a
  // name of eight letters is one read, not eight (as the student list does).
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    if (typed === search) return;
    const timer = window.setTimeout(() => setSearch(typed), SEARCH_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [typed, search]);
  const pending = typed !== search;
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
  // Every name this search has shown, kept across searches, so a reason dialog opened for a child
  // keeps naming them after the search changes (display only; as the student list does).
  const knownNames = useRef<Record<string, string>>({});
  for (const s of rows) {
    if (s?.id && s.full_name) knownNames.current[s.id] = s.full_name;
  }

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

  const otherFamilyOf = (s: any): string | null => (s.family_id ? s.families?.name || "another family" : null);

  // One action per candidate: secondary, not a filled primary on every row (review R1). As before, no
  // second add starts while one runs; only the row being added says so.
  const candidateAction = (s: any) => {
    const otherFamily = otherFamilyOf(s);
    const running = linkMutation.isPending && linkMutation.variables === s.id;
    return otherFamily ? (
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
    );
  };

  return (
    <Section
      id={id}
      title="Add a child to this family"
      description="Find a child by name. A child already in another family is moved here, after you confirm."
    >
      <div className="space-y-4">
        <FilterBar
          query={typed}
          onQueryChange={setTyped}
          searchLabel="Child's name"
          placeholder="Search by name"
          resultCount={isLoading || isError ? undefined : pending ? 0 : rows.length}
          formatResultCount={
            pending
              ? searchingCount
              : candidates?.capped
                ? (n) => `Showing the first ${n} - type a name to narrow`
                : undefined
          }
          onReset={typed ? () => { setTyped(""); setSearch(""); } : undefined}
          resetLabel="Clear search"
        />
        {/* An empty answer to the previous search is not this search's answer: wait for it. */}
        {isLoading || (pending && rows.length === 0) ? (
          <SkeletonRows rows={3} label="Searching students" />
        ) : isError ? (
          <ErrorState
            title="Students could not be searched"
            body="Nothing was changed."
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : rows.length > 0 ? (
          <>
            {/* From 640 px the directory's row recipe: the name, where the child is now, one action on the
                name's line (review R2: these were tall phone blocks with the button under the name). */}
            <div className="hidden max-h-[28rem] overflow-y-auto sm:block">
              <Table caption="Children who can be added to this family">
                <Thead>
                  <tr>
                    <Th>Child</Th>
                    <Th>Now in</Th>
                    <Th>
                      <span className="sr-only">Actions</span>
                    </Th>
                  </tr>
                </Thead>
                <Tbody>
                  {rows.map((s: any) => (
                    <Tr key={s.id}>
                      <Td>
                        <span className="whitespace-normal break-words font-medium text-hec-ink [hyphens:none]">
                          {s.full_name}
                        </span>
                      </Td>
                      <Td>
                        {otherFamilyOf(s) ?? <span className="text-hec-ink-soft">No family</span>}
                      </Td>
                      <Td className={DIRECTORY_ACTIONS_CELL}>
                        <div className="flex justify-end">{candidateAction(s)}</div>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
            <RowList className="max-h-96 overflow-y-auto sm:hidden" aria-label="Children who can be added to this family">
              {rows.map((s: any) => (
                <RowItem
                  key={s.id}
                  title={s.full_name}
                  description={otherFamilyOf(s) ? `Currently in: ${otherFamilyOf(s)}` : "No family"}
                  actions={candidateAction(s)}
                />
              ))}
            </RowList>
          </>
        ) : (
          <EmptyState
            kind={search.trim() ? "filtered" : "none"}
            compact
            title={search.trim() ? "No child matches" : "No children to show"}
            body={search.trim() ? "Try another name." : "Type a name to look for a child outside this family."}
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
        subject={
          money.guard.request?.args?.student_id
            ? knownNames.current[String(money.guard.request.args.student_id)]
            : undefined
        }
        names={{ ...knownNames.current }}
      />
    </Section>
  );
}
