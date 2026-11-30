import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dayjs } from "@/lib/date";
import { useState, useMemo, useEffect, useCallback } from "react";
import Layout from "@/components/Layout";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Zap, BarChart3, Clock } from "lucide-react";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonRows } from "@/components/aurelia";
import { ClassLeaderboardShared } from "@/components/shared/ClassLeaderboardShared";
import { ManualPointsDialog } from "@/components/shared/ManualPointsDialog";
import { LiveAssessmentGrid } from "@/components/teacher/LiveAssessmentGrid";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { fetchAccessibleClasses } from "@/lib/teacherAccess";
import { useSearchParams } from "react-router-dom";
import { PageContextNote, useLessonContext } from "@/components/teacher/PageContext";
import { contextNote, readPageContext, withClass } from "@/lib/teacherPageContext";

/**
 * C1 (30 Nov 2026): the class is in the address, `?class=<id>`, and a lesson link's `?session=<id>` opens that
 * lesson's class, in Live when that lesson is running now. The page says which class it shows and why, with
 * "Clear the link" (back to the class running now, or the first). A class picked by hand drops the link from the
 * address, as the page kept a picked class before (in the page only). The page's name is the menu's,
 * "Leaderboard".
 */
export default function TeacherLeaderboards() {
  const [searchParams, setSearchParams] = useSearchParams();
  const ctx = readPageContext(searchParams);
  const { lesson } = useLessonContext(ctx.sessionId);
  // A class picked here by hand wins over the link, and the link is then dropped from the address (the note goes
  // with it: the picker already says which class is shown).
  const [pickedClassId, setPickedClassId] = useState<string | null>(null);
  const setSelectedClassId = (id: string | null) => {
    setPickedClassId(id);
    if (ctx.classId || ctx.sessionId) setSearchParams((prev) => withClass(prev, null), { replace: true });
  };
  const [viewMode, setViewMode] = useState<"standard" | "live">("standard");
  const [remainingTime, setRemainingTime] = useState<string | null>(null);
  const today = dayjs().format("YYYY-MM-DD");
  const { user } = useAuth();

  const { data: activeClasses, isLoading, isError: classesFailed, refetch: refetchClasses, isFetching: classesFetching } = useQuery({
    queryKey: ["teacher-leaderboard-classes", user?.id],
    enabled: !!user,
    queryFn: async () => (user ? fetchAccessibleClasses(user.id) : []),
  });

  // Query for active sessions (currently running)
  const { data: activeSessions = [] } = useQuery({
    // Scoped to the classes this user may actually open. It used to ask for
    // every session running anywhere in the school, so Live Assessment lit up
    // for a colleague's class the moment they started teaching it.
    queryKey: ["active-sessions-today", today, (activeClasses || []).map((c: any) => c.id).join(",")],
    enabled: (activeClasses || []).length > 0,
    queryFn: async () => {
      const classIds = (activeClasses || []).map((c: any) => c.id);
      if (classIds.length === 0) return [];
      const now = new Date().toTimeString().slice(0, 8);
      const { data } = await supabase
        .from("sessions")
        .select("id, class_id, start_time, end_time")
        .eq("date", today)
        .in("class_id", classIds)
        .in("status", ["Scheduled", "Held"])
        .lte("start_time", now)
        .gte("end_time", now);
      return data || [];
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Auto-select class with active session, or first class
  const activeSessionClass = useMemo(() => {
    if (!activeClasses?.length) return null;
    return activeSessions.find(s => activeClasses.some((c: any) => c.id === s.class_id));
  }, [activeSessions, activeClasses]);

  // The class from the link: `?class=`, else the linked lesson's class (running now, or read). Only one of this
  // teacher's own classes is selected; any other is said in the note and the page shows its usual class.
  const runningLinked = ctx.sessionId ? activeSessions.find((s) => s.id === ctx.sessionId) : undefined;
  const wantedClassId =
    ctx.classId ?? runningLinked?.class_id ?? (lesson && lesson !== "failed" ? lesson.class_id : null);
  const linkClassId =
    wantedClassId && (activeClasses || []).some((c: any) => c.id === wantedClassId) ? wantedClassId : null;
  const selectedClassId = pickedClassId ?? linkClassId;
  const note = contextNote({ ctx, classes: activeClasses ?? null, lesson });

  const displayClassId = selectedClassId || activeSessionClass?.class_id || activeClasses?.[0]?.id;

  // Auto-switch to live mode on initial load if there's an active session
  useEffect(() => {
    if (activeSessionClass && !selectedClassId) {
      setViewMode("live");
    }
  }, [activeSessionClass, selectedClassId]);

  // Opened from a lesson that is running now: Live for it, once (a later switch to Standard stays).
  const runningLinkedId = runningLinked && runningLinked.class_id === displayClassId ? runningLinked.id : null;
  useEffect(() => {
    if (runningLinkedId) setViewMode("live");
  }, [runningLinkedId]);
  
  // Check if selected class has an active session
  const activeSessionForClass = useMemo(() => 
    activeSessions.find(s => s.class_id === displayClassId),
    [activeSessions, displayClassId]
  );
  
  const canUseLiveMode = !!activeSessionForClass;

  // Calculate remaining time for active session
  const calculateRemainingTime = useCallback(() => {
    if (!activeSessionForClass?.end_time) {
      setRemainingTime(null);
      return;
    }
    
    const now = new Date();
    const [endH, endM, endS] = activeSessionForClass.end_time.split(':').map(Number);
    const endDate = new Date();
    endDate.setHours(endH, endM, endS || 0, 0);
    
    const diffMs = endDate.getTime() - now.getTime();
    
    if (diffMs <= 0) {
      setRemainingTime(null);
      return;
    }
    
    const diffMins = Math.ceil(diffMs / 60000);
    if (diffMins >= 60) {
      const hours = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      setRemainingTime(`${hours}h ${mins}m`);
    } else {
      setRemainingTime(`${diffMins} min`);
    }
  }, [activeSessionForClass?.end_time]);

  // Update remaining time every minute
  useEffect(() => {
    calculateRemainingTime();
    const interval = setInterval(calculateRemainingTime, 60000);
    return () => clearInterval(interval);
  }, [calculateRemainingTime]);

  // Detect when session ends and notify user
  useEffect(() => {
    if (viewMode === "live" && !canUseLiveMode) {
      toast.info("Session ended", {
        description: "The class session has ended. Switching to Standard view.",
        action: {
          label: "Got it",
          onClick: () => {},
        },
      });
      setViewMode("standard");
    }
  }, [viewMode, canUseLiveMode]);

  const displayClassName = (activeClasses || []).find((c: any) => c.id === displayClassId)?.name as string | undefined;

  // Presentation only: the page frame, the controls and the states. The boards, the awarding grid and every
  // query above are as they were.
  return (
    <Layout title="Leaderboard">
      <Page variant="workspace">
        {/* One name for the page: the menu's and the breadcrumb's "Leaderboard" (R2 design consistency). */}
        <PageHeader
          title="Leaderboard"
          description="Points and awards for the classes you teach."
          meta={
            displayClassId ? (
              canUseLiveMode ? (
                <span className="tabular-nums">
                  A lesson is running for this class{remainingTime ? `: ${remainingTime} left` : ""}.
                </span>
              ) : (
                <span>No lesson is running for this class right now.</span>
              )
            ) : undefined
          }
          actions={
            <>
              {activeClasses && activeClasses.length > 1 && (
                <Select
                  value={displayClassId || ""}
                  onValueChange={setSelectedClassId}
                >
                  <SelectTrigger className="min-h-hec-target w-full sm:w-[240px]" aria-label="Class">
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeClasses.map((cls: any) => (
                      <SelectItem key={cls.id} value={cls.id}>
                        {cls.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/* View mode: Standard board, or the live awarding grid while a lesson is running. */}
              <div role="group" aria-label="View" className="flex w-full overflow-hidden rounded-hec-md border border-hec-line-strong sm:w-auto">
                <Button
                  variant={viewMode === "standard" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setViewMode("standard")}
                  className="min-h-hec-target flex-1 rounded-none gap-2 sm:flex-none"
                  aria-pressed={viewMode === "standard"}
                >
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  Standard
                </Button>
                <Tooltip>
                  {/* A disabled button gets no pointer or focus events, so its reason could
                      not be shown. The wrapper takes hover, tap and (while disabled) Tab. */}
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={canUseLiveMode ? undefined : 0}
                      className="flex flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hec-ring sm:flex-none"
                    >
                      <Button
                        variant={viewMode === "live" ? "default" : "ghost"}
                        size="sm"
                        onClick={() => canUseLiveMode && setViewMode("live")}
                        className="min-h-hec-target flex-1 rounded-none gap-2"
                        disabled={!canUseLiveMode}
                        aria-pressed={viewMode === "live"}
                      >
                        {/* The name comes from the content: the visible time is part of it. */}
                        <Zap className="h-4 w-4" aria-hidden="true" />
                        Live
                        {canUseLiveMode && remainingTime && (
                          <span className="ml-1 flex items-center gap-1 whitespace-nowrap rounded-full border border-current px-2 text-hec-caption tabular-nums">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {remainingTime}
                            <span className="sr-only"> left</span>
                          </span>
                        )}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {!canUseLiveMode && (
                    <TooltipContent>
                      <p>No session in progress for this class</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </div>
            </>
          }
        />

        <PageContextNote
          note={note}
          what="the leaderboard"
          instead="the leaderboard shows its usual class"
          clearLabel="Clear the link"
          onClear={() => setSelectedClassId(null)}
        />

        {isLoading ? (
          <SkeletonRows rows={5} avatar figure label="Loading your classes" />
        ) : classesFailed ? (
          <ErrorState
            title="Your classes could not be loaded"
            body="Nothing was changed."
            onRetry={() => { void refetchClasses(); }}
            retrying={classesFetching}
          />
        ) : activeClasses && activeClasses.length > 0 ? (
          <>
            {displayClassId && viewMode === "standard" && (
              <Section
                title={displayClassName}
                description="This month's points."
                divided={false}
              >
                <div className="mb-4 flex justify-end">
                  <ManualPointsDialog classId={displayClassId} />
                </div>
                <ClassLeaderboardShared classId={displayClassId} canManagePoints />
              </Section>
            )}

            {displayClassId && viewMode === "live" && activeSessionForClass && (
              <Section
                title="Live assessment"
                description="Tap a child to give points. A child who is absent or excused is marked in words and cannot be selected."
                divided={false}
              >
                <LiveAssessmentGrid
                  classId={displayClassId}
                  sessionId={activeSessionForClass.id}
                />
              </Section>
            )}
          </>
        ) : (
          <EmptyState
            kind="none"
            title="No classes yet"
            body="You will see leaderboards here once you are assigned to teach a class."
          />
        )}
      </Page>
    </Layout>
  );
}
