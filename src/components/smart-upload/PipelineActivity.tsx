import { Button } from "@/components/ui/button";
import { Section, StatusBadge, Surface, NAME } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { BookMarked, Loader2, RotateCw, ImageIcon } from "lucide-react";
import type { UploadJob } from "./types";

interface PipelineActivityProps {
  activeJobs: UploadJob[];
  rescanVocab: (job: UploadJob) => void;
}

const JOB_STATE: Record<UploadJob["status"], { tone: "neutral" | "success" | "danger"; word: string }> = {
  uploading: { tone: "neutral", word: "Uploading" },
  processing: { tone: "neutral", word: "Reading" },
  done: { tone: "success", word: "Ready to review" },
  failed: { tone: "danger", word: "Failed" },
};

const WORD_STATE: Record<string, string> = {
  proposed: "Waiting for your approval",
  added: "Added",
  corrected: "Corrected by the assistant",
  duplicate: "Already known",
  rejected: "Skipped",
};

/** Step 3: this session's uploads and the stage each one is at, in words (presentational). */
export function PipelineActivity({ activeJobs, rescanVocab }: PipelineActivityProps) {
  // Always drawn, so the steps read 1, 2, 3, 4 (R2 ruling M6). With nothing running it shows its resting line.
  if (activeJobs.length === 0) {
    return (
      <Section as="h2" size="md" title="3. What is happening to your photos">
        <p className="text-hec-small text-hec-ink-soft">
          Nothing is uploading. Photos you add in step 2 appear here while they are uploaded and read.
        </p>
      </Section>
    );
  }
  return (
    <Section as="h2" size="md" title="3. What is happening to your photos" description="Newest first. Each photo moves from uploading to reading to ready to review.">
      <ul className="space-y-3">
        {activeJobs.map((j, i) => (
          <li key={`${j.fileName}-${i}`} className="flex flex-wrap items-start gap-x-3 gap-y-1 text-hec-small">
            <StatusBadge tone={j.status === "failed" ? "danger" : JOB_STATE[j.status].tone} icon={j.status === "uploading" || j.status === "processing" ? Loader2 : undefined}>
              {JOB_STATE[j.status].word}
            </StatusBadge>
            <span className={cn(NAME, "font-medium text-hec-ink [overflow-wrap:anywhere]")}>{j.fileName}</span>
            {j.message ? <span className="min-w-0 basis-full break-words text-hec-ink-soft">{j.message}</span> : null}
          </li>
        ))}
      </ul>

      {/* A clear, itemised word list for each vocab scan, with a
          Rescan control to re-read a thin or messy page. */}
      {activeJobs.filter((j) => j.vocabResult).map((j, i) => {
        const words: any[] = j.vocabResult.words || [];
        const counts: Record<string, number> = {
          proposed: words.filter((w) => w.status === "proposed").length,
          added: words.filter((w) => w.status === "added").length,
          corrected: words.filter((w) => w.status === "corrected").length,
          duplicate: words.filter((w) => w.status === "duplicate").length,
          rejected: words.filter((w) => w.status === "rejected").length,
        };
        return (
          <Surface key={`words-${i}`} tone="sunken" padding="md" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={cn(NAME, "flex items-center gap-2 text-hec-small font-semibold text-hec-ink")}>
                <BookMarked className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden={true} />
                {words.length} word{words.length === 1 ? "" : "s"} the assistant read from {j.fileName}
              </p>
              {j.workId && j.studentId && (
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-hec-target gap-2"
                  disabled={j.rescanning}
                  onClick={() => rescanVocab(j)}
                >
                  {j.rescanning
                    ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
                    : <RotateCw className="h-4 w-4" aria-hidden={true} />}
                  {j.rescanning ? "Reading again..." : "Read this page again"}
                </Button>
              )}
            </div>

            <p className="text-hec-caption text-hec-ink-soft tabular-nums">
              {Object.keys(counts).filter((k) => counts[k] > 0).map((k) => `${counts[k]} ${WORD_STATE[k].toLowerCase()}`).join(" · ")}
              {counts.proposed > 0 ? " (approve them in the review list below)" : ""}
              {typeof j.vocabResult.points_awarded === "number" && j.vocabResult.points_awarded > 0
                ? ` · ${j.vocabResult.points_awarded} points awarded`
                : ""}
            </p>

            {words.length === 0 ? (
              <p className="text-hec-small text-hec-ink-soft">
                No vocabulary was read from this page. Try a clearer, well-lit photo and read it again.
              </p>
            ) : (
              <ul className="space-y-2">
                {words.map((w: any, k: number) => (
                  <li key={k} className="text-hec-small">
                    <span className={cn("font-semibold text-hec-ink", w.status === "duplicate" && "text-hec-ink-soft", w.status === "rejected" && "line-through")}>
                      {w.word}
                    </span>
                    {w.meaning && <span className="text-hec-ink-soft"> - {w.meaning}</span>}
                    {w.images?.length > 0 && <ImageIcon className="ml-1 inline h-4 w-4 text-hec-ink-soft" aria-label="has pictures" />}
                    <span className="text-hec-caption text-hec-ink-soft"> ({WORD_STATE[w.status] ?? w.status})</span>
                    {w.status === "corrected" && w.corrected_example && (
                      <span className="block text-hec-caption text-hec-ink-soft">Corrected example: {w.corrected_example}</span>
                    )}
                    {w.status === "rejected" && w.reason && (
                      <span className="block text-hec-caption text-hec-ink-soft">Skipped because: {w.reason}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        );
      })}
    </Section>
  );
}
