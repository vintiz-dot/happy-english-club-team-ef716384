/**
 * Today's registers as a WORK QUEUE (round 4): what needs the teacher first,
 * with the count in words; what is still to come, quieter; what is done,
 * collapsed to one line each.
 *
 *   Needs you    registers open by the one rule and not saved (registerWaiting):
 *                finished lessons first (they are late), then the one running.
 *                Large rows; the first one's label is the page's one filled action.
 *   Later today  lessons whose register has not opened yet (and any status this
 *                page does not know). Calm rows, "View register".
 *   Done today   held (the lesson is Held: "Lesson held", the sheet's rule)
 *                and cancelled lessons, one line each.
 *
 * Every row shares one grid: time (tabular, the left edge) | class and state |
 * action (the right edge once the list is 36rem wide; under the text before). Each row but a cancelled one is ONE
 * button (one thumb target; its action is a label inside it). A cancelled
 * lesson is visible, not a button, and says there is no register.
 *
 * Beside a row's roster action, what THIS device knows about its register
 * (C1 TCH-DAY): "Saving", "Still saving", "Not saved" (what failed; the row
 * then opens the register to try again with the same marks), "N changes not
 * saved" (marks kept on this device) and "Saved at 14:32" (only after the
 * server answered). The words are lessonState's, the same as the home's and
 * the register sheet's.
 *
 * Which registers can be opened, what "needs you" counts and every time rule
 * are lessonState / registerWaiting / registerWindow's, unchanged. The time a
 * register was saved is not in today's read: "Saved at" is shown only for a
 * save made from this device in this tab (the note), never guessed for a
 * lesson someone else held (C2 TCH, R5 Minor 18: this said it was not shown).
 * Presentational; the only motion is a state fading in once when it changes
 * while the page is open (StateChange).
 */
import { Ban, CircleCheck } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { KIND_ICON, type DayTimelineLesson } from "./DayTimeline";
import { StateChange } from "./StateChange";
import { RegisterNoteBadge } from "./RegisterNote";
import {
  REGISTER_ACTIONS,
  REGISTER_WORDS,
  lessonState,
  registerOpensAt,
  registerWaiting,
  type LessonState,
  type RegisterNote,
} from "./lessonState";

type Dayjs = ReturnType<typeof dayjs>;

/**
 * C11 (R14 N2): the ring is drawn INSIDE the row (offset -2px, as the section strip's). The lists are
 * `overflow-hidden rounded-hec-lg`, and a row is their full width: a ring outside the row was cut on three sides
 * (a 2 px line under the row) and, in a group of one row, cut entirely. `rounded-[inherit]` takes the list's corner
 * from the row's `li` (ROW_ITEM), so the ring follows the list's corners instead of being cut at them.
 */
const FOCUS =
  "rounded-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring";

/** The first and last row carry the list's inner corner (its radius less its 1 px border); a lone row carries all four. */
const ROW_ITEM = "first:rounded-t-[calc(var(--hec-radius-lg)_-_1px)] last:rounded-b-[calc(var(--hec-radius-lg)_-_1px)]";

/**
 * Each list is a size container (LIST_BOX) and its rows ask IT how wide it is, not the window (C11, R14 N3). The
 * action takes its own column only from 36rem of list: narrower (768 with the sidebar shown, about 29rem), the third
 * column left the class and its state about 150 px and "Register not marked" broke inside its pill. There the action
 * sits under the text, as on a phone, and the state keeps a line of its own width (about 320 px at 768). Written out
 * in full for each cell: Tailwind reads class names from the source text.
 */
const LIST_BOX = "[container-type:inline-size]";

/** The row grid, shared by every row so time, class, state and action line up down the page. */
const ROW_GRID =
  "grid w-full grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-x-4 text-left sm:grid-cols-[5.5rem_minmax(0,1fr)] [@container(min-width:36rem)]:grid-cols-[5.5rem_minmax(0,1fr)_auto]";

/** A done lesson: the same edges, and the action stays on the right even on a phone (one line each). */
const DONE_GRID =
  "grid w-full grid-cols-[4.25rem_minmax(0,1fr)_auto] items-center gap-x-4 text-left sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]";

const PILL =
  "inline-flex min-h-hec-target items-center justify-center gap-2 rounded-hec-md px-4 text-hec-small font-semibold transition-colors duration-hec-hover ease-hec";

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
/** "Two registers need you": the count in words up to ten, figures above. */
function countSentence(n: number): string {
  const word = n <= 10 ? WORDS[n] : String(n);
  return `${word} register${n === 1 ? " needs" : "s need"} you`;
}

type Group = "needs" | "later" | "done";

function groupOf(state: LessonState): Group {
  if (state.kind === "cancelled" || state.held) return "done";
  if (registerWaiting(state)) return "needs";
  return "later";
}

/** Inside "Needs you": finished ones first (late), then the one running. */
function needsRank(state: LessonState): number {
  return state.kind === "unmarked" ? 0 : 1;
}

/**
 * The sentence beside the state, in plain words (lessonState's vocabulary: "not marked" = nobody saved this
 * register; "not saved" is kept for this device's marks, said by the note).
 */
