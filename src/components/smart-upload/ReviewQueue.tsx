import { useCallback, useEffect, useRef } from "react";
import { EmptyState, ErrorState, Section, SkeletonRows } from "@/components/aurelia";
import { ReviewCard, type ReviewCardProps } from "./ReviewCard";

interface ReviewQueueProps extends Omit<ReviewCardProps, "work" | "signedUrl"> {
  reviewQueue: any[];
  signedUrls: { data?: Record<string, string> };
  loading: boolean;
  /** The read failed and there is nothing earlier to show. */
  failed: boolean;
  retrying: boolean;
  onRetry: () => void;
  /** A card came into view for the first time (the page drafts its note then, one at a time). */
  onSeen?: (workId: string) => void;
}

/**
 * Calls `onSeen(id)` when a card is first a quarter on screen. Without IntersectionObserver every
 * card counts as seen. The observer is made in the ref callback, not an effect, because refs are
 * attached before effects run.
 */
function useSeen(onSeen?: (id: string) => void) {
  const cb = useRef(onSeen);
  cb.current = onSeen;
  const obs = useRef<IntersectionObserver | null>(null);
  useEffect(() => () => obs.current?.disconnect(), []);
  return useCallback((el: HTMLLIElement | null) => {
    const id = el?.dataset.workId;
    if (!el || !id || !cb.current) return;
    if (typeof IntersectionObserver === "undefined") { cb.current(id); return; }
    if (!obs.current) {
      obs.current = new IntersectionObserver((entries) => {
        for (const e of entries) {
          const seen = (e.target as HTMLElement).dataset.workId;
          if (e.isIntersecting && seen) { cb.current?.(seen); obs.current?.unobserve(e.target); }
        }
      }, { threshold: 0.25 });
    }
    obs.current.observe(el);
  }, []);
}

/** Step 4: the review and approve list (presentational: the page owns every query and mutation). */
export function ReviewQueue({ reviewQueue, signedUrls, loading, failed, retrying, onRetry, onSeen, ...card }: ReviewQueueProps) {
  const seenRef = useSeen(onSeen);
  let body;
  if (loading) {
    body = <SkeletonRows rows={3} figure={false} avatar label="Loading the review list" />;
  } else if (failed) {
    body = (
      <ErrorState
        title="The review list could not be loaded"
        body="Nothing was changed. This is not the same as having nothing to review."
        onRetry={onRetry}
        retrying={retrying}
      />
    );
  } else if (reviewQueue.length === 0) {
    body = (
      <EmptyState
        kind="none"
        title="Nothing is waiting for review"
        body="Uploaded work appears here a few seconds after the assistant has read it. This list refreshes by itself."
      />
    );
  } else {
    body = (
      <ul className="grid gap-4 lg:grid-cols-2">
        {reviewQueue.map((w) => (
          <li key={w.id} ref={seenRef} data-work-id={w.id} className="min-w-0">
            <ReviewCard work={w} signedUrl={signedUrls.data?.[w.id]} {...card} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Section
      as="h2"
      size="md"
      title={reviewQueue.length > 0 ? `4. Review and approve (${reviewQueue.length})` : "4. Review and approve"}
      description="What the assistant read is a draft. You check each one, then approve it to publish it on the child's profile with your note, or reject it. For one child's work the assistant drafts a note as the card comes into view."
    >
      {body}
    </Section>
  );
}
