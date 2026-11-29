import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge, Surface, NAME } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "@/lib/safeUrl";
import { Loader2, CheckCircle2, XCircle, Sparkles, ImageIcon, Link2, RotateCw } from "lucide-react";
import { AssignStudentCombobox } from "./pickers";
import type { StudentOption } from "./types";

export interface ReviewCardProps {
  work: any;
  signedUrl?: string;
  retryMutation: { isPending: boolean; variables?: any; mutate: (work: any) => void };
  approveVocabMutation: { isPending: boolean; variables?: any; mutate: (work: any) => void };
  reviewMutation: { isPending: boolean; variables?: any; mutate: (v: { work: any; decision: "approved" | "rejected" }) => void };
  feedbackMutation: { isPending: boolean; mutate: (work: any) => void };
  feedbackForId: string | null;
  vocabDrop: Record<string, string[]>;
  setVocabDrop: Dispatch<SetStateAction<Record<string, string[]>>>;
  assignableStudents: StudentOption[];
  reviewStudent: Record<string, string>;
  setReviewStudent: Dispatch<SetStateAction<Record<string, string>>>;
  reviewNotes: Record<string, string>;
  setReviewNotes: Dispatch<SetStateAction<Record<string, string>>>;
}

function kindWord(w: any): string {
  if (w.is_teamwork) return "Team work";
  if (w.workflow === "vocab") return "Vocabulary page";
  if (w.external_url) return "Link";
  return "Student work";
}

