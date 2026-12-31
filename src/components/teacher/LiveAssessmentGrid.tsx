import { useState, useCallback, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { RadialSkillMenu } from "./RadialSkillMenu";
import { PointFeedbackAnimation } from "./PointFeedbackAnimation";
import { ReadingTheoryScoreEntry } from "@/components/shared/ReadingTheoryScoreEntry";
import { CheckSquare, Square, X } from "lucide-react";
import { toast } from "sonner";
import { soundManager } from "@/lib/soundManager";
import { awardPoints, getTodaySession } from "@/lib/pointsHelper";
import { useAuth } from "@/hooks/useAuth";
import { gotNoAnswer, waitSignal } from "@/lib/classroomOutboxLive";
import { KEPT_BODY, KEPT_TITLE } from "@/lib/classroomOutbox";
import { keepDeviceCopy, readDeviceCopy } from "@/lib/deviceCopy";
import { fetchClassGameProfiles } from "@/lib/arcade/gameProfilesApi";
import { resolveStudentGameFace } from "@/lib/arcade/playerAvatars";
import { SKILL_ICONS, SKILL_CONFIG, BEHAVIOR_CONFIG } from "@/lib/skillConfig";
import { LucideIcon, MessageSquare } from "lucide-react";
import { AssessmentStudentCard, type PendingAward, type FailedAward } from "./AssessmentStudentCard";
import { EmptyState, ErrorState, SkeletonCard } from "@/components/aurelia";
import { motion, AnimatePresence } from "framer-motion";
import { peekTapOrigin } from "@/components/fx/flight";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";

interface LiveAssessmentGridProps {
  classId: string;
  sessionId: string;
}

type AttendanceStatus = "Present" | "Absent" | "Excused" | null;

interface StudentCard {
  id: string;
  full_name: string;
  avatar_url: string | null;
  todayPoints: number;
  attendanceStatus: AttendanceStatus;
}

interface FeedbackItem {
  id: string;
  points: number;
  icon: LucideIcon;
  color: string;
  count?: number;
  studentId: string;
  /** where the teacher tapped the skill (viewport px), for the token to fly from */
  origin?: { x: number; y: number } | null;
}

/** The arguments of one award, kept so a failed one can be sent again exactly as it was. */
interface AwardArgs {
  studentIds: string[];
  skill: string;
  points: number;
  subTag?: string;
}

const signedPoints = (n: number) => `${n > 0 ? "+" : ""}${n}`;
const skillWord = (skill: string) => SKILL_CONFIG[skill]?.label ?? BEHAVIOR_CONFIG[skill]?.label ?? (skill === "correction" ? "correction" : skill);
const awardWords = (a: AwardArgs) => `${signedPoints(a.points)} ${skillWord(a.skill)}`;

export function LiveAssessmentGrid({ classId, sessionId }: LiveAssessmentGridProps) {
  const queryClient = useQueryClient();
  const [selectedStudents, setSelectedStudents] = useState<Set<string>>(new Set());
  const [bulkMode, setBulkMode] = useState(false);
  const [activeStudent, setActiveStudent] = useState<StudentCard | null>(null);
  const [readingTheoryOpen, setReadingTheoryOpen] = useState(false);
  const [feedbacks, setFeedbacks] = useState<Record<string, FeedbackItem[]>>({});
  // Per child: awards sent and not answered yet, and the last award that failed (shown on the card, with Retry).
  const [pending, setPending] = useState<Record<string, PendingAward>>({});
  const [failures, setFailures] = useState<Record<string, { card: FailedAward; args: AwardArgs }>>({});

  const today = dayjs().format("YYYY-MM-DD");
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Set while the grid shows this device's copy of the class because the server did not answer (deviceCopy.ts).
  const [fromDeviceAt, setFromDeviceAt] = useState<number | null>(null);

  // Fetch enrolled students with attendance status. The read is a named function so "Check the points"
  // can run the SAME requests outside the grid's query (R2 N6): a failed check then leaves the grid as it
  // was and the card can say the check failed, instead of the whole grid turning into its error state.
  const gridKey = ["live-assessment-students", classId, sessionId, today];
  const readGridStudents = async (): Promise<StudentCard[]> => {
      // Each read waits at most 10 s (a frozen server otherwise holds the grid on "Loading" for minutes).
      const signal = waitSignal(10_000);
      // Get enrolled students
      const { data: enrollments, error: enrollError } = await supabase
        .from("enrollments")
        .select(`
          student_id,
          students!inner(id, full_name, avatar_url)
        `)
        .eq("class_id", classId)
        .or(`end_date.is.null,end_date.gt.${today}`)
        .abortSignal(signal);

      if (enrollError) throw enrollError;

      // Get today's points for each student
      const studentIds = enrollments?.map(e => {
        const student = Array.isArray(e.students) ? e.students[0] : e.students;
        return student?.id;
      }).filter(Boolean) || [];

      // Fetch attendance for this session.
      // A failed read throws (R2 ruling M5): an award to a child is attendance
      // PROOF, so the grid never falls back to "everyone is present". While this
      // read or the points read has failed, the grid shows its error, not cards.
      const { data: attendanceData, error: attendanceError } = await supabase
        .from("attendance")
        .select("student_id, status")
        .eq("session_id", sessionId)
        .in("student_id", studentIds)
        .abortSignal(signal);
      if (attendanceError) throw attendanceError;

      const attendanceMap = new Map<string, AttendanceStatus>();
      attendanceData?.forEach(a => {
        attendanceMap.set(a.student_id, a.status as AttendanceStatus);
      });

      const { data: todayPoints, error: pointsError } = await supabase
        .from("point_transactions")
        .select("student_id, points")
        .eq("class_id", classId)
        .eq("date", today)
        .in("student_id", studentIds)
        .abortSignal(signal);
      if (pointsError) throw pointsError;

      // Calculate today's points per student
      const pointsMap = new Map<string, number>();
      todayPoints?.forEach(pt => {
        pointsMap.set(pt.student_id, (pointsMap.get(pt.student_id) || 0) + pt.points);
      });

      // Enforce student "Hide my photo" & custom avatar settings on the live classroom board.
      // Fail closed to avatars_only if the privacy read fails so a hidden photo never leaks.
      let gameProfiles = new Map<string, any>();
      let privacyPolicy: "student_choice" | "avatars_only" = "student_choice";
      try {
        gameProfiles = await fetchClassGameProfiles(studentIds);
      } catch {
        privacyPolicy = "avatars_only";
      }

      // Deduplicate by student_id
      const seen = new Set<string>();
      return (enrollments || []).reduce((acc: StudentCard[], e) => {
        const student = Array.isArray(e.students) ? e.students[0] : e.students;
        if (student && !seen.has(student.id)) {
          seen.add(student.id);
          const face = resolveStudentGameFace({
            id: student.id,
            name: student.full_name,
            uploadedOrDbAvatarUrl: student.avatar_url,
            profile: gameProfiles.get(student.id) ?? null,
            context: "class_board",
            teacherPolicy: privacyPolicy,
          });
          acc.push({
            id: student.id,
            full_name: student.full_name,
            avatar_url: face.src,
            todayPoints: pointsMap.get(student.id) || 0,
            attendanceStatus: attendanceMap.get(student.id) || null,
          });
        }
        return acc;
      }, []);
  };
  // The last good read is kept on this device for today. When the server gives no answer at all (a frozen
  // server, not a refusal), the grid shows that copy with a note, so the class can still be given points: they
  // are kept on this device and sent when the server answers (src/lib/classroomOutbox.ts). R2 ruling M5 holds
  // for a first read: with no copy of today's register there are still no cards.
  const copyName = `grid:${classId}:${sessionId}`;
  const { data: students = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: gridKey,
    queryFn: async () => {
      try {
        const read = await readGridStudents();
        keepDeviceCopy(copyName, userId, today, read);
        setFromDeviceAt(null);
        return read;
      } catch (e) {
        const copy = gotNoAnswer(e) ? readDeviceCopy<StudentCard[]>(copyName, userId, today) : null;
        if (!copy) throw e;
        setFromDeviceAt(copy.at);
        return copy.data;
      }
    },
  });

  // Read by the award's onError for each child's figure before the failed award.
  const studentsRef = useRef<StudentCard[]>(students);
  studentsRef.current = students;

  // Helper to check if student is absent/excused
  const isStudentUnavailable = (status: AttendanceStatus) => 
    status === "Absent" || status === "Excused";
  
  // Get only available students for bulk operations
  const availableStudents = students.filter(s => !isStudentUnavailable(s.attendanceStatus));

  // Mutation for awarding skills using shared helper
  const awardSkillMutation = useMutation({
    mutationFn: async ({ 
      studentIds, 
      skill, 
      points, 
      subTag 
    }: { 
      studentIds: string[]; 
      skill: string; 
      points: number; 
      subTag?: string;
    }) => {
      // Get active session if exists
      const sessionId = await getTodaySession(classId);
      
      // In class: with no answer the award is kept on this device and sent by itself (classroomOutbox.ts).
      const result = await awardPoints({
        studentIds,
        classId,
        skill,
        points,
        subTag,
        sessionId: sessionId || undefined,
        allowOffline: true,
        userId: userId ?? undefined,
      });

      return { studentIds, skill, points, kept: !!result.kept };
    },
    onSuccess: ({ studentIds, skill, points, kept }) => {
      if (kept) toast.success(KEPT_TITLE, { description: `${signedPoints(points)} ${skillWord(skill)}. ${KEPT_BODY}` });
      queryClient.invalidateQueries({ queryKey: ["live-assessment-students", classId] });
      queryClient.invalidateQueries({ queryKey: ["class-board", classId] });
      queryClient.invalidateQueries({ queryKey: ["student-points"] });
      
      // Play sound
      if (points > 0) {
        soundManager.play("success", { classroom: true });
      } else {
        soundManager.play("error", { classroom: true });
      }

      // Show feedback animation for each student
      const icon = SKILL_ICONS[skill] || MessageSquare;
      const origin = peekTapOrigin();
      studentIds.forEach(studentId => {
        const feedbackId = `${studentId}-${Date.now()}`;
        setFeedbacks(prev => ({
          ...prev,
          [studentId]: [
            ...(prev[studentId] || []),
            {
              id: feedbackId,
              points,
              icon,
              color: points > 0 ? "green" : "red",
              count: studentIds.length > 1 ? studentIds.length : undefined,
              studentId,
              origin,
            },
          ],
        }));
      });

      // Clear selection after bulk action
      if (studentIds.length > 1) {
        setSelectedStudents(new Set());
      }
    },
    // Presentation only: these three only keep the cards' own words in step with the write. They do not change
    // what is sent, when, or by whom.
    onMutate: (vars: AwardArgs) => {
      const note: PendingAward = { label: awardWords(vars) };
      setPending((prev) => {
        const next = { ...prev };
        vars.studentIds.forEach((id) => { next[id] = note; });
        return next;
      });
      setFailures((prev) => {
        if (!vars.studentIds.some((id) => prev[id])) return prev;
        const next = { ...prev };
        vars.studentIds.forEach((id) => { delete next[id]; });
        return next;
      });
    },
    onError: (error, vars: AwardArgs) => {
      console.error("Award got no clear answer:", error);
      // The same true thing the card says (R3 N2): the page cannot know whether the award was saved.
      toast.error("This award may or may not have been saved", {
        description: "Check the points on the card before you give it again.",
      });
      soundManager.play("error", { classroom: true });
      // One card per child, each with the figure the grid showed when the award failed.
      const before = new Map(studentsRef.current.map((s) => [s.id, s.todayPoints] as const));
      setFailures((prev) => {
        const next = { ...prev };
        vars.studentIds.forEach((id) => {
          const card: FailedAward = {
            label: awardWords(vars),
            count: vars.studentIds.length,
            pointsBefore: before.get(id) ?? 0,
            points: vars.points,
            check: "idle",
          };
          next[id] = { card, args: vars };
        });
        return next;
      });
    },
    onSettled: (_data, _error, vars: AwardArgs) => {
      setPending((prev) => {
        if (!vars.studentIds.some((id) => prev[id])) return prev;
        const next = { ...prev };
        vars.studentIds.forEach((id) => { delete next[id]; });
        return next;
      });
    },
  });

  const handleSkillTap = useCallback((studentId: string, skill: string, points: number, subTag?: string) => {
    const targetIds = bulkMode && selectedStudents.size > 0 
      ? Array.from(selectedStudents)
      : [studentId];

    awardSkillMutation.mutate({ studentIds: targetIds, skill, points, subTag });
    setActiveStudent(null);
  }, [bulkMode, selectedStudents, awardSkillMutation]);

  const toggleStudent = (studentId: string) => {
    // Find the student and check if they're unavailable
    const student = students.find(s => s.id === studentId);
    if (student && isStudentUnavailable(student.attendanceStatus)) return;
    
    setSelectedStudents(prev => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const selectAll = () => setSelectedStudents(new Set(availableStudents.map(s => s.id)));
  const selectNone = () => setSelectedStudents(new Set());

  const removeFeedback = useCallback((studentId: string, feedbackId: string) => {
    setFeedbacks(prev => ({
      ...prev,
      [studentId]: (prev[studentId] || []).filter(f => f.id !== feedbackId),
    }));
  }, []);

  // "Check the points" (R2 ruling M2). No Retry: after a failed award the page does not know
  // whether it was saved, and sending it again could award twice. This re-reads the grid's own
  // read (attendance and today's points; no write) and writes each child's figure on their card.
  // Giving points again is then the teacher's own tap, as for any award.
  const failuresRef = useRef(failures);
  failuresRef.current = failures;
  const readGridRef = useRef(readGridStudents);
  readGridRef.current = readGridStudents;
  const gridKeyRef = useRef(gridKey);
  gridKeyRef.current = gridKey;
  const checkAward = useCallback(async (studentId: string) => {
    const failed = failuresRef.current[studentId];
    if (!failed) return;
    const ids = failed.args.studentIds;
    const mark = (patch: (card: FailedAward, id: string) => FailedAward) =>
      setFailures((prev) => {
        const next = { ...prev };
        let changed = false;
        ids.forEach((id) => {
          const entry = next[id];
          // only cards still showing this same failed award
          if (!entry || entry.args !== failed.args) return;
          next[id] = { ...entry, card: patch(entry.card, id) };
          changed = true;
        });
        return changed ? next : prev;
      });
    mark((card) => ({ ...card, check: "checking" }));
    // The grid's own requests, run outside its query (R2 N6): a failure here leaves the grid on screen.
    let data: StudentCard[];
    try {
      data = await readGridRef.current();
    } catch {
      mark((card) => ({ ...card, check: "failed", pointsNow: undefined }));
      return;
    }
    // Cache only: the grid shows the figures the check just read.
    queryClient.setQueryData(gridKeyRef.current, data);
    const now = new Map(data.map((s) => [s.id, s.todayPoints] as const));
    mark((card, id) => ({ ...card, check: "done", pointsNow: now.get(id) ?? 0 }));
  }, [queryClient]);

  const dismissFailure = useCallback((studentId: string) => {
    setFailures((prev) => {
      const failed = prev[studentId];
      if (!failed) return prev;
      const next = { ...prev };
      failed.args.studentIds.forEach((id) => { delete next[id]; });
      return next;
    });
  }, []);

  const handleSelect = useCallback((id: string) => {
    const s = students.find((x) => x.id === id);
    if (s) setActiveStudent(s);
  }, [students]);

  const handleToggle = useCallback((id: string) => {
    toggleStudent(id);
  }, [students]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-busy="true">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <SkeletonCard key={n} label={n === 0 ? "Loading the class" : undefined} />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      // No cards, so no child can be given points, until the register and today's points are read (R2 ruling M5).
      <ErrorState
        title="Points are paused: today's register could not be read"
        body="The class, its attendance or today's points did not load, so no child can be given points from here yet. Nothing was changed and no points were sent."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  if (students.length === 0) {
    return (
      <EmptyState
        kind="none"
        title="No children in this class today"
        body="Children appear here when they are enrolled in the class."
      />
    );
  }

  return (
    <div className="space-y-4">
      {fromDeviceAt !== null && (
        <p role="status" className="rounded-hec-lg border border-hec-warn/40 bg-hec-warn-tint px-3 py-2 text-hec-small text-hec-ink">
          The server is not answering. This is the class as this device read it at {dayjs(fromDeviceAt).format("HH:mm")}.
          Points you give are saved on this device and sent by themselves when the server answers.
        </p>
      )}
      {/* Bulk Selection Controls */}
      <div className="flex flex-wrap items-center gap-2 p-3 rounded-hec-lg border border-hec-line bg-hec-sunken">
        <Button
          variant={bulkMode ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setBulkMode(!bulkMode);
            if (!bulkMode) selectNone();
          }}
          className="min-h-hec-target gap-2"
          aria-pressed={bulkMode}
        >
          {bulkMode ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
          Bulk mode
        </Button>

        {bulkMode && (
          <>
            <Button variant="ghost" size="sm" onClick={selectAll} className="min-h-hec-target">
              Select all
            </Button>
            <Button variant="ghost" size="sm" onClick={selectNone} className="min-h-hec-target">
              Clear
            </Button>
            {selectedStudents.size > 0 && (
              <span role="status" className="inline-flex items-center rounded-full border border-hec-brass/40 px-3 py-1 text-hec-small font-medium tabular-nums text-hec-ink">
                {selectedStudents.size} selected
              </span>
            )}
          </>
        )}
      </div>

      {/* Student Grid */}
      <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {students.map((student) => (
          <AssessmentStudentCard
            key={student.id}
            studentId={student.id}
            fullName={student.full_name}
            avatarUrl={student.avatar_url}
            todayPoints={student.todayPoints}
            attendanceStatus={student.attendanceStatus}
            bulkMode={bulkMode}
            isSelected={selectedStudents.has(student.id)}
            feedbacks={feedbacks[student.id] || []}
            pending={pending[student.id] ?? null}
            failure={failures[student.id]?.card ?? null}
            onCheck={checkAward}
            onDismissFailure={dismissFailure}
            onSelect={handleSelect}
            onToggle={handleToggle}
            onFeedbackComplete={removeFeedback}
          />
        ))}
      </div>

      {/* Smart-positioning skill panel — non-modal, never blocks student cards.
          Auto-anchors to a safe edge of the viewport based on which half the
          active student is in, so the panel never covers a clickable student. */}
      <SmartSkillPanel
        classId={classId}
        activeStudent={activeStudent}
        onClose={() => setActiveStudent(null)}
        onSkillTap={(skill, points, subTag) =>
          activeStudent && handleSkillTap(activeStudent.id, skill, points, subTag)
        }
        onReadingTheoryClick={() => setReadingTheoryOpen(true)}
        bulkActive={bulkMode && selectedStudents.size > 0}
      />

      {/* Reading Theory Score Entry Dialog */}
      <ReadingTheoryScoreEntry
        classId={classId}
        open={readingTheoryOpen}
        onOpenChange={setReadingTheoryOpen}
      />

      {/* Bulk Action Bar */}
      {bulkMode && selectedStudents.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
          <RadialSkillMenu
            onSkillTap={(skill, points, subTag) => {
              const targetIds = Array.from(selectedStudents);
              awardSkillMutation.mutate({ studentIds: targetIds, skill, points, subTag });
            }}
            onClose={() => {}}
            onReadingTheoryClick={() => setReadingTheoryOpen(true)}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Non-modal floating panel for awarding skills to a single student.
 * Positions itself in the half of the viewport opposite the active student card,
 * so the panel never sits on top of any clickable student. Allows the teacher
 * to tap another student card without dismissing first — activeStudent just
 * switches and the panel re-positions itself.
 */
interface SmartSkillPanelProps {
  classId: string;
  activeStudent: StudentCard | null;
  onClose: () => void;
  onSkillTap: (skill: string, points: number, subTag?: string) => void;
  onReadingTheoryClick: () => void;
  bulkActive: boolean;
}

const PANEL_W = 560;
const PANEL_W_MOBILE_FRACTION = 0.94; // % of viewport width on small screens
const PANEL_H_ESTIMATE = 280;
const PANEL_MARGIN = 12;

/**
 * Picks the largest empty quadrant of the viewport relative to the active
 * student card so the panel never sits on top of clickable content.
 * On mobile we just bottom-dock; the grid is full-width anyway.
 */
function pickAutoPosition(
  activeStudentId: string,
  isMobile: boolean
): { x: number; y: number } | null {
  if (typeof window === "undefined") return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = isMobile ? Math.min(vw - PANEL_MARGIN * 2, PANEL_W) : PANEL_W;
  const h = PANEL_H_ESTIMATE;

  const cardEl = document.querySelector<HTMLElement>(
    `[data-student-card="${activeStudentId}"]`
  );
  const card = cardEl ? cardEl.getBoundingClientRect() : null;
  // true when a panel placed at (x, y) would sit on the child's own card (and so cover their name)
  const covers = (x: number, y: number) =>
    !!card &&
    x < card.right + PANEL_MARGIN &&
    x + w > card.left - PANEL_MARGIN &&
    y < card.bottom + PANEL_MARGIN &&
    y + h > card.top - PANEL_MARGIN;

  // Mobile: bottom centre, or top centre when the child's card is down there
  if (isMobile) {
    const x = Math.max(PANEL_MARGIN, (vw - w) / 2);
    const bottom = { x, y: Math.max(PANEL_MARGIN, vh - h - PANEL_MARGIN - 12) };
    const top = { x, y: PANEL_MARGIN + 64 };
    return covers(bottom.x, bottom.y) && !covers(top.x, top.y) ? top : bottom;
  }

  if (!card || !cardEl) {
    // Fallback: top-right corner
    return { x: vw - w - PANEL_MARGIN, y: PANEL_MARGIN + 80 };
  }

  const cx = card.left + card.width / 2;
  const cy = card.top + card.height / 2;

  // Four corners; the farthest from the active card that does not sit on it.
  const candidates = [
    { name: "tl", x: PANEL_MARGIN, y: PANEL_MARGIN + 80 },
    { name: "tr", x: vw - w - PANEL_MARGIN, y: PANEL_MARGIN + 80 },
    { name: "bl", x: PANEL_MARGIN, y: vh - h - PANEL_MARGIN },
    { name: "br", x: vw - w - PANEL_MARGIN, y: vh - h - PANEL_MARGIN },
  ];

  let best = candidates[0];
  let bestScore = -Infinity;
  for (const c of candidates) {
    const px = c.x + w / 2;
    const py = c.y + h / 2;
    // a corner on the child's card is pushed far below any that is not
    const dist = Math.hypot(px - cx, py - cy) - (covers(c.x, c.y) ? 100000 : 0);
    if (dist > bestScore) {
      bestScore = dist;
      best = c;
    }
  }
  return { x: best.x, y: best.y };
}

function SmartSkillPanel({
  classId,
  activeStudent,
  onClose,
  onSkillTap,
  onReadingTheoryClick,
  bulkActive,
}: SmartSkillPanelProps) {
  const storageKey = `live-skill-panel-pos:${classId}`;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [hasUserMoved, setHasUserMoved] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const level = useMotionLevel();
  // The panel opens from the child's card (where the finger was): the scale grows from that point.
  const [from, setFrom] = useState("50% 100%");
  useEffect(() => {
    if (!activeStudent || !pos) return;
    const card = document.querySelector<HTMLElement>(`[data-student-card="${activeStudent.id}"]`);
    if (!card) return;
    const r = card.getBoundingClientRect();
    setFrom(`${Math.round(r.left + r.width / 2 - pos.x)}px ${Math.round(r.top + r.height / 2 - pos.y)}px`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStudent?.id, pos !== null]);

  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
  const panelWidth = isMobile
    ? Math.min(window.innerWidth - PANEL_MARGIN * 2, PANEL_W)
    : PANEL_W;

  // On open, restore saved pos OR auto-pick a non-overlapping corner.
  useEffect(() => {
    if (!activeStudent) {
      setHasUserMoved(false);
      return;
    }

    let restored: { x: number; y: number } | null = null;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) restored = JSON.parse(raw);
    } catch {}

    if (restored && Number.isFinite(restored.x) && Number.isFinite(restored.y)) {
      // Clamp to current viewport in case window resized
      const clamped = clampToViewport(restored, panelWidth, PANEL_H_ESTIMATE);
      setPos(clamped);
      setHasUserMoved(true);
    } else {
      const auto = pickAutoPosition(activeStudent.id, isMobile);
      setPos(auto);
      setHasUserMoved(false);
    }
  }, [activeStudent?.id]);

  // If user hasn't moved the panel and they tap a different student,
  // re-pick the best corner so we keep dodging student cards.
  useEffect(() => {
    if (!activeStudent || hasUserMoved) return;
    const auto = pickAutoPosition(activeStudent.id, isMobile);
    if (auto) setPos(auto);
  }, [activeStudent?.id, hasUserMoved, isMobile]);

  // Reposition on viewport resize
  useEffect(() => {
    if (!activeStudent) return;
    const onResize = () => {
      setPos((p) => (p ? clampToViewport(p, panelWidth, PANEL_H_ESTIMATE) : p));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeStudent, panelWidth]);

  // Closing by Escape or the Close button puts keyboard focus back on the child's card, so the next child is one key away.
  const closeAndRestoreFocus = () => {
    const id = activeStudent?.id;
    onClose();
    if (id) {
      window.setTimeout(() => {
        document.querySelector<HTMLElement>(`[data-student-card="${id}"] button`)?.focus();
      }, 0);
    }
  };

  // Close on Escape
  useEffect(() => {
    if (!activeStudent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAndRestoreFocus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStudent, onClose]);

  // Tapping away closes it. A tap on another child's card does not (the panel moves to that child), and neither does a
  // tap inside the panel or in the points popover / dialogs it opens.
  useEffect(() => {
    if (!activeStudent) return;
    const onDown = (ev: PointerEvent) => {
      const t = ev.target as HTMLElement | null;
      if (!t || typeof t.closest !== "function") return;
      if (panelRef.current?.contains(t)) return;
      if (t.closest("[data-student-card]")) return;
      if (t.closest("[data-radix-popper-content-wrapper], [role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']")) return;
      onClose();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [activeStudent, onClose]);

  const startDrag = (clientX: number, clientY: number) => {
    if (!pos) return;
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      origX: pos.x,
      origY: pos.y,
    };

    const handleMove = (mx: number, my: number) => {
      const d = dragRef.current;
      if (!d) return;
      const next = clampToViewport(
        { x: d.origX + (mx - d.startX), y: d.origY + (my - d.startY) },
        panelWidth,
        PANEL_H_ESTIMATE
      );
      setPos(next);
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) handleMove(t.clientX, t.clientY);
    };
    const onEnd = () => {
      if (dragRef.current) {
        // Persist final position so it sticks across opens.
        try {
          // Read current pos via state callback to avoid stale closure
          setPos((p) => {
            if (p) {
              try {
                localStorage.setItem(storageKey, JSON.stringify(p));
              } catch {}
            }
            return p;
          });
        } catch {}
        setHasUserMoved(true);
      }
      dragRef.current = null;
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("mouseup", onEnd);
      window.removeEventListener("touchend", onEnd);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchend", onEnd);
  };

  const resetPosition = () => {
    try { localStorage.removeItem(storageKey); } catch {}
    setHasUserMoved(false);
    if (activeStudent) {
      const auto = pickAutoPosition(activeStudent.id, isMobile);
      if (auto) setPos(auto);
    }
  };

  return (
    <AnimatePresence>
      {activeStudent && pos && (
        <motion.div
          ref={panelRef}
          key="smart-skill-panel"
          initial={level === "off" ? false : { opacity: 0, scale: level === "full" ? 0.92 : 1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={level === "off" ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: level === "full" ? 0.96 : 1, transition: { duration: dur.press, ease } }}
          transition={level === "off" ? { duration: 0 } : { duration: dur.reveal, ease }}
          style={{
            transformOrigin: from,
            position: "fixed",
            left: pos.x,
            top: pos.y,
            width: panelWidth,
            zIndex: 40,
            // Lift above bulk action bar without re-layouting
            ...(bulkActive && isMobile ? { top: pos.y - 60 } : null),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            role="dialog"
            aria-label={`Award points to ${activeStudent.full_name}`}
            className="max-h-[min(280px,calc(100dvh-1.5rem))] overflow-y-auto overscroll-contain rounded-hec-lg border border-hec-line bg-hec-raised text-hec-ink shadow-hec-3"
          >
            {/* Drag handle bar: drag from anywhere in the header */}
            <div
              className="flex items-start gap-3 px-3 sm:px-4 py-2 border-b border-hec-line cursor-grab active:cursor-grabbing select-none touch-none"
              onMouseDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                startDrag(e.clientX, e.clientY);
              }}
              onTouchStart={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                const t = e.touches[0];
                if (t) startDrag(t.clientX, t.clientY);
              }}
              role="toolbar"
              aria-label="Drag to move"
            >
              {/* Visible grip indicator */}
              <div className="mt-4 flex flex-col gap-0.5 shrink-0 text-hec-ink-faint" aria-hidden="true">
                <div className="flex gap-0.5">
                  <span className="h-1 w-1 rounded-full bg-current" />
                  <span className="h-1 w-1 rounded-full bg-current" />
                  <span className="h-1 w-1 rounded-full bg-current" />
                </div>
                <div className="flex gap-0.5">
                  <span className="h-1 w-1 rounded-full bg-current" />
                  <span className="h-1 w-1 rounded-full bg-current" />
                  <span className="h-1 w-1 rounded-full bg-current" />
                </div>
              </div>

              <Avatar className="mt-1 h-9 w-9 shrink-0">
                <AvatarImage src={activeStudent.avatar_url || undefined} />
                <AvatarFallback className="bg-hec-sunken font-semibold text-hec-caption text-hec-ink-soft">
                  {activeStudent.full_name.charAt(0)}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1 min-w-0">
                <p className="whitespace-normal break-words hyphens-none text-balance text-hec-body font-semibold text-hec-ink">{activeStudent.full_name}</p>
                <p
                  className={
                    "text-hec-small tabular-nums " +
                    (activeStudent.todayPoints > 0
                      ? "text-hec-leaf"
                      : activeStudent.todayPoints < 0
                      ? "text-hec-danger"
                      : "text-hec-ink-soft")
                  }
                >
                  {activeStudent.todayPoints > 0 ? "+" : ""}
                  {activeStudent.todayPoints} today
                </p>
              </div>

              {hasUserMoved && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-hec-target shrink-0 text-hec-small text-hec-ink-soft"
                  onClick={resetPosition}
                  title="Reset to auto-position"
                >
                  Auto
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon"
                className="min-h-hec-target min-w-hec-target shrink-0"
                onClick={closeAndRestoreFocus}
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            {/* Body: not draggable, so taps land on the skill buttons. One frame, not two: the menu's own panel frame is
                dropped inside this panel. pb-16 below sm: the last row can scroll up clear of the floating tools button. */}
            <div className="p-3 pb-16 sm:p-4 [&>div]:w-full [&>div]:border-0 [&>div]:bg-transparent [&>div]:p-0 [&>div]:shadow-none">
              <RadialSkillMenu
                onSkillTap={onSkillTap}
                onClose={onClose}
                onReadingTheoryClick={onReadingTheoryClick}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function clampToViewport(
  pos: { x: number; y: number },
  width: number,
  height: number
) {
  if (typeof window === "undefined") return pos;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    x: Math.max(PANEL_MARGIN, Math.min(pos.x, vw - width - PANEL_MARGIN)),
    y: Math.max(PANEL_MARGIN, Math.min(pos.y, vh - height - PANEL_MARGIN)),
  };
}
