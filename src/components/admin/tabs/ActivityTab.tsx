/**
 * Activity — who changed what, and what it was before.
 *
 * Reads the audit trail the database now writes for itself (see migration
 * 20261009130000). The point of the screen is the question a shared
 * account could never answer: given a change you disagree with, which
 * person made it, when, and what did the row look like beforehand.
 *
 * So the row is built around the actor and the diff, not the table name.
 * Expanding an entry shows every field that moved, old value beside new.
 *
 * Aurelia: a table from `sm`, a RowList on phones; the record's own name
 * (read from the diff, when the row has one) beside its short id; the search
 * waits 300 ms after the last keystroke before asking the server. The request
 * itself is unchanged.
 */
import { Fragment, useEffect, useId, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronDown, ChevronRight, History, Pencil, Plus, Trash2 } from "lucide-react";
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
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";

interface AuditRow {
  id: string;
  entity: string;
  entity_id: string | null;
  action: string;
  operation: "INSERT" | "UPDATE" | "DELETE" | null;
  changed_fields: string[] | null;
  diff: { old?: Record<string, unknown>; new?: Record<string, unknown> } | null;
  actor_user_id: string | null;
  client_ip: string | null;
  user_agent: string | null;
  occurred_at: string;
}

interface Response {
  logs: AuditRow[];
  actors: Record<string, { name: string; email: string | null }>;
  entities: string[];
  total: number;
  limit: number;
  offset: number;
}

const PAGE = 50;

const OPERATION = {
  INSERT: { label: "Created", icon: Plus, tone: "bg-hec-leaf-tint text-hec-leaf" },
  UPDATE: { label: "Changed", icon: Pencil, tone: "bg-hec-sunken text-hec-ink-soft" },
  DELETE: { label: "Deleted", icon: Trash2, tone: "bg-hec-danger-tint text-hec-danger" },
} as const;

/** Values in a diff are arbitrary JSON; render them without exploding. */
function show(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") return value.toLocaleString("vi-VN");
  if (typeof value === "string") return value === "" ? "(empty)" : value;
  return JSON.stringify(value);
}

/** The record's own name, when the row the diff carries has one (a child, a class, a family). */
function recordName(row: AuditRow): string | null {
  for (const side of [row.diff?.new, row.diff?.old]) {
    if (!side) continue;
    for (const key of ["full_name", "name", "title"]) {
      const v = side[key];
      if (typeof v === "string" && v.trim() !== "") return v;
    }
  }
  return null;
}

