/**
 * "Close <Month>?" before a payroll month is closed (DESIGN_SYSTEM s.14).
 *
 * Presentational only. It runs nothing itself: `onConfirm` is
 * PayrollMonthLock's own close, unchanged, and the figures in the sentences
 * are the ones PayrollMonthLock already printed under its button before
 * this dialog existed. It differs from ConfirmDestructiveDialog in one way
 * the design system asks for: a refused close stays open and says why
 * inside the dialog (close-payroll-month's refusals name people and what to
 * do), instead of closing behind a toast.
 *
 * C11 (R14-FINANCE Minors 4 and 8): wider from `sm` with one column that cannot
 * outgrow it, and a footer that wraps (at 1280 the two buttons were wider than
 * the 400-px column, so the text, the red box and the button were cut at the
 * right edge); "Keep it open"; "member" / "members". The month still running
 * is said plainly, with the lessons still scheduled and their amount when
 * payroll sent them, and the button reads "Close <Month> early". What closing
 * does is unchanged.
 */
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { PAYROLL_LOCK } from "@/lib/copy/payrollReports";

/** An amount inside a sentence, never broken between its digits and ₫ (money is never cut). */
const keepWhole = (amount: string) => amount.replace(" ", "\u00A0");

export interface ClosePayrollMonthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "November 2026". */
  monthLabel: string;
  /** The amount sentence's figure, already formatted ("12.300.000 ₫"). */
  amountText: string;
  /** How many members of staff earn something this month. */
  staffCount: number;
  /** "December 2026": where a correction found after the close is paid. */
  correctionMonthLabel: string;
  /** C11: the month has not ended in Hanoi (it is the current month): said, and the button reads "early". */
  notEnded?: boolean;
  /** C11: the lessons still scheduled in it and their amount, as payroll sent them (formatted); null when not known. */
  stillScheduled?: { lessons: number; amountText: string } | null;
  /** True while close-payroll-month is running. */
  busy: boolean;
  /** The refusal, in words, from the last attempt; null when there is none. */
  error: string | null;
  onConfirm: () => void;
}

export function ClosePayrollMonthDialog({
  open,
  onOpenChange,
  monthLabel,
  amountText,
  staffCount,
  correctionMonthLabel,
  notEnded = false,
  stillScheduled = null,
  busy,
  error,
  onConfirm,
}: ClosePayrollMonthDialogProps) {
  return (
    // Escape and the scrim keep the month open; neither works while it runs.
    <AlertDialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <AlertDialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">Close payroll for {monthLabel}?</AlertDialogTitle>
          <AlertDialogDescription className="break-words tabular-nums">
            {PAYROLL_LOCK.closing(keepWhole(amountText), staffCount)}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {notEnded && (
          <div role="note" className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink" data-payroll-not-ended="">
            <p className="font-medium text-hec-warn">{PAYROLL_LOCK.notEndedTitle(monthLabel)}</p>
            <p className="mt-1 break-words tabular-nums">
              {PAYROLL_LOCK.notEnded(stillScheduled?.lessons ?? null, stillScheduled ? keepWhole(stillScheduled.amountText) : null, correctionMonthLabel)}
            </p>
          </div>
        )}

        <div className="rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-4 text-hec-small text-hec-ink">
          <p className="font-medium text-hec-danger">What will change</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>The figures are frozen as payroll works them out at the moment you close. From then on payroll reports what {monthLabel} was closed at, and the database refuses to overwrite them.</li>
            <li>Sessions and attendance stay editable. A correction found after this is not paid in {monthLabel}: this panel shows the difference and offers to carry it into {correctionMonthLabel}.</li>
            <li>An administrator can reopen {monthLabel} from this panel, with a reason that is kept on the record. Reopening rewrites the record of what was paid.</li>
          </ul>
        </div>

        {error && (
          <p role="alert" className="whitespace-pre-line break-words text-hec-small font-medium text-hec-danger">
            {monthLabel} was not closed. {error}
          </p>
        )}

        <AlertDialogFooter className="sm:flex-wrap">
          {/* First in the markup, so it has focus when the dialog opens and
              sits under the thumb at 375 px (the footer stacks reversed). */}
          <AlertDialogCancel disabled={busy} className="min-h-hec-target whitespace-normal text-center">{PAYROLL_LOCK.keepOpen}</AlertDialogCancel>
          <Button variant="destructive" className="min-h-hec-target w-full whitespace-normal text-center sm:w-auto" disabled={busy} onClick={onConfirm}>
            {busy ? "Closing…" : PAYROLL_LOCK.closeButton(monthLabel, notEnded)}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
