import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Archive, Hourglass, Link2, Pause, Play, RotateCcw, RotateCw, VolumeX, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { ErrorState, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { mmss } from "@/lib/lessonMonitor";
import { AUDIO_WORDS, type LessonAudio } from "@/hooks/useLessonAudio";

/**
 * The lesson's recording: play / pause, back and forward 5 s, a scrubber, the time and the speed.
 * Keyboard inside the player: Space plays or pauses, the arrow keys go back or forward 5 s; on the scrubber
 * the arrows move 5 s too (not 1 s), Page Up / Page Down 30 s, Home / End the start and the end.
 * It shows only what exists: no waveform (no level data is stored), no "processing now". The time and the
 * scrubber are the audio element's own position (useLessonAudio). While the recording's parts are loading,
 * or could not be read, it says which, never "no audio".
 * The one `<audio>` element is rendered here, through the hook's callback ref: the hook binds the element's own
 * events (end of a part, a pause it did not ask for, buffering, an error) whenever the element mounts, which is
 * after the workspace's data has arrived (Aurelia C2, R5 Major 1).
 */
export interface RecordingPanelProps {
  audio: LessonAudio;
  /** Default "Recording". */
  title?: string;
  /** Default "h3". */
  headingAs?: HeadingLevel;
  /** The hairline above the section. Default true. */
  divided?: boolean;
  className?: string;
  /**
   * The page holds the transcript (transcriptInHand). Only then does the deleted note add "the transcript
   * remains" (AUDIO_WORDS.deleted); otherwise it says only that the recording was deleted. Default false.
   */
  transcriptInHand?: boolean;
  /**
   * The address of this page at the playhead (with `?t=`), for "Copy a link to this moment". Omit to hide it.
   * The link opens the same page, so it works only for someone who may open this lesson's report.
   */
  linkAt?: (t: number) => string;
}

/** Seconds the scrubber's keys move: arrows 5 s, Page Up / Down 30 s. */
const STEP_S = 5, PAGE_S = 30;

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const BTN = cn(
  "inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-60",
  FOCUS,
);

/** A calm left-aligned line: an icon, a bold title and an optional sentence. Also used by the workspace. */
export function Note({ icon: Icon, title, body, className }: { icon: LucideIcon; title: string; body?: string | null; className?: string }) {
  return (
    <p className={cn("mb-4 flex min-w-0 items-start gap-2 text-hec-small text-hec-ink-soft", className)}>
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0"><span className="font-semibold text-hec-ink">{title}.</span>{body ? ` ${body}` : null}</span>
    </p>
  );
}

/**
 * Below `lg`: a compact bar fixed to the bottom of the screen while a moment is loaded, so Pause stays in
 * reach when following the transcript has scrolled the full player away (ruling 8). Play / pause, the time,
 * back 5 seconds; 44 px targets. It sits above the family / student bottom bar (`--hec-bottom-bar`) and the
 * safe area, and stops short of the assistant's round button at the right. The caller decides when to show it.
 * It renders no `<audio>`: RecordingPanel keeps the one element.
 */
export function CompactPlayer({ audio, className }: { audio: LessonAudio; className?: string }) {
  if (!audio.canSeek || audio.position === null) return null;
  const pos = audio.position;
  const playing = audio.status === "playing" || audio.status === "loading";
  return (
    <div
      role="group"
      aria-label="Lesson recording, compact controls"
      className={cn(
        "fixed left-4 right-20 z-40 flex items-center gap-2 rounded-hec-lg border border-hec-line bg-hec-raised p-1.5 shadow-hec-2 lg:hidden",
        "bottom-[calc(var(--hec-bottom-bar,0px)+1rem+env(safe-area-inset-bottom))]",
        className,
      )}
    >
      <button type="button" className={BTN} onClick={() => audio.seek(pos - 5)} aria-label="Back 5 seconds">
        <RotateCcw aria-hidden="true" className="h-4 w-4" />
      </button>
      <button
        type="button"
        className={cn(BTN, "border-hec-action bg-hec-action text-hec-on-action hover:bg-hec-action/90")}
        onClick={audio.toggle}
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? <Pause aria-hidden="true" className="h-5 w-5" /> : <Play aria-hidden="true" className="h-5 w-5" />}
        <span>{playing ? "Pause" : "Play"}</span>
      </button>
      <p className="ml-auto min-w-0 pr-2 text-hec-small tabular-nums text-hec-ink" aria-live="off">
        {mmss(pos)}
        {audio.duration != null ? <span className="text-hec-ink-soft"> / {mmss(audio.duration)}</span> : null}
      </p>
    </div>
  );
}

