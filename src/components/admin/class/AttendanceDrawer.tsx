import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Users, Save, Award, Settings, ArrowLeftRight, FileText, Mic } from "lucide-react";
import { Link } from "react-router-dom";
import LessonPhotoCapture from "@/components/lessonReports/LessonPhotoCapture";
import { toast } from "sonner";
import { dayjs } from "@/lib/date";
import { useAuth } from "@/hooks/useAuth";
import { ParticipationPoints } from "@/components/admin/ParticipationPoints";
import { SessionActionsModal } from "../SessionActionsModal";
import { useIvory } from "@/hooks/useIvory";
import { cn } from "@/lib/utils";
import { functionRefusalText } from "@/lib/moneyGuard";
import { heldRefusedText, participantsAfter, payOpFromDbError, type PayOp } from "@/lib/lessonPayGuard";
import { PayGuardDialog } from "@/components/admin/session-guard/GuardDialog";
import { showSeal } from "@/components/fx/showSeal";
import { useAttendanceProof } from "@/hooks/useAttendanceProof";
import { ProofLock } from "@/components/attendance/ProofLock";
import { nextStatus, refusedBatchText, refusedStudentIds, statusIsLockedOut } from "@/lib/attendanceProof";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";
import { opensAtLabel, registerWindow } from "@/components/teacher/day/registerWindow";
import { MarkChip, REGISTER_KEYS_HINT, markForKey } from "@/components/teacher/day/MarkChip";

// Ivory attendance marks (DESIGN_SYSTEM s.14) are drawn by MarkChip
// (src/components/teacher/day/MarkChip.tsx): icon + word, never colour alone.

interface AttendanceDrawerProps {
  session: any;
  onClose: () => void;
}

