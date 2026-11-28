/**
 * The quiet abstract mark on the sign-in brand panel: a few ruled lines and arcs, like the margin of an
 * exercise book, in hairline ink with one brass arc. Decorative (aria-hidden).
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
      viewBox="0 0 240 160"
      fill="none"
      className={cn("block h-auto w-full max-w-[15rem]", className)}
      initial={play ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={play ? { duration: 0.6, ease } : { duration: 0 }}
    >
      {/* ruled lines */}
      <g className="stroke-hec-line" strokeWidth="1" strokeLinecap="round">
        <line x1="8" y1="40" x2="232" y2="40" />
        <line x1="8" y1="80" x2="232" y2="80" />
        <line x1="8" y1="120" x2="232" y2="120" />
      </g>
      {/* the margin */}
      <line x1="56" y1="12" x2="56" y2="148" className="stroke-hec-line-strong" strokeWidth="1" strokeLinecap="round" />
      {/* two ink arcs and one brass arc, like a page turning */}
      <g strokeWidth="1.25" strokeLinecap="round">
        <path d="M56 148 C 104 132, 150 96, 176 24" className="stroke-hec-line-strong" />
        <path d="M56 148 C 116 140, 176 110, 212 52" className="stroke-hec-line" />
        <path d="M56 148 C 92 120, 120 76, 132 16" className="stroke-hec-brass" strokeWidth="1.5" />
      </g>
      <circle cx="132" cy="16" r="2.5" className="fill-hec-brass" />
    </motion.svg>
  );
}
