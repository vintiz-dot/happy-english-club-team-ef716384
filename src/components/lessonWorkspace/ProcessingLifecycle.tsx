import { Link } from "react-router-dom";
import { Ban, CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleStop, CircleX, EyeOff, Hourglass, RefreshCw, RotateCw, ShieldCheck, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { MONITOR_PRIVACY } from "@/lib/lessonMonitor";
import { audioPrivacyOf, nowWords, type Lifecycle, type LifecycleStep, type StepState, type Tri } from "@/lib/lessonWorkspace";
import { ServerDetails } from "./ServerDetails";

/**
 * Where the lesson stands: recorded, uploaded, (Lark mics), transcribed, draft, approved. The steps and
 * their words come from lessonLifecycle (src/lib/lessonWorkspace.ts) over recordedLessonState; the
 * current step is named in words. No percentage exists anywhere in the data, so a step under way shows an
 * hourglass and "No progress figure is recorded", never anything shaped like a bar. Nothing here animates.
 */
export interface ProcessingLifecycleProps {
  lifecycle: Lifecycle;
  /**
   * The audio line to show, as processingAudio (src/lib/lessonWorkspace.ts) decides it from what was read.
   * null / omitted: no audio line ("deleted" says the transcript remains, so it is passed only with it in hand).
   */
  audio?: "present" | "deleted" | "none" | null;
  /**
   * Will the lesson monitor take this class's lesson, as read (monitorOnFor)? "no" says the lesson's
   * audio stays (no report comes); "unknown" (default) says both cases with their conditions (Aurelia C5, R8 Minor 1).
   */
  monitorOn?: Tri;
  /** Shown as "Paste a transcript" when the lifecycle allows it. Omit to hide the button. */
  onPaste?: () => void;
  /** Retry for a step whose read failed ("Could not be loaded"). Omit to hide the button. */
  onRetry?: () => void;
  retrying?: boolean;
  /** Direct rebuild action when the lesson report draft failed. */
  onRebuildDraft?: () => void;
  rebuildingDraft?: boolean;
  /** Jump back to the Report tab from Processing. */
  onOpenReport?: () => void;
  /** Show Admin > LLM models shortcut when a failure is caused by a deprecated model, auth, key, or quota error. */
  isAdmin?: boolean;
  /** Default "Processing". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
  /** The headline chip beside the title. Default true; off where the page header already shows it. */
  showChip?: boolean;
}

const MARK: Record<StepState, { icon: LucideIcon; cls: string }> = {
  done: { icon: CircleCheck, cls: "text-hec-leaf" },
  current: { icon: Hourglass, cls: "text-hec-brass" },
  failed: { icon: CircleX, cls: "text-hec-danger" },
  // Stopped on purpose: a stop mark in quiet ink, never the red X of a failure (C6, R9 Minor 5).
  stopped: { icon: CircleStop, cls: "text-hec-ink-soft" },
  blocked: { icon: Ban, cls: "text-hec-warn" },
  later: { icon: CircleDashed, cls: "text-hec-ink-faint" },
  skipped: { icon: CircleDot, cls: "text-hec-ink-faint" },
  hidden: { icon: EyeOff, cls: "text-hec-ink-soft" },
  unread: { icon: CircleAlert, cls: "text-hec-warn" },
};

/**
 * Aurelia C7 (R10 Minors 3 and 4): a step's mark, from its state and what lessonLifecycle says about it. A step that
 * failed and waits for the next run turns (RotateCw), one queued waits (Hourglass), and neither carries a progress line;
 * a step that will not happen only because the recording was stopped on purpose is in quiet ink, not warn.
 */
function markOf(s: LifecycleStep): { icon: LucideIcon; cls: string } {
  if (s.waiting === "retry") return { icon: RotateCw, cls: "text-hec-brass" };
  if (s.quiet) return { icon: Ban, cls: "text-hec-ink-soft" };
  return MARK[s.state];
}

const AUDIO_WORD = {
  present: "Audio: still kept for this lesson.",
  deleted: "Audio: deleted. The transcript remains.",
  none: "Audio: no recording for this lesson.",
} as const;

export function ProcessingLifecycle({ lifecycle, audio, monitorOn = "unknown", onPaste, onRetry, retrying = false, onRebuildDraft, rebuildingDraft = false, onOpenReport, isAdmin = false, title = "Processing", headingAs = "h3", divided = true, className, showChip = true }: ProcessingLifecycleProps) {
  const cur = lifecycle.current;
  const unread = lifecycle.steps.some((s) => s.state === "unread");
  const privacy = audioPrivacyOf(audio ?? null, lifecycle, monitorOn);
  const said = [
    privacy.where ? MONITOR_PRIVACY.where : null,
    privacy.afterReport ? MONITOR_PRIVACY.audio : null,
    privacy.noReport ? MONITOR_PRIVACY.noReport : null,
    privacy.noReportHere ? MONITOR_PRIVACY.noReportHere : null,
  ].filter((s): s is NonNullable<typeof s> => !!s);
  return (
    <Section
      title={title}
      as={headingAs}
      size="md"
      divided={divided}
      className={className}
      action={showChip ? <StatusBadge tone={lifecycle.tone}>{lifecycle.headline}</StatusBadge> : undefined}
    >
      {cur && cur.state === "later" && lifecycle.nextWord ? (
        // A step that has not started is the NEXT thing, not "now": never "Now: Approved for families. Not approved."
        <p className="mb-4 text-hec-body font-semibold text-hec-ink" aria-live="polite">{lifecycle.nextWord}</p>
      ) : cur ? (
        // The step's own words after "Now:" (C6, R9 Minor 6): never "Now: Transcribed." for a lesson not transcribed.
        <p className="mb-4 text-hec-body text-hec-ink" aria-live="polite">
          <span className="font-semibold">Now:</span> {nowWords(cur)}
        </p>
      ) : (
        <p className="mb-4 text-hec-body text-hec-ink">Every step that can happen for this lesson has happened.</p>
      )}
      <ol className="space-y-3" aria-label="Processing steps">
        {lifecycle.steps.map((s, i) => {
          const M = markOf(s);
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
                {s.state === "failed" && s.errorReason ? (
                  <div role="alert" className="mt-2 space-y-2 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
                    <p className="font-medium text-hec-danger">{s.errorReason}</p>
                    {s.errorAction ? <p className="text-hec-small text-hec-ink">{s.errorAction}</p> : null}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {s.id === "draft" && onRebuildDraft ? (
                        <button type="button" onClick={onRebuildDraft} disabled={rebuildingDraft} aria-busy={rebuildingDraft || undefined}
                          className={cn("inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-60", FOCUS)}>
                          <RefreshCw aria-hidden="true" className="h-4 w-4" />
                          {rebuildingDraft ? "Starting the draft…" : "Build again"}
                        </button>
                      ) : null}
                      {s.id === "draft" && onOpenReport ? (
                        <button type="button" onClick={onOpenReport}
                          className={cn("inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
                          Open Report tab
                        </button>
                      ) : null}
                      {isAdmin && (s.errorKind === "deprecated_model" || s.errorKind === "auth" || s.errorKind === "no_key" || s.errorKind === "rate_limit" || s.errorKind === "timeout") ? (
                        <Link to="/admin?tab=llm-models"
                          className={cn("inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
                          Open LLM models
                        </Link>
                      ) : null}
                    </div>
                    {s.errorRaw && s.errorRaw !== s.errorReason ? <ServerDetails label="Technical details" detail={s.errorRaw} /> : null}
                  </div>
                ) : null}
                {s.state === "current" && !s.waiting && s.percent === null ? (
                  // Not a bar: nothing measures how far along a step is, so nothing looks like it does. A step that only
                  // waits (queued, or for the next run) has nothing under way, so no line at all (C7, R10 Minor 3).
                  <p className="flex items-center gap-1.5 text-hec-caption text-hec-ink-soft">
                    <Hourglass aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span>No progress figure is recorded for this step.</span>
                  </p>
                ) : null}
                {s.next && !isCur ? <p className="text-hec-caption text-hec-ink-soft">{s.next}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
      {audio ? <p className="mt-4 text-hec-small text-hec-ink-soft">{AUDIO_WORD[audio]}</p> : null}
      {said.length > 0 ? (
        // Where a recording's audio goes and how long it is kept: the owner's facts, in the same words as the lesson
        // monitor's own page (MONITOR_PRIVACY, src/lib/lessonMonitor.ts; Aurelia C4, R7 Major 1), and only the sentences
        // that can apply to this lesson (audioPrivacyOf; C5, R8 Minor 1): deleted audio says where it went; a lesson that
        // gets no report says its audio stays; one still waiting says both cases.
        // data-audio-privacy is a TEST HOOK: the preview finds this line by it for a capture (screens/c6li.ts, c7li.ts).
        // Nothing in the product reads it; do not remove or reuse it without changing those screens.
        <div data-audio-privacy="" className="mt-3 flex items-start gap-2 text-hec-caption text-hec-ink-soft">
          <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p className="min-w-0"><span className="font-medium text-hec-ink">Where the audio goes.</span> {said.join(" ")}</p>
        </div>
      ) : null}
      {lifecycle.caveat ? <p className="mt-2 text-hec-caption text-hec-ink-soft">{lifecycle.caveat}</p> : null}
      {(unread && onRetry) || (lifecycle.canPaste && onPaste) ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {unread && onRetry ? (
            <button type="button" onClick={onRetry} disabled={retrying} aria-busy={retrying || undefined}
              className={cn("inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-60", FOCUS)}>
              <RotateCw aria-hidden="true" className="h-4 w-4" />
              {retrying ? "Trying again…" : "Try loading again"}
            </button>
          ) : null}
          {lifecycle.canPaste && onPaste ? (
            <button type="button" onClick={onPaste}
              className={cn("inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
              Paste a transcript
            </button>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}
