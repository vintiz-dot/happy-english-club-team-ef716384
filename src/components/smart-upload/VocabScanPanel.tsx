import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { UploadCloud, AlertTriangle } from "lucide-react";

interface VocabScanPanelProps {
  classId: string;
  studentId: string;
  runPipeline: (files: FileList, workflow: "general" | "vocab") => void;
}

/** The Vocab Scan tab's upload area (presentational: the page owns the handler). */
export function VocabScanPanel({ classId, studentId, runPipeline }: VocabScanPanelProps) {
  return (
    <>
            {(() => {
              const disabledReason = !classId
                ? "Select a class above first"
                : !studentId
                  ? "Select a student above first — vocab scans need to know whose word bank to update"
                  : null;
              const isDisabled = !!disabledReason;
              return (
                <label
                  className={cn(
                    "mt-2 flex flex-col items-center justify-center gap-3 rounded-hec-lg border border-dashed border-hec-line-strong bg-hec-surface p-8 transition-colors duration-hec-1 ease-hec sm:p-12",
                    isDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:border-hec-brass hover:bg-hec-sunken",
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
                    className="hidden"
                    disabled={isDisabled}
                    onChange={(e) => {
                      if (e.target.files?.length) runPipeline(e.target.files, "vocab");
                      e.target.value = "";
                    }}
                  />
                  <UploadCloud className={cn("h-10 w-10", isDisabled ? "text-hec-ink-faint" : "text-hec-brass")} />
                  <div className="text-center">
                    <p className="text-hec-body font-semibold text-hec-ink">Upload handwritten vocabulary pages</p>
                    <p className="text-hec-small text-hec-ink-soft mt-1">
                      Words, meanings &amp; example sentences are extracted, validated, illustrated and saved — points awarded automatically.
                    </p>
                    {disabledReason && (
                      <p className="text-hec-small font-medium text-hec-warn mt-2 flex items-center justify-center gap-1">
                        <AlertTriangle className="h-4 w-4 shrink-0" />{disabledReason}
                      </p>
                    )}
                  </div>
                </label>
              );
            })()}
    </>
  );
}
