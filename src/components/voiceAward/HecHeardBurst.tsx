/**
 * The "I heard HEC" animation (owner, 5 Dec 2026): plays on the teacher's own screen
 * the moment the listener matches the wake word, so the teacher knows at once that the
 * command is being heard, without looking for the pill.
 *
 * Top-centre, clear of the voice card (bottom-centre) and the pill (header or bottom-left).
 * It never takes a tap (pointer-events none) and is hidden from screen readers: the
 * provider's own live region already speaks. About 1.8 s, then it leaves by itself;
 * the card that follows the command takes over.
 *
 * Motion level (src/components/fx/motion.ts):
 *   full  Pip pops in excited, two brass rings ripple out, the letters H E C stamp in
 *         one after another on the reward spring, then "Listening..." fades in
 *   calm  the same card fades in and out: no rings, no overshoot
 *   off   the finished card, shown and taken away
 */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PipImage } from "@/components/fx/PipImage";
import { ease, reward, useMotionLevel } from "@/components/fx/motion";
import { PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { usePinkyPrefs } from "@/lib/pinky/prefs";
import { onWakeHeard } from "@/lib/voiceAward/wakeHeard";

export const HEC_BURST_MS = 1800;

export function HecHeardBurst() {
  const level = useMotionLevel();
  const prefs = usePinkyPrefs();
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const letters = Array.from(PINKY_CONFIG.assistantName.toUpperCase());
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
    <div className="pointer-events-none fixed left-1/2 top-[14%] z-[10003] -translate-x-1/2" aria-hidden data-testid="hec-heard-burst">
      <AnimatePresence>
        {tick > 0 && (
          <motion.div
            key={tick}
            className="relative flex items-center gap-4 rounded-full border-2 border-hec-brass bg-hec-raised py-2 pl-2 pr-6 text-hec-ink shadow-hec-3"
            initial={off ? false : full ? { opacity: 0, scale: 0.6, y: -12 } : { opacity: 0 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={off ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8, transition: { duration: 0.24, ease } }}
            transition={full ? reward : { duration: 0.24, ease }}
          >
            {full &&
              [0, 1].map((i) => (
                <motion.span
                  key={i}
                  className="absolute inset-0 rounded-full border-2 border-hec-brass"
                  initial={{ opacity: 0.6, scale: 1 }}
                  animate={{ opacity: 0, scale: 1.6 }}
                  transition={{ duration: 0.9, delay: 0.1 + i * 0.25, ease }}
                />
              ))}
            <PipImage pose="excited" size={64} cheer={full} still />
            <div className="flex flex-col items-start">
              <div className="flex gap-1.5">
                {letters.map((ch, i) => (
                  <motion.span
                    key={`${ch}-${i}`}
                    className="grid h-10 w-9 place-items-center rounded-hec-sm bg-hec-brass-fill font-display text-2xl font-bold text-hec-on-brass"
                    initial={full ? { opacity: 0, scale: 0.3, rotate: -12 } : false}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    transition={full ? { ...reward, delay: 0.1 + i * 0.07 } : { duration: 0 }}
                  >
                    {ch}
                  </motion.span>
                ))}
              </div>
              <motion.span
                className="mt-1 text-hec-small font-medium text-hec-ink-soft"
                initial={full ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={full ? { duration: 0.24, delay: 0.45, ease } : { duration: 0 }}
              >
                {copy.listeningStripWake}
              </motion.span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
