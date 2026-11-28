/**
 * A lesson's two real actions: its register and its lesson report.
 *
 * - Register: `/teacher/attendance?session=<id>` (the page opens the sheet).
 *   Enabled only when registerWindow says it can be marked; before that the
 *   button is disabled and says when it opens. A cancelled lesson has none.
 * - Lesson report: `/teacher/lesson-report/<id>` (the one report page).
 *
 * `primary` picks which one is the filled button; the other is quiet.
 */
import { Link } from "react-router-dom";
import { ClipboardCheck, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LessonState } from "./lessonState";

export interface LessonActionsProps {
  sessionId: string;
  state: LessonState;
  /** Which action is the filled one. Default: the report once the register is marked, else the register. */
  primary?: "register" | "report";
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

export function LessonActions({ sessionId, state, primary, stretch = false, className }: LessonActionsProps) {
  if (state.kind === "cancelled") return null;
  const first = primary ?? (state.word === "Register marked" ? "report" : "register");
  const width = stretch ? "w-full sm:w-auto" : undefined;

  const register = state.registerOpen ? (
    <Button key="register" asChild variant={first === "register" ? "default" : "outline"} className={width}>
      <Link to={registerHref(sessionId)}>
        <ClipboardCheck aria-hidden="true" />
        {state.word === "Register marked" ? "Open register" : "Mark attendance"}
      </Link>
    </Button>
  ) : (
    <Button
      key="register"
      type="button"
      disabled
      variant={first === "register" ? "default" : "outline"}
      className={width}
    >
      <ClipboardCheck aria-hidden="true" />
      {state.window.notYet ? `Register opens at ${state.opensAt}` : "Register closed"}
    </Button>
  );

  const report = (
    <Button key="report" asChild variant={first === "report" ? "default" : "outline"} className={width}>
      <Link to={reportHref(sessionId)}>
        <FileText aria-hidden="true" />
        Open lesson report
      </Link>
    </Button>
  );

  return (
    <div className={cn("flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center", className)}>
      {first === "register" ? [register, report] : [report, register]}
    </div>
  );
}
