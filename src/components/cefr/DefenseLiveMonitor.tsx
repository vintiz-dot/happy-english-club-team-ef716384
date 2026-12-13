/**
 * DefenseLiveMonitor — Teacher & Admin real-time proctoring and stage board
 * for Defend My Level.
 *
 * Shows every student taking a Level Defence test right now (plus tests
 * submitted in the last 3 hours):
 *   - Exact current stage, question number, skill, writing progress & bar
 *   - Live focus state (In test / Window away / Idle / Submitted)
 *   - Instant alerts whenever a student minimizes the window, switches tabs,
 *     leaves the window, or tries to paste text (with optional soft chime)
 *   - Expandable timestamped event timeline & "Mark reviewed" acknowledgement
 *
 * Strictly staff-only: reads through `cefr-defense` (`action: "live_monitor"`),
 * which enforces admin / `is_teacher_of_class` scoping server-side.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, SkeletonRows, Stat, StatRow, StatusBadge, Surface } from "@/components/aurelia";
import { toast } from "sonner";
import {
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  PROCTOR_EVENT_META,
  formatEventDetails,
  integrityLevelOf,
  liveConnectionState,
  liveProgressPercent,
  type LiveDefenseSession,
} from "@/lib/levelDefense/proctoring";
import { isFirebaseLiveEnabled, subscribeFirebaseLive } from "@/lib/firebaseLive";
import { cn } from "@/lib/utils";

const invokeDefense = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("cefr-defense", { body });
  if (error) {
    let detail = error.message;
    try {
      const b = await (error as any).context?.json?.();
      if (b?.error) detail = b.error;
    } catch { /* keep default */ }
    throw new Error(detail);
  }
  if (data?.success === false) throw new Error(data.error || "request failed");
  return data;
};

function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
    setTimeout(() => { void ctx.close().catch(() => {}); }, 350);
  } catch { /* audio blocked before gesture */ }
}

const clockTime = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
};

export interface DefenseLiveMonitorProps {
  classes: Array<[string, string]>;
  onManageStudent?: (studentId: string) => void;
}

