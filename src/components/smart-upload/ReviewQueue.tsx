import type { Dispatch, SetStateAction } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ease } from "@/components/fx/motion";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "@/lib/safeUrl";
import {
  Eye, Loader2, CheckCircle2, XCircle, Sparkles, User, ImageIcon, AlertTriangle, Users, Link2, RotateCw,
} from "lucide-react";
import { AssignStudentCombobox } from "./pickers";
import type { StudentOption } from "./types";

interface ReviewQueueProps {
  reviewQueue: any[];
  level: string;
  signedUrls: { data?: Record<string, string> };
  retryMutation: { isPending: boolean; variables?: any; mutate: (work: any) => void };
  approveVocabMutation: { isPending: boolean; mutate: (work: any) => void };
  reviewMutation: { isPending: boolean; mutate: (v: { work: any; decision: "approved" | "rejected" }) => void };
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

/** The review and approve queue (presentational: the page owns every query and mutation). */
export function ReviewQueue({
  reviewQueue, level, signedUrls, retryMutation, approveVocabMutation, reviewMutation, feedbackMutation,
  feedbackForId, vocabDrop, setVocabDrop, assignableStudents, reviewStudent, setReviewStudent, reviewNotes, setReviewNotes,
}: ReviewQueueProps) {
  return (
    <>
        {/* Review & approve queue */}
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <Eye className="h-5 w-5 shrink-0 text-hec-ink-soft" />
              Review queue
              {reviewQueue.length > 0 && <Badge variant="secondary" className="tabular-nums">{reviewQueue.length}</Badge>}
            </CardTitle>
            <CardDescription>
              Approve to publish onto the student's profile (with your notes). Unmatched pages can be assigned manually.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reviewQueue.length === 0 ? (
              <p className="text-hec-small text-hec-ink-soft text-center py-8">
                Nothing waiting for review. Uploaded work appears here seconds after OCR completes.
              </p>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                <AnimatePresence initial={false}>
                {reviewQueue.map((w) => (
                  <motion.div
                    key={w.id}
                    exit={level === "off" ? undefined : { opacity: 0, transition: { duration: 0.14, ease } }}
                    className="min-w-0 rounded-hec-lg border border-hec-line bg-hec-surface p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      {signedUrls.data?.[w.id] ? (
                        <a href={signedUrls.data[w.id]} target="_blank" rel="noreferrer" className="shrink-0 rounded-hec-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                          <img
                            src={signedUrls.data[w.id]}
                            alt={w.original_filename || "student work"}
                            className="h-20 w-20 object-cover rounded-hec-md border border-hec-line"
                          />
                        </a>
                      ) : w.external_url ? (
                        <a
                          href={safeHttpUrl(w.external_url)}
                          target="_blank"
                          rel="noreferrer"
                          className="h-20 w-20 rounded-hec-md border border-hec-line bg-hec-sunken flex flex-col items-center justify-center gap-1 shrink-0 transition-colors duration-hec-1 ease-hec hover:bg-hec-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                          title={w.external_url}
                        >
                          <Link2 className="h-6 w-6 text-hec-brass" />
                          <span className="text-hec-caption text-hec-brass font-medium">Open link</span>
                        </a>
                      ) : (
                        <div className="h-20 w-20 rounded-hec-md border border-hec-line bg-hec-sunken flex items-center justify-center shrink-0">
                          <ImageIcon className="h-6 w-6 text-hec-ink-faint" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className="uppercase tracking-wider">{w.workflow}</Badge>
                          {w.is_teamwork && (
                            <Badge className="gap-1 border-hec-line bg-hec-sunken text-hec-ink-soft tabular-nums">
                              <Users className="h-3 w-3" />team of {(w.member_student_ids || []).length}
                            </Badge>
                          )}
                          {w.external_url && (
                            <Badge className="gap-1 border-hec-line bg-hec-sunken text-hec-ink-soft">
                              <Link2 className="h-3 w-3" />link
                            </Badge>
                          )}
                          {w.status === "processing" && (
                            <Badge className="gap-1 border-hec-line bg-hec-sunken text-hec-ink-soft">
                              <Loader2 className="h-3 w-3 animate-spin" />OCR running
                            </Badge>
                          )}
                          {w.status === "failed" && (
                            <Badge className="gap-1 border-hec-danger/30 bg-hec-danger-tint text-hec-danger">
                              <AlertTriangle className="h-3 w-3" />{w.error_message?.slice(0, 40) || "failed"}
                            </Badge>
                          )}
                          {w.detected_student_name && (
                            <Badge className="gap-1 whitespace-normal border-hec-leaf/30 bg-hec-leaf-tint text-left text-hec-leaf">
                              <User className="h-3 w-3 shrink-0" />
                              {w.detected_student_name} · {Math.round((w.match_confidence || 0) * 100)}%
                            </Badge>
                          )}
                        </div>
                        {w.ocr_text && (
                          <p className="text-hec-small text-hec-ink-soft mt-2 line-clamp-3" title={w.ocr_text}>
                            {w.ocr_text}
                          </p>
                        )}
                      </div>
                    </div>

                    {w.status === "failed" && w.storage_path && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-2"
                        disabled={retryMutation.isPending}
                        onClick={() => retryMutation.mutate(w)}
                      >
                        {retryMutation.isPending && retryMutation.variables?.id === w.id
                          ? <Loader2 className="h-4 w-4 animate-spin" />
                          : <RotateCw className="h-4 w-4" />}
                        Try again
                      </Button>
                    )}

                    {w.status === "needs_review" && w.workflow === "vocab" && (
                      <div className="space-y-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3">
                        <p className="text-hec-small font-medium text-hec-ink">
                          Words read from this page - untick any that are wrong, then approve. Nothing reaches the child's word bank before you do.
                        </p>
                        {(w.vocab_pending ?? []).length === 0 ? (
                          <p className="text-hec-small text-hec-ink-soft">No words are waiting on this page. Rescan it, or reject it.</p>
                        ) : (
                          <ul className="space-y-1">
                            {(w.vocab_pending ?? []).map((e: any) => {
                              const isNew = e.status === "new";
                              const dropped = (vocabDrop[w.id] ?? []).includes(e.word);
                              return (
                                <li key={e.word} className="flex items-start gap-2 text-hec-small">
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
                                  <span className="min-w-0">
                                    <span className={cn("font-semibold text-hec-ink", !isNew && "text-hec-ink-soft")}>{e.word}</span>
                                    {e.meaning && <span className="text-hec-ink-soft"> — {e.meaning}</span>}
                                    {!isNew && <span className="text-hec-caption text-hec-ink-soft"> (already in the word bank)</span>}
                                    {e.is_grammatical === false && e.corrected_example && (
                                      <span className="block text-hec-caption text-hec-warn">✎ {e.corrected_example}</span>
                                    )}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Button
                            size="sm"
                            className="flex-1 gap-2"
                            disabled={approveVocabMutation.isPending || !(w.vocab_pending ?? []).some((e: any) => e.status === "new" && !(vocabDrop[w.id] ?? []).includes(e.word))}
                            onClick={() => approveVocabMutation.mutate(w)}
                          >
                            <CheckCircle2 className="h-4 w-4" />Approve & add to word bank
                          </Button>
                          <Button
                            size="sm" variant="outline"
                            className="gap-2 border-hec-danger text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger"
                            disabled={reviewMutation.isPending}
                            onClick={() => reviewMutation.mutate({ work: w, decision: "rejected" })}
                          >
                            <XCircle className="h-4 w-4" />Reject
                          </Button>
                        </div>
                      </div>
                    )}

                    {w.status === "needs_review" && w.workflow !== "vocab" && (
                      <>
                        {w.is_teamwork ? (
                          <div className="flex flex-wrap items-center gap-1 rounded-hec-md bg-hec-sunken px-3 py-2">
                            <span className="text-hec-caption font-medium text-hec-ink-soft mr-1">Team:</span>
                            {(w.member_student_ids || []).map((id: string) => {
                              const s = assignableStudents.find((x) => x.id === id);
                              return (
                                <Badge key={id} variant="secondary" className="whitespace-normal bg-hec-surface font-normal text-hec-ink">
                                  {s?.full_name || "…"}
                                </Badge>
                              );
                            })}
                          </div>
                        ) : (
                          <AssignStudentCombobox
                            students={assignableStudents}
                            value={reviewStudent[w.id] || w.student_id || ""}
                            onChange={(id) => setReviewStudent((p) => ({ ...p, [w.id]: id }))}
                          />
                        )}
                        <div className="relative">
                          <Textarea
                            placeholder="Teacher notes for the student — or let AI draft them…"
                            className="min-h-[64px] pr-12"
                            value={reviewNotes[w.id] ?? w.teacher_notes ?? w.ai_draft ?? ""}
                            onChange={(e) => setReviewNotes((p) => ({ ...p, [w.id]: e.target.value }))}
                          />
                          {w.storage_path && (
                            <Tooltip>
                            <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label="Draft personalized feedback with AI"
                              disabled={feedbackMutation.isPending}
                              onClick={() => feedbackMutation.mutate(w)}
                              className="absolute top-1 right-1 flex min-h-hec-target min-w-hec-target items-center justify-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken hover:text-hec-ink disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                            >
                              {feedbackForId === w.id ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                              ) : (
                                <Sparkles className="h-5 w-5" />
                              )}
                            </button>
                            </TooltipTrigger>
                            <TooltipContent>
                              Draft personalized feedback with AI (uses the image + this student's learning journey)
                            </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Button
                            size="sm"
                            className="flex-1 gap-2"
                            disabled={reviewMutation.isPending}
                            onClick={() => reviewMutation.mutate({ work: w, decision: "approved" })}
                          >
                            <CheckCircle2 className="h-4 w-4" />Approve & publish
                          </Button>
                          <Button
                            size="sm" variant="outline"
                            className="gap-2 border-hec-danger text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger"
                            disabled={reviewMutation.isPending}
                            onClick={() => reviewMutation.mutate({ work: w, decision: "rejected" })}
                          >
                            <XCircle className="h-4 w-4" />Reject
                          </Button>
                        </div>
                      </>
                    )}
                  </motion.div>
                ))}
                </AnimatePresence>
              </div>
            )}
          </CardContent>
        </Card>
    </>
  );
}
