/**
 * One homework, opened (Aurelia STU-DOING): the instructions first, in a serif title and a readable body; the due date
 * visible; what the child has already handed in and its state; then the answer box (HomeworkSubmission), which owns
 * the hand-in and its states. Once a teacher has marked it, the result comes first and the instructions fold away
 * (a Disclosure) so the child sees what they opened it for. A sheet on a phone, a dialog on a larger screen.
 *
 * Also opened read-only from the teacher's student analytics (`isReadOnly`): then it shows the classmate's state and
 * no answer box. Nothing here reads or writes beyond what it did: the teacher-name read is the PDF header's.
 *
 * C1 STU-HW (30 Nov 2026): ONE primary action in the dialog, pinned at its foot (44 px, above the phone's safe area):
 * while the answer form is open it is the answer box's own "Write my answer" / "Send to my teacher"; on the saved
 * result (right after a hand-in, or opening a handed-in homework again) it is "Next homework" (or "See what's next"
 * when nothing else is open). The teacher's PDF is a quiet secondary.
 * For a student, "Back to Home" sits beside it. When the page hands in the LIVE list's item (`live`), the dialog stays
 * on the saved result after a hand-in (read back from that list); otherwise it closes after the moment, as before.
 *
 * C2 STU (30 Nov 2026, R5): the quiet way back says where it goes: "Back to Home" only when the child came from Home
 * (`backTo="home"`), else "Back to my homework", which is the dialog's own close (m1). The sheet opens with focus on
 * its title, not on the first button (the PDF, with a brass ring on the phone, m2), and "Next homework" puts focus
 * on the new title (m3). It enters and leaves in the overlay time (280 ms, not 500 / 420 ms), and at once when the
 * child's motion setting is Off (m8; the shared sheet keeps its own timing for every other screen).
 *
 * C3 STU (30 Nov 2026, R6 N1): on a phone the pinned foot never breaks a button's words. The way back sits on its own
 * row above the primary, as wide as its words, and the primary takes the whole width of the row below it. From `sm`
 * the two share one row as before.
 *
 * C4 STU (1 Dec 2026, R7-STUDENT): a video homework now stays on its saved result after the hand-in too, with "Next
 * homework" at the foot (S1); on a phone the way back's words start on the content's edge (S10); and when the child's
 * motion is Off (or the device asks for less motion) the sheet and the dialog are drawn in place with no entrance at
 * all, so their first frame is the finished one (a capture at 1280 caught the dialog before its 0 s entrance began).
 *
 * C5 STU (1 Dec 2026, R8-STUDENT):
 *   V1  the foot has a place for the answer box's secondary as well (`asideSlot`: a video's "Choose a video"): on a
 *       phone it shares the way back's row, at its right, so the foot stays two rows; from `sm` it sits just left of
 *       the primary in the one row. A video homework's form now reports "form", so its recorder's one primary ("Record
 *       my video" ... "Send this one") is at the foot like the written "Send to my teacher".
 *   V3  on a phone the close button lives in a bar of its own that does not scroll (the drag handle centred, the X at
 *       its right), above the scrolling page, so nothing scrolls under a floating button any more (it covered the
 *       young recorder's current step). The bar's hairline shows once the page has scrolled under it.
 *
 * C6 STU (R9-STUDENT W1): the sheet and the dialog are portalled to <body>, outside the band's wrapper, so until now a
 * Grade 1-3 child got the teen's scale here (a 44 px X, regular-weight titles, 16 px body). The band's attributes are
 * now on <body> as well (BandScope, hooks/useAgeBand.tsx), so `min-h-hec-target` is 56 px, the title and the steps'
 * headings are bold and the body is 18 px in the young scale, with no change in this file's classes.
 *
 * C7 STU (R10-STUDENT X4, 2 Dec 2026): for the young and early bands, "What to do" carries its own "Listen to the
 * task" (every homework, written or video), right under the task it reads; a video homework's recorder no longer
 * has one of its own two steps further down (`taskListen`). It reads the task in the browser's voice (kidVideo
 * `speak`), only where the browser can speak; nothing is sent anywhere.
 *
 * C8 STU (R11-STUDENT, 2 Dec 2026):
 *   Y3  the voice stops when the sheet closes and when "Next homework" opens another (it went on reading the old task
 *       over the list, or over the new one).
 *   Y4  for the bands that read Vietnamese, the header's badge and date lines carry their Vietnamese beneath ("Graded /
 *       Đã chấm", "Due Sun 29 Nov / Hạn nộp 29/11", "Set 26 Nov / Giao ngày 26/11"), like every other line of the sheet.
 *
 * C9 STU (R12-STUDENT, 2 Dec 2026):
 *   Z2  once the server has confirmed a hand-in and the answer box is waiting to read it back (the list read may even
 *       have failed), the header's badge says "Handed in" (success; "Đã nộp" beneath for the young), not "Due
 *       tomorrow" over the body's "Handed in". Only the badge: the answer box still gets the list's own submission.
 *   Z6  a teacher's attached file opens through FileOpen (read, then handed over as a download: no pop-up for iPhone
 *       Safari to block); its row says "Opening…" while it is read, and a failure is a line under the row with Try
 *       again, where it used to reach only the console.
 *
 * C11 STU (R14-STUDENT B3): at 150 % text or more the way back is the last thing on the scrolling page, so the foot
 * holds the one primary alone (at 200 % it was half the sheet). The read-only view's "Handed in" day is the day line's
 * form ("Fri 4 Dec, 10:35 AM").
 */
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Clock, Download, FileText, Volume2, X } from "lucide-react";
import { format } from "date-fns";
import { getHomeworkStatus } from "@/lib/homeworkStatus";
import { HomeworkPdfDownload } from "@/components/homework/HomeworkPdfDownload";
import { RichText } from "@/components/homework/RichText";
import { StatusBadge, SkeletonText } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { Disclosure } from "@/components/fx/Disclosure";
import { pressClass } from "@/components/fx/Pressable";
import { BUTTON, BUTTON_QUIET, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import { useIsMobile } from "@/hooks/use-mobile";
import { useMotionLevel } from "@/components/fx/motion";
import { useAgeBand } from "@/hooks/useAgeBand";
import { speak, stopSpeaking } from "@/lib/video/kidVideo";
import { useCopy } from "@/lib/copy/useCopy";
import { hasBody, homeworkBodyKey, readHomeworkBody } from "@/lib/studentHomework";
import { cn } from "@/lib/utils";
import { calmState, dateLine, dayLine, shortDate, type LineSpec } from "./homework/homeworkLook";
import { BIG_TEXT, textScaleOf } from "./momentLayout";
import { BadgeWords, DateWords } from "./homework/StateWords";
import { FileOpenFailed, FileOpening, useFileOpen } from "./homework/FileOpen";
import type { SubmissionPhase } from "./HomeworkSubmission";

const HomeworkSubmission = lazy(() => import("./HomeworkSubmission"));

interface HomeworkDetailDialogProps {
  homework: any;
  studentId: string;
  isReadOnly?: boolean;
  onClose: () => void;
  /** `homework` is the live list's own item (it updates on a refetch): the dialog may stay on the saved result */
  live?: boolean;
  /** the student's own sign-in: where "Back to Home" goes (not given = no such link, e.g. a parent) */
  homeHref?: string;
  /** where the quiet way back goes: Home (the child came from Home) or the homework list (this dialog's close) */
  backTo?: "home" | "list";
  /** what to do after this one, by the home's rule, for "Next homework" after a hand-in (null: nothing else open) */
  nextHomework?: { id: string } | null;
  onOpenNext?: (hw: any) => void;
  /** the live list's read state: the saved result is read back from it */
  listFailed?: boolean;
  listRetrying?: boolean;
  onRetryList?: () => void;
}

/** The one filled button of the dialog. */
const PRIMARY = cn(BUTTON, pressClass, "bg-hec-action text-hec-on-action hover:bg-hec-action/90");

/**
 * The sheet's and the dialog's entrance and exit in the overlay time (Aurelia contract s.3: 280 ms), zeroed by the
 * device's reduced-motion request through the token; Off in the child's own setting is at once. Arbitrary values, so
 * tailwind-merge replaces the shared sheet's `duration-500` / `duration-300` instead of keeping both.
 */
const OVERLAY_TIME =
  "data-[state=open]:duration-[var(--hec-motion-overlay)] data-[state=closed]:duration-[var(--hec-motion-overlay)]";
/** Off: no entrance or exit at all (C4 STU): the open sheet is painted finished on its first frame, never at the
 * keyframes' starting opacity waiting for an animation frame to begin a 0 s animation. Important, because the shared
 * sheet's and dialog's own animation classes come later in the stylesheet than `animate-none`. */
const OVERLAY_NOW =
  "data-[state=open]:duration-0 data-[state=closed]:duration-0 data-[state=open]:!animate-none data-[state=closed]:!animate-none";

/**
 * The quiet way back at the foot (C3 STU, R6 N1). On a phone it is a text button on its own row ABOVE the primary,
 * as wide as its words (`self-start`); from `sm` it sits beside the primary, as before, and may wrap (never cut).
 * C4 STU (R7 S10): on a phone its words start on the content's left edge, like the primary and every step above it
 * (`-ml-3` takes back its own 12 px inner space; the target keeps its 44 px height and its width).
 */
const BACK = cn(
  BUTTON_QUIET,
  pressClass,
  "-ml-3 self-start whitespace-normal px-3 text-left text-hec-small leading-tight sm:ml-0 sm:min-w-0 sm:max-w-[48%] sm:shrink sm:self-auto",
);

/**
 * C11 STU (R14-STUDENT B3): at large text (150 % or more) the way back is the last thing on the scrolling page, not in
 * the foot. At 200 % the foot was half the sheet (the way back over two rows, "bài tập" split, above the primary) and
 * the task was read through a 236 px slot; now the foot holds the one primary alone, as the grade moment's does at
 * large text (momentLayout `BIG_TEXT`). As wide as its words, on the content's edge, its Vietnamese balanced.
 */
const BACK_IN_PAGE = cn(BUTTON_QUIET, pressClass, "-ml-3 self-start whitespace-normal px-3 text-left text-hec-small leading-tight");

/** The page's text scale (the root's font size against 16 px), read once as the sheet opens. 1 when it cannot be read. */
function readSheetTextScale(): number {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return 1;
    return textScaleOf(window.getComputedStyle(document.documentElement).fontSize);
  } catch {
    return 1;
  }
}

