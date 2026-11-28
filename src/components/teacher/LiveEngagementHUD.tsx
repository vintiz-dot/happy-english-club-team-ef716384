/**
 * LiveEngagementHUD — real-time class engagement telemetry.
 *
 * Subscribes to today's point_transactions and attendance over Supabase
 * Realtime and renders a low-latency HUD: per-student engagement chips
 * colored by recency (who hasn't participated lately), today's point
 * totals, attendance state, and an engagement-balance meter. Every chip
 * opens the StudentActionPopover for zero-reload micro-actions.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StudentActionPopover } from "@/components/shared/StudentActionPopover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import { Activity, Radio, MoonStar } from "lucide-react";
import { ErrorState, SkeletonCard } from "@/components/aurelia";

interface Props {
  classId: string;
  canManagePoints?: boolean;
  onViewHistory?: (studentId: string, studentName: string) => void;
}

interface HudStudent {
  id: string;
  name: string;
  pointsToday: number;
  lastActivityAt: string | null;
  attendance: string | null;
}

const QUIET_MINUTES = 10;
// The attendance subscription is school-wide (its payload does not say which class a
// session belongs to without another query), so its refreshes are coalesced: at most
// one per ATTENDANCE_COALESCE_MS, however many marks arrive.
const ATTENDANCE_COALESCE_MS = 2_000;

function minutesSince(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
}

export function LiveEngagementHUD({ classId, canManagePoints = true, onViewHistory }: Props) {
  const queryClient = useQueryClient();
  const [, forceTick] = useState(0);
  const level = useMotionLevel();

  // Recency colors need a clock even without new events.
  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const { data: students = [], isLoading, isError, refetch, isFetching } = useQuery<HudStudent[]>({
    queryKey: ["live-hud", classId],
    enabled: !!classId,
    refetchInterval: 60_000, // realtime handles the fast path; this is the safety net
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);

      // `as any`: keeps tsc from exploding on deeply-instantiated builder
      // types inside Promise.all (same pattern as useVocabularyStore).
      // enrollments has no `status` column — "currently enrolled" means
      // end_date is null or still in the future.
      const [{ data: enrollRows }, { data: txns }, { data: session }] = (await Promise.all([
        (supabase as any)
          .from("enrollments")
          .select("students(id, full_name)")
          .eq("class_id", classId)
          .or(`end_date.is.null,end_date.gte.${today}`),
        (supabase as any)
          .from("point_transactions")
          .select("student_id, points, created_at")
          .eq("class_id", classId)
          .eq("date", today),
        (supabase as any)
          .from("sessions")
          .select("id")
          .eq("class_id", classId)
          .eq("date", today)
          .maybeSingle(),
      ])) as Array<{ data: any }>;

      let attendanceMap = new Map<string, string>();
      if (session?.id) {
        const { data: att } = await supabase
          .from("attendance")
          .select("student_id, status")
          .eq("session_id", session.id);
        attendanceMap = new Map((att || []).map((a: any) => [a.student_id, a.status]));
      }

      const byStudent = new Map<string, { points: number; last: string | null }>();
      for (const t of txns || []) {
        const cur = byStudent.get(t.student_id) || { points: 0, last: null };
        cur.points += t.points || 0;
        if (!cur.last || (t.created_at && t.created_at > cur.last)) cur.last = t.created_at;
        byStudent.set(t.student_id, cur);
      }

      return (enrollRows || [])
        .map((r: any) => r.students)
        .filter(Boolean)
        .map((s: any) => ({
          id: s.id,
          name: s.full_name,
          pointsToday: byStudent.get(s.id)?.points ?? 0,
          lastActivityAt: byStudent.get(s.id)?.last ?? null,
          attendance: attendanceMap.get(s.id) ?? null,
        }))
        .sort((a: HudStudent, b: HudStudent) => a.name.localeCompare(b.name));
    },
  });

  // Realtime: any point/attendance event in this class refreshes the HUD.
  const attendanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!classId) return;
    const refresh = () => queryClient.invalidateQueries({ queryKey: ["live-hud", classId] });
    // first event starts a window; later events in it ride on the same refresh
    const refreshSoon = () => {
      if (attendanceTimer.current) return;
      attendanceTimer.current = setTimeout(() => {
        attendanceTimer.current = null;
        refresh();
      }, ATTENDANCE_COALESCE_MS);
    };
    const channel = supabase
      .channel(`hud-${classId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "point_transactions", filter: `class_id=eq.${classId}` },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance" },
        refreshSoon,
      )
      .subscribe();
    return () => {
      if (attendanceTimer.current) clearTimeout(attendanceTimer.current);
      attendanceTimer.current = null;
      supabase.removeChannel(channel);
    };
  }, [classId, queryClient]);

  const { active, quiet, balance, presentCount } = useMemo(() => {
    const present = students.filter((s) => (s.attendance || "").toLowerCase() !== "absent");
    const engaged = present.filter((s) => {
      const m = minutesSince(s.lastActivityAt);
      return m !== null && m <= QUIET_MINUTES;
    });
    const quietOnes = present.filter((s) => {
      const m = minutesSince(s.lastActivityAt);
      return m === null || m > QUIET_MINUTES;
    });
    return {
      active: engaged,
      quiet: quietOnes,
      balance: present.length ? engaged.length / present.length : 0,
      presentCount: present.length,
    };
  }, [students]);

  if (isLoading) return <SkeletonCard lines={1} label="Loading live engagement" />;
  if (isError) {
    return (
      <ErrorState
        title="Live engagement could not be loaded"
        body="Nothing was changed. Points and attendance are not affected."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }
  if (!students.length) return null;

  return (
    <Card className={undefined}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 font-sans text-hec-h3 font-semibold">
            <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-hec-leaf" aria-hidden />
            Live engagement
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success" className="gap-1 tabular-nums">
              <Activity className="h-3.5 w-3.5" />{active.length} active
            </Badge>
            {quiet.length > 0 && (
              <Badge variant="warning" className="gap-1 tabular-nums">
                <MoonStar className="h-3.5 w-3.5" />{quiet.length} quiet
              </Badge>
            )}
          </div>
        </div>
        {/* The meter in words: colour is never the only carrier of the figure. */}
        <p className="mt-1 text-hec-small tabular-nums text-hec-ink-soft">
          {active.length} of {presentCount} {presentCount === 1 ? "child" : "children"} engaged in the last {QUIET_MINUTES} minutes
        </p>
        {/* Engagement balance meter */}
        <div className="h-2 rounded-full bg-hec-sunken overflow-hidden mt-2">
          {/* the meter grows with a transform, not a width (budget B4); instant at motion level "off" */}
          <motion.div
            initial={false}
            animate={{ scaleX: Math.round(balance * 100) / 100 }}
            transition={level === "off" ? { duration: 0 } : { duration: dur.page, ease }}
            className={cn("h-full w-full origin-left rounded-full", balance >= 0.7 ? "bg-hec-leaf" : balance >= 0.4 ? "bg-hec-warn" : "bg-hec-danger")}
          />
        </div>
      </CardHeader>
      <CardContent className="pt-1">
        <div className="flex flex-wrap gap-2">
          {students.map((s) => {
            const mins = minutesSince(s.lastActivityAt);
            const isAbsent = (s.attendance || "").toLowerCase() === "absent";
            const recency =
              isAbsent ? "absent"
              : mins === null ? "none"
              : mins <= 5 ? "hot"
              : mins <= QUIET_MINUTES ? "warm"
              : "cold";
            const hint =
              isAbsent ? "Absent today"
              : mins === null ? "No activity yet this lesson"
              : `Last engaged ${mins} min ago · ${s.pointsToday} pts today`;
            // the hint is a tooltip (hover, keyboard focus, and a tap on touch screens),
            // not a title= that only a mouse could ever show
            const chip = (
              <button
                className={cn(
                      "flex min-h-hec-target items-center gap-2 rounded-hec-md border px-3 py-1 text-left text-hec-small font-medium transition-colors duration-hec-press ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                      recency === "hot" && "border-hec-leaf/30 bg-hec-leaf-tint text-hec-ink hover:border-hec-leaf",
                      recency === "warm" && "border-hec-line-strong bg-hec-surface text-hec-ink hover:bg-hec-sunken",
                      recency === "cold" && "border-hec-warn/30 bg-hec-warn-tint text-hec-ink hover:border-hec-warn",
                      recency === "none" && "border-dashed border-hec-line-strong bg-hec-surface text-hec-ink-soft hover:bg-hec-sunken",
                      recency === "absent" && "border-hec-line bg-hec-sunken text-hec-ink-faint line-through",
                    )}
              >
                <span
                  className={cn(
                        "h-2 w-2 rounded-full shrink-0",
                        recency === "hot" && "bg-hec-leaf",
                        recency === "warm" && "bg-hec-ink-soft",
                        recency === "cold" && "bg-hec-warn",
                        (recency === "none" || recency === "absent") && "bg-hec-ink-faint",
                      )}
                />
                <span className="min-w-0 whitespace-normal break-words hyphens-none">{s.name}</span>
                {isAbsent && <span className="text-hec-caption font-medium no-underline">Absent</span>}
                {s.pointsToday !== 0 && (
                  <span className={cn("font-semibold tabular-nums", s.pointsToday > 0 ? "text-hec-leaf" : "text-hec-danger")}>
                    {s.pointsToday > 0 ? `+${s.pointsToday}` : s.pointsToday}
                  </span>
                )}
              </button>
            );
            return (
              <Tooltip key={s.id}>
                <StudentActionPopover
                  studentId={s.id}
                  studentName={s.name}
                  classId={classId}
                  canManagePoints={canManagePoints}
                  onViewHistory={() => onViewHistory?.(s.id, s.name)}
                >
                  <TooltipTrigger asChild>{chip}</TooltipTrigger>
                </StudentActionPopover>
                <TooltipContent side="top">{hint}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
        {quiet.length > 0 && (
          <p className="text-hec-small text-hec-warn mt-2 flex items-start gap-2">
            <Radio className="mt-1 h-3.5 w-3.5 shrink-0" />
            Haven't engaged in {QUIET_MINUTES}+ min: {quiet.map((s) => s.name).join(", ")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
