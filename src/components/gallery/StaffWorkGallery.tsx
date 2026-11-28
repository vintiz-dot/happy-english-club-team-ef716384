/**
 * StaffWorkGallery - the student works gallery for admin and teacher.
 *
 * Both read a database function that already decided what this person may see
 * (admin_work_gallery / teacher_work_gallery); this only renders it. Group by
 * whole school, class, family or student; the groups are sorted by name.
 * Teachers also see the children's requests to share into the class gallery,
 * and approve or decline them here (decide_work_share).
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ExternalLink, FileText, Link2, Play, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { safeHttpUrl } from "@/lib/safeUrl";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, FilterBar, Section, SkeletonCard, StatusBadge, Surface, type Tone } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import {
  filterWork, groupWork, isImagePath, sourceLabel, studentNames,
  type GroupBy, type WorkItem,
} from "@/lib/workGallery";

/**
 * A work item's own status, in words (review R1 minor 17: it was the raw value,
 * lower case, in a legacy Badge). The values come from three sources
 * (student_work, homework_submissions, video submissions); an unknown one is
 * shown as itself, capitalised, never guessed.
 */
const STATUS_WORDS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Waiting for review", tone: "neutral" },
  approved: { label: "Approved by a teacher", tone: "success" },
  declined: { label: "Declined", tone: "neutral" },
  submitted: { label: "Handed in", tone: "neutral" },
  graded: { label: "Graded", tone: "success" },
  processing: { label: "Being processed", tone: "neutral" },
  draft: { label: "Draft", tone: "neutral" },
};
const statusWords = (s: string): { label: string; tone: Tone } => {
  const known = STATUS_WORDS[s];
  if (known) return known;
  const plain = (s ?? "").replace(/_/g, " ").trim();
  return { label: plain ? plain.charAt(0).toUpperCase() + plain.slice(1) : "No status", tone: "neutral" };
};

const GROUPS: { id: GroupBy; label: string }[] = [
  { id: "school", label: "Whole school" },
  { id: "class", label: "Class" },
  { id: "family", label: "Family" },
  { id: "student", label: "Student" },
];

interface Props {
  mode: "admin" | "teacher";
  rpc: "admin_work_gallery" | "teacher_work_gallery";
}

