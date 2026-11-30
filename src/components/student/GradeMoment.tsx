/**
 * The moment a teacher's grade reaches a child (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5, Phase 7 round 1; Aurelia
 * STU-DOING). ONE moment per visit: the newest grade the teacher marked (the caller asks momentGate first). It shows
 * only the teacher's own grade and, when the data the page already holds has it, the date it was marked and the
 * teacher's words, unedited. The teacher's name is not on this page's data, so none is shown. Nothing here is
 * computed or invented. The form by band is RewardMoment's; the grade itself is a medallion in the style of the
 * badge shelf (a brass rim and an inner ring), except for the teen band, whose Seal is the medallion.
 */
import { format } from "date-fns";
import { RewardMoment } from "@/components/student/RewardMoment";
import { Bi } from "@/components/student/band/Bi";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useCopy } from "@/lib/copy/useCopy";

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

function markedDate(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : format(d, "d MMM");
}

export function GradeMoment({ grade, title, className, feedback, gradedAt, more, onClose, onSee }: GradeMomentProps) {
  const { en } = useCopy();
  const { band } = useAgeBand();
  const line = en("grade.line", { grade });
  const on = markedDate(gradedAt);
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

      <p className="mt-3 whitespace-normal break-words text-hec-small text-hec-ink-soft">
        “{title}” · {className}
        {on ? <span className="tabular-nums"> · {en("hwl.gradedOn", { date: on })}</span> : null}
      </p>

      {feedback ? (
        <div className="mt-4 rounded-hec-md border border-hec-line bg-hec-paper p-3 text-left">
          <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft"><Bi k="grade.wrote" /></p>
          <p className="mt-1 whitespace-pre-wrap break-words text-hec-body text-hec-ink">{feedback}</p>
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