/** One piece of work in the review list: what it is, what the assistant made of it, and the decision (presentational). */
export function ReviewCard({
  work: w, signedUrl, retryMutation, approveVocabMutation, reviewMutation, feedbackMutation, feedbackForId,
  vocabDrop, setVocabDrop, assignableStudents, reviewStudent, setReviewStudent, reviewNotes, setReviewNotes,
}: ReviewCardProps) {
  const title = w.original_filename || "Untitled work";
  const deciding = reviewMutation.isPending && reviewMutation.variables?.work?.id === w.id;
  const keepWords = (w.vocab_pending ?? []).filter((e: any) => e.status === "new" && !(vocabDrop[w.id] ?? []).includes(e.word));
  const noteIsAiDraft = reviewNotes[w.id] === undefined && w.teacher_notes == null && !!w.ai_draft;
  // The same rule reviewMutation applies before approving (R1 m14): a child chosen here, or the row's own.
  // Team rows carry their first member as student_id (runTeamPhoto), so they pass.
  const childChosen = !!(reviewStudent[w.id] || w.student_id);

  return (
    <Surface padding="md" className="min-w-0 space-y-4">
      <div className="flex items-start gap-3">
        {signedUrl ? (
          <a href={signedUrl} target="_blank" rel="noreferrer" aria-label={`Open the photo of ${title}`} className="shrink-0 rounded-hec-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
            <img
              src={signedUrl}
              alt={title}
              className="h-20 w-20 rounded-hec-md border border-hec-line object-cover"
            />
          </a>
        ) : w.external_url ? (
          <a
            href={safeHttpUrl(w.external_url)}
            target="_blank"
            rel="noreferrer"
            className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-hec-md border border-hec-line bg-hec-sunken transition-colors duration-hec-hover ease-hec hover:bg-hec-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
          >
            <Link2 className="h-6 w-6 text-hec-brass" aria-hidden={true} />
            <span className="text-hec-caption font-medium text-hec-brass">Open link</span>
          </a>
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-hec-md border border-hec-line bg-hec-sunken">
            <ImageIcon className="h-6 w-6 text-hec-ink-faint" aria-hidden={true} />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <p className={cn(NAME, "text-hec-body font-semibold text-hec-ink [overflow-wrap:anywhere]")}>{title}</p>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="neutral" icon={null}>{kindWord(w)}</StatusBadge>
            {w.is_teamwork && <StatusBadge tone="neutral" icon={null} className="tabular-nums">Team of {(w.member_student_ids || []).length}</StatusBadge>}
            {w.status === "processing" && <StatusBadge tone="neutral" icon={Loader2}>Reading</StatusBadge>}
            {w.status === "needs_review" && <StatusBadge tone="warn">Ready to review</StatusBadge>}
            {w.status === "failed" && <StatusBadge tone="danger">Failed</StatusBadge>}
          </div>
          {w.status === "failed" && (
            <p className="break-words text-hec-small text-hec-danger">{w.error_message || "The page could not be read."}</p>
          )}
          {w.detected_student_name && (
            <p className="text-hec-small text-hec-ink-soft tabular-nums">
              The assistant thinks this is {w.detected_student_name} ({Math.round((w.match_confidence || 0) * 100)}% sure). Check it below before you approve.
            </p>
          )}
        </div>
      </div>

      {w.ocr_text && (
        <details className="text-hec-small">
          <summary className="min-h-hec-target cursor-pointer py-2 font-medium text-hec-ink">What the assistant read on the page</summary>
          <p className="whitespace-pre-wrap break-words text-hec-ink-soft">{w.ocr_text}</p>
        </details>
      )}

      {w.status === "failed" && w.storage_path && (
        <Button
          size="sm"
          variant="outline"
          className="min-h-hec-target gap-2"
          disabled={retryMutation.isPending}
          onClick={() => retryMutation.mutate(w)}
        >
          {retryMutation.isPending && retryMutation.variables?.id === w.id
            ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
            : <RotateCw className="h-4 w-4" aria-hidden={true} />}
          {retryMutation.isPending && retryMutation.variables?.id === w.id ? "Reading again..." : "Read it again"}
        </Button>
      )}

      {w.status === "needs_review" && w.workflow === "vocab" && (
        <div className="space-y-3 rounded-hec-md border border-hec-line bg-hec-sunken p-3">
          <p className="text-hec-small font-medium text-hec-ink">
            The assistant's draft: words it read from this page. Untick any that are wrong, then approve. Nothing reaches the child's word bank before you do.
          </p>
          {(w.vocab_pending ?? []).length === 0 ? (
            <p className="text-hec-small text-hec-ink-soft">No words are waiting on this page. Read it again, or reject it.</p>
          ) : (
            <ul className="space-y-1">
              {(w.vocab_pending ?? []).map((e: any) => {
                const isNew = e.status === "new";
                const dropped = (vocabDrop[w.id] ?? []).includes(e.word);
                return (
                  <li key={e.word}>
                    <label className="flex min-h-hec-target items-start gap-3 py-2 text-hec-small">
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4"
                        aria-label={`Keep ${e.word}`}
                        disabled={!isNew}
                        checked={isNew && !dropped}
                        onChange={() => setVocabDrop((p) => {
                          const cur = p[w.id] ?? [];
                          return { ...p, [w.id]: cur.includes(e.word) ? cur.filter((x) => x !== e.word) : [...cur, e.word] };
                        })}
                      />
                      <span className="min-w-0 break-words">
                        <span className={cn("font-semibold text-hec-ink", !isNew && "text-hec-ink-soft")}>{e.word}</span>
                        {e.meaning && <span className="text-hec-ink-soft"> - {e.meaning}</span>}
                        {!isNew && <span className="text-hec-caption text-hec-ink-soft"> (already in the word bank)</span>}
                        {e.is_grammatical === false && e.corrected_example && (
                          <span className="block text-hec-caption text-hec-ink-soft">Corrected example: {e.corrected_example}</span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="min-h-hec-target flex-1 gap-2"
              disabled={approveVocabMutation.isPending || keepWords.length === 0}
              onClick={() => approveVocabMutation.mutate(w)}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden={true} />
              {approveVocabMutation.isPending && approveVocabMutation.variables?.id === w.id
                ? "Adding..."
                : `Approve ${keepWords.length} word${keepWords.length === 1 ? "" : "s"} and add them to the word bank`}
            </Button>
            <Button
              variant="outline"
              className="min-h-hec-target gap-2 border-hec-danger text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger"
              disabled={reviewMutation.isPending}
              onClick={() => reviewMutation.mutate({ work: w, decision: "rejected" })}
            >
              <XCircle className="h-4 w-4" aria-hidden={true} />Reject this page
            </Button>
          </div>
        </div>
      )}

      {w.status === "needs_review" && w.workflow !== "vocab" && (
        <div className="space-y-4">
          {w.is_teamwork ? (
            <div className="space-y-1">
              <p className="text-hec-small font-medium text-hec-ink">Team</p>
              <p className="break-words text-hec-small text-hec-ink-soft">
                {(w.member_student_ids || []).map((id: string) => assignableStudents.find((x) => x.id === id)?.full_name || "...").join(", ")}
              </p>
              {/* A team row with no child on it: Approve is off, and this says why (R2, m14 edge). */}
              {!childChosen ? (
                <p id={`smart-upload-child-needed-${w.id}`} className="text-hec-caption text-hec-ink-soft">
                  This team work has no child on it, so Approve stays off: it would have no profile to go to.
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-hec-small font-medium text-hec-ink">Which child is this? (check it before approving)</p>
              <AssignStudentCombobox
                students={assignableStudents}
                value={reviewStudent[w.id] || w.student_id || ""}
                onChange={(id) => setReviewStudent((p) => ({ ...p, [w.id]: id }))}
              />
              {!childChosen ? (
                <p id={`smart-upload-child-needed-${w.id}`} className="text-hec-caption text-hec-ink-soft">
                  Choose the child first. Approve stays off until you do, so the work cannot go to the wrong profile.
                </p>
              ) : null}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor={`smart-upload-note-${w.id}`}>Note for the child</Label>
              {noteIsAiDraft ? <StatusBadge tone="neutral" icon={Sparkles}>Assistant's draft, not yet your words</StatusBadge> : null}
            </div>
            <Textarea
              id={`smart-upload-note-${w.id}`}
              placeholder="Write a note, or ask the assistant for a draft below"
              className="min-h-[96px]"
              value={reviewNotes[w.id] ?? w.teacher_notes ?? w.ai_draft ?? ""}
              onChange={(e) => setReviewNotes((p) => ({ ...p, [w.id]: e.target.value }))}
            />
            <p className="text-hec-caption text-hec-ink-soft">
              A draft from the assistant is only a draft: read it and change it freely. The child sees the note only after you approve.
            </p>
            {w.storage_path && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-hec-target gap-2"
                disabled={feedbackMutation.isPending}
                onClick={() => feedbackMutation.mutate(w)}
              >
                {feedbackForId === w.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} /> : <Sparkles className="h-4 w-4" aria-hidden={true} />}
                {feedbackForId === w.id ? "Drafting..." : "Draft a note with the assistant"}
              </Button>
            )}
          </div>

          <div className="space-y-2 border-t border-hec-line pt-4">
            <p className="text-hec-small text-hec-ink-soft">
              When you approve, the child sees this work and your note on their profile.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                className="min-h-hec-target flex-1 gap-2"
                // Off until a child is chosen (R1 m14); the reason is said under the picker.
                disabled={reviewMutation.isPending || !childChosen}
                aria-describedby={!childChosen ? `smart-upload-child-needed-${w.id}` : undefined}
                onClick={() => reviewMutation.mutate({ work: w, decision: "approved" })}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden={true} />
                {deciding && reviewMutation.variables?.decision === "approved" ? "Approving..." : "Approve and publish to the child"}
              </Button>
              <Button
                variant="outline"
                className="min-h-hec-target gap-2 border-hec-danger text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger"
                disabled={reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ work: w, decision: "rejected" })}
              >
                <XCircle className="h-4 w-4" aria-hidden={true} />
                {deciding && reviewMutation.variables?.decision === "rejected" ? "Rejecting..." : "Reject"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Surface>
  );
}
