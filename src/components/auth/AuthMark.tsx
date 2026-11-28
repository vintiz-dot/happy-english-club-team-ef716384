/**
 * The quiet drawn mark on the sign-in brand panel: three ruled lines of an exercise book with one line of
 * handwriting in brass resting on the middle rule, ending where the pen lifts. Decorative (aria-hidden).
 *
 * Round 2: the first mark (a vertical margin with rising curves and a dot at the top) read as a growth chart,
 * which says "metrics" on a school's front door. This one has no axis and nothing rising.
 *
 * It fades in ONCE when the page mounts (opacity only, within 600 ms) and then stays still: nothing loops.
 * Motion level "off" (or the device's reduced-motion request) draws it at once. No storage is written,
 * so the front door adds nothing to localStorage.
 */
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, useMotionLevel } from "@/components/fx/motion";

export function AuthMark({ className }: { className?: string }) {
  const level = useMotionLevel();
  const play = level !== "off";
  return (
    <motion.svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 240 96"
      fill="none"
      className={cn("block h-auto w-full max-w-[15rem]", className)}
      initial={play ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={play ? { duration: 0.6, ease } : { duration: 0 }}
    >
      {/* the ruled lines of the page */}
      <g className="stroke-hec-line-strong" strokeWidth="1" strokeLinecap="round">
        <line x1="0" y1="24" x2="240" y2="24" />
        <line x1="0" y1="56" x2="240" y2="56" />
        <line x1="0" y1="88" x2="240" y2="88" />
      </g>
      {/* one line of handwriting on the middle rule, then a long easy stroke and the pen lifting */}
      <path
        d="M8 56 c 4 0 6 -18 12 -18 s 8 18 12 18 s 8 -18 12 -18 s 8 18 12 18 s 8 -14 12 -14 s 8 14 12 14 C 104 56 140 54 188 46"
        className="stroke-hec-brass"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="200" cy="44" r="2" className="fill-hec-brass" />
    </motion.svg>
  );
}
