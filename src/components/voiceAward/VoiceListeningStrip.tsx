/**
 * Floating global listening strip for Pinky (Ivory / Project Aurelia tokens).
 *
 * Appears anywhere in HEC LMS whenever a voice command is actively recording
 * (triggered by saying the configured wake phrase, pressing/holding F9, or tapping/holding
 * Talk) and while Pinky is thinking, streaming live heard words.
 *
 * Portal safety:
 *   - `pointerEvents: "auto"` overrides Radix Sheet/Dialog `body { pointer-events: none }`.
 *   - `onMouseDown` prevents focus theft from active inputs or slides.
 *   - `onPointerDown` stops propagation so tapping Done or X never closes an open Sheet.
 */
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Mic, X } from "lucide-react";
import "@/styles/pinky.css";
import { ease, motionDur, useMotionLevel } from "@/components/fx/motion";
import { useVoiceAward, useVoiceLevel } from "@/contexts/VoiceAwardContext";
import { BRAND_DISPLAY_NAME, PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { getLiveWordsSnapshot, subscribeLiveWords } from "@/lib/pinky/liveHear";
import { usePinkyPrefs } from "@/lib/pinky/prefs";

const BAR_WEIGHTS = [0.55, 0.85, 1.0, 0.78, 0.5] as const;
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

function LiveVoiceBars({ still }: { still: boolean }) {
  const level = useVoiceLevel();
  return (
    <div className="flex h-5 shrink-0 items-end gap-0.5" aria-hidden data-voice-strip-meter>
      {BAR_WEIGHTS.map((w, idx) => {
        const scale = still ? 0.45 * w + 0.2 : Math.max(0.18, Math.min(1, level * 1.35 * w));
        return (
          <span
            key={idx}
            className="h-full w-1 origin-bottom rounded-full bg-hec-brass"
            style={{
              transform: `scaleY(${scale})`,
              transition: still ? "none" : "transform var(--hec-motion-press) var(--hec-ease)",
            }}
          />
        );
      })}
    </div>
  );
}

export function VoiceListeningStrip() {
  const { allowed, phase, holdingTalk, wrongMic, card, classId, classes, finishTalk, cancelTalk } = useVoiceAward();
  const prefs = usePinkyPrefs();
  const motionLevel = useMotionLevel();
  const live = useSyncExternalStore(subscribeLiveWords, getLiveWordsSnapshot, getLiveWordsSnapshot);
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const vi = prefs.lang === "vi";

  const active = allowed && (phase === "recording" || phase === "checking" || phase === "asking");
  if (typeof document === "undefined") return null;

  const full = motionLevel === "full";
  const off = motionLevel === "off";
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
      className={
        "pointer-events-none fixed left-1/2 z-[10004] -translate-x-1/2 " +
        (card ? "bottom-44" : "bottom-6")
      }
    >
      <AnimatePresence>
        {active && (
          <motion.div
            key="voice-listening-strip"
            role="region"
            aria-label={`${copy.assistantName} listening strip`}
            data-voice-listening-strip={phase}
            data-holding={holdingTalk ? "true" : "false"}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{ pointerEvents: "auto" }}
            initial={off ? false : full ? { opacity: 0, y: 8 } : { opacity: 0 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              off
                ? { opacity: 0, transition: { duration: 0 } }
                : full
                  ? { opacity: 0, y: 6, transition: { duration: motionDur.menu, ease } }
                  : { opacity: 0, transition: { duration: motionDur.menu, ease } }
            }
            transition={off ? { duration: 0 } : { duration: motionDur.tab, ease }}
            className={"pk-strip " + (recording ? "pk-strip-active" : "")}
          >
            <span
              className={"pk-strip-orb " + (recording ? "pk-strip-orb-brass" : "")}
              aria-hidden
            >
              {recording ? (
                <Mic className="h-4 w-4" />
              ) : (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
            </span>

            {recording && <LiveVoiceBars still={off} />}

            <div className="min-w-0 flex-1 pr-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-hec-caption font-medium text-hec-brass">
                  {BRAND_DISPLAY_NAME}
                </span>
                {className && (
                  <span className="rounded-full border border-hec-line bg-hec-sunken px-2 py-0.5 text-hec-caption font-medium text-hec-ink-soft">
                    {className}
                  </span>
                )}
              </div>
              {liveTokens.length > 0 ? (
                <p className="whitespace-normal break-words text-hec-small font-semibold leading-snug text-hec-ink">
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
                <p className="whitespace-normal break-words text-hec-small font-semibold leading-snug text-hec-ink">
                  {headline}
                </p>
              )}
              {wrongMic && (
                <p data-voice-wrong-mic className="whitespace-normal break-words text-hec-caption font-medium text-hec-danger">
                  {vi
                    ? `Đang nghe bằng “${wrongMic.used}”, không phải “${wrongMic.wanted}”. Hãy cắm lại micro của thầy cô.`
                    : `Listening with “${wrongMic.used}”, not “${wrongMic.wanted}”. Plug your microphone back in.`}
                </p>
              )}
            </div>

            {recording && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={finishTalk}
                  data-voice-strip-done
                  aria-label={
                    vi
                      ? `Xong: gửi lệnh tới ${copy.assistantName}`
                      : `Done speaking: send command to ${copy.assistantName}`
                  }
                  className={`inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-1.5 rounded-hec-md bg-hec-action px-3.5 text-hec-small font-semibold text-hec-on-action transition-colors duration-hec-hover hover:bg-hec-action/90 ${FOCUS}`}
                >
                  <Check className="h-4 w-4" aria-hidden /> {vi ? "Xong" : "Done"}
                </button>
                <button
                  type="button"
                  onClick={cancelTalk}
                  data-voice-strip-cancel
                  aria-label={vi ? "Hủy lệnh giọng nói" : "Cancel voice command"}
                  className={`grid min-h-hec-target min-w-hec-target place-items-center rounded-hec-md border border-hec-line-strong bg-hec-raised text-hec-ink transition-colors duration-hec-hover hover:bg-hec-sunken ${FOCUS}`}
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
