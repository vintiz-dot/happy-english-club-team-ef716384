/**
 * Admin > Overview > Points and leaderboards.
 *
 *  - Whole centre: every child's points across their classes, from
 *    leaderboard_centre (admin only; a teacher's scope is their classes).
 *  - Terms: the dates the Term boards use (school_terms).
 *  - Points audit: every award a person made, every award removed, and
 *    homework that was graded but paid no points (points_manual_changes).
 *
 * All three read the server (20261117120000). Nothing here ranks or sums.
 * Each part has its four states: loading, empty, failed (with retry; the
 * "migration not pasted" case keeps its own sentence), ready.
 */
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { PeriodPicker } from "@/components/leaderboard/PeriodPicker";
import { BOARD_CATEGORIES } from "@/components/leaderboard/types";
import { BOARD_KEY_OF, isMissingFunction, periodKey, type PeriodChoice, type ServerCategory } from "@/lib/leaderboard/board";
import { cn } from "@/lib/utils";
import {
  EmptyState,
  ErrorState,
  NAME,
  SkeletonRows,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { toast } from "sonner";

const labelOf = (c: ServerCategory) => BOARD_CATEGORIES.find((b) => b.key === BOARD_KEY_OF[c])?.label ?? c;
const NOT_PASTED = "The leaderboard migration (20261117120000) is not in the database yet.";

async function periodDates(p: PeriodChoice) {
  const { data, error } = await supabase.rpc("leaderboard_period" as never, { p_kind: p.kind, p_anchor: p.anchor } as never);
  if (error) throw error;
  const raw = data as unknown as Array<{ from_date: string; to_date: string; label: string }> | null;
  const row = Array.isArray(raw) ? raw[0] : null;
  if (!row) throw new Error("No such period");
  return row;
}

function errorText(e: unknown) {
  return isMissingFunction(e as { code?: string; message?: string }) ? NOT_PASTED : "Nothing was changed. Try again in a moment.";
}

const LIST = "min-w-0 divide-y divide-hec-line border-y border-hec-line";

/* -------------------------------------------------------- whole centre */

function CentreBoard() {
  const [period, setPeriod] = useState<PeriodChoice>({ kind: "month", anchor: null });
  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ["leaderboard-centre", periodKey(period)],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("leaderboard_centre" as never, { p_period: period.kind, p_anchor: period.anchor } as never);
      if (error) throw error;
      return data as unknown as {
        period: { label: string; basis: string };
        rows: Array<{ student_id: string; name: string; class_names: string | null; total: number; per_lesson: number; lessons: number; rank: number }>;
      };
    },
  });
  const perLesson = data?.period?.basis === "per_lesson";
  return (
    <div className="space-y-4">
      <PeriodPicker value={period} onChange={setPeriod} />
      {isLoading ? (
        <SkeletonRows rows={5} label="Loading the whole centre's board" />
      ) : error ? (
        <ErrorState
          title="The whole centre's board could not be loaded"
          body={errorText(error)}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      ) : data!.rows.length === 0 ? (
        <EmptyState compact title="No points in this period" body={`No child has points in ${data!.period.label}.`} />
      ) : (
        <>
          <p className="text-hec-small text-hec-ink-soft">
            {data!.period.label}{perLesson ? " · ranked on points per lesson" : ""} · {data!.rows.length} children
          </p>
          <ol className={LIST}>
            {data!.rows.slice(0, 100).map((r) => (
              <li key={r.student_id} className="flex min-h-hec-target items-start gap-4 py-3">
                <span className="w-8 shrink-0 pt-0.5 text-right text-hec-small font-semibold tabular-nums text-hec-ink-soft">{r.rank}</span>
                <div className="min-w-0 flex-1">
                  <p className={cn(NAME, "text-hec-body text-hec-ink")}>{r.name}</p>
                  {r.class_names && <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>{r.class_names}</p>}
                </div>
                <span className="shrink-0 whitespace-nowrap pt-0.5 text-right text-hec-body font-medium tabular-nums text-hec-ink">
                  {perLesson ? `${Number(r.per_lesson)} / lesson` : r.total}
                  {perLesson && <span className="block text-hec-caption font-normal text-hec-ink-soft">{r.total} in {r.lessons}</span>}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- terms */

function Terms() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const { data: terms = [], error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["school-terms-admin"],
    queryFn: async () => {
      const { data, error } = await supabase.from("school_terms" as never).select("id, name, starts_on, ends_on").order("starts_on", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Array<{ id: string; name: string; starts_on: string; ends_on: string }>;
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["school-terms-admin"] });
    qc.invalidateQueries({ queryKey: ["school-terms"] });
  };
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("school_terms" as never).insert({ name: name.trim(), starts_on: from, ends_on: to } as never);
      if (error) throw error;
    },
    onSuccess: () => { setName(""); setFrom(""); setTo(""); refresh(); toast.success("Term saved"); },
    onError: (e: { message?: string }) => toast.error("Could not save the term", { description: e.message }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("school_terms" as never).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { refresh(); toast.success("Term removed"); },
    onError: (e: { message?: string }) => toast.error("Could not remove the term", { description: e.message }),
  });
  if (error) {
    const missing = (error as { code?: string }).code === "42P01" || /school_terms/.test(String((error as { message?: string }).message));
    return (
      <ErrorState
        title="The terms could not be loaded"
        body={missing ? NOT_PASTED : "Nothing was changed. Try again in a moment."}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }
  return (
    <div className="space-y-6">
      <p className="max-w-prose text-hec-small text-hec-ink-soft">
        The Term choice on every board uses these dates. Terms cannot overlap. Term boards rank on points per lesson, so a child who joins part-way is not last for the rest of the term.
      </p>
      <form
        className="grid gap-3 sm:grid-cols-[1fr,auto,auto,auto] sm:items-end"
        onSubmit={(e) => { e.preventDefault(); if (name.trim() && from && to) add.mutate(); }}
      >
        <div className="space-y-1">
          <Label htmlFor="term-name">Name</Label>
          <Input id="term-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Autumn term 2026" maxLength={60} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="term-from">Starts</Label>
          <Input id="term-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="term-to">Ends</Label>
          <Input id="term-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button type="submit" disabled={!name.trim() || !from || !to || add.isPending}>
          {add.isPending ? "Adding the term…" : "Add the term"}
        </Button>
      </form>
      {isLoading ? (
        <SkeletonRows rows={2} figure={false} label="Loading the terms" />
      ) : terms.length === 0 ? (
        <EmptyState compact title="No terms yet" body="Add a term above and the boards offer it as a choice." />
      ) : (
        <ul className={LIST}>
          {terms.map((t) => (
            <li key={t.id} className="flex min-h-hec-target flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className={cn(NAME, "flex-1 text-hec-body font-medium text-hec-ink")}>{t.name}</span>
              <span className="whitespace-nowrap text-hec-small tabular-nums text-hec-ink-soft">{t.starts_on} to {t.ends_on}</span>
              <Button variant="destructive-quiet" size="sm" onClick={() => setRemoving({ id: t.id, name: t.name })}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDestructiveDialog
        open={removing !== null}
        onOpenChange={(open) => { if (!open) setRemoving(null); }}
        title={`Remove ${removing?.name ?? "this term"}?`}
        description="Its boards will no longer be offered. No points change."
        keepLabel="Keep the term"
        actionLabel="Remove the term"
        busyLabel="Removing the term…"
        onConfirm={() => (removing ? remove.mutateAsync(removing.id) : undefined)}
      />
    </div>
  );
}

/* --------------------------------------------------------------- audit */

interface Audit {
  made: Array<{ id: string; created_at: string; date: string; by: string; student: string; class: string; category: ServerCategory; points: number; note: string | null }>;
  removed: Array<{ at: string; what: string; by: string; student: string | null; class: string | null; points: number | null; note: string | null }>;
  graded_without_points: Array<{ homework: string; class: string; student: string; grade: string; graded_at: string | null; due_date: string | null }>;
}

function AuditPart({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h4 className="flex items-baseline gap-2 text-hec-h3 font-semibold text-hec-ink">
        {title}
        <span className="text-hec-small font-normal tabular-nums text-hec-ink-soft">{count}</span>
      </h4>
      {children}
    </section>
  );
}

function None({ children }: { children: ReactNode }) {
  return <p className="border-y border-hec-line py-3 text-hec-small text-hec-ink-soft">{children}</p>;
}

function AuditList() {
  const [period, setPeriod] = useState<PeriodChoice>({ kind: "month", anchor: null });
  const { data, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ["points-audit", periodKey(period)],
    queryFn: async () => {
      const p = await periodDates(period);
      const { data, error } = await supabase.rpc("points_manual_changes" as never, { p_from: p.from_date, p_to: p.to_date } as never);
      if (error) throw error;
      return { label: p.label, audit: data as unknown as Audit };
    },
  });
  return (
    <div className="space-y-6">
      <PeriodPicker value={period} onChange={setPeriod} />
      {isLoading ? (
        <SkeletonRows rows={5} label="Loading the points audit" />
      ) : error ? (
        <ErrorState
          title="The points audit could not be loaded"
          body={errorText(error)}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      ) : (
        <>
          <AuditPart title="Graded homework with no points" count={data!.audit.graded_without_points.length}>
            <p className="text-hec-small text-hec-ink-soft">Every time, not only {data!.label}. A teacher can add the points from the homework's grading screen.</p>
            {data!.audit.graded_without_points.length === 0 ? <None>None.</None> : (
              <ul className={LIST}>
                {data!.audit.graded_without_points.slice(0, 200).map((g, i) => (
                  <li key={i} className="py-3 text-hec-small">
                    <p className={cn(NAME, "text-hec-body text-hec-ink")}>{g.student}</p>
                    <p className="break-words text-hec-ink-soft">{g.homework} · {g.class} · grade {g.grade}</p>
                  </li>
                ))}
              </ul>
            )}
          </AuditPart>
          <AuditPart title="Awards made by staff" count={data!.audit.made.length}>
            {data!.audit.made.length === 0 ? <None>None in {data!.label}.</None> : (
              <ul className={LIST}>
                {data!.audit.made.slice(0, 500).map((m) => (
                  <li key={m.id} className="flex items-start gap-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className={cn(NAME, "text-hec-body text-hec-ink")}>{m.student} · {m.class}</p>
                      <p className="break-words text-hec-small text-hec-ink-soft">
                        {m.date} · {labelOf(m.category)} · by {m.by}{m.note ? ` · ${m.note}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap pt-0.5 text-hec-body font-semibold tabular-nums text-hec-ink">
                      {m.points > 0 ? `+${m.points}` : m.points}
                      {m.points < 0 && <span className="sr-only"> (points taken away)</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </AuditPart>
          <AuditPart title="Awards removed or changed" count={data!.audit.removed.length}>
            {data!.audit.removed.length === 0 ? <None>None in {data!.label}.</None> : (
              <ul className={LIST}>
                {data!.audit.removed.slice(0, 300).map((r, i) => (
                  <li key={i} className="py-3 text-hec-small">
                    <p className={cn(NAME, "text-hec-body text-hec-ink")}>{r.student ?? "A student"}{r.class ? ` · ${r.class}` : ""}</p>
                    <p className="break-words text-hec-ink-soft">
                      {r.what === "DELETE" ? "Removed" : "Changed"} {r.points ?? "?"} points · by {r.by} · {r.at.slice(0, 10)}{r.note ? ` · ${r.note}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </AuditPart>
        </>
      )}
    </div>
  );
}

const TABS = [
  { value: "centre", label: "Whole centre" },
  { value: "audit", label: "Points audit" },
  { value: "terms", label: "Terms" },
];

export function PointsCentre() {
  return (
    <UnderlineTabs label="Points and leaderboards" items={TABS} defaultValue="centre">
      <UnderlineTabsContent value="centre"><CentreBoard /></UnderlineTabsContent>
      <UnderlineTabsContent value="audit"><AuditList /></UnderlineTabsContent>
      <UnderlineTabsContent value="terms"><Terms /></UnderlineTabsContent>
    </UnderlineTabs>
  );
}
