import type { KeyboardEvent } from "react";
import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { mmss } from "@/lib/lessonMonitor";
import { AUDIO_WORDS, type LessonAudio } from "@/hooks/useLessonAudio";

/**
 * The lesson's recording: play / pause, back and forward 5 s, a scrubber, the time and the speed.
 * Keyboard inside the player: Space plays or pauses, the arrow keys go back or forward 5 s.
 * It shows only what exists: no waveform (no level data is stored), no "processing now".
 * The `<audio>` element is always rendered here, so the hook's end-of-chunk handler can find it.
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
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const BTN = cn(
  "inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-60",
  FOCUS,
);

export function RecordingPanel({ audio, title = "Recording", headingAs = "h3", divided = true, className }: RecordingPanelProps) {
  const pos = audio.position ?? 0;
  const dur = audio.duration;
  const playing = audio.status === "playing" || audio.status === "loading";

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!audio.canSeek) return;
    const tag = (e.target as HTMLElement).tagName;
    if (e.key === " " || e.key === "Spacebar") {
      // A focused button answers Space itself (a click); a select keeps its own keys.
      if (tag === "BUTTON" || tag === "SELECT") return;
      e.preventDefault();
      audio.toggle();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (tag === "SELECT") return;
      e.preventDefault();
      audio.seek(pos + (e.key === "ArrowLeft" ? -5 : 5));
    }
  };

  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
      <audio ref={audio.ref} preload="none" className="hidden" />
      {audio.deleted ? (
        <div className="mb-4">
          <EmptyState compact kind="none" title="Recording deleted" body={AUDIO_WORDS.deleted} />
        </div>
      ) : null}
      {audio.mode === "none" ? (
        <EmptyState compact kind="none" title="No audio to play" body={AUDIO_WORDS.noChunks} />
      ) : null}
      {audio.canSeek ? (
        <div
          role="group"
          aria-label="Lesson recording player. Space plays or pauses; the arrow keys go back or forward 5 seconds."
          onKeyDown={onKey}
          className="space-y-3"
        >
          {audio.mode === "simulated" ? (
            <StatusBadge tone="warn">Preview: no audio, a timer moves the playhead</StatusBadge>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BTN} onClick={() => audio.seek(pos - 5)} aria-label="Back 5 seconds">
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
            <button type="button" className={BTN} onClick={() => audio.seek(pos + 5)} aria-label="Forward 5 seconds">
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
            {audio.status === "loading" ? (
              <p role="status" className="text-hec-small text-hec-ink-soft">Loading this part of the recording…</p>
            ) : null}
          </div>
          {audio.error ? <p role="alert" className="text-hec-small text-hec-danger">{audio.error}</p> : null}
        </div>
      ) : null}
    </Section>
  );
}
