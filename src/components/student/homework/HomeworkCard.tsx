/**
 * One homework, as a compact card (Aurelia STU-DOING): class, a state badge in words, the title across the whole
 * card width, a plain date line, and ONE clear action. Overdue work is never red and never "late" (owner, brief G2):
 * it shows the due date as plain text under a neutral "To do". Used on the homework page and, compact, on the home's
 * "Also open" list.
 *
 * Layout rule that keeps text from collapsing: the title, and the preview under it, each get the WHOLE card width on
 * their own row. The small things (state, date, files, grade) sit on rows of their own that wrap.
 *
 * C8 STU (R11-STUDENT Y4): for the bands that read Vietnamese, the state badge and the date line carry it beneath, as
 * the homework sheet's header does (StateWords.tsx).
 *
 * C10 STU (R13-STUDENT A4, A5): the class name is balanced, so "Starters Stars (Mon/Wed)" never leaves "(Mon/Wed)"
 * alone on a line; the PDF button raises no toast (the child's screen), and a sheet that could not be made is said on
 * a row of its own under the card's action, in the child's words, with Try again.
 */
import { CalendarDays, ChevronRight, Clock, Paperclip, Star } from "lucide-react";
import { StatusBadge, surfaceClass } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { HomeworkPdfDownload } from "@/components/homework/HomeworkPdfDownload";
import { pressable } from "@/components/fx/PaperPress";
import { FOCUS } from "@/components/student/nova/ivory";
import { useCopy } from "@/lib/copy/useCopy";
import { clipLine, richTextPreview } from "@/lib/richText";
import { hasBody } from "@/lib/studentHomework";
import { cn } from "@/lib/utils";
import type { StudentCopyKey } from "@/lib/copy/student";
import { calmState, dateLine } from "./homeworkLook";
import { BadgeWords, DateWords } from "./StateWords";
import { FileOpenFailed } from "./FileOpen";

interface Props {
  homework: any;
  /** whose homework it is: the sheet (PDF) reads the homework's text for this child when it is pressed */
  studentId?: string;
  onOpen: () => void;
  /** Dashboard version: no preview text, no PDF button. */
  compact?: boolean;
  index?: number;
  /** kept for the callers that pass it; the card no longer draws an emoji in any band */
  plain?: boolean;
  /**
   * C10 FAM (R13-FAMILY Minor 1): a family login reads the card, it does not do the homework: the action says "Open",
   * never "Start". The state, the date and the rest are the same.
   */
  forParent?: boolean;
}

/** "PDF" on the card's small button, and, for a screen reader, what it is in the child's words (C11 STU, R14 B6). */
function PdfWord({ k }: { k: StudentCopyKey }) {
  return (
    <span>
      <span aria-hidden="true">PDF</span>
      <span className="sr-only">
        <Bi k={k} />
      </span>
    </span>
  );
}

export function HomeworkCard({ homework, studentId, onOpen, compact = false, index = 0, forParent = false }: Props) {
  const { en, beneath } = useCopy();
  const looked = calmState(homework);
  const state = forParent && looked.cta === "hwl.cta.start" ? { ...looked, cta: "hwl.cta.open" as const } : looked;
  const line = dateLine(homework);
  const preview = compact ? "" : homework.body === undefined ? clipLine(homework.body_preview, 140) : richTextPreview(homework.body, 140);
  const grade = state.kind === "graded" ? homework.submission?.grade : null;
  const files = homework.homework_files?.length || 0;
  const className = homework.classes?.name || en("hwl.classFallback");

  // the one filled button of a screen belongs to the first open homework. C3 STU (R6): in ink, the colour of every
  // other student primary (Home's hero, the sheet's foot), no longer brass
  const hero = index === 0 && state.open;
  return (
    <article className={cn(surfaceClass("plain", "sm"), "flex flex-col gap-3", pressable)}>
      {/* Row 1: class + state, the state in words */}
      <div className="flex min-w-0 items-start justify-between gap-2">
        <span className="min-w-0 whitespace-normal break-words text-balance text-hec-small text-hec-ink-soft">{className}</span>
        {/* STU-PAGES-R3 (m6, R1 #21): "Due today / tomorrow" carries a clock, not the warning triangle */}
        {/* R11 Y4: its Vietnamese beneath for the bands that read it; each line kept whole, as the short label was */}
        <StatusBadge tone={state.tone} icon={state.tone === "warn" ? Clock : undefined} nowrap>
          <BadgeWords k={state.badge} />
        </StatusBadge>
      </div>

      {/* Row 2: the title, full width. The whole card opens it. */}
      <button
        type="button"
        onClick={onOpen}
        tabIndex={-1}
        className="block w-full text-left outline-none after:absolute after:inset-0 after:rounded-hec-lg after:content-['']"
      >
        <h3 className="min-w-0 whitespace-normal break-words text-hec-h3 font-semibold text-hec-ink [hyphens:none]">
          {homework.title || en("hwl.untitled")}
        </h3>
      </button>

      {/* Row 3: what the task is about, as plain text */}
      {preview && <p className="-mt-1 break-words text-hec-small text-hec-ink-soft">{preview}</p>}

      {/* Row 4: facts */}
      {(line || grade || files > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-hec-small text-hec-ink-soft">
          {line && (
            <span className={cn("inline-flex gap-2 tabular-nums", beneath ? "items-start" : "items-center")}>
              <CalendarDays className={cn("h-4 w-4 shrink-0", beneath && "mt-0.5")} aria-hidden />
              <DateWords line={line} />
            </span>
          )}
          {files > 0 && !compact && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-4 w-4 shrink-0" aria-hidden />
              {files === 1 ? en("hwl.filesOne") : en("hwl.filesMany", { n: files })}
            </span>
          )}
          {grade && (
            <span className="inline-flex items-center gap-1 rounded-full border border-hec-brass/40 px-3 py-0.5 font-medium text-hec-brass">
              <Star className="h-4 w-4 shrink-0" aria-hidden />
              {grade}
            </span>
          )}
        </div>
      )}

      {/* Row 5: one clear thing to do. A4 (C10): it wraps only for the PDF's failure line, which takes a row of its own */}
      <div className="relative z-10 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "inline-flex min-h-hec-target flex-1 items-center justify-center gap-2 rounded-hec-md px-6 text-hec-body font-medium transition-colors duration-hec-hover ease-hec",
            hero
              ? "bg-hec-action text-hec-on-action hover:bg-hec-action/90"
              : "border border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
            FOCUS,
          )}
        >
          <Bi k={state.cta} viClassName={hero ? "text-hec-on-action/80" : undefined} />
          <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
        </button>
        {!compact && hasBody(homework) && (
          // (`contents`: the button and, after a failure, its line are the row's own items; the button never shrinks)
          <div className="contents [&>button]:shrink-0">
            <HomeworkPdfDownload
              homework={homework}
              studentId={studentId}
              className={className}
              variant="chunky"
              child={{
                // C11 STU (R14 B6): the button's words in both languages. "PDF" stays the visible word (it is the
                // same in both); a screen reader hears what it is ("Homework sheet (PDF)"), no longer English only
                label: <PdfWord k="hwd.pdf" />,
                making: <PdfWord k="hwd.pdfMaking" />,
                open: <Bi k="hwd.pdfOpenCard" viClassName="text-hec-caption" />,
                failure: (retry) => <FileOpenFailed k="hwd.pdfFail" onRetry={retry} className="basis-full" />,
              }}
            />
          </div>
        )}
      </div>
    </article>
  );
}