const AttendanceDrawer = ({ session, onClose }: AttendanceDrawerProps) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [attendance, setAttendance] = useState<Record<string, string>>({});
  const [showParticipationPoints, setShowParticipationPoints] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [swappingTeacher, setSwappingTeacher] = useState(false);
  // D4 step 3A: a held lesson's teacher or assistants outside the free week
  // are refused by the database (HC020); the lesson-pay check opens instead.
  const [pay, setPay] = useState<{ op: PayOp; args: Record<string, unknown> } | null>(null);
  const queryClient = useQueryClient();
  const proof = useAttendanceProof(session?.id);
  const { role } = useAuth();
  // Also opened from GlobalCalendar on "/" (teacher home) and from the
  // classroom tools, which are not on a listed route yet: old look there.
  const ivory = useIvory();

  const {
    data: students,
    refetch: refetchStudents,
    isLoading: studentsLoading,
    isError: studentsFailed,
    isFetching: studentsFetching,
  } = useQuery({
    queryKey: ["session-students", session?.id],
    queryFn: async () => {
      if (!session?.class_id) return [];

      // A failed read is an error, never "no children" (and never everyone Present).
      const { data: enrollments, error: enrollmentsError } = await supabase
        .from("enrollments")
        .select(`
          student_id,
          start_date,
          end_date,
          students!inner(id, full_name)
        `)
        .eq("class_id", session.class_id)
        .lte("start_date", session.date) // enrolled on or before session
        .or(`end_date.is.null,end_date.gte.${session.date}`); // still enrolled on session
      if (enrollmentsError) throw enrollmentsError;

      // Filter again to ensure enrollment dates are valid
      const validEnrollments = (enrollments || []).filter((e: any) =>
        e.start_date <= session.date && (!e.end_date || e.end_date >= session.date)
      );

      // ONE read of this lesson's marks for every enrolled child (was one
      // .maybeSingle() read per child). Same session, same column. To keep the
      // rows identical: .maybeSingle() answered null when a child had more
      // than one row, so a child with !== 1 row here falls back the same way.
      const ids = validEnrollments.map((e: any) => e.student_id as string);
      const rowsByStudent = new Map<string, Array<{ status: string | null }>>();
      if (ids.length > 0) {
        const { data: marks, error: marksError } = await supabase
          .from("attendance")
          .select("student_id, status")
          .eq("session_id", session.id)
          .in("student_id", ids);
        if (marksError) throw marksError;
        for (const m of marks || []) {
          const list = rowsByStudent.get(m.student_id) ?? [];
          list.push({ status: m.status });
          rowsByStudent.set(m.student_id, list);
        }
      }

      const studentsWithAttendance = validEnrollments.map((enrollment: any) => {
        const rows = rowsByStudent.get(enrollment.student_id) ?? [];
        const attendanceRecord = rows.length === 1 ? rows[0] : null;
        return {
          id: enrollment.student_id,
          full_name: enrollment.students.full_name,
          status: session.status === 'Canceled' ? 'Excused' : attendanceRecord?.status || "Present",
        };
      });

      return studentsWithAttendance;
    },
    enabled: !!session?.id,
  });

  const { data: teachers } = useQuery({
    queryKey: ["teachers-active-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data || [];
    },
  });

  useEffect(() => {
    if (students) {
      const attendanceMap: Record<string, string> = {};
      students.forEach((student: any) => {
        attendanceMap[student.id] = student.status;
      });
      setAttendance(attendanceMap);
    }
  }, [students]);

  // After a refused or partly kept save: show the marks the register really holds.
  const showSavedMarks = async () => {
    const r = await refetchStudents();
    if (r.data) setAttendance(Object.fromEntries(r.data.map((st: any) => [st.id, st.status])));
  };

  const saveAllMutation = useMutation({
    mutationFn: async (entries: Record<string, string>) => {
      if (session.status === 'Canceled') throw new Error('Cancelled lessons must remain Excused');
      const batch = Object.entries(entries).map(([studentId, status]) => ({
        studentId,
        status,
      }));
      const { data, error } = await supabase.functions.invoke("mark-attendance", {
        body: { sessionId: session.id, batch },
      });
      // D4: an old billed lesson answers 409 with its reason and next step.
      if (error) throw new Error(await functionRefusalText(error, "Failed to save attendance"));
      // D4 step 3A (review N-2): the marks are saved; a refused Held flip is said.
      const notHeld = heldRefusedText(data);
      if (notHeld) toast.warning(notHeld);
      // Children kept because of proof in class: say so; the register reload below shows the saved mark.
      const kept = refusedBatchText(data, (id) => students?.find((s: any) => s.id === id)?.full_name);
      if (kept && refusedStudentIds(data).length) await showSavedMarks();
      return kept && refusedStudentIds(data).length ? kept : null;
    },
    onSuccess: (kept) => {
      queryClient.invalidateQueries({ queryKey: ["attendance-proof", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["session-students", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] });
      // One message: when some children were kept it says what was saved and who was not changed.
      if (kept) toast.warning(kept); else toast.success("Attendance saved");
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to save attendance");
      // Put every control back to the mark the register actually holds.
      void showSavedMarks();
      queryClient.invalidateQueries({ queryKey: ["attendance-proof", session?.id] });
    },
  });

  const swapTeacherMutation = useMutation({
    mutationFn: async (newTeacherId: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("sessions")
        .update({
          teacher_id: newTeacherId,
          updated_at: new Date().toISOString(),
          updated_by: user?.id,
        })
        .eq("id", session.id);
      if (error) throw error;

      await supabase.from("audit_log").insert({
        entity: "sessions",
        action: "swap_teacher",
        entity_id: session.id,
        actor_user_id: user?.id,
        diff: { old_teacher_id: session.teacher_id, new_teacher_id: newTeacherId },
      });
    },
    onSuccess: () => {
      toast.success("Teacher swapped");
      queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["enhanced-class-sessions"] });
      setSwappingTeacher(false);
    },
    onError: (err: any, newTeacherId: string) => {
      if (payOpFromDbError(err) === "reteach") {
        setPay({ op: "reteach", args: { session_id: session.id, teacher_id: newTeacherId } });
        return;
      }
      toast.error(err.message || "Failed to swap teacher");
    },
  });

  const saveAllAttendance = async () => {
    await saveAllMutation.mutateAsync(attendance);
    onClose();
  };

  const toggleAttendance = (studentId: string) => {
    if (session.status === 'Canceled') return;
    setAttendance((prev) => ({
      ...prev,
      [studentId]: nextStatus(prev[studentId] || "Present", proof.locked(studentId)),
    }));
  };

  // Number keys set a mark directly. Same local state as a tap, same lock: a child with
  // proof of being in class cannot be set Absent or Excused. Nothing is saved until Save.
  const setMark = (studentId: string, status: string) => {
    if (session.status === 'Canceled') return;
    if (proof.locked(studentId) && statusIsLockedOut(status)) return;
    setAttendance((prev) => ({ ...prev, [studentId]: status }));
  };

  // Up / down arrows move between the children's marks.
  const listRef = useRef<HTMLDivElement>(null);
  const moveFocus = (from: HTMLElement, step: 1 | -1) => {
    const chips = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-register-chip]") ?? []);
    const i = chips.indexOf(from);
    const next = chips[i + step];
    if (next) next.focus();
  };

  // What is on screen but not yet saved: the honest line above Save.
  const unsavedCount = (students || []).filter(
    (s: any) => attendance[s.id] !== undefined && attendance[s.id] !== s.status,
  ).length;

  const filteredStudents = students?.filter((s: any) =>
    s.full_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const attendanceColor = (status: string) => {
    const colors: Record<string, string> = {
      Present: "border border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf hover:bg-hec-leaf-tint",
      Absent: "border border-hec-danger/30 bg-hec-danger-tint text-hec-danger hover:bg-hec-danger-tint",
      Excused: "border border-hec-warn/30 bg-hec-warn-tint text-hec-warn hover:bg-hec-warn-tint",
    };
    return colors[status] || "bg-hec-sunken text-hec-ink-soft";
  };

  // Check if session can be edited based on time (using Bangkok timezone)
  // Can only mark attendance 5 minutes after session starts and within 24 hours after it ends.
  // The rule lives in registerWindow (unchanged), so the dashboard's button uses the same one.
  const window_ = registerWindow(session);
  const canMarkAttendance = window_.isOpen;

  // Prevent marking future sessions as Held
  const isFutureSession = window_.notYet;
  
  const canEdit = session.status !== 'Canceled' && (role === "admin" || (role === "teacher" && canMarkAttendance));

  const currentTeacherName = session.teachers?.full_name || session.teacher?.full_name || 
    teachers?.find(t => t.id === session.teacher_id)?.full_name || "No teacher";

  // Load session TAs
  const { data: sessionTAs } = useQuery({
    queryKey: ["session-tas", session?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("session_participants")
        .select("id, teaching_assistant_id, attended, teaching_assistants(full_name)")
        .eq("session_id", session.id)
        .eq("participant_type", "teaching_assistant");
      if (error) throw error;
      return data || [];
    },
    enabled: !!session?.id,
  });

  // Was the assistant actually here?
  //
  // The roster row stays either way - removing them from the session
  // instead would erase the fact that they were meant to be here, and
  // re-saving the session's assistants would put them back. Marking the
  // absence is what stops calculate-payroll paying for the lesson, so
  // this is a change to somebody's wages and is audited as one.
  const taPresenceMutation = useMutation({
    mutationFn: async ({ id, attended }: { id: string; attended: boolean }) => {
      const { error } = await supabase
        .from("session_participants")
        .update({ attended })
        .eq("id", id);
      if (error) throw error;
      return attended;
    },
    onSuccess: (attended) => {
      toast.success(attended ? "Marked present — this lesson is paid" : "Marked absent — this lesson is not paid");
      queryClient.invalidateQueries({ queryKey: ["session-tas", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["admin-payroll"] });
      queryClient.invalidateQueries({ queryKey: ["class-finance"] });
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
    },
    onError: (e: any, vars: { id: string; attended: boolean }) => {
      if (payOpFromDbError(e) === "restaff") {
        setPay({ op: "restaff", args: { session_id: session.id,
          participants: participantsAfter((sessionTAs ?? []) as any[], { id: vars.id, attended: vars.attended }) } });
        return;
      }
      toast.error(e instanceof Error ? e.message : e?.message || "Could not change that");
    },
  });

  return (
    <Sheet open={!!session} onOpenChange={onClose}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Mark Attendance</SheetTitle>
          <SheetDescription>
            {session.class_name || session.classes?.name || "Session"} • {dayjs(session.date).format("MMM D, YYYY")} • {session.start_time?.slice(0, 5)}
          </SheetDescription>
        </SheetHeader>

        {/* Schedule -> class report (25 Nov 2026): the lesson's report, plan, talk time, each child and the transcript. */}
        {(role === "admin" || role === "teacher") && (
          <Button asChild variant="outline" className="mt-4 w-full min-h-12 text-base">
            <Link to={`/class-report/${session.id}`}><FileText className="h-5 w-5 mr-2" aria-hidden /> Class report: plan, talk time, each child, transcript</Link>
          </Button>
        )}

        {/* Who's speaking (21 Nov 2026): tap who talks while the lesson is recorded. Today's lessons only. */}
        {session.status !== 'Canceled' && (role === "admin" || role === "teacher")
          && session.date === dayjs().tz('Asia/Bangkok').format('YYYY-MM-DD') && (
          <Button asChild className="mt-4 w-full min-h-12 text-base">
            <Link to={`/teacher/speakers/${session.id}`}><Mic className="h-5 w-5 mr-2" aria-hidden /> Who's speaking (tap during the recording)</Link>
          </Button>
        )}

        {/* Quick Swap Teacher — admin only */}
        {role === "admin" && (
          <div className={ivory ? "mt-4 rounded-hec-md border border-hec-line bg-hec-sunken p-4" : "mt-4 p-3 border rounded-lg bg-muted/30"}>
            <div className={ivory ? "flex items-start justify-between gap-3" : "flex items-center justify-between"}>
              <div className={ivory ? "flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-hec-small" : "flex items-center gap-2 text-sm"}>
                <span className={ivory ? "text-hec-ink-soft" : "text-muted-foreground"}>Teacher:</span>
                <span className={ivory ? "whitespace-normal break-words font-medium text-hec-ink" : "font-medium"}>{currentTeacherName}</span>
              </div>
              {!swappingTeacher && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSwappingTeacher(true)}
                  className={ivory ? "shrink-0 gap-2" : "h-7 text-xs gap-1"}
                >
                  <ArrowLeftRight className={ivory ? "h-4 w-4" : "h-3 w-3"} />
                  Swap
                </Button>
              )}
            </div>
            {swappingTeacher && (
              <div className={ivory ? "mt-2 flex flex-wrap gap-2" : "mt-2 flex gap-2"}>
                <Select
                  value=""
                  onValueChange={(val) => swapTeacherMutation.mutate(val)}
                >
                  <SelectTrigger className={ivory ? "min-w-0 flex-1" : "h-8 text-xs flex-1"}>
                    <SelectValue placeholder="Select new teacher..." />
                  </SelectTrigger>
                  <SelectContent>
                    {teachers?.filter(t => t.id !== session.teacher_id).map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="sm"
                  className={ivory ? undefined : "h-8 text-xs"}
                  onClick={() => setSwappingTeacher(false)}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Who assisted this lesson, and whether they were here.
            Its own panel rather than a few lines inside the Swap Teacher
            box, where it was invisible: this is the only control in the
            app that stops an assistant being paid for a lesson, and
            nobody could find it. */}
        {role === "admin" && sessionTAs && sessionTAs.length > 0 && (
          <div className={ivory ? "mt-4 rounded-hec-md border border-hec-line bg-hec-surface p-4" : "mt-4 rounded-lg border p-3"}>
            <div className="flex items-center gap-2">
              <Users className={ivory ? "h-4 w-4 text-hec-ink-soft" : "h-4 w-4 text-muted-foreground"} />
              <span className={ivory ? "text-hec-small font-medium text-hec-ink" : "text-sm font-medium"}>Teaching assistants</span>
            </div>
            <div className={ivory ? "mt-2 space-y-2" : "mt-2 space-y-1.5"}>
              {sessionTAs.map((p: any) => {
                const here = p.attended !== false;
                return (
                  <div key={p.id ?? p.teaching_assistant_id} className={ivory ? "flex items-start justify-between gap-3" : "flex items-center justify-between gap-2"}>
                    <span className={ivory
                      ? cn("min-w-0 flex-1 whitespace-normal break-words text-hec-small", here ? "text-hec-ink" : "text-hec-ink-soft line-through")
                      : `text-sm ${here ? "" : "text-muted-foreground line-through"}`}>
                      {p.teaching_assistants?.full_name || "Unknown"}
                    </span>
                    <Button
                      variant={here ? "outline" : "secondary"}
                      size="sm"
                      className={ivory ? "shrink-0" : "h-7 px-2 text-xs"}
                      disabled={taPresenceMutation.isPending}
                      onClick={() => taPresenceMutation.mutate({ id: p.id, attended: !here })}
                    >
                      {here ? "Present · mark absent" : "Absent · not paid"}
                    </Button>
                  </div>
                );
              })}
            </div>
            <p className={ivory ? "mt-2 text-hec-caption text-hec-ink-soft" : "mt-2 text-xs text-muted-foreground"}>
              An absent assistant stays on the lesson — the record of who was meant
              to be here survives — but is not paid for it.
            </p>
          </div>
        )}

        {role === "admin" && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowActions(true)}
            className="mt-3 w-full"
          >
            <Settings className="h-4 w-4 mr-2" />
            Session Actions
          </Button>
        )}

        {!canEdit && (
          <div className={ivory ? "my-4 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-small text-hec-ink-soft" : "my-4 p-3 bg-muted rounded-lg text-sm text-muted-foreground"}>
            {session.status === 'Canceled' ? 'Cancelled — all students are Excused. No tuition charge.' : role === "teacher" 
              ? isFutureSession
                ? `The register opens at ${opensAtLabel(window_)}, 5 minutes after the lesson starts, so a lesson is never marked Held before it has begun.`
                : "Editing window closed (24 hours after session end)"
              : "You don't have permission to edit attendance"}
          </div>
        )}
        
        {isFutureSession && role === "admin" && (
          <div className={ivory ? "my-4 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink" : "my-4 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink"}>
            This session hasn't started yet. Marking attendance will NOT set status to "Held" until 5 minutes after start time.
          </div>
        )}

        <div className="space-y-4 mt-6">
          <div className="flex items-center gap-2">
            <Users className={ivory ? "h-5 w-5 shrink-0 text-hec-ink-soft" : "h-4 w-4 text-muted-foreground"} aria-hidden={ivory || undefined} />
            <Input
              placeholder="Search students..."
              aria-label={ivory ? "Search students" : undefined}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1"
            />
          </div>

          {studentsLoading && <SkeletonRows rows={6} label="Loading the register" />}
          {studentsFailed && (
            <ErrorState
              title="The register could not be loaded"
              body="Nothing was changed. Try again before marking."
              onRetry={() => void refetchStudents()}
              retrying={studentsFetching}
            />
          )}
          {!studentsLoading && !studentsFailed && students && students.length === 0 && (
            <EmptyState
              compact
              title="No children enrolled on this date"
              body="Nobody's enrolment in this class covers the lesson's date, so there is nobody to mark."
            />
          )}
          {!studentsLoading && !studentsFailed && students && students.length > 0 && filteredStudents && filteredStudents.length === 0 && (
            <EmptyState compact kind="filtered" title="No child matches that search" />
          )}

          {canEdit && !studentsLoading && !studentsFailed && students && students.length > 0 && (
            <p className="text-hec-caption text-hec-ink-soft">{REGISTER_KEYS_HINT}</p>
          )}

          <div ref={listRef} className="space-y-2">
            {!studentsFailed && filteredStudents?.map((student: any) => (
              <div
                key={student.id}
                className={ivory
                  ? "flex min-h-hec-target items-start justify-between gap-3 rounded-hec-md border border-hec-line bg-hec-surface px-4 py-2"
                  : "flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"}
              >
                <span className={ivory ? "min-w-0 flex-1 self-center whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink" : "font-medium"}>{student.full_name}</span>
                {proof.reason(student.id) && <span className="self-center"><ProofLock reason={proof.reason(student.id)!} /></span>}
                {ivory ? (
                  // Icon + word, no animation: the new mark is there the moment it is tapped.
                  // Tap cycles as before (nextStatus); 1 / 2 / 3 set a mark; arrows move.
                  <MarkChip
                    status={attendance[student.id]}
                    name={student.full_name}
                    readOnly={!canEdit}
                    onClick={() => canEdit && toggleAttendance(student.id)}
                    onKeyDown={(e) => {
                      const mark = markForKey(e.key);
                      if (mark) {
                        e.preventDefault();
                        if (canEdit) setMark(student.id, mark);
                        return;
                      }
                      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                        e.preventDefault();
                        moveFocus(e.currentTarget, e.key === "ArrowDown" ? 1 : -1);
                      }
                    }}
                  />
                ) : (
                  <Badge
                    className={`cursor-pointer ${attendanceColor(attendance[student.id])} ${!canEdit && "cursor-not-allowed opacity-70"}`}
                    onClick={() => canEdit && toggleAttendance(student.id)}
                  >
                    {attendance[student.id]}
                  </Badge>
                )}
              </div>
            ))}
          </div>

          {/* No Save while the register is loading or failed: there are no marks on screen to save. */}
          {canEdit && !studentsLoading && !studentsFailed && (
            <>
              {/* The honest line: what is on screen and not yet saved, what is saving, what failed. */}
              <p role="status" aria-live="polite" className="text-hec-small tabular-nums text-hec-ink-soft">
                {saveAllMutation.isPending
                  ? "Saving the register…"
                  : unsavedCount > 0
                    ? `${unsavedCount} change${unsavedCount === 1 ? "" : "s"} not saved yet.`
                    : "Nothing changed since the register was loaded."}
              </p>
              {saveAllMutation.isError && !saveAllMutation.isPending && (
                <p role="alert" className="text-hec-small font-medium text-hec-danger">
                  Not saved: {(saveAllMutation.error as Error | null)?.message || "Failed to save attendance"}. The marks shown are the ones the register holds.
                </p>
              )}
              <Button
                onClick={async () => {
                  // saveAllAttendance is unchanged: it throws when the save fails or is refused, so the Seal below is
                  // reached only after a save that succeeded (the drawer has closed by then, hence showSeal).
                  try {
                    await saveAllAttendance();
                  } catch {
                    // Said by the mutation's onError (toast) and by the line above; the sheet stays open.
                    return;
                  }
                  showSeal("Register complete");
                }}
                disabled={saveAllMutation.isPending}
                className="w-full"
              >
                <Save className="h-4 w-4 mr-2" />
                {saveAllMutation.isPending ? "Saving…" : "Save All Attendance"}
              </Button>
              
              {/* Was `role === "admin" || role === "teacher" && (...)`: && binds first, so an
                  admin got `true` (renders nothing) and never saw this button. */}
              {(role === "admin" || role === "teacher") && (
                <Button
                  onClick={() => setShowParticipationPoints(true)}
                  variant="outline"
                  className="w-full"
                >
                  <Award className="h-4 w-4 mr-2" />
                  Add Participation Points
                </Button>
              )}
            </>
          )}
        </div>

        {session.status !== 'Canceled' && (role === "admin" || role === "teacher") && (
          <section className="mt-6 space-y-3 border-t pt-4" aria-label="Lesson report">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium flex items-center gap-2"><FileText className="h-4 w-4" /> Lesson report</h3>
              <Button asChild size="sm" variant="outline">
                <Link to={`/teacher/lesson-report/${session.id}`}>Open lesson report</Link>
              </Button>
            </div>
            <LessonPhotoCapture sessionId={session.id} classId={session.class_id} compact />
          </section>
        )}
      </SheetContent>
      
      {showParticipationPoints && (
        <ParticipationPoints
          session={session}
          students={filteredStudents || []}
          onClose={() => setShowParticipationPoints(false)}
        />
      )}
      
      {pay && (
        <PayGuardDialog
          open
          session={session}
          op={pay.op}
          args={pay.args}
          names={Object.fromEntries([
            ...(teachers ?? []).map((t: any) => [t.id, t.full_name]),
            ...((sessionTAs ?? []) as any[]).map((t: any) => [t.teaching_assistant_id, t.teaching_assistants?.full_name ?? "an assistant"]),
          ])}
          onClose={() => setPay(null)}
          onDone={() => {
            setSwappingTeacher(false);
            queryClient.invalidateQueries({ queryKey: ["session-tas", session?.id] });
            queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] });
            queryClient.invalidateQueries({ queryKey: ["enhanced-class-sessions"] });
          }}
        />
      )}

      {showActions && (
        <SessionActionsModal
          session={session}
          onClose={() => setShowActions(false)}
          onSuccess={() => {
            setShowActions(false);
            queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
            onClose();
          }}
        />
      )}
    </Sheet>
  );
};

export default AttendanceDrawer;
