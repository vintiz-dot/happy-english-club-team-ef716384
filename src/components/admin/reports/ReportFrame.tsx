/**
 * The one frame every Reports view opens with (Aurelia C1 FIN-PAY-REP): what
 * the view answers, in a sentence, and the control that picks its period (or
 * the sentence that says what period it covers). Executive, Top level,
 * Forensic and Checks all start the same way, so the period is found in the
 * same place on each. Presentational: no data, no server call, no figure.
 */
import type { ReactNode } from "react";

export function ReportFrame({
  answers,
  period,
  control,
}: {
  /** What this view answers, one sentence (src/lib/copy/payrollReports.ts REPORT_VIEW). */
  answers: ReactNode;
  /** The period every figure below covers, in words ("November 2026, in VND"). */
  period?: ReactNode;
  /** The month picker, when the view has one. */
  control?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 border-b border-hec-line pb-6 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0 max-w-prose space-y-1">
        <p className="text-hec-body text-hec-ink">{answers}</p>
        {period ? <p className="text-hec-small text-hec-ink-soft">{period}</p> : null}
      </div>
      {control ? <div className="w-full min-w-0 sm:w-auto">{control}</div> : null}
    </div>
  );
}
