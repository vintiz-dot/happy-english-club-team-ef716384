/**
 * AchievementReveal - a genuine achievement, shown once (Aurelia contract s.5).
 *
 * A dialog (Radix, modal) with a medallion: a disc with a brass rim and the
 * caller's `icon`. The medallion scales in, ONE light sweep crosses it
 * (`motionDur.celebrate`), the name fades in in the display serif, then the
 * optional description and the optional `xp`, which counts from 0 with
 * CountTo (the one sanctioned count from zero; the xp must be a figure the
 * caller already holds from the server, never an estimate). Up to 14 small
 * brass particles burst once, only when `significant` and the motion level is
 * "full"; they are removed when done.
 *
 *   full  medallion on the reward spring, sweep, particles (if significant), name after it
 *   calm  everything fades in together: no overshoot, no sweep, no particles
 *   off   the finished card at once
 *
 * Closing: the visible Close button (44 px), Escape, or a tap outside the
 * card. Focus goes into the dialog while it is open and back to where it was
 * (the trigger) when it closes. `dismissAfter` (seconds, optional) closes it
 * by doing nothing; that calls `onClose` like any other close. The caller owns
 * `open` and asks src/lib/momentGate.ts first (one moment per visit).
 *
 * Lazy-load it: `const AchievementReveal = lazy(() => import("@/components/fx/AchievementReveal"))`.
 * It plays no sound; the caller decides that through soundManager.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import { CountTo } from "./DataReveal";
import { ConfettiBurst } from "./ConfettiBurst";
import { ease, easeDraw, motionDur, reward, useMotionLevel } from "./motion";

// ---------------------------------------------------------------- particles: fixed, no randomness

export const MAX_PARTICLES = 14;

/** Where particle `i` of `count` flies: an even ring of angles, two alternating distances (px). Pure. */
export function particleVector(i: number, count: number = MAX_PARTICLES): { x: number; y: number; delay: number } {
  const n = Math.max(1, Math.min(MAX_PARTICLES, count));
  const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
  const distance = i % 2 === 0 ? 92 : 70;
  return {
    x: Math.round(Math.cos(angle) * distance),
    y: Math.round(Math.sin(angle) * distance),
    delay: 0.12 + (i % 3) * 0.03,
  };
}

const PARTICLES = Array.from({ length: MAX_PARTICLES }, (_, i) => particleVector(i));

// ---------------------------------------------------------------- component

export interface AchievementRevealProps {
  open: boolean;
  onClose: () => void;
  /** the achievement's name, in the display serif; also the dialog's title */
  name: ReactNode;
  description?: ReactNode;
  /** the medallion's icon, e.g. <Trophy className="h-10 w-10" aria-hidden /> */
  icon: ReactNode;
  /** xp the server already awarded for it; counts from 0 */
  xp?: number;
  /** a genuinely big one (a level, a unit finished): particles at "full" */
  significant?: boolean;
  /** close by doing nothing, after this many seconds */
  dismissAfter?: number;
  closeLabel?: string;
  /** formats the xp; default "+120 XP" */
  formatXp?: (n: number) => string;
}

const MEDAL = 112;

