/**
 * Game feel for the speaking games (11 Dec 2026): the little moments that make a right answer feel like a win.
 *
 *   ScorePop     "+120" rising from the score after a right answer, with the run's multiplier
 *   Cheer        a short banner for a run milestone, a new best, a golden chest or seconds won back
 *   SoundButton  the stage's speaker button (the app's own sound setting, so the choice is remembered)
 *
 * Motion follows the motion level: with calm or off nothing moves or scales, the same words simply appear and
 * leave. Colours are the design system's tokens only. A pop and a cheer are drawn over the game and never take a
 * press, so they can never stand in for an answer.
 */
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, useMotionLevel } from "@/components/fx/motion";
import { FOCUS } from "@/components/student/nova/ivory";
import { soundManager } from "@/lib/soundManager";
import { en } from "./text";

/** A score gained: `id` changes with every new pop, so the same number twice still pops twice. */
export interface Pop { id: number; text: string; sub?: string }

export function ScorePop({ pop }: { pop: Pop | null }) {
  const still = useMotionLevel() !== "full";
  return (
    <div className="pointer-events-none absolute inset-x-0 top-24 z-20 flex justify-center" aria-hidden="true">
      <AnimatePresence>
        {pop && (
          <motion.div
            key={pop.id}
            initial={still ? { opacity: 1 } : { opacity: 0, y: 24, scale: 0.6 }}
            animate={still ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={still ? { opacity: 0 } : { opacity: 0, y: -40, scale: 1.1 }}
            transition={still ? { duration: 0.12 } : reward}
            className="flex flex-col items-center"
          >
            <span className="font-display text-5xl font-semibold tabular-nums text-hec-brass drop-shadow sm:text-6xl">{pop.text}</span>
            {pop.sub && <span className="mt-1 rounded-full bg-hec-brass-fill px-3 py-0.5 text-hec-small font-semibold tabular-nums text-hec-on-brass">{pop.sub}</span>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export interface CheerLine { id: number; content: ReactNode; tone?: "brass" | "leaf" }

/** A banner across the top of the stage that leaves by itself after `ms`. */
export function Cheer({ cheer, onDone, ms = 1400 }: { cheer: CheerLine | null; onDone: () => void; ms?: number }) {
  const still = useMotionLevel() !== "full";
  useEffect(() => {
    if (!cheer) return;
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [cheer, onDone, ms]);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center px-4" role="status" aria-live="polite">
      <AnimatePresence>
        {cheer && (
          <motion.p
            key={cheer.id}
            initial={still ? { opacity: 1 } : { opacity: 0, y: -16, scale: 0.7, rotate: -3 }}
            animate={still ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, rotate: 0 }}
            exit={still ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.9 }}
            transition={still ? { duration: 0.12 } : reward}
            className={cn(
              "rounded-full px-6 py-2.5 text-center font-display text-hec-h2 font-semibold shadow-hec-2",
              cheer.tone === "leaf" ? "bg-hec-leaf text-hec-paper" : "bg-hec-brass-fill text-hec-on-brass",
            )}
          >
            {cheer.content}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The stage's speaker button: the app's own sound setting, so a child's (or a teacher's) choice is kept. */
export function SoundButton() {
  const on = useSyncExternalStore(soundManager.subscribe, () => soundManager.isEnabled(), () => false);
  const label = en(on ? "sound.on" : "sound.off");
  return (
    <button
      type="button" onClick={() => soundManager.toggle()} aria-pressed={on} aria-label={label} title={label}
      className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hec-line-strong bg-hec-raised text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken motion-safe:active:scale-95", FOCUS)}
      data-speak-sound
    >
      {on ? <Volume2 className="h-5 w-5" aria-hidden="true" /> : <VolumeX className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}
