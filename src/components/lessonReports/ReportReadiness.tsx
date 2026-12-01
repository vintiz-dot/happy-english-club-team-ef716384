import type { ReactNode } from "react";
import { ArrowUp, CheckCircle2, CircleAlert, CircleDashed, Hourglass, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FOCUS, StatusBadge } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { fixBarWords, type ReportReadiness } from "@/lib/lessonWorkspace";

/**
 * Where a drafted lesson report stands, on the lesson report page (src/pages/TeacherLessonReportReview.tsx): the strip
 * that opens the Report region, the phone's approval bar, and the quiet links between them. Presentation only: the
 * state and its words are reportReadiness's (src/lib/lessonWorkspace.ts), the actions are the page's.
 *
 * Aurelia C6 (R9-LI-AUTH):
 * - Major 1: on a phone the strip no longer relies on the approval bar being pinned. Where the bar holds the state's
 *   action (Approve, the class list's retry), the strip carries a quiet "Go to Approve" below `lg`, which scrolls to the
 *   Approve and share section and puts focus on its heading. The bar itself pins to the bottom of the screen (sticky,
 *   below `lg`, above the safe area) and is marked `data-tools-clear`, so the classroom-tools tab rises above it.
 * - Minor 3: what is left to fix is the warn tone, not the red of a failure.
 * - Minor 4: the strip's colours change at once: the shell gives every element a 200 ms colour transition, so a strip
 *   whose state changed in place cross-faded (a green mark beside "refused" in a capture). A status that changes meaning
 *   changes at once; the action buttons keep their own hover transitions.
 * - Minor 7: after a refusal the strip has "See why", to the error and its details at Approve and share.
 *
 * Aurelia C7 (R10-LI-AUTH):
 * - Major 2: an approved report with nothing new on the page offers no Approve: the bar says the approved state only, as
 *   the strip does. Where Approve is offered again (a rebuilt draft, the teacher's edits, a refused try), the bar says
 *   that approving replaces what families see and, when the page holds the AI's draft, that the corrections made to the
 *   approved version are not in it (reportReadiness' `replaces`).
 * - Minor 2: after a refusal the bar says it was refused, with "See why" beside Try again; while there is something to
 *   fix it says the count, then the first problem named as the first (fixBarWords), never "2 to fix: ... 1 ...".
 * - Minor 8: "Go to Approve" is gone from the strip (the bar pins, so Approve was offered twice on the first phone
 *   screen), and "Ready to approve" is said once there: the bar's own status is for screen readers, its button says the
 *   rest. The heading "See why" lands on draws the house's focus ring, not the browser's.
 */

/** The Approve and share section's id (the page's EditorSection). */
export const APPROVE_SECTION_ID = "lr-approve";

/**
 * Take the teacher to a section and put focus on its heading (made focusable for this, tabindex -1), so a keyboard or
 * screen-reader user lands where the eye does. Smooth only when the caller says so (motion level "full"). True when the
 * section is on the page.
 */
export function goToSection(id: string, smooth: boolean): boolean {
  if (typeof document === "undefined") return false;
  const section = document.getElementById(id);
  if (!section) return false;
  section.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
  const target = section.querySelector<HTMLElement>("h1, h2, h3") ?? section;
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  // The house's focus ring with its offset, not the browser's default ring tight against the glyphs (R10 Minor 8).
  target.classList.add(...LANDING_RING.split(" "));
  target.focus({ preventScroll: true });
  return true;
}

/** The ring a heading that takes focus from a jump draws: FOCUS, on a rounded box. */
const LANDING_RING = `rounded-hec-sm ${FOCUS}`;

/** A quiet, underlined action in the strip and the bar ("Show me the first", "See why"); a 44 px target. */
export function QuietAction({ onClick, className, children }: { onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("inline-flex min-h-hec-target items-center rounded-hec-sm px-1 text-hec-small font-medium text-hec-ink underline underline-offset-4 hover:text-hec-brass", FOCUS, className)}>
      {children}
    </button>
  );
}