/**
 * The foot's one primary (C3 STU, R6 N1): the full width of its own row on a phone, so no label is ever broken over
 * two lines (the widest, "Send to my teacher" in the young scale, needs about 220 px; the row is 343 px at 375 px);
 * its own width beside the way back from `sm`.
 */
const FOOT_PRIMARY = cn(PRIMARY, "col-span-2 w-full text-center sm:ml-auto sm:w-auto");

/** The task's words as a voice reads them: the text of its HTML (entities decoded), never the markup. */
function taskWords(html: string | null | undefined): string {
  const raw = String(html ?? "");
  try {
    if (typeof DOMParser !== "undefined") {
      return (new DOMParser().parseFromString(raw, "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim();
    }
  } catch {
    /* fall through to the plain strip */
  }
  return raw.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

/** A numbered step: the number (or a tick for a result), a heading, then the content. */
function Step({ n, title, children }: { n: number; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-center gap-3">
        {n > 0 ? (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hec-action text-hec-small font-medium tabular-nums text-hec-on-action" aria-hidden>
            {n}
          </span>
        ) : (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hec-brass/40 text-hec-brass" aria-hidden>
            <CheckCircle2 className="h-5 w-5" />
          </span>
        )}
        <h3 className="min-w-0 break-words font-display text-hec-h3 font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold">{title}</h3>
      </div>
      {children}
    </section>
  );
}

function fileSize(bytes?: number | null) {
  if (!bytes) return null;
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function HomeworkDetailDialog({
  homework: item,
  studentId,
  isReadOnly = false,
  onClose,
  live = false,
  homeHref,
  backTo = "home",
  nextHomework = null,
  onOpenNext,
  listFailed = false,
  listRetrying = false,
  onRetryList,
}: HomeworkDetailDialogProps) {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const { en, beneath } = useCopy();
  const { band } = useAgeBand();
  const whatId = useId();
  // where the answer box puts its one primary button, and which state it is in (form, waiting, result, ...)
  const [sendSlot, setSendSlot] = useState<HTMLDivElement | null>(null);
  /** where the answer box puts a secondary beside that primary (a video's "Choose a video", C5 STU R8 V1) */
  const [asideSlot, setAsideSlot] = useState<HTMLDivElement | null>(null);
  /** the phone's page has scrolled under the close bar: the bar shows its hairline (R8 V3) */
  const [scrolled, setScrolled] = useState(false);
  const [phase, setPhase] = useState<SubmissionPhase | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // the title takes focus when the sheet opens and when "Next homework" swaps the item (R5 m2, m3)
  const titleRef = useRef<HTMLHeadingElement>(null);
  const motionLevel = useMotionLevel();
  // B3 (C11): large text sends the way back into the page, so the foot holds the primary alone
  const [bigText] = useState(() => readSheetTextScale() >= BIG_TEXT);
  const overlayTime = motionLevel === "off" ? OVERLAY_NOW : OVERLAY_TIME;
  const focusTitle = (e: Event) => {
    e.preventDefault();
    titleRef.current?.focus({ preventScroll: true });
  };
  // Home and Homework list the same query: refresh it whenever this closes, so the list is right on return.
  const closeAndRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["student-assignments", studentId] });
    onClose();
  };

  // The list carries no text (readHomeworkList): this homework's own text is read as it opens.
  const bodyUnread = item.body === undefined && hasBody(item);
  const bodyRead = useQuery({
    queryKey: homeworkBodyKey(studentId, item.id),
    queryFn: () => readHomeworkBody(supabase, studentId, item.id),
    enabled: bodyUnread,
    staleTime: 2 * 60 * 1000,
  });
  const homework = bodyUnread && bodyRead.data ? { ...item, body: bodyRead.data.body } : item;
  /** the text is not here yet: "loading" (also while the connection is away), or it could not be read */
  const bodyState: "loading" | "failed" | null = !bodyUnread || bodyRead.data ? null : bodyRead.isError && !bodyRead.isFetching ? "failed" : "loading";

  // Teacher name for the PDF header.
  const { data: teacherName } = useQuery({
    queryKey: ["class-teacher-name", homework.class_id],
    queryFn: async () => {
      const { data } = await supabase
        .from("classes")
        .select("default_teacher_id, teachers(full_name)")
        .eq("id", homework.class_id)
        .single();
      return (data?.teachers as any)?.full_name || "Unknown";
    },
    staleTime: 10 * 60 * 1000,
  });

  // The submission arrives with the homework (readHomeworkList).
  const submission = homework.submission || null;
  const status = getHomeworkStatus({ ...homework, submission });
  // Z2: the header's badge. While the answer box waits to read back a hand-in the server has confirmed (the list's
  // item has not caught up, or its read failed), the homework IS handed in: the badge says so. The answer box below
  // still gets the list's own `submission`.
  const shownSubmission = submission ?? (phase === "waiting" ? { status: "submitted" } : null);
  const state = calmState({ ...homework, submission: shownSubmission });
  // the header's line is always the due date; what was handed in or graded is said in the body
  const due = dateLine(homework, null);
  // when it was set: "Set Thu 26 Nov", and "Giao ngày 26/11" beneath for the bands that read Vietnamese (R11 Y4);
  // C10 STU (R13 A6): through the one day line, the same form as the due date beside it ("Due Thu 3 Dec")
  const setOn: LineSpec | null = dayLine("hwd.set", homework.created_at);
  const className = homework.classes?.name || en("hwl.classFallback");
  const files: any[] = homework.homework_files || [];
  // Z6: a teacher's file is read and handed over as a download; "Opening…" on its row, a failure said under it
  const fileOpen = useFileOpen();

  let step = 0;
  const resultFirst = status === "graded" && !isReadOnly;
  // R10 X4: the young and early bands hear the task from where it is printed (the recorder's easy layout is theirs too)
  const listenTask =
    !isReadOnly && (band === "early" || band === "young") && !!homework.body && typeof window !== "undefined" && "speechSynthesis" in window;
  const hasMaterials = files.length > 0 || hasBody(homework);
  // once marked, the instructions fold away behind a button; before that they are open
  const [showWhat, setShowWhat] = useState(!resultFirst);
  // "Next homework" swaps the item in the same dialog: start the new one at its top, in its own state
  const firstId = useRef<string>(homework.id);
  useEffect(() => {
    if (firstId.current === homework.id) return;
    firstId.current = homework.id;
    setShowWhat(!(getHomeworkStatus(homework) === "graded" && !isReadOnly));
    // (the answer box is keyed by the homework, so it mounts again and reports its own state: "loading" first)
    scroller.current?.scrollTo({ top: 0 });
    // (and the phone's close bar loses its hairline: nothing is under it now)
    setScrolled(false);
    // the button that was pressed is gone with the old answer box: focus goes to the new homework's title
    titleRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homework.id]);

  // R11 Y3: the task read aloud ("Listen to the task", or the recorder's Listen inside this sheet) stops when this
  // homework goes: the sheet closes, or "Next homework" swaps it for another
  useEffect(() => () => stopSpeaking(), [homework.id]);

  const closeButton = (
    <button
      type="button"
      onClick={closeAndRefresh}
      aria-label={en("hwd.close")}
      className={cn(
        "flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-full border border-hec-line bg-hec-raised text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
        pressClass,
        FOCUS,
      )}
    >
      <X className="h-5 w-5" strokeWidth={2.5} aria-hidden />
    </button>
  );

  const header = (
    <header className={cn("relative shrink-0 border-b border-hec-line bg-hec-raised px-4 pb-4 sm:px-6", isMobile ? "pt-0 sm:pt-2" : "pt-3 sm:pt-5")}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="min-w-0 whitespace-normal break-words text-hec-small text-hec-ink-soft">{className}</span>
            {/* STU-PAGES-R3 (m6): the child's "Due today / tomorrow" carries a clock; the read-only staff view is unchanged */}
            {/* R11 Y4: the badge's Vietnamese under its English for the bands that read it; every state word is short,
                so each line is kept whole, as the plain English label always was */}
            <StatusBadge tone={state.tone} icon={!isReadOnly && state.tone === "warn" ? Clock : undefined} nowrap>
              <BadgeWords k={state.badge} />
            </StatusBadge>
          </div>
          {isMobile ? (
            <SheetTitle ref={titleRef} tabIndex={-1} className="mt-3 break-words font-display text-hec-h2 font-medium text-hec-ink outline-none sm:text-hec-h1 [[data-hec-scale=young]_&]:font-bold">
              {homework.title}
            </SheetTitle>
          ) : (
            <DialogTitle ref={titleRef} tabIndex={-1} className="mt-3 break-words font-display text-hec-h1 font-medium text-hec-ink outline-none [[data-hec-scale=young]_&]:font-bold">
              {homework.title}
            </DialogTitle>
          )}
          {(() => {
            const Desc = isMobile ? SheetDescription : DialogDescription;
            return (
              <Desc
                className={cn(
                  "mt-2 flex flex-wrap gap-x-4 gap-y-1 text-hec-small tabular-nums text-hec-ink-soft",
                  beneath ? "items-start" : "items-center",
                )}
              >
                {due && (
                  <span className={cn("inline-flex gap-1.5", beneath ? "items-start" : "items-center")}>
                    <CalendarDays className={cn("h-4 w-4 shrink-0", beneath && "mt-0.5")} aria-hidden />
                    <DateWords line={due} />
                  </span>
                )}
                {setOn && (
                  <span className="inline-flex">
                    <DateWords line={setOn} />
                  </span>
                )}
              </Desc>
            );
          })()}
        </div>
        {/* On a phone the close button is in the sheet's own bar, which does not scroll (see below; C5 STU, R8 V3). */}
        {!isMobile && closeButton}
      </div>
    </header>
  );

  const body = (
    <div className="flex min-w-0 flex-col gap-8 px-4 py-5 sm:px-6 sm:py-6">
      {hasBody(homework) && (
        <Step n={++step} title={<Bi k="hwd.what" />}>
          {resultFirst && (
            <button
              type="button"
              onClick={() => setShowWhat((v) => !v)}
              aria-expanded={showWhat}
              aria-controls={whatId}
              className={cn(
                "mb-3 inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink hover:bg-hec-sunken",
                pressClass,
                FOCUS,
              )}
            >
              <Bi k={showWhat ? "hwd.hide" : "hwd.show"} />
              <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 transition-transform duration-hec-tab ease-hec", showWhat && "rotate-180")} />
            </button>
          )}
          <Disclosure id={whatId} open={showWhat}>
            <div className="rounded-hec-lg border border-hec-line bg-hec-surface p-4 sm:p-5">
              {bodyState === "loading" ? (
                <SkeletonText lines={4} label={en("hwd.whatLoading")} />
              ) : bodyState === "failed" ? (
                <FileOpenFailed k="hwd.whatFail" onRetry={() => void bodyRead.refetch()} />
              ) : (
                <RichText html={homework.body} />
              )}
            </div>
          </Disclosure>
          {/* R10 X4: under the task it reads (outside the fold's clipping, so its focus ring shows; folded away with it) */}
          {listenTask && showWhat && (
            <button
              type="button"
              onClick={() => speak(taskWords(homework.body))}
              className={cn(BUTTON_SECONDARY, pressClass, "mt-3 px-4 text-hec-small")}
            >
              <Volume2 className="h-5 w-5 shrink-0" aria-hidden />
              <Bi k="vrec.listenTask" viClassName="text-hec-caption" />
            </button>
          )}
        </Step>
      )}

      {hasMaterials && (
        <Step n={++step} title={<Bi k={files.length ? "hwd.files" : "hwd.copy"} />}>
          <div className="space-y-2">
            {files.map((file: any) => {
              const ext = file.file_name?.split(".").pop()?.toUpperCase() || "FILE";
              const size = fileSize(file.size_bytes);
              const openFile = () => void fileOpen.open(String(file.id), file.storage_key, file.file_name || "file");
              // Z6: while it is read the row says so; a failure is said under the row, with Try again
              const busy = fileOpen.opening === String(file.id);
              return (
                <div key={file.id} className="space-y-1.5">
                  <button
                    type="button"
                    onClick={openFile}
                    aria-busy={busy || undefined}
                    className={cn(
                      "flex min-h-hec-target w-full items-center gap-3 rounded-hec-md border border-hec-line-strong bg-hec-raised p-3 text-left transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                      pressClass,
                      FOCUS,
                    )}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-hec-md bg-hec-sunken text-hec-ink-soft">
                      <FileText className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block whitespace-normal break-words text-hec-body font-medium text-hec-ink">{file.file_name}</span>
                      <span className="block text-hec-caption text-hec-ink-soft">
                        {busy ? (
                          <FileOpening />
                        ) : (
                          <>
                            {ext}
                            {size ? ` · ${size}` : ""}
                          </>
                        )}
                      </span>
                    </span>
                    <Download className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
                  </button>
                  {fileOpen.failed === String(file.id) && <FileOpenFailed onRetry={openFile} />}
                </div>
              );
            })}
            {/* Z6: "Opening…" heard as well as seen (a status line outside the button, which keeps its name) */}
            {files.length > 0 && (
              <span role="status" aria-live="polite" className="sr-only">
                {fileOpen.opening ? en("hwd.opening") : ""}
              </span>
            )}
            {hasBody(homework) && (
              <div className="pt-1">
                {/* a quiet outline button: the dialog's one primary is the hand-in at its foot (C1 STU-HW). C10 STU
                    (R13 A4): in the child's words, with no toast over the sheet's close button; a sheet that could
                    not be made is said under the button, with Try again */}
                <HomeworkPdfDownload
                  homework={homework}
                  studentId={studentId}
                  className={className}
                  teacherName={teacherName}
                  variant="pill-compact"
                  child={{
                    label: <Bi k="hwd.pdf" viClassName="text-hec-caption" />,
                    making: <Bi k="hwd.pdfMaking" viClassName="text-hec-caption" />,
                    open: <Bi k="hwd.pdfOpen" viClassName="text-hec-caption" />,
                    failure: (retry) => <FileOpenFailed k="hwd.pdfFail" onRetry={retry} className="mt-2" />,
                  }}
                />
              </div>
            )}
          </div>
        </Step>
      )}

      {/* Once marked, the result is what the student opened the sheet for: show it first. */}
      <div className={cn("min-w-0", resultFirst && "order-first")}>
        <Step
          n={resultFirst ? 0 : ++step}
          title={<Bi k={isReadOnly ? "hwd.classmate" : resultFirst ? "hwd.result" : "hwd.answer"} />}
        >
          {isReadOnly ? (
            <div className="space-y-2 rounded-hec-lg border border-hec-line bg-hec-surface p-4">
              {submission ? (
                <>
                  <p className="flex flex-wrap items-center gap-2 text-hec-body font-medium text-hec-ink">
                    <StatusBadge tone={state.tone}>{en(state.badge)}</StatusBadge>
                    {submission.status === "graded" && submission.grade ? <span>{submission.grade}</span> : null}
                  </p>
                  {submission.submitted_at && (
                    <p className="text-hec-small text-hec-ink-soft">
                      {/* C11 STU (R14 nit): the day in the one day line's form ("Fri 4 Dec"), the time kept for the teacher */}
                      {en("hwl.handedOn", { date: `${shortDate(new Date(submission.submitted_at))}, ${format(new Date(submission.submitted_at), "h:mm a")}` })}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-hec-body text-hec-ink-soft">{en("hwd.classmateNone")}</p>
              )}
            </div>
          ) : (
            <Suspense fallback={<SkeletonText lines={3} label={en("hwd.preparing")} />}>
              <HomeworkSubmission
                // a new homework (Next homework) starts its own answer box: no state carries over
                key={homework.id}
                homeworkId={homework.id}
                studentId={studentId}
                existingSubmission={submission}
                homework={homework}
                // a page that holds a copy of the homework closes after the moment, as before; the live list's page
                // stays on the saved result, written or video (C4 STU, R7 S1)
                onSuccess={closeAndRefresh}
                stayOnResult={live}
                sendSlot={sendSlot}
                asideSlot={asideSlot}
                onPhaseChange={setPhase}
                listFailed={listFailed}
                listRetrying={listRetrying}
                onRetryList={onRetryList}
                // R10 X4: "What to do" reads the task aloud itself, so a video's recorder does not offer it again
                taskListen={listenTask}
              />
            </Suspense>
          )}
        </Step>
      </div>
    </div>
  );

  // ---- the pinned foot: the one primary action, and the way back for a student ----
  // On the saved result (just handed in, or opened again after a reload or another day: the same page), the primary
  // is what to do next.
  const onSavedResult = live && (phase === "result" || phase === "waiting");
  const nextAction = onSavedResult
    ? nextHomework && onOpenNext
      ? (
        <button type="button" onClick={() => onOpenNext(nextHomework)} className={FOOT_PRIMARY}>
          <Bi k="hwd.next" viClassName="text-hec-on-action/80" />
          <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
        </button>
      )
      : homeHref
        ? (
          <Link to={homeHref} className={FOOT_PRIMARY}>
            <Bi k="hwd.seeNext" viClassName="text-hec-on-action/80" />
            <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
          </Link>
        )
        : null
    : null;
  // The quiet way back (a student only). From Home: "Back to Home", except when the primary is already "See what's
  // next" (which goes Home: not said twice). Otherwise: "Back to my homework", which closes this and shows the list.
  const goesHome = !!homeHref && backTo === "home";
  // B3 (C11): at large text the same link, at the end of the page (BACK_IN_PAGE), with its Vietnamese balanced
  const backClass = bigText ? BACK_IN_PAGE : BACK;
  const backVi = bigText ? "text-hec-caption text-balance" : "text-hec-caption";
  const backLink = !homeHref
    ? null
    : goesHome
      ? !(onSavedResult && !(nextHomework && onOpenNext))
        ? (
          <Link to={homeHref} className={backClass} data-hec-way-back={bigText ? "page" : "foot"}>
            <Bi k="hwd.home" viClassName={backVi} />
          </Link>
        )
        : null
      : (
        <button type="button" onClick={closeAndRefresh} className={backClass} data-hec-way-back={bigText ? "page" : "foot"}>
          <Bi k="hwd.backList" viClassName={backVi} />
        </button>
      );
  const homeLink = bigText ? null : backLink;
  const backInPage = !isReadOnly && bigText ? backLink : null;
  const showFoot = !isReadOnly && (phase === "form" || !!nextAction || !!homeLink);
  /** B3 (C11): the way back at the end of the scrolling page, at large text */
  const pageEnd = backInPage ? <div className="flex min-w-0 flex-col px-4 pb-2 sm:px-6">{backInPage}</div> : null;
  // C3 STU (R6 N1): on a phone the foot is two rows, the way back (sized to its words) above the one primary (the
  // whole width, in thumb reach), so neither label is ever broken over two lines in any state: writing ("Write my
  // answer"), ready ("Send to my teacher" / "Send again"), sending ("Sending…"), the saved result ("Next homework",
  // or "See what's next" when nothing else is open) and a marked or loading answer (the way back alone). From `sm`
  // they share one row, as before.
  // C5 STU (R8 V1): a phone's foot is a grid (the way back and the answer box's secondary on the first row, the one
  // primary under them across the width); from `sm` one row, the way back at the left and the rest at the right.
  const foot = showFoot ? (
    <div className="shrink-0 border-t border-hec-line bg-hec-raised px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-3 sm:pb-4">
      <div className="grid min-w-0 grid-cols-[minmax(0,auto)_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 sm:flex sm:flex-row sm:gap-3">
        {homeLink}
        {/* from sm, everything after the way back goes to the right of the row */}
        <div aria-hidden className="hidden sm:block sm:flex-1" />
        {/* the answer box's secondary ("Choose a video"): at the right of the way back's row on a phone (its words on
            the content's right edge), just left of the primary from sm */}
        <div ref={setAsideSlot} className="col-start-2 row-start-1 -mr-3 flex min-w-0 justify-end empty:hidden sm:mr-0 sm:shrink-0" />
        {/* the answer box portals its one primary here while its form is open */}
        <div ref={setSendSlot} className="col-span-2 flex w-full min-w-0 empty:hidden sm:w-auto" />
        {nextAction}
      </div>
    </div>
  ) : null;

  if (isMobile) {
    return (
      <Sheet open={true} onOpenChange={(open) => !open && closeAndRefresh()}>
        <SheetContent
          side="bottom"
          onOpenAutoFocus={focusTitle}
          className={cn(
            "flex h-[94dvh] max-h-[94dvh] flex-col gap-0 overflow-hidden rounded-t-hec-lg border-0 p-0 [&>button.absolute]:hidden",
            overlayTime,
          )}
        >
          {/* C5 STU (R8 V3): the drag handle and the close button in a bar that does not scroll; the page scrolls beneath
              it, never under a floating button. Its hairline appears once something has scrolled under it. */}
          <div
            className={cn(
              "relative flex shrink-0 items-start justify-end border-b bg-hec-raised px-3 pb-1 pt-2",
              scrolled ? "border-hec-line" : "border-transparent",
            )}
          >
            <div className="absolute left-1/2 top-2 h-1.5 w-11 -translate-x-1/2 rounded-full bg-hec-line-strong" aria-hidden />
            {closeButton}
          </div>
          {/* Header scrolls with the page, so a long title never pins a third of the screen. */}
          <div
            ref={scroller}
            onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 2)}
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain",
              foot ? "pb-6" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]",
            )}
          >
            {header}
            {body}
            {pageEnd}
          </div>
          {foot}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={true} onOpenChange={(open) => !open && closeAndRefresh()}>
      <DialogContent
        onOpenAutoFocus={focusTitle}
        className={cn(
          "flex max-h-[90vh] flex-col gap-0 overflow-hidden rounded-hec-lg p-0 sm:max-w-2xl [&>button.absolute]:hidden",
          overlayTime,
        )}
      >
        {header}
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {body}
          {pageEnd}
        </div>
        {foot}
      </DialogContent>
    </Dialog>
  );
}
