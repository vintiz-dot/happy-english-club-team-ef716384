/**
 * The school's mascot, Pip, on the sign-in brand panel. Decorative: the school's name sits above it, so the
 * picture has no alt text (an empty alt keeps a screen reader from announcing a file name).
 *
 * It replaces the drawn exercise-book mark (owner, 30 Nov 2026). The picture is the same file the rest of the app
 * uses for Pip (public/mascot/pip.svg), so there is one mascot, drawn one way.
 *
 * It fades in ONCE when the page mounts (opacity only, within 600 ms) and then stays still: nothing loops.
 * Motion level "off" (or the device's reduced-motion request) shows it at once. No storage is written.
 */
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, useMotionLevel } from "@/components/fx/motion";

export function AuthMark({ className }: { className?: string }) {
  const level = useMotionLevel();
  const play = level !== "off";
  return (
    <motion.img
      src="/mascot/pip.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      width={176}
      height={176}
      className={cn("block h-auto w-full max-w-[11rem]", className)}
      initial={play ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={play ? { duration: 0.6, ease } : { duration: 0 }}
    />
  );
}
