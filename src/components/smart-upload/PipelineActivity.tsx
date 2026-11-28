import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InkCheck } from "@/components/fx/InkCheck";
import { LiveDot } from "@/components/fx/LiveDot";
import { dur, ease } from "@/components/fx/motion";
import { cn } from "@/lib/utils";
import { Sparkles, XCircle, BookMarked, Coins, Loader2, RotateCw, ImageIcon } from "lucide-react";
import type { UploadJob } from "./types";

interface PipelineActivityProps {
  activeJobs: UploadJob[];
  level: string;
  rescanVocab: (job: UploadJob) => void;
}

/** The live list of this session's uploads and their stages (presentational). */
export function PipelineActivity({ activeJobs, level, rescanVocab }: PipelineActivityProps) {
  return (
    <>
        {/* Live pipeline progress */}
        <AnimatePresence>
          {activeJobs.length > 0 && (
            <motion.div
              initial={level === "off" ? false : { opacity: 0, y: level === "full" ? 8 : 0 }}
              animate={{ opacity: 1, y: 0 }}
              exit={level === "off" ? undefined : { opacity: 0, transition: { duration: dur.press, ease } }}
              transition={level === "off" ? { duration: 0 } : { duration: dur.reveal, ease }}
            >
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 shrink-0 text-hec-ink-soft" />Pipeline activity
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {activeJobs.map((j, i) => (
                    <div key={`${j.fileName}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-hec-small">
                      {j.status === "done" ? (
                        <InkCheck size={16} className="text-hec-leaf" />
                      ) : j.status === "failed" ? (
                        <XCircle className="h-4 w-4 text-hec-danger shrink-0" />
                      ) : (
                        // a job still running: the brass dot beside its real stage message
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center"><LiveDot /></span>
                      )}
                      <span className="font-medium text-hec-ink truncate max-w-[180px]">{j.fileName}</span>
                      <span className="min-w-0 break-words text-hec-ink-soft">{j.message}</span>
                    </div>
                  ))}
                  {/* A clear, itemised word list for each vocab scan, with a
                      Rescan control to re-read a thin or messy page. */}
                  {activeJobs.filter((j) => j.vocabResult).map((j, i) => {
                    const words: any[] = j.vocabResult.words || [];
                    const counts = {
                      proposed: words.filter((w) => w.status === "proposed").length,
                      added: words.filter((w) => w.status === "added").length,
                      corrected: words.filter((w) => w.status === "corrected").length,
                      duplicate: words.filter((w) => w.status === "duplicate").length,
                      rejected: words.filter((w) => w.status === "rejected").length,
                    };
                    return (
                      <div key={`words-${i}`} className="rounded-hec-md border border-hec-line bg-hec-sunken p-3 mt-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2 text-hec-small">
                            <BookMarked className="h-4 w-4 shrink-0 text-hec-ink-soft" />
                            <span className="min-w-0 break-words font-semibold text-hec-ink">{words.length} word{words.length === 1 ? "" : "s"} from “{j.fileName}”</span>
                            {typeof j.vocabResult.points_awarded === "number" && j.vocabResult.points_awarded > 0 && (
                              <span className="flex items-center gap-1 text-hec-brass font-medium tabular-nums">
                                <Coins className="h-4 w-4" />+{j.vocabResult.points_awarded}
                              </span>
                            )}
                          </div>
                          {j.workId && j.studentId && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-2"
                              disabled={j.rescanning}
                              onClick={() => rescanVocab(j)}
                            >
                              {j.rescanning
                                ? <Loader2 className="h-3 w-3 animate-spin" />
                                : <RotateCw className="h-3 w-3" />}
                              Rescan
                            </Button>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-3 mb-2 text-hec-caption tabular-nums">
                          {counts.proposed > 0 && <span className="text-hec-brass">{counts.proposed} waiting for your approval (review queue below)</span>}
                          {counts.added > 0 && <span className="text-hec-leaf">{counts.added} added</span>}
                          {counts.corrected > 0 && <span className="text-hec-warn">{counts.corrected} corrected</span>}
                          {counts.duplicate > 0 && <span className="text-hec-ink-soft">{counts.duplicate} already known</span>}
                          {counts.rejected > 0 && <span className="text-hec-danger">{counts.rejected} skipped</span>}
                        </div>

                        {words.length === 0 ? (
                          <p className="text-hec-small text-hec-ink-soft">
                            No vocabulary was read from this page. Try a clearer, well-lit photo and Rescan.
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {words.map((w: any, k: number) => (
                              <li key={k} className="flex items-start gap-2 text-hec-small">
                                <span
                                  className={cn(
                                    "mt-2 h-2 w-2 rounded-full shrink-0",
                                    w.status === "proposed" ? "bg-hec-brass"
                                    : w.status === "added" ? "bg-hec-leaf"
                                    : w.status === "corrected" ? "bg-hec-warn"
                                    : w.status === "duplicate" ? "bg-hec-line-strong"
                                    : "bg-hec-danger",
                                  )}
                                />
                                <div className="min-w-0">
                                  <span className={cn(
                                    "font-semibold text-hec-ink",
                                    w.status === "duplicate" && "text-hec-ink-soft",
                                    w.status === "rejected" && "text-hec-danger line-through",
                                  )}>
                                    {w.word}
                                  </span>
                                  {w.meaning && <span className="text-hec-ink-soft"> — {w.meaning}</span>}
                                  {w.images?.length > 0 && <ImageIcon className="inline h-4 w-4 ml-1 text-hec-ink-soft" />}
                                  {w.status === "corrected" && w.corrected_example && (
                                    <span className="block text-hec-caption text-hec-warn">
                                      ✎ {w.corrected_example}
                                    </span>
                                  )}
                                  {w.status === "rejected" && w.reason && (
                                    <span className="block text-hec-caption text-hec-danger">skipped: {w.reason}</span>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
    </>
  );
}
