/**
 * Public: a parent opens a secret link and watches their child's approved
 * video homework. No sign-in. The server returns only approved videos and
 * the teacher's final words (parent-video-page).
 *
 * Aurelia FAM-HOME: the family home's calm reading style, English with the
 * Vietnamese beneath, and three distinct states instead of one: the link is
 * wrong or expired (the function answers 404), no approved video yet, and a
 * read that failed for any other reason (with Retry). The request is
 * unchanged; only the thrown error is labelled so the page can tell them apart.
 */
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Link2Off } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, Page, SkeletonCard, StatusBadge, Surface } from "@/components/aurelia";
import { EYEBROW, NAME } from "@/components/aurelia/shared";
import { FamilyBi } from "@/components/family/FamilyBi";
import { familyCopy } from "@/lib/copy/family";
import { dayjs } from "@/lib/date";
import { syncRouteMeta } from "@/lib/routeMeta";
import { cn } from "@/lib/utils";

interface PublicVideo { id: string; title: string; date: string; url: string; grade: string | null; feedback: string | null }

/** Thrown when the function says the link does not exist or was revoked (404). */
const LINK_NOT_FOUND = "LINK_NOT_FOUND";

/** The HTTP status of a supabase-js FunctionsHttpError (its `context` is the fetch Response), else null. */
function statusOf(error: unknown): number | null {
  const ctx = (error as { context?: { status?: unknown } } | null)?.context;
  return ctx && typeof ctx.status === "number" ? ctx.status : null;
}

export default function ParentVideos() {
  const { token = "" } = useParams();
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["parent-videos", token],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("parent-video-page", { body: { token } });
      if (error) {
        if (statusOf(error) === 404) throw new Error(LINK_NOT_FOUND);
        throw error;
      }
      return data as { student: { name: string }; videos: PublicVideo[] };
    },
    retry: false,
    staleTime: 60 * 60 * 1000,
  });

  const badLink = isError && error instanceof Error && error.message === LINK_NOT_FOUND;
  const name = data?.student?.name;

  useEffect(() => {
    syncRouteMeta({
      title: name ? `Video bài tập · ${name}` : "Video bài tập · Video homework",
      description: "Xem video bài tập đã được giáo viên nhận xét tại Happy English Club · Approved video homework and teacher notes.",
    });
  }, [name]);

  return (
    <div className="min-h-svh overflow-x-clip bg-hec-paper text-hec-ink">
      <Page as="main" variant="reading">
        <header className="space-y-2 text-center">
          <p className={EYEBROW}>{familyCopy["videos.eyebrow"].en}</p>
          <h1 className={cn(NAME, "font-display text-hec-display font-medium text-hec-ink")}>
            {name ? (
              <FamilyBi k="videos.title" vars={{ name }} viClassName="font-display text-hec-h3" />
            ) : (
              <FamilyBi k="videos.titlePlain" viClassName="font-display text-hec-h3" />
            )}
          </h1>
          <p className="text-hec-body text-hec-ink-soft">
            <FamilyBi k="videos.description" viClassName="text-hec-small" />
          </p>
        </header>

        {isLoading && (
          <div className="space-y-6">
            <SkeletonCard lines={3} label={`${familyCopy["videos.loading"].vi} · ${familyCopy["videos.loading"].en}`} />
          </div>
        )}

        {badLink && (
          <Surface tone="plain" padding="lg">
            <div className="flex flex-col items-center gap-3 text-center">
              <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft">
                <Link2Off className="h-5 w-5" />
              </span>
              <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                <FamilyBi k="videos.badLink" viClassName="font-sans text-hec-small" />
              </h2>
              <p className="text-hec-body text-hec-ink-soft">
                <FamilyBi k="videos.badLinkBody" viClassName="text-hec-small" />
              </p>
            </div>
          </Surface>
        )}

        {isError && !badLink && (
          <ErrorState
            as="h2"
            title={<FamilyBi k="videos.failed" viClassName="text-hec-small" />}
            body={<FamilyBi k="videos.failedBody" viClassName="text-hec-caption" />}
            onRetry={() => refetch()}
            retrying={isFetching}
            retryLabel={`${familyCopy["home.retry"].vi} · ${familyCopy["home.retry"].en}`}
            retryingLabel={`${familyCopy["home.retrying"].vi} · ${familyCopy["home.retrying"].en}`}
          />
        )}

        {data && data.videos.length === 0 && (
          <EmptyState
            as="h2"
            kind="none"
            title={<FamilyBi k="videos.none" viClassName="font-sans text-hec-small" />}
            body={<FamilyBi k="videos.noneBody" viClassName="text-hec-caption" />}
          />
        )}

        {data?.videos.map((v) => (
          <article key={v.id} className="min-w-0 space-y-4 border-t border-hec-line pt-8">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className={cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink")}>{v.title}</h2>
                <p className="text-hec-small tabular-nums text-hec-ink-soft">
                  <time dateTime={String(v.date).slice(0, 10)}>{dayjs(v.date).format("D MMM YYYY")}</time>
                </p>
              </div>
              {v.grade && (
                <StatusBadge tone="brass" className="shrink-0">
                  <span lang="vi">{familyCopy["videos.grade"].vi}</span> · {familyCopy["videos.grade"].en}: {v.grade}
                </StatusBadge>
              )}
            </div>
            <video src={v.url} controls playsInline preload="metadata" className="aspect-video w-full rounded-hec-md bg-hec-sunken" />
            {v.feedback && (
              <Surface tone="sunken" padding="sm">
                <p className="mb-2 flex items-center gap-2 text-hec-small font-medium text-hec-ink">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                  <FamilyBi k="videos.note" viClassName="text-hec-caption" />
                </p>
                <p className="whitespace-pre-wrap break-words text-hec-body text-hec-ink">{v.feedback}</p>
              </Surface>
            )}
          </article>
        ))}
      </Page>
    </div>
  );
}
