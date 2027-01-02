/**
 * The "Happy English Club" wake confirmation (rebuilt to Project Aurelia rules).
 *
 * Appears top-centre the moment the listener matches the configured wake phrase,
 * displaying "Happy English Club" with the official HEC mark and Pinky status
 * to foster brand identity without looking for the pill.
 *
 * Never steals taps (`pointer-events-none`) and stays hidden from screen readers
 * (`aria-hidden`): the provider's own live region already announces state changes.
 *
 * Motion level (src/components/fx/motion.ts, Teacher portal character: immediate):
 *   full  opacity + 8 px settle using `motionDur.tab` (200 ms) and `ease`
 *   calm  opacity only using `motionDur.tab` (200 ms) and `ease`
 *   off   instant (duration 0), no transform
 */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ease, motionDur, useMotionLevel } from "@/components/fx/motion";
import { BRAND_DISPLAY_NAME, PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { usePinkyPrefs } from "@/lib/pinky/prefs";
import { onWakeHeard } from "@/lib/voiceAward/wakeHeard";

export const HEC_BURST_MS = 1800;

export function HecHeardBurst() {
  const level = useMotionLevel();
  const prefs = usePinkyPrefs();
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const [tick, setTick] = useState(0);

  useEffect(() => onWakeHeard(() => setTick((t) => t + 1)), []);

  useEffect(() => {
    if (!tick) return;
    const t = window.setTimeout(() => setTick(0), HEC_BURST_MS);
    return () => window.clearTimeout(t);
  }, [tick]);

  const full = level === "full";
  const off = level === "off";

  return (
    <div
      className="pointer-events-none fixed left-1/2 top-[14%] z-[10003] -translate-x-1/2"
      aria-hidden
      data-testid="hec-heard-burst"
    >
      <AnimatePresence>
        {tick > 0 && (
          <motion.div
            key={tick}
            className="flex items-center gap-3.5 rounded-hec-lg border border-hec-brass bg-hec-raised px-5 py-3.5 text-hec-ink shadow-hec-3"
            initial={off ? false : full ? { opacity: 0, y: -8 } : { opacity: 0 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              off
                ? { opacity: 0, transition: { duration: 0 } }
                : full
                  ? { opacity: 0, y: -6, transition: { duration: motionDur.menu, ease } }
                  : { opacity: 0, transition: { duration: motionDur.menu, ease } }
            }
            transition={off ? { duration: 0 } : { duration: motionDur.tab, ease }}
          >
            <img
              src="/favicon.jpg"
              alt=""
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-hec-md border border-hec-line object-cover"
            />
            <div className="flex flex-col items-start">
              <span className="font-display text-hec-h2 font-medium leading-snug text-hec-ink">
                {BRAND_DISPLAY_NAME}
              </span>
              <span className="text-hec-small leading-snug text-hec-ink-soft">
                {copy.listeningStripWake}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
