import { Ban, CircleCheck, CircleDashed, CircleDot, CircleX, Hourglass, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import type { Lifecycle, StepState } from "@/lib/lessonWorkspace";

/**
 * Where the lesson stands: recorded, uploaded, (Lark mics), transcribed, draft, approved. The steps and
 * their words come from lessonLifecycle (src/lib/lessonWorkspace.ts) over recordedLessonState; the
 * current step is named in words. No percentage exists anywhere in the data, so a step under way shows a
 * still, indeterminate marker, never a progress bar with a number. Nothing here animates.
 */
export interface ProcessingLifecycleProps {
  lifecycle: Lifecycle;
  /** The audio's own state, from useLessonWorkspace().audio. */
  audio?: "present" | "deleted" | "none";
  /** Shown as "Paste a transcript" when the lifecycle allows it. Omit to hide the button. */
  onPaste?: () => void;
  /** Default "Processing". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
}

const MARK: Record<StepState, { icon: LucideIcon; cls: string }> = {
  done: { icon: CircleCheck, cls: "text-hec-leaf" },
  current: { icon: Hourglass, cls: "text-hec-brass" },
  failed: { icon: CircleX, cls: "text-hec-danger" },
  blocked: { icon: Ban, cls: "text-hec-warn" },
  later: { icon: CircleDashed, cls: "text-hec-ink-faint" },
  skipped: { icon: CircleDot, cls: "text-hec-ink-faint" },
};

const AUDIO_WORD = {
  present: "Audio: still kept for this lesson.",
  deleted: "Audio: deleted. The transcript remains.",
  none: "Audio: no recording for this lesson.",
} as const;

export function ProcessingLifecycle({ lifecycle, audio, onPaste, title = "Processing", headingAs = "h3", divided = true, className }: ProcessingLifecycleProps) {
  const cur = lifecycle.current;
  return (
    <Section
      title={title}
      as={headingAs}
      size="md"
      divided={divided}
      className={className}
      action={<StatusBadge tone={lifecycle.tone}>{lifecycle.headline}</StatusBadge>}
    >
      {cur ? (
        <p className="mb-4 text-hec-body text-hec-ink" aria-live="polite">
          <span className="font-semibold">Now: {cur.title}.</span> {cur.detail}{cur.next ? ` ${cur.next}` : ""}
        </p>
      ) : (
        <p className="mb-4 text-hec-body text-hec-ink">Every step that can happen for this lesson has happened.</p>
      )}
      <ol className="space-y-3" aria-label="Processing steps">
        {lifecycle.steps.map((s, i) => {
          const M = MARK[s.state];
          const isCur = cur?.id === s.id;
          return (
            <li key={s.id} aria-current={isCur ? "step" : undefined}
              className={cn("flex min-w-0 items-start gap-3 rounded-hec-md p-2", isCur && "bg-hec-sunken")}>
              <M.icon aria-hidden="true" className={cn("mt-0.5 h-5 w-5 shrink-0", M.cls)} />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-hec-small font-semibold text-hec-ink">
                    <span className="sr-only">Step {i + 1}: </span>{s.title}
                  </span>
                  <span className={cn("text-hec-caption font-medium", M.cls)}>{s.stateWord}</span>
                </div>
                <p className="text-hec-small text-hec-ink-soft">{s.detail}</p>
                {s.state === "current" && s.percent === null ? (
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="relative block h-1.5 w-24 overflow-hidden rounded-full bg-hec-chart-track">
                      <span className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-hec-brass/60" />
                      <span className="absolute inset-y-0 left-1/2 w-1/6 rounded-full bg-hec-brass/30" />
                    </span>
                    <span className="text-hec-caption text-hec-ink-soft">No progress figure is recorded for this step.</span>
                  </div>
                ) : null}
                {s.next && !isCur ? <p className="text-hec-caption text-hec-ink-soft">{s.next}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
      {audio ? <p className="mt-4 text-hec-small text-hec-ink-soft">{AUDIO_WORD[audio]}</p> : null}
      {lifecycle.caveat ? <p className="mt-2 text-hec-caption text-hec-ink-soft">{lifecycle.caveat}</p> : null}
      {lifecycle.canPaste && onPaste ? (
        <button type="button" onClick={onPaste}
          className={cn("mt-4 inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink hover:bg-hec-sunken", FOCUS)}>
          Paste a transcript
        </button>
      ) : null}
    </Section>
  );
}
