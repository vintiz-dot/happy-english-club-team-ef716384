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
 */
import { useEffect, useState, type ReactNode } from "react";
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

interface ConfirmDestructiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  keepLabel: string;
  actionLabel: string;
  busyLabel: string;
  onConfirm: () => unknown | Promise<unknown>;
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
}: ConfirmDestructiveDialogProps) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // A dialog opened again starts clean.
  useEffect(() => {
    if (open) setFailure(null);
  }, [open]);

  const confirm = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (error) {
      // The handler may also report its failure (a toast); the dialog stays open and says it too.
      const message = error instanceof Error && error.message ? error.message : "";
      setFailure(message ? `It did not work: ${message}` : "It did not work. Check what was saved before trying again.");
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
        {failure && (
          <p role="alert" className="break-words rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {failure}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{keepLabel}</AlertDialogCancel>
          <Button
            variant="destructive"
            className="w-full sm:w-auto"
            disabled={busy}
            onClick={confirm}
          >
            {busy ? busyLabel : actionLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
