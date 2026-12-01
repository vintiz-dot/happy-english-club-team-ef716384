/**
 * The moment after homework has been handed in (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5, Phase 7 round 1). Shown
 * only AFTER the submit succeeded (the caller sets `show` in the mutation's onSuccess), never on a failed submit and
 * never for the thank-you reaction. It replaces the old generic "Submitted" card and toast.
 *   early, young  Pip with "Sent to your teacher!", the Vietnamese beneath, up to 1.2 s
 *   junior        an InkCheck and "Sent to your teacher."
 *   teen          the Seal, "Handed in"
 * After its time it calls onComplete (the dialog then shows the saved result, or closes and refetches as before).
 *
 * C2 STU (R5 M1, 30 Nov 2026): it is SEEN above the homework sheet in every band. The sheet and the dialog that hold
 * the form are portalled to <body> at z-[100]; this layer was at z-[70] (and the teen's Seal at z-[80]), so three
 * bands never saw it and the teen saw a Seal dimmed by the scrim. The card is now drawn at z-[110], above every
 * overlay, and the Seal's host is at the same height (fx/showSeal.tsx). It never blocks input (Aurelia contract
 * s.3): the layer takes no pointer events and no focus (the Send button is already gone, so a second tap cannot
 * send twice), and it is hidden from a screen reader, which hears the same words from a status line drawn INSIDE
 * the sheet (a modal sheet may keep a reader out of anything outside it). Full = the reward spring; calm = a fade
 * only; off (or the device asking for less motion) = the finished card at once, for the same time, with the same words.
 * C3 STU (R6 N7): the teen's "Handed in" is said by that same inner line, and the Seal's own live region is hidden
 * from a screen reader for this call, so it is said once and from inside the sheet.
 * C7 STU (R10-STUDENT X1): while it is up it marks <body> as the reward moments do (src/lib/momentOnBody.ts), so the
 * assistant's bubble steps out for it too; the mark goes when it ends or unmounts. Nothing else changes.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { InkCheck } from "@/components/fx/InkCheck";
import { PipImage } from "@/components/fx/PipImage";
import { showSeal } from "@/components/fx/showSeal";
import { Bi } from "@/components/student/band/Bi";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useCopy } from "@/lib/copy/useCopy";
import { dur, ease, reward, useMotionLevel } from "@/components/fx/motion";
import { markMomentOnBody } from "@/lib/momentOnBody";

const SHOW_MS = { early: 1200, young: 1200, junior: 1000, teen: 900 } as const;

export function HandInMoment({ show, onComplete }: { show: boolean; onComplete?: () => void }) {
  const { band } = useAgeBand();
  const { en, vi, beneath } = useCopy();
  const level = useMotionLevel();
  const done = useRef(onComplete);
  done.current = onComplete;

  // X1: a moment is open (every band: Pip's card, the junior tick, the teen's Seal), so the assistant steps out
  useLayoutEffect(() => (show ? markMomentOnBody() : undefined), [show]);

  useEffect(() => {
    if (!show) return;
    // the hand-in already plays its own sound (questComplete): the Seal stays quiet here
    if (band === "teen") {
      // C4 STU (R7 S1): the Seal's one line carries the Vietnamese too when this teen reads it beneath the English
      // (a video hand-in now plays this same moment, so it is the one Seal of every hand-in)
      showSeal(beneath ? `${en("handin.teen")} · ${vi("handin.teen")}` : en("handin.teen"), { sound: false });
      // C3 STU (R6 N7): the teen's words are said by the status line inside the sheet (below), like every band's, so
      // the Seal's own live region (appended to <body>, outside the modal sheet) is hidden from a screen reader here:
      // it is never said twice, and never only from where a modal may keep a reader out. showSeal appends its host
      // synchronously as the last [data-hec-seal]; an option on showSeal would be cleaner (lead's file).
      const hosts = document.querySelectorAll<HTMLElement>("[data-hec-seal]");
      hosts[hosts.length - 1]?.setAttribute("aria-hidden", "true");
    }
    // one tiny haptic tick where the device has one, at full motion (a student moment)
    try {
      if (level === "full" && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(10);
    } catch {
      /* no vibration */
    }
    const t = window.setTimeout(() => done.current?.(), SHOW_MS[band]);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, band]);

  const key = band === "early" || band === "young" ? "handin.sentExcl" : "handin.sent";
  const still = level === "off";
  const full = level === "full";
  const card = band !== "teen";

  // The words for a screen reader, inside the sheet (this element is rendered where the form is). Always present, so
  // the region exists before its words arrive; empty when nothing is up. The teen's too (C3 STU, R6 N7): "Handed in".
  const spoken = (
    <span role="status" className="sr-only">
      {show ? en(card ? key : "handin.teen") : ""}
    </span>
  );

  if (typeof document === "undefined") return spoken;
  return (
    <>
      {spoken}
      {/* drawn on the page itself (not inside the dialog, whose transform would move a fixed layer), above it */}
      {createPortal(
        <AnimatePresence>
          {show && card && (
            <motion.div
              aria-hidden="true"
              data-hec-moment="hand-in"
              className="pointer-events-none fixed inset-0 z-[110] flex items-center justify-center p-4"
              initial={still ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={still ? undefined : { opacity: 0 }}
              transition={{ duration: still ? 0 : dur.reveal, ease }}
            >
              <motion.div
                className="flex w-full max-w-xs flex-col items-center gap-3 rounded-hec-lg border border-hec-line bg-hec-raised px-6 py-6 text-center shadow-hec-3"
                initial={still || !full ? false : { y: 12, scale: 0.96 }}
                animate={{ y: 0, scale: 1 }}
                transition={full ? reward : { duration: 0 }}
              >
                {band === "junior" ? (
                  <InkCheck size={44} className="text-hec-leaf" />
                ) : (
                  <PipImage pose="happy" size={band === "early" ? 128 : 96} cheer />
                )}
                <p className="font-display text-hec-h2 font-medium text-hec-ink">
                  <Bi k={key} />
                </p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
