import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, ArrowUp, Check, CheckCircle2, CircleAlert, Download, Hourglass, Lock, Plus, RefreshCw, Sparkles, Trash2, TriangleAlert, X,
} from "lucide-react";
import { toast } from "sonner";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import LessonPhotoCapture from "@/components/lessonReports/LessonPhotoCapture";
import LessonPlanPicker from "@/components/lessonReports/LessonPlanPicker";
import QuizLevelPanel from "@/components/lessonReports/QuizLevelPanel";
import { ChildPartEvidence, ChildPartsStatus, WriteChildPartsButton } from "@/components/lessonReports/ChildPartEvidence";
import { ErrorState, FOCUS, NAME, Page, PageHeader, Section, SkeletonText, StatusBadge, TextLink } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import { LessonLifecycleChip, LessonWorkspace } from "@/components/lessonWorkspace/LessonWorkspace";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import { DownloadFailed, ReportStage, downloadBusyLabel, useClassReportDownload } from "@/components/lessonReports/ClassReportDownload";
import { SECTION_READING_COLUMN } from "@/components/lessonReports/sectionColumn";
import {
  APPROVE_SECTION_ID, ApprovalBar, ApproveButton, CheckAgainButton, Dated, QuietAction, READINESS_ID, ReadinessStrip, goToSection,
} from "@/components/lessonReports/ReportReadiness";
import { ChildTaps } from "@/components/lessonReports/ChildTaps";
import { useLessonChildTaps } from "@/hooks/useLessonChildTaps";
import { checkBeforeApproval, tapStudent, type Problem, type Tap } from "@/lib/childPart";
import { cn } from "@/lib/utils";
import { addLine, readChildrenMeta, staleReasons } from "@/lib/childPartEvidence";
import { mmss } from "@/lib/lessonMonitor";
import {
  FAMILY_PARTS, REPLACE_WORDS, approvalReplaces, approvalSummary, approvedMeanwhileWords, approvedNote, backTargetOf, hanoiDateTime, isDraftBuildStale, lessonDay,
  meanwhileNotice, parseDraftError, problemTarget, reportReadiness, sameMoment, serverDetail, uncheckedWords, workspaceRegionOf, type ClassListState,
  type ReportFixTarget,
} from "@/lib/lessonWorkspace";
import {
  applyRegisterToDraft, approvalProblems, buildApproval, canonicalAttendance, diffDraftAttendance, isApprovalChanged,
  isAttendanceChanged, readDraft, type ApprovalSent, type Draft, type Met, type QuizKind,
  type QuizQuestion, type Review,
} from "@/lib/lessonReportApproval";
import { quizPicture } from "@/lib/lessonQuizPictures";
import {
  useApprovedReport, useApproveReport, useBuildDraft, useChildPartsFreshness, useLessonDraft, useLessonInfo, useLessonPhotos,
  useLessonRecords, useLessonReportTeacherCan, useReadApprovalNow, useReadApproverName, useReadWorkspaceAgain, useWriteChildParts,
  type ApprovedReport,
} from "@/hooks/useLessonReport";
import { useAuth } from "@/hooks/useAuth";
import { FamilyReach } from "@/components/lessonReports/FamilyReach";

/**
 * /teacher/lesson-report/:sessionId - stage A of lesson reports
 * (docs/LESSON_REPORTS.md). The teacher builds the AI's draft, checks and
 * edits every section, decides each name suggestion, picks the photos to
 * share, edits the review quiz and approves. Approval is the only way
 * anything reaches a family; what it sends is decided by
 * src/lib/lessonReportApproval.ts, which keeps staff-only parts out of what
 * families read. A TA sees the draft and adds photos but cannot build or approve.
 *
 * Project Aurelia (LI-INTEGRATION): the page is the lesson workspace. The editor below is its first region
 * ("Report"); the recording, what the monitor noticed, who spoke and processing are the other regions
 * (src/components/lessonWorkspace/LessonWorkspace.tsx, `?view=`), and "What was recorded" (LessonRecord) is in the
 * Recording region.
 *
 * Aurelia C3 (R6 Major 1): the Report region on the system. Hairline sections (no card, no card inside a card),
 * hairline rows for the items, StatusBadge for every state (Absent in red with its word), hec type, times in
 * tabular figures. Build again and Approve ask through named dialogs that stay open until the server has answered and
 * say a refusal in words; the server's own message sits behind "Details". Loading is shaped, building is said in
 * words, the AI's text is labelled a draft until a teacher approves it, and on a phone the approval stays in reach
 * with what is left to fix. The state, the edits, buildApproval and both calls (and their arguments) are unchanged.
 *
 * Aurelia C4 (R7 Minors 3, 4, 5): "Ready to approve" is said only with nothing to fix AND the class list in hand; while
 * it loads the page says so, and a failed read (of the class list or of the lesson) is a failure with Try again, never
 * "Lesson not found". One filled button per region (an accepted name suggestion is a pressed outline). Every field's
 * spoken name starts with its visible label and says which child, objective, question, photo or item it belongs to.
 *
 * Aurelia C5 (R8 Major 1, Minors 2 and 5): with a draft, the region OPENS with where the report stands, in one line, and
 * its next action ("2 things to fix before approving" + "Show me the first"; "Ready to approve" + Approve on a desktop;
 * "Approved for families on <date>"), with the AI label under it; then the draft. "What this lesson covered" and "Lesson
 * photos" follow the draft (with no draft they still come first: photos go in before Build). The strip and the phone's
 * bar say ONE decision (reportReadiness): after a refused approval neither says "Ready", and the page's error keeps no
 * second retry; a failed lesson read is said once, in the header. On a phone Rebuild is a compact outline button, so the
 * region's own task is the first full-width control.
 *
 * Aurelia C6 (R9-LI-AUTH): the strip, the phone bar and the quiet links live in components/lessonReports/ReportReadiness.
 * On a phone the strip no longer relies on the bar alone: where the bar holds the action, the strip carries "Go to
 * Approve" (R9 Major 1; the bar pins only once Layout's <main> stops being a scroll container, the lead's change). A
 * draft rebuilt after the approval is "Rebuilt since it was approved", never the green "Approved" (Minor 1); "Not
 * approved" is said once and the lesson failure once (Minor 2); what is left to fix is warn, not red (Minor 3); after a
 * refusal the strip has "See why" and the dialog's own button says "Try again" (Minor 7).
 *
 * Aurelia C7 (R10-LI-AUTH):
 * - Major 2: a reopened approved report holds the AI's draft, not the approved version (approve_lesson_report does not
 *   write the teacher's version back: loading it here needs backend). With nothing new on the page (not rebuilt since,
 *   not edited here) nothing offers Approve: not the phone bar, not the strip, not Approve and share, and onApprove
 *   refuses. Approve again comes back only with something new, and the bar, the strip, Approve and share and the dialog
 *   then say that it replaces what families see and, when the page holds the AI's draft, that the corrections made to
 *   the approved version are not in it (the dialog's button then reads "Replace what families see").
 * - Minor 1: below `lg` an objective's two fields have the whole row (Met and Remove under them), as two-line fields.
 * - Minor 2: the phone bar after a refusal has "See why"; "N to fix" names the first problem as the first.
 * - Minor 8: "Go to Approve" is gone (the bar pins, so Approve was offered twice on the first phone screen).
 * - The header's "Approved" chip is green only while the report is approved with nothing new; beside "Rebuilt" or
 *   "Changed" it is neutral (R10's craft list).
 *
 * Aurelia C8 (R11-LI-AUTH):
 * - Major 1: a page opened before someone else approved said "No family sees any of it" and replaced that approval behind
 *   the first-time dialog. Now the approval is read again when the page comes back into view (useApprovedReport), and
 *   Approve reads it again BEFORE any dialog and decides the dialog from that answer: approved meanwhile by someone else
 *   is the replace dialog, naming who and when, with the loss stated; approved meanwhile with nothing newer here opens
 *   nothing and the strip says who approved it; a failed check opens nothing and says so (Check again). The dialog's own
 *   button reads it once more before anything is sent and stops if it changed, then sends the approval through
 *   approve_lesson_report_if_unchanged with the approval time it just read (the lead's addition): the database itself
 *   refuses an out-of-date page (APPROVAL_CHANGED: the page reads again and says who approved; it never retries on its
 *   own). C11 (R14-LI-AUTH Minor 1): the guarded function, live since 4 Dec 2026, is the only one called; signed-in
 *   accounts can no longer run approve_lesson_report (20261202160000), and the page's fallback to it is gone.
 * - Minor 1: the phone bar is outside the fieldset, the last child of the block that starts at the strip, so it pins from
 *   the first phone screen in every state.
 * - Minor 2: approved with nothing new, Approve and share says a change starts again from the AI's draft, and offers
 *   "Download what families see" wherever the approved version would be lost.
 * - Minor 4: "Show me the first" is desktop-only (the bar's "Show me" below `lg`); the check's retry is "Check again"
 *   everywhere; a date never breaks in the dialog, whose lines share one measure.
 *
 * Aurelia C9 (R12-LI-AUTH):
 * - Minor 2: when the approval moved while the dialog was open (its own re-read, or the database's APPROVAL_CHANGED), the
 *   dialog no longer stays open with its first-time title and a button that could only stop again: nothing is sent, it
 *   closes, and the strip (brought into view with focus) says who approved it and when, then "Nothing was sent." The next
 *   Approve opens the dialog that fits (the replace dialog naming who) or none.
 * - Minor 3: the header chip follows a failed check ("could not be checked", never "not yet" beside the strip's failure).
 * - Minor 4: "See why" is desktop-only in the strip; below `lg` the bar's is the one.
 * - Minor 6: Approve and share keeps its own bottom space below `lg` (the bar has no top margin now); on a phone the
 *   header's Rebuild and the download share one row (shorter name, no leading icons below `sm`).
 * - Minor 8: a refusal stands only over the approval it was refused against: a newer approval read since (in the
 *   background or by Approve's own check) ends it, so an unedited draft reads "approved" with nothing to approve.
 * - Minor 9: one name for the one download, "Download what families see".
 *
 * Aurelia C10 (R13-LI-AUTH):
 * - Minor 2: the strip's notice of an approval made elsewhere leaves out a time the strip already says (its title or
 *   sub-line): who approved it is what the notice adds. The dialog keeps the time, its first fact.
 * - Minor 3: a check that failed with an approval on record says it could not check whether it was approved AGAIN since
 *   that time (the strip, the bar and Approve and share's note), never a doubt about the approval the header shows.
 * - Minor 4: the notice is set once, whole: only after the approver's name read has settled (at most about 4 s, then
 *   the words for who could have approved), and, when the page's approval stopped for it, only once the dialog has gone,
 *   with "Nothing was sent." in the same change. Its live region is atomic (ReportReadiness).
 * Nothing here changes what is sent or when: the approval call, its guard and the reads before it are unchanged.
 *
 * Each child's own part (owner, 11 Dec 2026: "it must contain real details from the class"): the draft function now
 * writes a child's highlight from that child's own lines of the recording (supabase/functions/_lib/child-highlights.ts).
 * "Each child" shows, staff only, what each part stood on (components/lessonReports/ChildPartEvidence) and has one
 * action, "Write the children's parts again": the first draft is built before the teacher has named the lesson's
 * voices, and this takes them in without rebuilding the rest. The page loads that run as it loads any rebuilt draft
 * (the effect below is unchanged), so it asks first when the page holds edits. The approval is untouched: a child's
 * evidence is never in a family's part (buildApproval copies a part field by field).
 */
const MET: Met[] = ["yes", "partly", "no", "unknown"];

const SPEAKING_WHY: Record<string, string> = {
  absent: "not in the lesson", recording_incomplete: "the recording of the end is incomplete",
  not_identified: "no lines tapped as this child at the end", too_little_speech: "too little speech to grade",
  not_enough_evidence: "not enough quoted evidence",
};

/** The house's words for the two calls' refusals; the server's own message is behind "Details". */
const WORDS = {
  buildRefused: "The draft was not started. Nothing was changed, and families see what they saw before. Close this to see the details, then try again.",
  buildFailedTitle: "The draft could not be started",
  buildFailedBody: "Nothing was changed, and families see what they saw before. Try again; if it keeps failing, tell the office.",
  childrenRefused: "The children's parts were not started. Nothing was changed, and families see what they saw before. Close this to see the details, then try again.",
  // The dialog's own button says "Try again" after a refusal (R9 Minor 7): it is not told to close first.
  approveRefused: "The report was not approved, and nothing was sent to families. Your edits are kept. Try again now, or press Not yet to read the details on the page.",
  approveFailedTitle: "The report was not approved",
  approveFailedBody: "Nothing was sent to families, and your edits are kept. Try again; if it keeps failing, tell the office.",
  notReady: "The class list for this lesson is still loading. Close this and try again in a moment.",
  // C8 (R11 Major 1): the check made just before the approval goes out.
  checkFailedInDialog: "Nothing was sent: the page could not check whether this report was approved meanwhile. Try again in a moment.",
  // C9 (R12 Minor 2): said in the strip after who approved meanwhile, once the dialog has closed.
  nothingSent: "Nothing was sent.",
  // The approval the dialog opened for is no longer there (none newer either): nothing to name, so the dialog says it.
  approvalGoneInDialog: "Nothing was sent: what families see changed while this was open. Press Not yet, then decide again.",
} as const;

/**
 * Run `fn` once the approve dialog has left the page (its exit animation done, its focus trap and the page's hidden-from-
 * screen-readers state gone), so focus and a live region's change land where they are meant to. At most about a second.
 */
