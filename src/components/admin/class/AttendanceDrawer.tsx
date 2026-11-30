import { useState, useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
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
import { Users, Save, Award, Settings, ArrowLeftRight, FileText, Mic, Camera, ChevronDown, Lock, CircleAlert, CircleCheck, CircleDashed, Hourglass } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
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
import { EmptyState, ErrorState, SkeletonRows, StatusBadge, TextLink } from "@/components/aurelia";
import { HELD_WORD, LESSON_WORDS, REGISTER_WORDS, SLOW_SENTENCE, changesNotSaved, savedAt } from "@/components/teacher/day/lessonState";
import { SLOW_SAVE_MS, makeDraft, readDraft, restoreDraft, sessionStore, setOutcome, writeDraft, type Marks } from "@/lib/registerDraft";
import { schoolHm, useRegisterOutcome } from "@/components/teacher/day/RegisterNote";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { opensAtLabel, registerWindow } from "@/components/teacher/day/registerWindow";
import {
  MarkPicker,
  REGISTER_KEYS_HINT,
  REGISTER_TAP_HINT,
} from "@/components/teacher/day/MarkChip";
import { DAY_LESSONS_KEY } from "@/hooks/useTodayLessons";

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

  // The marks the register's read returned, by child: the server's side of every comparison below.
  const serverMarksOf = (list: Array<{ id: string; status: string }>): Marks =>
    Object.fromEntries(list.map((s) => [s.id, s.status]));

  // Read by the save (it runs with the closure of the render that called it) and by the unmount guard.
  const attendanceRef = useRef(attendance);
  attendanceRef.current = attendance;
  const heldRefusedRef = useRef(false);
  // The marks sent by the last save, and the stored marks they were sent over (to tell, after a failure, whether
  // the server took them after all: then the register reads back exactly what was sent).
  const sentRef = useRef<{ entries: Marks; base: Marks } | null>(null);
  // restoredCount is said only for marks put back when the sheet opened, not on a later re-read.
  const seededOnce = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  // A mark changed by the teacher: the kept copy on this device follows (written after the change is on screen).
  const [dirty, setDirty] = useState(0);
  const markDirty = () => setDirty((n) => n + 1);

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
      // The server took these marks: the copy kept on this device goes (C1 TCH-DAY). Only a mark changed while
      // this save was on its way stays kept, as not saved. Storage only; the call above is unchanged.
      writeDraft(sessionStore(), session.id, makeDraft(session.id, attendanceRef.current, entries, Date.now()));
      // D4 step 3A (review N-2): the marks are saved; a refused Held flip is said.
      const notHeld = heldRefusedText(data);
      heldRefusedRef.current = notHeld !== null;
      if (notHeld) toast.warning(notHeld);
      // Children kept because of proof in class: say so; the register reload below shows the saved mark.
      const kept = refusedBatchText(data, (id) => students?.find((s: any) => s.id === id)?.full_name);
      if (kept && refusedStudentIds(data).length) await showSavedMarks();
      return kept && refusedStudentIds(data).length ? kept : null;
    },
    // What the rows on the home and the attendance page say beside this register (memory only, no write).
    onMutate: (entries: Record<string, string>) => {
      sentRef.current = { entries: { ...entries }, base: serverMarksOf((students || []) as Array<{ id: string; status: string }>) };
      setOutcome(session.id, { kind: "saving", since: Date.now() });
    },
    onSuccess: (kept) => {
      // "Saved" only now, after the server answered.
      setOutcome(session.id, { kind: "saved", at: Date.now(), heldRefused: heldRefusedRef.current });
      queryClient.invalidateQueries({ queryKey: ["attendance-proof", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["session-students", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["calendar-sessions"] });
      // The day's lists (teacher home, attendance page, classroom tools) follow the save:
      // the lesson is no longer "Register not marked" there. Cache only, no write.
      queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
      queryClient.invalidateQueries({ queryKey: ["attendance-tool-counts"] });
      // One message: when some children were kept it says what was saved and who was not changed.
      if (kept) toast.warning(kept); else toast.success("Attendance saved");
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to save attendance");
      setOutcome(session.id, { kind: "failed", at: Date.now(), message: error?.message || "Failed to save attendance" });
      // The teacher's marks stay on screen and kept on this device, so Try again sends the same marks (C1 TCH-DAY;
      // they used to be put back to the stored ones). The register is read again so what the server holds is
      // known: if it took the marks after all, or someone saved meanwhile, the server's mark wins (restoreDraft).
      void refetchStudents();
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
      // Today's lists (the lesson may have left this teacher's day). Cache only.
      queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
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

  // Save, then close. Returns false when the sheet was closed by hand while the save was on its way (the row on
  // the page says "Saved at" then): no second close, and no Seal over whatever page is open by then.
  const saveAllAttendance = async () => {
    await saveAllMutation.mutateAsync(attendance);
    if (!mountedRef.current) return false;
    onClose();
    return true;
  };

  // What a screen reader hears after a mark changes: "<child's name>: <state>" and nothing else, in a
  // live region of its own (the status line is no longer one, so its sentence is not re-read per mark).
  // Cleared first, then set, so the same child set to the same mark twice is said again.
  const [announcement, setAnnouncement] = useState("");
  const announceTimer = useRef<number | null>(null);
  const announce = (text: string) => {
    setAnnouncement("");
    if (announceTimer.current !== null) window.clearTimeout(announceTimer.current);
    announceTimer.current = window.setTimeout(() => setAnnouncement(text), 60);
  };
  useEffect(() => () => {
    if (announceTimer.current !== null) window.clearTimeout(announceTimer.current);
  }, []);

  const toggleAttendance = (studentId: string, name?: string) => {
    if (session.status === 'Canceled') return;
    const next = nextStatus(attendance[studentId] || "Present", proof.locked(studentId));
    setAttendance((prev) => ({
      ...prev,
      [studentId]: nextStatus(prev[studentId] || "Present", proof.locked(studentId)),
    }));
    markDirty();
    if (name) announce(`${name}: ${next}`);
  };

  // A mark set directly (a tap on one of the child's marks, or 1 / 2 / 3). Same local state, same lock:
  // a child with proof of being in class cannot be set Absent or Excused (the lock is shown beside the
  // name; the child keeps their mark, which is what is said). Nothing is saved until Save.
  const setMark = (studentId: string, status: string, name?: string) => {
    if (session.status === 'Canceled') return;
    if (proof.locked(studentId) && statusIsLockedOut(status)) {
      if (name) announce(`${name}: ${attendance[studentId] || "Present"}`);
      return;
    }
    setAttendance((prev) => ({ ...prev, [studentId]: status }));
    markDirty();
    if (name) announce(`${name}: ${status}`);
  };

  // Up / down arrows move between the children's marks.
  const listRef = useRef<HTMLDivElement>(null);
  const moveFocus = (from: HTMLElement, step: 1 | -1) => {
    const chips = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-register-chip]") ?? []);
    const i = chips.indexOf(from);
    const next = chips[i + step];
    if (next) next.focus();
  };

  // ---- Presentation only (round 4): none of this sets a mark, saves, or decides what can be chosen. ----
  // The row the teacher is on (the last child whose marks were tapped or focused), drawn unmistakably.
  const [currentId, setCurrentId] = useState<string | null>(null);
  // A tap on a proof-locked mark: setMark refuses it (unchanged) and the lock's reason is shown in words
  // under that child for a few seconds.
  const [refusedId, setRefusedId] = useState<string | null>(null);
  const refusedTimer = useRef<number | null>(null);
  const showRefusal = (studentId: string) => {
    setRefusedId(studentId);
    if (refusedTimer.current !== null) window.clearTimeout(refusedTimer.current);
    refusedTimer.current = window.setTimeout(() => setRefusedId(null), 5000);
  };
  useEffect(() => () => {
    if (refusedTimer.current !== null) window.clearTimeout(refusedTimer.current);
  }, []);

  // What is on screen but not yet saved: the honest line above Save.
  const unsavedCount = (students || []).filter(
    (s: any) => attendance[s.id] !== undefined && attendance[s.id] !== s.status,
  ).length;

  // "SAVED" (lead, round 3): a person saved this register. Decided from the LESSON, never from the
  // rows: a register is saved when the lesson's stored status is 'Held'. Why that is sound:
  //  - mark-attendance (this sheet's Save, and the only path a teacher has) upserts every mark and then
  //    sets the lesson 'Held' where it was 'Scheduled' (supabase/functions/mark-attendance, after the
  //    upsert); for a lesson that has started, nothing reverts it.
  //  - the other writers of 'Held' write marks too (Stars sync, the checked set_marks path), or are an
  //    admin's deliberate "hold" from Session Actions; no teacher action sets 'Held' without saving marks.
  //  - rows are NOT used: new lessons are seeded 'Present' with no marked_by, and pause_enrollment stamps
  //    an admin's marked_by on Excused rows of FUTURE lessons, so a row can look saved when nobody marked.
  // Safe side: when the Held flip is refused (a closed payroll month, an admin's earlier un-hold) or the
  // lesson has not started (an admin saving early; the database keeps a future lesson 'Scheduled'), the
  // register reads "not saved" although the marks are stored: it asks for a Save it does not need, never
  // the reverse.
  const registerSaved = session.status === 'Held';
  const notSavedYet = !!students && students.length > 0 && !registerSaved;

  const filteredStudents = students?.filter((s: any) =>
    s.full_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // The register in words, always beside Save: "14 present, 1 absent, 1 excused" (every child, not only
  // those matching a search). It is counted from the marks Save will send.
  const tally = (() => {
    const counts: Record<string, number> = {};
    for (const s of (students || []) as any[]) {
      const mark = attendance[s.id] ?? s.status;
      counts[mark] = (counts[mark] ?? 0) + 1;
    }
    const order = ["Present", "Late", "Absent", "Excused"];
    const known = order.filter((m) => counts[m]).map((m) => `${counts[m]} ${m.toLowerCase()}`);
    const other = Object.keys(counts)
      .filter((m) => !order.includes(m))
      .map((m) => `${counts[m]} ${m ? m.toLowerCase() : "no mark"}`);
    return [...known, ...other].join(", ");
  })();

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
  // Re-read every 30 seconds while the sheet is open, so a register opened at 17:34 opens at 17:35
  // without closing the sheet (the same clock step as the teacher home). Same rule, same function.
  const [clock, setClock] = useState(() => dayjs());
  useEffect(() => {
    const id = window.setInterval(() => setClock(dayjs()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const window_ = registerWindow(session, clock);
  const canMarkAttendance = window_.isOpen;

  // Prevent marking future sessions as Held
  const isFutureSession = window_.notYet;
  
  const canEdit = session.status !== 'Canceled' && (role === "admin" || (role === "teacher" && canMarkAttendance));

  // ---- Marks kept on this device (C1 TCH-DAY, R4 Minor 12: Back lost changed marks) ----
  // Seeded from the register's read, and ONLY from a read that succeeded (this runs only with its rows; a
  // failed read hides the list and Save, as before). Where this register can be changed here, the marks this
  // device kept and did not save (Back, a close, a reload) are put back: only for a child still in the read,
  // whose stored mark has not changed since, and never a mark the proof lock refuses. They show as not saved.
  const [restoredCount, setRestoredCount] = useState(0);
  useEffect(() => {
    if (!students) return;
    const server = serverMarksOf(students as Array<{ id: string; status: string }>);
    const store = sessionStore();
    const draft = canEdit ? readDraft(store, session.id, Date.now()) : null;
    const first = !seededOnce.current;
    seededOnce.current = true;
    if (!draft) {
      setAttendance(server);
      if (first) setRestoredCount(0);
      return;
    }
    const r = restoreDraft(draft, server, (id, mark) => !(proof.locked(id) && statusIsLockedOut(mark)));
    setAttendance(r.marks);
    // "Kept on this device from earlier" only for what came back when the sheet opened.
    if (first) setRestoredCount(r.restored.length);
    // A kept mark that could not come back is not offered again.
    if (r.dropped.length > 0) writeDraft(store, session.id, makeDraft(session.id, r.marks, server, draft.at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, canEdit]);

  // Every change the teacher makes is kept on this device until the server takes it (or the marks are the
  // server's again, when the kept copy goes).
  useEffect(() => {
    if (dirty === 0 || !students || !canEdit) return;
    const server = serverMarksOf(students as Array<{ id: string; status: string }>);
    writeDraft(sessionStore(), session.id, makeDraft(session.id, attendanceRef.current, server, Date.now()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  // The proof lock, for marks that came back from this device before the proof read answered: a child with
  // proof of being in class is never Absent or Excused by any path, so such a kept mark goes back to the
  // stored one and the reason is shown under the child (the same rule as setMark).
  useEffect(() => {
    if (!students) return;
    const server = serverMarksOf(students as Array<{ id: string; status: string }>);
    const current = attendanceRef.current;
    const refused = Object.keys(current).filter(
      (id) => current[id] !== server[id] && proof.locked(id) && statusIsLockedOut(current[id]),
    );
    if (refused.length === 0) return;
    const next = { ...current };
    for (const id of refused) next[id] = server[id];
    setAttendance(next);
    markDirty();
    showRefusal(refused[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proof.map]);

  // Back to what the register holds: the changes on screen and the kept copy go (nothing is written).
  const discardChanges = () => {
    if (students) setAttendance(serverMarksOf(students as Array<{ id: string; status: string }>));
    writeDraft(sessionStore(), session.id, null);
    setRestoredCount(0);
    announce("Changes discarded. The marks are the ones the register holds.");
  };

  // This tab's last save of this register (also set by a save made before the sheet was last closed).
  const outcome = useRegisterOutcome(session.id);
  const saving = saveAllMutation.isPending || outcome?.kind === "saving";
  // Saving for longer than SLOW_SAVE_MS says so; every control stays usable meanwhile.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!saving) {
      setSlow(false);
      return;
    }
    const since = outcome?.kind === "saving" ? outcome.since : Date.now();
    const t = window.setTimeout(() => setSlow(true), Math.max(0, SLOW_SAVE_MS - (Date.now() - since)));
    return () => window.clearTimeout(t);
  }, [saving, outcome]);
  // After a failure the register is read again: when it now holds exactly what was sent (and that was a change),
  // the server took the marks after all, and "Not saved" would be untrue.
  const tookAfterAll = (() => {
    const sent = sentRef.current;
    if (!sent || !students) return false;
    const server = serverMarksOf(students as Array<{ id: string; status: string }>);
    const ids = Object.keys(sent.entries);
    return ids.some((id) => sent.entries[id] !== sent.base[id]) && ids.every((id) => server[id] === sent.entries[id]);
  })();
  // The last save from this device did not go through, and its marks are still here to send again.
  const failure =
    !saving && outcome?.kind === "failed" && (unsavedCount > 0 || (saveAllMutation.isError && !tookAfterAll)) ? outcome : null;

  // Save, then the Seal. It throws when the save fails or is refused, so the Seal is reached only after a
  // save that succeeded (the sheet has closed by then, hence showSeal), and only if the sheet was still open.
  const saveAndSeal = async () => {
    let closedHere = false;
    try {
      closedHere = await saveAllAttendance();
    } catch {
      // Said by the mutation's onError (toast) and by the status line; the sheet stays open.
      return;
    }
    if (closedHere) showSeal("Register complete");
  };

  // THE CLOSE RULE (lead, round 3). Saving happens ONLY from the sheet's own Save button, pressed on
  // purpose. Closing never saves:
  //  - no marks changed since the load (or the last save): it just closes, even on a register never saved
  //    (the status line, the attendance page and the home already say it is not saved);
  //  - at least one mark changed: it asks once, "Keep editing" (focused; what Escape does), "Close without
  //    saving" (the changes stay kept on this device, C1 TCH-DAY) or "Discard changes". No button there saves.
  // Every way out goes through requestClose or leaveTo: the sheet's X, Escape and the scrim
  // (Sheet onOpenChange), and the links inside the sheet (they would navigate away). A reload or a
  // closed tab gets the browser's own "Leave site?" question while marks are changed.
  const [confirmClose, setConfirmClose] = useState(false);
  // Where a link inside the sheet was going when the question was asked (null: just closing).
  const [pendingNav, setPendingNav] = useState<string | null>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const closeNeedsAsk =
    canEdit && !studentsLoading && !studentsFailed && !saving && unsavedCount > 0;
  const requestClose = () => {
    if (closeNeedsAsk) {
      setPendingNav(null);
      setConfirmClose(true);
    } else onClose();
  };
  // A link inside the sheet: with changed marks, the same question first; then close and go.
  // A modified click (new tab or window) leaves this register open, so it is not asked about.
  const leaveTo = (to: string) => (e: ReactMouseEvent) => {
    if (!closeNeedsAsk) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setPendingNav(to);
    setConfirmClose(true);
  };
  const keepEditing = () => {
    setConfirmClose(false);
    setPendingNav(null);
  };
  // Closing without saving keeps the changes on this device (shown as not saved when the register opens again);
  // discarding puts the stored marks back. Neither saves.
  const closeWithoutSaving = (discard: boolean) => {
    const to = pendingNav;
    if (discard) writeDraft(sessionStore(), session.id, null);
    setConfirmClose(false);
    setPendingNav(null);
    onClose();
    if (to) navigate(to);
  };
  // Reload or tab close with changed marks: the browser asks (it shows its own words).
  useEffect(() => {
    if (!closeNeedsAsk) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [closeNeedsAsk]);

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
    <Sheet open={!!session} onOpenChange={(open) => { if (!open) requestClose(); }}>
      {/* 200 ms in and out (the shared sheet opens in 500 ms; the teacher's budget is 200 ms). tailwind-merge
          lets these replace the sheet's own duration classes for this sheet only. */}
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto data-[state=closed]:duration-200 data-[state=open]:duration-200">
        {/* Left-aligned at every width, like the body under it (R4 Minor 10: centred on a phone). */}
        <SheetHeader className="text-left">
          {/* A register that cannot be changed here is a register to look at, not to mark. */}
          <SheetTitle>{canEdit ? "Mark attendance" : "Register"}</SheetTitle>
          <SheetDescription>
            {session.class_name || session.classes?.name || "Session"} • {dayjs(session.date).format("dddd D MMMM")} • {session.start_time?.slice(0, 5)}
          </SheetDescription>
        </SheetHeader>

        {/* The lesson's two other places, quiet (Save is the sheet's one primary). Short labels with the
            detail as a caption from sm, so nothing is cut at 375 px: side by side at every width, captions hidden on a phone. */}
        {(role === "admin" || role === "teacher") && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {/* The lesson report (one page since 25 Nov 2026: /class-report/:id only redirects here): plan, talk
                time, each child, transcript. The ONE link to it in this sheet (the photo part below no longer repeats it). */}
            <Button asChild variant="outline" className="h-auto min-h-hec-target w-full justify-start whitespace-normal py-3 text-left">
              <Link to={`/teacher/lesson-report/${session.id}`} onClick={leaveTo(`/teacher/lesson-report/${session.id}`)}>
                <FileText className="h-5 w-5 shrink-0" aria-hidden />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">Lesson report</span>
                  <span className="hidden text-hec-caption font-normal text-hec-ink-soft sm:block">Plan, talk time, each child, transcript</span>
                </span>
              </Link>
            </Button>

            {/* Who's speaking (21 Nov 2026): tap who talks while the lesson is recorded. Today's lessons only. */}
            {session.status !== 'Canceled'
              && session.date === dayjs().tz('Asia/Bangkok').format('YYYY-MM-DD') && (
              <Button asChild variant="outline" className="h-auto min-h-hec-target w-full justify-start whitespace-normal py-3 text-left">
                <Link to={`/teacher/speakers/${session.id}`} onClick={leaveTo(`/teacher/speakers/${session.id}`)}>
                  <Mic className="h-5 w-5 shrink-0" aria-hidden />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">Who's speaking</span>
                    <span className="hidden text-hec-caption font-normal text-hec-ink-soft sm:block">Tap who talks during the recording</span>
                  </span>
                </Link>
              </Button>
            )}
          </div>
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

        <div className="mt-4 space-y-3 sm:mt-6 sm:space-y-4">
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
            // One quiet line: tapping for everyone; the keys only where a fine pointer suggests a keyboard.
            <p className="text-hec-caption text-hec-ink-soft">
              {REGISTER_TAP_HINT}
              <span className="hidden [@media(pointer:fine)]:inline"> {REGISTER_KEYS_HINT}</span>
            </p>
          )}

          <div ref={listRef} className="space-y-2">
            {!studentsFailed && filteredStudents?.map((student: any) => (
              <div
                key={student.id}
                data-student-id={student.id}
                data-current={ivory && currentId === student.id ? "" : undefined}
                className={ivory
                  // Large enough for a tablet at arm's length: the name in body size, the three marks 44 px
                  // tall. A phone stacks the name over the marks so neither is squeezed.
                  // (The name keeps a minimum width and the marks wrap beneath it when both do not fit: a stored
                  // Late adds a fourth mark, and the name must never be squeezed into a column of letters.)
                  // The row the teacher is on (keyboard focus inside it, or the last one tapped) is unmistakable
                  // without colour: a thicker ring-coloured edge and a raised surface.
                  // (Round 5: a phone row is 8 px tighter top, bottom and between name and marks, so more children fit.)
                  ? "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-hec-md border border-hec-line bg-hec-surface px-3 py-2 sm:gap-y-3 sm:py-3 transition-colors duration-hec-hover ease-hec focus-within:border-hec-ring focus-within:bg-hec-raised focus-within:ring-1 focus-within:ring-hec-ring data-[current]:border-hec-ring data-[current]:bg-hec-raised data-[current]:ring-1 data-[current]:ring-hec-ring sm:px-4"
                  : "flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"}
              >
                {ivory ? (
                  <>
                    <span className="flex min-w-[9rem] flex-1 items-center gap-2">
                      <span className="flex min-w-0 flex-col">
                        <span className="min-w-0 whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink">{student.full_name}</span>
                        {/* This child's mark on screen is not the stored one yet (changed here, or kept on this device
                            from earlier): said in words, not only by the Save bar's count. */}
                        {canEdit && attendance[student.id] !== undefined && attendance[student.id] !== student.status && (
                          <span className="inline-flex items-center gap-1 text-hec-caption font-medium text-hec-warn">
                            <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            {REGISTER_WORDS.failed}
                          </span>
                        )}
                      </span>
                      {proof.reason(student.id) && <ProofLock reason={proof.reason(student.id)!} />}
                    </span>
                    {/* Present / Absent / Excused side by side, icon and word each; the chosen one raised and
                        outlined. A tap or 1 / 2 / 3 sets the mark (setMark: same local state, same proof lock);
                        left / right change it, up / down move between children. Nothing saves until Save.
                        On the right edge of the row; when it wraps under the name it spans the row. */}
                    <div className="w-full sm:ml-auto sm:w-auto">
                      <MarkPicker
                        status={attendance[student.id]}
                        name={student.full_name}
                        readOnly={!canEdit}
                        isLockedOut={(mark) => proof.locked(student.id) && statusIsLockedOut(mark)}
                        onPick={(mark) => {
                          if (!canEdit) return;
                          // A locked mark: setMark refuses it below, as before; the reason is shown in words here.
                          const refused = proof.locked(student.id) && statusIsLockedOut(mark);
                          if (refused) showRefusal(student.id);
                          setMark(student.id, mark, student.full_name);
                          // Spoken with its reason (R4 Minor 6): the name, that the mark stays, and why. This later
                          // announcement replaces setMark's own through announceTimer; setMark is unchanged.
                          if (refused) {
                            announce(`${student.full_name} stays ${attendance[student.id] || "Present"}. ${proof.reason(student.id) ?? ""}`.trim());
                          }
                        }}
                        onStep={moveFocus}
                        onVisit={() => setCurrentId(student.id)}
                      />
                    </div>
                    {refusedId === student.id && proof.reason(student.id) && (
                      <p className="flex basis-full items-start gap-2 text-hec-small text-hec-ink">
                        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                        <span className="min-w-0">
                          {`Stays ${attendance[student.id] || "Present"}. ${proof.reason(student.id)}`}
                        </span>
                      </p>
                    )}
                  </>
                ) : (
                  <span className="font-medium">{student.full_name}</span>
                )}
                {!ivory && proof.reason(student.id) && <span className="self-center"><ProofLock reason={proof.reason(student.id)!} /></span>}
                {ivory ? null : (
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
            {/* Kept in view at the bottom of the sheet while the list scrolls, so Save is always one thumb away.
                Flush with the sheet's edge (R4 Minor 1): -bottom-6 takes up the sheet's own 24 px padding, pb-8 keeps
                8 px under Save, so no row shows through beneath the bar. On a phone the bar is compact (R4 Major 3,
                round 5): badge and tally on one line, the sentence in caption size, Save beneath at 44 px. */}
            <div className="sticky -bottom-6 z-10 -mx-6 space-y-2 border-t border-hec-line bg-hec-raised px-6 pb-8 pt-3 sm:space-y-3 sm:pt-4">
              {/* Marks changed by a tap or a key: "<name>: <state>", said and nothing else. */}
              <span aria-live="polite" aria-atomic="true" className="sr-only">{announcement}</span>
              {/* Beside Save, always: the register's state as an icon and a word (saved and failed differ in
                  icon and word, not only colour) and the count of each mark in words. Then the honest line. None of it is a live region (it would be re-read with
                  every mark); a failed save is said by the alert below. */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
              <div className="min-w-0 flex-1 space-y-1 sm:space-y-1.5">
              {/* The words are lessonState's (one set for the home, the attendance page and this sheet, C1 TCH-DAY):
                  "Register not marked" / "Lesson held" for the lesson, "N changes not saved" for marks on this
                  device, "Saving" / "Still saving" / "Not saved" for the save itself. */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {saving ? (
                  <StatusBadge tone="neutral" icon={Hourglass}>{slow ? REGISTER_WORDS.slow : REGISTER_WORDS.saving}</StatusBadge>
                ) : failure ? (
                  <StatusBadge tone="danger" icon={CircleAlert}>{REGISTER_WORDS.failed}</StatusBadge>
                ) : isFutureSession ? (
                  <StatusBadge tone="neutral" icon={CircleDashed}>{LESSON_WORDS.upcoming}</StatusBadge>
                ) : unsavedCount > 0 ? (
                  <StatusBadge tone="warn" icon={CircleDashed}>{changesNotSaved(unsavedCount)}</StatusBadge>
                ) : notSavedYet ? (
                  <StatusBadge tone="warn" icon={CircleDashed}>{LESSON_WORDS.unmarked}</StatusBadge>
                ) : registerSaved ? (
                  <StatusBadge tone="success" icon={CircleCheck}>{HELD_WORD}</StatusBadge>
                ) : null}
                {tally && <span className="text-hec-small font-medium tabular-nums text-hec-ink">{tally}</span>}
              </div>
              <p className="text-pretty text-hec-caption tabular-nums text-hec-ink-soft sm:text-hec-small">
                {saving ? (
                  // Said in the sentence too, so a slow save is never a silent spinner; Save is the only thing waiting.
                  slow ? SLOW_SENTENCE : "Saving the register…"
                ) : failure ? (
                  <span className="font-medium text-hec-ink">Your marks are still here, not saved. Try again sends them again.</span>
                ) : isFutureSession ? (
                  // An admin before the lesson starts: the lesson cannot be held yet, so "saved" cannot be told.
                  unsavedCount > 0
                    ? "The lesson has not started, so saving does not mark it held."
                    : "The lesson has not started, so saving records the marks but does not mark it held."
                ) : notSavedYet ? (
                  <span className="font-medium text-hec-ink">
                    {unsavedCount > 0
                      ? "Save records the register and marks the lesson held."
                      : "Save records these marks and marks the lesson held."}
                  </span>
                ) : unsavedCount > 0 ? (
                  <span className="font-medium text-hec-ink">Save the register to record them.</span>
                ) : registerSaved ? (
                  // Held may come from an admin or the Stars sync, not a person's register here: so it says
                  // what is true, the lesson is held, not "saved" by someone (R3 review, Finding 7). A save from
                  // this device that the server answered is named as such.
                  outcome?.kind === "saved"
                    ? `The lesson is held. ${savedAt(schoolHm(outcome.at))} from this device.`
                    : "The lesson is held. Nothing changed since the register was loaded."
                ) : (
                  "No child is enrolled on this date, so there are no marks to record."
                )}
                {/* Marks on screen that are not the stored ones can be put back (nothing is written). */}
                {unsavedCount > 0 && !saving && (
                  <>
                    {" "}
                    {restoredCount > 0 && (
                      <span>{`${restoredCount === 1 ? "One mark was" : `${restoredCount} marks were`} kept on this device from earlier.`} </span>
                    )}
                    <TextLink onClick={discardChanges}>Discard changes</TextLink>
                  </>
                )}
              </p>
              </div>
              <Button
                onClick={() => void saveAndSeal()}
                // Also while a save from an earlier opening of this register is still on its way: never two at once.
                disabled={saving}
                className="min-h-hec-target w-full sm:w-auto sm:min-w-[12rem] sm:shrink-0"
              >
                <Save className="h-4 w-4 mr-2" />
                {/* After a failure the one button is the retry: the same Save, sending the marks still on screen. */}
                {saving ? "Saving…" : failure ? "Try again" : "Save the register"}
              </Button>
              </div>
              {/* What failed, in words (the button above is Try again): the marks stay on screen (they are no longer
                  put back to the stored ones after a failure). Also shown when the sheet opens again after a save
                  from this device failed, while its marks are still kept here. */}
              {failure && (
                <p role="alert" className="flex items-start gap-2 text-hec-small font-medium text-hec-danger">
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0">
                    {`Not saved at ${schoolHm(failure.at)}: ${failure.message.replace(/[.\s]+$/, "")}.`}
                  </span>
                </p>
              )}
            </div>

              {/* Who sees "Add participation points", written out on purpose. It was
                  `role === "admin" || role === "teacher" && (...)`, which parses as
                  `admin || (teacher && button)`: a teacher saw the button, an admin got `true`
                  (renders nothing). Round 1 changed that so admins saw it, which let an admin
                  add points to any past lesson, dated today in UTC by ParticipationPoints.
                  That is an owner's decision (TCH-DAILY status, "Needs the lead"); until it is
                  made, the old visible behaviour stands: teachers only. */}
              {role === "teacher" && (
                <Button
                  onClick={() => setShowParticipationPoints(true)}
                  variant="outline"
                  className="w-full"
                >
                  <Award className="h-4 w-4 mr-2" />
                  Add participation points
                </Button>
              )}
            </>
          )}
        </div>

        {/* Photos for the lesson report, folded away: the register is this sheet's task, and the photo
            tool's own filled "Take photo" (LessonPhotoCapture, not this package's) would otherwise sit
            beside Save as a second filled button. Opened with one tap; nothing it does touches the register. */}
        {session.status !== 'Canceled' && (role === "admin" || role === "teacher") && (
          <details className="group mt-6 border-t border-hec-line pt-2">
            <summary className="flex min-h-hec-target cursor-pointer list-none items-center gap-2 rounded-hec-md text-hec-body font-medium text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring [&::-webkit-details-marker]:hidden">
              <Camera className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
              <span className="flex-1">Photos for the lesson report</span>
              <ChevronDown className="h-5 w-5 shrink-0 text-hec-ink-soft group-open:rotate-180" aria-hidden />
            </summary>
            <div className="pb-2 pt-3">
              <LessonPhotoCapture sessionId={session.id} classId={session.class_id} compact />
            </div>
          </details>
        )}
      </SheetContent>

      {/* Changed marks, and the teacher is leaving: asked once. "Keep editing" is focused and is what
          Escape and the dialog's X do. No button here saves: saving is only the sheet's own Save. */}
      <Dialog open={confirmClose} onOpenChange={(open) => { if (!open) keepEditing(); }}>
        <DialogContent
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            keepEditingRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Your changes are not saved</DialogTitle>
            <DialogDescription>
              {`${changesNotSaved(unsavedCount)}. If you close, they stay on this device and show as not saved when you open this register again. Nothing is saved until you press Save the register.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => closeWithoutSaving(true)}>
              Discard changes
            </Button>
            <Button type="button" variant="outline" onClick={() => closeWithoutSaving(false)}>
              Close without saving
            </Button>
            <Button ref={keepEditingRef} type="button" onClick={keepEditing}>
              Keep editing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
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
            // A cancelled or moved lesson: today's lists follow (cache only).
            queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
            onClose();
          }}
        />
      )}
    </Sheet>
  );
};

export default AttendanceDrawer;
