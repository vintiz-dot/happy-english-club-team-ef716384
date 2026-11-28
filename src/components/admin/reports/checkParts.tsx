/**
 * Small presentational parts shared by the Reports > Checks repair tools (Aurelia FIN-REPORTS).
 * They hold no data, call no server and work out no figure: a notice panel, a numbered step
 * and the confirm dialog that stands between a dry run and its apply.
 */
import { useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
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
import { TONE_PANEL, TONE_TEXT, type Tone } from "@/components/aurelia/shared";

const ICON: Record<Tone, LucideIcon> = {
  neutral: Info,
  success: CircleCheck,
  warn: TriangleAlert,
  danger: CircleAlert,
  brass: Info,
};

/**
 * A calm panel with an icon and words (state is never colour alone). `alert` makes it
 * `role="alert"`, for something that went wrong; otherwise it is `role="status"`.
 */
export function Notice({
  tone = "neutral",
  alert = false,
  className,
  children,
}: {
  tone?: Tone;
  alert?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const Icon = ICON[tone];
  return (
    <div
      role={alert ? "alert" : "status"}
      className={cn("flex min-w-0 items-start gap-3 rounded-hec-md border p-4 text-hec-small text-hec-ink", TONE_PANEL[tone], className)}
    >
      <Icon aria-hidden="true" className={cn("mt-0.5 h-5 w-5 shrink-0", TONE_TEXT[tone])} />
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  );
}

/** One numbered step of a dry-run-then-apply tool: "1  Check", "2  Apply". */
export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-3">
      <h3 className="flex items-center gap-3 text-hec-body font-semibold text-hec-ink">
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-hec-line-strong text-hec-caption tabular-nums text-hec-ink-soft"
        >
          {n}
        </span>
        <span className="min-w-0">
          <span className="sr-only">Step {n}: </span>
          {title}
        </span>
      </h3>
      <div className="min-w-0 space-y-3 sm:pl-9">{children}</div>
    </div>
  );
}

/**
 * The confirm between a dry run and its apply (DESIGN_SYSTEM s.14): a title that names the
 * count, a description that says what will change, the safe button first (and focused), a verb
 * on the other that says what is happening while it runs. `onConfirm` is the caller's own
 * handler, called once and unchanged; the dialog closes when it has finished.
 */
export function ConfirmApply({
  open,
  onOpenChange,
  title,
  description,
  keepLabel,
  actionLabel,
  busyLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  keepLabel: string;
  actionLabel: string;
  busyLabel: string;
  onConfirm: () => unknown | Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } catch {
      // The handler reports its own failure (a toast); the dialog just closes.
    } finally {
      setBusy(false);
      onOpenChange(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 break-words text-hec-small text-hec-ink-soft">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{keepLabel}</AlertDialogCancel>
          <Button className="w-full sm:w-auto" disabled={busy} onClick={confirm}>
            {busy ? busyLabel : actionLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
