/**
 * Floating global "Listening" strip for Voice Points (16 Dec 2026).
 *
 * Appears anywhere in the app whenever a voice command is actively recording
 * (whether triggered by saying "HEC add...", pressing/holding F9, or tapping/holding
 * the Talk button) and while the clip is being understood, so the teacher never
 * needs to open the Classroom tools drawer mid-lesson to finish or cancel early.
 *
 * Portal safety (same rules as VoiceAwardCard):
 *   - `pointerEvents: "auto"` overrides Radix Sheet/Dialog `body { pointer-events: none }`.
 *   - `onMouseDown` prevents focus theft from active inputs or slides.
 *   - `onPointerDown` stops propagation so tapping Done or X never closes an open Sheet.
 */
import { createPortal } from "react-dom";
import { Check, Loader2, Mic, X } from "lucide-react";
import { useVoiceAward, useVoiceLevel } from "@/contexts/VoiceAwardContext";

const BAR_WEIGHTS = [0.55, 0.85, 1.0, 0.78, 0.5] as const;

function LiveVoiceBars() {
  const level = useVoiceLevel();
  return (
    <div className="flex h-5 items-center gap-0.5" aria-hidden data-voice-strip-meter>
      {BAR_WEIGHTS.map((w, idx) => {
        const pct = Math.max(18, Math.min(100, Math.round(level * 135 * w)));
        return (
          <span
            key={idx}
            className="w-1 rounded-full bg-hec-leaf transition-[height] duration-75"
            style={{ height: `${pct}%` }}
          />
        );
      })}
    </div>
  );
}

export function VoiceListeningStrip() {
  const { allowed, phase, holdingTalk, card, classId, classes, finishTalk, cancelTalk } = useVoiceAward();
  const active = allowed && (phase === "recording" || phase === "checking" || phase === "asking");
  if (!active || typeof document === "undefined") return null;

  const recording = phase === "recording";
  const className = classes.find((c) => c.id === classId)?.name ?? null;
  const headline = !recording
    ? "Understanding command…"
    : holdingTalk
      ? "Holding — release to send"
      : "Listening — say points & student";

  return createPortal(
    <div
      role="region"
      aria-label="Voice points listening strip"
      data-voice-listening-strip={phase}
      data-holding={holdingTalk ? "true" : "false"}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ pointerEvents: "auto" }}
      className={
        "fixed left-1/2 z-[10004] flex max-w-[min(94vw,36rem)] -translate-x-1/2 items-center gap-3 rounded-full border-2 border-hec-line-strong bg-hec-raised py-2 pl-2.5 pr-2.5 text-hec-ink shadow-hec-3 " +
        (card ? "bottom-44" : "bottom-6")
      }
    >
      <span
        className={
          "grid h-9 w-9 shrink-0 place-items-center rounded-full " +
          (recording ? "bg-hec-action text-hec-on-action" : "bg-hec-sunken text-hec-ink")
        }
        aria-hidden
      >
        {recording ? <Mic className="h-4 w-4 animate-pulse" /> : <Loader2 className="h-4 w-4 animate-spin" />}
      </span>

      {recording && <LiveVoiceBars />}

      <div className="min-w-0 flex-1 pr-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-hec-small font-semibold text-hec-ink">{headline}</span>
          {className && (
            <span className="shrink-0 rounded-full bg-hec-sunken px-2 py-0.5 text-hec-caption font-medium text-hec-ink-soft">
              {className}
            </span>
          )}
        </div>
      </div>

      {recording && (
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={finishTalk}
            data-voice-strip-done
            aria-label="Done speaking: send voice command now"
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-full bg-hec-action px-3.5 text-hec-small font-semibold text-hec-on-action transition-colors hover:bg-hec-action/90"
          >
            <Check className="h-3.5 w-3.5" aria-hidden /> Done
          </button>
          <button
            type="button"
            onClick={cancelTalk}
            data-voice-strip-cancel
            aria-label="Cancel voice command"
            className="grid h-9 w-9 place-items-center rounded-full border border-hec-line-strong bg-hec-raised text-hec-ink-soft transition-colors hover:bg-hec-sunken hover:text-hec-ink"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
