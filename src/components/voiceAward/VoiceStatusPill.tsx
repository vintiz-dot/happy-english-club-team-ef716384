/**
 * Voice points in the header, beside the bell (owner, 1 Dec 2026, decision O6).
 *
 * A 44 px round button like the account menu's: a dot that grows with the
 * voice, a microphone icon, and on wide screens a word or two ("Listening",
 * "Tap to start", "Paused", "Mic problem"; a fresh notice for about 5 s). Its
 * label for a screen reader is a full sentence. A click starts listening when
 * it is waiting for a tap or has a problem, and takes voice points over from
 * another window of this person ("Other window"); otherwise it opens the
 * classroom tools on the Voice points card.
 *
 * While it is mounted it registers with the provider, which then does not
 * draw its own floating pill (so pages without the app's header still show
 * one). Staff only; it renders nothing when voice points is off or set up on
 * no device. Tokens only.
 */
import { useEffect } from "react";
import { Mic, MicOff } from "lucide-react";
import { useVoiceAward, useVoiceLevel } from "@/contexts/VoiceAwardContext";
import { pillActionText, pillClickStarts } from "@/lib/voiceAward/alwaysOn";
import { useMotionLevel } from "@/components/fx/motion";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

const DOT: Record<"on" | "hot" | "quiet" | "bad", string> = {
  on: "bg-hec-leaf",
  hot: "bg-hec-brass",
  quiet: "bg-hec-ink-faint ring-1 ring-hec-line-strong",
  bad: "bg-hec-danger",
};

/** The button itself, shared by the header pill and the provider's floating fallback. */
export function VoicePillButton({ className, alwaysLabel = false }: { className?: string; alwaysLabel?: boolean }) {
  const { pill, start, openTool } = useVoiceAward();
  const level = useVoiceLevel();
  // MOTION_SYSTEM s.5: "off" (also every device that asks for reduced motion) draws the dot still; "calm" moves it
  // less and never grows it.
  const motion = useMotionLevel();
  if (pill.state === "hidden") return null;
  const starts = pillClickStarts(pill.state);
  const live = pill.state === "listening";
  const muted = pill.state === "other_window";
  const Icon = live ? Mic : MicOff;
  const action = pillActionText(pill.state);
  return (
    <button
      type="button"
      onClick={() => (starts ? start() : openTool())}
      aria-label={`${pill.detail} ${action}`}
      title={pill.detail}
      data-voice-pill={pill.state}
      className={
        `inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center gap-2 rounded-full px-2 md:px-3 text-hec-small font-semibold transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken ${FOCUS} ` +
        (pill.tone === "bad" ? "text-hec-danger " : muted ? "text-hec-ink-soft " : "text-hec-ink ") +
        (className ?? "")
      }
    >
      <span className="relative grid h-5 w-5 shrink-0 place-items-center" aria-hidden="true">
        {/* the live mic level: opacity and size follow the voice ("full"); opacity only, in steps ("calm"); still ("off") */}
        <span
          className={`absolute inset-0 rounded-full ${DOT[pill.tone]}`}
          style={
            !live
              ? { opacity: muted ? 0.35 : 0.6 }
              : motion === "off"
                ? { opacity: 0.8 }
                : motion === "calm"
                  ? { opacity: level > 0.15 ? 0.9 : 0.5 }
                  : { opacity: 0.25 + level * 0.75, transform: `scale(${1 + level * 0.6})` }
          }
        />
        <Icon className="relative h-3.5 w-3.5" />
      </span>
      <span className={(alwaysLabel ? "inline" : "hidden md:inline") + " max-w-[14rem] truncate"} aria-hidden="true">
        {pill.label}
      </span>
    </button>
  );
}

export function VoiceStatusPill({ className }: { className?: string }) {
  const { allowed, registerPill } = useVoiceAward();
  // Registered whatever it shows, so the floating pill never doubles it.
  useEffect(() => (allowed ? registerPill() : undefined), [allowed, registerPill]);
  if (!allowed) return null;
  return <VoicePillButton className={className} />;
}
