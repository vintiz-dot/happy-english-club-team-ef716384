/**
 * "The next thing": the hero of every band's home, the first thing after the greeting on a phone
 * (docs/EXPERIENCE_DESIGN_BRIEF.md G, shared rules; Aurelia STU-HOME).
 * The most urgent open homework; else today's next class; else the finish line. Overdue work is simply the next
 * thing: it never says "late", is never red and carries no date words (owner, brief G2). The due badge is read
 * from the item's own due date: warn for today and tomorrow, neutral otherwise, never danger.
 * Four states, each designed: loading (a skeleton shaped like the hero), failed (ErrorState with retry, never "all
 * done"), ready, and the finish line. The list order is the homework list's own (late first, then soonest).
 */
import { ChevronRight, Volume2 } from "lucide-react";
import { ErrorState, SkeletonCard, StatusBadge, EYEBROW } from "@/components/aurelia";
import { pressClass } from "@/components/fx/Pressable";
import { Bi } from "@/components/student/band/Bi";
import { FinishState } from "@/components/student/home/FinishState";
import { BUTTON, CARD, FOCUS } from "@/components/student/nova/ivory";
import { useSpeech } from "@/components/lessonDecks/speech";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { useCopy } from "@/lib/copy/useCopy";
import type { AgeBand } from "@/lib/ageBand";
import { dueKind, shortDay } from "./dueWords";
import type { HomeData } from "./types";

function ListenButton({ text, wide }: { text: string; wide?: boolean }) {
  const { speak, supported } = useSpeech();
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      className={cn(
        "inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body font-medium text-hec-ink hover:bg-hec-sunken",
        pressClass,
        wide && "w-full",
        FOCUS,
      )}
    >
      <Volume2 className="h-5 w-5" aria-hidden />
      <Bi k="listen" />
    </button>
  );
}

function DueBadge({ due }: { due: string | null | undefined }) {
  const { en } = useCopy();
  const kind = dueKind(due);
  if (kind === "past") return null; // the next thing, with no date words
  if (kind === "today") return <StatusBadge tone="warn">{en("next.dueToday")}</StatusBadge>;
  if (kind === "tomorrow") return <StatusBadge tone="warn">{en("next.dueTomorrow")}</StatusBadge>;
  if (kind === "later" && due) return <StatusBadge>{en("next.due", { date: shortDay(due) })}</StatusBadge>;
  return <StatusBadge>{en("next.noDue")}</StatusBadge>;
}

export function NextThing({ data, band }: { data: HomeData; band: AgeBand }) {
  const { en } = useCopy();
  const hw = data.homework;
  const big = band === "early";
  const young = band === "early" || band === "young";

  if (hw.loading) {
    return <SkeletonCard lines={2} label={en("next.loading")} className="min-h-[12rem]" />;
  }
  if (hw.error) {
    return (
      <ErrorState
        as="h2"
        title={<Bi k="next.error" />}
        onRetry={data.onRetryHomework}
        retrying={hw.fetching}
        retryLabel={en("next.retry")}
        retryingLabel={en("next.retrying")}
      />
    );
  }

  const next = hw.next;
  if (next) {
    const title = next.title || "Homework";
    const others = Math.max(0, hw.todo - 1);
    return (
      <section aria-labelledby="next-thing-title" className={cn(CARD, "space-y-5 sm:p-8")}>
        <p className={EYEBROW}>
          <Bi k="next.label" />
        </p>
        <div className="min-w-0 space-y-3">
          <h2
            id="next-thing-title"
            className={cn(
              "whitespace-normal break-words text-balance font-display text-hec-ink [hyphens:none]",
              young ? "text-hec-h1 font-bold sm:text-hec-display" : "text-hec-h1 font-medium sm:text-hec-display",
            )}
          >
            {title}
          </h2>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <p className="min-w-0 whitespace-normal break-words text-hec-body text-hec-ink-soft">{next.classes?.name || "Class"}</p>
            {!big && <DueBadge due={next.due_date ? String(next.due_date) : null} />}
          </div>
          {!big && others > 0 && (
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              <Bi k={others === 1 ? "next.moreOne" : "next.moreMany"} vars={{ n: others }} />
            </p>
          )}
        </div>
        <div className={cn("flex flex-wrap gap-3", big && "flex-col")}>
          <button
            type="button"
            onClick={() => data.onOpenHomework(next)}
            className={cn(
              BUTTON,
              pressClass,
              "w-full bg-hec-action text-hec-on-action hover:bg-hec-action/90 sm:w-auto",
              big && "min-h-[4.5rem] text-hec-h3 sm:w-full",
            )}
          >
            <Bi k="next.open" viClassName="text-hec-on-action/80" />
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          {young && <ListenButton text={title} wide={big} />}
        </div>
      </section>
    );
  }

  const today = data.sessions.find((s) => dayjs(s.date).isSame(dayjs(), "day") && s.status === "Scheduled");
  if (today) {
    return (
      <section aria-labelledby="next-thing-title" className={cn(CARD, "space-y-2 sm:p-8")}>
        <p className={EYEBROW}>
          <Bi k="next.class" />
        </p>
        <h2
          id="next-thing-title"
          className={cn(
            "whitespace-normal break-words text-balance font-display text-hec-ink [hyphens:none]",
            young ? "text-hec-h1 font-bold" : "text-hec-h1 font-medium sm:text-hec-display",
          )}
        >
          {today.classes?.name || "Class"}
        </h2>
        <p className="text-hec-body tabular-nums text-hec-ink-soft">{String(today.start_time).slice(0, 5)}</p>
      </section>
    );
  }
  return <FinishState band={band} nextSession={data.sessions[0]} />;
}
