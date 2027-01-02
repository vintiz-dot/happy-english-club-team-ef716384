/**
 * The floating card of the voice points assistant (owner, 27 Nov 2026;
 * motion aligned to Project Aurelia / Ivory rules).
 *
 * Bottom-right corner, big enough to read from the back of a classroom or off a
 * projector: what was heard, "Ruby +30 Writing", and either a ring counting
 * down the 3-second cancel window (a sure command) or the reason it is unsure
 * and a Confirm button (an unsure one). It is a portal and never takes focus:
 * the teacher keeps typing or clicking where they were.
 *
 * It must take taps while a modal is open (owner, 9 Dec 2026: "the card does not respond
 * when clicked"). The Voice points card lives in the Classroom tools sheet, and any open
 * Radix dialog or sheet sets `pointer-events: none` on <body>, which this portal inherits.
 * So the card sets `pointer-events: auto` itself, and stops the pointer-down from reaching
 * the document, where the open sheet would take it as a tap outside and close.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Check, Mic, X } from "lucide-react";
import { ease, motionDur, useMotionLevel } from "@/components/fx/motion";
import { useVoiceAward } from "@/contexts/VoiceAwardContext";
import { PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { usePinkyPrefs } from "@/lib/pinky/prefs";
import { cardTitle, signed, skillLabel } from "@/lib/voiceAward/flow";

// Ivory tokens (the card keeps its layout, timings and wording). The sign and the word say plus or minus; colour only helps.
const LEAF = "hsl(var(--hec-leaf))";
const DANGER = "hsl(var(--hec-danger))";
const BRASS = "hsl(var(--hec-brass))";
const TRACK = "hsl(var(--hec-line))";
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

const R = 26;
const CIRC = 2 * Math.PI * R;

function useSecondsLeft(startedAt: number, ms: number, active: boolean): number {
  const [left, setLeft] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    if (!active) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((startedAt + ms - Date.now()) / 1000)));
    tick();
    const t = window.setInterval(tick, 200);
    return () => window.clearInterval(t);
  }, [startedAt, ms, active]);
  return left;
}

export function VoiceAwardCard() {
  const { card, confirm, cancel } = useVoiceAward();
  const prefs = usePinkyPrefs();
  const motionLevel = useMotionLevel();
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const counting = card?.mode === "counting";
  const left = useSecondsLeft(card?.startedAt ?? 0, card?.cancelMs ?? 0, !!card && counting);
  if (!card || typeof document === "undefined") return null;
  const a = card.award;
  const saved = card.mode === "saved";
  const notSaved = !!card.notSaved;
  const plus = a.points > 0;
  const accent = plus ? LEAF : DANGER;
  const accentClass = plus ? "text-hec-leaf" : "text-hec-danger";
  const full = motionLevel === "full";
  const off = motionLevel === "off";

  return createPortal(
    <div className="pointer-events-none fixed bottom-4 right-14 z-[10002] w-[min(calc(100vw-4.5rem),32rem)] md:bottom-6 md:right-14">
      <motion.div
        key={`${card.startedAt}-${card.mode}`}
        role="alertdialog"
        aria-live="assertive"
        aria-label={cardTitle(a)}
        // Never steal focus: clicking the card keeps the page's selection and typing.
        onMouseDown={(e) => e.preventDefault()}
        // A tap here is not a tap outside the open sheet or dialog (it would close it).
        onPointerDown={(e) => e.stopPropagation()}
        data-voice-card={card.mode}
        style={{ pointerEvents: "auto", borderColor: notSaved ? DANGER : saved ? LEAF : counting ? accent : BRASS }}
        initial={off ? false : full ? { opacity: 0, y: 8 } : { opacity: 0 }}
        animate={{ opacity: 1, y: 0 }}
        transition={off ? { duration: 0 } : { duration: motionDur.tab, ease }}
        className="flex flex-wrap items-center gap-3 rounded-hec-lg border-2 bg-hec-raised px-4 py-4 text-hec-ink shadow-hec-3 sm:flex-nowrap sm:gap-5 sm:px-6 sm:py-5"
      >
        <div className="relative grid h-16 w-16 shrink-0 place-items-center" aria-hidden>
          {saved ? (
            <span className="grid h-16 w-16 place-items-center rounded-full bg-hec-leaf text-hec-on-action">
              <Check className="h-8 w-8" />
            </span>
          ) : counting ? (
            <>
              <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
                <circle cx="32" cy="32" r={R} fill="none" stroke={TRACK} strokeWidth="6" />
                <circle
                  key={card.startedAt}
                  cx="32"
                  cy="32"
                  r={R}
                  fill="none"
                  stroke={accent}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={CIRC}
                  strokeDashoffset={0}
                  style={{
                    animation: off ? "none" : `voice-award-ring ${card.cancelMs}ms linear forwards`,
                  }}
                />
              </svg>
              <span className="text-2xl font-bold tabular-nums">{left}</span>
            </>
          ) : (
            <span className="grid h-16 w-16 place-items-center rounded-full bg-hec-brass-fill text-hec-on-brass">
              <Mic className="h-7 w-7" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="whitespace-normal break-words text-hec-small text-hec-ink-soft">
            {a.heard ? (
              <>
                {copy.assistantName}: &ldquo;{a.heard}&rdquo;
              </>
            ) : (
              `${copy.assistantName} heard a command`
            )}
          </p>
          <p className="whitespace-normal break-words text-3xl font-bold leading-snug sm:text-4xl">
            {a.studentName} <span className={accentClass + " tabular-nums"}>{signed(a.points)}</span>{" "}
            <span className="text-2xl font-semibold text-hec-ink-soft">{skillLabel(a.skill)}</span>
          </p>
          {notSaved ? (
            <p className="mt-1 text-hec-small font-semibold text-hec-danger" role="alert">
              {prefs.lang === "vi" ? "Chưa lưu được" : "Not saved"}
            </p>
          ) : saved ? (
            <p className="mt-1 text-hec-small font-semibold text-hec-leaf">{copy.savedUndoHint}</p>
          ) : counting ? (
            <p className="mt-1 text-hec-small text-hec-ink-soft">{copy.countingCancelHint(left)}</p>
          ) : (
            <p className="mt-1 text-hec-small font-medium text-hec-ink">
              {a.reason ?? "I am not sure I heard that right."}
              {/* The "not quite you" reason already says how to confirm: say it once. */}
              {a.reason && /confirm/i.test(a.reason) ? null : <> {copy.waitingConfirmHint}</>}
            </p>
          )}
        </div>

        {!saved && (
          <div className="flex shrink-0 flex-row gap-2">
            <button
              type="button"
              onClick={cancel}
              className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-hec-md border border-hec-line-strong bg-hec-raised px-3.5 text-base font-semibold text-hec-ink transition-colors duration-hec-hover hover:bg-hec-sunken sm:px-5 ${FOCUS}`}
            >
              <X className="h-5 w-5" aria-hidden /> Cancel
            </button>
            <button
              type="button"
              onClick={confirm}
              className={
                "inline-flex min-h-12 items-center justify-center gap-1.5 rounded-hec-md px-3.5 text-base font-bold transition-colors duration-hec-hover sm:px-5 " +
                (counting
                  ? "border border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken "
                  : "bg-hec-action text-hec-on-action hover:bg-hec-action/90 ") +
                FOCUS
              }
            >
              <Check className="h-5 w-5" aria-hidden /> {counting ? "Save now" : "Confirm"}
            </button>
          </div>
        )}

        <style>{`
          @keyframes voice-award-ring { from { stroke-dashoffset: 0; } to { stroke-dashoffset: ${CIRC}; } }
          @media (prefers-reduced-motion: reduce) { [aria-label][role="alertdialog"] svg circle:last-child { animation: none !important; } }
          html[data-hec-motion="off"] [aria-label][role="alertdialog"] svg circle:last-child { animation: none !important; }
        `}</style>
      </motion.div>
    </div>,
    document.body,
  );
}