export function DefenseLiveMonitor({ classes, onManageStudent }: DefenseLiveMonitorProps) {
  const qc = useQueryClient();
  const [classId, setClassId] = useState("all");
  const [sortBy, setSortBy] = useState<"alerts" | "name">("alerts");
  const [soundOn, setSoundOn] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const primedRef = useRef(false);

  const firebaseLive = isFirebaseLiveEnabled();

  const { data, isLoading, error, refetch, isFetching } = useQuery<{
    sessions: LiveDefenseSession[];
    server_time: string;
  }>({
    queryKey: ["defense-live-monitor", classId],
    queryFn: () => invokeDefense({ action: "live_monitor", class_id: classId }),
    // When Firebase RTDB live pulses are active, rely on instant SSE pushes + 60s safety refresh
    // instead of hitting Supabase Postgres every 5s or holding a Postgres Realtime slot.
    refetchInterval: firebaseLive ? 60_000 : 5_000,
    refetchIntervalInBackground: false,
  });

  // Live push channel: prefer Firebase Realtime Database (offloads Supabase Nano RAM completely),
  // falling back seamlessly to Supabase Realtime when VITE_FIREBASE_DATABASE_URL is not configured.
  useEffect(() => {
    if (firebaseLive) {
      let lastSeen = "";
      return subscribeFirebaseLive<{ updated_at?: string }>("hec_live/defense_monitor/pulse", (pulse) => {
        const ts = pulse?.updated_at ?? "";
        if (!ts || ts === lastSeen) return;
        lastSeen = ts;
        void qc.invalidateQueries({ queryKey: ["defense-live-monitor"] });
      });
    }
    const channel = supabase
      .channel(`defense-live-monitor:${classId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "cefr_defense_proctor_events" },
        () => { void qc.invalidateQueries({ queryKey: ["defense-live-monitor"] }); },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cefr_defense_tests" },
        () => { void qc.invalidateQueries({ queryKey: ["defense-live-monitor"] }); },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [classId, qc, firebaseLive]);

  const sessions = data?.sessions ?? [];

  // Notify teacher immediately whenever a NEW high/warning proctoring event lands
  useEffect(() => {
    if (!sessions.length && !primedRef.current) return;
    if (!primedRef.current) {
      for (const s of sessions) {
        for (const ev of s.events) seenEventIdsRef.current.add(ev.id);
      }
      primedRef.current = true;
      return;
    }

    let chimeNeeded = false;
    for (const s of sessions) {
      for (const ev of s.events) {
        if (seenEventIdsRef.current.has(ev.id)) continue;
        seenEventIdsRef.current.add(ev.id);
        const meta = PROCTOR_EVENT_META[ev.event_type];
        if (!meta?.countsAsFlag) continue;
        const extra = formatEventDetails(ev);
        toast.warning(`${s.student_name}: ${meta.shortLabel}`, {
          description: `${s.class_name}${extra ? ` · ${extra}` : ""}`,
        });
        chimeNeeded = true;
      }
    }
    if (chimeNeeded && soundOn) playAlertChime();
  }, [sessions, soundOn]);

  const ackMutation = useMutation({
    mutationFn: (testId: string) => invokeDefense({ action: "ack_proctor_events", test_id: testId }),
    onSuccess: () => {
      toast.success("Alerts marked as reviewed");
      void qc.invalidateQueries({ queryKey: ["defense-live-monitor"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const stats = useMemo(() => {
    const nowMs = Date.now();
    let active = 0;
    let focused = 0;
    let alertsOrAway = 0;
    let submitted = 0;
    for (const s of sessions) {
      const conn = liveConnectionState(s, nowMs);
      if (conn === "submitted") {
        submitted++;
      } else {
        active++;
        if (conn === "focused") focused++;
      }
      if (conn === "away" || s.unacknowledged_count > 0 || s.proctor_paste_count > 0) {
        alertsOrAway++;
      }
    }
    return { active, focused, alertsOrAway, submitted };
  }, [sessions]);

  const ordered = useMemo(() => {
    const nowMs = Date.now();
    return [...sessions].sort((a, b) => {
      if (sortBy === "name") return a.student_name.localeCompare(b.student_name);
      const connA = liveConnectionState(a, nowMs);
      const connB = liveConnectionState(b, nowMs);
      const score = (s: LiveDefenseSession, c: ReturnType<typeof liveConnectionState>) => {
        if (c === "away") return 400 + s.unacknowledged_count;
        if (s.unacknowledged_count > 0) return 300 + s.unacknowledged_count;
        if (c === "focused" || c === "idle") return 200;
        return 100;
      };
      const diff = score(b, connB) - score(a, connA);
      return diff !== 0 ? diff : a.student_name.localeCompare(b.student_name);
    });
  }, [sessions, sortBy]);

  const toggleExpand = (testId: string) => {
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(testId)) next.delete(testId);
      else next.add(testId);
      return next;
    });
  };

  return (
    <div className="space-y-6" data-defense-live-monitor>
      {/* Top live stats */}
      <StatRow columns={4}>
        <Stat label="Taking test now" value={stats.active} />
        <Stat label="Focused in window" value={stats.focused} />
        <Stat label="Window away / alerts" value={stats.alertsOrAway} />
        <Stat label="Submitted (last 3h)" value={stats.submitted} />
      </StatRow>

      {/* Controls */}
      <Surface tone="sunken" padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[180px]">
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger aria-label="Filter live view by class" className="min-h-hec-target">
                <SelectValue placeholder="All classes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All my classes</SelectItem>
                {classes.map(([id, name]) => (
                  <SelectItem key={id} value={id}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-[160px]">
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as "alerts" | "name")}>
              <SelectTrigger aria-label="Sort live students" className="min-h-hec-target">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="alerts">Alerts & active first</SelectItem>
                <SelectItem value="name">Student name (A-Z)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-hec-caption text-hec-ink-soft">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden />
            Live{data?.server_time ? ` · ${clockTime(data.server_time)}` : ""}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => setSoundOn((v) => !v)}
            aria-pressed={soundOn}
          >
            {soundOn ? <Bell className="h-3.5 w-3.5" aria-hidden /> : <BellOff className="h-3.5 w-3.5" aria-hidden />}
            {soundOn ? "Alert sound on" : "Alert sound muted"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={isFetching}
            onClick={() => { void refetch(); }}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} aria-hidden />
            Refresh
          </Button>
        </div>
      </Surface>

      {/* Live student session cards */}
      {isLoading ? (
        <SkeletonRows rows={5} avatar={false} label="Loading live defence sessions" />
      ) : error ? (
        <ErrorState
          title="Live monitor could not load"
          body={(error as Error).message}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      ) : ordered.length === 0 ? (
        <EmptyState
          kind="none"
          title="No active Level Defence tests right now"
          body="Open a class's defence from the Children tab. As soon as students start their test, you will see each child's live stage, focus state, and any window-switch or paste alerts here in real time."
        />
      ) : (
        <div className="space-y-3">
          {ordered.map((s) => {
            const conn = liveConnectionState(s);
            const integrity = integrityLevelOf(s);
            const pct = liveProgressPercent(s);
            const isOpen = expanded.has(s.test_id) || s.unacknowledged_count > 0;
            const flagEvents = s.events.filter((e) => PROCTOR_EVENT_META[e.event_type]?.countsAsFlag);

            return (
              <Surface
                key={s.test_id}
                padding="md"
                className={cn(
                  "space-y-3 border transition-colors",
                  conn === "away" || integrity.level === "needs_check"
                    ? "border-hec-danger/60 bg-hec-danger/[0.03]"
                    : integrity.level === "watch"
                      ? "border-hec-brass/60"
                      : "border-hec-line",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-hec-body font-semibold text-hec-ink">{s.student_name}</h3>
                      <span className="text-hec-caption text-hec-ink-soft">{s.class_name}</span>
                      <StatusBadge tone="neutral">Defending {s.target_level}</StatusBadge>
                    </div>
                    <p className="text-hec-small font-medium text-hec-ink" data-live-stage>
                      {s.live_stage_label}
                      {s.live_last_seen_at && conn !== "submitted" ? (
                        <span className="ml-2 font-normal text-hec-caption text-hec-ink-soft">
                          seen {clockTime(s.live_last_seen_at)}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {conn === "focused" && (
                      <StatusBadge tone="success" icon={Eye}>In test window</StatusBadge>
                    )}
                    {conn === "away" && (
                      <StatusBadge tone="danger" icon={ShieldAlert}>Window away now</StatusBadge>
                    )}
                    {conn === "idle" && (
                      <StatusBadge tone="brass">Idle / connection paused</StatusBadge>
                    )}
                    {conn === "submitted" && (
                      <StatusBadge tone="neutral" icon={CheckCircle2}>Submitted</StatusBadge>
                    )}

                    {integrity.level === "clear" ? (
                      <StatusBadge tone="success" icon={ShieldCheck}>Integrity: Clear</StatusBadge>
                    ) : integrity.level === "watch" ? (
                      <StatusBadge tone="brass" icon={ShieldAlert}>Watch ({s.proctor_flag_count})</StatusBadge>
                    ) : (
                      <StatusBadge tone="danger" icon={ShieldAlert}>Needs check ({s.proctor_flag_count})</StatusBadge>
                    )}
                  </div>
                </div>

                {/* Progress bar + concise counters */}
                <div className="space-y-1.5">
                  <Progress value={pct} aria-label={`${s.student_name} progress`} className="h-2" />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-hec-caption text-hec-ink-soft">
                    <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                      <span>Window left / minimized: <b className={s.proctor_away_count > 0 ? "text-hec-danger" : "text-hec-ink"}>{s.proctor_away_count}</b></span>
                      <span>Paste attempts blocked: <b className={s.proctor_paste_count > 0 ? "text-hec-danger" : "text-hec-ink"}>{s.proctor_paste_count}</b></span>
                      <span>Engine: {s.engine === "cat" ? "Adaptive CAT" : "3-Stage"}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {s.unacknowledged_count > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={ackMutation.isPending}
                          onClick={() => ackMutation.mutate(s.test_id)}
                        >
                          Mark {s.unacknowledged_count} {s.unacknowledged_count === 1 ? "alert" : "alerts"} reviewed
                        </Button>
                      )}
                      {flagEvents.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="gap-1"
                          onClick={() => toggleExpand(s.test_id)}
                        >
                          {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          {isOpen ? "Hide log" : `Event log (${flagEvents.length})`}
                        </Button>
                      )}
                      {onManageStudent && (
                        <Button type="button" size="sm" variant="outline" onClick={() => onManageStudent(s.student_id)}>
                          Manage
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Timestamped integrity event log */}
                {isOpen && flagEvents.length > 0 && (
                  <ul className="divide-y divide-hec-line rounded-hec-md border border-hec-line bg-hec-sunken/70 px-3 py-1 text-hec-caption">
                    {flagEvents.slice(0, 10).map((ev) => {
                      const meta = PROCTOR_EVENT_META[ev.event_type];
                      const detail = formatEventDetails(ev);
                      return (
                        <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                          <span className="flex items-center gap-2 text-hec-ink">
                            <span
                              className={cn(
                                "inline-block h-2 w-2 rounded-full",
                                ev.severity === "high" ? "bg-hec-danger" : "bg-hec-brass",
                              )}
                              aria-hidden
                            />
                            <span className="font-medium">{meta?.label ?? ev.event_type}</span>
                            {detail && <span className="text-hec-ink-soft">· {detail}</span>}
                          </span>
                          <span className="tabular-nums text-hec-ink-soft">
                            {clockTime(ev.created_at)}
                            {ev.acknowledged_at ? " · reviewed" : ""}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Surface>
            );
          })}
        </div>
      )}
    </div>
  );
}