function afterDialogClosed(fn: () => void) {
  if (typeof window === "undefined") return;
  let frames = 0;
  const tick = () => {
    if (!document.querySelector('[role="alertdialog"]') || frames++ > 60) fn();
    else window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}

/** A text field that grows with what is in it, where the browser can (Chrome, Edge, Safari); elsewhere it scrolls. */
const GROWS = "[field-sizing:content]";

/** The element each fix target is, and the field the teacher lands on there. */
const FIX_ID: Record<ReportFixTarget["part"], string> = {
  lesson: "lr-lesson", objectives: "lr-objectives", children: "lr-children", quiz: "lr-quiz",
};

function StaffOnly() {
  return <StatusBadge tone="neutral" icon={Lock}>Staff only</StatusBadge>;
}

/**
 * One part of the editor: an Aurelia Section (a hairline above, no card), staff-only parts marked so in words. The
 * "Staff only" chip sits beside the heading (the Section's action), not on a line of its own (C5, R8 craft).
 */
function EditorSection({ id, title, staff, note, action, divided = true, className, children }: {
  id?: string; title: string; staff?: boolean; note?: ReactNode; action?: ReactNode; divided?: boolean; className?: string; children: ReactNode;
}) {
  const description = note ? <span>{note}</span> : undefined;
  const side = staff && action
    ? <span className="flex flex-wrap items-center gap-2"><StaffOnly />{action}</span>
    : action ?? (staff ? <StaffOnly /> : undefined);
  return (
    <Section id={id} title={title} as="h2" size="md" divided={divided} description={description} action={side}
      className={cn("scroll-mt-24", className)}>
      {children}
    </Section>
  );
}

/** A field with its name above it (a placeholder is not a label: it goes on the first keystroke). */
function Labelled({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={cn("block min-w-0 space-y-1", className)}>
      <span className="block text-hec-caption font-medium text-hec-ink-soft">{label}</span>
      {children}
    </label>
  );
}

/** A tick with a 44 px target and its words beside it. */
function TickLabel({ checked, onChange, label, srLabel, children }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; srLabel?: string; children?: ReactNode;
}) {
  return (
    <label className="inline-flex min-h-hec-target min-w-0 cursor-pointer items-center gap-3">
      <Checkbox checked={checked} aria-label={srLabel ?? label} onCheckedChange={(v) => onChange(v === true)} />
      {children ?? <span className="text-hec-small text-hec-ink">{label}</span>}
    </label>
  );
}

/** A moment in words, for a control's spoken name: "at 5:12", or "from handed-in work". */
const momentWords = (t: number) => (t >= 0 ? `at ${mmss(t)}` : "from handed-in work");

/** A lesson time (seconds), in tabular figures; "work" for evidence from handed-in work. */
function Moment({ t }: { t: number }) {
  return <span className="shrink-0 pt-0.5 text-hec-caption tabular-nums text-hec-ink-soft">{t >= 0 ? mmss(t) : "work"}</span>;
}

