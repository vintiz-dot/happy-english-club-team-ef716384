/**
 * A child's page that could not be read: the Aurelia ErrorState (role="alert", the danger panel, what failed and what
 * to do), with its Try again in the child's languages.
 *
 * C11 STU (R14-STUDENT 2.5, carried since R8): the primitive's button takes a string, so on every student page its
 * "Try again" was English only, under a title and body that carry their Vietnamese beneath. Where the band reads
 * Vietnamese (young, early, or the device switch) this draws the button itself, under the words: "Try again / Thử
 * lại", the student FailPanel's own button (the secondary, 44 px or the young scale's 56, the arrow turning while it
 * reads, its two lines on one edge). Elsewhere it is the primitive, unchanged. Same refetch, same alert.
 */
import { RotateCw } from "lucide-react";
import { ErrorState, type ErrorStateProps } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import { pressClass } from "@/components/fx/Pressable";
import { useCopy } from "@/lib/copy/useCopy";
import { cn } from "@/lib/utils";

type PageErrorProps = Pick<ErrorStateProps, "title" | "body" | "onRetry" | "retrying" | "as" | "className">;

export function PageError({ title, body, onRetry, retrying = false, as, className }: PageErrorProps) {
  const { beneath } = useCopy();
  if (!beneath || !onRetry) {
    return <ErrorState title={title} body={body} onRetry={onRetry} retrying={retrying} as={as} className={className} />;
  }
  return (
    <ErrorState
      title={title}
      as={as}
      className={className}
      body={
        <span className="block space-y-3">
          {body ? <span className="block">{body}</span> : null}
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            aria-busy={retrying || undefined}
            data-hec-page-retry=""
            className={cn(BUTTON_SECONDARY, pressClass, "max-w-full shrink-0 justify-start px-4 text-hec-small")}
          >
            <RotateCw className={cn("h-4 w-4 shrink-0", retrying && "motion-safe:animate-spin")} aria-hidden />
            <Bi k={retrying ? "next.retrying" : "hwd.retry"} viClassName="text-hec-caption" className="text-left" />
          </button>
        </span>
      }
    />
  );
}
