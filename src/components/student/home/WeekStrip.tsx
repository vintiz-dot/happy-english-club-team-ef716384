/**
 * This week as seven circles, Monday to Sunday (docs/EXPERIENCE_DESIGN_BRIEF.md G2, G3). A day the child opened
 * their homework (the week's rewarded check-ins the home already reads) gets a sticker. A day without one stays an
 * empty circle: no mark, no colour, no words. Monday starts a new strip. Read aloud as a list of the days that have
 * a sticker, so the strip is never only a picture.
 * `bare` drops the card, for the junior and teen homes' "My progress" column, where a Section frames it; `children`
 * (the streak line there) sit under the circles.
 *
 * Round 4 (R3 finding 2): the strip, the best run and the streak line come from the streak read, whose zeros used to
 * stand for "not read yet" and "could not be read". Now:
 *   loading  the heading, seven empty circle shapes (the shape of what replaces them), no best, no streak line
 *   failed   the heading, then ErrorState with Retry and a calm sentence; no circles, no "0 days"
 *   ready    as before
 * The day letters carry Vietnamese beneath for the bands that read it (R3 finding 8: "T2 .. CN").
 */
import { useId, type ReactNode } from "react";
import { Star } from "lucide-react";
import { Bi } from "@/components/student/band/Bi";
import { CARD, CARD_TITLE } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";
import { useCopy } from "@/lib/copy/useCopy";
import { PageError } from "@/components/student/looking/PageError";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
/** Vietnamese weekday shorthand: Thứ Hai = T2 ... Thứ Bảy = T7, Chủ nhật = CN */
const VI_LETTERS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function WeekStrip({
  week,
  best,
  big = false,
  bare = false,
  ready = true,
  failed = false,
  retrying = false,
  onRetry,
  children,
}: {
  week: boolean[];
  best?: number;
  big?: boolean;
  bare?: boolean;
  /** the streak read answered without an error (default true for callers that predate round 4) */
  ready?: boolean;
  /** the streak read failed */
  failed?: boolean;
  retrying?: boolean;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  const { en, beneath } = useCopy();
  const headingId = useId();
  const withSticker = DAYS.filter((_, i) => week[i]);
  const circle = cn(
    "flex aspect-square w-full items-center justify-center rounded-full border",
    big ? "max-w-[2.75rem]" : "max-w-[2.25rem]",
  );
  const letters = (i: number) => (
    <span aria-hidden className="flex flex-col items-center text-hec-caption leading-tight text-hec-ink-soft">
      <span>{LETTERS[i]}</span>
      {beneath && (
        <span lang="vi" className="text-[0.6875rem]">
          {VI_LETTERS[i]}
        </span>
      )}
    </span>
  );

  return (
    <section
      aria-labelledby={headingId}
      className={cn(bare ? "min-w-0 space-y-4 border-t border-hec-line pt-6 lg:pt-8" : cn(CARD, "space-y-4"))}
    >
      <h2 id={headingId} className={CARD_TITLE}>
        <Bi k="week.title" />
      </h2>
      {failed ? (
        <PageError
          title={<Bi k="week.error" />}
          body={<Bi k="week.errorBody" />}
          onRetry={onRetry}
          retrying={retrying}
          retryLabel={en("next.retry")}
          retryingLabel={en("next.retrying")}
        />
      ) : !ready ? (
        <div role="status" aria-live="polite">
          <span className="sr-only">{en("week.loading")}</span>
          <ol aria-hidden className="flex justify-between gap-1.5">
            {DAYS.map((day, i) => (
              <li key={day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className={cn(circle, "hec-skeleton border-transparent bg-hec-sunken")} />
                {letters(i)}
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <>
          <ol className="flex justify-between gap-1.5" aria-label={`${en("week.title")}: ${withSticker.join(", ") || "-"}`}>
            {DAYS.map((day, i) => (
              <li key={day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span
                  aria-hidden
                  className={cn(circle, week[i] ? "border-hec-leaf/30 bg-hec-leaf-tint" : "border-hec-line bg-hec-surface")}
                >
                  {week[i] && <Star className={cn("fill-hec-leaf text-hec-leaf", big ? "h-6 w-6" : "h-5 w-5")} />}
                </span>
                {letters(i)}
                <span className="sr-only">
                  {day}
                  {week[i] ? ": sticker" : ""}
                </span>
              </li>
            ))}
          </ol>
          {best !== undefined && best > 0 && (
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              <Bi k="week.best" vars={{ n: best }} />
            </p>
          )}
          {children}
        </>
      )}
    </section>
  );
}