type Field<T> = { key: keyof T & string; label: string; area?: boolean };
function ListEditor<T extends Record<string, any>>({ items, fields, blank, onChange, max = 30, itemName }: {
  items: T[]; fields: Field<T>[]; blank: T; onChange: (items: T[]) => void; max?: number; itemName: string;
}) {
  return (
    <div className="space-y-3">
      {items.length > 0 ? (
        <ul className="divide-y divide-hec-line border-y border-hec-line">
          {items.map((it, i) => (
            <li key={i} className="flex items-start gap-2 py-3">
              <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                {fields.map((f) => {
                  // The spoken name starts with the visible label and says which item it is (C4, R7 Minor 5).
                  const props = {
                    value: String(it[f.key] ?? ""), "aria-label": `${f.label}, ${itemName} ${i + 1}`,
                    onChange: (e: { target: { value: string } }) => onChange(items.map((x, j) => (j === i ? { ...x, [f.key]: e.target.value } : x))),
                  };
                  return (
                    <Labelled key={f.key} label={f.label}>
                      {f.area ? <Textarea rows={2} {...props} /> : <Input {...props} />}
                    </Labelled>
                  );
                })}
              </div>
              <Button type="button" variant="ghost" size="icon" className="mt-5 shrink-0" aria-label={`Remove ${itemName} ${i + 1}`}
                onClick={() => onChange(items.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-hec-small text-hec-ink-soft">None in this draft.</p>
      )}
      {items.length < max && (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, { ...blank }])}>
          <Plus aria-hidden="true" className="h-4 w-4" /> Add {itemName}
        </Button>
      )}
    </div>
  );
}

const EN_VI: Field<{ en: string; vi: string }>[] = [{ key: "en", label: "English", area: true }, { key: "vi", label: "Tiếng Việt", area: true }];

const PROBLEM_WORDS: Record<Problem, string> = {
  teacher_talk: "This tells what the teacher did, not the child.", points: "Points are not what the child did.", hollow: "This would fit any child.",
  orphan: "A sentence here leans on one before it.", gendered: "This says he or she: use the name.", no_name: "The child's name is missing.", negative: "This may read as a complaint.",
};

export default function TeacherLessonReportReview() {
  const { sessionId } = useParams<{ sessionId: string }>();
  // Runs are numbered within a lesson. A new route must start with its own edits, quiz and photos.
  return sessionId ? <LessonReportEditor key={sessionId} sessionId={sessionId} /> : null;
}

function LessonReportEditor({ sessionId }: { sessionId: string }) {
  const back = backTargetOf(useLocation().state);
  const lesson = useLessonInfo(sessionId);
  const teacherCan = useLessonReportTeacherCan(sessionId);
  const draftRow = useLessonDraft(sessionId);
  const approved = useApprovedReport(sessionId);
  const photos = useLessonPhotos(sessionId);
  const buildDraft = useBuildDraft(sessionId);
  const writeChildren = useWriteChildParts(sessionId);
  const approve = useApproveReport(sessionId);
  const download = useClassReportDownload();
  const level = useMotionLevel();
  // Build and Download are the Report region's actions (C3, R5/R6 Minor 9): on the other regions the header carries
  // none, so on a phone Play is the first control under it.
  const [params, setParams] = useSearchParams();
  const onReport = workspaceRegionOf(params.get("view"), params.get("t")) === "report";
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const openProcessing = () => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("view", "processing");
      return p;
    }, { replace: true });
  };

  const [draft, setDraft] = useState<Draft | null>(null);
  const [review, setReview] = useState<Review>({ comments: {}, excluded: [], quiz: { include: true, due_date: null, points: 10, body: null } });
  // Changed on this page since the draft was loaded (C5, review): edits are saved nowhere until Approve, so after an
  // approval they are what families have NOT seen. Only the teacher's own changes set it; loading and approving clear it.
  const [touched, setTouched] = useState(false);
  const changeReview: typeof setReview = (v) => { setTouched(true); setReview(v); };
  // C6 (R9 Minor 1): when the draft on the page was written (its run's finished_at, kept from the run loaded: a failed
  // rebuild keeps showing the earlier draft), and whether it was approved on this page. A draft written after the
  // approval is one families have not seen; a reopened approved report shows the AI's draft, not the approved version.
  const [draftAt, setDraftAt] = useState<string | null>(null);
  const [approvedHere, setApprovedHere] = useState(false);
  // C9 (R12 Minor 8): a refusal keeps the approval time it was sent against (null: none), and stands only while that is
  // still the approval read: a newer one made elsewhere since is something to decide afresh, never a "Try again".
  const [approveFailure, setApproveFailure] = useState<{ detail: string | null; approvedAt: string | null } | null>(null);
  const refusedFor = (at: string | null) => !!approveFailure && sameMoment(approveFailure.approvedAt, at);
  // C9 (R12 Minor 2): the page's approval stopped because the report was approved elsewhere while the dialog was open:
  // the strip says so after who approved it, until the next dialog opens or an approval goes through.
  const [stoppedForApproval, setStoppedForApproval] = useState(false);
  // C11 (R14-LI-AUTH, process note): when the DATABASE refused it (the guard's APPROVAL_CHANGED), its own message, for
  // "Details" under the notice while the stop is said; none when the page's own check stopped it before sending.
  const [stopDetail, setStopDetail] = useState<string | null>(null);
  const [stoppedForAttendance, setStoppedForAttendance] = useState(false);
  const [attendanceStopDetail, setAttendanceStopDetail] = useState<string | null>(null);

  // C8 (R11 Major 1): whether the report was approved is read again before any approve dialog opens, and whenever the
  // page comes back into view (useApprovedReport). An approval made somewhere else while the page was open (an admin, a
  // co-teacher, the same teacher on a phone) is remembered here, with who made it, and said in the strip and first in
  // the dialog. The approval this page makes is its own: the first new approval time read after it is this page's
  // (`ownAt`); a later one is someone else's, and families then no longer see this page's version.
  const me = useAuth().user?.id ?? null;
  const readWorkspaceAgain = useReadWorkspaceAgain(sessionId);
  const readApprovalNow = useReadApprovalNow(sessionId);
  const readApproverName = useReadApproverName(sessionId);
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const checkFailedAt = useRef(0);
  // C10 (R13 Minor 4): `name` is the approver's name once its read has settled (null: this page's own account, none,
  // or unreadable); undefined while it is being read, and the strip says nothing until then, so the sentence is set once.
  const [meanwhile, setMeanwhile] = useState<{ at: string; by: string | null; name?: string | null } | null>(null);
  // C10 (R13 Minor 4): the page's approval stopped for one made elsewhere and the dialog is still leaving: the notice
  // waits, to appear once with "Nothing was sent." (Radix hides the page from screen readers while the dialog is open).
  const [stopping, setStopping] = useState(false);
  // This page's own approval time (the guarded function answers it; should an answer lack it, it is read right after), and,
  // while an approval is under way, no new approval time is judged: it may be this page's own.
  const [ownAt, setOwnAt] = useState<string | null>(null);
  const ownAtRef = useRef<string | null>(null);
  const nextIsOwn = useRef(false); // our approval went through but its time could not be read: the next new one is ours
  const [approving, setApproving] = useState(false);
  const seenAt = useRef<string | null | undefined>(undefined);
  /** The approver's name for the notice: none to read for this page's own account (said as "you") or an unknown approver. */
  const nameOf = (by: string | null): Promise<string | null> => (by && by !== me ? readApproverName(by) : Promise.resolve(null));
  /**
   * Remember an approval made elsewhere (who and when, for the strip, the dialog and onApprove at once) and read who made
   * it; the strip says it only once that read has settled (C10, R13 Minor 4: it said "another teacher of this class or an
   * admin", then a few hundred ms later the name, and the live region spoke both). The same approval already known keeps
   * its name. Returns the name read. C11 (R14-LI-AUTH Minor 5): a stop passes the name it has already read (`named`), so
   * the approval is remembered with its name in the same change.
   */
  const learnMeanwhile = (next: { at: string; by: string | null }, named?: string | null): Promise<string | null> => {
    const same = (m: { at: string; by: string | null } | null) => !!m && sameMoment(m.at, next.at) && m.by === next.by;
    const known = !next.by || next.by === me;
    const name = known ? null : named;
    if (name !== undefined) {
      setMeanwhile((m) => (same(m) ? (m!.name === undefined ? { ...m!, name } : m) : { ...next, name }));
      return Promise.resolve(name);
    }
    setMeanwhile((m) => (same(m) ? m : { ...next, name: undefined }));
    const read = nameOf(next.by);
    void read.then((n) => setMeanwhile((m) => (m && same(m) && m.name === undefined ? { ...m, name: n } : m)));
    return read;
  };
  // Counted from the first answer read while this page is open (a cached answer from an earlier visit is not one).
  const currentAt = approved.data === undefined || !approved.isFetchedAfterMount ? undefined : (approved.data?.approved_at ?? null);
  useEffect(() => {
    if (currentAt === undefined || approving) return; // nothing read yet, or an approval of this page under way
    const prev = seenAt.current;
    seenAt.current = currentAt;
    if (prev === undefined || currentAt === prev || currentAt === null) return;
    if (sameMoment(currentAt, ownAtRef.current)) return;
    if (nextIsOwn.current) { nextIsOwn.current = false; ownAtRef.current = currentAt; setOwnAt(currentAt); return; }
    void learnMeanwhile({ at: currentAt, by: approved.data?.approved_by ?? null });
    // The header's lifecycle chip and Processing read the approval on their own: read them again too.
    readWorkspaceAgain();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAt, approving]);
  // A read that answered after the check failed says what is true now: the failure is over.
  useEffect(() => {
    if (checkFailed && approved.isSuccess && approved.dataUpdatedAt > checkFailedAt.current) setCheckFailed(false);
  }, [checkFailed, approved.isSuccess, approved.dataUpdatedAt]);
  /** Whether families see this page's version, for an approval time read now. */
  const hereFor = (at: string | null) => approvedHere && (ownAt === null || sameMoment(at, ownAt));

  const row = draftRow.data;
  const loadedRun = row?.status === "ready" ? row.run : null;
  useEffect(() => {
    if (loadedRun === null || !row) return;
    const d = readDraft(row.body);
    setDraft(d);
    setTouched(false);
    setDraftAt(row.finished_at ?? null);
    setApprovedHere(false);
    setOwnAt(null);
    ownAtRef.current = null;
    nextIsOwn.current = false;
    // A refusal belonged to the draft it was about; so did an approval stopped for one made elsewhere.
    setApproveFailure(null);
    setStoppedForApproval(false);
    setStopping(false);
    setStoppedForAttendance(false);
    setAttendanceStopDetail(null);
    setReview((r) => ({ ...r, comments: {}, excluded: d.students.filter((s) => canonicalAttendance(s.attendance) === "absent").map((s) => s.student_id) }));
    // Load a run's draft once; a refetch of the same run must not wipe the teacher's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedRun]);

  const workIds = useMemo(() => [...new Set((draft?.students ?? []).flatMap((s) => s.work_ids))], [draft]);
  const records = useLessonRecords(lesson.data, workIds);
  const names = records.data?.names ?? {};
  // C4 (R7 Minor 3): the class list (who is enrolled, by name) is what Approve needs. Its state is said in words: never
  // "Ready to approve" while it loads or after its read failed, and a failed read is a failure with Try again.
  // C5 (R8 Minor 2): a failed read of the LESSON is its own state: the header says it once, with Try again; the rest of
  // the page waits for it in words, with no second retry, and never blames the class list for it.
  const classList: ClassListState = records.data ? "ready"
    : lesson.isError ? "lesson_failed"
      : records.isError ? "failed"
        : lesson.isSuccess && !lesson.data ? "no_lesson" : "loading";
  const retryClassList = () => { void records.refetch(); };
  const classListRetrying = !!records.isFetching;
  const photoUrl = useMemo(() => new Map((photos.data ?? []).map((p) => [p.id, p.url])), [photos.data]);

  const draftLoaded = !!draft, namesKnown = !!records.data;
  const edit = (fn: (d: Draft) => void) => {
    setTouched(true);
    setDraft((d) => { if (!d) return d; const c = structuredClone(d); fn(c); return c; });
  };
  const canEdit = teacherCan.data === true;
  const childTaps = useLessonChildTaps(sessionId);
  const savedTaps = childTaps.taps.data;
  // Taps made before this draft was built, or on another device: the draft's children take them in.
  useEffect(() => {
    if (!savedTaps || !draftLoaded || !namesKnown) return;
    setDraft((d) => d && { ...d, students: d.students.map((s) => (names[s.student_id] ? tapStudent(s, names[s.student_id], savedTaps[s.student_id] ?? []) : s)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedTaps, draftLoaded, namesKnown, loadedRun]);
  const tapChild = (studentId: string, taps: Tap[]) => {
    // A tap is an edit: an approval made elsewhere meanwhile must ask before it replaces this one.
    setTouched(true);
    childTaps.save.mutate({ studentId, taps }, { onError: () => toast.error(`The tap for ${names[studentId] ?? "this child"} was not saved. Tap again.`) });
  };
  const tapTargets = [...new Set([...(draft?.structures ?? []).map((x) => x.pattern), ...(draft?.words ?? []).map((x) => x.en)].map((x) => x.trim()).filter((x) => x && x.length <= 60))].slice(0, 8);
  const partChecks = draft ? checkBeforeApproval(draft.students, review.excluded, review.comments, names) : [];
  const withNothing = partChecks.filter((c) => c.nothing).map((c) => names[c.student_id] ?? "Child");
  const problems = draft ? approvalProblems(draft, review) : [];

  // C3: the two questions are named dialogs that stay open until the server has answered. A refusal is said there in
  // the house's words; the server's own message is kept here, for "Details" on the page.
  const [buildOpen, setBuildOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [buildFailure, setBuildFailure] = useState<{ detail: string | null } | null>(null);
  // Where the report stands: ONE decision for the region's first line and the phone's bar (C5, R8 Major 1 / Minor 2).
  // Whether the report was already approved is a read like any other (C7, R10 Major 2): until it has answered, or after it
  // failed, nothing offers Approve, because an approval then would replace what families see without saying so. A
  // refetch that fails keeps the answer it had.
  // C8 (R11 Major 1): "loading" is TanStack Query 5's `isPending` (no answer yet), which also covers a read paused while
  // offline (`isLoading` is false then, and the page read that as "ok"). A failed check before Approve is a failed read
  // too, whatever the page read earlier (`checkFailed`).
  const approvalRead: "ok" | "loading" | "failed" = approved.data ? "ok" : approved.isError ? "failed" : approved.isPending ? "loading" : "ok";
  const approvalKnown = approvalRead === "ok" && !checkFailed;
  const approvalChecking = checking || !!approved.isFetching;
  // The one retry of the check ("Check again"): a read made now, as the check before Approve is.
  const retryApproval = () => {
    if (checking) return;
    setChecking(true);
    readApprovalNow()
      .then(() => { setCheckFailed(false); })
      .catch(() => { checkFailedAt.current = Date.now(); setCheckFailed(true); })
      .finally(() => { setChecking(false); });
  };
  const approvedAtNow = approved.data?.approved_at ?? null;
  // A refusal over the approval read now (C9, R12 Minor 8): one made against an older approval no longer stands.
  const refusedNow = refusedFor(approvedAtNow);
  const L = lesson.data;
  const lessonRegisterHref = `/teacher/attendance?session=${sessionId}`;
  const liveAttendance = (records.data as { attendance?: { student_id: string; status: string }[] | null } | undefined)?.attendance ?? null;
  const attendanceDiff = useMemo(() => {
    if (!draft || !liveAttendance) return [];
    if (L && L.status !== "Held") return [];
    return diffDraftAttendance(draft, review, liveAttendance, records.data?.enrolled);
  }, [draft, review, liveAttendance, L, records.data?.enrolled]);
  const ATTENDANCE_DIFF_ID = "lr-attendance-diff";
  function showAttendanceDiff() {
    const box = document.getElementById(ATTENDANCE_DIFF_ID);
    if (!box) return;
    box.scrollIntoView({ block: "start", behavior: level === "full" ? "smooth" : "auto" });
    const btn = box.querySelector<HTMLElement>("button:not([disabled])");
    (btn ?? box).focus({ preventScroll: true });
  }
  const useTheRegister = () => {
    if (!draft || !liveAttendance) return;
    const next = applyRegisterToDraft(draft, review, liveAttendance, records.data?.enrolled,
      (s) => (names[s.student_id] ? tapStudent(s, names[s.student_id], savedTaps?.[s.student_id] ?? s.taps) : s));
    setTouched(true);
    setDraft(next.draft);
    setReview(next.review);
    setStoppedForAttendance(false);
    setAttendanceStopDetail(null);
    setApproveFailure(null);
  };
  // Everything the decision reads but the approval itself, so the check before Approve decides from the same inputs (it
  // passes `refused` for the approval it has just read).
  const readinessIn = {
    problems: problems.length, classList, refused: refusedNow, canEdit, edited: touched, draftAt, approvalRead, checkFailed,
    lessonStatus: L?.status ?? null,
  };
  const approvedHereNow = hereFor(approvedAtNow);
  // The strip says it could not check whether the report was approved (reportReadiness' failed check, or a failed read
  // with no approval in hand): the header chip says so too, never "not yet" beside it (C9, R12 Minor 3).
  const approvalUnchecked = (canEdit && checkFailed) || (approvalRead === "failed" && !approvedAtNow);
  const readiness = reportReadiness({ ...readinessIn, approvedAt: approvedAtNow, approvedHere: approvedHereNow });
  // The strip's notice: who approved meanwhile (C8), and that the page's own approval was not sent (C9, R12 Minor 2).
  // C10 (R13 Minor 2): without the time when the strip's title or sub-line already says it; (Minor 4) set once, whole:
  // only once the approver's name read has settled, and not while a stopped dialog is still leaving.
  const meanwhileWords = meanwhile && meanwhile.name !== undefined && !stopping
    ? meanwhileNotice({ at: meanwhile.at, by: meanwhile.by, me, name: meanwhile.name ?? null, said: [readiness.title, readiness.sub] })
    : null;
  const stripNotice = meanwhileWords && stoppedForApproval ? `${meanwhileWords} ${WORDS.nothingSent}` : meanwhileWords;
  // What approving again would do to the version families see (C7, R10 Major 2): "lost" when the page holds the AI's
  // draft, so the corrections made to the approved version are not in it.
  const replacing = approvalReplaces({ approvedAt: approvedAtNow, approvedHere: approvedHereNow });
  // Approved with nothing new on this page: nothing to approve (the strip, the bar and Approve and share offer none).
  const nothingNew = readiness.kind === "approved";
  // What the approve dialog says about the version families see, fixed when it opens: a successful approval changes the
  // answers above while the dialog closes, and its title, tone and lines must not change under the teacher's eyes. C8:
  // decided from the approval read just before it opened, and naming an approval made elsewhere meanwhile.
  const [dialogFor, setDialogFor] = useState<{ again: boolean; lost: boolean; approvedAt: string | null; meanwhile: string | null }>(
    { again: false, lost: false, approvedAt: null, meanwhile: null });

  const runBuild = async () => {
    const redo = !!approved.data;
    setBuildFailure(null);
    try {
      await buildDraft.mutateAsync(redo);
    } catch (e: unknown) {
      setBuildFailure({ detail: serverDetail(e) });
      throw new Error(WORDS.buildRefused);
    }
    // Said only once the server has answered that it started.
    toast.success("Building the draft. This takes a minute or two.");
  };

  // With a draft on the page, building again loses its edits: asked first. With none, there is nothing to lose.
  const onBuild = () => {
    if (draft) { setBuildOpen(true); return; }
    runBuild().catch(() => { /* said on the page (buildFailure) */ });
  };

  // Each child's part, written again from the lesson's voices, taps and mics as they are now (owner, 11 Dec 2026). The
  // saved draft is kept and only the children's parts change. The page then loads that run as it loads a rebuilt draft,
  // so edits made on this page go: asked first when there are any, and never otherwise (nothing to lose).
  const [childrenOpen, setChildrenOpen] = useState(false);
  const [childrenFailure, setChildrenFailure] = useState<{ detail: string | null } | null>(null);
  const [childrenRun, setChildrenRun] = useState<number | null>(null);
  const runChildren = async () => {
    setChildrenFailure(null);
    try {
      const started = await writeChildren.mutateAsync(!!approved.data);
      setChildrenRun(typeof started?.run === "number" ? started.run : null);
    } catch (e: unknown) {
      setChildrenFailure({ detail: serverDetail(e) });
      throw new Error(WORDS.childrenRefused);
    }
    // Said only once the server has answered that it started.
    toast.success("Writing the children's parts again. This takes about a minute.");
  };
  const onWriteChildren = () => {
    if (touched) { setChildrenOpen(true); return; }
    runChildren().catch(() => { /* said in Each child (childrenFailure) */ });
  };

  const onApprove = async () => {
    if (!draft || !sessionId || !records.data) return;
    // Nothing new since the approval: the page holds the AI's draft, and approving it would replace the corrected
    // report families see (C7, R10 Major 2). No control offers it; this holds even if one did. The same while it is not
    // known whether the report was already approved, and while it is being checked.
    if (nothingNew || !approvalKnown || checking) return;
    if (problems.length) { jumpTo(problems[0]); return; }
    if (L && L.status !== "Held") return;
    if (attendanceDiff.length) { showAttendanceDiff(); return; }
    // C8 (R11 Major 1): read the approval again NOW and decide the dialog from that answer, never from the one the page
    // opened with: an approval made elsewhere while this page was open must never be replaced behind the first-time
    // dialog. A check that fails opens no dialog and says so (approval_failed, with Check again).
    const shownAt = approvedAtNow;
    setChecking(true);
    let fresh: ApprovedReport | null;
    try {
      fresh = await readApprovalNow();
    } catch {
      checkFailedAt.current = Date.now();
      setCheckFailed(true);
      setChecking(false);
      return;
    }
    setCheckFailed(false);
    const freshAt = fresh?.approved_at ?? null;
    // A new approval time that is not this page's own approval was made elsewhere while the page was open.
    const elsewhere = freshAt && freshAt !== shownAt && !sameMoment(freshAt, ownAtRef.current) && !nextIsOwn.current
      ? { at: freshAt, by: fresh?.approved_by ?? null }
      : meanwhile && meanwhile.at === freshAt ? meanwhile : null;
    const here = elsewhere ? false : hereFor(freshAt);
    // A refusal stands only over the approval it was refused against (C9, R12 Minor 8): with a newer one read now, an
    // unedited draft has nothing to approve, and an edited one gets the replace dialog naming who approved it.
    const fresher = reportReadiness({ ...readinessIn, refused: refusedFor(freshAt), checkFailed: false, approvedAt: freshAt, approvedHere: here });
    if (fresher.kind !== "ready" && fresher.kind !== "changed" && fresher.kind !== "refused") {
      // Approved meanwhile and nothing on this page is newer: nothing to approve. The page now says so; the strip says who
      // approved it and when, and is brought into view, since the button pressed has gone.
      setChecking(false);
      if (elsewhere) showStrip();
      return;
    }
    const name = elsewhere && elsewhere.by !== me ? await readApproverName(elsewhere.by) : null;
    setChecking(false);
    const again = !!freshAt;
    // A refusal stays said until an approval goes through (C6, R9 Minor 7): the dialog opened from "Try again" says
    // "Try again" too, and the strip keeps "See why" while it is open.
    setDialogFor({
      again,
      lost: again && approvalReplaces({ approvedAt: freshAt, approvedHere: here }) === "lost",
      approvedAt: freshAt,
      meanwhile: elsewhere ? approvedMeanwhileWords({ at: elsewhere.at, by: elsewhere.by, me, name }) : null,
    });
    setStoppedForApproval(false);
    setApproveOpen(true);
  };

  /**
   * The approval moved while the dialog was open (C9, R12 Minor 2): nothing was sent. The dialog closes (its title and
   * button spoke of the approval it opened for, and pressing it again could only stop again), and once it has gone the
   * strip is brought into view with focus: who approved it and when, then "Nothing was sent." (said by its live region).
   * `newer` is the approval read just now. It is never this page's (the page has sent nothing since the dialog opened),
   * so it is said as made elsewhere whatever the page was waiting for. Without one the page could not see what changed:
   * it says it could not check (nothing was sent), with Check again, so the dialog never closes on nothing said.
   * Awaited by confirmApprove: the dialog stays open, busy ("Approving…"), until the approver's name is read.
   */
  const stopForApproval = async (newer: { at: string; by: string | null } | null, detail: string | null = null): Promise<void> => {
    nextIsOwn.current = false;
    // C10 (R13 Minor 4): the notice waits for the dialog to leave and for the approver's name, then appears once, whole,
    // with "Nothing was sent." (it used to appear under the open dialog, hidden from screen readers, and then gain only
    // "Nothing was sent.", which an assistive technology could speak alone). `stopping` holds it from here, also against
    // the page's own reading of the new approval (its effect) while the dialog is open.
    setStopping(true);
    if (newer) {
      // C11 (R14-LI-AUTH Minor 5): who approved is read while the dialog is still open and says "Approving…" (the same
      // read as the dialog's own, at most about 4 s, then "another teacher of this class or an admin"), so the dialog
      // closes onto the whole notice: the strip no longer took focus and then waited up to 4 s to say why.
      learnMeanwhile(newer, await nameOf(newer.by));
    } else { checkFailedAt.current = Date.now(); setCheckFailed(true); }
    afterDialogClosed(() => {
      // One change: who approved, "Nothing was sent." and the strip's state; focus only once that is on the page.
      flushSync(() => {
        setStoppedForApproval(true);
        setStopDetail(detail);
        setStopping(false);
      });
      showStrip();
    });
  };

  const confirmApprove = async () => {
    if (!draft || !sessionId || !records.data) throw new Error(WORDS.notReady);
    // C8 (R11 Major 1): once more just before the approval goes out, since the dialog may have stood open while someone
    // else approved. Its words were decided from the approval it read; anything newer stops here, before anything is sent.
    let latest: ApprovedReport | null;
    try {
      latest = await readApprovalNow();
    } catch {
      throw new Error(WORDS.checkFailedInDialog);
    }
    const latestAt = latest?.approved_at ?? null;
    if (!sameMoment(latestAt, dialogFor.approvedAt)) {
      // Nothing is sent. Approved again elsewhere: the dialog closes and the strip names who (the read above put the new
      // approval in the page's cache). No approval at all any more: nothing to name, so the dialog says it and stays.
      if (!latestAt) throw new Error(WORDS.approvalGoneInDialog);
      await stopForApproval({ at: latestAt, by: latest?.approved_by ?? null });
      return;
    }
    const args = buildApproval(draft, review, {
      sessionId, enrolled: records.data.enrolled, workOwner: records.data.workOwner,
      lessonPhotoIds: (photos.data ?? []).map((p) => p.id), model: row?.model ?? null,
    });
    // While it is under way no new approval time is judged (it may be this page's own). The database is told which approval
    // the page just read, exactly as it came (the guard, the lead's addition): it refuses if that is no longer the one.
    setApproving(true);
    let sent: ApprovalSent;
    try {
      sent = await approve.mutateAsync({ args, expectedApprovedAt: latest?.approved_at ?? null });
    } catch (e: unknown) {
      setApproving(false);
      if (isApprovalChanged(e)) {
        // Approved elsewhere since the page read it (the guard's refusal, 40001 or PT409); nothing was written. Read the
        // approval anew so the strip says who approved it and when, and never send it again on its own: the teacher
        // decides, from what the next Approve opens. The dialog closes either way (C9, R12 Minor 2); when the newer approval
        // cannot be read (a failed read, or one that still shows the approval the page sent against), the page says it
        // could not check (nothing was sent), with Check again.
        let again: ApprovedReport | null = null;
        let reread = false;
        try {
          again = await readApprovalNow();
          reread = true;
        } catch { /* said below: could not check */ }
        const againAt = again?.approved_at ?? null;
        await stopForApproval(reread && againAt && !sameMoment(againAt, latestAt) ? { at: againAt, by: again?.approved_by ?? null } : null, serverDetail(e));
        return;
      }
      if (isAttendanceChanged(e)) {
        const detail = serverDetail(e);
        let refreshed = false;
        try {
          const readNow = (records as { readAttendanceNow?: () => Promise<unknown> }).readAttendanceNow;
          if (readNow) await readNow();
          else await records.refetch();
          refreshed = true;
        } catch { /* fall through to refusal state if register could not be re-read */ }
        if (refreshed) {
          setStoppedForAttendance(true);
          setAttendanceStopDetail(detail);
          afterDialogClosed(() => {
            showAttendanceDiff();
          });
          return;
        }
      }
      // The refusal is kept with the approval it was sent against (C9, R12 Minor 8).
      setApproveFailure({ detail: serverDetail(e), approvedAt: latestAt });
      throw new Error(WORDS.approveRefused);
    }
    // This page's own approval time: the guard answers it; an answer without it is read now (else the next new one is).
    let mine = sent?.approved_at ?? null;
    if (!mine) {
      try { mine = (await readApprovalNow())?.approved_at ?? null; } catch { mine = null; }
    }
    ownAtRef.current = mine;
    nextIsOwn.current = !mine;
    setOwnAt(mine);
    setApproving(false);
    toast.success("Report approved and shared with families. Downloading every child's report…");
    // What families see now is this page's version, every change made here included.
    setTouched(false);
    setApprovedHere(true);
    setMeanwhile(null);
    setStoppedForApproval(false);
    setStopping(false);
    setStoppedForAttendance(false);
    setAttendanceStopDetail(null);
    setApproveFailure(null);
    // As soon as it is approved, fetch every child's PDF in one zip.
    void download.run(sessionId);
  };

  // What the approval would send, counted from buildApproval's own arguments while the dialog is open.
  const approvalLines = useMemo(() => {
    if (!approveOpen || !draft || !records.data) return null;
    const args = buildApproval(draft, review, {
      sessionId, enrolled: records.data.enrolled, workOwner: records.data.workOwner,
      lessonPhotoIds: (photos.data ?? []).map((p) => p.id), model: row?.model ?? null,
    });
    return approvalSummary({
      children: args.p_students.length,
      leftOut: Math.max(0, new Set(draft.students.map((s) => s.student_id)).size - args.p_students.length),
      photos: args.p_photo_ids.length,
      // The due date goes out exactly when the review holds one (buildApproval adds it only then).
      quiz: args.p_quiz
        ? { questions: Array.isArray(args.p_quiz.questions) ? args.p_quiz.questions.length : 0, due: review.quiz.due_date || null }
        : null,
      again: dialogFor.again,
      // The page holds the AI's draft: the corrections made to the approved version go (C7, R10 Major 2).
      lostCorrections: dialogFor.lost,
      approvedAt: dialogFor.approvedAt,
      // Approved elsewhere while the page was open: who and when, first (C8, R11 Major 1).
      meanwhile: dialogFor.meanwhile,
    });
  }, [approveOpen, draft, review, records.data, photos.data, row?.model, sessionId, dialogFor]);

  /** Take the teacher to where a problem is fixed, and put focus on the first field there. */
  function jumpTo(problem: string) {
    const target = problemTarget(problem);
    const section = target ? document.getElementById(FIX_ID[target.part]) : document.getElementById("lr-approve");
    if (!section) return;
    const scope = target?.question ? document.getElementById(`lr-quiz-q${target.question}`) ?? section : section;
    // A field first, never the section's own switch (the quiz's "Set it" tick is a button in its header): a key
    // pressed after the jump must not turn the quiz off.
    const field = target?.part === "lesson"
      ? scope.querySelector<HTMLElement>('textarea[aria-label="Summary"]')
      : target?.part === "children"
        ? scope.querySelector<HTMLElement>("[data-undecided] button:not([disabled])")
        : scope.querySelector<HTMLElement>('input:not([disabled]):not([type="hidden"]):not([aria-hidden="true"]), textarea:not([disabled])')
          ?? scope.querySelector<HTMLElement>("[data-add-item]:not([disabled])");
    scope.scrollIntoView({ block: "start", behavior: level === "full" ? "smooth" : "auto" });
    field?.focus({ preventScroll: true });
  }

  const draftStale = row?.status === "building" && isDraftBuildStale(row.started_at);
  const building = buildDraft.isPending || writeChildren.isPending || (row?.status === "building" && !draftStale);
  // The run under way is the children's parts only (started from this page), so the page says that and not "the draft".
  const childrenRunning = writeChildren.isPending || (row?.status === "building" && childrenRun !== null && row.run === childrenRun);
  // How the children's parts were written, and what the recording has learnt since (voices named, mics added, the mic
  // board): only the lesson's own teacher can read that, so for anyone else nothing is said.
  const childrenMeta = useMemo(() => (draft ? readChildrenMeta(draft.sources) : null), [draft]);
  const partsFreshness = useChildPartsFreshness(sessionId, loadedRun, onReport && !!childrenMeta);
  const staleParts = childrenMeta ? staleReasons(childrenMeta.at, partsFreshness.data ?? null) : [];

  // The lesson's set-up: what it covered and its photos (staff only). With no draft they come first, because photos go
  // in before Build; with a draft they follow it, so the region opens with the report's state (C5, R8 Major 1).
  const setup = L ? (
    <>
      <EditorSection title="What this lesson covered" staff divided={!!draft}>
        <LessonPlanPicker sessionId={sessionId} classId={L.class_id} date={L.date} canEdit={canEdit} />
      </EditorSection>
      <EditorSection title="Lesson photos" staff>
        <LessonPhotoCapture sessionId={sessionId} classId={L.class_id} />
      </EditorSection>
    </>
  ) : null;

  // The strip's next action. On a desktop Approve and the class list's retry stand here (an OUTLINE Approve: the
  // region's one filled button stays at the end of the draft, after it has been read, C5 review). Below `lg` the
  // approval bar holds them; it pins to the bottom of the screen from the first phone screen on, so the strip no longer
  // carries "Go to Approve" (C7, R10 Minor 8: Approve was offered two ways). After a refusal, "See why" goes to Approve
  // and share, where the error and its details are (R9 Minor 7). An approved report with nothing new offers nothing
  // (C7, R10 Major 2).
  const smoothJump = level === "full";
  const goToApprove = () => { goToSection(APPROVE_SECTION_ID, smoothJump); };
  /** Bring the strip into view with focus on it (the check before Approve found the report approved meanwhile). */
  function showStrip() {
    const strip = document.getElementById(READINESS_ID);
    if (!strip) return;
    strip.scrollIntoView({ block: "start", behavior: smoothJump ? "smooth" : "auto" });
    if (!strip.hasAttribute("tabindex")) strip.setAttribute("tabindex", "-1");
    strip.classList.add(...FOCUS.split(" ").filter(Boolean));
    strip.focus({ preventScroll: true });
  }
  const pressApprove = () => { void onApprove(); };
  const stripApprove = (
    <div className="hidden lg:block">
      <ApproveButton outline again={!!approved.data} retry={readiness.kind === "refused"} busy={!!approve.isPending} checking={checking}
        disabled={classList !== "ready" || !approvalKnown} onClick={pressApprove} />
    </div>
  );
  const readinessAction: ReactNode = !canEdit ? null : readiness.kind === "fix" ? (
    // Below `lg` the bar's "Show me" is the one way to the first problem (C8, R11 Minor 4: "Show me the first" and "Show
    // me" on one phone screen).
    <QuietAction className="hidden lg:inline-flex" onClick={() => jumpTo(problems[0])}>Show me the first</QuietAction>
  ) : readiness.kind === "refused" ? (
    // Desktop only, as its Try again (C9, R12 Minor 4: "See why" twice on one phone screen): below `lg` the bar's "See
    // why" and Try again are the one way on.
    <span className="hidden flex-wrap items-center gap-x-3 gap-y-1 lg:flex">
      {stripApprove}
      <QuietAction onClick={goToApprove}>See why</QuietAction>
    </span>
  ) : readiness.kind === "ready" || readiness.kind === "changed" ? (
    stripApprove
  ) : readiness.kind === "list_failed" ? (
    <Button type="button" variant="outline" className="hidden lg:inline-flex" onClick={retryClassList} disabled={classListRetrying} aria-busy={classListRetrying || undefined}>
      {classListRetrying ? "Trying again…" : "Load the class list again"}
    </Button>
  ) : readiness.kind === "approval_failed" ? (
    // Below `lg` the bar holds the same retry, under the same name (C8, R11 Minor 4).
    <CheckAgainButton className="hidden lg:inline-flex" busy={approvalChecking} onClick={retryApproval} />
  ) : readiness.kind === "register_unsaved" ? (
    <Button asChild variant="outline" className="hidden lg:inline-flex">
      <Link to={lessonRegisterHref}>Mark attendance</Link>
    </Button>
  ) : null;

  // The region the workspace opens on.
  const editor = (
    <div className="space-y-8">
      {/* C8 (R11 Minor 1): the block the phone's approval bar is sticky in, from the strip to the end of the draft. Inside
          the draft's fieldset the bar's sticky box could not rise above the draft's top + 32 px, so on the first phone
          screen of an approved, rebuilt or refused report its words and button were below the screen. Here it pins from
          the first screen in every state, and still settles at the draft's end (the block ends after Approve and share). */}
      <div className="space-y-8" data-approval-scope="">
      {draft ? <ReadinessStrip readiness={readiness} action={readinessAction} notice={stripNotice} noticeDetail={stoppedForApproval ? stopDetail : null} /> : setup}

      {draft && attendanceDiff.length > 0 && (
        <div id={ATTENDANCE_DIFF_ID} role="alert" tabIndex={-1}
          className="flex flex-wrap items-start justify-between gap-4 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
          <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
            <div className="min-w-0 space-y-1.5">
              <p className="font-medium">
                {attendanceDiff.length === 1
                  ? "1 child's attendance changed on the register since this draft."
                  : `${attendanceDiff.length} children's attendance changed on the register since this draft.`}
                {stoppedForAttendance ? ` ${WORDS.nothingSent}` : ""}
              </p>
              <ul className="space-y-0.5">
                {attendanceDiff.map((item) => (
                  <li key={item.student_id}>
                    <span className={cn(NAME, "font-medium")}>{names[item.student_id] || "Child"}</span>{": "}
                    <span>{item.from}</span>{" to "}<span>{item.to}</span>
                  </li>
                ))}
              </ul>
              {stoppedForAttendance && <ServerDetails detail={attendanceStopDetail} />}
            </div>
          </div>
          {canEdit && (
            <Button type="button" variant="outline" size="sm" onClick={useTheRegister} disabled={approve.isPending}>
              Use the register
            </Button>
          )}
        </div>
      )}

      {buildFailure && (
        <ErrorState title={WORDS.buildFailedTitle}
          body={<><p>{WORDS.buildFailedBody}</p><ServerDetails detail={buildFailure.detail} /></>}
          onRetry={canEdit ? onBuild : undefined} retrying={building} retryingLabel="Starting the draft…" />
      )}

      {draftRow.isLoading ? (
        <div className="space-y-6 border-t border-hec-line pt-6">
          <SkeletonText heading lines={3} label="Loading this lesson's draft" />
          <SkeletonText heading lines={4} />
        </div>
      ) : draftRow.error ? (
        <ErrorState title="The lesson draft could not be loaded" body="Nothing was changed. The report families see is not affected."
          onRetry={() => void draftRow.refetch()} retrying={draftRow.isFetching} />
      ) : row?.status === "building" && draftStale ? (
        <ErrorState title="The draft timed out"
          body={(
            <>
              <p className="text-hec-danger">The previous build did not finish within 10 minutes (likely killed by the server's 150-second limit).</p>
              <p>Nothing reached families. {canEdit ? "Click Build again to start a fresh draft." : "The class's teacher can build it again."}</p>
              {isAdmin ? (
                <div className="pt-1">
                  <Button asChild variant="outline" size="sm" className="min-h-hec-target">
                    <Link to="/admin?tab=llm-models">Open LLM models</Link>
                  </Button>
                </div>
              ) : null}
            </>
          )}
          onRetry={canEdit ? onBuild : undefined} retrying={buildDraft.isPending} retryLabel="Build again" retryingLabel="Starting the draft…" />
      ) : row?.status === "building" ? (
        <div role="status" aria-live="polite" aria-busy="true"
          className="flex items-start gap-3 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-small text-hec-ink">
          <Hourglass aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" />
          <span>{childrenRunning
            ? "Writing the children's parts again from the lesson's voices, taps and mics. This takes about a minute; this page updates by itself."
            : "Building the draft from the lesson's transcript, photos, work and records. This takes a minute or two; this page updates by itself."}</span>
        </div>
      ) : row?.status === "failed" && !draft ? (() => {
        const parsed = parseDraftError(row.error);
        const showLlmLink = isAdmin && !!parsed && (
          parsed.kind === "deprecated_model" || parsed.kind === "auth" || parsed.kind === "no_key" || parsed.kind === "rate_limit" || parsed.kind === "timeout"
        );
        return (
          <ErrorState title="The draft could not be built"
            body={(
              <>
                {parsed ? <p className="text-hec-danger">{parsed.summary}</p> : null}
                <p>Nothing reached families. {parsed ? parsed.action : canEdit ? "Build it again; if it keeps failing, tell the office." : "The class's teacher can build it again."}</p>
                {showLlmLink ? (
                  <div className="pt-1">
                    <Button asChild variant="outline" size="sm" className="min-h-hec-target">
                      <Link to="/admin?tab=llm-models">Open LLM models</Link>
                    </Button>
                  </div>
                ) : null}
                <ServerDetails detail={row.error} />
              </>
            )}
            onRetry={canEdit ? onBuild : undefined} retrying={building} retryLabel="Build again" retryingLabel="Starting the draft…" />
        );
      })() : !row ? (
        <p className="border-t border-hec-line pt-6 text-hec-small text-hec-ink-soft">
          {canEdit ? "No draft yet. Add photos of the board and materials, then press Build report." : "No draft yet. The class's teacher builds and approves the report."}
        </p>
      ) : null}

      {childTaps.taps.isError && (draft || records.data?.enrolled?.length) ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-hec-small text-hec-ink">
          <span className="min-w-0">What was tapped for each child could not be loaded, so the buttons under each child are off.</span>
          <Button type="button" size="sm" variant="outline" disabled={childTaps.taps.isFetching} onClick={() => void childTaps.taps.refetch()}>Try again</Button>
        </div>
      ) : null}

      {!draft && records.data?.enrolled?.length && savedTaps ? (
        <EditorSection title="What did each child do?" staff>
          <ul className="divide-y divide-hec-line">
            {records.data.enrolled.map((id) => (
              <li key={id} className="space-y-2 py-3">
                <p className={cn(NAME, "font-medium text-hec-ink")}>{names[id] || "Child"}</p>
                <ChildTaps name={names[id] || "Child"} taps={savedTaps[id] ?? []} targets={[]} hasGoal={false} onChange={(t) => tapChild(id, t)} />
              </li>
            ))}
          </ul>
        </EditorSection>
      ) : null}

      {draft && row?.status === "failed" && (() => {
        const parsed = parseDraftError(row.error);
        const showLlmLink = isAdmin && !!parsed && (
          parsed.kind === "deprecated_model" || parsed.kind === "auth" || parsed.kind === "no_key" || parsed.kind === "rate_limit" || parsed.kind === "timeout"
        );
        return (
          <div role="alert" className="flex items-start gap-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
            <div className="min-w-0 space-y-1">
              <p className="font-medium">The last rebuild failed. This is the earlier draft, with your edits.</p>
              {parsed ? <p className="text-hec-danger">{parsed.summary}</p> : null}
              {parsed?.action ? <p>{parsed.action}</p> : null}
              {showLlmLink ? (
                <div className="pt-1">
                  <Button asChild variant="outline" size="sm" className="min-h-hec-target">
                    <Link to="/admin?tab=llm-models">Open LLM models</Link>
                  </Button>
                </div>
              ) : null}
              <ServerDetails detail={row.error} />
            </div>
          </div>
        );
      })()}

      {draft && (
        <fieldset disabled={!canEdit || approve.isPending} aria-label="The lesson report draft" className="min-w-0 space-y-8">
          <Sources draft={draft} model={row?.model ?? null} toApprove={canEdit && !nothingNew} />

          <EditorSection id={FIX_ID.lesson} title="The lesson">
            <div className="grid gap-3 sm:grid-cols-2">
              <Labelled label="Title"><Input value={draft.lesson.title} aria-label="Title" onChange={(e) => edit((d) => { d.lesson.title = e.target.value; })} /></Labelled>
              <Labelled label="Title in Vietnamese"><Input value={draft.lesson.title_vi} aria-label="Title in Vietnamese" onChange={(e) => edit((d) => { d.lesson.title_vi = e.target.value; })} /></Labelled>
              <Labelled label="Summary"><Textarea rows={4} value={draft.lesson.summary} aria-label="Summary" onChange={(e) => edit((d) => { d.lesson.summary = e.target.value; })} /></Labelled>
              <Labelled label="Summary in Vietnamese"><Textarea rows={4} value={draft.lesson.summary_vi} aria-label="Summary in Vietnamese" onChange={(e) => edit((d) => { d.lesson.summary_vi = e.target.value; })} /></Labelled>
            </div>
          </EditorSection>

          <EditorSection id={FIX_ID.objectives} title="Objectives (2-4)">
            {draft.objectives.length > 0 ? (
              <ul className="divide-y divide-hec-line border-y border-hec-line">
                {draft.objectives.map((o, i) => (
                  <li key={i} className="space-y-2 py-3">
                    {/* Below `lg` the two fields have the whole row, Met and Remove under them; each is two lines tall
                        and the labels stay on one line, so neither is cut to a few words on a tablet and both start
                        at the same height (C7, R10 Minor 1: "Name six sea a" at 768). */}
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="grid min-w-0 flex-1 basis-full items-start gap-3 sm:grid-cols-2 lg:basis-64">
                        <Labelled label="Objective"><Textarea rows={2} value={o.text} aria-label={`Objective, number ${i + 1}`} onChange={(e) => edit((d) => { d.objectives[i].text = e.target.value; })} /></Labelled>
                        <Labelled label="Objective in Vietnamese"><Textarea rows={2} value={o.text_vi} aria-label={`Objective in Vietnamese, number ${i + 1}`} onChange={(e) => edit((d) => { d.objectives[i].text_vi = e.target.value; })} /></Labelled>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <span aria-hidden="true" className="block text-hec-caption font-medium text-hec-ink-soft">Met</span>
                        <Select value={o.met} onValueChange={(v) => edit((d) => { d.objectives[i].met = v as Met; })}>
                          <SelectTrigger className="w-32" aria-label={`Met, objective ${i + 1}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{MET.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Remove objective ${i + 1}`} onClick={() => edit((d) => { d.objectives.splice(i, 1); })}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </Button>
                    </div>
                    {o.evidence && (
                      <p className="flex items-start gap-2 text-hec-caption text-hec-ink-soft">
                        <Lock aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span><span className="font-medium">Evidence (staff only):</span> {o.evidence}</span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-hec-small text-hec-ink-soft">No objectives in this draft.</p>
            )}
            {draft.objectives.length < 4 && (
              <Button type="button" variant="outline" size="sm" className="mt-3" data-add-item onClick={() => edit((d) => { d.objectives.push({ text: "", text_vi: "", met: "unknown", evidence: "" }); })}>
                <Plus aria-hidden="true" className="h-4 w-4" /> Add objective
              </Button>
            )}
          </EditorSection>

          <EditorSection title="What was taught">
            <ListEditor items={draft.taught} blank={{ topic: "", detail: "", detail_vi: "" }} itemName="topic"
              fields={[{ key: "topic", label: "Topic" }, { key: "detail", label: "Detail", area: true }, { key: "detail_vi", label: "Chi tiết", area: true }]}
              onChange={(v) => edit((d) => { d.taught = v; })} />
          </EditorSection>
          <EditorSection title="Words">
            <ListEditor items={draft.words} blank={{ en: "", vi: "", example: "" }} itemName="word"
              fields={[{ key: "en", label: "Word" }, { key: "vi", label: "Tiếng Việt" }, { key: "example", label: "Example" }]}
              onChange={(v) => edit((d) => { d.words = v; })} />
          </EditorSection>
          <EditorSection title="Structures">
            <ListEditor items={draft.structures} blank={{ pattern: "", example: "" }} itemName="structure"
              fields={[{ key: "pattern", label: "Pattern" }, { key: "example", label: "Example" }]}
              onChange={(v) => edit((d) => { d.structures = v; })} />
          </EditorSection>
          <EditorSection title="Activities">
            <ListEditor items={draft.activities} blank={{ name: "", description: "", description_vi: "" }} itemName="activity"
              fields={[{ key: "name", label: "Activity" }, { key: "description", label: "Description", area: true }, { key: "description_vi", label: "Mô tả", area: true }]}
              onChange={(v) => edit((d) => { d.activities = v; })} />
          </EditorSection>

          <EditorSection title="Gaps and misconceptions" staff>
            {draft.gaps.length === 0 ? (
              <p className="text-hec-small text-hec-ink-soft">None found in the evidence.</p>
            ) : (
              <ul className="divide-y divide-hec-line border-y border-hec-line">
                {draft.gaps.map((g, i) => (
                  <li key={i} className="space-y-3 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="neutral" icon={null}>{g.kind}</StatusBadge>
                      <StatusBadge tone="neutral" icon={null}>{g.who === "class" ? "most of the class" : "some children"}</StatusBadge>
                      <Button type="button" className="ml-auto" variant="ghost" size="icon" aria-label={`Remove gap ${i + 1}`} onClick={() => edit((d) => { d.gaps.splice(i, 1); })}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </Button>
                    </div>
                    <Labelled label="Issue"><Input value={g.issue} aria-label={`Issue, gap ${i + 1}`} onChange={(e) => edit((d) => { d.gaps[i].issue = e.target.value; })} /></Labelled>
                    {g.evidence.length > 0 && (
                      <ul className="space-y-1 border-l-2 border-hec-line pl-3 text-hec-small text-hec-ink">
                        {g.evidence.map((e, j) => (
                          <li key={j} className="flex gap-3"><Moment t={e.t} /><span className="min-w-0 break-words">“{e.quote}”</span></li>
                        ))}
                      </ul>
                    )}
                    <Labelled label="Suggestion for next time">
                      <Textarea rows={2} value={g.suggestion} aria-label={`Suggestion for next time, gap ${i + 1}`} onChange={(e) => edit((d) => { d.gaps[i].suggestion = e.target.value; })} />
                    </Labelled>
                  </li>
                ))}
              </ul>
            )}
          </EditorSection>

          <EditorSection title="Class focus, for families">
            <ListEditor items={draft.class_focus} blank={{ en: "", vi: "" }} fields={EN_VI} itemName="focus"
              onChange={(v) => edit((d) => { d.class_focus = v; })} max={6} />
          </EditorSection>

          <EditorSection id={FIX_ID.children} title="Each child" note="A family sees only their own child's part. Untick a child to leave them out."
            // Beside the heading from `sm` up. On a phone the heading's row has no room for it (the heading was squeezed
            // into a column a few words wide), so there it is the section's first row.
            action={canEdit ? <span className="hidden sm:block"><WriteChildPartsButton busy={building} running={childrenRunning} onClick={onWriteChildren} /></span> : undefined}>
            {canEdit ? (
              <div className="mb-3 sm:hidden"><WriteChildPartsButton busy={building} running={childrenRunning} onClick={onWriteChildren} /></div>
            ) : null}
            <ChildPartsStatus meta={childrenMeta} freshness={partsFreshness.data ?? null} stale={staleParts} canEdit={canEdit} failure={childrenFailure}
              onRetry={onWriteChildren} retrying={childrenRunning} />
            {classList === "failed" ? (
              <ErrorState className="mb-4" title="The class list could not be loaded"
                body="Children show as “Child” until it loads, and the report cannot be approved without it. Nothing was sent to families."
                onRetry={retryClassList} retrying={classListRetrying} />
            ) : classList === "loading" ? (
              <p role="status" aria-live="polite" className="mb-3 flex items-center gap-2 text-hec-small text-hec-ink-soft">
                <Hourglass aria-hidden="true" className="h-4 w-4 shrink-0" />
                Loading the class list: the children's names follow.
              </p>
            ) : classList === "lesson_failed" ? (
              // The lesson's own read failed: said once, with Try again, in the page header (C5, R8 Minor 2). Nothing is
              // loading, so no hourglass: the names wait for that Try again (C6, R9 Minor 2).
              <p className="mb-3 flex items-center gap-2 text-hec-small text-hec-ink-soft">
                <ArrowUp aria-hidden="true" className="h-4 w-4 shrink-0" />
                The children's names need the lesson's details: press Try again at the top of the page.
              </p>
            ) : null}
            <ul className="divide-y divide-hec-line border-y border-hec-line">
              {draft.students.map((s, i) => {
                const included = !review.excluded.includes(s.student_id);
                const name = names[s.student_id] || "Child";
                const absent = /^absent$/i.test(s.attendance ?? "") || canonicalAttendance(s.attendance) === "absent";
                const undecided = s.name_moments.filter((m) => !m.decision).length;
                return (
                  <li key={s.student_id} className="space-y-3 py-4">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <TickLabel checked={included} label={`Include ${name}`}
                        onChange={(v) => changeReview((r) => ({ ...r, excluded: v ? r.excluded.filter((x) => x !== s.student_id) : [...r.excluded, s.student_id] }))}>
                        <span className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{name}</span>
                      </TickLabel>
                      {s.attendance ? (
                        // Absent in red with its word (as in What was recorded); every other mark neutral.
                        <StatusBadge tone={absent ? "danger" : "neutral"} icon={absent ? undefined : null}>{s.attendance}</StatusBadge>
                      ) : null}
                      <StatusBadge tone="brass" icon={null}>{s.points} pts</StatusBadge>
                      {s.work_ids.length > 0 && <StatusBadge tone="neutral" icon={null}>{s.work_ids.length} {s.work_ids.length === 1 ? "piece" : "pieces"} of work</StatusBadge>}
                      {!included && <span className="text-hec-caption text-hec-ink-soft">Left out: this family gets no part.</span>}
                    </div>
                    {/* A child left out may still have lines tied to them ("marked absent, but ..."): said here, staff only. */}
                    {!included && s.evidence?.note ? <p className="text-hec-caption text-hec-ink">{s.evidence.note}</p> : null}
                    {included && (
                      <>
                        <ChildTaps name={name} taps={savedTaps?.[s.student_id] ?? s.taps} targets={tapTargets} hasGoal={!!s.tap_context?.last_focus}
                          disabled={absent || !savedTaps} onChange={(t) => tapChild(s.student_id, t)} />
                        {partChecks.filter((c) => c.student_id === s.student_id).map((c) => (
                          <p key="check" className="text-hec-small text-hec-ink">{c.nothing ? `Nothing here says what ${name} did. Tap one thing above.` : ""} {c.problems.map((p) => PROBLEM_WORDS[p]).join(" ")}</p>
                        ))}
                        {/* Every spoken name starts with the visible label and names the child (C4, R7 Minor 5). */}
                        <div className="grid gap-3 sm:grid-cols-2">
                          {/* A highlight with the child's own words runs to a few sentences: the field grows with its text
                              where the browser can (field-sizing), and scrolls as before where it cannot. */}
                          <Labelled label="Highlight"><Textarea rows={2} className={GROWS} value={s.highlight} aria-label={`Highlight, ${name}`} onChange={(e) => edit((d) => { d.students[i].highlight = e.target.value; })} /></Labelled>
                          <Labelled label="Highlight in Vietnamese"><Textarea rows={2} className={GROWS} value={s.highlight_vi} aria-label={`Highlight in Vietnamese, ${name}`} onChange={(e) => edit((d) => { d.students[i].highlight_vi = e.target.value; })} /></Labelled>
                          <Labelled label="Moving forward"><Textarea rows={2} className={GROWS} value={s.progress} aria-label={`Moving forward, ${name}`} onChange={(e) => edit((d) => { d.students[i].progress = e.target.value; })} /></Labelled>
                          <Labelled label="Moving forward in Vietnamese"><Textarea rows={2} className={GROWS} value={s.progress_vi} aria-label={`Moving forward in Vietnamese, ${name}`} onChange={(e) => edit((d) => { d.students[i].progress_vi = e.target.value; })} /></Labelled>
                          <Labelled label="Focus next"><Textarea rows={2} className={GROWS} value={s.focus_next} aria-label={`Focus next, ${name}`} onChange={(e) => edit((d) => { d.students[i].focus_next = e.target.value; })} /></Labelled>
                          <Labelled label="Focus next in Vietnamese"><Textarea rows={2} className={GROWS} value={s.focus_next_vi} aria-label={`Focus next in Vietnamese, ${name}`} onChange={(e) => edit((d) => { d.students[i].focus_next_vi = e.target.value; })} /></Labelled>
                          <Labelled label="At home"><Textarea rows={2} className={GROWS} value={s.home} aria-label={`At home, ${name}`} onChange={(e) => edit((d) => { d.students[i].home = e.target.value; })} /></Labelled>
                          <Labelled label="At home in Vietnamese"><Textarea rows={2} className={GROWS} value={s.home_vi} aria-label={`At home in Vietnamese, ${name}`} onChange={(e) => edit((d) => { d.students[i].home_vi = e.target.value; })} /></Labelled>
                        </div>
                        {s.evidence ? (
                          <ChildPartEvidence evidence={s.evidence} name={name} highlight={s.highlight} canAdd={canEdit && !!names[s.student_id]}
                            onAdd={(text) => edit((d) => { Object.assign(d.students[i], addLine(d.students[i], names[s.student_id] ?? "", text)); })} />
                        ) : null}
                        <Labelled label="Your comment for this family">
                          <Textarea rows={2} value={review.comments[s.student_id] ?? ""} aria-label={`Your comment for this family, ${name}`}
                            onChange={(e) => changeReview((r) => ({ ...r, comments: { ...r.comments, [s.student_id]: e.target.value } }))} />
                        </Labelled>
                        {s.name_moments.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-hec-small font-semibold text-hec-ink">Name suggestions</h3>
                              <StaffOnly />
                              {undecided > 0 && <StatusBadge tone="warn">{undecided} to decide</StatusBadge>}
                            </div>
                            <ul className="divide-y divide-hec-line">
                              {s.name_moments.map((m, j) => (
                                <li key={j} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 text-hec-small"
                                  data-undecided={m.decision ? undefined : ""}>
                                  <Moment t={m.t} />
                                  <span className={cn("min-w-0 flex-1 basis-48 break-words", m.decision === "deleted" ? "text-hec-ink-soft line-through" : "text-hec-ink")}>
                                    “{m.quote}”{m.why ? <span className="text-hec-ink-soft"> - {m.why}</span> : null}
                                  </span>
                                  {m.decision ? (
                                    <span className="sr-only">{m.decision === "accepted" ? "Accepted." : "Deleted."}</span>
                                  ) : null}
                                  <span className="flex gap-2">
                                    {/* An accepted suggestion is a pressed OUTLINE with a tick on a leaf tint, not an ink fill
                                        (C4, R7 Minor 4): Approve stays the region's one filled button. Each is named by its
                                        moment and child (R7 Minor 5). */}
                                    <Button type="button" size="sm" variant="outline" aria-pressed={m.decision === "accepted"}
                                      aria-label={`Accept the name suggestion ${momentWords(m.t)} for ${name}`}
                                      className={cn(m.decision === "accepted" && "border-hec-leaf bg-hec-leaf-tint text-hec-leaf hover:bg-hec-leaf-tint")}
                                      onClick={() => edit((d) => { d.students[i].name_moments[j].decision = "accepted"; })}>
                                      <Check aria-hidden="true" className="h-4 w-4" />Accept
                                    </Button>
                                    <Button type="button" size="sm" variant={m.decision === "deleted" ? "destructive-quiet" : "outline"} aria-pressed={m.decision === "deleted"}
                                      aria-label={`Delete the name suggestion ${momentWords(m.t)} for ${name}`}
                                      onClick={() => edit((d) => { d.students[i].name_moments[j].decision = "deleted"; })}>
                                      <X aria-hidden="true" className="h-4 w-4" />Delete
                                    </Button>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </EditorSection>

          {draft.speaking && (
            <EditorSection title="Speaking at the end of the lesson" staff
              note={<>From <span className="tabular-nums">{mmss(draft.speaking.from_s)}</span> to <span className="tabular-nums">{mmss(draft.speaking.to_s)}</span>. Never shown to families.</>}>
              <div className="space-y-3">
                <p className="text-hec-small text-hec-ink-soft">
                  Graded from the words the recorder wrote for lines you tapped as that child, scored 1 to 4. It cannot judge pronunciation.
                </p>
                {!draft.speaking.complete && (
                  <p className="flex items-start gap-2 text-hec-small text-hec-warn">
                    <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Not graded: {draft.speaking.incomplete_reason}</span>
                  </p>
                )}
                {draft.speaking.graded.filter((g) => !review.excluded.includes(g.student_id)).length > 0 && (
                  <ul className="divide-y divide-hec-line border-y border-hec-line">
                    {draft.speaking.graded.filter((g) => !review.excluded.includes(g.student_id)).map((g) => (
                      <li key={g.student_id} className="space-y-1 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{names[g.student_id] || "Child"}</span>
                          <StatusBadge tone="neutral" icon={null}><span className="tabular-nums">{g.average} / 4</span></StatusBadge>
                          <StatusBadge tone="neutral" icon={null}><span className="tabular-nums">{g.score}%</span></StatusBadge>
                          <span className="text-hec-caption tabular-nums text-hec-ink-soft">{g.words} words</span>
                        </div>
                        {g.comment && <p className="text-hec-small text-hec-ink">{g.comment}</p>}
                        <ul className="space-y-0.5 text-hec-small text-hec-ink">
                          {g.criteria.map((c) => <li key={c.criterion}><span className="font-semibold capitalize">{c.criterion}</span> <span className="tabular-nums">{c.score}/4</span> - "{c.quote}"</li>)}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
                {draft.speaking.not_graded.length > 0 && (
                  <p className="text-hec-caption text-hec-ink-soft">
                    Not graded: {draft.speaking.not_graded.map((n) => `${names[n.student_id] || "Child"} (${SPEAKING_WHY[n.reason] ?? n.reason})`).join("; ")}
                  </p>
                )}
              </div>
            </EditorSection>
          )}

          <EditorSection title="For parents">
            <div className="space-y-6">
              <div className="space-y-2">
                <h3 className="text-hec-body font-semibold text-hec-ink">Tips for home</h3>
                <ListEditor items={draft.parents.tips} blank={{ en: "", vi: "" }} fields={EN_VI} itemName="tip" onChange={(v) => edit((d) => { d.parents.tips = v; })} max={4} />
              </div>
              <div className="space-y-2">
                <h3 className="text-hec-body font-semibold text-hec-ink">Ask your child</h3>
                <ListEditor items={draft.parents.ask_your_child} blank={{ en: "", vi: "" }} fields={EN_VI} itemName="question" onChange={(v) => edit((d) => { d.parents.ask_your_child = v; })} max={4} />
              </div>
              <div className="space-y-2">
                <h3 className="text-hec-body font-semibold text-hec-ink">Next lesson</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Labelled label="English"><Textarea rows={2} value={draft.parents.next_lesson.en} aria-label="English, next lesson" onChange={(e) => edit((d) => { d.parents.next_lesson.en = e.target.value; })} /></Labelled>
                  <Labelled label="Tiếng Việt"><Textarea rows={2} value={draft.parents.next_lesson.vi} aria-label="Tiếng Việt, next lesson" onChange={(e) => edit((d) => { d.parents.next_lesson.vi = e.target.value; })} /></Labelled>
                </div>
              </div>
              {draft.homework.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-hec-body font-semibold text-hec-ink">Homework set today</h3>
                  <ul className="list-disc space-y-1 pl-5 text-hec-small text-hec-ink">
                    {draft.homework.map((h, i) => <li key={i}>{h.title}{h.due_date ? ` (due ${lessonDay(h.due_date)})` : ""}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </EditorSection>

          <EditorSection title="Photos to share">
            {draft.photos.length === 0 ? (
              <p className="text-hec-small text-hec-ink-soft">No photos were in this draft. Build it again after adding photos to include them.</p>
            ) : (
              <ul className="divide-y divide-hec-line border-y border-hec-line">
                {draft.photos.map((p, i) => (
                  <li key={p.photo_id} className="flex flex-wrap items-start gap-3 py-3">
                    <TickLabel checked={p.share} label="Share this photo" onChange={(v) => edit((d) => { d.photos[i].share = v; })}
                      srLabel={`Share photo ${i + 1} of ${draft.photos.length}${p.caption ? `: ${p.caption}` : ""}`}>
                      {photoUrl.get(p.photo_id)
                        ? <img src={photoUrl.get(p.photo_id)!} alt="" className="h-16 w-16 rounded-hec-sm object-cover" />
                        : <span className="flex h-16 w-16 items-center justify-center rounded-hec-sm bg-hec-sunken p-1 text-center text-hec-caption text-hec-ink-soft">Photo deleted</span>}
                    </TickLabel>
                    <div className="grid min-w-0 flex-1 basis-56 gap-3 sm:grid-cols-2">
                      <Labelled label="Caption"><Input value={p.caption} aria-label={`Caption, photo ${i + 1}`} onChange={(e) => edit((d) => { d.photos[i].caption = e.target.value; })} /></Labelled>
                      <Labelled label="Caption in Vietnamese"><Input value={p.caption_vi} aria-label={`Caption in Vietnamese, photo ${i + 1}`} onChange={(e) => edit((d) => { d.photos[i].caption_vi = e.target.value; })} /></Labelled>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </EditorSection>

          <QuizLevelPanel sessionId={sessionId} level={draft.quiz.level ?? null} canEdit={canEdit} />
          <QuizEditor draft={draft} review={review} setReview={changeReview} edit={edit} objectives={draft.objectives.length} />

          {canEdit && (
            // Below `lg` its own bottom space: the phone bar under it has no top margin (C9, R12 Minor 6).
            <EditorSection id={APPROVE_SECTION_ID} title="Approve and share" className="max-lg:pb-8"
              // With an approval: what families see, and what approving again would do to it, any corrections made to it
              // included when the page holds the AI's draft (C7, R10 Major 2). C8 (R11 Minor 2): approved with nothing new,
              // it says that a change starts again from the AI's draft (the old advice, to edit the draft and approve it
              // again, led into the loss the dialog then warned about).
              // C10 (R13 Minor 3): with an approval on record, the doubt is whether it was approved AGAIN since then.
              note={!approvalKnown
                ? (approvalRead === "loading" && !checkFailed
                  ? "Checking whether this report was already approved."
                  : <Dated text={uncheckedWords(approvedAtNow).note} />)
                : !approved.data
                  ? "Nothing reaches a family until you approve."
                  : <Dated text={nothingNew ? approvedNote(approved.data.approved_at) : replacing === "lost" ? REPLACE_WORDS.lost : REPLACE_WORDS.kept} />}>
              <div className="space-y-4">
                {approveFailure && refusedNow && (
                  // No retry of its own (C5, R8 Minor 2): the one way on is the Approve button, which says "Try again". Gone
                  // once a newer approval is read (C9, R12 Minor 8).
                  <ErrorState title={WORDS.approveFailedTitle}
                    body={<><p>{WORDS.approveFailedBody}</p><ServerDetails detail={approveFailure.detail} /></>} />
                )}
                {approvalKnown && approved.data && (nothingNew || replacing === "lost") ? (
                  // What families see is not on this page (C8, R11 Minor 2): the approved version, as each family has it,
                  // is one press away, so corrections can be made again before replacing it.
                  <Button type="button" variant="outline" size="sm" className="whitespace-normal text-left" onClick={() => { void download.run(sessionId); }}
                    disabled={download.busy} aria-busy={download.busy || undefined}>
                    <Download aria-hidden="true" className="h-4 w-4" />
                    {download.busy ? downloadBusyLabel(download.progress) : "Download what families see"}
                  </Button>
                ) : null}
                {nothingNew ? (
                  // Nothing to approve, so nothing to fix either (the AI's draft asks again for what was decided then).
                  <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
                    <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" />
                    <span>Nothing here needs approving.</span>
                  </p>
                ) : problems.length > 0 ? (
                  <div className="space-y-2">
                    {/* What is left to fix is an ordinary draft: warn, never the red of a failure (C6, R9 Minor 3). */}
                    <p className="flex items-start gap-2 text-hec-small font-medium text-hec-warn">
                      <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{problems.length === 1 ? "One thing to fix before approving:" : `${problems.length} things to fix before approving:`}</span>
                    </p>
                    <ul className="space-y-1 pl-6">
                      {problems.map((p) => (
                        <li key={p}>
                          <button type="button" onClick={() => jumpTo(p)}
                            className={cn("inline-flex min-h-hec-target items-center rounded-hec-sm px-1 text-left text-hec-small text-hec-ink underline underline-offset-4 hover:text-hec-brass", FOCUS)}>
                            {p}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {/* The state in words, from the same decision as the region's first line (reportReadiness). "Ready" is
                    said there and in the phone bar, never a third time here, and never beside a refusal (C5, R8 Minor 2).
                    Whether it was approved being checked, or not checked, is said by the note above, once (C8, R11 Minor 4). */}
                {nothingNew || problems.length > 0 || readiness.kind === "refused" || readiness.kind === "approval_loading" ? null
                  : readiness.kind === "ready" || readiness.kind === "changed" ? (
                    <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
                      <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" />
                      <span>Nothing is left to fix. You will see what goes to families before anything is sent.</span>
                    </p>
                  ) : readiness.kind === "list_loading" ? (
                    <p role="status" aria-live="polite" className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
                      <Hourglass aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>Loading the class list. Approve is ready once it has loaded.</span>
                    </p>
                  ) : readiness.kind === "lesson_failed" ? (
                    <p className="flex items-start gap-2 text-hec-small text-hec-ink-soft">
                      <ArrowUp aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>Approve needs the lesson's details: press Try again at the top of the page.</span>
                    </p>
                  ) : readiness.kind === "approval_failed" ? (
                    // The one retry, under its one name (C8, R11 Minor 4); below `lg` the bar holds it.
                    <CheckAgainButton className="hidden lg:inline-flex" busy={approvalChecking} onClick={retryApproval} />
                  ) : readiness.kind === "register_unsaved" ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 text-hec-small text-hec-warn">
                        <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>Save the attendance register for this lesson before approving its report, so attendance and points match what families read.</span>
                      </p>
                      <Button asChild variant="outline" className="hidden lg:inline-flex">
                        <Link to={lessonRegisterHref}>Mark attendance</Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 text-hec-small text-hec-danger">
                        <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{readiness.kind === "no_lesson"
                          ? "This lesson could not be found, so its report cannot be approved."
                          : "The class list could not be loaded, so the report cannot be approved yet. Nothing was sent to families."}</span>
                      </p>
                      {readiness.kind === "list_failed" ? (
                        <Button type="button" variant="outline" onClick={retryClassList} disabled={classListRetrying} aria-busy={classListRetrying || undefined}>
                          {classListRetrying ? "Trying again…" : "Load the class list again"}
                        </Button>
                      ) : null}
                    </div>
                  )}
                {/* No Approve while there is nothing new to approve; none while whether it was approved could not be
                    checked (Check again is the way on); held while that is being checked or the register is unsaved (C7, R10 Major 2; C8). */}
                {nothingNew || readiness.kind === "approval_failed" ? null : (
                  <div className="hidden lg:block">
                    <ApproveButton again={!!approved.data} retry={readiness.kind === "refused"} busy={!!approve.isPending} checking={checking}
                      disabled={problems.length > 0 || classList !== "ready" || readiness.kind === "register_unsaved" || !approvalKnown} onClick={pressApprove} />
                  </div>
                )}
                {/* Admin only: how many of the class's families can read it in the app, and the way to send the others
                    their page (UX audit, 12 Dec 2026; FamilyReach.tsx). Information, never a step before approving. */}
                <FamilyReach classId={L?.class_id} />
              </div>
            </EditorSection>
          )}
        </fieldset>
      )}

      {/* On a phone the approval stays in reach while the teacher works down the draft (ReportReadiness.tsx): what is left
          to fix and a way to it, or Approve; the same decision as the region's first line. With nothing new to approve it
          says the approved state only (C7, R10 Major 2). Outside the fieldset, as the last child of the block that starts
          at the strip, so it pins from the first phone screen (C8, R11 Minor 1). */}
      {draft && canEdit ? (
        <ApprovalBar readiness={readiness} problems={problems.length} firstProblem={problems[0] ?? null} onShowMe={() => jumpTo(problems[0])}
          onSeeWhy={goToApprove} onRetryList={retryClassList} listRetrying={classListRetrying}
          onRetryApproval={retryApproval} approvalRetrying={approvalChecking}
          registerHref={lessonRegisterHref}
          approve={(
            <ApproveButton again={!!approved.data} retry={readiness.kind === "refused"} busy={!!approve.isPending} checking={checking}
              disabled={classList !== "ready" || !approvalKnown} onClick={pressApprove} />
          )} />
      ) : null}
      </div>

      {/* With a draft, the lesson's set-up follows it (C5, R8 Major 1). */}
      {draft ? setup : null}
    </div>
  );

  return (
    <Layout title="Lesson report">
      {/* C11 (R14-TEACHER N1): the section's frame (`workspace`, as the Journal), so the section strip stands still when a
          teacher moves between this page and the section's tabs; the reading width is an inner column from the frame's
          left edge (SECTION_READING_COLUMN). Back stands where the list pages' eyebrow does. */}
      <Page variant="workspace">
        <div className={SECTION_READING_COLUMN}>
        <div className="space-y-4">
          {/* Back to where the teacher came from: the list with its search, or the lesson monitor at its report
              (router state, Aurelia C1 LI); a link opened from anywhere else goes to the list. */}
          <TextLink to={back.to}>
            <span className="inline-flex items-center gap-1"><ArrowLeft aria-hidden="true" className="h-4 w-4" /> {back.label}</span>
          </TextLink>
          <PageHeader
            title="Lesson report"
            // A failed lesson read is said once, by the error under the header (C6, R9 Minor 2): no description then.
            description={L ? `${L.class_name} · ${lessonDay(L.date)} · ${String(L.start_time).slice(0, 5)}-${String(L.end_time).slice(0, 5)}`
              : lesson.isLoading ? "Loading…" : lesson.isError ? undefined : "Lesson not found"}
            meta={(
              <>
                <LessonLifecycleChip
                  sessionId={sessionId}
                  approvalUnchecked={approvalUnchecked}
                  onRebuild={canEdit ? onBuild : undefined}
                  rebuilding={building}
                  isAdmin={isAdmin}
                  onOpenProcessing={openProcessing}
                />
                {approved.data && (
                  // Green only while the report is approved with nothing new: beside "Rebuilt" or "Changed" it is the
                  // plain fact of when families' version was approved (C7, R10 craft).
                  <StatusBadge tone={readiness.kind === "approved" ? "success" : "neutral"} icon={CheckCircle2}>Approved {hanoiDateTime(approved.data.approved_at)}</StatusBadge>
                )}
              </>
            )}
            actions={onReport && (approved.data || canEdit) ? (
              // "Build report" with no draft is the region's first task and keeps the phone's full width. Rebuild and
              // Download are secondary: on a phone they keep their own width in one wrapping row (the header makes each
              // DIRECT child full width, so they sit in a row of their own), and the first full-width control is the
              // region's own (C5, R8 Major 1).
              <HeaderActions compact={!(canEdit && !row)}>
                {canEdit && (
                  // "Build report" is the page's first task when there is no draft; "Rebuild" is a secondary action
                  // (outline), so on a phone Play stays the one filled control on Recording (C2, R5 Minor 9). Busy is
                  // said in words (C3), never a spinner.
                  // C9 (R12 Minor 6): below `sm` the two secondary buttons drop their leading icon, so they share one row
                  // on a 375 px phone and the strip, with the approval bar under it, starts higher; the hourglass of a
                  // busy button stays.
                  <Button variant={row ? "outline" : "default"} size={row ? "sm" : "default"} onClick={() => onBuild()} disabled={building} aria-busy={building || undefined}>
                    {building ? <Hourglass aria-hidden="true" className="h-4 w-4" />
                      : row ? <RefreshCw aria-hidden="true" className="hidden h-4 w-4 sm:block" /> : <Sparkles aria-hidden="true" className="h-4 w-4" />}
                    {buildDraft.isPending ? "Starting the draft…" : childrenRunning ? "Writing the children's parts…"
                      : row?.status === "building" ? "Building the draft…" : row ? "Rebuild" : "Build report"}
                  </Button>
                )}
                {approved.data && (
                  // One name for the one download (C9, R12 Minor 9): Approve and share offers the same zip under it.
                  <Button variant="outline" size="sm" className="whitespace-normal text-left" onClick={() => { void download.run(sessionId); }} disabled={download.busy} aria-busy={download.busy || undefined}>
                    <Download aria-hidden="true" className="hidden h-4 w-4 sm:block" />
                    {download.busy ? downloadBusyLabel(download.progress) : "Download what families see"}
                  </Button>
                )}
              </HeaderActions>
            ) : undefined}
          />
          <ReportStage stageRef={download.stageRef} />
          <DownloadFailed failure={download.failure ?? null} />
          {/* A failed read of the lesson is a failure with Try again, never "Lesson not found" (C4, R7 Minor 3). */}
          {lesson.isError ? (
            <ErrorState title="This lesson's details could not be loaded"
              body="Its class, date and class list are needed to approve the report. The report families see is not affected."
              onRetry={() => void lesson.refetch()} retrying={lesson.isFetching} />
          ) : null}
        </div>

        <LessonWorkspace
          sessionId={sessionId}
          report={editor}
          onRebuildDraft={canEdit ? onBuild : undefined}
          rebuildingDraft={building}
        />

        <ConfirmDestructiveDialog
          open={buildOpen}
          onOpenChange={setBuildOpen}
          title={approved.data ? "Build a new draft of an approved report?" : "Build a new draft?"}
          description={approved.data
            ? "Families keep seeing the approved report until you approve again. The draft on this page, with your edits, is replaced by the new one."
            : "The draft on this page, with your edits, is replaced by the new one."}
          keepLabel="Keep this draft"
          actionLabel="Build a new draft"
          busyLabel="Starting the draft…"
          onConfirm={runBuild}
        />
        <ConfirmDestructiveDialog
          open={childrenOpen}
          onOpenChange={setChildrenOpen}
          title="Write the children's parts again?"
          description={approved.data
            ? "Each child's highlight and focus are written again from the recording, and the rest of the draft goes back to how it was built: the edits made on this page are lost. Families keep seeing the approved report until you approve again."
            : "Each child's highlight and focus are written again from the recording, and the rest of the draft goes back to how it was built: the edits made on this page are lost."}
          keepLabel="Keep this draft"
          actionLabel="Write them again"
          busyLabel="Starting…"
          onConfirm={runChildren}
        />
        <ConfirmDestructiveDialog
          // Replacing the approved version with a draft that lacks its corrections is a loss, said as one: the danger
          // tone, a title and a button that name it (C7, R10 Major 2). Every other approval is a plain confirmation. All of it
          // as it stood when the dialog opened (dialogFor).
          tone={dialogFor.lost ? "danger" : "confirm"}
          open={approveOpen}
          onOpenChange={setApproveOpen}
          title={dialogFor.lost ? "Replace the report families see?"
            : dialogFor.again ? "Approve this report again?" : "Approve and share this report with families?"}
          description={approvalLines ? (
            // `text-pretty`: no word left alone on a line ("part." was, R8 Minor 5). C8 (R11 Minor 4): one measure for every
            // line, and a date never broken between its day and its month.
            <span className="block max-w-prose space-y-1">
              {approvalLines.map((line) => <span key={line} className="block text-pretty"><Dated text={line} /></span>)}
              {withNothing.length ? <span className="block text-pretty font-medium">{withNothing.length === 1 ? "1 child has" : `${withNothing.length} children have`} nothing of their own yet: {withNothing.join(", ")}. Choose "Not yet" to tap now.</span> : null}
            </span>
          ) : <span className="text-pretty">{FAMILY_PARTS}</span>}
          keepLabel="Not yet"
          // After a refusal its own button is named as the page's is (C6, R9 Minor 7); only while that refusal stands (C9).
          actionLabel={refusedNow ? "Try again" : dialogFor.lost ? "Replace what families see"
            : dialogFor.again ? "Approve again" : "Approve and share"}
          busyLabel="Approving…"
          onConfirm={confirmApprove}
        />
        </div>
      </Page>
    </Layout>
  );
}

/** On a phone the header's secondary buttons keep their own width, in a row; the primary keeps the full width. */
function HeaderActions({ compact, children }: { compact: boolean; children: ReactNode }) {
  return compact ? <div className="flex flex-wrap items-center gap-2 sm:gap-3">{children}</div> : <>{children}</>;
}

/**
 * What the draft was built from. "Check every line before approving." only while this page can lead to an approval
 * (`toApprove`): approved with nothing new, or for someone who cannot approve, it said so under "Nothing here needs
 * approving" (C11, R14-LI-AUTH Minor 4).
 */
function Sources({ draft, model, toApprove }: { draft: Draft; model: string | null; toApprove: boolean }) {
  const s = draft.sources as Record<string, unknown>;
  return (
    <div className="space-y-1 border-l-2 border-hec-line pl-3 text-hec-caption text-hec-ink-soft">
      {/* "Staff only" one way across the page: at the right of its heading, as a Section's action (R9 craft). */}
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-hec-ink">Built from</span><StaffOnly /></div>
      <p className="tabular-nums">
        Transcript: {s.transcript ? `${s.transcript_lines ?? 0} lines` : "none"}
        {" · "}Photos: {String(s.photos ?? 0)} · Work: {String(s.works ?? 0)} · Attendance marks: {String(s.attendance ?? 0)} · Children with points: {String(s.points ?? 0)}
        {model ? ` · ${model}` : ""}
      </p>
      {typeof s.transcript_note === "string" && <p>{s.transcript_note}</p>}
      <p>{toApprove ? "The AI wrote this from the records. Check every line before approving." : "The AI wrote this from the records."}</p>
    </div>
  );
}

const promptLabel = (k: QuizKind) => ({
  gap: "Question (___ for the gap)", fix: "The sentence with one mistake", transform: "Instruction and sentence",
  combine: "The sentences and the word to join them with", write: "The writing task",
  listen: "What the child is told to do", match: "What the child is told to do", trace: "What the child is told to do",
  copy: "What the child is told to do", say: "The question the adult asks",
} as Partial<Record<QuizKind, string>>)[k] ?? "Question";
const answerLabel = (k: QuizKind) => ({
  order: "The sentence in order", fix: "The corrected sentence", transform: "The rewritten sentence",
  combine: "The joined sentence", write: "A model paragraph (shown after)",
  listen: "The one that is said", trace: "The word to trace", copy: "The word to copy", say: "A model answer (shown after)",
} as Partial<Record<QuizKind, string>>)[k] ?? "Answer";
const optionsLabel = (k: QuizKind) => ({
  order: "Pieces, one per line (shuffled)", listen: "Things to choose from, one per line",
  match: "Words to match to their photos, one per line",
} as Partial<Record<QuizKind, string>>)[k] ?? "Choices, one per line";
/** The words of a question that will be shown as photos, and those that have no real photo (the child then sees the word). */
function photoWords(x: QuizQuestion): { shown: string[]; missing: string[] } {
  const shown = x.kind === "match" || (x.kind === "listen" && x.show !== "word") ? x.options.map((o) => o.trim()).filter(Boolean)
    : x.kind === "say" && x.picture?.trim() ? [x.picture.trim()] : [];
  return { shown, missing: shown.filter((w) => !quizPicture(w)) };
}

/** A guided paragraph: sentence starters, length, and the checks it is marked on (label: words that show it). */
function WritingFields({ x, i, edit }: { x: QuizQuestion; i: number; edit: (fn: (d: Draft) => void) => void }) {
  const checksText = (x.checks ?? []).map((c) => `${c.label}: ${c.any.join(", ")}`).join("\n");
  return (
    <>
      <Labelled label="Sentence starters, one per line">
        <Textarea rows={3} value={(x.frames ?? []).join("\n")} aria-label={`Sentence starters, question ${i + 1}`}
          onChange={(e) => edit((d) => { d.quiz.questions[i].frames = e.target.value.split("\n"); })} />
      </Labelled>
      <div className="grid grid-cols-2 gap-3">
        <Labelled label="At least (words)">
          <Input type="number" min={1} max={200} value={x.min_words ?? ""} aria-label={`At least words, question ${i + 1}`}
            onChange={(e) => edit((d) => { d.quiz.questions[i].min_words = Number(e.target.value) || 0; })} />
        </Labelled>
        <Labelled label="At least (sentences)">
          <Input type="number" min={1} max={10} value={x.min_sentences ?? ""} aria-label={`At least sentences, question ${i + 1}`}
            onChange={(e) => edit((d) => { d.quiz.questions[i].min_sentences = Number(e.target.value) || 0; })} />
        </Labelled>
      </div>
      <Labelled label="Must use, one per line (rule: words that show it)">
        <Textarea rows={3} value={checksText} aria-label={`Must use, question ${i + 1}`} placeholder="Use because: because"
          onChange={(e) => edit((d) => {
            const old = d.quiz.questions[i].checks ?? [];
            d.quiz.questions[i].checks = e.target.value.split("\n").map((line, k) => {
              const at = line.indexOf(":");
              const label = (at < 0 ? line : line.slice(0, at)).trim();
              const any = at < 0 ? [] : line.slice(at + 1).split(",").map((a) => a.trim());
              return { label, label_vi: old[k]?.label === label ? old[k].label_vi : "", any };
            });
          })} />
      </Labelled>
    </>
  );
}

function QuizEditor({ draft, review, setReview, edit, objectives }: {
  draft: Draft; review: Review; setReview: (fn: (r: Review) => Review) => void; edit: (fn: (d: Draft) => void) => void; objectives: number;
}) {
  const q = review.quiz;
  const setQ = (patch: Partial<Review["quiz"]>) => setReview((r) => ({ ...r, quiz: { ...r.quiz, ...patch } }));
  const blank: QuizQuestion = { id: "", kind: "fix", prompt: "", prompt_vi: "", options: ["", ""], answer: "", explain: "", explain_vi: "", objective: 0 };
  return (
    <EditorSection id={FIX_ID.quiz} title="Review quiz (set as homework)"
      action={<TickLabel checked={q.include} label="Set it" onChange={(v) => setQ({ include: v })} />}>
      {q.include ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Labelled label="Quiz title"><Input value={draft.quiz.title} aria-label="Quiz title" onChange={(e) => edit((d) => { d.quiz.title = e.target.value; })} /></Labelled>
            <Labelled label="Due date"><Input type="date" value={q.due_date ?? ""} aria-label="Due date" onChange={(e) => setQ({ due_date: e.target.value || null })} /></Labelled>
            <Labelled label="Points">
              <Input type="number" min={0} max={50} value={q.points ?? ""} aria-label="Points"
                onChange={(e) => setQ({ points: e.target.value === "" ? null : Math.max(0, Math.min(50, Number(e.target.value))) })} />
            </Labelled>
          </div>
          {draft.quiz.questions.length > 0 ? (
            <ol className="divide-y divide-hec-line border-y border-hec-line">
              {draft.quiz.questions.map((x, i) => (
                <li key={i} id={`lr-quiz-q${i + 1}`} className="scroll-mt-24 space-y-3 py-4">
                  <div className="flex flex-wrap items-end gap-2">
                    <h3 className="self-center text-hec-body font-semibold text-hec-ink">Question {i + 1}</h3>
                    <div className="space-y-1">
                      <span aria-hidden="true" className="block text-hec-caption font-medium text-hec-ink-soft">Kind</span>
                      <Select value={x.kind} onValueChange={(v) => edit((d) => { d.quiz.questions[i].kind = v as QuizKind; })}>
                        <SelectTrigger className="w-44" aria-label={`Kind, question ${i + 1}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="fix">Fix the mistake</SelectItem><SelectItem value="transform">Rewrite it</SelectItem>
                          <SelectItem value="combine">Join the sentences</SelectItem><SelectItem value="write">Guided writing</SelectItem>
                          <SelectItem value="choice">Choice</SelectItem><SelectItem value="gap">Fill the gap</SelectItem><SelectItem value="order">Put in order</SelectItem>
                          {/* For children who cannot read or write yet: nothing here is written from memory. */}
                          <SelectItem value="listen">Listen and choose</SelectItem><SelectItem value="match">Match photos and words</SelectItem>
                          <SelectItem value="trace">Trace a word</SelectItem><SelectItem value="copy">Copy a word</SelectItem><SelectItem value="say">Say it to an adult</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {objectives > 0 && (
                      <div className="space-y-1">
                        <span aria-hidden="true" className="block text-hec-caption font-medium text-hec-ink-soft">Objective</span>
                        <Select value={String(x.objective)} onValueChange={(v) => edit((d) => { d.quiz.questions[i].objective = Number(v); })}>
                          <SelectTrigger className="w-36" aria-label={`Objective, question ${i + 1}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{Array.from({ length: objectives }, (_, k) => <SelectItem key={k} value={String(k)}>Objective {k + 1}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    )}
                    {x.recycled_from && (
                      <span className="self-center rounded-hec-sm bg-hec-sunken px-2 py-1 text-hec-caption text-hec-ink-soft">
                        Brought back from {x.recycled_from}
                      </span>
                    )}
                    <Button type="button" className="ml-auto" variant="ghost" size="icon" aria-label={`Delete question ${i + 1}`} onClick={() => edit((d) => { d.quiz.questions.splice(i, 1); })}>
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </div>
                  {/* Each spoken name is the visible label, then which question (C4, R7 Minor 5). */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Labelled label={promptLabel(x.kind)}>
                      <Input value={x.prompt} aria-label={`${promptLabel(x.kind)}, question ${i + 1}`} onChange={(e) => edit((d) => { d.quiz.questions[i].prompt = e.target.value; })} />
                    </Labelled>
                    <Labelled label="Hint in Vietnamese">
                      <Input value={x.prompt_vi} aria-label={`Hint in Vietnamese, question ${i + 1}`} onChange={(e) => edit((d) => { d.quiz.questions[i].prompt_vi = e.target.value; })} />
                    </Labelled>
                  </div>
                  {(x.kind === "choice" || x.kind === "order" || x.kind === "listen" || x.kind === "match") && (
                    <Labelled label={optionsLabel(x.kind)}>
                      <Textarea rows={3} value={x.options.join("\n")} aria-label={`${optionsLabel(x.kind)}, question ${i + 1}`}
                        onChange={(e) => edit((d) => { d.quiz.questions[i].options = e.target.value.split("\n"); })} />
                    </Labelled>
                  )}
                  {photoWords(x).missing.length > 0 && (
                    <p className="text-hec-small text-hec-ink" data-testid={`quiz-no-photo-${i + 1}`}>
                      No real photo for {photoWords(x).missing.map((w) => `"${w}"`).join(", ")}: the child will see the written word instead. Choose a word that has a photo, or leave it for children who can read it.
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {x.kind === "listen" && (
                      <>
                        <Labelled label="What is said aloud">
                          <Input value={x.heard ?? ""} aria-label={`What is said aloud, question ${i + 1}`} placeholder="It's a cat."
                            onChange={(e) => edit((d) => { d.quiz.questions[i].heard = e.target.value; })} />
                        </Labelled>
                        <div className="space-y-1">
                          <span aria-hidden="true" className="block text-hec-caption font-medium text-hec-ink-soft">The child chooses from</span>
                          <Select value={x.show === "word" ? "word" : "picture"} onValueChange={(v) => edit((d) => { d.quiz.questions[i].show = v as "picture" | "word"; })}>
                            <SelectTrigger aria-label={`The child chooses from, question ${i + 1}`}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="picture">Photos</SelectItem><SelectItem value="word">Written words</SelectItem></SelectContent>
                          </Select>
                        </div>
                      </>
                    )}
                    {x.kind === "say" && (
                      <Labelled label="Photo to show (a word that has one)">
                        <Input value={x.picture ?? ""} aria-label={`Photo to show, question ${i + 1}`} placeholder="banana"
                          onChange={(e) => edit((d) => { d.quiz.questions[i].picture = e.target.value; })} />
                      </Labelled>
                    )}
                    {x.kind !== "match" && <Labelled label={answerLabel(x.kind)}>
                      {x.kind === "write" ? (
                        <Textarea rows={3} value={x.answer} aria-label={`${answerLabel(x.kind)}, question ${i + 1}`} onChange={(e) => edit((d) => { d.quiz.questions[i].answer = e.target.value; })} />
                      ) : (
                        <Input value={x.answer} aria-label={`${answerLabel(x.kind)}, question ${i + 1}`} onChange={(e) => edit((d) => { d.quiz.questions[i].answer = e.target.value; })} />
                      )}
                    </Labelled>}
                    {x.kind === "transform" && (
                      <Labelled label="Start words (the child begins with these)">
                        <Input value={x.start ?? ""} aria-label={`Start words, question ${i + 1}`} onChange={(e) => edit((d) => { d.quiz.questions[i].start = e.target.value; })} />
                      </Labelled>
                    )}
                    {(x.kind === "fix" || x.kind === "transform" || x.kind === "combine") && (
                      <Labelled label="Also accept, one sentence per line">
                        <Textarea rows={2} value={(x.accept ?? []).join("\n")} aria-label={`Also accept, question ${i + 1}`}
                          onChange={(e) => edit((d) => { d.quiz.questions[i].accept = e.target.value.split("\n"); })} />
                      </Labelled>
                    )}
                    {x.kind === "write" && <WritingFields x={x} i={i} edit={edit} />}
                    {x.kind === "gap" && (
                      <Labelled label="Also accept (comma separated)">
                        <Input value={(x.accept ?? []).join(", ")} aria-label={`Also accept (comma separated), question ${i + 1}`}
                          onChange={(e) => edit((d) => { d.quiz.questions[i].accept = e.target.value.split(",").map((a) => a.trim()).filter(Boolean); })} />
                      </Labelled>
                    )}
                    <Labelled label="Explanation"><Input value={x.explain} aria-label={`Explanation, question ${i + 1}`} onChange={(e) => edit((d) => { d.quiz.questions[i].explain = e.target.value; })} /></Labelled>
                    <Labelled label="Explanation in Vietnamese"><Input value={x.explain_vi} aria-label={`Explanation in Vietnamese, question ${i + 1}`} onChange={(e) => edit((d) => { d.quiz.questions[i].explain_vi = e.target.value; })} /></Labelled>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-hec-small text-hec-ink-soft">No questions yet. A review quiz needs 1 to 15.</p>
          )}
          {draft.quiz.questions.length < 15 && (
            <Button type="button" variant="outline" size="sm" data-add-item onClick={() => edit((d) => { d.quiz.questions.push({ ...blank, id: `q${d.quiz.questions.length + 1}` }); })}>
              <Plus aria-hidden="true" className="h-4 w-4" /> Add question
            </Button>
          )}
        </div>
      ) : (
        <p className="text-hec-small text-hec-ink-soft">Not set: no review quiz goes out with this report.</p>
      )}
    </EditorSection>
  );
}
