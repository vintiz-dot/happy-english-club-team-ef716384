import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { flushSync } from "react-dom";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { profileHref } from "@/components/admin/profile/returnPath";
import { applyParams, searchString, useSearchText } from "@/components/admin/people/useDirectoryParams";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { RowMoreMenu, focusRowMore } from "@/components/admin/people/RowMoreMenu";
import { DIRECTORY_ACTIONS_CELL, DIRECTORY_NAME_LINK } from "@/components/admin/people/directoryStyles";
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
  // A search over the rows already held: nothing is fetched for it. Aurelia C1: it filters at
  // once and the address follows after a short pause (`?q=`), so the way back from a family's
  // page shows this same list.
  const search = useSearchText("q", 250);
  const query = search.text;
  const setQuery = search.setText;
  // A row's link carries the list as it is on screen now, when it is filtered.
  const location = useLocation();
  const listSearch = searchString(applyParams(location.search, { q: query.trim() !== "" ? query : null }));
  const hrefOf = (id: string) => profileHref("families", id, listSearch);
  // The family a confirm dialog is about, captured when it opened.
  const [confirmInactive, setConfirmInactive] = useState<{ id: string; name: string } | null>(null);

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
    toast.success("Family marked inactive");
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
      toast.error("Could not mark the family inactive: " + error.message);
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
    carryNavigate(hrefOf(id));
  };

  // Ruling 5 (Aurelia ADM r2): the write marks the family inactive, so the verb
  // says that, and it is offered only on a family that is active now (from the
  // row's own `is_active`). Only the row being saved is disabled.
  const savingId: string | null = deleteMutation.isPending ? (deleteMutation.variables as string | undefined) ?? null : null;
  const rowAction = (family: any) =>
    family.is_active ? (
      <RowMoreMenu
        name={family.name}
        rowId={family.id}
        disabled={savingId === family.id}
        items={[
          {
            label: savingId === family.id ? "Saving..." : "Mark inactive...",
            destructive: true,
            onSelect: () => setConfirmInactive({ id: family.id, name: family.name }),
          },
        ]}
      />
    ) : null;

  // Round 3 (review finding 11): almost every family is active, so "Active" on
  // every row said nothing. Only the exception is marked: "Inactive", beside the name.
  const badge = (family: any) =>
    family.is_active ? null : <StatusBadge tone="neutral">Inactive</StatusBadge>;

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
            <Button variant="outline" onClick={() => search.clear()}>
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
                      to={hrefOf(family.id)}
                      onClick={(e) => open(e, family.id)}
                      style={carrying === family.id ? { viewTransitionName: carry(`family-${family.id}`) } : undefined}
                      className={DIRECTORY_NAME_LINK}
                    >
                      {family.name}
                    </Link>
                    {!family.is_active ? <div className="mt-1">{badge(family)}</div> : null}
                  </Td>
                  <Td className="break-all">{family.email || <span className="text-hec-ink-soft">No email</span>}</Td>
                  <Td className="tabular-nums">{family.phone || <span className="text-hec-ink-soft">No phone</span>}</Td>
                  <Td className={DIRECTORY_ACTIONS_CELL}>
                    <RowActions>{rowAction(family)}</RowActions>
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
              to={hrefOf(family.id)}
              title={family.name}
              trailing={
                // An active family's "More" beside the name, above the row's link (review R2: it was
                // stranded under the fields); an inactive family has no action, only its word.
                badge(family) ?? (rowAction(family) ? <span className="relative z-10 inline-flex">{rowAction(family)}</span> : undefined)
              }
              fields={[
                { label: "Email", value: <span className="break-all">{family.email || "No email"}</span> },
                { label: "Phone", value: family.phone || "No phone", numeric: true },
              ]}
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
        onReset={query !== "" ? () => search.clear() : undefined}
      />
      {body}
      <ConfirmDestructiveDialog
        open={confirmInactive !== null}
        onOpenChange={(next) => {
          if (!next) {
            const id = confirmInactive?.id;
            setConfirmInactive(null);
            // Back to the row's More button (review finding 17).
            focusRowMore(id);
          }
        }}
        title={confirmInactive ? `Mark ${confirmInactive.name} inactive?` : "Mark this family inactive?"}
        description={
          <>
            Nothing is deleted: the family, its children and its bills stay on record. The family is no longer
            active, and its children no longer count for the family's sibling discount. If a bill that is already
            signed off is affected, you will be asked for a reason before anything changes.
          </>
        }
        keepLabel="Keep the family active"
        actionLabel="Mark inactive"
        busyLabel="Marking inactive..."
        onConfirm={() => (confirmInactive ? deleteMutation.mutateAsync(confirmInactive.id) : undefined)}
      />
      <MoneyInputDialog
        guard={money.guard}
        subject={families?.find((f) => f.id === money.guard.request?.args?.family_id)?.name}
      />
    </div>
  );
}
