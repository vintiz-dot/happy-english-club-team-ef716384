import { Dropzone } from "./Dropzone";

interface VocabScanPanelProps {
  classId: string;
  studentId: string;
  runPipeline: (files: FileList, workflow: "general" | "vocab") => void;
}

/** The Vocab Scan tab's upload area (presentational: the page owns the handler). */
export function VocabScanPanel({ classId, studentId, runPipeline }: VocabScanPanelProps) {
  const disabledReason = !classId
    ? "Choose a class in step 1 first"
    : !studentId
      ? "Choose the child in step 1 first: a vocabulary page has to be filed under one child's word bank"
      : null;

  return (
    <div className="space-y-6">
      <Dropzone
        title="Add photos of handwritten vocabulary pages"
        description="The assistant reads each word, its meaning and its example sentence, checks the grammar and suggests pictures. The words wait for you in the review list; none reaches the child's word bank until you approve them."
        disabledReason={disabledReason}
        onFiles={(files) => runPipeline(files, "vocab")}
      />
      <p className="text-hec-small text-hec-ink-soft">
        What happens to a photo: it is made smaller on this device, uploaded, read by the assistant, then its words wait in the review list below. Points are awarded when you approve them, not before.
      </p>
    </div>
  );
}
