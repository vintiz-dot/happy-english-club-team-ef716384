/**
 * A lesson's two real actions: its register and its lesson report.
 *
 * - Register: `/teacher/attendance?session=<id>` (the page opens the sheet).
 *   Offered only when registerWindow says it can be marked. Before that there
 *   is no button at all, only the time the register opens as quiet text (the
 *   NOW / NEXT card says it in its own sentence). A cancelled lesson has neither.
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
import { TextLink } from "@/components/aurelia";
import { cn } from "@/lib/utils";
// The daily voice reading (voice session, 1 Dec 2026): renders nothing unless the lesson is running in a class
// with the lesson monitor and Lark mics.
import { RollCallLessonAction } from "@/components/voiceRollCall/RollCallLessonAction";
import { REGISTER_ACTIONS, REGISTER_WORDS, registerOpensAt, type LessonState, type RegisterNote } from "./lessonState";

export interface LessonActionsProps {
  sessionId: string;
  state: LessonState;
  /**
   * What this device knows about the register's save (useRegisterNotes). When it names its own action (a failed
   * save: "Open and try again"; marks kept: "Finish marking"), the register button says that, as the attendance
   * page's row does for the same register (C2 TCH, R5 Minor 2).
   */
  note?: RegisterNote | null;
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

export function LessonActions({ sessionId, state, note, emphasis = "secondary", stretch = false, className }: LessonActionsProps) {
  if (state.kind === "cancelled") return null;
  const marked = state.held;
  // The register's own word, unless this device's note names another (a failed save, marks kept on this device).
  const registerWord = note?.action ?? (marked ? REGISTER_ACTIONS.check : REGISTER_ACTIONS.mark);
  const showReport = reportOffered(state);
  // Which one is filled (primary emphasis only): the report once marked, else an OPEN register.
  const filled: "register" | "report" | null =
    emphasis !== "primary" ? null : marked && showReport ? "report" : state.registerOpen ? "register" : null;
  // The hero's buttons (stretch) are one equal-width column on a phone and equal-width cells from sm, never a
  // ragged stack of two widths (R7 N9); from 2xl they sit at the card's right edge at their own width.
  const width = stretch ? "w-full 2xl:w-auto" : undefined;

  // A held lesson whose register is still open: "Check marks", the attendance page's word for the same state
  // (R4 consistency). In a row of the day it is a quiet link, so a held lesson is not as loud as a waiting
  // register (R4 Minor 2); the outlined button stays for a register that still needs marking.
  const register = state.registerOpen ? (
    marked && emphasis !== "primary" && !note?.action ? (
      <TextLink key="register" to={registerHref(sessionId)} className="whitespace-nowrap">
        {registerWord}
      </TextLink>
    ) : (
      <Button key="register" asChild variant={filled === "register" ? "default" : "outline"} className={width}>
        <Link to={registerHref(sessionId)}>
          <ClipboardCheck aria-hidden="true" />
          {registerWord}
        </Link>
      </Button>
    )
  ) : marked || emphasis === "primary" ? null : (
    // (The NOW / NEXT card says when the register opens in its own sentence, so it is not repeated there.)
    // Not open: no control at all (a disabled button is noise), only the reason as quiet text with its icon.
    // A held lesson whose window has closed needs nothing here.
    <p key="register" className="inline-flex min-h-hec-target items-center gap-2 text-hec-small tabular-nums text-hec-ink-soft">
      <ClipboardCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
      {state.window.notYet ? registerOpensAt(state.opensAt) : `${REGISTER_WORDS.closed} (24 hours after the lesson)`}
    </p>
  );

  // In the hero the report is a button (filled once the register is saved). In a row of the day it is a quiet
  // link: one button per row, and a long class name keeps its room.
  const report = !showReport ? null : emphasis === "primary" ? (
    <Button key="report" asChild variant={filled === "report" ? "default" : "outline"} className={width}>
      <Link to={reportHref(sessionId)}>
        <FileText aria-hidden="true" />
        Open lesson report
      </Link>
    </Button>
  ) : (
    <TextLink key="report" to={reportHref(sessionId)} className="whitespace-nowrap">
      Lesson report
    </TextLink>
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center",
        stretch && "sm:grid sm:max-w-xl sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] 2xl:flex 2xl:max-w-none 2xl:flex-row 2xl:flex-wrap",
        className,
      )}
    >
      {/* The daily voice reading is a quiet link: beside a row's report link here; on the NOW card (primary) it sits
          with the card's own quiet links (NowNext), never as a third button among these (R9 review, Minor N9). */}
      {[
        ...(filled === "report" ? [report, register] : [register, report]),
        ...(emphasis === "secondary" ? [<RollCallLessonAction key="voice" sessionId={sessionId} state={state} emphasis="secondary" />] : []),
      ]}
    </div>
  );
}