export function StaffWorkGallery({ mode, rpc }: Props) {
  const qc = useQueryClient();
  const [by, setBy] = useState<GroupBy>(mode === "admin" ? "school" : "class");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [requestsOnly, setRequestsOnly] = useState(false);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["work-gallery", rpc],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc(rpc);
      if (error) throw error;
      return (data ?? []) as WorkItem[];
    },
  });

  const decide = useMutation({
    mutationFn: async ({ shareId, approve }: { shareId: string; approve: boolean }) => {
      const { error } = await (supabase as any).rpc("decide_work_share", { p_share_id: shareId, p_approve: approve });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.approve ? "Shared with the class" : "Not shared");
      qc.invalidateQueries({ queryKey: ["work-gallery"] });
    },
    onError: (e: any) => toast.error("Could not save", { description: e.message }),
  });

  const all = data ?? [];
  const pending = all.filter((i) => i.share_status === "pending").length;
  const statuses = useMemo(() => [...new Set(all.map((i) => i.status))].sort(), [all]);

  const shown = useMemo(() => {
    let rows = filterWork(all, q);
    if (status !== "all") rows = rows.filter((i) => i.status === status);
    if (requestsOnly) rows = rows.filter((i) => i.share_status === "pending");
    return rows;
  }, [all, q, status, requestsOnly]);
  const groups = useMemo(() => groupWork(shown, by), [shown, by]);

  // One signed link per file, for the images on screen.
  const paths = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const i of shown) {
      if (i.file_path && i.kind === "file" && isImagePath(i.file_path)) (out[i.bucket] ??= []).push(i.file_path);
    }
    return out;
  }, [shown]);
  const { data: urls = {} } = useQuery({
    queryKey: ["work-gallery-urls", Object.entries(paths).map(([b, p]) => `${b}:${p.length}:${p[0]}`).join("|")],
    enabled: Object.keys(paths).length > 0,
    queryFn: async () => {
      const out: Record<string, string> = {};
      for (const [bucket, list] of Object.entries(paths)) {
        const signed = await fileStore.signedUrls(bucket, [...new Set(list)], 3600);
        for (const [p, u] of Object.entries(signed)) out[`${bucket}/${p}`] = u;
      }
      return out;
    },
  });

  const open = async (i: WorkItem) => {
    if (i.external_url) { const u = safeHttpUrl(i.external_url); if (u) window.open(u, "_blank", "noopener,noreferrer"); return; }
    if (!i.file_path) return;
    const u = await fileStore.signedUrl(i.bucket, i.file_path, 600);
    if (u) window.open(u, "_blank", "noopener,noreferrer"); else toast.error("This file is not available");
  };

  const resetFilters = () => {
    setQ("");
    setStatus("all");
    setRequestsOnly(false);
  };
  const filtered = q !== "" || status !== "all" || requestsOnly;

  return (
    <div className="space-y-6">
      <FilterBar
        query={q}
        onQueryChange={setQ}
        placeholder="Name, class, family or title"
        resultCount={isLoading || error ? undefined : shown.length}
        formatResultCount={(n) => (n === 1 ? "1 piece of work" : `${n} pieces of work`)}
        onReset={filtered ? resetFilters : undefined}
      >
        <div className="min-w-0 space-y-2">
          <span id="staff-gallery-group-label" className="block text-hec-small font-medium text-hec-ink">Group by</span>
          <div role="group" aria-labelledby="staff-gallery-group-label" className="flex flex-wrap gap-2">
            {GROUPS.map((g) => (
              <Button key={g.id} size="sm" variant={by === g.id ? "default" : "outline"} onClick={() => setBy(g.id)}
                aria-pressed={by === g.id} className="min-h-hec-target">{g.label}</Button>
            ))}
          </div>
        </div>
        {mode === "admin" && (
          <div className="min-w-0 space-y-2">
            <label htmlFor="staff-gallery-status" className="block text-hec-small font-medium text-hec-ink">Status</label>
            <select id="staff-gallery-status" value={status} onChange={(e) => setStatus(e.target.value)}
              className="min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
              <option value="all">Every status</option>
              {statuses.map((s) => <option key={s} value={s}>{statusWords(s).label}</option>)}
            </select>
          </div>
        )}
        {pending > 0 && (
          <div className="min-w-0 space-y-2">
            <span className="block text-hec-small font-medium text-hec-ink">Requests</span>
            <Button size="sm" variant={requestsOnly ? "default" : "outline"} onClick={() => setRequestsOnly((v) => !v)}
              aria-pressed={requestsOnly} className="min-h-hec-target">
              {`Share requests only (${pending} waiting)`}
            </Button>
          </div>
        )}
      </FilterBar>

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => <SkeletonCard key={n} lines={3} label="Loading student work" />)}
        </div>
      )}
      {error && (
        <ErrorState
          title="Student work could not be loaded"
          body={`This is not an empty gallery: the work did not arrive. ${(error as Error).message}`}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      )}
      {!isLoading && !error && groups.length === 0 && (
        all.length === 0 ? (
          <EmptyState
            kind="none"
            title="No student work to show"
            body={mode === "teacher"
              ? "You see work from children now in your classes, dated from your first lesson of a class (or the day you covered one)."
              : "Work appears here once classwork, homework files or videos have been handed in."}
          />
        ) : (
          <EmptyState
            kind="filtered"
            title="No work matches"
            body="Try a different search, or show every status."
            action={<Button variant="outline" onClick={resetFilters} className="min-h-hec-target">Clear the filters</Button>}
          />
        )
      )}

      {groups.map((g) => (
        <Section
          key={g.key}
          aria-label={by === "school" ? g.label : undefined}
          title={by !== "school" ? <>{g.label} <span className="text-hec-small font-normal text-hec-ink-soft">({g.items.length})</span></> : undefined}
          size="md"
          divided={by !== "school"}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {g.items.map((i) => {
              const url = i.file_path ? urls[`${i.bucket}/${i.file_path}`] : undefined;
              return (
                <Surface as="article" padding="none" key={`${g.key}-${i.source}-${i.source_id}`} className="flex flex-col overflow-hidden">
                  <button type="button" onClick={() => open(i)} aria-label={`Open ${i.title}`}
                    className="block aspect-[4/3] w-full bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring">
                    {url ? (
                      <img src={url} alt={i.title} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-hec-ink-soft">
                        {i.kind === "video" ? <Play className="h-8 w-8" aria-hidden="true" /> : i.kind === "link" ? <Link2 className="h-8 w-8" aria-hidden="true" /> : <FileText className="h-8 w-8" aria-hidden="true" />}
                        <span className="flex items-center gap-1 text-hec-caption">Open <ExternalLink className="h-3 w-3" aria-hidden="true" /></span>
                      </span>
                    )}
                  </button>
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <p className="whitespace-normal break-words text-hec-small font-medium text-hec-ink">{i.title}</p>
                    <p className="flex items-start gap-1 whitespace-normal break-words text-hec-caption text-hec-ink-soft">
                      {i.is_teamwork && <Users className="mt-0.5 h-3 w-3 shrink-0" aria-label="Teamwork" />}
                      <span>{studentNames(i.students)}</span>
                    </p>
                    <p className="text-hec-caption text-hec-ink-soft">
                      {sourceLabel(i.source)} · {i.class_name ?? "No class"} ·{" "}
                      <span className="whitespace-nowrap tabular-nums">{dayjs(i.work_at).format("D MMM YYYY")}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {mode === "admin" && (() => { const w = statusWords(i.status); return <StatusBadge tone={w.tone}>{w.label}</StatusBadge>; })()}
                      {i.share_status === "approved" && <StatusBadge tone="success">Shared with the class</StatusBadge>}
                      {i.share_status === "pending" && <StatusBadge tone="warn">Share requested</StatusBadge>}
                      {i.share_status === "declined" && <StatusBadge tone="neutral">Not shared</StatusBadge>}
                    </div>
                    {i.share_id && (i.share_status === "pending" || i.share_status === "approved") && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {i.share_status === "pending" && (
                          <Button size="sm" disabled={decide.isPending} className="min-h-hec-target"
                            onClick={() => decide.mutate({ shareId: i.share_id!, approve: true })}>
                            <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />Approve<span className="sr-only">{` sharing ${i.title} with the class`}</span>
                          </Button>
                        )}
                        <Button size="sm" variant="outline" disabled={decide.isPending} className="min-h-hec-target"
                          onClick={() => decide.mutate({ shareId: i.share_id!, approve: false })}>
                          <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />{i.share_status === "pending" ? "Decline" : "Take down"}<span className="sr-only">{` ${i.title}`}</span>
                        </Button>
                      </div>
                    )}
                  </div>
                </Surface>
              );
            })}
          </div>
        </Section>
      ))}
      {all.length >= (mode === "admin" ? 1500 : 1000) && (
        <p className="text-hec-caption text-hec-ink-soft">Showing the newest {all.length} items.</p>
      )}
    </div>
  );
}
