import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, GraduationCap, History, Sparkles, SpellCheck, Sword, TrendingUp, X, Zap } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { getAvatarUrl, getRandomAvatarUrl } from "@/lib/avatars";
import { RadarChartTab } from "./analytics/RadarChartTab";
import { PerformanceHeatmapTab } from "./analytics/PerformanceHeatmapTab";
import { QuestLogTab } from "./analytics/QuestLogTab";
import { PointHistoryTab } from "./analytics/PointHistoryTab";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { format, parse } from "date-fns";

interface StudentAnalyticsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: {
    id: string;
    name: string;
    avatarUrl?: string | null;
    totalPoints: number;
    homeworkPoints?: number;
    participationPoints?: number;
    readingTheoryPoints?: number;
    vocabularyQuizPoints?: number;
    rank: number;
    /** The child's level from the server (points_level over every point ever). */
    level?: { level: number; progress: number; to_next: number; from: number; next: number } | null;
    /** Every point ever earned, every class (server). */
    allTime?: number | null;
  } | null;
  classId: string;
  selectedMonth: string; // YYYY-MM format
  /** Staff only: open the list of this child's awards to correct one. */
  onManagePoints?: () => void;
  /**
   * Aurelia STU-PAGES-R2: the pop-up is opened from a child's or a family's class board (StudentClassLeaderboard).
   * Then: no rank title and no rank number on the avatar (the board beside it already shows positions), no
   * sparkles, plain tab names with the Vietnamese beneath for the younger bands. Left out (staff boards), the
   * pop-up is exactly as before.
   */
  childView?: boolean;
}

import { levelTitleFor } from "@/components/student/levelTitle";
import { useAgeBand } from "@/hooks/useAgeBand";
import { dur, stagger, useMotionLevel } from "@/components/fx/motion";
import { BiText } from "@/components/student/walls/BiText";
import type { CopyEntry } from "@/lib/copy/student";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";

/** A plain ring, brass for the first three. No glow. */
function getRankGlow(rank: number): string {
  return rank <= 3 ? "ring-2 ring-hec-brass ring-offset-2 ring-offset-hec-surface" : "ring-1 ring-hec-line-strong";
}

function getRankBadge(rank: number): React.ReactNode {
  const label = rank === 1 ? "#1 CHAMPION" : rank === 2 ? "#2 ELITE" : rank === 3 ? "#3 WARRIOR" : `#${rank}`;
  return (
    <div className={`absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-3 py-1 text-hec-caption font-semibold tabular-nums bg-hec-surface text-hec-ink ${rank <= 3 ? "border-hec-brass/40" : "border-hec-line"}`}>
      {label}
    </div>
  );
}