/** After a refusal (`retry`) the one way on says "Try again", named for what it does (C5, R8 Minor 2). */
export function ApproveButton({ again, retry = false, outline = false, busy, disabled, onClick }: {
  again: boolean; retry?: boolean; busy: boolean; disabled: boolean; onClick: () => void;
  /** The strip's copy at the top of the region: outline, so the region keeps one filled button. */
  outline?: boolean;
}) {
  return (
    <Button type="button" variant={outline ? "outline" : "default"} className="w-full lg:w-auto" onClick={onClick} disabled={busy || disabled} aria-busy={busy || undefined}
      aria-label={!busy && retry ? `Try again: ${again ? "approve again" : "approve and share with families"}` : undefined}>
      <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
      {busy ? "Approving…" : retry ? "Try again" : again ? "Approve again" : "Approve and share with families"}
    </Button>
  );
}

const READINESS_ICON: Record<ReportReadiness["kind"], LucideIcon> = {
  fix: CircleAlert, refused: CircleAlert, no_lesson: CircleAlert, list_failed: CircleAlert, list_loading: Hourglass,
  // Nothing is loading: the page waits for Try again in the header, so the mark points there, not an hourglass (R9 Minor 2).
  lesson_failed: ArrowUp,
  approved: CheckCircle2, changed: CircleDashed, ready: CheckCircle2, not_approved: CircleDashed,
  // C7 (R10 Major 2): whether it was already approved is being read, or could not be.
  approval_loading: Hourglass, approval_failed: CircleAlert,
};

const BOX: Record<ReportReadiness["tone"], string> = {
  danger: "border-hec-danger/30 bg-hec-danger-tint",
  warn: "border-hec-warn/30 bg-hec-warn-tint",
  success: "border-hec-leaf/30 bg-hec-leaf-tint",
  neutral: "border-hec-line bg-hec-sunken",
};
const INK: Record<ReportReadiness["tone"], string> = {
  danger: "text-hec-danger", warn: "text-hec-warn", success: "text-hec-leaf", neutral: "text-hec-ink",
};
/** The bar's quieter ink: a neutral state is soft there, the refused and changed states are said in full ink. */
const BAR_INK: Record<ReportReadiness["tone"], string> = {
  danger: "text-hec-danger", warn: "text-hec-warn", success: "text-hec-leaf", neutral: "text-hec-ink-soft",
};

/** No colour transition on an element and everything inside it (R9 Minor 4). */
const AT_ONCE = "transition-none [&_*]:transition-none";

/**
 * Where a drafted report stands, said FIRST in the Report region (C5, R8 Major 1): the state in one line with its next
 * action, then the AI label and what families see. The state is never colour alone (an icon and words), and its words
 * are reportReadiness's, the same as the phone's approval bar. Not a live region: the bar is (on a phone), and both
 * together would say each change twice. The AI's text is labelled a draft until a teacher approves it, as the data says.
 */
export function ReadinessStrip({ readiness, action }: { readiness: ReportReadiness; action: ReactNode }) {
  const Icon = READINESS_ICON[readiness.kind];
  return (
    <section aria-label="Where this report stands" data-readiness={readiness.kind}
      className={cn("space-y-2 rounded-hec-md border p-4 transition-none", BOX[readiness.tone])}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className={cn("flex min-w-0 flex-1 basis-60 items-start gap-2 text-hec-body font-semibold", AT_ONCE, INK[readiness.tone])}>
          <Icon aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{readiness.title}</span>
        </p>
        {action}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusBadge tone="warn" icon={Sparkles}>Draft written by the AI</StatusBadge>
        <span className="min-w-0 text-hec-small text-hec-ink-soft">{readiness.sub}</span>
      </div>
    </section>
  );
}