function sentenceFor(lesson: DayTimelineLesson, state: LessonState): string {
  if (state.kind === "cancelled") return "No register for a cancelled lesson.";
  if (state.held) return state.registerOpen ? "You can still check or change the marks." : "";
  // The badge already says "Register not marked".
  if (state.kind === "unmarked") return `Finished at ${lesson.end_time.slice(0, 5)}.`;
  if (state.kind === "in_progress") {
    return state.registerOpen ? `Register open. ${REGISTER_WORDS.notMarked}.` : `${registerOpensAt(state.opensAt)}.`;
  }
  if (state.kind === "upcoming") return `${registerOpensAt(state.opensAt)}.`;
  return state.registerOpen ? "Register open." : `${REGISTER_WORDS.closed}.`;
}

/** The row's one action, as words (the whole row is the button). A failed save or kept marks name their own. */
function actionFor(state: LessonState, note?: RegisterNote): string {
  if (note?.action) return note.action;
  if (state.held) return state.registerOpen ? REGISTER_ACTIONS.check : REGISTER_ACTIONS.view;
  if (registerWaiting(state)) return REGISTER_ACTIONS.mark;
  return REGISTER_ACTIONS.view;
}

export function TodayRegisterList<T extends DayTimelineLesson>({
  lessons,
  now,
  onOpen,
  openId,
  notes,
}: {
  lessons: T[];
  now: Dayjs;
  onOpen: (lesson: T) => void;
  /** The lesson whose register sheet is open now: its row is marked current. */
  openId?: string | null;
  /** What this device knows about each register's save, by lesson id (useRegisterNotes). */
  notes?: Record<string, RegisterNote>;
}) {
  // The read is already in start order; each group keeps it (stable sort).
  const rows = lessons.map((lesson, i) => ({ lesson, i, state: lessonState(lesson, now) }));
  const needs = rows
    .filter((r) => groupOf(r.state) === "needs")
    .sort((a, b) => needsRank(a.state) - needsRank(b.state) || a.i - b.i);
  const later = rows.filter((r) => groupOf(r.state) === "later");
  // Saved before cancelled, each in start order.
  const done = rows
    .filter((r) => groupOf(r.state) === "done")
    .sort((a, b) => Number(a.state.kind === "cancelled") - Number(b.state.kind === "cancelled") || a.i - b.i);
  const firstWaitingId = needs[0]?.lesson.id ?? null;
  const late = needs.filter((r) => r.state.kind === "unmarked").length;
  const openNow = needs.length - late;

  const time = (lesson: T, compact: boolean) => (
    <span className={cn("tabular-nums", compact ? "self-center" : "self-start pt-0.5 [@container(min-width:36rem)]:self-center")}>
      <span className="block text-hec-body font-semibold text-hec-ink">{lesson.start_time.slice(0, 5)}</span>
      {!compact && <span className="block text-hec-small text-hec-ink-soft">to {lesson.end_time.slice(0, 5)}</span>}
    </span>
  );

  const badge = (state: LessonState, lessonId: string) => {
    const cancelled = state.kind === "cancelled";
    const Icon = cancelled ? Ban : state.held ? CircleCheck : KIND_ICON[state.kind];
    return (
      // Remembered per lesson: a row that moves into "Done today" after its save still fades its new state in
      // once (it mounts in another list), and never on a revisit (R4 Minor 8).
      <StateChange stateKey={`${state.held ? "held" : state.kind}:${state.registerOpen ? "open" : "shut"}`} memoryId={`lesson:${lessonId}`}>
        <StatusBadge tone={state.tone} icon={Icon}>
          {state.word}
        </StatusBadge>
      </StateChange>
    );
  };

  const classLine = (lesson: T) => (
    <span className="block min-w-0 whitespace-normal break-words text-balance text-hec-body font-semibold text-hec-ink [hyphens:none]">
      {lesson.class_name}
    </span>
  );
  /**
   * The whole row's spoken name (the row is one button): class, time, state, this device's note, action. A failed
   * save is said with its reason, as the eye reads it under the badge (C2 TCH, R5 Minor 13).
   */
  const spoken = (lesson: T, state: LessonState, action: string) => {
    const note = notes?.[lesson.id];
    const noteWords = note ? ` ${note.word}.${note.kind === "failed" && note.sentence ? ` ${note.sentence}` : ""}` : "";
    return `${lesson.class_name}, ${lesson.start_time.slice(0, 5)} to ${lesson.end_time.slice(0, 5)}. ${state.word}.${noteWords} ${action}`;
  };

  /** A full row: "Needs you" and "Later today". */
  const renderRow = ({ lesson, state }: { lesson: T; state: LessonState }, tone: "needs" | "later") => {
    const note = notes?.[lesson.id];
    const action = actionFor(state, note);
    const filled = lesson.id === firstWaitingId;
    const sentence = sentenceFor(lesson, state);
    const current = !!openId && openId === lesson.id;
    return (
      <li key={lesson.id} className={ROW_ITEM}>
        <button
          type="button"
          // Where focus goes back to when this lesson's register closes (the attendance page; R7: a register opened
          // by a link had no trigger, so focus fell to the page's body).
          data-register-row={lesson.id}
          onClick={() => onOpen(lesson)}
          aria-label={spoken(lesson, state, action)}
          aria-current={current ? "true" : undefined}
          className={cn(
            ROW_GRID,
            "group gap-y-3 px-4 py-4 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 sm:px-5",
            tone === "later" && "py-3 sm:py-3",
            current && "bg-hec-sunken",
            FOCUS,
          )}
        >
          {time(lesson, false)}
          <span className="min-w-0 space-y-1.5">
            {classLine(lesson)}
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {badge(state, lesson.id)}
              {sentence && <span className="text-pretty text-hec-small tabular-nums text-hec-ink-soft">{sentence}</span>}
            </span>
            {note && (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <RegisterNoteBadge note={note} lessonId={lesson.id} />
                {note.sentence && <span className="text-pretty text-hec-small text-hec-ink-soft">{note.sentence}</span>}
              </span>
            )}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              PILL,
              "col-start-2 [@container(min-width:36rem)]:col-start-auto",
              tone === "needs"
                ? "w-full [@container(min-width:36rem)]:w-auto"
                : "justify-start px-0 [@container(min-width:36rem)]:justify-center [@container(min-width:36rem)]:px-4",
              filled
                ? "bg-hec-action text-hec-on-action group-hover:bg-hec-action/90"
                : tone === "needs"
                  ? "border border-hec-line-strong bg-hec-raised text-hec-ink group-hover:bg-hec-sunken"
                  : "text-hec-ink-soft group-hover:text-hec-ink",
            )}
          >
            {action}
          </span>
        </button>
      </li>
    );
  };

  /** A done lesson, one line: time | class and state | action word. */
  const renderDone = ({ lesson, state }: { lesson: T; state: LessonState }) => {
    const cancelled = state.kind === "cancelled";
    const current = !!openId && openId === lesson.id;
    const line = (
      <>
        {time(lesson, true)}
        {/* On a phone the badge goes under the class name, so a two-word name keeps its line beside "No
            register" (R4 Minor 10: "Kindy / Sunbeams" broke); side by side from sm. */}
        <span className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
          {classLine(lesson)}
          {badge(state, lesson.id)}
          {notes?.[lesson.id] && <RegisterNoteBadge note={notes[lesson.id]} lessonId={lesson.id} />}
        </span>
      </>
    );
    if (cancelled) {
      return (
        <li key={lesson.id} className={ROW_ITEM}>
          <div className={cn(DONE_GRID, "min-h-hec-target gap-y-1 px-4 py-2 sm:px-5")}>
            {line}
            <span className="text-right text-hec-small text-hec-ink-soft">{REGISTER_WORDS.noRegister}</span>
          </div>
        </li>
      );
    }
    const action = actionFor(state, notes?.[lesson.id]);
    return (
      <li key={lesson.id} className={ROW_ITEM}>
        <button
          type="button"
          data-register-row={lesson.id}
          onClick={() => onOpen(lesson)}
          aria-label={spoken(lesson, state, action)}
          aria-current={current ? "true" : undefined}
          className={cn(
            DONE_GRID,
            "group min-h-hec-target gap-y-1 px-4 py-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 sm:px-5",
            current && "bg-hec-sunken",
            FOCUS,
          )}
        >
          {line}
          <span className="text-right text-hec-small font-semibold text-hec-ink-soft group-hover:text-hec-ink">
            {action}
          </span>
        </button>
      </li>
    );
  };

  const groupHeading = "text-hec-h3 font-semibold text-hec-ink";
  const quietHeading = "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft";

  return (
    <div className="space-y-8">
      {needs.length > 0 && (
        <section aria-labelledby="registers-needs" className="space-y-3">
          <div className="space-y-1">
            <h3 id="registers-needs" className={groupHeading}>
              {countSentence(needs.length)}
            </h3>
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              {[
                late > 0 ? `${late} finished, ${REGISTER_WORDS.notMarked.toLowerCase()}` : null,
                openNow > 0 ? `${openNow} open now` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <ul className={cn(LIST_BOX, "divide-y divide-hec-line overflow-hidden rounded-hec-lg border border-hec-line-strong bg-hec-surface shadow-hec-1")}>
            {needs.map((r) => renderRow(r, "needs"))}
          </ul>
        </section>
      )}
      {later.length > 0 && (
        <section aria-labelledby="registers-later" className="space-y-3">
          <h3 id="registers-later" className={quietHeading}>
            Later today
          </h3>
          <ul className={cn(LIST_BOX, "divide-y divide-hec-line overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface")}>
            {later.map((r) => renderRow(r, "later"))}
          </ul>
        </section>
      )}
      {done.length > 0 && (
        <section aria-labelledby="registers-done" className="space-y-3">
          <h3 id="registers-done" className={quietHeading}>
            Done today
          </h3>
          <ul className={cn(LIST_BOX, "divide-y divide-hec-line overflow-hidden rounded-hec-lg border border-hec-line")}>
            {done.map(renderDone)}
          </ul>
        </section>
      )}
    </div>
  );
}