function headlineOf(row: AuditRow): string {
  const op = row.operation ? OPERATION[row.operation] : null;
  // A trigger row describes itself through operation + changed_fields; a
  // hand-written one (an edge function, an older screen) carries a verb.
  const text = op ? `${op.label} ${row.entity.replace(/_/g, " ")}` : row.action.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function fieldsLine(fields: string[]): string | null {
  if (fields.length === 0) return null;
  return `${fields.slice(0, 4).map((f) => f.replace(/_/g, " ")).join(", ")}${fields.length > 4 ? ` +${fields.length - 4} more` : ""}`;
}

function canExpandRow(row: AuditRow) {
  const fields = row.changed_fields ?? [];
  return !!row.diff && (fields.length > 0 || !!row.diff.old || !!row.diff.new);
}

function OpIcon({ row }: { row: AuditRow }) {
  const op = row.operation ? OPERATION[row.operation] : null;
  const Icon = op?.icon ?? History;
  return (
    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-hec-md", op?.tone ?? "bg-hec-sunken text-hec-ink-soft")}>
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );
}

function RecordCell({ row }: { row: AuditRow }) {
  const name = recordName(row);
  return (
    <span className="block min-w-0">
      {name ? <span className={cn(NAME, "block text-hec-small font-medium text-hec-ink")}>{name}</span> : null}
      <span className="block text-hec-caption text-hec-ink-soft">
        {row.entity.replace(/_/g, " ")}
        {row.entity_id ? (
          <>
            {" "}
            <code className="rounded-hec-sm bg-hec-sunken px-1 text-hec-caption text-hec-ink-soft">{row.entity_id.slice(0, 8)}</code>
          </>
        ) : null}
      </span>
    </span>
  );
}

function When({ iso }: { iso: string }) {
  return (
    <time className="whitespace-nowrap tabular-nums" dateTime={iso} title={dayjs(iso).format("D MMM YYYY, HH:mm:ss")}>
      {/* The year is written when it is not this year (review R2 m11), as the house short date does. */}
      {dayjs(iso).format(dayjs(iso).year() === dayjs().year() ? "D MMM, HH:mm" : "D MMM YYYY, HH:mm")}
    </time>
  );
}

/** Every field that moved, old value beside new. Stacks on a phone. */
function DiffList({ row, id }: { row: AuditRow; id: string }) {
  if (!row.diff) return null;
  const fields = row.changed_fields ?? [];
  const keys = fields.length > 0
    ? fields
    : [...new Set([...Object.keys(row.diff.old ?? {}), ...Object.keys(row.diff.new ?? {})])];
  return (
    <div id={id} className="min-w-0 space-y-2">
      <div className="rounded-hec-md border border-hec-line bg-hec-surface">
        <div aria-hidden="true" className="hidden grid-cols-[minmax(8rem,1fr)_2fr_2fr] gap-4 border-b border-hec-line bg-hec-sunken px-3 py-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft sm:grid">
          <span>Field</span>
          <span>Before</span>
          <span>After</span>
        </div>
        <dl className="divide-y divide-hec-line">
          {keys.map((field) => (
            <div key={field} className="grid min-w-0 gap-1 px-3 py-2 text-hec-small sm:grid-cols-[minmax(8rem,1fr)_2fr_2fr] sm:gap-4">
              <dt className="break-words font-medium text-hec-ink">{field.replace(/_/g, " ")}</dt>
              <dd className="min-w-0 whitespace-normal break-words tabular-nums text-hec-ink-soft">
                <span className="text-hec-caption font-medium sm:sr-only">Before: </span>
                {show(row.diff?.old?.[field])}
              </dd>
              <dd className="min-w-0 whitespace-normal break-words tabular-nums text-hec-ink">
                <span className="text-hec-caption font-medium text-hec-ink-soft sm:sr-only">After: </span>
                {show(row.diff?.new?.[field])}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {(row.client_ip || row.user_agent) && (
        <p className="break-all text-hec-caption text-hec-ink-soft">
          {row.client_ip ?? "unknown IP"}
          {row.user_agent ? ` · ${row.user_agent}` : ""}
        </p>
      )}
    </div>
  );
}

function ToggleButton({ open, controls, onClick }: { open: boolean; controls: string; onClick: () => void }) {
  return (
    <Button variant="quiet" size="sm" aria-expanded={open} aria-controls={controls} onClick={onClick}>
      {open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
      {open ? "Hide the changes" : "Show the changes"}
    </Button>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2 sm:w-52">
      <Label htmlFor={id} className="block text-hec-small font-medium text-hec-ink">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

export default function ActivityTab() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [actorId, setActorId] = useState("all");
  const [entity, setEntity] = useState("all");
  const [operation, setOperation] = useState("all");
  const [page, setPage] = useState(0);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const baseId = useId();

  // Ask the server once typing pauses, not on every keystroke.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput);
      setPage(0);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery<Response>({
    queryKey: ["admin-activity", search, actorId, entity, operation, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(PAGE),
        offset: String(page * PAGE),
      });
      if (search) params.set("q", search);
      if (actorId !== "all") params.set("actorId", actorId);
      if (entity !== "all") params.set("entity", entity);
      if (operation !== "all") params.set("operation", operation);

      const { data: result, error: fnError } = await supabase.functions.invoke(
        "admin-activity-logs",
        { body: Object.fromEntries(params) },
      );
      if (fnError) throw fnError;
      if (result?.error) throw new Error(result.error);
      return result as Response;
    },
  });

  // Keep every actor seen so far in the dropdown, so filtering to one
  // person does not collapse the list to only that person.
  const [knownActors, setKnownActors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!data?.actors) return;
    setKnownActors((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const [id, a] of Object.entries(data.actors)) {
        if (next[id] !== a.name) {
          next[id] = a.name;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [data?.actors]);

  const resetTo = (fn: () => void) => {
    fn();
    setPage(0);
  };

  const filtered = searchInput !== "" || actorId !== "all" || entity !== "all" || operation !== "all";
  const resetAll = () => {
    setSearchInput("");
    setSearch("");
    setActorId("all");
    setEntity("all");
    setOperation("all");
    setPage(0);
  };

  const total = data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / PAGE) - 1);
  const logs = data?.logs ?? [];
  const actorName = (row: AuditRow) =>
    row.actor_user_id ? data?.actors[row.actor_user_id]?.name ?? "Unknown admin" : "System";
  const toggle = (id: string) => setOpenIds((o) => ({ ...o, [id]: !o[id] }));

  let body: ReactNode;
  if (isLoading) {
    body = <SkeletonRows rows={8} label="Loading the activity log" />;
  } else if (isError) {
    body = (
      <ErrorState
        title="The activity log could not be loaded"
        body={(error as Error)?.message ? `The server said: ${(error as Error).message}` : "Nothing was changed. Try again in a moment."}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  } else if (logs.length === 0) {
    body = filtered ? (
      <EmptyState
        kind="filtered"
        title="No entry matches"
        body="Nothing in the log matches this search and these filters."
        action={<Button variant="outline" onClick={resetAll}>Clear the filters</Button>}
      />
    ) : (
      <EmptyState title="No activity yet" body="When anyone changes money, records or access, the change appears here." />
    );
  } else {
    body = (
      <>
        <div className="hidden sm:block">
          <Table caption="Activity log, newest first">
            <Thead>
              <tr>
                <Th>Change</Th>
                <Th>Record</Th>
                <Th>Who</Th>
                <Th>When</Th>
                <Th><span className="sr-only">Details</span></Th>
              </tr>
            </Thead>
            <Tbody>
              {logs.map((row) => {
                const expandable = canExpandRow(row);
                const open = !!openIds[row.id];
                const panelId = `${baseId}-t-${row.id}`;
                const line = fieldsLine(row.changed_fields ?? []);
                return (
                  <Fragment key={row.id}>
                    <Tr>
                      <Td>
                        <span className="flex min-w-0 items-start gap-3">
                          <OpIcon row={row} />
                          <span className="min-w-0">
                            <span className="block break-words font-medium text-hec-ink">{headlineOf(row)}</span>
                            {line ? <span className="block break-words text-hec-caption text-hec-ink-soft">{line}</span> : null}
                          </span>
                        </span>
                      </Td>
                      <Td><RecordCell row={row} /></Td>
                      <Td><span className={cn(NAME, "block font-medium text-hec-ink")}>{actorName(row)}</span></Td>
                      <Td><When iso={row.occurred_at} /></Td>
                      <Td className="text-right">
                        {expandable ? <ToggleButton open={open} controls={panelId} onClick={() => toggle(row.id)} /> : null}
                      </Td>
                    </Tr>
                    {expandable && open ? (
                      <Tr>
                        <Td colSpan={5} className="bg-hec-sunken/40">
                          <DiffList row={row} id={panelId} />
                        </Td>
                      </Tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden" aria-label="Activity log, newest first">
          {logs.map((row) => {
            const expandable = canExpandRow(row);
            const open = !!openIds[row.id];
            const panelId = `${baseId}-l-${row.id}`;
            return (
              <RowItem
                key={row.id}
                leading={<OpIcon row={row} />}
                title={headlineOf(row)}
                description={fieldsLine(row.changed_fields ?? []) ?? undefined}
                fields={[
                  { label: "Record", value: <RecordCell row={row} /> },
                  { label: "Who", value: <span className={NAME}>{actorName(row)}</span> },
                  { label: "When", value: <When iso={row.occurred_at} />, numeric: true },
                ]}
                actions={
                  expandable ? (
                    <>
                      <ToggleButton open={open} controls={panelId} onClick={() => toggle(row.id)} />
                      {open ? <div className="basis-full"><DiffList row={row} id={panelId} /></div> : null}
                    </>
                  ) : undefined
                }
              />
            );
          })}
        </RowList>
      </>
    );
  }

  return (
    // The Admin page already cross-fades its tabs: one entrance, not two.
    <Page variant="wide" enter={false}>
      <PageHeader
        eyebrow="System"
        title="Activity"
        description="Every change to money, records and access: who made it, when, and what it was before. Written by the database itself, so nothing can be done without leaving an entry."
      />

      <section aria-label="Activity log" className="space-y-6">
        <FilterBar
          query={searchInput}
          onQueryChange={setSearchInput}
          searchLabel="Search the activity log"
          placeholder="Action or record id"
          resultCount={isLoading || isError ? undefined : total}
          formatResultCount={(n) => (n === 1 ? "1 entry" : `${n.toLocaleString("en-US")} entries`)}
          onReset={filtered ? resetAll : undefined}
        >
          <SelectField label="Who" value={actorId} onChange={(v) => resetTo(() => setActorId(v))}>
            <SelectItem value="all">Anyone</SelectItem>
            <SelectItem value="system">System / edge functions</SelectItem>
            {Object.entries(knownActors).map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectField>
          <SelectField label="Record type" value={entity} onChange={(v) => resetTo(() => setEntity(v))}>
            <SelectItem value="all">Anything</SelectItem>
            {(data?.entities ?? []).map((e) => (
              <SelectItem key={e} value={e}>
                {e.replace(/_/g, " ")}
              </SelectItem>
            ))}
          </SelectField>
          <SelectField label="Kind of change" value={operation} onChange={(v) => resetTo(() => setOperation(v))}>
            <SelectItem value="all">Any change</SelectItem>
            <SelectItem value="INSERT">Created</SelectItem>
            <SelectItem value="UPDATE">Changed</SelectItem>
            <SelectItem value="DELETE">Deleted</SelectItem>
          </SelectField>
        </FilterBar>

        {body}

        {!isLoading && !isError && total > 0 ? (
          <nav aria-label="Pages of the activity log" className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-hec-small tabular-nums text-hec-ink-soft">
              {`${page * PAGE + 1}–${Math.min((page + 1) * PAGE, total)} of ${total.toLocaleString("en-US")}`}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                Previous page
              </Button>
              <Button variant="outline" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>
                Next page
              </Button>
            </div>
          </nav>
        ) : null}
      </section>
    </Page>
  );
}
