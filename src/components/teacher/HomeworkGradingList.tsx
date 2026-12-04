/**
 * The Grade tab: homework handed in, and the grading panel.
 *
 * Default view "To grade": work handed in and not graded yet, OLDEST first,
 * fetched with that filter, that order and its own row limit in the query
 * itself (same table, same columns, same RLS-scoped client, same class
 * scoping as the other views). Before 29 Nov 2026 the tab read the newest 100
 * submissions, graded or not, and filtered them in the browser, so old
 * ungraded work could fall out of view entirely.
 *
 * The other views ("Graded", "Not handed in", "Latest 100") read exactly what
 * the tab always read: the newest 100 submissions, filtered in the browser.
 *
 * After a grade is saved (the server answered), the panel stays open and
 * offers the next piece of work waiting, oldest first. Enter in the grade
 * field submits a valid form; Escape closes without saving. The save path is
 * unchanged: the submission row update, then `award_homework_points`.
 *
 * Video homework (round 2, 29 Nov 2026) is never graded in the text panel:
 * the To grade read also selects the homework's `submission_type`; a video row
 * offers "Review the video" (the existing video review for that homework, the
 * child's video first), the panel refuses it, and "Grade the next one" skips
 * it. Its grade is written by `approve_video_feedback`, with the points, error
 * log, skill score and CEFR point, in one transaction.
 *
 * C1 (30 Nov 2026): the list's filters live in the address (view, search,
 * order, page; the class is the page's `?class=`), and so does the piece of
 * work open in the panel (`?submission=`, a history entry of its own). Back,
 * Escape, the panel's close and "Back to grading" all return to the exact
 * filtered list; a reload reopens the same list (and the same open work while
 * it is still waiting). The rules: src/lib/teacherPageContext.ts. Search and
 * order are applied in the browser to the rows already read; every read and
 * every write is the one it was.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { format } from "date-fns";
import { ArrowLeft, CalendarDays, ChevronDown, CircleAlert, Download, MessageSquare, PenLine, SlidersHorizontal, Star, Undo2, Video } from "lucide-react";
import { HomeworkVideosDialog } from "@/components/video-homework/VideoReviewQueue";
import { RichTextView } from "@/components/rich-text";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { HomeworkPdfDownload } from "@/components/homework/HomeworkPdfDownload";
import { HOMEWORK_PAGE_SIZE, PagedListControls } from "@/components/shared/PagedListControls";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { InkCheck } from "@/components/fx/InkCheck";
import { showSeal } from "@/components/fx/showSeal";
import { useMotionLevel } from "@/components/fx/motion";
import { Disclosure } from "@/components/fx/Disclosure";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, FilterBar, SkeletonRows, StatusBadge, Surface, FOCUS, NAME } from "@/components/aurelia";
import { ASSIGNMENT_CLASSES_KEY } from "@/components/assignments/ClassSelector";
import { isVideoWork, useGradingClassIds } from "@/components/teacher/HomeworkGradingClasses";
import {
  defaultSortFor,
  gradingFiltered,
  openSubmissionId,
  pageWindow,
  readGradingFilters,
  SEARCH_MAX,
  sortByHandedIn,
  submissionMatches,
  withGradingFilters,
  withoutSubmission,
  withSubmission,
  type GradingSort,
  type GradingView,
} from "@/lib/teacherPageContext";

interface HomeworkGradingListProps {
  classFilter?: string;
  /** Shown as the way out of a class filter that matched nothing. */
  onShowAllClasses?: () => void;
  /**
   * The page's class picker, drawn in this list's filter bar. `listFailed` is true while this list shows its
   * own failure (both start from the same `teachers` read), so the picker can leave the message to it.
   */
  renderClassControl?: (opts: { listFailed: boolean }) => ReactNode;
  /** The name of the class `classFilter` names, for the phone's folded "Filters" summary (C2 TCH, R5 Major 4). */
  classLabel?: string | null;
}

type View = GradingView;

/** Marks the history entry the list pushed for an open piece of work, so closing the panel steps back to it. */
const PANEL_STATE = { gradingPanel: true } as const;

/** Rows the "To grade" view reads at most; one more is asked for, to know whether more are waiting. */
const WAITING_LIMIT = 500;

const SUBMISSION_SELECT = `
          *,
          students!inner(full_name),
          homeworks!inner(title, class_id, classes!inner(name))
        `;

/**
 * The "To grade" read's select: the same, plus the homework's
 * `submission_type` (one more column on the joined `homeworks`; same table,
 * filters, order and limit). A video homework is never graded through the
 * text panel here: its grade, points, error log, skill score and CEFR point
 * are written together by `approve_video_feedback` in the video review.
 */
const WAITING_SELECT = `
          *,
          students!inner(full_name),
          homeworks!inner(title, class_id, submission_type, classes!inner(name))
        `;

// `isVideoWork` and the class read (`fetchGradingClassIds`, the same reads as before, same cache key) moved to
// HomeworkGradingClasses.tsx in C2 TCH, so the teacher home counts "to grade" over the same classes and the same
// rule as this list (R5 Minor 1, QA-ENGINEERING-2).

const VIEWS: { value: View; label: string }[] = [
  { value: "waiting", label: "To grade" },
  { value: "graded", label: "Graded" },
  { value: "not_submitted", label: "Not handed in" },
  { value: "all", label: "Latest 100" },
];

function handedIn(iso: string | null | undefined): string {
  return iso ? format(new Date(iso), "d MMM yyyy") : "";
}

