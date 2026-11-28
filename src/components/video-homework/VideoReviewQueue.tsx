/**
 * Videos waiting for this teacher, across their classes. Row policies keep
 * it to classes they teach. One tap opens the review.
 *
 * Nothing in this file reaches a family: the review panel's "Approve & send"
 * (approve_video_feedback) is the only way a report leaves the school.
 */
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Hourglass, Video } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { videoDb } from "@/lib/video/recorder";
import { EmptyState, ErrorState, Section, SkeletonRows, StatusBadge, FOCUS, NAME } from "@/components/aurelia";
import { VideoReviewPanel } from "./VideoReviewPanel";

export function useVideoQueue(filter?: { homeworkId?: string }) {
  return useQuery({
    queryKey: ["video-review-queue", filter?.homeworkId ?? "all"],
    queryFn: async () => {
      let q = videoDb
        .from("video_submissions")
        .select("id, status, processing_stage, submitted_at, attempt, students(full_name), homeworks(title), video_analyses(overall_score, teacher_attention)")
        .order("submitted_at", { ascending: true });
      q = filter?.homeworkId ? q.eq("homework_id", filter.homeworkId) : q.in("status", ["uploaded", "processing", "ready_for_review", "failed"]);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as any[];
    },
    refetchInterval: 30_000,
    retry: false,
  });
}

/** The state of one video, as a word with its icon (never colour alone). */
function VideoState({ v, score }: { v: any; score: number | null | undefined }) {
  if (v.status === "ready_for_review") {
    return (
      <StatusBadge tone="warn" className="tabular-nums">
        AI draft{typeof score === "number" ? ` ${score}` : ""}, to check
      </StatusBadge>
    );
  }
  if (v.status === "processing" || v.status === "uploaded") {
    return <StatusBadge tone="neutral" icon={Hourglass}>AI drafting</StatusBadge>;
  }
  if (v.status === "failed") return <StatusBadge tone="danger">Needs you</StatusBadge>;
  if (v.status === "approved") return <StatusBadge tone="success">Approved, sent</StatusBadge>;
  if (v.status === "returned") return <StatusBadge tone="neutral">Sent back</StatusBadge>;
  return <StatusBadge tone="neutral">{String(v.status ?? "").replace(/_/g, " ")}</StatusBadge>;
}

export function VideoRow({ v, onOpen }: { v: any; onOpen: () => void }) {
  const analysis = Array.isArray(v.video_analyses) ? v.video_analyses[0] : v.video_analyses;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex min-h-hec-target w-full flex-wrap items-start gap-2 rounded-hec-md border border-hec-line bg-hec-surface p-3 text-left transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60",
        FOCUS,
      )}
    >
      <div className="min-w-0 flex-1 basis-40">
        <p className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{v.students?.full_name}</p>
        <p className="break-words text-hec-small text-hec-ink-soft tabular-nums">
          {v.homeworks?.title} · {dayjs(v.submitted_at).format("D MMM, HH:mm")}
          {v.attempt > 1 ? ` · take ${v.attempt}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {analysis?.teacher_attention ? <StatusBadge tone="warn">Needs your attention</StatusBadge> : null}
        <VideoState v={v} score={analysis?.overall_score} />
      </div>
    </button>
  );
}

export function VideoReviewDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review video</DialogTitle>
          <DialogDescription>The AI's scores and words are a draft. Nothing reaches the family until you approve.</DialogDescription>
        </DialogHeader>
        {id && <VideoReviewPanel videoSubmissionId={id} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

/**
 * The review queue.
 *
 * `showStates` false (the default, as on the teacher home): it renders nothing
 * while empty or failed, and the page around it says which in its own words.
 * `showStates` true (the video homework page): a loading skeleton, an empty
 * state and a failed state with Retry are drawn here.
 */
export function VideoReviewQueue({
  showStates = false,
  headingAs = "h3",
}: { showStates?: boolean; headingAs?: "h2" | "h3" } = {}) {
  const { data = [], isLoading, isError, refetch, isFetching } = useVideoQueue();
  const [open, setOpen] = useState<string | null>(null);

  if (!showStates && (isError || (!isLoading && data.length === 0))) return null;

  let content: ReactNode;
  if (isLoading) {
    content = <SkeletonRows rows={3} figure={false} label="Loading the video review queue" />;
  } else if (isError) {
    content = (
      <ErrorState
        title="The video review queue could not be loaded"
        body="Nothing was changed. Videos waiting for you are not lost."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (data.length === 0) {
    content = (
      <EmptyState
        compact
        kind="none"
        title="No videos waiting for you"
        body="When a child sends a video, its AI draft appears here for you to check."
      />
    );
  } else {
    content = (
      <ul className="space-y-2">
        {data.map((v) => (
          <li key={v.id}>
            <VideoRow v={v} onOpen={() => setOpen(v.id)} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Section
      divided={false}
      size="md"
      as={headingAs}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <Video className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden="true" />
          Videos to review
          {!isLoading && !isError && data.length > 0 ? (
            <span className="font-sans text-hec-small font-medium text-hec-ink-soft tabular-nums">{data.length}</span>
          ) : null}
        </span>
      }
      description="AI drafts are ready to check, oldest first. Nothing reaches families until you approve."
    >
      {content}
      <VideoReviewDialog id={open} onClose={() => setOpen(null)} />
    </Section>
  );
}

/**
 * Every video sent for one homework, for the assignment's "Review videos" button
 * and the grading list's "Review the video". `focusStudentName` (display only)
 * puts that child's videos first and marks them; the read is the same.
 */
export function HomeworkVideosDialog({
  homeworkId,
  onClose,
  focusStudentName,
}: {
  homeworkId: string | null;
  onClose: () => void;
  focusStudentName?: string;
}) {
  const { data: raw = [], isLoading, isError, refetch, isFetching } = useVideoQueue({ homeworkId: homeworkId ?? undefined });
  const [open, setOpen] = useState<string | null>(null);
  const isFocus = (v: any) => !!focusStudentName && v?.students?.full_name === focusStudentName;
  const data = focusStudentName ? [...raw.filter(isFocus), ...raw.filter((v) => !isFocus(v))] : raw;
  const focusFound = !!focusStudentName && raw.some(isFocus);
  return (
    <Dialog open={!!homeworkId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Videos for this homework</DialogTitle>
          <DialogDescription className="break-words">
            {focusFound
              ? `${focusStudentName}'s video is first. Open it to check the AI draft, then approve. Nothing reaches the family until you approve.`
              : "Oldest first. Nothing reaches the family until you approve a video."}
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <SkeletonRows rows={3} figure={false} label="Loading the videos" />
        ) : isError ? (
          <ErrorState
            title="The videos could not be loaded"
            body="Nothing was changed."
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : data.length === 0 ? (
          <EmptyState compact kind="none" title="No videos yet" body="Videos appear here as children send them." />
        ) : (
          <ul className="space-y-2">
            {data.map((v) => (
              <li key={v.id} aria-current={isFocus(v) ? "true" : undefined}>
                <VideoRow v={v} onOpen={() => setOpen(v.id)} />
              </li>
            ))}
          </ul>
        )}
        <VideoReviewDialog id={open} onClose={() => setOpen(null)} />
      </DialogContent>
    </Dialog>
  );
}
