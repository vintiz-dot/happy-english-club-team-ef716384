/**
 * "Are you sure?" before a destructive action (DESIGN_SYSTEM s.14), on the
 * existing AlertDialog primitive.
 *
 * The title is a question that names the thing; the description says what
 * will change. Two buttons, each saying what it does: the safe one ("Keep
 * ...") has focus first and is what Escape does; the destructive one runs
 * `onConfirm` - the caller's own handler, unchanged - says what is happening
 * while it runs, and the dialog closes when it has finished.
 *
 * If the handler's promise rejects (the server said no, or the request
 * failed), the dialog STAYS OPEN and says so in words, with the safe button
 * still there: a destructive action must never look done when it was not
 * (Aurelia, 29 Nov 2026; it used to close and leave the failure to a toast).
 * A handler that returns nothing (a plain `mutate`) closes at once, as before.
 *
 * While the handler runs, the action button says `busyLabel` in words, with a still hourglass and
 * `aria-busy`, and a polite status line says it once for a screen reader (Aurelia C4, R7 Minor 1). The
 * shared Button is NOT handed the promise: it would hide the label behind its own spinner, which spins
 * at the app's motion level "off" and leaves a busy button with no name. Props and tones are unchanged;
 * `ConfirmDialog` is the same component under the name of what it now also does (confirm, not only delete).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Hourglass } from "lucide-react";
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
import { useIvory } from "@/hooks/useIvory";

interface ConfirmDestructiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  keepLabel: string;
  actionLabel: string;
  busyLabel: string;
  onConfirm: () => unknown | Promise<unknown>;
  /** "danger" (default): a deletion or a reversal, drawn red. "confirm": a deliberate step that is not destructive
   *  (approving a lesson report for families), drawn as the page's primary. The safe button and the
   *  stay-open-on-failure behaviour are the same (Aurelia C3). */
  tone?: "danger" | "confirm";
}

export function ConfirmDestructiveDialog({
  open,
  onOpenChange,
  title,
  description,
  keepLabel,
  actionLabel,
  busyLabel,
  onConfirm,
  tone = "danger",
}: ConfirmDestructiveDialogProps) {
  const ivory = useIvory();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  // A dialog opened again starts clean.
  useEffect(() => {
    if (open) setFailure(null);
  }, [open]);

  // After a refusal, focus goes back to the safe button (Aurelia C5, R8 Minor 3). While the handler ran, the focused
  // action was disabled, which drops focus onto the dialog itself; nothing put it back, so a keyboard or screen-reader
  // user met "It did not work." with focus on nothing they could press. The failure and the end of busy arrive in one
  // render, so this runs once per refusal, with the safe button enabled again.
  useEffect(() => {
    if (failure !== null && !busy) keepRef.current?.focus();
  }, [failure, busy]);

  const confirm = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (error) {
      // The handler may also report its failure (a toast); the dialog stays open and says it too.
      // Presentation only: the plain sentence "It did not work." is drawn first, and this
      // detail (the server's own message) beneath it in a quieter line.
      const message = error instanceof Error && error.message ? error.message : "";
      setFailure(message ? message : "Check what was saved before trying again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{title}</AlertDialogTitle>
          <AlertDialogDescription className="break-words">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {failure !== null && (
          <div
            role="alert"
            className={
              ivory
                ? "break-words rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small"
                : "break-words rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm"
            }
          >
            <p className={ivory ? "font-medium text-hec-danger" : "font-medium text-destructive"}>It did not work.</p>
            {failure ? (
              <p className={ivory ? "mt-1 text-hec-ink-soft" : "mt-1 text-muted-foreground"}>{failure}</p>
            ) : null}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={keepRef} disabled={busy}>{keepLabel}</AlertDialogCancel>
          <Button
            variant={tone === "confirm" ? "default" : "destructive"}
            className="w-full sm:w-auto"
            disabled={busy}
            aria-busy={busy || undefined}
            // The promise stays here (busy, failure, close); returned to Button it would draw a spinner over the words.
            onClick={() => { void confirm(); }}
          >
            {busy ? (
              <>
                <Hourglass aria-hidden="true" className="h-4 w-4" />
                {busyLabel}
              </>
            ) : actionLabel}
          </Button>
        </AlertDialogFooter>
        <p role="status" aria-live="polite" className="sr-only">{busy ? busyLabel : ""}</p>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The same dialog, named for what it also does now: confirming a deliberate step, not only a deletion. */
export const ConfirmDialog = ConfirmDestructiveDialog;
