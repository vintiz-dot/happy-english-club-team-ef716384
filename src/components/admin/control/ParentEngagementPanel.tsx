/**
 * Admin > Control center: Parent Link Engagement Monitor.
 * Shows which families are opening their child's private report links, how often they check in
 * (7 days, 30 days, and all-time), who turned on phone alerts or signed into the app, and who
 * still needs a gentle Zalo reminder.
 */
import { useMemo, useState } from "react";
import { Bell, ExternalLink, Search, Smartphone, Users } from "lucide-react";
import { StatusBadge, Surface, TextLink } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { agoWords, levelTone } from "@/lib/ops/controlCenter";
import {
  TIER_LABEL,
  engagementTierOf,
  filterAndSortEngagement,
  parentEngagementGauges,
  parentEngagementState,
  summarizeParentEngagement,
  type EngagementFilter,
  type EngagementSort,
  type ParentEngagementRow,
} from "@/lib/ops/parentEngagement";
import { cn } from "@/lib/utils";
import { CardIcon, Rings } from "./parts";

const FILTERS: { id: EngagementFilter; label: string }[] = [
  { id: "all", label: "All families" },
  { id: "active7d", label: "Active (7d)" },
  { id: "opened", label: "Opened" },
  { id: "unopened", label: "Not opened" },
];

