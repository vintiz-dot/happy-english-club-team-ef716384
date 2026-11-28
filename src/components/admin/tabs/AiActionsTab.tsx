/**
 * Everything the assistant has set up, kept apart from the general
 * Activity log: who confirmed it, what they typed, what was done, and one
 * click to undo it. Undo refuses, and says why, once a person has done
 * something that depends on it.
 *
 * Aurelia: Page, a FilterBar over the rows already loaded (search and state;
 * nothing new is requested), a table from `sm` and a RowList on phones, and
 * four states. A failed read no longer blames the migration on every error.
 */
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AI_ACTIONS_KEY, listAiActions, undoAiAction, type AiActionRow } from "@/lib/aiActions";
import { cn } from "@/lib/utils";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  NAME,
  Page,
  PageHeader,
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

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

type StateFilter = "all" | "waiting" | "checked" | "undone";

function stateOf(a: AiActionRow): Exclude<StateFilter, "all"> {
  if (a.status === "undone") return "undone";
  return a.reviewed_at ? "checked" : "waiting";
}

function StateBadge({ a }: { a: AiActionRow }) {
  const s = stateOf(a);
  if (s === "undone") return <StatusBadge tone="neutral">Undone{a.undone_by_name ? ` by ${a.undone_by_name}` : ""}</StatusBadge>;
  if (s === "checked") return <StatusBadge tone="success">Checked</StatusBadge>;
  return <StatusBadge tone="warn">Waiting to be checked</StatusBadge>;
}

/** What was done, in the database's words, and what the admin typed. */
function WhatWasDone({ a }: { a: AiActionRow }) {
  return (
    <div className="min-w-0 space-y-2">
      <ul className="list-disc space-y-1 pl-5 text-hec-small text-hec-ink">
        {a.summary.map((line) => (
          <li
            key={line}
            className={
              a.status === "undone"
                ? "break-words text-hec-ink-faint line-through decoration-hec-ink-faint transition-colors duration-hec-2 ease-hec"
                : "break-words decoration-transparent transition-colors duration-hec-2 ease-hec"
            }
          >
            {line}
          </li>
        ))}
      </ul>
      <p className="break-words text-hec-caption italic text-hec-ink-soft">
        <span className="not-italic font-medium">Typed: </span>"{a.instruction}"
      </p>
    </div>
  );
}