export function AchievementReveal({
  open,
  onClose,
  name,
  description,
  icon,
  xp,
  significant = false,
  dismissAfter,
  closeLabel = "Close",
  formatXp,
}: AchievementRevealProps) {
  const level = useMotionLevel();
  const full = level === "full";
  const still = level === "off";
  const [particlesOn, setParticlesOn] = useState(false);

  // particles: once per opening, removed when done
  useEffect(() => {
    if (!open || !significant || !full) {
      setParticlesOn(false);
      return;
    }
    setParticlesOn(true);
    const t = window.setTimeout(() => setParticlesOn(false), (motionDur.celebrate + 0.25) * 1000);
    return () => window.clearTimeout(t);
  }, [open, significant, full]);

  // close by doing nothing (optional); the latest onClose is read through a ref so a re-render does not restart the wait
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open || !dismissAfter || dismissAfter <= 0) return;
    const t = window.setTimeout(() => closeRef.current(), dismissAfter * 1000);
    return () => window.clearTimeout(t);
  }, [open, dismissAfter]);

  const fade = (delay: number) =>
    still
      ? { initial: false as const, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } }
      : full
        ? { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: motionDur.overlay, ease } }
        : { initial: { opacity: 0 }, animate: { opacity: 1, y: 0 }, transition: { duration: motionDur.overlay, ease } };

  const medal = still
    ? { initial: false as const, animate: { opacity: 1, scale: 1 }, transition: { duration: 0 } }
    : full
      ? { initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, transition: { ...reward, opacity: { duration: motionDur.menu } } }
      : { initial: { opacity: 0 }, animate: { opacity: 1, scale: 1 }, transition: { duration: motionDur.overlay, ease } };

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <div data-hec-theme="ivory">
          <DialogPrimitive.Overlay asChild>
            <motion.div
              className="fixed inset-0 z-[100] bg-hec-scrim/60"
              initial={still ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: still ? 0 : motionDur.overlay, ease }}
            />
          </DialogPrimitive.Overlay>
          <DialogPrimitive.Content
            // with no description, say so explicitly (Radix otherwise warns about a missing one)
            {...(description == null ? { "aria-describedby": undefined } : {})}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 outline-none"
            onClick={(e) => {
              // a tap on the empty area around the card closes it
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <motion.div
              className="compositing-group relative w-full max-w-sm rounded-hec-lg border border-hec-line bg-hec-raised p-6 text-center text-hec-ink shadow-hec-3 sm:p-8"
              initial={still ? false : full ? { opacity: 0, y: 8 } : { opacity: 0 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: still ? 0 : motionDur.overlay, ease }}
            >
              {/* the medallion */}
              <div className="relative mx-auto" style={{ width: MEDAL, height: MEDAL }}>
                <ConfettiBurst active={open && significant} spread={96} />
                {particlesOn && (
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0">
                    {PARTICLES.map((p, i) => (
                      <motion.span
                        key={i}
                        className="absolute left-1/2 top-1/2 -ml-1 -mt-1 block h-2 w-2 rounded-full bg-hec-brass"
                        initial={{ x: 0, y: 0, opacity: 0, scale: 0.6 }}
                        animate={{ x: p.x, y: p.y, opacity: [0, 1, 0], scale: [0.6, 1, 0.8] }}
                        transition={{ delay: p.delay, duration: motionDur.celebrate - p.delay, ease }}
                      />
                    ))}
                  </span>
                )}
                <motion.div className="relative h-full w-full" {...medal}>
                  <svg width={MEDAL} height={MEDAL} viewBox="0 0 112 112" fill="none" aria-hidden="true" className="absolute inset-0">
                    <circle cx={56} cy={56} r={53} strokeWidth={3} className="fill-hec-surface stroke-hec-brass" />
                    <circle cx={56} cy={56} r={45} strokeWidth={1} className="stroke-hec-brass/40" />
                  </svg>
                  <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-hec-brass">
                    {icon}
                  </span>
                  {full && (
                    // ONE light sweep across the disc, clipped to it
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
                      <motion.span
                        className="absolute inset-y-0 left-0 block w-full"
                        style={{
                          background:
                            "linear-gradient(105deg, transparent 30%, hsl(var(--hec-raised) / 0.75) 50%, transparent 70%)",
                        }}
                        initial={{ x: "-110%" }}
                        animate={{ x: "110%" }}
                        transition={{ delay: 0.2, duration: motionDur.celebrate, ease: easeDraw }}
                      />
                    </span>
                  )}
                </motion.div>
              </div>

              <motion.div {...fade(0.32)}>
                <DialogPrimitive.Title className="mt-5 break-words font-display text-hec-h1 font-medium text-hec-ink">
                  {name}
                </DialogPrimitive.Title>
              </motion.div>
              {description != null && (
                <motion.div {...fade(0.4)}>
                  <DialogPrimitive.Description className="mt-2 break-words text-hec-small text-hec-ink-soft">
                    {description}
                  </DialogPrimitive.Description>
                </motion.div>
              )}
              {typeof xp === "number" && Number.isFinite(xp) && (
                <motion.p {...fade(0.46)} className="mt-3 text-hec-h3 font-medium text-hec-brass">
                  <CountTo value={xp} kind="points" from={0} format={formatXp ?? ((n) => `+${Math.round(n).toLocaleString()} XP`)} />
                </motion.p>
              )}

              <DialogPrimitive.Close className={cn(BUTTON_SECONDARY, "mt-6 w-full")}>{closeLabel}</DialogPrimitive.Close>
            </motion.div>
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export default AchievementReveal;
