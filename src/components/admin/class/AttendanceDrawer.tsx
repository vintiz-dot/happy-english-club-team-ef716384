import { memo, useCallback, useState, useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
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
import { Users, Save, Award, Settings, ArrowLeftRight, FileText, Mic, Camera, ChevronDown, Lock, CircleAlert, CircleCheck, CircleDashed, Hourglass, Search, X, Presentation, WifiOff } from "lucide-react";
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
import { useAttendanceProof } from "@/hooks/useAttendanceProof";
import { ProofLock } from "@/components/attendance/ProofLock";
import { nextStatus, refusedBatchText, refusedStudentIds, statusIsLockedOut } from "@/lib/attendanceProof";
import { EmptyState, ErrorState, SkeletonRows, StatusBadge, TextLink } from "@/components/aurelia";
import { HELD_WORD, LESSON_WORDS, REGISTER_WORDS, SLOW_SENTENCE, changesNotSaved, savedAt } from "@/components/teacher/day/lessonState";
import { discardQuestion, failureLine, firstReadFailedText, keptFromEarlier, readGotNoAnswer, refusedByServer, refusedSentence, rereadFailedNote, saveFailureOf } from "@/lib/copy/teacherDay";
import { SLOW_SAVE_MS, draftCount, dropLegacyDrafts, makeDraft, readDraft, restoreDraft, sessionStore, setOutcome, writeDraft, type Marks } from "@/lib/registerDraft";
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
import { foldForSearch } from "@/lib/teacherPageContext";

// Ivory attendance marks (DESIGN_SYSTEM s.14) are drawn by MarkChip
// (src/components/teacher/day/MarkChip.tsx): icon + word, never colour alone.

/**
 * The tap hint ("Tap Present, Absent or Excused beside each child.") is said on a phone until this device has
 * marked a child once; from the next opening it is left out, so the children start higher (C2 TCH, R5 Major 2).
 * A per-viewer convenience in localStorage: "1" only, never a name. Blocked storage shows the hint every time.
 */
const TAP_HINT_SEEN_KEY = "hec-register-tap-hint:v1";
function readTapHintSeen(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(TAP_HINT_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}
function writeTapHintSeen(): void {
  try {
    window.localStorage.setItem(TAP_HINT_SEEN_KEY, "1");
  } catch {
    /* storage blocked: the hint is shown again next time, nothing else changes */
  }
}

/**
 * A save's failure as an Error that also says whether its words are the function's own (R10 N4): "the server said"
 * only then. The answer is read from a copy, as functionRefusalText reads it; nothing is sent or written.
 */
async function saveError(error: any, text: string): Promise<Error & { fromServer: boolean; refused: boolean }> {
  let body: unknown = null;
  try {
    const ctx = error?.context;
    const src = typeof ctx?.clone === "function" ? ctx.clone() : ctx;
    body = (await src?.json?.()) ?? null;
  } catch {
    body = null;
  }
  const failure = saveFailureOf(text, body, typeof error?.name === "string" ? error.name : null);
  // C10 TCH (R13 N2): whether the answer was the server's decision (a 4xx but 401 / 408 / 429), read from the same
  // Response's status. A refusal is not offered as something Try again will fix.
  return Object.assign(new Error(failure.message), { fromServer: failure.fromServer, refused: refusedByServer(error?.context?.status) });
}

/** Every word of the search in the child's name, accents and đ not needed ("nguyen" finds "Nguyễn"; R5 Minor 4). */
function nameMatchesSearch(name: string, query: string): boolean {
  const words = foldForSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const hay = foldForSearch(name);
  return words.every((w) => hay.includes(w));
}

interface RegisterRowProps {
  student: { id: string; full_name: string; status: string };
  /** The mark on screen now (undefined for a moment, before the register's read has seeded the marks). */
  mark: string | undefined;
  canEdit: boolean;
  /** The row the teacher is on (keyboard focus inside it, or the last one tapped). */
  current: boolean;
  /** A tap on a proof-locked mark was just refused: its reason is shown under the child. */
  refused: boolean;
  /** Why Absent and Excused are not offered (proof the child was in the lesson), or null. */
  proofReason: string | null;
  proofLocked: boolean;
  /** A mark chosen by a tap or a key (the register decides, through setMark and the proof lock). */
  onPick: (student: { id: string; full_name: string }, mark: string) => void;
  onStep: (from: HTMLElement, step: 1 | -1) => void;
  onVisit: (studentId: string) => void;
}

/**
 * One child's row in the register (Ivory). Memoised with stable callbacks (C2 TCH, R5 Minor 6): a tap re-renders
 * the child it changed and the row that stops or starts being current, not all sixteen. Presentational only: it
 * sets no mark itself; `onPick` is the register's, which keeps the proof lock (setMark), unchanged.
 */
const RegisterRow = memo(function RegisterRow({
  student,
  mark,
  canEdit,
  current,
  refused,
  proofReason,
  proofLocked,
  onPick,
  onStep,
  onVisit,
}: RegisterRowProps) {
  const changed = canEdit && mark !== undefined && mark !== student.status;
  const words = student.full_name.trim().split(/\s+/);
  const lastWord = words.pop() ?? "";
  const rest = words.join(" ");
  return (
    <div
      data-student-id={student.id}
      data-current={current ? "" : undefined}
      className={cn(
        // A phone (below sm): ONE compact line per child, the name on the left (wrapping onto a second line only
        // when it is long, never cut) and the three marks on the right, 44 px tall; rows divided by a hairline,
        // no card padding. From sm: the card row it was (name left, marks right), which already fits one line.
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-hec-md px-1 py-1",
        "sm:gap-x-4 sm:border sm:border-hec-line sm:bg-hec-surface sm:px-4 sm:py-2.5",
        // The row the teacher is on is unmistakable without colour: a ring all round and a raised surface.
        "transition-colors duration-hec-hover ease-hec",
        // R6 Minor 3: only a keyboard focus (focus-visible) lights the row, not the first programmatic focus on open.
        "has-[:focus-visible]:bg-hec-raised has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-hec-ring",
        "data-[current]:bg-hec-raised data-[current]:ring-2 data-[current]:ring-inset data-[current]:ring-hec-ring",
      )}
    >
      <span className="flex min-w-0 items-center gap-1">
        <span className="flex min-w-0 flex-col">
          <span className="min-w-0 whitespace-normal break-words hyphens-none text-hec-body font-medium leading-snug text-hec-ink">
            {/* R6 Minor 11: the proof lock sits right after the last word (never its own column), so a short name
                is not broken by it ("Lê Minh / Châu"). */}
            {lastWord ? <>{rest}{rest ? " " : ""}<span className="whitespace-nowrap">{lastWord}{proofReason && <ProofLock reason={proofReason} />}</span></> : student.full_name}
          </span>
          {/* This child's mark on screen is not the stored one yet (changed here, or kept on this device from
              earlier): said in words under the name. "Changed", not "Not saved": that word is kept for a save
              that failed (R5 Minor 5). */}
          {changed && (
            <span className="inline-flex items-center gap-1 text-hec-caption font-medium text-hec-warn">
              <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {REGISTER_WORDS.changed}
            </span>
          )}
        </span>
      </span>
      {/* Present / Absent / Excused side by side, icon and word each; the chosen one raised and outlined. A tap or
          1 / 2 / 3 sets the mark (the register's setMark: same local state, same proof lock); left / right change
          it, up / down move between children. Nothing saves until Save. */}
      <div className="justify-self-end">
        <MarkPicker
          status={mark ?? ""}
          name={student.full_name}
          readOnly={!canEdit}
          isLockedOut={(m) => proofLocked && statusIsLockedOut(m)}
          onPick={(m) => onPick(student, m)}
          onStep={onStep}
          onVisit={() => onVisit(student.id)}
        />
      </div>
      {refused && proofReason && (
        <p className="col-span-2 flex items-start gap-2 pb-1 text-hec-small text-hec-ink">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
          <span className="min-w-0">{`Stays ${mark || "Present"}. ${proofReason}`}</span>
        </p>
      )}
    </div>
  );
});

interface AttendanceDrawerProps {
  session: any;
  onClose: () => void;
  /**
   * Where a save that took every mark is confirmed once the server has said so.
   * "toast" (default): a calm one-line toast with the lesson, for a drawer opened from a calendar or the
   * classroom tools, which have no row to say it. "row": the attendance page, whose row says "Saved at HH:MM".
   */
  confirm?: "toast" | "row";
}

const AttendanceDrawer = ({ session, onClose, confirm = "toast" }: AttendanceDrawerProps) => {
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
  const { role, user } = useAuth();
  // The kept marks belong to the person signed in (QA-ENGINEERING-2): a shared classroom tab never shows them to
  // the next teacher who signs in. Nobody signed in keeps nothing.
  const userId: string | null = user?.id ?? null;
  // Also opened from GlobalCalendar on "/" (teacher home) and from the
  // classroom tools, which are not on a listed route yet: old look there.
  const ivory = useIvory();

  const {
    data: students,
    refetch: refetchStudents,
    isLoading: studentsLoading,
    isError: studentsReadFailed,
    error: studentsError,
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
  // R11 N1. react-query's isError is true after ANY failed read, also a re-read that failed while the rows it read
  // before are still held (on a classroom Wi-Fi with no internet the save and the read after it both fail). Two cases:
  //  - studentsFailed: the read failed and there are no rows at all (a first read): the full-sheet error, nothing to mark;
  //  - rereadFailed: a read failed while the earlier rows are held: the list, the marks, the search and the Save bar stay,
  //    and one note above them says so (the marks are this sheet's state and kept on this device; nothing is lost).
  const studentsFailed = studentsReadFailed && !students;
  const rereadFailed = studentsReadFailed && !!students;
  const readNoAnswer = studentsReadFailed && readGotNoAnswer(studentsError);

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

  // The lesson as a toast names it, "Sunflowers, 11:09 lesson": the start stays with the lesson, since a bare time after
  // "saved" read as the time of the save (R9 N5). A no-break space keeps "lesson" from wrapping alone.
  const toastLesson = (): string => {
    const name = session.class_name || session.classes?.name;
    const at = session.start_time?.slice(0, 5);
    return [name, at ? `${at} lesson` : null].filter(Boolean).join(", ");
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
      // D4: an old billed lesson answers 409 with its reason and next step. Whose words they are goes with them (R10 N4).
      if (error) throw await saveError(error, await functionRefusalText(error, "Failed to save attendance"));
      // The server took these marks: the copy kept on this device goes (C1 TCH-DAY). Only a mark changed while
      // this save was on its way stays kept, as not saved. Storage only; the call above is unchanged.
      writeDraft(sessionStore(), userId, session.id, makeDraft(userId, session.id, attendanceRef.current, entries, Date.now()));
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
      // The day's lists (teacher home, attendance page, classroom tools, a class page's Next lessons: C5 N1) follow the
      // save: the lesson is no longer "Register not marked" there. Cache only, no write.
      queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
      queryClient.invalidateQueries({ queryKey: ["attendance-tool-counts"] });
      // The admin home's Today (C5, R8-ADMIN Minor H6): its "Register not taken" was kept for two minutes after this save.
      queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
      // When some children were kept it says what was saved and who was not changed. A save that took every mark
      // is confirmed only here, after the server answered: by the row's "Saved at" where the page has one
      // (confirm "row"), else by one quiet toast naming the lesson (C4 N3). A sheet closed while the save was on
      // its way always gets the toast: nothing else is left to say it.
      if (kept) toast.warning(kept);
      // A refused Held flip has already said "The register was saved, but…": no second toast beside it (C4 review).
      else if (!heldRefusedRef.current && (confirm === "toast" || !mountedRef.current)) {
        const lesson = toastLesson();
        toast.success(lesson ? `Register saved · ${lesson}` : "Attendance saved");
      }
    },
    onError: (error: any) => {
      const message: string = error?.message || "Failed to save attendance";
      setOutcome(session.id, { kind: "failed", at: Date.now(), message, fromServer: error?.fromServer === true, refused: error?.refused === true, sent: sentRef.current?.entries });
      // While the sheet is open its own footer says it: the "Not saved" badge, the sentence, the alert and Try again.
      // A toast there lay over that footer's Try again and said the failure a second time (R10 N1). Only a sheet
      // closed while the save was on its way gets one, as a save that went through does: nothing else is left to say it.
      if (!mountedRef.current) {
        const lesson = toastLesson();
        toast.error(lesson ? `Register not saved · ${lesson}` : "Attendance not saved", { description: `${message.replace(/[.\s]+$/, "")}.` });
      }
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
      // Today's lists (the lesson may have left this teacher's day), and the admin home's Today, which names the
      // teacher (C5 H6). Cache only.
      queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
      queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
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

  // Save, then close. It throws when the save fails (the sheet then stays open, marks kept). When the sheet was
  // closed by hand while the save was on its way, nothing closes twice.
  const saveAllAttendance = async () => {
    await saveAllMutation.mutateAsync(attendance);
    if (!mountedRef.current) return;
    onClose();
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
  // Stable (it reads only the list's DOM), so a memoised row is not re-rendered for a new function.
  const moveFocus = useCallback((from: HTMLElement, step: 1 | -1) => {
    const chips = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-register-chip]") ?? []);
    const i = chips.indexOf(from);
    const next = chips[i + step];
    if (next) next.focus();
  }, []);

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

  // Accents and đ not needed, every word must match (the grading search's rule, foldForSearch; R5 Minor 4).
  const filteredStudents = students?.filter((s: any) => nameMatchesSearch(s.full_name ?? "", searchQuery));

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

  // ---- The rows' handlers, stable for the memoised rows (C2 TCH, R5 Minor 6). Presentation only. ----
  // A mark chosen on a child's row: the same steps the row ran inline before (the proof lock's refusal shown and
  // said with its reason; setMark, unchanged, decides). The latest render's handler runs through a ref, so the
  // function the rows hold never changes and a tap re-renders only the rows whose props changed.
  const tapHintNoted = useRef(false);
  const pickHandler = (student: { id: string; full_name: string }, mark: string) => {
    if (!canEdit) return;
    // A locked mark: setMark refuses it below, as before; the reason is shown in words under the child.
    const refused = proof.locked(student.id) && statusIsLockedOut(mark);
    if (refused) showRefusal(student.id);
    setMark(student.id, mark, student.full_name);
    // Spoken with its reason (R4 Minor 6): the name, that the mark stays, and why. This later announcement
    // replaces setMark's own through announceTimer; setMark is unchanged.
    if (refused) {
      announce(`${student.full_name} stays ${attendance[student.id] || "Present"}. ${proof.reason(student.id) ?? ""}`.trim());
    }
    // This device has marked a child: from the next opening the phone leaves the tap hint out (no jump now).
    if (!tapHintNoted.current) {
      tapHintNoted.current = true;
      writeTapHintSeen();
    }
  };
  const pickRef = useRef(pickHandler);
  pickRef.current = pickHandler;
  const onRowPick = useCallback((student: { id: string; full_name: string }, mark: string) => pickRef.current(student, mark), []);
  const onRowVisit = useCallback((studentId: string) => setCurrentId(studentId), []);

  // ---- Opening the sheet (C2 TCH, R5 Major 1 and Minor 12) ----
  // The list is ready to mark: the read succeeded and there are children. The search exists only then (it is
  // pointless over "The register could not be loaded").
  const listReady = !studentsLoading && !studentsFailed && !!students && students.length > 0;
  // On a phone the search is a button that opens the field (R5 Major 2); from sm the field is always there.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const toggleSearch = () => {
    if (searchOpen || searchQuery) {
      // Closing clears it, so a hidden search never filters the list.
      setSearchQuery("");
      setSearchOpen(false);
      return;
    }
    setSearchOpen(true);
    // The teacher asked for the field: focus it (here, and only here, may the phone's keyboard come up).
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
  };
  // Read once per opening; a mark made now hides it from the next opening.
  const [tapHintSeen] = useState(readTapHintSeen);
  // The first focus: never the search (Radix would focus the first tabbable that is not a link, the search box, so
  // the advertised 1 / 2 / 3 typed into it and emptied the list, and a phone raised its keyboard). It goes to the
  // first child's chosen mark when the list is there and can be marked, else to the sheet's title.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusOnListPending = useRef(false);
  const failRef = useRef<HTMLDivElement>(null);
  // The Save bar's one button (Save the register / Try again): it takes the focus back after a failed re-read (below).
  const saveRef = useRef<HTMLButtonElement>(null);
  const firstMark = () => listRef.current?.querySelector<HTMLElement>('[data-register-chip][tabindex="0"]') ?? null;
  const onOpenAutoFocus = (e: Event) => {
    e.preventDefault();
    const chip = canEdit ? firstMark() : null;
    if (chip) {
      chip.focus();
      return;
    }
    // R6 Minor 2: a register that could not be read has one action, Try again: it takes the focus, not the title.
    const retry = failRef.current?.querySelector<HTMLElement>("button");
    if (studentsFailed && retry) {
      retry.focus();
      return;
    }
    titleRef.current?.focus();
    // The list (or the right to mark: the role may still be loading) may be on its way: when both are there, the
    // first mark takes the focus from the title.
    focusOnListPending.current = true;
  };
  useEffect(() => {
    if (!focusOnListPending.current || !listReady || !canEdit) return;
    focusOnListPending.current = false;
    // Only when nothing else took the focus meanwhile (the teacher may already be elsewhere in the sheet).
    if (document.activeElement !== titleRef.current) return;
    firstMark()?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listReady, canEdit]);

  // ---- Marks kept on this device (C1 TCH-DAY, R4 Minor 12: Back lost changed marks) ----
  // Seeded from the register's read, and ONLY from a read that succeeded (this runs only with its rows; a
  // failed first read hides the list and Save, and a failed re-read changes no rows, so nothing is re-seeded and the
  // marks on screen stay, R11 N1). Where this register can be changed here, the marks this
  // device kept and did not save (Back, a close, a reload) are put back: only for a child still in the read,
  // whose stored mark has not changed since, and never a mark the proof lock refuses. They show as not saved.
  const [restoredCount, setRestoredCount] = useState(0);
  useEffect(() => {
    if (!students) return;
    const server = serverMarksOf(students as Array<{ id: string; status: string }>);
    const store = sessionStore();
    // Kept marks are read only where they can be marked, for the person signed in.
    const canKeep = canEdit && !!userId;
    const draft = canKeep ? readDraft(store, userId, session.id, Date.now()) : null;
    // "Kept on this device from earlier" is said for what came back the FIRST time the kept marks could be read:
    // on opening, or once the signed-in person and their right to mark have loaded (C2 code review: a late user
    // or role used to restore them silently), never on a later re-read.
    const first = canKeep && !seededOnce.current;
    if (canKeep) seededOnce.current = true;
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
    if (r.dropped.length > 0) writeDraft(store, userId, session.id, makeDraft(userId, session.id, r.marks, server, draft.at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, canEdit, userId]);
  // Drafts of the first version were kept without a user (any teacher signing in on the tab could see them):
  // never read, removed here (storage only).
  useEffect(() => {
    dropLegacyDrafts(sessionStore());
  }, []);

  // Every change the teacher makes is kept on this device until the server takes it (or the marks are the
  // server's again, when the kept copy goes).
  useEffect(() => {
    if (dirty === 0 || !students || !canEdit) return;
    const server = serverMarksOf(students as Array<{ id: string; status: string }>);
    writeDraft(sessionStore(), userId, session.id, makeDraft(userId, session.id, attendanceRef.current, server, Date.now()));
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
    writeDraft(sessionStore(), userId, session.id, null);
    setRestoredCount(0);
    announce("Changes discarded. The marks are the ones the register holds.");
  };
  // R12 N6: "Discard changes" removes the only copy of marks nobody has saved (also the one kept on this device while
  // the connection is down), so it asks first, naming how many go; "Keep my changes" is focused and is what Escape
  // does. After a discard the focus goes to the first child's mark (the link is gone); after Keep, back to the link.
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // The count the question names, kept as it was asked while the dialog closes (the marks are back by then, so the live
  // count reads 0 during the 200 ms close).
  const [discardCount, setDiscardCount] = useState(0);
  const keepChangesRef = useRef<HTMLButtonElement>(null);
  const discardedRef = useRef(false);
  const askDiscard = (count: number) => {
    setDiscardCount(count);
    setConfirmDiscard(true);
  };
  const confirmDiscardNow = () => {
    discardedRef.current = true;
    discardChanges();
    setConfirmDiscard(false);
  };
  // While open, the live count (a re-read can change it); while closing, the count that was asked about.
  const discardWords = discardQuestion(confirmDiscard && unsavedCount > 0 ? unsavedCount : discardCount);
  // R13 N3: the question's open state is cleared whenever it closes, for any reason. It was open only while
  // `confirmDiscard && unsavedCount > 0`, so a re-read that left nothing to discard (after a failed save the register is
  // read again and the server's marks win, restoreDraft; the proof lock can put a kept mark back) hid it with
  // `confirmDiscard` still true, and the next mark the teacher tapped opened "Discard your change?" unasked. Now the
  // dialog follows `confirmDiscard` alone, and this is what closes it then: the flag goes, the focus goes to the first
  // child's mark (the link that opened it is gone, as after a discard: discardedRef) and a screen reader hears why.
  // Nothing is discarded or written here.
  useEffect(() => {
    if (!confirmDiscard || unsavedCount > 0) return;
    discardedRef.current = true;
    setConfirmDiscard(false);
    announce("Nothing is left to discard: the marks are the ones the register holds.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmDiscard, unsavedCount]);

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
  // The Save bar's button, by the label it shows: the note above the list names it by this same label (R11 N1: C7's
  // error named "Save the register" while the button read "Try again").
  const sendLabel = failure ? "Try again" : "Save the register";
  // R13 N2: the server REFUSED the last save (its decision, not a fault: refusedByServer, e.g. "Please ask an
  // administrator…", the proof lock, a lesson cancelled meanwhile). Its own words and next step lead the Save bar: the
  // alert sits above the button, the sentence no longer promises that Try again will send the marks, and while the marks
  // on screen are still the ones it refused, Try again is an outline (sending them again gets the same answer). A mark
  // changed since makes it the filled primary again: that is a new try with other marks. The refused marks go with the
  // outcome (`sent`, memory only), so a register opened again in this tab tells the same. Presentation only; the save, its
  // call and what it sends are unchanged.
  const refusal = failure?.refused === true;
  const sentMarks = failure?.sent ?? null;
  const changedSinceRefusal = refusal && !!sentMarks && Object.keys(attendance).some((id) => attendance[id] !== sentMarks[id]);
  const refusedAsSent = refusal && !changedSinceRefusal;
  // Marks put back from this device as the sheet opened, said in the footer's sentence (R14 N5: inside a refusal's
  // sentence, after any other).
  const keptClause = unsavedCount > 0 && !saving && restoredCount > 0 && !rereadFailed;
  // R12 N4: a register that is held, with nothing changed and nothing failed, has nothing to send: its Save is drawn
  // as an outline (still 44 px, still the same save), so the filled primary means "something to send" only. The badge
  // ("Lesson held") and the sentence say it is done; the sheet's Close is the way out.
  const nothingToSend = registerSaved && unsavedCount === 0 && !failure && !isFutureSession;
  // The label the button rests at: while a save is on its way it reads "Saving…", and the note keeps naming the label it
  // will read again (presentation only; nothing is decided from it).
  const restingSendLabel = useRef(sendLabel);
  if (!saving) restingSendLabel.current = sendLabel;
  // ...and after a refusal the note names no button (R13 N2: Try again is not what the server asked for), kept the same way.
  const restingRefused = useRef(refusal);
  if (!saving) restingRefused.current = refusal;
  // R11 N1: the register's read failed again while its rows are held (the save failed too, or a refresh did). The rows,
  // the marks and the Save bar stay; this is the one sentence above them that says so (no toast, no second copy below).
  const rereadNote = rereadFailed
    ? rereadFailedNote({
        noAnswer: readNoAnswer,
        changed: unsavedCount,
        toSend: unsavedCount > 0 || failure !== null || saving,
        button: restingRefused.current ? null : restingSendLabel.current,
      })
    : null;
  // R12 N5: the footer's alert, the save's own failure. While the note above says the connection is down, a save that got
  // no answer reads "At 08:45 the save did not go through." and leaves the cause to the note: said once, not in amber at
  // the top and again in red at the foot. Any other cause is still said here (failureLine).
  const failureSentence = failure ? failureLine(failure, schoolHm, { connectionSaid: rereadNote !== null && readNoAnswer }) : null;
  // What failed, in words: the ONE place the failure is said while the sheet is open (no toast beside it, R10 N1); "the
  // server said" only for the server's own sentence, else "the save did not go through" (R10 N4). The marks stay on
  // screen (they are no longer put back to the stored ones after a failure). Also shown when the sheet opens again after
  // a save from this device failed, while its marks are still kept here. Placed by the Save bar: under the button for a
  // fault (Try again is the thing to do), above it for a refusal (R13 N2: the server's next step leads), and allowed to
  // balance its lines (`text-pretty`: R13 saw "it." alone on the last line at 375).
  const failureAlert = failure && failureSentence ? (
    <p role="alert" className="flex items-start gap-2 text-pretty text-hec-small font-medium text-hec-danger">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0">{failureSentence}</span>
    </p>
  ) : null;
  // A first read that failed with no rows to show: the full-sheet error. Marks this device kept for the register (a save
  // that did not go through, a close without saving) are said to be kept: they come back on the list once it is read.
  // A read of this device's storage only, for the person signed in, as the restore above reads it.
  const keptWhileUnread = studentsFailed && canEdit && userId ? draftCount(readDraft(sessionStore(), userId, session.id, Date.now())) : 0;
  const firstReadError = studentsFailed
    ? firstReadFailedText({
        noAnswer: readNoAnswer,
        kept: keptWhileUnread,
        failedLine: outcome?.kind === "failed" ? failureLine(outcome, schoolHm) : null,
      })
    : null;

  // Focus after a failed read. A first read that fails after the sheet opened (focus is still on the title) gives it to
  // the error's Try again (R6 Minor 2). A re-read that fails with the rows held keeps the list and the Save bar, so focus
  // stays where the teacher left it; only when it fell to the page or the sheet (the Save button is disabled while it
  // sends) does that button, the one action, take it back (R11 N1).
  useEffect(() => {
    if (!studentsReadFailed || saving) return;
    const active = document.activeElement;
    const lost = !active || active === document.body || active === titleRef.current?.closest('[role="dialog"]');
    if (studentsFailed) {
      if (active === titleRef.current || lost) failRef.current?.querySelector<HTMLElement>("button")?.focus();
    } else if (lost) {
      saveRef.current?.focus();
    }
  }, [studentsReadFailed, studentsFailed, saving]);

  // Save. No Seal (R6-TEACHER Major 1): a register is a repeated task, so its confirmation is the row's "Saved at
  // HH:MM" on the attendance page, or one quiet toast elsewhere, immediate, never a celebration after every lesson.
  const save = async () => {
    try {
      await saveAllAttendance();
    } catch {
      // Said by the Save bar (badge, sentence, the alert, Try again); the sheet stays open. No toast while it is (R10 N1).
      return;
    }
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
    if (discard) writeDraft(sessionStore(), userId, session.id, null);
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
      {/* A phone keeps 16 px at the sides and the top (the sheet's own 24 px from sm), so the register's rows get
          the width (R5 Major 2). The bottom keeps 24 px: the sticky Save bar's -bottom-6 takes it up. */}
      <SheetContent
        className="w-full overflow-y-auto px-4 pt-4 sm:max-w-2xl sm:px-6 sm:pt-6 data-[state=closed]:duration-200 data-[state=open]:duration-200"
        onOpenAutoFocus={onOpenAutoFocus}
      >
        {/* Left-aligned at every width, like the body under it (R4 Minor 10: centred on a phone). */}
        <SheetHeader className="space-y-1 pr-10 text-left sm:space-y-2">
          {/* A register that cannot be changed here is a register to look at, not to mark. The title takes the
              first focus when there is no mark to focus (R5 Major 1); it is not in the tab order. */}
          <SheetTitle
            ref={titleRef}
            tabIndex={-1}
            className="rounded-hec-sm focus:outline-none"
          >
            {canEdit ? "Mark attendance" : "Register"}
          </SheetTitle>
          {/* class · Mon 30 Nov · 10:53, one separator ("·", the app's meta lines') at every width (R12 N3). The date and
              the lesson's time never part (the time tells two lessons of a class apart): when the line must break it
              breaks inside the class name or after it, and the separator stays with the name (a no-break space), so no
              line starts with "·" and the time is never alone. The class name still wraps when long, never cut. */}
          <SheetDescription className="text-hec-small text-hec-ink-soft">
            <span>{`${session.class_name || session.classes?.name || "Session"}\u00A0·`}</span>{" "}
            <span className="whitespace-nowrap" data-register-when="">
              <span className="sm:hidden">{dayjs(session.date).format("ddd D MMM")}</span>
              <span className="hidden sm:inline">{dayjs(session.date).format("dddd D MMMM")}</span>
              {session.start_time ? ` · ${session.start_time.slice(0, 5)}` : ""}
            </span>
          </SheetDescription>
        </SheetHeader>

        {/* The lesson's other places (report, who's speaking, the lesson deck), quiet (Save is the sheet's one
            primary). On a phone: ONE row of compact 44 px buttons with one-word labels ("Report", "Speaking",
            nothing wraps) and the search button beside them (R5 Major 2). From sm: cards with their captions, as many
            across as the sheet holds: at 11.5rem the three fit one row of the 672 px sheet (and from 640 px), so the
            deck no longer sits alone on a second row (R10 N7); the search field sits below. From sm each card's content
            starts at its top, not its middle, so the three titles share one line however many lines their captions take,
            and the icon sits on the title's line (R11 N4). */}
        {((role === "admin" || role === "teacher") || listReady) && (
          <div className="mt-3 flex items-stretch gap-2 sm:mt-4 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))]">
            {/* The lesson report (one page since 25 Nov 2026: /class-report/:id only redirects here): plan, talk
                time, each child, transcript. The ONE link to it in this sheet (the photo part below no longer repeats it). */}
            {(role === "admin" || role === "teacher") && (
              <Button asChild variant="outline" className="h-auto min-h-hec-target min-w-0 flex-auto justify-center gap-1.5 px-2 py-2 sm:w-full sm:flex-1 sm:items-start sm:gap-2 sm:px-3 sm:justify-start sm:whitespace-normal sm:py-3 sm:text-left">
                <Link to={`/teacher/lesson-report/${session.id}`} onClick={leaveTo(`/teacher/lesson-report/${session.id}`)}>
                  <FileText className="h-5 w-5 shrink-0 sm:mt-0.5" aria-hidden />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">
                      <span className="sm:hidden"><span className="sr-only">Lesson </span>Report</span>
                      <span className="hidden sm:inline">Lesson report</span>
                    </span>
                    <span className="hidden text-hec-caption font-normal text-hec-ink-soft sm:block">Plan, talk time, each child, transcript</span>
                  </span>
                </Link>
              </Button>
            )}

            {/* Who's speaking (21 Nov 2026): tap who talks while the lesson is recorded. Today's lessons only. */}
            {(role === "admin" || role === "teacher")
              && session.status !== 'Canceled'
              && session.date === dayjs().tz('Asia/Bangkok').format('YYYY-MM-DD') && (
              <Button asChild variant="outline" className="h-auto min-h-hec-target min-w-0 flex-auto justify-center gap-1.5 px-2 py-2 sm:w-full sm:flex-1 sm:items-start sm:gap-2 sm:px-3 sm:justify-start sm:whitespace-normal sm:py-3 sm:text-left">
                <Link to={`/teacher/speakers/${session.id}`} onClick={leaveTo(`/teacher/speakers/${session.id}`)}>
                  <Mic className="h-5 w-5 shrink-0 sm:mt-0.5" aria-hidden />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">
                      <span className="sm:hidden"><span className="sr-only">Who's </span>Speaking</span>
                      <span className="hidden sm:inline">Who's speaking</span>
                    </span>
                    <span className="hidden text-hec-caption font-normal text-hec-ink-soft sm:block">Tap who talks during the recording</span>
                  </span>
                </Link>
              </Button>
            )}

            {/* Lesson deck (1 Dec 2026): the deck for this class, opened on it with this lesson named in the address.
                Always offered: the panel itself says when a class has no decks. */}
            {(role === "admin" || role === "teacher") && session.status !== 'Canceled' && session.class_id && (
              <Button asChild variant="outline" className="h-auto min-h-hec-target min-w-0 flex-auto justify-center gap-1.5 px-2 py-2 sm:w-full sm:flex-1 sm:items-start sm:gap-2 sm:px-3 sm:justify-start sm:whitespace-normal sm:py-3 sm:text-left">
                <Link
                  to={`/teacher/books?view=decks&class=${encodeURIComponent(session.class_id)}&session=${encodeURIComponent(session.id)}`}
                  onClick={leaveTo(`/teacher/books?view=decks&class=${encodeURIComponent(session.class_id)}&session=${encodeURIComponent(session.id)}`)}
                >
                  <Presentation className="h-5 w-5 shrink-0 sm:mt-0.5" aria-hidden />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">
                      <span className="sm:hidden"><span className="sr-only">Lesson </span>Deck</span>
                      <span className="hidden sm:inline">Lesson deck</span>
                    </span>
                    <span className="hidden text-hec-caption font-normal text-hec-ink-soft sm:block">Present this class's slides</span>
                  </span>
                </Link>
              </Button>
            )}

            {/* Phone only: the search is a button that opens the field (and closes and clears it). */}
            {listReady && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="ml-auto shrink-0 sm:hidden"
                aria-expanded={searchOpen || !!searchQuery}
                aria-controls="register-search"
                aria-label={searchOpen || searchQuery ? "Close the search" : "Search the children"}
                onClick={toggleSearch}
              >
                {searchOpen || searchQuery ? <X className="h-5 w-5" aria-hidden /> : <Search className="h-5 w-5" aria-hidden />}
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

        {/* R11 N1: the register could not be read again, and the rows it read before are still here (on a classroom
            Wi-Fi with no internet the failed save's re-read fails too). The list, the marks, the search and the Save bar
            stay; this one sentence, above them, says so: the connection (when no answer came back), that the marks are
            kept on this device, and which button sends them, by its label. The footer does not say it again; its alert is
            the save's own failure. The polite live region is always there (empty, it takes no space: the sheet is not a
            flex or grid box), so the sentence is announced when it appears; its words do not change while Try again is
            sending (restingSendLabel), so a retry is not announced twice. */}
        <div role="status" data-register-reread-failed={rereadNote ? "" : undefined}>
          {rereadNote && (
            <p className="mt-3 flex items-start gap-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2.5 text-hec-small font-medium text-hec-ink sm:mt-4">
              {readNoAnswer ? (
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden />
              ) : (
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden />
              )}
              <span className="min-w-0">{rereadNote}</span>
            </p>
          )}
        </div>

        <div className="mt-3 space-y-2 sm:mt-6 sm:space-y-4">
          {/* The search: only over a list that loaded and has children (R5 Major 1 / Minor 12). Never the first
              focus (onOpenAutoFocus). On a phone it is opened by the search button above (or stays open while it
              holds a search); from sm it is always there. Accents are not needed (R5 Minor 4). */}
          {listReady && (
            <div id="register-search" className={cn("flex items-center gap-2", !searchOpen && !searchQuery && "hidden sm:flex")}>
              <Users className={ivory ? "h-5 w-5 shrink-0 text-hec-ink-soft" : "h-4 w-4 text-muted-foreground"} aria-hidden={ivory || undefined} />
              <Input
                ref={searchInputRef}
                type="search"
                placeholder="Search students..."
                aria-label={ivory ? "Search students" : undefined}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1"
              />
            </div>
          )}

          {studentsLoading && <SkeletonRows rows={6} label="Loading the register" />}
          {/* Only a read with NO rows at all replaces the list (R11 N1): a re-read that failed while rows are held keeps
              them, with the note above. When this device kept marks for the register (a save that did not go through, a
              close without saving), the error says they are kept and come back once it is read. */}
          {studentsFailed && firstReadError && (
            <div ref={failRef}>
              <ErrorState
                title={firstReadError.title}
                body={firstReadError.body}
                onRetry={() => void refetchStudents()}
                retrying={studentsFetching}
              />
            </div>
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
            // One quiet line: tapping for everyone; the keys only where a fine pointer suggests a keyboard. On a
            // phone it is left out once this device has marked a child (from the next opening, R5 Major 2).
            <p className={cn("text-hec-caption text-hec-ink-soft", tapHintSeen && "hidden sm:block")}>
              {REGISTER_TAP_HINT}
              <span className="hidden [@media(pointer:fine)]:inline"> {REGISTER_KEYS_HINT}</span>
            </p>
          )}

          {/* The rows (R5 Major 2: about 2.5 children per phone screen; the target is 7 or more at 375-390 px).
              Two phone layouts were weighed, both keeping every name whole and every mark 44 px tall:
                A. ONE line per child: the name on the left (wrapping onto a second line only when long) and the
                   three marks on the right as a compact 44 px segmented control (icon over word, about 64 px a
                   mark); rows divided by a hairline, no card padding. About 54 px a child: 10 or more children
                   between the header and the Save bar on a 390 x 844 phone, 9 or more at 375 x 812.
                B. The name on its own line and the marks directly beneath, without the card: about 88 px a child,
                   6 or 7 per screen.
              A is kept: denser, names still whole (they wrap, never cut), targets still 44 px. A stored Late (four
              marks) is a 2 x 2 block on the right of its row. From sm the card rows are as they were. */}
          <div
            ref={listRef}
            className={ivory
              // R7 N10: a list with no rows (a failed read, no children, no match) draws no hairlines of its own.
              ? cn("sm:space-y-2 sm:divide-y-0 sm:border-y-0", !studentsFailed && (filteredStudents?.length ?? 0) > 0 && "divide-y divide-hec-line border-y border-hec-line")
              : "space-y-2"}
          >
            {!studentsFailed && filteredStudents?.map((student: any) => ivory ? (
              <RegisterRow
                key={student.id}
                student={student}
                mark={attendance[student.id]}
                canEdit={canEdit}
                current={currentId === student.id}
                refused={refusedId === student.id}
                proofReason={proof.reason(student.id) ?? null}
                proofLocked={proof.locked(student.id)}
                onPick={onRowPick}
                onStep={moveFocus}
                onVisit={onRowVisit}
              />
            ) : (
              <div
                key={student.id}
                data-student-id={student.id}
                className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
              >
                <span className="font-medium">{student.full_name}</span>
                {proof.reason(student.id) && <span className="self-center"><ProofLock reason={proof.reason(student.id)!} /></span>}
                <Badge
                  className={`cursor-pointer ${attendanceColor(attendance[student.id])} ${!canEdit && "cursor-not-allowed opacity-70"}`}
                  onClick={() => canEdit && toggleAttendance(student.id)}
                >
                  {attendance[student.id]}
                </Badge>
              </div>
            ))}
          </div>

          {/* No Save while the register is loading or its first read failed: there are no marks on screen to save. A re-read
              that failed with the rows held keeps Save (R11 N1): the marks are on screen and Try again sends them. */}
          {canEdit && !studentsLoading && !studentsFailed && (
            <>
            {/* Kept in view at the bottom of the sheet while the list scrolls, so Save is always one thumb away.
                Flush with the sheet's edge (R4 Minor 1): -bottom-6 takes up the sheet's own 24 px padding (kept at
                every width), so no row shows through beneath the bar. It follows the list in the page's flow, so
                scrolled to the end the last child sits above it, never under it. On a phone the bar is compact
                (R4 Major 3, R5 Major 2): badge and tally on one line, the sentence only when there is something to
                say (changes, a failure, a slow save, a lesson not started), Save beneath at 44 px, 16 px under it
                (or the phone's home-bar inset); the sides follow the sheet's 16 px. */}
            <div className="sticky -bottom-6 z-10 -mx-4 space-y-2 border-t border-hec-line bg-hec-raised px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:space-y-3 sm:px-6 sm:pb-8 sm:pt-4">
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
              {/* The honest line. While the note above the list says the register could not be read again (R11 N1), the
                  failure's "Your marks are still here…" and the "kept on this device from earlier" clause are not said
                  a second time here: the note says it once, above. */}
              {/* R14 N5: marks put back from this device as the sheet opened. After a refusal their count is said inside
                  the refusal's sentence, before "why is below" (refusedSentence), so that pointer is the last thing read
                  above the alert; after anything else it follows the sentence (keptFromEarlier), its figure held to its
                  noun by a no-break space. */}
              {!(failure && rereadFailed) && (
              <p
                className={cn(
                  "text-pretty text-hec-caption tabular-nums text-hec-ink-soft sm:text-hec-small",
                  // A phone says the sentence only when the badge alone is not enough (R5 Major 2).
                  !(failure || unsavedCount > 0 || (saving && slow) || isFutureSession) && "hidden sm:block",
                )}
              >
                {saving ? (
                  // Said in the sentence too, so a slow save is never a silent spinner; Save is the only thing waiting.
                  slow ? SLOW_SENTENCE : "Saving the register…"
                ) : failure ? (
                  // R13 N2: after a refusal the server's own words (the alert right under this line) lead; this only says
                  // the marks are kept. After any other failure Try again is the thing to do, said in bold.
                  refusal ? refusedSentence(keptClause ? restoredCount : 0) : <span className="font-medium text-hec-ink">Your marks are still here. Try again sends them again.</span>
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
                {keptClause && !refusal && <span>{` ${keptFromEarlier(restoredCount)}`}</span>}
              </p>
              )}
              {/* R13 N2: a refusal's reason and next step, before the link and the button. */}
              {refusal && failureAlert}
              {/* Marks on screen that are not the stored ones can be put back (nothing is written). Its own line after
                  the sentence has ended (R11 N5): inline, its 44 px box lifted the sentence's second line 33 px under the
                  first and stranded "2 marks" at a line's end. It keeps its 44 px target here. R12 N6: it asks first
                  (discardQuestion: how many marks go, "Keep my changes" focused), it is drawn quieter than a link that
                  leads somewhere (soft ink, underlined: a word, not colour alone), and on a phone 16 px clear of Try again
                  / Save under it (the column's 8 px gap plus 8 px here), so a thumb reaching for the button does not land
                  on it. */}
              {unsavedCount > 0 && !saving && (
                <div className="flex pb-2 sm:pb-0">
                  <TextLink
                    onClick={() => askDiscard(unsavedCount)}
                    className="text-hec-ink-soft underline decoration-hec-line-strong hover:text-hec-ink"
                  >
                    Discard changes
                  </TextLink>
                </div>
              )}
              </div>
              <Button
                ref={saveRef}
                onClick={() => void save()}
                // Also while a save from an earlier opening of this register is still on its way: never two at once.
                disabled={saving}
                // R12 N4: filled only when there is something to send; a held, unchanged register's Save is an outline.
                // R13 N2: so is Try again while the marks on screen are the ones the server refused.
                variant={nothingToSend || refusedAsSent ? "outline" : "default"}
                data-register-send={nothingToSend ? "nothing" : refusedAsSent ? "refused" : "send"}
                className="min-h-hec-target w-full sm:w-auto sm:min-w-[12rem] sm:shrink-0"
              >
                <Save className="h-4 w-4 mr-2" />
                {/* After a failure the one button is the retry: the same Save, sending the marks still on screen. Its label
                    is sendLabel, which the note above the list names it by (R11 N1). */}
                {saving ? "Saving…" : sendLabel}
              </Button>
              </div>
              {/* What failed, in words (failureAlert), under the button for a fault: Try again is the thing to do then.
                  A refusal's is above the button (R13 N2). */}
              {!refusal && failureAlert}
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
              {/* The Save bar's button by the label it shows now ("Try again" after a failed save; R11 N1's rule). */}
              {`${changesNotSaved(unsavedCount)}. If you close, they stay on this device and show as not saved when you open this register again. Nothing is saved until you press ${sendLabel}.`}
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

      {/* R12 N6: "Discard changes" in the Save bar asks once, naming how many marks go. "Keep my changes" is focused and
          is what Escape and the dialog's X do (the focus then returns to the link); discarding puts the stored marks
          back and removes the copy kept on this device (discardChanges, unchanged), and the focus goes back to the first
          child's mark. Nothing here saves or writes to the server. R13 N3: open exactly while `confirmDiscard` is true;
          the effect beside discardWords closes it (and clears the flag) when nothing is left to discard. */}
      <Dialog
        open={confirmDiscard}
        onOpenChange={(open) => { if (!open) setConfirmDiscard(false); }}
      >
        <DialogContent
          data-register-discard-question=""
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            discardedRef.current = false;
            keepChangesRef.current?.focus();
          }}
          onCloseAutoFocus={(e) => {
            if (!discardedRef.current) return;
            discardedRef.current = false;
            e.preventDefault();
            // Back to marking, as when the sheet opens: the first child's mark (never the Save button, which would send the
            // stored marks on the next Enter), else the title.
            (firstMark() ?? titleRef.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{discardWords.title}</DialogTitle>
            <DialogDescription>{discardWords.body}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="destructive-quiet" onClick={confirmDiscardNow}>
              {discardWords.discard}
            </Button>
            <Button ref={keepChangesRef} type="button" onClick={() => setConfirmDiscard(false)}>
              {discardWords.keep}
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
            queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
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
            // A cancelled or moved lesson: today's lists follow, the admin home's Today too (C5 H6; cache only).
            queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
            queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
            onClose();
          }}
        />
      )}
    </Sheet>
  );
};

export default AttendanceDrawer;
