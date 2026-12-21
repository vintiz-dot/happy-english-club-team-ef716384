/**
 * Floating global glass-bead listening strip for Pinky.
 *
 * Appears anywhere in HEC LMS whenever a voice command is actively recording
 * (triggered by saying the configured wake phrase, pressing/holding F9, or tapping/holding
 * Talk) and while Pinky is thinking, streaming live blue-glowing words as they are heard.
 *
 * Portal safety:
 *   - `pointerEvents: "auto"` overrides Radix Sheet/Dialog `body { pointer-events: none }`.
 *   - `onMouseDown` prevents focus theft from active inputs or slides.
 *   - `onPointerDown` stops propagation so tapping Done or X never closes an open Sheet.
 */
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Mic, X } from "lucide-react";
import "@/styles/pinky.css";
import { useVoiceAward, useVoiceLevel } from "@/contexts/VoiceAwardContext";
import { PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { getLiveWordsSnapshot, subscribeLiveWords } from "@/lib/pinky/liveHear";
import { usePinkyPrefs } from "@/lib/pinky/prefs";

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
            className="w-1 rounded-full bg-pink-500 transition-[height] duration-75"
            style={{ height: `${pct}%` }}
          />
        );
      })}
    </div>
  );
}

export function VoiceListeningStrip() {
  const { allowed, phase, holdingTalk, card, classId, classes, finishTalk, cancelTalk } = useVoiceAward();
  const prefs = usePinkyPrefs();
  const live = useSyncExternalStore(subscribeLiveWords, getLiveWordsSnapshot, getLiveWordsSnapshot);
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const vi = prefs.lang === "vi";

  const active = allowed && (phase === "recording" || phase === "checking" || phase === "asking");
  if (!active || typeof document === "undefined") return null;

  const recording = phase === "recording";
  const className = classes.find((c) => c.id === classId)?.name ?? null;
  const headline = !recording
    ? copy.understanding
    : holdingTalk
      ? copy.listeningStripHold
      : copy.listeningStripWake;

  const liveTokens = live.text ? live.text.split(/\s+/).filter(Boolean) : [];

  return createPortal(
    <div
      role="region"
      aria-label={`${copy.assistantName} listening strip`}
      data-voice-listening-strip={phase}
      data-holding={holdingTalk ? "true" : "false"}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ pointerEvents: "auto" }}
      className={"pk-strip " + (card ? "bottom-44" : "bottom-6")}
    >
      <span className="pk-strip-orb" aria-hidden>
        {recording ? <Mic className="h-4 w-4 animate-pulse" /> : <Loader2 className="h-4 w-4 animate-spin" />}
      </span>

      {recording && <LiveVoiceBars />}

      <div className="min-w-0 flex-1 pr-1">
        {liveTokens.length > 0 ? (
          <p className="truncate text-sm font-semibold">
            {liveTokens.map((word, idx) => (
              <span
                key={`${idx}-${word}`}
                className={idx >= liveTokens.length - 2 ? "pk-strip-word-new mr-1" : "mr-1"}
              >
                {word}
              </span>
            ))}
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold">{headline}</span>
            {className && (
              <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {className}
              </span>
            )}
          </div>
        )}
      </div>

      {recording && (
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={finishTalk}
            data-voice-strip-done
            aria-label={vi ? `Xong: gửi lệnh tới ${copy.assistantName}` : `Done speaking: send command to ${copy.assistantName}`}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-full bg-pink-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-pink-500"
          >
            <Check className="h-3.5 w-3.5" aria-hidden /> {vi ? "Xong" : "Done"}
          </button>
          <button
            type="button"
            onClick={cancelTalk}
            data-voice-strip-cancel
            aria-label={vi ? "Hủy lệnh giọng nói" : "Cancel voice command"}
            className="grid h-9 w-9 place-items-center rounded-full border border-slate-300/80 bg-white/80 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