export function HomeworkGradingList({ classFilter = "all", onShowAllClasses, renderClassControl, classLabel }: HomeworkGradingListProps) {
  // ---------- the list's filters and the open work, in the address ----------
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  // The typed search is NOT in the address (C2 TCH, R5 Minor 8 and QA-ENGINEERING-2): what a teacher types is
  // usually a child's name, and an address lands in the browser's history and, on a reload, in the server's request
  // log. It lives in this list's own state: opening a piece of work and coming Back keeps it (the list stays
  // mounted); a reload or another page starts without it. View, order, page and class stay in the address.
  // An old link's `?q=` is read once as the starting search and then taken out of the address.
  const [q, setQ] = useState(() => readGradingFilters(searchParams).q);
  useEffect(() => {
    if (!searchParams.has("q")) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("q");
        return next;
      },
      { replace: true, state: location.state },
    );
    // Once, on arrival: a later address never carries a search this list wrote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const filters = { ...readGradingFilters(searchParams), q };
  const view: View = filters.view;
  // Filter changes replace the entry (Back leaves the list, as the tabs do); opening work pushes one.
  const setFilters = (change: Parameters<typeof withGradingFilters>[1]) =>
    setSearchParams((prev) => withGradingFilters(prev, change), { replace: true });
  const setView = (next: View) => setFilters({ view: next });
  const urlSubmissionId = openSubmissionId(searchParams);
  // The row last opened in the panel. The panel is open while the address names that same row, so Back (which
  // drops `submission`) closes it, and Forward opens it again. The router applies an address change a moment
  // later (it uses a transition), so a row this list has just opened counts as open until the address names it.
  const [panelRow, setPanelRow] = useState<any>(null);
  const [awaitingUrl, setAwaitingUrl] = useState<string | null>(null);
  const selectedSubmission: any =
    panelRow && (urlSubmissionId === panelRow.id || awaitingUrl === panelRow.id) ? panelRow : null;
  useEffect(() => {
    if (awaitingUrl && urlSubmissionId === awaitingUrl) setAwaitingUrl(null);
  }, [awaitingUrl, urlSubmissionId]);
  // A link naming work that is no longer waiting (graded since, or not this teacher's): said once, not opened.
  const [staleLink, setStaleLink] = useState<false | "gone" | "beyond">(false);
  const [grade, setGrade] = useState("");
  const [feedback, setFeedback] = useState("");
  const [points, setPoints] = useState("");
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [pointsError, setPointsError] = useState<string | null>(null);
  // After a save: what was saved and the next piece of work waiting (null = none left).
  const [saved, setSaved] = useState<{ id: string; name: string; title: string; next: any | null } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // C11 (R14 N7): the grade dialog scrolls (max 85dvh) and its last row ("More actions") was cut at the bottom edge with
  // no cue. While there is more below what shows, a soft fade sits at its bottom edge; at the end it goes, so the last row
  // is seen whole. Measured on scroll and whenever the dialog or its parts change size (the disclosure opening, the
  // saved state). Presentation only.
  const [gradeDialogEl, setGradeDialogEl] = useState<HTMLDivElement | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  useEffect(() => {
    const el = gradeDialogEl;
    if (!el) {
      setMoreBelow(false);
      return;
    }
    const check = () => setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 2);
    check();
    el.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    if (observer) {
      observer.observe(el);
      Array.from(el.children).forEach((child) => observer.observe(child));
    }
    return () => {
      el.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      observer?.disconnect();
    };
  }, [gradeDialogEl, saved, moreOpen, selectedSubmission?.id]);
  const [confirmReverse, setConfirmReverse] = useState(false);
  const [reverseError, setReverseError] = useState<string | null>(null);
  const [reverseDone, setReverseDone] = useState(false);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  // The card graded in this session (effects only: nothing here is read by a save or a query).
  const [justGradedId, setJustGradedId] = useState<string | null>(null);
  // Every submission graded while this page is open: never offered again as "next" while the refetch is on its way.
  const gradedHere = useRef<Set<string>>(new Set());
  // The work open in the panel now (read by the save's onSuccess, which runs with an older render's closure).
  const openId = useRef<string | null>(null);
  openId.current = selectedSubmission?.id ?? null;
  const pendingSeal = useRef<string | null>(null);
  const prevWaiting = useRef<number | null>(null);
  const level = useMotionLevel();

  // The same read and cache key as before, now shared with the teacher home's count (HomeworkGradingClasses.tsx).
  const classIdsQuery = useGradingClassIds();
  const classIds = classIdsQuery.data;

  // "To grade": handed in (submitted_at set) and no grade, oldest first, in the query itself.
  const waitingQuery = useQuery({
    queryKey: ["homework-submissions-waiting", user?.id, (classIds ?? []).join(",")],
    enabled: !!user && classIds !== undefined,
    queryFn: async () => {
      if (!classIds || classIds.length === 0) return [] as any[];
      const { data, error } = await supabase
        .from("homework_submissions")
        .select(WAITING_SELECT)
        .in("homeworks.class_id", classIds)
        .not("submitted_at", "is", null)
        // "not graded" as the list always meant it: no grade, or an empty one (the old client filter was `!grade`)
        .or("grade.is.null,grade.eq.")
        .order("submitted_at", { ascending: true })
        .limit(WAITING_LIMIT + 1);
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  // The other views: the read the tab always made (newest 100, graded or not).
  const latestQuery = useQuery({
    queryKey: ["all-homework-submissions", user?.id, (classIds ?? []).join(",")],
    enabled: !!user && classIds !== undefined && view !== "waiting",
    queryFn: async () => {
      if (!classIds || classIds.length === 0) return [] as any[];
      const { data, error } = await supabase
        .from("homework_submissions")
        .select(SUBMISSION_SELECT)
        .in("homeworks.class_id", classIds)
        .order("submitted_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const inClass = (submission: any) =>
    !classFilter || classFilter === "all" || submission.homeworks?.class_id === classFilter;

  const waitingAll: any[] = (waitingQuery.data ?? []).slice(0, WAITING_LIMIT);
  const moreWaiting = (waitingQuery.data ?? []).length > WAITING_LIMIT;
  const waiting = waitingAll.filter(inClass);
  const videoWaiting = waiting.filter(isVideoWork).length;
  // What "to grade" counts, here and on the teacher home: written work waiting, video left out (it is reviewed
  // in the video review and counted there as videos). The list still SHOWS video rows, with "Review the video".
  const textWaiting = waiting.length - videoWaiting;

  const latest: any[] = latestQuery.data ?? [];
  const latestFiltered = latest.filter((submission: any) => {
    if (!inClass(submission)) return false;
    if (view === "not_submitted") return !submission.submitted_at;
    if (view === "graded") return submission.grade !== null;
    return true;
  });

  // The teacher's search and order, over the rows already read (no new request).
  const inView: any[] = view === "waiting" ? waiting : latestFiltered;
  const searching = filters.q.trim() !== "";
  const shown: any[] = useMemo(
    () => {
      const ordered = sortByHandedIn(inView.filter((s: any) => submissionMatches(s, filters.q)), filters.sort);
      // To grade lists the written work first and the videos after it, under their own heading, so the chip's
      // count is exactly the cards above that heading (R6 Minor 5). The order within each part is the teacher's.
      return view === "waiting" ? [...ordered.filter((s) => !isVideoWork(s)), ...ordered.filter(isVideoWork)] : ordered;
    },
    // inView is rebuilt every render; these are what it is made of.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [waitingQuery.data, latestQuery.data, classFilter, view, filters.q, filters.sort],
  );
  // "Grade the next one" follows the list as the teacher sees it: this search and this order. Read by the save's
  // onSuccess, which runs with the closure of the render that called mutate.
  const nextCandidates: any[] = view === "waiting" ? shown : waiting;
  const videosListed = view === "waiting" ? shown.filter(isVideoWork).length : 0;
  const waitingRef = useRef<any[]>(nextCandidates);
  waitingRef.current = nextCandidates;
  const windowed = pageWindow(shown.length, filters.page, HOMEWORK_PAGE_SIZE);
  const paged = {
    page: windowed.page,
    totalPages: windowed.totalPages,
    total: shown.length,
    rangeLabel: windowed.rangeLabel,
    slice: shown.slice(windowed.start, windowed.end),
    setPage: (page: number) => setFilters({ page }),
  };

  // What kind of work a row is. Only the To grade read carries the homework's
  // submission_type, so a row in the other views is looked up there; a row the
  // To grade read does not hold is "unknown" and is never opened in the text
  // panel from those views (it is graded from To grade, or reviewed as a video).
  const waitingById = new Map<string, any>();
  for (const s of waitingQuery.data ?? []) waitingById.set(s.id, s);
  const kindOf = (submission: any): "video" | "text" | "unknown" => {
    const known = submission?.homeworks?.submission_type !== undefined ? submission : waitingById.get(submission?.id);
    if (!known) return "unknown";
    return isVideoWork(known) ? "video" : "text";
  };

  // The existing video review for one homework (the same dialog as the
  // assignment's "Review videos"); the child's own video is marked in it.
  // The child is found there by `student_id` (the submission row carries it), never by name (R2 N13).
  const [videoReview, setVideoReview] = useState<{ homeworkId: string; studentId: string | null; studentName: string } | null>(null);
  const openVideoReview = (submission: any) => {
    const homeworkId = submission?.homework_id ?? null;
    if (!homeworkId) return;
    setVideoReview({
      homeworkId,
      studentId: typeof submission?.student_id === "string" ? submission.student_id : null,
      studentName: submission?.students?.full_name ?? "",
    });
  };

  const resetForm = () => {
    setGrade("");
    setFeedback("");
    setPoints("");
    setGradeError(null);
    setPointsError(null);
    setMoreOpen(false);
    setReverseError(null);
    setReverseDone(false);
  };

  /**
   * Open a piece of work in the panel. From the list it is a new history entry (Back closes the panel and the
   * list is as it was); "Grade the next one" replaces it, so Back still goes to the list, not to the work
   * just graded.
   */
  const openSubmission = (submission: any, how: "push" | "replace" = "push") => {
    // The text panel refuses video work (R2 ruling M1) and work whose kind it cannot tell.
    if (kindOf(submission) === "video") {
      closePanel();
      openVideoReview(submission);
      return;
    }
    if (kindOf(submission) !== "text") return;
    resetForm();
    setSaved(null);
    setStaleLink(false);
    // Keep the To grade row (it carries submission_type), so the panel's own check stays true while it is open.
    const row = waitingById.get(submission.id) ?? submission;
    setPanelRow(row);
    setAwaitingUrl(row.id);
    openId.current = row.id;
    if (how === "replace") {
      setSearchParams((prev) => withSubmission(prev, row.id), { replace: true, state: location.state });
    } else {
      setSearchParams((prev) => withSubmission(prev, row.id), { state: PANEL_STATE });
    }
  };

  // The work being closed while the step back is on its way (the address still names it for a moment), so the
  // link effect below does not open it again.
  const closingId = useRef<string | null>(null);

  /** Back to grading: the exact filtered list. A step back when the list pushed the entry, else the same list. */
  const closePanel = () => {
    openId.current = null;
    setSaved(null);
    setConfirmReverse(false);
    setPanelRow(null);
    setAwaitingUrl(null);
    if (!urlSubmissionId) return;
    closingId.current = urlSubmissionId;
    if ((location.state as { gradingPanel?: boolean } | null)?.gradingPanel) navigate(-1);
    else setSearchParams((prev) => withoutSubmission(prev), { replace: true });
  };

  // A link (or a reload) naming a piece of work: open it once the waiting work is read, if it is still waiting
  // and written work; a video goes to the video review; anything else is said, not opened.
  useEffect(() => {
    if (!urlSubmissionId) {
      closingId.current = null;
      return;
    }
    // While this list's own opening is on its way to the address, the address still names the work before it.
    if (awaitingUrl) return;
    if (panelRow?.id === urlSubmissionId || closingId.current === urlSubmissionId) return;
    if (!waitingQuery.isSuccess) return;
    const row = (waitingQuery.data ?? []).find((s: any) => s.id === urlSubmissionId);
    if (row && !isVideoWork(row)) {
      resetForm();
      setSaved(null);
      setStaleLink(false);
      setPanelRow(row);
      return;
    }
    if (row) openVideoReview(row);
    // With more than 500 waiting, only the oldest 500 were read: the work may be waiting among the rest.
    else setStaleLink((waitingQuery.data ?? []).length > WAITING_LIMIT ? "beyond" : "gone");
    setSearchParams((prev) => withoutSubmission(prev), { replace: true });
    // Only the address and the read decide this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSubmissionId, waitingQuery.isSuccess, waitingQuery.data, awaitingUrl]);

  // Back (or anything that drops `submission`) closed the panel: a confirm opened from it closes with it, and the
  // panel forgets what was typed and saved, so Forward opens it again only through the link check above (fresh,
  // and only while the work is still waiting).
  useEffect(() => {
    if (selectedSubmission) return;
    setConfirmReverse(false);
    if (panelRow) {
      setPanelRow(null);
      setSaved(null);
      resetForm();
    }
    // Only the panel's closing decides this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubmission]);

  const invalidateLists = () => {
    queryClient.invalidateQueries({ queryKey: ["all-homework-submissions"] });
    queryClient.invalidateQueries({ queryKey: ["homework-submissions-waiting"] });
    // The teacher home's "homework to grade" count.
    queryClient.invalidateQueries({ queryKey: ["teacher-pending-grading"] });
  };

  const gradeMutation = useMutation({
    mutationFn: async ({ submissionId, grade, feedback, points }: any) => {
      const { data: submission, error: fetchError } = await supabase
        .from("homework_submissions")
        .select("student_id, homework_id")
        .eq("id", submissionId)
        .single();

      if (fetchError) throw fetchError;

      const { error } = await supabase
        .from("homework_submissions")
        .update({
          grade,
          teacher_feedback: feedback,
          status: "graded",
          graded_at: new Date().toISOString(),
        })
        .eq("id", submissionId);

      if (error) throw error;

      // One award per child per homework, through the one function that
      // knows that (20261023090000). This used to be a blind insert, here
      // and in two other components, so correcting a grade from 6 to 8
      // left the child holding both.
      if (points !== undefined && points !== null) {
        const { error: pointsError } = await supabase.rpc("award_homework_points", {
          p_student: submission.student_id,
          p_homework: submission.homework_id,
          p_points: parseInt(points),
          p_grade: grade,
        });

        if (pointsError) throw pointsError;
      }
    },
    onSuccess: (_data, variables: any) => {
      invalidateLists();
      queryClient.invalidateQueries({ queryKey: ["class-board"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-leader"] });
      toast.success("Grade saved");
      gradedHere.current.add(variables.submissionId);
      // effects only: remember which card was graded, for its tick and the last-one Seal
      setJustGradedId(variables.submissionId);
      pendingSeal.current = variables.submissionId;
      // The panel was closed while the save ran: nothing more to show.
      if (openId.current !== variables.submissionId) return;
      // Video work is never "next": it is reviewed in the video review, not graded in this panel.
      const next =
        waitingRef.current.find(
          (s: any) => s.id !== variables.submissionId && !gradedHere.current.has(s.id) && !isVideoWork(s),
        ) ?? null;
      setSaved({
        id: variables.submissionId,
        name: variables.studentName ?? "",
        title: variables.homeworkTitle ?? "",
        next,
      });
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || "The grade was not saved");
    },
  });

  // Whether the open submission HAS an unreversed early bonus, and whether points were ever linked to it
  // (R3 N3). A read added for the wording and for offering the action at all: the same table, filters and
  // caller as the reversal's own read below, which stays the authority. While this read is loading or has
  // failed, the reversal is not offered.
  const bonusHomeworkId: string | undefined = selectedSubmission?.homework_id ?? undefined;
  const bonusStudentId: string | undefined = selectedSubmission?.student_id ?? undefined;
  const earlyBonusQuery = useQuery({
    queryKey: ["grading-early-bonus", bonusHomeworkId, bonusStudentId],
    enabled: !!user && !!bonusHomeworkId && !!bonusStudentId && kindOf(selectedSubmission) === "text",
    queryFn: async (): Promise<{ id: string; point_transaction_id: string | null } | null> => {
      const { data, error } = await supabase
        .from("early_submission_rewards")
        .select("id, point_transaction_id")
        .eq("homework_id", bonusHomeworkId!)
        .eq("student_id", bonusStudentId!)
        .is("reversed_at", null)
        .maybeSingle();
      if (error) throw error;
      return (data as any) ?? null;
    },
  });
  const earlyBonus = earlyBonusQuery.data;

  // Reverse the early-submission bonus. The same three steps as before; each
  // write's error is now read and reported in words instead of ignored.
  const reverseEarlyBonusMutation = useMutation({
    mutationFn: async ({ homeworkId, studentId }: { homeworkId: string; studentId: string }) => {
      // Get the early submission reward
      const { data: reward, error: rewardError } = await supabase
        .from("early_submission_rewards")
        .select("*, homeworks(class_id, due_date, title)")
        .eq("homework_id", homeworkId)
        .eq("student_id", studentId)
        .is("reversed_at", null)
        .maybeSingle();

      if (rewardError) throw new Error(`The early bonus could not be read (${rewardError.message}). Nothing was changed.`);
      if (!reward) throw new Error("There is no early bonus to reverse for this homework. Nothing was changed.");

      // Mark as reversed
      const { error: markError } = await supabase
        .from("early_submission_rewards")
        .update({
          reversed_at: new Date().toISOString(),
          reversed_by: user?.id
        })
        .eq("id", reward.id);

      if (markError) throw new Error(`The bonus could not be marked as reversed (${markError.message}). Nothing was changed.`);

      // Take the 5 points off only if they were ever given. The child's hand-in writes the reward row and then
      // tries to add the points; a student's login may not write a points row, so in practice the reward row has
      // no point transaction (live, 30 Nov 2026: 12 of 12). Taking 5 off then would remove points never added.
      if (!reward.point_transaction_id) return { pointsTaken: false };

      // Add negative point transaction to cancel the bonus
      const effectiveDate = reward.homeworks?.due_date || dayjs().format("YYYY-MM-DD");
      const month = effectiveDate.slice(0, 7);

      const { error: pointsError } = await supabase
        .from("point_transactions")
        .insert({
          student_id: studentId,
          class_id: reward.homeworks?.class_id,
          homework_id: homeworkId,
          homework_title: reward.homeworks?.title,
          points: -5,
          type: "early_submission",
          // `notes`, not `reason` - point_transactions has no reason column,
          // so this insert was rejected every time it ran.
          notes: "Early submission bonus reversed (empty submission)",
          date: effectiveDate,
          month
        });

      if (pointsError) {
        throw new Error(
          `The bonus was marked as reversed, but the 5 points were not taken off (${pointsError.message}). Ask an admin to check this child's points.`,
        );
      }
      return { pointsTaken: true };
    },
    onSuccess: (result) => {
      setReverseError(null);
      setReverseDone(true);
      toast.success(
        result?.pointsTaken
          ? "Early bonus reversed: 5 points taken off"
          : "Early bonus marked as reversed. No points were taken off: the bonus points had never been added.",
      );
      invalidateLists();
      queryClient.invalidateQueries({ queryKey: ["class-board"] });
      // Cache only: the panel's own reward read, so the action is no longer offered.
      queryClient.invalidateQueries({ queryKey: ["grading-early-bonus"] });
    },
    onError: (error: any) => {
      const message = error?.message || "The early bonus was not reversed.";
      setReverseError(message);
      toast.error(message);
    }
  });

  const downloadFile = async (storageKey: string, fileName: string) => {
    try {
      const data = await files.download("homework", storageKey);

      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast.error("The attachment could not be downloaded");
    }
  };

  // "All graded": the waiting list went from at least one to none after a grade saved here.
  const waitingCount = waitingAll.length;
  useEffect(() => {
    if (!waitingQuery.isSuccess) return;
    const before = prevWaiting.current;
    prevWaiting.current = waitingCount;
    const id = pendingSeal.current;
    if (!id) return;
    // wait for the refetch that no longer holds the work this session just graded
    if ((waitingQuery.data ?? []).some((s: any) => s.id === id)) return;
    pendingSeal.current = null;
    if (before !== null && before >= 1 && waitingCount === 0) showSeal("All graded");
  }, [waitingQuery.data, waitingQuery.isSuccess, waitingCount]);

  // forget the just-graded card a moment after the list no longer shows it as waiting
  useEffect(() => {
    if (!justGradedId) return;
    if ((waitingQuery.data ?? []).some((s: any) => s.id === justGradedId)) return;
    const t = window.setTimeout(() => setJustGradedId(null), 1200);
    return () => window.clearTimeout(t);
  }, [justGradedId, waitingQuery.data, latestQuery.data]);

  const submitGrade = () => {
    if (!selectedSubmission || gradeMutation.isPending) return;
    // Never a grade for video work from here (R2 ruling M1).
    if (kindOf(selectedSubmission) !== "text") return;
    if (!grade) {
      setGradeError("Enter a grade first.");
      return;
    }
    const pointsValue = points ? parseInt(points) : undefined;
    if (pointsValue !== undefined && (pointsValue < 0 || pointsValue > 100)) {
      setPointsError("Points must be between 0 and 100.");
      return;
    }
    setGradeError(null);
    setPointsError(null);
    gradeMutation.mutate({
      submissionId: selectedSubmission.id,
      grade,
      feedback,
      points: pointsValue,
      // for the "saved" line only; not sent anywhere
      studentName: selectedSubmission.students?.full_name,
      homeworkTitle: selectedSubmission.homeworks?.title,
    });
  };

  // ---------- states ----------
  const activeQuery = view === "waiting" ? waitingQuery : latestQuery;
  const loading = classIdsQuery.isPending || (classIds !== undefined && activeQuery.isPending);
  const failed = classIdsQuery.isError || activeQuery.isError;
  const retry = () => {
    if (classIdsQuery.isError) {
      void classIdsQuery.refetch();
      // The class picker above starts from the same `teachers` read and left its message to this one: one Try
      // again for one failure (R2 N4). Cache only: the picker's own query runs again.
      void queryClient.invalidateQueries({ queryKey: ASSIGNMENT_CLASSES_KEY });
    } else void activeQuery.refetch();
  };
  const retrying = classIdsQuery.isFetching || activeQuery.isFetching;
  const classFiltered = !!classFilter && classFilter !== "all";
  const orderWords = filters.sort === "oldest" ? "oldest first" : "newest first";
  const listFiltered = gradingFiltered(filters) || classFiltered;
  // Search, order and class back to the defaults, in one change of the address (the view stays).
  const resetFilters = () => {
    setQ("");
    setSearchParams(
      (prev) => {
        const next = withGradingFilters(prev, { q: "", sort: defaultSortFor(view) });
        next.delete("class");
        next.delete("session");
        next.delete("lesson");
        return next;
      },
      { replace: true },
    );
  };
  // The search is this list's own state (never the address); a new search starts on page 1.
  const changeSearch = (next: string) => {
    setQ(next.slice(0, SEARCH_MAX));
    if (searchParams.has("page")) setFilters({ page: 1 });
  };
  const clearSearch = () => changeSearch("");

  // ---------- a phone folds the class and the order behind one button (C2 TCH, R5 Major 4) ----------
  // Below sm only Search stays out; "Filters (N on)" names what is chosen ("Every class · oldest first") and opens
  // the two pickers. From sm both pickers are always there, as before. No animation: it opens at once.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersOn = (classFiltered ? 1 : 0) + (filters.sort !== defaultSortFor(view) ? 1 : 0);
  const classWords = classFiltered
    ? classLabel ||
      (waitingAll.find((s: any) => s.homeworks?.class_id === classFilter)?.homeworks?.classes?.name as string | undefined) ||
      "One class"
    : "Every class";
  const filtersSummary = `${classWords} · ${orderWords}`;

  const filterBar = (
    <FilterBar
      query={q}
      onQueryChange={changeSearch}
      searchLabel="Search"
      placeholder="Child, homework or class"
      // The waiting summary above says the count; the bar speaks only for a search.
      resultCount={!loading && !failed && searching ? shown.length : undefined}
      formatResultCount={(n) =>
        `${n.toLocaleString("en-US")} of ${inView.length.toLocaleString("en-US")} ${n === 1 ? "matches" : "match"} the search`
      }
      onReset={listFiltered ? resetFilters : undefined}
      resetLabel="Reset filters"
    >
      {/* Phone only: one button for the class and the order, its summary in words. */}
      <button
        type="button"
        aria-expanded={filtersOpen}
        aria-controls="grading-filters"
        onClick={() => setFiltersOpen((open) => !open)}
        className={cn(
          "inline-flex min-h-hec-target w-full items-center justify-between gap-3 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-2 text-left text-hec-small text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken sm:hidden",
          FOCUS,
        )}
      >
        <span className="flex min-w-0 items-start gap-2">
          <SlidersHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
          <span className="min-w-0">
            <span className="font-semibold">{filtersOn > 0 ? `Filters (${filtersOn} on)` : "Filters"}</span>
            <span className={cn(NAME, "block text-hec-caption text-hec-ink-soft")}>{filtersSummary}</span>
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-hec-ink-soft", filtersOpen && "rotate-180")} aria-hidden="true" />
      </button>
      {/* On a phone the pickers are shown only while the button above is open (`contents`: the bar's own column).
          C11 (R14 N7): from sm the class and the order share one row of their own (class, then a 10rem order), 27rem
          wide: beside Search where the row has room (1280: one row, as before), under it where it has not. At 768 with
          the sidebar the bar is 448 px wide, and Search, the class (16rem) and the order (12rem) stacked one under
          another at three widths, pushing the work to grade below them. */}
      <div
        id="grading-filters"
        className={cn(
          filtersOpen ? "contents" : "hidden",
          "sm:grid sm:w-[27rem] sm:max-w-full sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-start sm:gap-3",
        )}
      >
        {/* Only the class read is shared with the picker; its Retry below refreshes the picker too. */}
        {renderClassControl ? renderClassControl({ listFailed: classIdsQuery.isError }) : null}
        <div className="w-full space-y-2">
          <label htmlFor="grading-order" className="block text-hec-small font-medium text-hec-ink">Order</label>
          <Select value={filters.sort} onValueChange={(value) => setFilters({ sort: value as GradingSort })}>
            <SelectTrigger id="grading-order" className="min-h-hec-target w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="newest">Newest first</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </FilterBar>
  );

  // The waiting summary, in words. "To grade" counts written work only (the teacher home's count is the same:
  // same classes, video left out); videos waiting are said after it, as the video review's. Shown ABOVE the
  // filters so a phone reads the answer first (R5 Major 4).
  const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
  const waitingSentence =
    view !== "waiting"
      ? `From the latest 100 submissions, ${orderWords}.`
      : !waitingQuery.isSuccess
        ? ""
        : (moreWaiting
            ? classFiltered
              ? `At least ${plural(textWaiting, "piece", "pieces")} of work in this class (the oldest ${WAITING_LIMIT.toLocaleString("en-US")} across your classes were checked), ${orderWords}.`
              : // The limit counts every row read, written work and videos together: said so, so it is not read
                // against the chip (written work only, with "+": at least that many).
                `More than ${WAITING_LIMIT.toLocaleString("en-US")} pieces of work and videos are waiting; the oldest ${WAITING_LIMIT.toLocaleString("en-US")} are shown, ${orderWords}. At least ${plural(textWaiting, "piece", "pieces")} of written work among them.`
            : textWaiting === 0
              ? videoWaiting > 0
                ? "No written work is waiting for a grade."
                : ""
              : `${plural(textWaiting, "piece", "pieces")} of work waiting for a grade${classFiltered ? " in this class" : ""}, ${orderWords}.`) +
          (videoWaiting > 0
            ? ` Also ${plural(videoWaiting, "video", "videos")} for the video review, listed here too.`
            : "");

  const viewBar = (
    <div className="space-y-4">
      <div role="group" aria-label="Which submissions to show" className="flex flex-wrap gap-2">
        {VIEWS.map((item) => {
          const active = view === item.value;
          // Written work only, the same as the teacher home's "N to grade" (R5 Minor 1); videos are said in words.
          const count = item.value === "waiting" && waitingQuery.isSuccess ? textWaiting : undefined;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setView(item.value)}
              className={cn(
                "inline-flex min-h-hec-target items-center gap-2 rounded-full border px-4 text-hec-small font-medium transition-colors duration-hec-hover ease-hec",
                active
                  ? "border-hec-action bg-hec-action text-hec-on-action"
                  : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
                FOCUS,
              )}
            >
              {item.label}
              {count !== undefined ? (
                <span className={cn("tabular-nums", active ? "text-hec-on-action" : "text-hec-ink-soft")}>
                  {count.toLocaleString("en-US")}
                  {/* With more than 500 waiting, a class's figure is "at least" too: only the oldest 500 were read (R1 m5). */}
                  {moreWaiting ? "+" : ""}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {/* The waiting summary. Not a live region: the filter bar's count speaks for a search, the chips for a view. */}
      {waitingSentence ? <p className="text-hec-small text-hec-ink-soft">{waitingSentence}</p> : null}
      {filterBar}
      {staleLink ? (
        <p role="status" className="flex items-start gap-2 text-hec-small text-hec-ink">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
          <span className="min-w-0">
            {staleLink === "beyond"
              ? `The work in the link is not among the oldest ${WAITING_LIMIT.toLocaleString("en-US")} waiting, so it was not opened. It can be opened from this list once older work is graded.`
              : "The work in the link is not waiting for a grade any more (it may have been graded), so it was not opened."}
          </span>
        </p>
      ) : null}
    </div>
  );

  let body: ReactNode;
  if (loading) {
    body = <SkeletonRows rows={5} figure={false} label="Loading homework to grade" />;
  } else if (failed) {
    body = (
      <ErrorState
        title="The homework could not be loaded"
        body="Nothing was changed. This is not the same as having nothing to grade."
        onRetry={retry}
        retrying={retrying}
      />
    );
  } else if (shown.length === 0 && searching && inView.length > 0) {
    body = (
      <EmptyState
        kind="filtered"
        title="Nothing matches the search"
        body="Try fewer words, or part of the child's name. Accents are not needed."
        action={<Button variant="outline" onClick={clearSearch}>Clear the search</Button>}
      />
    );
  } else if (shown.length === 0) {
    if (view === "waiting") {
      body = classFiltered && waitingAll.length > 0 ? (
        <EmptyState
          kind="filtered"
          title="Nothing waiting in this class"
          body="Other classes have work waiting for a grade."
          action={
            onShowAllClasses ? (
              <Button variant="outline" onClick={onShowAllClasses}>Show every class</Button>
            ) : undefined
          }
        />
      ) : (
        <EmptyState
          kind="none"
          title="Nothing is waiting for a grade"
          body="Every piece of homework handed in has been graded. New work appears here, oldest first."
        />
      );
    } else {
      body = (
        <EmptyState
          kind={classFiltered ? "filtered" : "none"}
          title={
            view === "graded"
              ? "No graded work among the latest 100"
              : view === "not_submitted"
                ? "Nothing waiting to be handed in among the latest 100"
                : "No submissions yet"
          }
          body={classFiltered ? "Try another class, or every class." : "Submissions appear here once children hand in their work."}
        />
      );
    }
  } else {
    const firstGradableId =
      paged.slice.find(
        (s: any) => s.submitted_at && (s.grade === null || s.grade === undefined || s.grade === "") && kindOf(s) !== "unknown",
      )?.id ?? null;
    body = (
      <>
        <ul className="-mb-3 md:-mb-4" aria-label={view === "waiting" ? `Work waiting for a grade, ${orderWords}` : "Submissions"}>
          <AnimatePresence initial={false}>
            {paged.slice.map((submission: any) => {
              const homework = submission.homeworks;
              const kind = kindOf(submission);
              // One filled primary per view: the first card on this page the panel can grade (R1 m8).
              const isFirstGradable = submission.id === firstGradableId;
              // Only the card graded this session leaves with an exit; filter and page changes stay instant.
              const leaving =
                (submission.id === justGradedId ||
                  (gradeMutation.isPending && gradeMutation.variables?.submissionId === submission.id)) &&
                level !== "off";
              // An empty grade is "not graded", as the To grade read means it.
              const isGraded = submission.grade !== null && submission.grade !== undefined && submission.grade !== "";
              return (
                <motion.li
                  key={submission.id}
                  // The gap is the wrapper's own bottom padding. 180 ms exit, inside the teacher's 200 ms budget.
                  className="pb-3 md:pb-4"
                  exit={
                    !leaving
                      ? undefined
                      : level === "full"
                        // Opacity and x only (R6 Minor 14: the contract allows transform and opacity); the cards below
                        // close up when it is gone, without animating layout.
                        ? { opacity: 0, x: -16, transition: { duration: 0.18 } }
                        : { opacity: 0, transition: { duration: 0.18 } }
                  }
                >
                  {view === "waiting" && kind === "video" && submission.id === paged.slice.find(isVideoWork)?.id ? (
                    <h3 className="pb-2 pt-1 text-hec-small font-medium text-hec-ink-soft">
                      {`For the video review (${videosListed})`}
                    </h3>
                  ) : null}
                  <Surface padding="md" className="long-list-item space-y-4">
                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className={cn(NAME, "text-hec-body font-semibold text-hec-ink")}>{submission.students?.full_name}</p>
                        <h3 className={cn(NAME, "font-display text-hec-h3 font-medium text-hec-ink")}>{homework?.title}</h3>
                        <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>{homework?.classes?.name}</p>
                        {submission.submitted_at ? (
                          <p className="flex items-center gap-1 text-hec-caption text-hec-ink-soft tabular-nums">
                            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Handed in {handedIn(submission.submitted_at)}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {isGraded ? (
                          <StatusBadge tone="success" icon={submission.id === justGradedId ? null : undefined}>
                            {submission.id === justGradedId ? (
                              <span className="inline-flex items-center gap-1">
                                <InkCheck size={14} />
                                Graded
                              </span>
                            ) : (
                              "Graded"
                            )}
                          </StatusBadge>
                        ) : kind === "video" ? (
                          <StatusBadge tone="neutral" icon={Video}>Video homework</StatusBadge>
                        ) : submission.submitted_at ? (
                          // In To grade every row is waiting, so the badge would say nothing there (R1 m8).
                          view === "waiting" ? null : <StatusBadge tone="neutral">Waiting for a grade</StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">Not handed in</StatusBadge>
                        )}
                      </div>
                    </div>

                    {submission.submission_text ? (
                      <div className="rounded-hec-md bg-hec-sunken p-3">
                        <p className="line-clamp-3 whitespace-pre-wrap break-words text-hec-small text-hec-ink">{submission.submission_text}</p>
                      </div>
                    ) : null}

                    {isGraded && submission.grade ? (
                      <div className="space-y-1 border-l-2 border-hec-leaf pl-3">
                        <p className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
                          <Star className="h-4 w-4 shrink-0 text-hec-leaf" aria-hidden="true" />
                          Grade: {submission.grade}
                        </p>
                        {submission.teacher_feedback ? (
                          <p className="flex items-start gap-2 break-words text-hec-small text-hec-ink-soft">
                            <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="min-w-0">{submission.teacher_feedback}</span>
                          </p>
                        ) : null}
                        {submission.graded_at ? (
                          <p className="text-hec-caption text-hec-ink-soft tabular-nums">
                            Graded {format(new Date(submission.graded_at), "d MMM yyyy")}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="flex flex-col gap-2 border-t border-hec-line pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                      {!isGraded && submission.submitted_at ? (
                        kind === "video" ? (
                          // Never the text panel: approve_video_feedback writes the grade, points,
                          // error log, skill score and CEFR point together (R2 ruling M1).
                          <Button
                            variant={isFirstGradable ? "default" : "outline"}
                            className="w-full sm:w-auto"
                            onClick={() => openVideoReview(submission)}
                          >
                            <Video className="h-4 w-4" aria-hidden="true" />
                            Review the video
                          </Button>
                        ) : kind === "text" ? (
                          <Button
                            variant={isFirstGradable ? "default" : "outline"}
                            className="w-full sm:w-auto"
                            onClick={() => openSubmission(submission)}
                          >
                            <PenLine className="h-4 w-4" aria-hidden="true" />
                            Grade this work
                          </Button>
                        ) : (
                          // A row only the Latest read holds: its kind is unknown here, so it is graded from To grade.
                          <Button variant="outline" className="w-full sm:w-auto" onClick={() => setView("waiting")}>
                            Grade it under To grade
                          </Button>
                        )
                      ) : null}
                      {submission.storage_key ? (
                        <Button
                          variant="outline"
                          className="w-full sm:w-auto"
                          onClick={() => downloadFile(submission.storage_key, submission.file_name)}
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          Download attachment
                        </Button>
                      ) : null}
                      <div className="sm:ml-auto">
                        <HomeworkPdfDownload
                          homework={{ id: homework?.id || submission.homework_id, title: homework?.title || "", body: null, due_date: null, created_at: undefined }}
                          className={homework?.classes?.name}
                          variant="pill-compact"
                        />
                      </div>
                    </div>
                  </Surface>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>

        <PagedListControls
          page={paged.page}
          totalPages={paged.totalPages}
          total={paged.total}
          rangeLabel={paged.rangeLabel}
          onPageChange={paged.setPage}
        />
      </>
    );
  }

  const name = selectedSubmission?.students?.full_name ?? "";
  const title = selectedSubmission?.homeworks?.title ?? "";
  const savedNext = saved?.next ?? null;

  return (
    <div className="space-y-6">
      {viewBar}
      {body}

      <Dialog open={!!selectedSubmission} onOpenChange={(open) => { if (!open) closePanel(); }}>
        <DialogContent ref={setGradeDialogEl} className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto">
          {saved ? (
            /* ===== SAVED: offer the next piece of work ===== */
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span className="text-hec-leaf"><InkCheck size={20} label="Saved" /></span>
                  Grade saved
                </DialogTitle>
                <DialogDescription className={NAME}>
                  {saved.name}{saved.title ? `, ${saved.title}` : ""}
                </DialogDescription>
              </DialogHeader>
              {savedNext ? (
                <div className="space-y-1 rounded-hec-md bg-hec-sunken p-4">
                  <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">Next waiting</p>
                  <p className={cn(NAME, "text-hec-body font-semibold text-hec-ink")}>{savedNext.students?.full_name}</p>
                  <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>
                    {savedNext.homeworks?.title}
                    {savedNext.homeworks?.classes?.name ? ` · ${savedNext.homeworks.classes.name}` : ""}
                  </p>
                  {savedNext.submitted_at ? (
                    <p className="text-hec-caption text-hec-ink-soft tabular-nums">Handed in {handedIn(savedNext.submitted_at)}</p>
                  ) : null}
                </div>
              ) : (
                <p className="text-hec-body text-hec-ink-soft">
                  {searching && view === "waiting"
                    ? "Nothing else waiting matches the search."
                    : `Nothing else is waiting for a grade${classFiltered ? " in this class" : ""}.`}
                </p>
              )}
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <Button variant="outline" autoFocus={!savedNext} className="w-full sm:w-auto" onClick={closePanel}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to grading
                </Button>
                {savedNext ? (
                  <Button autoFocus className="w-full sm:w-auto" onClick={() => openSubmission(savedNext, "replace")}>
                    Grade the next one
                  </Button>
                ) : null}
              </div>
            </div>
          ) : selectedSubmission && kindOf(selectedSubmission) !== "text" ? (
            /* ===== REFUSED: the text panel never grades video work (R2 ruling M1) ===== */
            <div className="space-y-6">
              <DialogHeader>
                <DialogTitle>This is video homework</DialogTitle>
                <DialogDescription>
                  A video is graded in the video review, where the grade, the points and the feedback are saved together.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <Button variant="outline" className="w-full sm:w-auto" onClick={closePanel}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to grading
                </Button>
                <Button
                  autoFocus
                  className="w-full sm:w-auto"
                  onClick={() => {
                    const s = selectedSubmission;
                    closePanel();
                    openVideoReview(s);
                  }}
                >
                  Review the video
                </Button>
              </div>
            </div>
          ) : selectedSubmission ? (
            /* ===== GRADING FORM ===== */
            <>
              <DialogHeader>
                <DialogTitle>Grade this work</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-1">
                    <p className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{name}</p>
                    <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>
                      {title}
                      {selectedSubmission.submitted_at ? ` · handed in ${handedIn(selectedSubmission.submitted_at)}` : ""}
                    </p>
                  </div>
                </DialogDescription>
              </DialogHeader>

              <form
                className="space-y-4 pt-2"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  submitGrade();
                }}
              >
                {selectedSubmission.assignment_instructions ? (
                  <div className="space-y-2 border-b border-hec-line pb-4">
                    <p className="text-hec-small font-semibold text-hec-ink">The homework's instructions</p>
                    <RichTextView
                      className="prose prose-sm max-w-none break-words rounded-hec-md bg-hec-sunken p-4 text-hec-ink-soft [&_p]:text-hec-ink-soft [&_strong]:text-hec-ink [&_em]:text-hec-ink [&_ul]:text-hec-ink-soft [&_ol]:text-hec-ink-soft [&_li]:text-hec-ink-soft"
                      html={selectedSubmission.assignment_instructions}
                    />
                  </div>
                ) : null}

                {selectedSubmission.submission_text ? (
                  <div className="space-y-2 border-b border-hec-line pb-4">
                    <p className="text-hec-small font-semibold text-hec-ink">What the child handed in</p>
                    <RichTextView
                      className="prose prose-sm max-w-none break-words rounded-hec-md border border-hec-line bg-hec-surface p-4 text-hec-ink [&_p]:text-hec-ink [&_strong]:text-hec-ink [&_em]:text-hec-ink [&_ul]:text-hec-ink [&_ol]:text-hec-ink [&_li]:text-hec-ink"
                      html={selectedSubmission.submission_text}
                    />
                  </div>
                ) : null}

                {selectedSubmission.storage_key ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={() => downloadFile(selectedSubmission.storage_key, selectedSubmission.file_name)}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download attachment
                  </Button>
                ) : null}

                <div className="space-y-2">
                  <Label htmlFor="grade" className="text-hec-small font-medium text-hec-ink">Grade (required)</Label>
                  <Input
                    id="grade"
                    autoFocus
                    value={grade}
                    onChange={(e) => {
                      setGrade(e.target.value);
                      if (gradeError) setGradeError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        submitGrade();
                      }
                    }}
                    placeholder="e.g. A, 95/100, Excellent"
                    aria-invalid={gradeError ? true : undefined}
                    aria-describedby={gradeError ? "grade-error grade-help" : "grade-help"}
                    className="text-hec-body"
                  />
                  <p id="grade-help" className="text-hec-caption text-hec-ink-soft">Press Enter to save. Escape goes back to grading without saving.</p>
                  {gradeError ? (
                    <p id="grade-error" className="flex items-center gap-1 text-hec-caption text-hec-danger">
                      <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {gradeError}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="points" className="text-hec-small font-medium text-hec-ink">Points (0 to 100)</Label>
                  <Input
                    id="points"
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min="0"
                    max="100"
                    value={points}
                    onChange={(e) => {
                      setPoints(e.target.value);
                      if (pointsError) setPointsError(null);
                    }}
                    // Enter saves only from the grade field (R1 m2); here it does nothing.
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                    placeholder="Up to 100"
                    aria-invalid={pointsError ? true : undefined}
                    aria-describedby={pointsError ? "points-error points-help" : "points-help"}
                    className="text-hec-body"
                  />
                  <p id="points-help" className="text-hec-caption text-hec-ink-soft">Homework points for the class board. Leave empty to give none.</p>
                  {pointsError ? (
                    <p id="points-error" className="flex items-center gap-1 text-hec-caption text-hec-danger">
                      <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {pointsError}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="feedback" className="text-hec-small font-medium text-hec-ink">Feedback for the child (optional)</Label>
                  <Textarea
                    id="feedback"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="What went well, and one thing to try next time"
                    rows={4}
                    className="resize-none text-hec-body"
                  />
                </div>

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  {/* The way back to the exact filtered list, named, beside the save (C1). Nothing is saved. */}
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={closePanel}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to grading
                  </Button>
                  <Button type="submit" disabled={!grade || gradeMutation.isPending} className="w-full sm:flex-1">
                    {gradeMutation.isPending ? "Saving..." : "Save grade"}
                  </Button>
                </div>

                {/* Rare actions, away from the primary button. */}
                <div className="border-t border-hec-line pt-2">
                  <button
                    type="button"
                    aria-expanded={moreOpen}
                    aria-controls="grade-more"
                    onClick={() => setMoreOpen((open) => !open)}
                    className={cn(
                      "flex min-h-hec-target w-full items-center justify-between rounded-hec-md px-2 text-hec-small font-medium text-hec-ink-soft transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken hover:text-hec-ink",
                      FOCUS,
                    )}
                  >
                    More actions
                    <ChevronDown
                      aria-hidden="true"
                      className={cn("h-4 w-4 transition-transform duration-hec-tab ease-hec", moreOpen && "rotate-180")}
                    />
                  </button>
                  <Disclosure id="grade-more" open={moreOpen}>
                    <div className="space-y-3 px-2 pb-2 pt-3">
                      {/* Offered only for a submission that HAS an unreversed early bonus (R3 N3); the words follow
                          what the reward row says about points. */}
                      {reverseDone ? (
                        <p className="text-hec-small text-hec-ink-soft" role="status">
                          The early bonus for this work is marked as reversed.
                        </p>
                      ) : earlyBonusQuery.isLoading ? (
                        <p className="text-hec-small text-hec-ink-soft" role="status">
                          Checking whether this work has an early bonus...
                        </p>
                      ) : earlyBonusQuery.isError ? (
                        <div role="alert" className="flex max-w-prose flex-col items-start gap-2 text-hec-small text-hec-ink">
                          <span>
                            Whether this work has an early bonus could not be checked, so it cannot be reversed from here.
                            Nothing was changed.
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-hec-target"
                            onClick={() => void earlyBonusQuery.refetch()}
                            disabled={earlyBonusQuery.isFetching}
                          >
                            {earlyBonusQuery.isFetching ? "Checking..." : "Try again"}
                          </Button>
                        </div>
                      ) : !earlyBonus ? (
                        <p className="text-hec-small text-hec-ink-soft">
                          This work has no early bonus, so there is nothing to reverse.
                        </p>
                      ) : (
                        <>
                          <p className="text-hec-small text-hec-ink-soft">
                            If this work was handed in early but empty, you can take back its early-submission bonus. The
                            bonus is marked as reversed.{" "}
                            {earlyBonus.point_transaction_id
                              ? "Its 5 points were added, so 5 points come off."
                              : "No points come off: no bonus points were ever linked to it (for most past rewards they were never added)."}
                          </p>
                          <Button
                            type="button"
                            variant="destructive-quiet"
                            className="w-full sm:w-auto"
                            onClick={() => {
                              setReverseError(null);
                              setConfirmReverse(true);
                            }}
                            disabled={reverseEarlyBonusMutation.isPending}
                          >
                            <Undo2 className="h-4 w-4" aria-hidden="true" />
                            Reverse the early bonus
                          </Button>
                        </>
                      )}
                      {reverseError ? (
                        <p role="alert" className="flex items-start gap-2 break-words text-hec-small text-hec-danger">
                          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="min-w-0">{reverseError}</span>
                        </p>
                      ) : null}
                    </div>
                  </Disclosure>
                </div>
              </form>
            </>
          ) : null}
          {/* R14 N7: "there is more below". A zero-height anchor (-mt-4 takes back the grid's gap) held at the dialog's
              bottom edge while content runs past it; its fade covers the last 48 px there. Hidden at the end. */}
          <div
            aria-hidden="true"
            data-grade-more-below={moreBelow ? "" : undefined}
            className={cn(
              "pointer-events-none sticky bottom-0 -mx-6 -mt-4 h-0 transition-opacity duration-hec-hover ease-hec",
              moreBelow ? "opacity-100" : "opacity-0",
            )}
          >
            <div className="absolute inset-x-0 bottom-0 h-12 rounded-b-hec-lg bg-gradient-to-t from-hec-raised" />
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDestructiveDialog
        open={confirmReverse}
        onOpenChange={setConfirmReverse}
        title={`Reverse ${name || "this child"}'s early bonus?`}
        description={
          <>
            {title ? `${title}. ` : ""}The early bonus is marked as reversed.{" "}
            {earlyBonus?.point_transaction_id
              ? `Its 5 points were added, so 5 points come off ${name || "this child"}'s points for this homework, as a minus 5 points line on the class board.`
              : "No points come off: no bonus points were ever linked to this reward."}{" "}
            This cannot be undone from this screen.
          </>
        }
        keepLabel="Keep the bonus"
        actionLabel="Reverse the bonus"
        busyLabel="Reversing..."
        onConfirm={async () => {
          if (!selectedSubmission) return;
          // A rejection is passed on, so the dialog stays open and says it did not work (R1 m3);
          // onError has also written it in the panel.
          await reverseEarlyBonusMutation.mutateAsync({
            homeworkId: selectedSubmission.homework_id,
            studentId: selectedSubmission.student_id,
          });
        }}
      />

      <HomeworkVideosDialog
        homeworkId={videoReview?.homeworkId ?? null}
        focusStudentId={videoReview?.studentId ?? null}
        focusStudentName={videoReview?.studentName}
        onClose={() => {
          setVideoReview(null);
          // A video approved there leaves the waiting list.
          invalidateLists();
        }}
      />
    </div>
  );
}