export function ParentEngagementPanel({
  rows,
  isLoading,
  error,
  hasDetailedCounts,
  now,
}: {
  rows: ParentEngagementRow[] | null | undefined;
  isLoading: boolean;
  error: string | null;
  hasDetailedCounts: boolean;
  now: number;
}) {
  const [filter, setFilter] = useState<EngagementFilter>("all");
  const [sort, setSort] = useState<EngagementSort>("active");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);

  const list = rows ?? [];
  const summary = useMemo(() => (rows ? summarizeParentEngagement(list, now) : null), [rows, list, now]);
  const state = parentEngagementState(summary);
  const gauges = parentEngagementGauges(summary);

  const visible = useMemo(
    () => filterAndSortEngagement(list, { filter, sort, search, nowMs: now }),
    [list, filter, sort, search, now],
  );
  const shown = showAll ? visible : visible.slice(0, 15);

  return (
    <Surface as="section" aria-label="Parent link engagement" className="flex flex-col gap-6" data-parent-engagement-monitor>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <CardIcon><Users className="h-5 w-5" /></CardIcon>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-hec-h2 font-medium leading-tight">Parent link engagement</h2>
              <StatusBadge tone={levelTone(state.level)}>{state.badge}</StatusBadge>
            </div>
            <p className="text-hec-caption text-hec-ink-soft">
              Who is opening their child's private report link, how often they check in, and who has alerts or app sign-in.
            </p>
          </div>
        </div>
        <TextLink to="/admin?tab=fix-it" className="shrink-0 text-hec-small">
          Send or manage links in Fix it <ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden />
        </TextLink>
      </header>

      {error ? (
        <p className="text-hec-small text-hec-danger">Could not load parent engagement: {error}</p>
      ) : isLoading && !rows ? (
        <p className="text-hec-small text-hec-ink-soft">Loading parent link engagement…</p>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
            <div className="space-y-3">
              <div className="space-y-1">
                <p className="text-hec-h3 font-semibold leading-snug">{state.title}</p>
                {state.why ? <p className="text-hec-small text-hec-ink-soft">{state.why}</p> : null}
              </div>

              {summary ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2">
                    <p className="text-hec-caption text-hec-ink-soft">Check-ins (7d)</p>
                    <p className="text-hec-h3 font-semibold tabular-nums">{summary.totalVisits7d}</p>
                  </div>
                  <div className="rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2">
                    <p className="text-hec-caption text-hec-ink-soft">Check-ins (30d)</p>
                    <p className="text-hec-h3 font-semibold tabular-nums">{summary.totalVisits30d}</p>
                  </div>
                  <div className="rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2">
                    <p className="text-hec-caption text-hec-ink-soft">Total check-ins</p>
                    <p className="text-hec-h3 font-semibold tabular-nums">{summary.totalVisitsAll}</p>
                  </div>
                  <div className="rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2">
                    <p className="text-hec-caption text-hec-ink-soft">Links created</p>
                    <p className="text-hec-h3 font-semibold tabular-nums">
                      {summary.linksCreated}/{summary.totalStudents}
                    </p>
                  </div>
                </div>
              ) : null}

              {!hasDetailedCounts ? (
                <p className="text-hec-caption text-hec-ink-soft">
                  Detailed 7-day and 30-day check-in counters begin counting automatically right after this update deploys.
                </p>
              ) : null}
            </div>

            <div className="lg:w-[320px]">
              <Rings gauges={gauges} />
            </div>
          </div>

          {/* Filter, search, sort controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter families">
              {FILTERS.map((f) => (
                <Button
                  key={f.id}
                  type="button"
                  size="sm"
                  variant={filter === f.id ? "default" : "outline"}
                  onClick={() => { setFilter(f.id); setShowAll(false); }}
                >
                  {f.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48 sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-hec-ink-soft" aria-hidden />
                <Input
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setShowAll(false); }}
                  placeholder="Search family, child, class"
                  aria-label="Search parent engagement"
                  className="h-9 pl-8 text-hec-small"
                />
              </div>
              <Select value={sort} onValueChange={(v) => setSort(v as EngagementSort)}>
                <SelectTrigger aria-label="Sort families" className="h-9 w-44 text-hec-small">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Most active first</SelectItem>
                  <SelectItem value="recent">Recently checked in</SelectItem>
                  <SelectItem value="followup">Needs follow-up first</SelectItem>
                  <SelectItem value="name">Student name (A–Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Family / Student Check-in Table */}
          {shown.length === 0 ? (
            <p className="rounded-hec-md border border-hec-line bg-hec-sunken px-4 py-6 text-center text-hec-small text-hec-ink-soft">
              No families match this filter.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-hec-md border border-hec-line">
              <table className="w-full border-collapse text-left text-hec-small">
                <thead>
                  <tr className="border-b border-hec-line bg-hec-sunken text-hec-caption text-hec-ink-soft">
                    <th className="px-3.5 py-2.5 font-medium">Child & family</th>
                    <th className="px-3.5 py-2.5 font-medium">Class</th>
                    <th className="px-3.5 py-2.5 font-medium text-right">7d</th>
                    <th className="px-3.5 py-2.5 font-medium text-right">30d</th>
                    <th className="px-3.5 py-2.5 font-medium text-right">Total</th>
                    <th className="px-3.5 py-2.5 font-medium">Last check-in</th>
                    <th className="px-3.5 py-2.5 font-medium">Alerts & app</th>
                    <th className="px-3.5 py-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hec-line">
                  {shown.map((r) => {
                    const tier = engagementTierOf(r, now);
                    const meta = TIER_LABEL[tier];
                    const lastAgo = r.last_seen_at ? agoWords(r.last_seen_at, now) || "just now" : "Never";
                    const total = Math.max(r.open_count || 0, r.last_seen_at ? 1 : 0);
                    return (
                      <tr key={r.student_id} className="hover:bg-hec-sunken/60">
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-hec-ink">{r.full_name}</p>
                          {r.family_name ? <p className="text-hec-caption text-hec-ink-soft">{r.family_name}</p> : null}
                        </td>
                        <td className="px-3.5 py-2.5 text-hec-ink-soft">{r.class_names || "—"}</td>
                        <td className={cn("px-3.5 py-2.5 text-right tabular-nums", r.visits_7d > 0 ? "font-semibold text-hec-leaf" : "text-hec-ink-soft")}>
                          {r.visits_7d}
                        </td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums text-hec-ink-soft">{r.visits_30d}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums font-medium">{total}</td>
                        <td className="px-3.5 py-2.5 text-hec-ink-soft whitespace-nowrap">{lastAgo}</td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-hec-caption text-hec-ink-soft">
                            {r.alert_phones > 0 ? (
                              <span className="inline-flex items-center gap-1 text-hec-leaf">
                                <Bell className="h-3 w-3" aria-hidden />{r.alert_phones}
                              </span>
                            ) : null}
                            {r.signed_phones > 0 ? (
                              <span className="inline-flex items-center gap-1 text-hec-ink">
                                <Smartphone className="h-3 w-3" aria-hidden />
                                {r.signed_phones}{r.app_sign_ins > 0 ? ` (${r.app_sign_ins}×)` : ""}
                              </span>
                            ) : null}
                            {r.alert_phones === 0 && r.signed_phones === 0 ? <span>—</span> : null}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {visible.length > 15 ? (
            <div className="flex justify-center">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAll((s) => !s)}>
                {showAll ? "Show top 15" : `Show all ${visible.length} families`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Surface>
  );
}
