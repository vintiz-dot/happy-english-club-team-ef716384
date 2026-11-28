import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { UploadCloud, AlertTriangle } from "lucide-react";

interface DropzoneProps {
  title: string;
  description: string;
  /** Why the area cannot be used yet, in words; null when it can. */
  disabledReason: string | null;
  /** Called with the chosen files; the page owns what happens next. */
  onFiles: (files: FileList) => void;
}

/**
 * The photo chooser. The file input is visually hidden but focusable, so the
 * whole area works from the keyboard (it used to be display:none, which a
 * keyboard cannot reach). Choosing files only calls `onFiles`.
 */
export function Dropzone({ title, description, disabledReason, onFiles }: DropzoneProps) {
  const isDisabled = !!disabledReason;
  return (
    <label
      className={cn(
        "flex min-h-hec-target flex-col items-center justify-center gap-3 rounded-hec-lg border border-dashed border-hec-line-strong bg-hec-surface p-6 transition-colors duration-hec-hover ease-hec focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-hec-ring sm:p-10",
        isDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-hec-brass hover:bg-hec-sunken",
      )}
      onClick={(e) => {
        if (isDisabled) { e.preventDefault(); toast.error(disabledReason!); }
      }}
    >
      <input
        type="file"
        accept="image/*"
        multiple
        capture="environment"
        className="sr-only"
        disabled={isDisabled}
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <UploadCloud className={cn("h-10 w-10", isDisabled ? "text-hec-ink-faint" : "text-hec-brass")} aria-hidden={true} />
      <div className="text-center">
        <p className="text-hec-body font-semibold text-hec-ink">{title}</p>
        <p className="mx-auto mt-1 max-w-prose text-hec-small text-hec-ink-soft">{description}</p>
        {disabledReason && (
          <p className="mt-3 flex items-center justify-center gap-1 text-hec-small font-medium text-hec-warn">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden={true} />{disabledReason}
          </p>
        )}
      </div>
    </label>
  );
}