/**
 * Below `lg`: the approval stays in reach while the teacher works down the draft: what is left to fix and a way to it,
 * or Approve. Sticky to the bottom of the screen inside the draft (it settles under the Approve section at the draft's
 * end), above the phone's safe area, and marked `data-tools-clear` so the classroom-tools tab rises above it instead of
 * covering Approve. Full bleed: the shell's and the page's gutters together are 32 px, then 48 px from `sm` (C5, R8
 * Minor 5). It pins only where the document is the scroll container: Layout's <main> must not be one (R9 Major 1).
 *
 * C7 (R10-LI-AUTH): per state, ONE way on.
 * - approved, nothing new: the state only, no button (Major 2: Approve again here replaced the teacher's corrections
 *   with the AI's draft).
 * - ready: Approve; the words "Ready to approve" are for screen readers only, since the strip above says them and the
 *   button says the rest (Minor 8).
 * - changed, refused: the state, and what approving again replaces (`replaces`), then Approve again / Try again; after a
 *   refusal "See why" goes to the error and its details (Minor 2).
 * - fix: the count and the first problem, with Show me (Minor 2).
 * - whether it was already approved is being read: the state only; could not be read: Try again (that read), never
 *   Approve, which would replace what families see without saying so (Major 2).
 */
export function ApprovalBar({ readiness, problems, firstProblem, onShowMe, onSeeWhy, onRetryList, listRetrying, onRetryApproval, approvalRetrying, approve }: {
  readiness: ReportReadiness;
  /** How many things are left to fix (approvalProblems' count). */
  problems: number;
  /** The first thing to fix, in approvalProblems' words, while there is one. */
  firstProblem: string | null;
  onShowMe: () => void;
  /** After a refusal: to the Approve section, where the error and its details are. */
  onSeeWhy: () => void;
  onRetryList: () => void;
  listRetrying: boolean;
  /** Read again whether the report was already approved (after that read failed). */
  onRetryApproval: () => void;
  approvalRetrying: boolean;
  /** The page's Approve button (ApproveButton), shown in every state that can approve. */
  approve: ReactNode;
}) {
  const k = readiness.kind;
  // The states that offer no Approve here: an approved report with nothing new, someone who cannot approve, and a page
  // that does not yet know whether it was approved.
  const noAction = k === "approved" || k === "not_approved" || k === "approval_loading";
  const status = k === "fix" ? (
    <span className={cn("font-medium", INK.warn)}>{fixBarWords(problems, firstProblem)}</span>
  ) : k === "ready" ? (
    readiness.short
  ) : (
    <span className={k === "refused" || k === "changed" ? "font-medium text-hec-ink" : BAR_INK[readiness.tone]}>
      {readiness.short}
    </span>
  );
  return (
    <div data-approval-bar="" data-tools-clear="" data-bar-state={k}
      className="sticky bottom-0 z-10 -mx-8 border-t border-hec-line bg-hec-paper px-8 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-12 sm:px-12 lg:hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* "Ready to approve" is said by the strip on the first screen and by the button everywhere: in the bar only for a
            screen reader's live region (sr-only takes it out of the row, so the button is the bar's one line). */}
        <p className={cn(k === "ready" ? "sr-only" : "min-w-0 flex-1 basis-40 text-hec-small", AT_ONCE)} aria-live="polite">
          {status}
        </p>
        {k === "refused" ? <QuietAction onClick={onSeeWhy}>See why</QuietAction> : null}
        {readiness.replaces && !noAction && k !== "fix" ? (
          // What Approve again does to the version families see, said before the button that does it (R10 Major 2).
          <p data-replaces="" className={cn("flex basis-full items-start gap-2 text-hec-caption text-hec-ink", AT_ONCE)}>
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-warn" />
            <span className="min-w-0">{readiness.replaces}</span>
          </p>
        ) : null}
        {k === "fix" ? (
          <Button type="button" variant="outline" onClick={onShowMe}>Show me</Button>
        ) : k === "list_failed" ? (
          <Button type="button" variant="outline" onClick={onRetryList} disabled={listRetrying} aria-busy={listRetrying || undefined}
            aria-label={listRetrying ? undefined : "Try again: load the class list"}>
            {listRetrying ? "Trying again…" : "Try again"}
          </Button>
        ) : k === "approval_failed" ? (
          <Button type="button" variant="outline" onClick={onRetryApproval} disabled={approvalRetrying} aria-busy={approvalRetrying || undefined}
            aria-label={approvalRetrying ? undefined : "Try again: read whether this report was already approved"}>
            {approvalRetrying ? "Trying again…" : "Try again"}
          </Button>
        ) : noAction ? null : approve}
      </div>
    </div>
  );
}
