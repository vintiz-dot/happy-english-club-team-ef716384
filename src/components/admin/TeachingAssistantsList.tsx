import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { flushSync } from "react-dom";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { describeRate } from "@/lib/payRate";
import { RowMoreMenu, focusRowMore } from "@/components/admin/people/RowMoreMenu";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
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

interface TeachingAssistantsListProps {
  /** The page's "New assistant" action, offered when there are none at all. */
  onCreate?: () => void;
}

export function TeachingAssistantsList({ onCreate }: TeachingAssistantsListProps) {
  const queryClient = useQueryClient();
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState<string | null>(null);
  const openTA = (e: React.MouseEvent, id: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    flushSync(() => setCarrying(id));
    carryNavigate(`/teachers/assistants/${id}`);
  };
  // A search over the rows already held: nothing is fetched for it.
  const [query, setQuery] = useState("");

  const { data: assistants, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["teaching-assistants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teaching_assistants")
        .select("*")
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { error } = await supabase
        .from("teaching_assistants")
        .update({ is_active: !isActive, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teaching-assistants"] });
      toast.success("Status updated");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const needle = query.trim().toLowerCase();
  const shown = (assistants ?? []).filter(
    (ta) =>
      needle === "" ||
      ta.full_name?.toLowerCase().includes(needle) ||
      ta.email?.toLowerCase().includes(needle) ||
      ta.phone?.toLowerCase().includes(needle),
  );

  // Ruling 5 (Aurelia ADM r2): the safe action (Activate) is the one visible
  // button; Deactivate sits in the row's "More" menu. Both come from the row's
  // own `is_active`, run the same write as before, and only the row being saved
  // is disabled. Round 3 (review check b / finding 10): Deactivate now asks
  // first, with the same confirm the other directories use; the target is
  // captured when the menu item is chosen, and the write is unchanged.
  const [confirmDeactivate, setConfirmDeactivate] = useState<{ id: string; name: string; isActive: boolean } | null>(null);
  const savingId: string | null = toggleActive.isPending ? toggleActive.variables?.id ?? null : null;
  const toggleButton = (ta: any) => {
    const saving = savingId === ta.id;
    if (!ta.is_active) {
      return (
        <Button
          variant="outline"
          size="sm"
          disabled={saving}
          aria-label={`Activate ${ta.full_name}`}
          onClick={() => toggleActive.mutate({ id: ta.id, isActive: ta.is_active })}
        >
          {saving ? "Saving..." : "Activate"}
        </Button>
      );
    }
    return (
      <RowMoreMenu
        name={ta.full_name}
        rowId={ta.id}
        disabled={saving}
        items={[
          {
            label: saving ? "Saving..." : "Deactivate...",
            destructive: true,
            onSelect: () => setConfirmDeactivate({ id: ta.id, name: ta.full_name, isActive: ta.is_active }),
          },
        ]}
      />
    );
  };

  const statusBadges = (ta: any) => (
    <span className="inline-flex flex-wrap items-center gap-2">
      <StatusBadge tone={ta.is_active ? "success" : "neutral"}>{ta.is_active ? "Active" : "Inactive"}</StatusBadge>
      {ta.user_id ? <StatusBadge tone="neutral">Has account</StatusBadge> : null}
    </span>
  );

  let body: React.ReactNode;
  if (isLoading) {
    body = <SkeletonRows rows={4} figure={false} label="Loading teaching assistants" />;
  } else if (isError) {
    body = (
      <ErrorState
        title="The teaching assistants could not be loaded"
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
          title="No teaching assistant matches"
          action={
            <Button variant="outline" onClick={() => setQuery("")}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          kind="none"
          title="No teaching assistants yet"
          body="Add one to assign them to classes."
          action={onCreate ? <Button onClick={onCreate}>New assistant</Button> : undefined}
        />
      );
  } else {
    body = (
      <>
        <div className="hidden sm:block">
          <Table caption="Teaching assistants">
            <Thead>
              <tr>
                <Th>Assistant</Th>
                <Th>Phone</Th>
                <Th>Pay rate</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </Thead>
            <Tbody>
              {shown.map((ta) => (
                <Tr key={ta.id}>
                  <Td>
                    <Link
                      to={`/teachers/assistants/${ta.id}`}
                      onClick={(e) => openTA(e, ta.id)}
                      style={carrying === ta.id ? { viewTransitionName: carry(`assistant-${ta.id}`) } : undefined}
                      className={DIRECTORY_NAME_LINK}
                    >
                      {ta.full_name}
                    </Link>
                    {ta.email ? <p className="break-all text-hec-ink-soft">{ta.email}</p> : null}
                  </Td>
                  <Td className="tabular-nums">{ta.phone || <span className="text-hec-ink-soft">No phone</span>}</Td>
                  <Td className="tabular-nums">{describeRate(ta)}</Td>
                  <Td>{statusBadges(ta)}</Td>
                  <Td className={DIRECTORY_ACTIONS_CELL}>
                    <RowActions>{toggleButton(ta)}</RowActions>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden" aria-label="Teaching assistants">
          {shown.map((ta) => (
            <RowItem
              key={ta.id}
              title={
                <Link
                  to={`/teachers/assistants/${ta.id}`}
                  onClick={(e) => openTA(e, ta.id)}
                  style={carrying === ta.id ? { viewTransitionName: carry(`assistant-${ta.id}`) } : undefined}
                  className="after:absolute after:inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                >
                  {ta.full_name}
                </Link>
              }
              description={ta.email}
              trailing={statusBadges(ta)}
              fields={[
                { label: "Phone", value: ta.phone || "No phone", numeric: true },
                { label: "Pay rate", value: describeRate(ta) },
              ]}
              actions={toggleButton(ta)}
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
        searchLabel="Search assistants"
        placeholder="Name, email or phone"
        resultCount={isLoading || isError ? undefined : shown.length}
        onReset={query !== "" ? () => setQuery("") : undefined}
      />
      {body}
      <ConfirmDestructiveDialog
        open={confirmDeactivate !== null}
        onOpenChange={(next) => {
          if (!next) {
            const id = confirmDeactivate?.id;
            setConfirmDeactivate(null);
            focusRowMore(id);
          }
        }}
        title={confirmDeactivate ? `Deactivate ${confirmDeactivate.name}?` : "Deactivate this assistant?"}
        description={
          <>
            {confirmDeactivate?.name ?? "This assistant"} is marked inactive. Their record and history stay, and
            they can be activated again from this list.
          </>
        }
        keepLabel={confirmDeactivate ? `Keep ${confirmDeactivate.name} active` : "Keep them active"}
        actionLabel="Deactivate"
        busyLabel="Deactivating..."
        onConfirm={() =>
          confirmDeactivate
            ? toggleActive.mutateAsync({ id: confirmDeactivate.id, isActive: confirmDeactivate.isActive })
            : undefined
        }
      />
    </div>
  );
}
