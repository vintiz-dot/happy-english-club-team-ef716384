/**
 * A lesson's two real actions: its register and its lesson report.
 *
 * - Register: `/teacher/attendance?session=<id>` (the page opens the sheet).
 *   Enabled only when registerWindow says it can be marked. Before that there
 *   is no heavy button: a quiet disabled control and, beside it, the time the
 *   register opens as plain text. A cancelled lesson has neither.
 * - Lesson report: `/teacher/lesson-report/<id>` (the one report page). Not
 *   offered for a lesson that has not started (there is nothing to report yet;
 *   R1 review, Minor 11): from the moment it starts, it is.
 *
 * `emphasis="primary"` (the NOW / NEXT card only) makes ONE of them the filled
 * button: the report once the register is marked, else the register when it is
 * open. `emphasis="secondary"` (the day's timeline) keeps every button quiet, so
 * the page has one filled primary.
 */
import { Link } from "react-router-dom";
import { ClipboardCheck, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LessonState } from "./lessonState";

export interface LessonActionsProps {
  sessionId: string;
  state: LessonState;
  /** "primary": one filled button (the NOW card). "secondary": all quiet (timeline rows). Default "secondary". */
  emphasis?: "primary" | "secondary";
  /** Stack full width on a phone (the NOW card). */
  stretch?: boolean;
  className?: string;
}

export function registerHref(sessionId: string) {
  return `/teacher/attendance?session=${sessionId}`;
}

export function reportHref(sessionId: string) {
  return `/teacher/lesson-report/${sessionId}`;
}

/** The lesson report is worth opening once the lesson has started (or was marked). */
export function reportOffered(state: LessonState): boolean {
  return state.kind !== "cancelled" && state.kind !== "upcoming";
}

export function LessonActions({ sessionId, state, emphasis = "secondary", stretch = false, className }: LessonActionsProps) {
  if (state.kind === "cancelled") return null;
  const marked = state.held;
  const showReport = reportOffered(state);
  // Which one is filled (primary emphasis only): the report once marked, else an OPEN register.
  const filled: "register" | "report" | null =
    emphasis !== "primary" ? null : marked && showReport ? "report" : state.registerOpen ? "register" : null;
  const width = stretch ? "w-full sm:w-auto" : undefined;

  const register = state.registerOpen ? (
    <Button key="register" asChild variant={filled === "register" ? "default" : "outline"} className={width}>
      <Link to={registerHref(sessionId)}>
        <ClipboardCheck aria-hidden="true" />
        {marked ? "Open register" : "Mark attendance"}
      </Link>
    </Button>
  ) : (
    // Not open: a quiet disabled control, and when it opens as words beside it (not a filled grey block).
    <span key="register" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", width)}>
      <Button
        type="button"
        disabled
        variant="ghost"
        aria-describedby={`register-when-${sessionId}`}
        className="border border-dashed border-hec-line text-hec-ink-soft"
      >
        <ClipboardCheck aria-hidden="true" />
        Mark attendance
      </Button>
      <span id={`register-when-${sessionId}`} className="text-hec-small tabular-nums text-hec-ink-soft">
        {state.window.notYet ? `Register opens at ${state.opensAt}` : "Register closed (24 hours after the lesson)"}
      </span>
    </span>
  );

  const report = showReport ? (
    <Button key="report" asChild variant={filled === "report" ? "default" : "outline"} className={width}>
      <Link to={reportHref(sessionId)}>
        <FileText aria-hidden="true" />
        Open lesson report
      </Link>
    </Button>
  ) : null;

  return (
    <div className={cn("flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center", className)}>
      {filled === "report" ? [report, register] : [register, report]}
    </div>
  );
}