export function StudentAnalyticsModal({ open, onOpenChange, student, classId, selectedMonth, onManagePoints, childView = false }: StudentAnalyticsModalProps) {
  const monthLabel = format(parse(selectedMonth, "yyyy-MM", new Date()), "MMMM yyyy");
  const { user } = useAuth();
  // R1-STUDENT-PAGES minor 17: the entrances follow the motion level. Full: as before. Calm: one fade, no rise and no
  // stagger. Off: nothing moves.
  const motionLevel = useMotionLevel();
  // `delay` is the sibling number: the staggers are the motion tokens (a group ends within GROUP_BUDGET).
  const enter = (delay: number, rise = 0) =>
    motionLevel === "off"
      ? { initial: false as const, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } }
      : motionLevel === "calm"
        ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.2 } }
        : { initial: { opacity: 0, y: rise }, animate: { opacity: 1, y: 0 }, transition: { delay: stagger(delay), duration: dur.reveal } };
  const tabName = (entry: CopyEntry, staffWord: string) =>
    childView ? <BiText entry={entry} viClassName="text-hec-caption" /> : staffWord;
  // one rule for level titles (levelTitle.ts): a teen viewer sees "Level N" only; staff (outside the student shell) keep the title
  const { band: viewerBand } = useAgeBand();
  // Fetch the current viewer's student ID to determine if viewing own profile or classmate's
  const { data: viewerStudentId } = useQuery({
    queryKey: ["viewer-student-id", user?.id],
    queryFn: async () => {
      if (!user) return null;

      const { data } = await supabase
        .from("students")
        .select("id")
        .eq("linked_user_id", user.id)
        .maybeSingle();

      return data?.id || null;
    },
    enabled: open && !!user,
  });

  // May this viewer see past the header? The database decides: a student's
  // row is readable by that child's own family, the class's staff and admins,
  // and by nobody else (a classmate's row is not - migration 20261113130000).
  // The header above the tabs is what the leaderboard already showed.
  const { data: canSeeDetails } = useQuery({
    queryKey: ["analytics-detail-access", student?.id, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("id").eq("id", student!.id).maybeSingle();
      // Unknown is not "no": on an error the tabs still open and show
      // whatever the row policies allow, which for a classmate is nothing.
      if (error) return true;
      return !!data;
    },
    enabled: open && !!user && !!student,
  });
  const detailsPrivate = canSeeDetails === false;

  if (!student) return null;

  // The level is the server's (points_level), the same on every screen. It
  // was worked out here from the month's points, so it fell back to 1 each
  // month and never matched the dashboard.
  const lvl = student.level ?? null;
  return (
    <AnimatePresence>
      {open && (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className={"max-w-3xl max-h-[85dvh] overflow-y-auto p-0 gap-0"}>
            <motion.div
              {...enter(0, 8)}
              exit={motionLevel === "off" ? undefined : { opacity: 0 }}
            >
              {/* Header Section - Character Profile */}
              <div className={"relative p-4 pb-8 sm:p-6 sm:pb-8 bg-hec-surface border-b border-hec-line"}>
                <button
                  onClick={() => onOpenChange(false)}
                  className={"absolute top-2 right-2 flex min-h-hec-target min-w-hec-target items-center justify-center rounded-full text-hec-ink hover:bg-hec-sunken transition-colors duration-hec-1 z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"}
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>

                <div className="relative flex flex-col items-center">
                  {/* Avatar with glow */}
                  <motion.div
                    className={childView ? "relative mb-4" : "relative mb-6"}
                    {...enter(0)}
                  >
                    <Avatar className={`h-28 w-28 ${childView ? "ring-1 ring-hec-line-strong" : getRankGlow(student.rank)} transition-all`}>
                      <AvatarImage
                        src={getAvatarUrl(student.avatarUrl) || getRandomAvatarUrl(student.id)}
                        alt={student.name}
                        className="object-cover"
                      />
                      <AvatarFallback className="text-3xl font-black">
                        <img
                          src={getRandomAvatarUrl(student.id)}
                          alt="avatar"
                          className="w-full h-full object-cover"
                        />
                      </AvatarFallback>
                    </Avatar>
                    {/* No rank title ("#1 CHAMPION") and no rank number on a child's pop-up (ruling 4, G1). */}
                    {childView ? null : getRankBadge(student.rank)}
                  </motion.div>

                  {/* Name and Level */}
                  <motion.h2
                    className={"font-display text-hec-h1 font-medium text-hec-ink mb-1 text-center whitespace-normal break-words hyphens-none text-balance"}
                    {...enter(1, 10)}
                  >
                    {student.name}
                  </motion.h2>

                  {childView ? (
                    <p className="mb-2 text-hec-caption text-hec-ink-soft">{monthLabel}</p>
                  ) : (
                    <Badge variant="outline" className={"mb-2 text-hec-caption"}>
                      {monthLabel}
                    </Badge>
                  )}

                  <motion.div
                    className="flex items-center gap-2 mb-4"
                    {...enter(2)}
                  >
                    {childView ? null : <Sparkles className={"h-4 w-4 text-hec-brass"} />}
                    <span className={"text-hec-small font-semibold text-hec-ink"}>{lvl ? (levelTitleFor(lvl.level, viewerBand) ? `Level ${lvl.level} — ${levelTitleFor(lvl.level, viewerBand)}` : `Level ${lvl.level}`) : "Level"}</span>
                    {childView ? null : <Sparkles className={"h-4 w-4 text-hec-brass"} />}
                  </motion.div>

                  {/* XP Progress Bar */}
                  <motion.div
                    className="w-full max-w-xs"
                    {...enter(3, 10)}
                  >
                    <div className={"flex justify-between text-hec-caption text-hec-ink-soft tabular-nums mb-1"}>
                      <span>All points: {student.allTime ?? "—"}</span>
                      <span>{lvl ? `${lvl.to_next} to level ${lvl.level + 1}` : ""}</span>
                    </div>
                    <div className="relative overflow-hidden rounded-full">
                      <Progress value={lvl?.progress ?? 0} className={"h-3 bg-hec-sunken"} />
                    </div>
                  </motion.div>

                  {/* Points Breakdown */}
                  <motion.div
                    className={"flex flex-wrap justify-center gap-2 mt-4"}
                    {...enter(4, 10)}
                  >
                    <div className={"flex items-center gap-1.5 bg-hec-sunken rounded-full px-3 py-1.5"}>
                      <BookOpen className={"h-4 w-4 text-hec-ink-soft"} />
                      <span className={"font-semibold text-hec-small tabular-nums text-hec-ink"}>{student.homeworkPoints || 0}</span>
                      <span className={"text-hec-ink-soft text-hec-caption"}>HW</span>
                    </div>
                    <div className={"flex items-center gap-1.5 bg-hec-sunken rounded-full px-3 py-1.5"}>
                      <Zap className={"h-4 w-4 text-hec-ink-soft"} />
                      <span className={"font-semibold text-hec-small tabular-nums text-hec-ink"}>{student.participationPoints || 0}</span>
                      <span className={"text-hec-ink-soft text-hec-caption"}>Part</span>
                    </div>
                    <div className={"flex items-center gap-1.5 bg-hec-sunken rounded-full px-3 py-1.5"}>
                      <GraduationCap className={"h-4 w-4 text-hec-ink-soft"} />
                      <span className={"font-semibold text-hec-small tabular-nums text-hec-ink"}>{student.readingTheoryPoints || 0}</span>
                      <span className={"text-hec-ink-soft text-hec-caption"}>RT</span>
                    </div>
                    <div className={"flex items-center gap-1.5 bg-hec-sunken rounded-full px-3 py-1.5"}>
                      <SpellCheck className={"h-4 w-4 text-hec-ink-soft"} />
                      <span className={"font-semibold text-hec-small tabular-nums text-hec-ink"}>{student.vocabularyQuizPoints || 0}</span>
                      <span className={"text-hec-ink-soft text-hec-caption"}>Vocab</span>
                    </div>
                  </motion.div>
                </div>
              </div>

              {/* Tabs Section */}
              <div className={"p-4 sm:p-6"}>
                {onManagePoints && (
                  <div className="mb-4 flex justify-end">
                    <button
                      type="button"
                      onClick={onManagePoints}
                      className="min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small font-medium text-hec-ink hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                    >
                      Manage points
                    </button>
                  </div>
                )}
                {detailsPrivate ? (
                  <p className={"text-center text-hec-small text-hec-ink-soft py-6"}>
                    {student.name.split(" ")[0]}'s points are shown above. Skills, attendance and history are private to each student and their family.
                  </p>
                ) : (
                <Tabs defaultValue="attributes" className="w-full">
                  <TabsList className="grid w-full grid-cols-4 mb-6">
                    {/* Minor 18: each trigger has a name even when its word is hidden below `sm`. */}
                    <TabsTrigger value="attributes" className="flex items-center gap-2" aria-label={childView ? P["an.tab.skills"].en : "Attributes"}>
                      <Sword className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{tabName(P["an.tab.skills"], "Attributes")}</span>
                    </TabsTrigger>
                    <TabsTrigger value="heatmap" className="flex items-center gap-2" aria-label={childView ? P["an.tab.progress"].en : "Performance"}>
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{tabName(P["an.tab.progress"], "Performance")}</span>
                    </TabsTrigger>
                    <TabsTrigger value="quests" className="flex items-center gap-2" aria-label={childView ? P["an.tab.homework"].en : "Quest Log"}>
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{tabName(P["an.tab.homework"], "Quest Log")}</span>
                    </TabsTrigger>
                    <TabsTrigger value="history" className="flex items-center gap-2" aria-label={childView ? P["an.tab.points"].en : "History"}>
                      <History className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{tabName(P["an.tab.points"], "History")}</span>
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="attributes">
                    <RadarChartTab studentId={student.id} classId={classId} />
                  </TabsContent>

                  <TabsContent value="heatmap">
                    <PerformanceHeatmapTab studentId={student.id} classId={classId} selectedMonth={selectedMonth} />
                  </TabsContent>

                  <TabsContent value="quests">
                    <QuestLogTab 
                      studentId={student.id} 
                      classId={classId} 
                      selectedMonth={selectedMonth}
                      viewerStudentId={viewerStudentId || undefined}
                    />
                  </TabsContent>

                  <TabsContent value="history">
                    <PointHistoryTab 
                      studentId={student.id} 
                      classId={classId} 
                      selectedMonth={selectedMonth}
                    />
                  </TabsContent>
                </Tabs>
                )}
              </div>
            </motion.div>
          </DialogContent>
        </Dialog>
      )}
    </AnimatePresence>
  );
}
