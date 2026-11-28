import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { flushSync } from "react-dom";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  RowActions,
  RowItem,
  RowList,
  SkeletonRows,
  StatusBadge,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";

interface FamiliesListProps {
  /** The page's "New family" action, offered when there are no families at all. */
  onCreate?: () => void;
}

export function FamiliesList({ onCreate }: FamiliesListProps) {
  const queryClient = useQueryClient();
  // Carry: the pressed row's name travels to the family heading. Only that row holds the name.
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState<string | null>(null);
  // A search over the rows already held: nothing is fetched for it.
  const [query, setQuery] = useState("");

  const { data: families, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["families-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("families")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const deactivated = () => {
    queryClient.invalidateQueries({ queryKey: ["families-list"] });
    toast.success("Family deleted successfully");
  };
  // D4-3B review N-2: "delete" marks the family inactive, and the family
  // discount counts only active families' children, for every month it is
  // worked out for. So the change goes through ('family_link', 'set_active')
  // as the signed-in admin: at once when nothing billed is reached, with a
  // reason dialog when it is.
  const money = useMoneyInput(() => deactivated());

  const deleteMutation = useMutation({
    mutationFn: async (familyId: string): Promise<"done" | "dialog"> => {
      const r = await money.run({ entity: "family_link", op: "set_active", args: { family_id: familyId, is_active: false } });
      if (r.status === "refused") throw new Error(r.message);
      return r.status === "dialog" ? "dialog" : "done";
    },
    onSuccess: (state) => {
      if (state === "done") deactivated();
    },
    onError: (error) => {
      toast.error("Failed to delete family: " + error.message);
    },
  });

  const needle = query.trim().toLowerCase();
  const shown = (families ?? []).filter(
    (f) =>
      needle === "" ||
      f.name?.toLowerCase().includes(needle) ||
      f.email?.toLowerCase().includes(needle) ||
      f.phone?.toLowerCase().includes(needle),
  );

  const open = (e: React.MouseEvent, id: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    flushSync(() => setCarrying(id));
    carryNavigate(`/families/${id}`);
  };

  const deleteButton = (family: any) => (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="quiet" size="sm" aria-label={`Delete ${family.name}`}>
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Family</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete {family.name}? This will mark it as inactive.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => deleteMutation.mutate(family.id)}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  const badge = (family: any) => (
    <StatusBadge tone={family.is_active ? "success" : "neutral"}>{family.is_active ? "Active" : "Inactive"}</StatusBadge>
  );

  let body: React.ReactNode;
  if (isLoading) {
    body = <SkeletonRows rows={5} figure={false} label="Loading families" />;
  } else if (isError) {
    body = (
      <ErrorState
        title="The family list could not be loaded"
        body="Nothing has been changed. Check the connection and try again."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (shown.length === 0) {
    body =
      needle !== "" ? (
        <EmptyState
          kind="filtered"
          title="No family matches"
          action={
            <Button variant="outline" onClick={() => setQuery("")}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          kind="none"
          title="No families yet"
          body="Add the first family to link children and bills."
          action={onCreate ? <Button onClick={onCreate}>New family</Button> : undefined}
        />
      );
  } else {
    body = (
      <>
        <div className="hidden sm:block">
          <Table caption="Families">
            <Thead>
              <tr>
                <Th>Family</Th>
                <Th>Email</Th>
                <Th>Phone</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </Thead>
            <Tbody>
              {shown.map((family) => (
                <Tr key={family.id}>
                  <Td>
                    <Link
                      to={`/families/${family.id}`}
                      onClick={(e) => open(e, family.id)}
                      style={carrying === family.id ? { viewTransitionName: carry(`family-${family.id}`) } : undefined}
                      className="whitespace-normal break-words font-medium text-hec-ink underline-offset-4 [hyphens:none] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                    >
                      {family.name}
                    </Link>
                  </Td>
                  <Td className="break-all">{family.email || <span className="text-hec-ink-soft">No email</span>}</Td>
                  <Td className="tabular-nums">{family.phone || <span className="text-hec-ink-soft">No phone</span>}</Td>
                  <Td>{badge(family)}</Td>
                  <Td>
                    <RowActions>{deleteButton(family)}</RowActions>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden" aria-label="Families">
          {shown.map((family) => (
            <RowItem
              key={family.id}
              to={`/families/${family.id}`}
              title={family.name}
              trailing={badge(family)}
              fields={[
                { label: "Email", value: <span className="break-all">{family.email || "No email"}</span> },
                { label: "Phone", value: family.phone || "No phone", numeric: true },
              ]}
              actions={deleteButton(family)}
            />
          ))}
        </RowList>
      </>
    );
  }

  return (
    <div className="space-y-4">
      <FilterBar
        query={query}
        onQueryChange={setQuery}
        searchLabel="Search families"
        placeholder="Name, email or phone"
        resultCount={isLoading || isError ? undefined : shown.length}
        onReset={query !== "" ? () => setQuery("") : undefined}
      />
      {body}
      <MoneyInputDialog
        guard={money.guard}
        subject={families?.find((f) => f.id === money.guard.request?.args?.family_id)?.name}
      />
    </div>
  );
}