export default function AiActionsTab() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [undoing, setUndoing] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<Record<string, string[]>>({});
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");

  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: [...AI_ACTIONS_KEY, "list"],
    queryFn: () => listAiActions(200),
    retry: false,
  });

  const undo = async (a: AiActionRow) => {
    setUndoing(a.id);
    try {
      const r = await undoAiAction(a.id);
      if (r.ok) {
        // What the undo did that the admin should know (a payment taken back,
        // a new child kept inactive), in the database's own words.
        const notices = r.notices ?? [];
        toast.success("Undone.", notices.length > 0 ? { description: notices.join(" "), duration: 12_000 } : undefined);
        setBlocked((b) => ({ ...b, [a.id]: [] }));
        await queryClient.invalidateQueries();
      } else {
        setBlocked((b) => ({ ...b, [a.id]: r.reasons ?? ["It could not be undone."] }));
      }
    } catch (e: any) {
      toast.error(e.message || "Could not undo");
    } finally {
      setUndoing(null);
    }
  };

  const q = query.trim().toLowerCase();
  const rows = (data ?? []).filter((a) => {
    if (stateFilter !== "all" && stateOf(a) !== stateFilter) return false;
    if (!q) return true;
    return (
      a.instruction.toLowerCase().includes(q) ||
      a.created_by_name.toLowerCase().includes(q) ||
      a.summary.some((line) => line.toLowerCase().includes(q))
    );
  });
  const filtered = q !== "" || stateFilter !== "all";
  const resetAll = () => {
    setQuery("");
    setStateFilter("all");
  };

  const actionsOf = (a: AiActionRow): ReactNode => {
    const reasons = blocked[a.id] ?? [];
    const undoButton = a.status === "applied" ? (
      <Button size="sm" variant="outline" onClick={() => undo(a)} disabled={undoing !== null}>
        {undoing === a.id ? <Loader2 className="animate-spin" aria-hidden /> : <Undo2 aria-hidden />}
        {undoing === a.id ? "Undoing…" : "Undo all of it"}
      </Button>
    ) : null;
    const openButton = a.student_exists && a.student_id ? (
      <Button size="sm" variant="quiet" onClick={() => navigate(`/students/${a.student_id}`)}>
        Open the student
      </Button>
    ) : null;
    if (!undoButton && !openButton && reasons.length === 0) return null;
    return (
      <div className="min-w-0 space-y-2">
        {reasons.length > 0 && (
          <div role="alert" className="space-y-1 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2 text-hec-caption text-hec-ink">
            <p className="font-medium text-hec-warn">Not undone, and nothing was changed:</p>
            {reasons.map((r) => <p key={r} className="break-words">• {r}</p>)}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {undoButton}
          {openButton}
        </div>
      </div>
    );
  };

  let body: ReactNode;
  if (isLoading) {
    body = <SkeletonRows rows={5} label="Loading the AI actions" />;
  } else if (error) {
    body = (
      <ErrorState
        title="The AI actions could not be loaded"
        body="Nothing was changed. If the AI actions database change (20261107090000) has not been applied yet, this list cannot be read until it is."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  } else if ((data ?? []).length === 0) {
    body = (
      <EmptyState
        title="Nothing set up by the assistant yet"
        body="When an admin confirms something the assistant proposed, it is listed here with a way to undo it."
      />
    );
  } else if (rows.length === 0) {
    body = (
      <EmptyState
        kind="filtered"
        title="No action matches"
        action={<Button variant="outline" onClick={resetAll}>Clear the filters</Button>}
      />
    );
  } else {
    body = (
      <>
        <div className="hidden sm:block">
          <Table caption="Actions the assistant set up, newest first">
            <Thead>
              <tr>
                <Th>When</Th>
                <Th>What was done</Th>
                <Th>Confirmed by</Th>
                <Th>State</Th>
                <Th><span className="sr-only">Actions</span></Th>
              </tr>
            </Thead>
            <Tbody>
              {rows.map((a) => (
                <Tr key={a.id}>
                  <Td className="whitespace-nowrap tabular-nums text-hec-ink-soft">{when(a.created_at)}</Td>
                  <Td className="min-w-[16rem]"><WhatWasDone a={a} /></Td>
                  <Td><span className={cn(NAME, "block font-medium text-hec-ink")}>{a.created_by_name}</span></Td>
                  <Td><StateBadge a={a} /></Td>
                  <Td className="min-w-[10rem]">{actionsOf(a)}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden" aria-label="Actions the assistant set up, newest first">
          {rows.map((a) => (
            <RowItem
              key={a.id}
              title={when(a.created_at)}
              description={<>Confirmed by <span className={NAME}>{a.created_by_name}</span></>}
              fields={[{ label: "State", value: <StateBadge a={a} /> }]}
              actions={
                <div className="basis-full space-y-3">
                  <WhatWasDone a={a} />
                  {actionsOf(a)}
                </div>
              }
            />
          ))}
        </RowList>
      </>
    );
  }

  return (
    // The Admin page already cross-fades its tabs: one entrance, not two.
    <Page variant="wide" enter={false}>
      <PageHeader
        eyebrow="System"
        title="AI actions"
        description="What the assistant set up after an admin confirmed it. Undo takes back the whole action, unless someone has since done something that depends on it."
      />
      <section aria-label="AI actions" className="space-y-6">
        <FilterBar
          query={query}
          onQueryChange={setQuery}
          searchLabel="Search the AI actions"
          placeholder="A name, a class or what was typed"
          resultCount={isLoading || error ? undefined : rows.length}
          formatResultCount={(n) => (n === 1 ? "1 action" : `${n.toLocaleString("en-US")} actions`)}
          onReset={filtered ? resetAll : undefined}
        >
          <div className="min-w-0 space-y-2 sm:w-56">
            <Label htmlFor="ai-actions-state" className="block text-hec-small font-medium text-hec-ink">State</Label>
            <Select value={stateFilter} onValueChange={(v) => setStateFilter(v as StateFilter)}>
              <SelectTrigger id="ai-actions-state">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any state</SelectItem>
                <SelectItem value="waiting">Waiting to be checked</SelectItem>
                <SelectItem value="checked">Checked</SelectItem>
                <SelectItem value="undone">Undone</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FilterBar>
        {body}
      </section>
    </Page>
  );
}
