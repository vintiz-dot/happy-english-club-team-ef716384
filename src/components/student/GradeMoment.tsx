/**
 * The moment a teacher's grade reaches a child (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5, Phase 7 round 1; Aurelia
 * STU-DOING). ONE moment per visit: the newest grade the teacher marked (the caller asks momentGate first). It shows
 * only the teacher's own grade and, when the data the page already holds has it, the date it was marked and the
 * teacher's words, unedited. The teacher's name is not on this page's data, so none is shown. Nothing here is
 * computed or invented. The form by band is RewardMoment's; the grade itself is a medallion in the style of the
 * badge shelf (a brass rim and an inner ring), except for the teen band, whose Seal is the medallion.
 *
 * C7 STU (R10-STUDENT X2, 2 Dec 2026): it says the graded result the way the homework sheet does. The title and the
 * class are one line (the separator never starts a line); the date is a line of its own below them, "Graded 1 Dec"
 * with "Đã chấm 1/12" beneath for the bands that read Vietnamese; the teacher's words are headed "Your teacher says" /
 * "Cô/thầy nói" (the sheet's label, its Vietnamese in its own case: CAPTION_VI), not a second name for them.
 *
 * C8 STU (R11-STUDENT Y1, Y5, 2 Dec 2026): a long comment (a video's approved feedback is a paragraph) shows its first
 * four lines and "Read all / Đọc hết", which opens the rest in place (the card's words then scroll; Close stays in
 * view, RewardMoment); a comment that fits shows no button. "See it" still opens the whole homework in its sheet. The
 * title-and-class line is balanced, so a class name never leaves one word ("(Mon/Wed)") alone on a new line.
 */
import { useId, useLayoutEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { ChevronDown } from "lucide-react";
import { RewardMoment } from "@/components/student/RewardMoment";
import { Bi } from "@/components/student/band/Bi";
import { CAPTION_VI } from "@/components/student/homework/homeworkLook";
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useCopy } from "@/lib/copy/useCopy";
import { cn } from "@/lib/utils";

export interface GradeMomentProps {
  grade: string;
  title: string;
  className: string;
  /** the teacher's own words from the submission the page already holds, shown unedited */
  feedback?: string | null;
  /** when the teacher marked it, from the same submission; shown only when it is there */
  gradedAt?: string | null;
  /** how many other grades were marked and wait behind this one */
  more: number;
  onClose: () => void;
  /** "See it": open the marked homework (C2 STU, R5 m17); not given = Close only */
  onSee?: () => void;
}

/**
 * Y1: a comment longer than this, or of more than four lines, starts folded to four lines. About four lines of the
 * card's width at the young scale; the fold is measured once drawn, and a comment that fits loses the button.
 */
const COMMENT_FOLD_CHARS = 160;
const COMMENT_FOLD_LINES = 4;

/** Is this comment long enough to start folded? (by its words; the drawn card confirms it, see below) */
function commentIsLong(text: string | null | undefined): boolean {
  if (!text) return false;
  return text.length > COMMENT_FOLD_CHARS || text.split(/\r?\n/).length > COMMENT_FOLD_LINES;
}

/** "1 Dec", and "1/12" for the Vietnamese beneath: the sheet's own form of the date (HomeworkSubmission). */
function markedDate(iso?: string | null): { en: string; vi: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : { en: format(d, "d MMM"), vi: format(d, "d/M") };
}

export function GradeMoment({ grade, title, className, feedback, gradedAt, more, onClose, onSee }: GradeMomentProps) {
  const { en, vi, beneath } = useCopy();
  const { band } = useAgeBand();
  const line = en("grade.line", { grade });
  const on = markedDate(gradedAt);
  // Y1: a long comment starts folded to four lines, with "Read all" to open it in place
  const commentId = useId();
  const commentRef = useRef<HTMLParagraphElement>(null);
  const long = commentIsLong(feedback);
  const [open, setOpen] = useState(false);
  /** the folded comment turned out to fit in its four lines once drawn: no button (unknown until measured) */
  const [fits, setFits] = useState(false);
  useLayoutEffect(() => {
    const el = commentRef.current;
    if (!long || open || !el || el.clientHeight === 0) return;
    setFits(el.scrollHeight <= el.clientHeight + 1);
  }, [long, open, feedback]);
  const folds = long && !fits;
  return (
    <RewardMoment
      label={`${en("grade.marked")} ${line}`}
      onClose={onClose}
      action={onSee ? { label: <Bi k="grade.see" />, onClick: onSee } : undefined}
    >
      <p className="text-hec-small text-hec-ink-soft"><Bi k="grade.marked" /></p>

      {band === "teen" ? (
        <p className="mt-2 break-words font-display text-hec-h1 font-medium text-hec-ink">{line}</p>
      ) : (
        <div className="mt-3 flex justify-center">
          <span
            className="relative flex h-24 w-24 flex-col items-center justify-center rounded-full border-[3px] border-hec-brass bg-hec-surface px-2 text-center shadow-hec-1"
            role="img"
            aria-label={line}
          >
            <span aria-hidden className="absolute inset-1.5 rounded-full border border-hec-brass/40" />
            <span aria-hidden className="relative min-w-0 break-words font-display text-hec-h1 font-medium leading-tight text-hec-ink">
              {grade}
            </span>
          </span>
        </div>
      )}

      {/* the separator stays with the title (a no-break space before it), so a wrapped line never starts with it; Y5:
          balanced, so the class name's last word is never alone on a line */}
      <p className="mt-3 whitespace-normal break-words text-balance text-hec-small text-hec-ink-soft">
        “{title}”{"\u00a0"}· {className}
      </p>
      {on ? (
        <p className="mt-1 text-hec-small tabular-nums text-hec-ink-soft">
          <span className="block">{en("hwl.gradedOn", { date: on.en })}</span>
          {beneath && (
            <span lang="vi" className="block text-hec-caption">
              {vi("hwl.gradedOn", { date: on.vi })}
            </span>
          )}
        </p>
      ) : null}

      {feedback ? (
        <div className="mt-4 rounded-hec-md border border-hec-line bg-hec-paper p-3 text-left">
          <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
            <Bi k="hwd.teacherSays" viClassName={CAPTION_VI} />
          </p>
          <p
            ref={commentRef}
            id={commentId}
            className={cn("mt-1 whitespace-pre-wrap break-words text-pretty text-hec-body text-hec-ink", folds && !open && "line-clamp-4")}
          >
            {feedback}
          </p>
          {folds && (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={commentId}
              onClick={(e) => {
                e.stopPropagation();
                setOpen((v) => !v);
              }}
              className={cn(BUTTON_QUIET, "-ml-3 mt-1 px-3 text-left text-hec-small")}
            >
              <Bi k={open ? "grade.readLess" : "grade.readAll"} viClassName="text-hec-caption" />
              <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 transition-transform duration-hec-tab ease-hec", open && "rotate-180")} />
            </button>
          )}
        </div>
      ) : null}

      {more > 0 && (
        <p className="mt-4 text-hec-small text-hec-ink-soft">
          {more === 1 ? <Bi k="grade.moreOne" /> : <Bi k="grade.moreMany" vars={{ n: more }} />}
        </p>
      )}
    </RewardMoment>
  );
}
