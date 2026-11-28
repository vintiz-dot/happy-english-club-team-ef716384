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
  busy,
  error,
  onConfirm,
}: ClosePayrollMonthDialogProps) {
  return (
    // Escape and the scrim keep the month open; neither works while it runs.
    <AlertDialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">Close payroll for {monthLabel}?</AlertDialogTitle>
          <AlertDialogDescription className="break-words tabular-nums">
            Closing records {amountText} against {staffCount} member(s) of staff and books it to expenditures once.
          </AlertDialogDescription>
        </AlertDialogHeader>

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

        <AlertDialogFooter>
          {/* First in the markup, so it has focus when the dialog opens and
              sits under the thumb at 375 px (the footer stacks reversed). */}
          <AlertDialogCancel disabled={busy}>Keep {monthLabel} open</AlertDialogCancel>
          <Button variant="destructive" className="w-full sm:w-auto" disabled={busy} onClick={onConfirm}>
            {busy ? "Closing…" : `Close ${monthLabel}`}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