export function RecordingPanel({ audio, title = "Recording", headingAs = "h3", divided = true, className, transcriptInHand = false, linkAt }: RecordingPanelProps) {
  const pos = audio.position ?? 0;
  const dur = audio.duration;
  const playing = audio.status === "playing" || audio.status === "loading";
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copiedTimer = useRef<number | null>(null);
  useEffect(() => () => { if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current); }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!audio.canSeek) return;
    const tag = (e.target as HTMLElement).tagName;
    if (e.key === " " || e.key === "Spacebar") {
      // A focused button answers Space itself (a click); a select keeps its own keys.
      if (tag === "BUTTON" || tag === "SELECT") return;
      e.preventDefault();
      audio.toggle();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      // The scrubber (a range input) answers its own keys below; a select keeps its own.
      if (tag === "SELECT" || tag === "INPUT") return;
      e.preventDefault();
      audio.seek(pos + (e.key === "ArrowLeft" ? -STEP_S : STEP_S));
    }
  };

  // The scrubber's keys move a few seconds, not one (a 1-second step is too fine to hear a difference).
  const onScrubKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!audio.canSeek) return;
    const end = dur ?? null;
    let next: number | null = null;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = pos - STEP_S;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") next = pos + STEP_S;
    else if (e.key === "PageDown") next = pos - PAGE_S;
    else if (e.key === "PageUp") next = pos + PAGE_S;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End" && end !== null) next = Math.max(0, end - 1);
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    audio.seek(Math.max(0, end !== null ? Math.min(next, end) : next));
  };

  const copyLink = async () => {
    if (!linkAt) return;
    const href = linkAt(pos);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(href); ok = true; }
    } catch { ok = false; }
    setCopied(ok ? "yes" : "no");
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(null), 6000);
  };

  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
      <audio ref={audio.ref} preload="none" className="hidden" />
      {/* A calm line, left-aligned with the panel: not a centred empty-state block. */}
      {audio.deleted ? (
        <Note icon={Archive} title="Recording deleted" body={transcriptInHand ? AUDIO_WORDS.deleted : null} />
      ) : null}
      {audio.mode === "none" ? (
        <Note icon={VolumeX} title="No audio to play" body={AUDIO_WORDS.noChunks} />
      ) : null}
      {audio.mode === "loading" ? (
        <p role="status" className="mb-4 flex items-start gap-2 text-hec-small text-hec-ink-soft">
          <Hourglass aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Loading the recording's parts. The player appears when they are read.</span>
        </p>
      ) : null}
      {audio.mode === "unreadable" ? (
        <ErrorState title="The recording's parts could not be read"
          body="Whether its audio can be played is not known. The transcript and the report are not affected."
          onRetry={audio.retry} />
      ) : null}
      {audio.canSeek ? (
        <div
          role="group"
          aria-label="Lesson recording player. Space plays or pauses; the arrow keys go back or forward 5 seconds; on the position slider Page Up and Page Down move 30 seconds."
          onKeyDown={onKey}
          className="space-y-3"
        >
          {audio.mode === "simulated" ? (
            <StatusBadge tone="warn">Preview: no audio, a timer moves the playhead</StatusBadge>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BTN} onClick={() => audio.seek(pos - STEP_S)} aria-label="Back 5 seconds">
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">5 s</span>
            </button>
            <button
              type="button"
              className={cn(BTN, "border-hec-action bg-hec-action text-hec-on-action hover:bg-hec-action/90")}
              onClick={audio.toggle}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause aria-hidden="true" className="h-5 w-5" /> : <Play aria-hidden="true" className="h-5 w-5" />}
              <span>{playing ? "Pause" : "Play"}</span>
            </button>
            <button type="button" className={BTN} onClick={() => audio.seek(pos + STEP_S)} aria-label="Forward 5 seconds">
              <RotateCw aria-hidden="true" className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">5 s</span>
            </button>
            <p className="ml-auto text-hec-small tabular-nums text-hec-ink" aria-live="off">
              <span>{mmss(pos)}</span>
              <span className="text-hec-ink-soft"> / {dur != null ? mmss(dur) : "--:--"}</span>
            </p>
          </div>
          <label className="block">
            <span className="sr-only">Position in the lesson</span>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.round(dur ?? Math.max(pos, 1)))}
              step={1}
              value={Math.round(pos)}
              onChange={(e) => audio.seek(Number(e.target.value))}
              onKeyDown={onScrubKey}
              aria-keyshortcuts="ArrowLeft ArrowRight PageUp PageDown Home End"
              aria-valuetext={`${mmss(pos)} of ${dur != null ? mmss(dur) : "an unknown length"}`}
              className={cn("min-h-hec-target w-full cursor-pointer accent-hec-brass", FOCUS)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-hec-small text-hec-ink-soft">
              Speed
              <select
                value={String(audio.rate)}
                onChange={(e) => audio.setRate(Number(e.target.value))}
                className={cn("min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-2 text-hec-small text-hec-ink", FOCUS)}
              >
                {SPEEDS.map((s) => <option key={s} value={String(s)}>{s}x</option>)}
              </select>
            </label>
            {linkAt && audio.position !== null ? (
              <button type="button" onClick={() => void copyLink()}
                className={cn(BTN, "border-transparent bg-transparent text-hec-brass hover:bg-hec-sunken")}>
                <Link2 aria-hidden="true" className="h-4 w-4" />
                <span>Copy a link to {mmss(pos)}</span>
              </button>
            ) : null}
            {audio.status === "loading" ? (
              <p role="status" className="text-hec-small text-hec-ink-soft">Loading this part of the recording…</p>
            ) : null}
          </div>
          <p role="status" aria-live="polite" className={cn("text-hec-caption text-hec-ink-soft", !copied && "sr-only")}>
            {copied === "yes" ? "Link copied. It opens this lesson at that moment, for anyone who may open this report."
              : copied === "no" ? "This browser did not allow copying. The address bar holds the same link."
                : ""}
          </p>
          {/* A Play the browser held back is an instruction, not a failure (C3, R6 Minor 5): said in ink, politely. */}
          {audio.error === AUDIO_WORDS.held ? (
            <p role="status" aria-live="polite" className="text-hec-small text-hec-ink">{audio.error}</p>
          ) : audio.error ? <p role="alert" className="text-hec-small text-hec-danger">{audio.error}</p> : null}
        </div>
      ) : null}
    </Section>
  );
}
