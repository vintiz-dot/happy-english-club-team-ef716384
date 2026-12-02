/**
 * C5 STU (R8-STUDENT V2, V4, V5, V10): the one failure look of the student's hand-in and of the class catalogue's note.
 * A tinted panel with its icon BESIDE the words (never on a row of its own), `role="alert"`, and the words in the
 * student copy with the Vietnamese beneath only for the bands that read it (Bi). It is the only thing that says the
 * failure: no toast is sent beside it (V4).
 *   tone "danger"  a send or a read that failed. A failed SEND has no button here: the one way to send again is the
 *                  sheet's primary, which then reads "Try again" (V2). A failed READ has its Try again here.
 *   tone "warn"    a quiet one-sentence note beside content that loaded fine (the catalogue's requests, V10; a hand-in
 *                  that is saved but could not be read back yet, R9 W10), its Try again a text button, so it never
 *                  outweighs what the child came for.
 * Presentational: it takes words and a callback, and fetches nothing.
 *
 * C6 STU (R9-STUDENT W10): the warn note's Try again takes back its own 12 px inner space (`-ml-3`), so when it wraps
 * under the sentence its icon and words sit on the note's icon and sentence columns, not 12 px to their right.
 *
 * C7 STU (R10-STUDENT X5): `bare`, for the warn note inside another panel (the leaf "Handed in" box of a hand-in that
 * could not be read back yet): no border, tint or padding of its own, so it is not a warn box nested in a leaf box.
 * Its icon takes the 20 px column of the box's own "Handed in" tick, so the sentence starts where that line's does;
 * Try again stays the quiet text button. Still an alert.
 */
import { forwardRef } from "react";
import { AlertCircle, RotateCw } from "lucide-react";
import { Bi } from "@/components/student/band/Bi";
import { BUTTON_QUIET, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import { pressClass } from "@/components/fx/Pressable";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";

export interface FailPanelProps {
  /** what failed, in the school's words (never the server's) */
  title: StudentCopyKey;
  /** what is safe, and what to do */
  body?: StudentCopyKey | null;
  tone?: "danger" | "warn";
  /** shows Try again; leave it out where the sheet's primary already sends again */
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
  /** the warn note inside another panel: no border, tint or padding of its own (R10 X5); ignored for danger */
  bare?: boolean;
}

export const FailPanel = forwardRef<HTMLDivElement, FailPanelProps>(function FailPanel(
  { title, body, tone = "danger", onRetry, retrying = false, className, bare = false },
  ref,
) {
  const retry = onRetry ? (
    <button
      type="button"
      onClick={onRetry}
      disabled={retrying}
      className={cn(
        tone === "warn"
          ? cn(BUTTON_QUIET, "-my-1 -ml-3 shrink-0 px-3 text-hec-small underline-offset-4 hover:underline")
          : cn(BUTTON_SECONDARY, "max-w-full shrink-0 justify-center px-4 text-hec-small"),
        pressClass,
        FOCUS,
      )}
    >
      <RotateCw className={cn("h-4 w-4 shrink-0", retrying && "motion-safe:animate-spin")} aria-hidden />
      {/* C10 STU (R13 nit): the quiet note's "Try again / Thử lại" start on one edge (a button centres its lines, which
          set the Vietnamese about 10 px right of the English) */}
      <Bi k={retrying ? "next.retrying" : "hwd.retry"} viClassName="text-hec-caption" className={tone === "warn" ? "text-left" : undefined} />
    </button>
  ) : null;

  if (tone === "warn") {
    return (
      <div
        ref={ref}
        role="alert"
        className={cn(
          "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1",
          !bare && "rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2",
          className,
        )}
      >
        <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 text-hec-small text-hec-ink">
          {bare ? (
            // the column of the panel's own 20 px tick above it (R10 X5)
            <span aria-hidden className="flex w-5 shrink-0 justify-center pt-0.5">
              <AlertCircle className="h-4 w-4 text-hec-warn" aria-hidden />
            </span>
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden />
          )}
          {/* C10 STU (R13 A5): pretty, so the note never ends on one word ("...chưa hiện ra / được.") */}
          <Bi k={title} viClassName="text-hec-caption" className="min-w-0 text-pretty" />
        </p>
        {retry}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      role="alert"
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-4 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-hec-danger" aria-hidden />
        <div className="min-w-0 space-y-1">
          <p className="text-hec-body font-semibold text-hec-ink">
            <Bi k={title} />
          </p>
          {body && (
            <p className="text-hec-small text-hec-ink-soft">
              <Bi k={body} />
            </p>
          )}
        </div>
      </div>
      {retry}
    </div>
  );
});
