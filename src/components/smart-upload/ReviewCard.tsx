import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge, Surface, NAME } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "@/lib/safeUrl";
import { Loader2, CheckCircle2, XCircle, Sparkles, ImageIcon, Link2, RotateCw, AlertTriangle } from "lucide-react";
import { approveBlock, cardChild } from "@/lib/smartUpload/rules";
import { AssignStudentCombobox } from "./pickers";
import type { StudentOption } from "./types";

export interface ReviewCardProps {
  work: any;
  signedUrl?: string;
  retryMutation: { isPending: boolean; variables?: any; mutate: (work: any) => void };
  approveVocabMutation: { isPending: boolean; variables?: any; mutate: (work: any) => void };
  reviewMutation: { isPending: boolean; variables?: any; mutate: (v: { work: any; decision: "approved" | "rejected" }) => void };
  /** Notes being written by the assistant, by work id ("auto" when it started by itself). */
  drafting: Record<string, "auto" | "manual">;
  /** Why a draft could not be written, by work id (a plain line on the card, never a toast). */
  draftErrors: Record<string, string>;
  onDraft: (work: any) => void;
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
  work: w, signedUrl, retryMutation, approveVocabMutation, reviewMutation, drafting, draftErrors, onDraft,
  vocabDrop, setVocabDrop, assignableStudents, reviewStudent, setReviewStudent, reviewNotes, setReviewNotes,
}: ReviewCardProps) {
  const title = w.original_filename || "Untitled work";
  const deciding = reviewMutation.isPending && reviewMutation.variables?.work?.id === w.id;
  const keepWords = (w.vocab_pending ?? []).filter((e: any) => e.status === "new" && !(vocabDrop[w.id] ?? []).includes(e.word));
  const noteIsAiDraft = reviewNotes[w.id] === undefined && w.teacher_notes == null && !!w.ai_draft;
  // Whose work: a child chosen at upload or here is the answer; the page's name is only a check
  // (src/lib/smartUpload/rules.ts). Team rows carry their first member as student_id (runTeamPhoto).
  const child = cardChild(w, reviewStudent[w.id], assignableStudents);
  const pick = (id: string) => setReviewStudent((p) => ({ ...p, [w.id]: id }));
  const isDrafting = !!drafting[w.id];
  const draftError = draftErrors[w.id];
  // Off while the note is being written, so the teacher reads it before the child can (1 Dec 2026).
  const blocked = approveBlock(child, isDrafting, !!(reviewStudent[w.id] || w.student_id));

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
          {child.kind === "team" ? (
            <div className="space-y-1">
              <p className="text-hec-small font-medium text-hec-ink">Team</p>
              <p className="break-words text-hec-small text-hec-ink-soft">
                {(w.member_student_ids || []).map((id: string) => assignableStudents.find((x) => x.id === id)?.full_name || "...").join(", ")}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-hec-small font-medium text-hec-ink">
                {child.kind === "none" ? "Which child is this?" : "Filed to"}
              </p>
              <AssignStudentCombobox
                students={assignableStudents}
                value={reviewStudent[w.id] || w.student_id || ""}
                onChange={pick}
              />
              {child.kind === "filed" && child.pageAgrees ? (
                <p className="text-hec-caption text-hec-ink-soft">The name on the page is the same child.</p>
              ) : null}
              {child.kind === "none" && child.suggestion ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-hec-small text-hec-ink-soft tabular-nums">
                    The page may say {child.suggestion.name} ({child.suggestion.pct}% sure).
                  </p>
                  <Button type="button" size="sm" variant="outline" className="min-h-hec-target" onClick={() => pick(child.suggestion!.id)}>
                    It is {child.suggestion.name}
                  </Button>
                </div>
              ) : null}
              {child.kind === "conflict" ? (
                <div className="space-y-2 rounded-hec-md border border-hec-warn bg-hec-warn-tint p-3">
                  <p className="flex items-start gap-2 text-hec-small text-hec-ink tabular-nums">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden={true} />
                    <span>
                      The page seems to say {child.pageName} ({child.pct}% sure), but this was filed to {child.name ?? "another child"}. Whose work is it?
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" className="min-h-hec-target" onClick={() => pick(child.id)}>
                      Keep {child.name ?? "the child it was filed to"}
                    </Button>
                    {child.pageChild ? (
                      <Button type="button" size="sm" variant="outline" className="min-h-hec-target" onClick={() => pick(child.pageChild!.id)}>
                        It is {child.pageChild.full_name}
                      </Button>
                    ) : null}
                  </div>
                </div>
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
              placeholder={isDrafting ? "The assistant is writing a note..." : "Write a note, or ask the assistant for a draft below"}
              className="min-h-[96px]"
              aria-busy={isDrafting}
              value={reviewNotes[w.id] ?? w.teacher_notes ?? w.ai_draft ?? ""}
              onChange={(e) => setReviewNotes((p) => ({ ...p, [w.id]: e.target.value }))}
            />
            <p className="text-hec-caption text-hec-ink-soft">
              A draft from the assistant is only a draft: read it and change it freely. The child sees the note only after you approve.
            </p>
            {draftError ? (
              <p role="status" className="break-words text-hec-small text-hec-danger">{draftError}</p>
            ) : null}
            {w.storage_path && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-hec-target gap-2"
                disabled={isDrafting || !(reviewStudent[w.id] || w.student_id)}
                onClick={() => onDraft(w)}
              >
                {isDrafting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} /> : <Sparkles className="h-4 w-4" aria-hidden={true} />}
                {isDrafting ? "Writing the note..." : w.ai_draft || reviewNotes[w.id] ? "Draft a new note with the assistant" : "Draft a note with the assistant"}
              </Button>
            )}
          </div>

          <div className="space-y-2 border-t border-hec-line pt-4">
            <p className="text-hec-small text-hec-ink-soft">
              When you approve, the child sees this work and your note on their profile.
            </p>
            {blocked ? (
              <p id={`smart-upload-approve-blocked-${w.id}`} className="text-hec-caption text-hec-ink-soft">{blocked}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                className="min-h-hec-target h-auto min-w-[14rem] flex-1 gap-2 whitespace-normal py-2 text-center"
                // Off until a child is settled (R1 m14) and while the note is being written; the reason is said above.
                disabled={reviewMutation.isPending || !!blocked}
                aria-describedby={blocked ? `smart-upload-approve-blocked-${w.id}` : undefined}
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
