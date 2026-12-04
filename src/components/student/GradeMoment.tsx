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
 *
 * C9 STU (R12-STUDENT Z1, Z8, 2 Dec 2026): in the young and early bands a long comment folds at THREE lines (four for
 * junior and teen, whose card fits), and while it is folded the moment is compact: Pip is drawn at 88 px beside the
 * grade's medallion, in one row (RewardMoment `compact`, `hero`), so the folded card fits a 375 x 812-844 phone with
 * "Read all / Đọc hết" whole above the foot. "Read all" brings the opened comment into view inside the card (the
 * comment's box at the top of the words, its first line in sight); "Show less" takes the words back to their top. The
 * fold is measured again when the card's width changes (a phone turned). "See it"'s Vietnamese is balanced ("Xem bài
 * này" never leaves "này" alone at 200 % text), and the chevron turns at once when the motion setting is Off.
 *
 * C10 STU (R13-STUDENT A2, 2 Dec 2026): the fold and Pip's size are decided at the first render from what is known then
 * (momentLayout.ts `gradeMomentStart`): the band (three lines or four), the comment's length against the text scale (at
 * 200 % text half as many characters fold), and the screen's height: in the young and early bands Pip is small beside
 * the medallion on any phone (900 px tall or less), whatever the comment, so the early band's short comment on an
 * 812 px phone no longer waits for a measurement to step him down. The drawn fold is still measured (a long comment
 * that fits loses its button), and again once the fonts have arrived, applied before that frame is painted.
 */
import { useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDown } from "lucide-react";
import {
  MomentHero,
  RewardMoment,
  readTextScale,
  remeasureAfterFirstPaint,
  useScreenQuery,
} from "@/components/student/RewardMoment";
import { FOLD_LINES_YOUNG, PHONE_SCREEN, SHORT_SCREEN, gradeMomentStart, pipBand, pipSmallOn } from "@/components/student/momentLayout";
import { Bi } from "@/components/student/band/Bi";
import { CAPTION_VI, shortDate, shortDateVi } from "@/components/student/homework/homeworkLook";
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import { useMotionLevel } from "@/components/fx/motion";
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

// Y1: a comment longer than about five lines of the card at the young scale, or of more lines than the fold shows,
// starts folded; Z1: three lines in the young and early bands, four for the others. The rule and its figures are
// momentLayout.ts's (C10 STU, R13 A2: decided at the first render, with the text scale); the fold is measured once
// drawn, and a comment that fits loses the button.

/**
 * "Fri 4 Dec", and "4/12" for the Vietnamese beneath: the one day line of the list card, the sheet and the home
 * (homeworkLook `shortDate` / `shortDateVi`). C11 STU (R14 B6): it was "4 Dec" (date-fns, no weekday) here and in the
 * sheet's result box while the card said "Graded Fri 4 Dec".
 */
function markedDate(iso?: string | null): { en: string; vi: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : { en: shortDate(d), vi: shortDateVi(d) };
}

export function GradeMoment({ grade, title, className, feedback, gradedAt, more, onClose, onSee }: GradeMomentProps) {
  const { en, vi, beneath } = useCopy();
  const { band } = useAgeBand();
  const level = useMotionLevel();
  const line = en("grade.line", { grade });
  const on = markedDate(gradedAt);
  // A2 (C10): what the first frame is laid out from: the screen's height (followed if it changes: a phone turned) and
  // the text scale (read once, as the moment is created)
  const short = useScreenQuery(SHORT_SCREEN);
  const phone = useScreenQuery(PHONE_SCREEN);
  const [textScale] = useState(readTextScale);
  const screen = { short, phone, textScale };
  // Y1: a long comment starts folded, with "Read all" to open it in place. Z1: three lines in the young and early
  // bands (Pip shares their card), four for junior and teen. A2: by its length against the text scale
  const { foldLines, folds: long } = gradeMomentStart(band, feedback, screen);
  const commentId = useId();
  const commentRef = useRef<HTMLParagraphElement>(null);
  /** Z1: the comment's box ("Your teacher says" and the words), brought to the top of the card's words on "Read all" */
  const commentBoxRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  /** the folded comment turned out to fit in its lines once drawn: no button (unknown until measured) */
  const [fits, setFits] = useState(false);
  // Measured with the fold's own height (its lines times the line height), so the same sum holds folded or not; and
  // measured again when the comment's size changes (Z1 nit: a phone turned), not only on mount and on "Show less".
  // A2 (C10): and once more a frame after it appears and when the fonts arrive, applied before that frame is painted.
  useLayoutEffect(() => {
    const el = commentRef.current;
    if (!long || open || !el) return undefined;
    const measure = () => {
      if (el.clientHeight === 0) return;
      let lineHeight = Number.NaN;
      try {
        lineHeight = parseFloat(window.getComputedStyle(el).lineHeight);
      } catch {
        lineHeight = Number.NaN;
      }
      const room = Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight * foldLines : el.clientHeight;
      setFits(el.scrollHeight <= room + 1);
    };
    measure();
    const stopLater = remeasureAfterFirstPaint(() => {
      try {
        flushSync(measure);
      } catch {
        measure();
      }
    });
    if (typeof ResizeObserver === "undefined") return stopLater;
    const watch = new ResizeObserver(() => measure());
    watch.observe(el);
    return () => {
      stopLater();
      watch.disconnect();
    };
  }, [long, open, feedback, foldLines]);
  const folds = long && !fits;
  /**
   * Z1, A2 (C10): Pip small beside the medallion while the comment is folded, and in the young and early bands on any
   * phone (900 px or less) or short screen from the first frame, whatever the comment (momentLayout `pipSmallOn`)
   */
  const compact = folds || (pipBand(band) && pipSmallOn(screen));

  // Z1: "Read all" brings the opened comment into view inside the card (its box at the top of the words, the first
  // line in sight); "Show less" takes the words back to their top. Instant, except at full motion.
  const scrollAsk = useRef<"comment" | "top" | null>(null);
  useLayoutEffect(() => {
    const ask = scrollAsk.current;
    scrollAsk.current = null;
    const box = commentBoxRef.current;
    const words = box?.closest<HTMLElement>("[data-moment-words]") ?? null;
    if (!ask || !box || !words) return;
    const top =
      ask === "top" ? 0 : Math.max(0, words.scrollTop + box.getBoundingClientRect().top - words.getBoundingClientRect().top - 8);
    if (typeof words.scrollTo === "function") words.scrollTo({ top, behavior: level === "full" ? "smooth" : "auto" });
    else words.scrollTop = top;
  }, [open, level]);

  /** The grade's medallion (not the teen's: its Seal is the medallion). A small Pip stands beside it (RewardMoment). */
  const medallion =
    band === "teen" ? null : (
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
    );
  return (
    <RewardMoment
      label={`${en("grade.marked")} ${line}`}
      onClose={onClose}
      // Z8: "Xem bài này" balanced, so "này" is never alone on a line (200 % text)
      action={onSee ? { label: <Bi k="grade.see" viClassName="text-balance" />, onClick: onSee } : undefined}
      // Z1: a folded comment: Pip small, beside the medallion; A2 (C10): and on any phone in the young and early bands
      compact={compact}
      hero={medallion ?? undefined}
    >
      <p className="text-hec-small text-hec-ink-soft"><Bi k="grade.marked" /></p>

      {band === "teen" ? (
        <p className="mt-2 break-words font-display text-hec-h1 font-medium text-hec-ink">{line}</p>
      ) : (
        // drawn here while Pip is large (or there is none); beside a small Pip otherwise, never twice
        <MomentHero>
          <div className="mt-3 flex justify-center">{medallion}</div>
        </MomentHero>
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
        <div ref={commentBoxRef} data-moment-comment="" className="mt-4 rounded-hec-md border border-hec-line bg-hec-paper p-3 text-left">
          <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
            <Bi k="hwd.teacherSays" viClassName={CAPTION_VI} />
          </p>
          <p
            ref={commentRef}
            id={commentId}
            className={cn(
              "mt-1 whitespace-pre-wrap break-words text-pretty text-hec-body text-hec-ink",
              folds && !open && (foldLines === FOLD_LINES_YOUNG ? "line-clamp-3" : "line-clamp-4"),
            )}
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
                scrollAsk.current = open ? "top" : "comment";
                setOpen((v) => !v);
              }}
              className={cn(BUTTON_QUIET, "-ml-3 mt-1 px-3 text-left text-hec-small")}
            >
              <Bi k={open ? "grade.readLess" : "grade.readAll"} viClassName="text-hec-caption" />
              <ChevronDown
                aria-hidden
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform duration-hec-tab ease-hec [[data-hec-motion=off]_&]:transition-none",
                  open && "rotate-180",
                )}
              />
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
