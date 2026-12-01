/**
 * Pip, the school's mascot, alive: ONE component for every place a pose file of public/mascot/ is drawn.
 *
 * The picture is still the finished pose file in an <img> (never redrawn or recoloured). The life is on a
 * wrapper, transform and opacity only, and it obeys the motion system (docs/project-aurelia/MOTION_SYSTEM.md):
 *
 *   full   he pops in once (the reward spring), then breathes: a slow squash and stretch from his feet with the
 *          faintest sway, every few seconds a little hop and, when `cheer`, two happy hops on arrival (0.45 s
 *          each, 0.9 s in all: they end inside the shortest moment that shows him, the 1.2 s hand-in card; three of
 *          0.5 s were cut in the air as the card left, R6/R7 N11).
 *          The breathing is a loop, so it asks for a loop slot (on screen, tab visible, at most two loops on a
 *          page); without a slot he stands still. Tapping or clicking him makes him hop (he is not a button:
 *          nothing is announced and nothing is focusable).
 *   calm   he fades in once and stays still.
 *   off    he is simply there (and so is anyone whose device asks for reduced motion).
 *
 * Decorative: empty alt text. Width and height are always set, so nothing shifts while the file loads.
 * A page that already has a Pip (MascotCompanion on the student home) uses this for the OTHER places only.
 */
import { useEffect, useRef } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, reward, useLoopSlot, useMotionLevel } from "./motion";

export type PipPose = "hello" | "happy" | "encouraging" | "excited" | "celebrating" | "loving" | "badge";

const FILE: Record<PipPose, string> = {
  hello: "/mascot/pip.svg",
  happy: "/mascot/pip-happy.svg",
  encouraging: "/mascot/pip-encouraging.svg",
  excited: "/mascot/pip-excited.svg",
  celebrating: "/mascot/pip-celebrating.svg",
  loving: "/mascot/pip-loving.svg",
  badge: "/mascot/pip-badge.svg",
};

export interface PipImageProps {
  pose?: PipPose;
  /** px, both sides */
  size: number;
  /** Two happy hops when he arrives (a reward moment), on top of the breathing. */
  cheer?: boolean;
  /** Stand still after arriving (no breathing loop): for a place where a loop would compete with the content. */
  still?: boolean;
  className?: string;
}

// A breath: squash and stretch from the feet, a hair of sway, a hair of rise. One cycle, 4.2 s.
const BREATH = {
  scaleY: [1, 1.03, 1, 1, 1],
  scaleX: [1, 0.985, 1, 1, 1],
  rotate: [0, 0, 0.8, -0.8, 0],
  y: [0, -2, 0, 0, 0],
};
// Now and then he hops once, on top of the breathing.
const HOP_EVERY_MS = 9000;
// A reward moment's cheer: two hops of 0.45 s (R6/R7 N11: three of 0.5 s outlasted the 1.2 s hand-in card).
const CHEER_HOPS = 2;
const CHEER_HOP_S = 0.45;

export function PipImage({ pose = "hello", size, cheer = false, still = false, className }: PipImageProps) {
  const level = useMotionLevel();
  const full = level === "full";
  const frame = useRef<HTMLDivElement>(null);
  const loop = useLoopSlot(frame);
  const hop = useAnimationControls();

  const doHop = (height = 14) => {
    if (!full) return;
    void hop.start({ y: [0, -height, 0], scaleY: [1, 1.04, 0.97, 1], transition: { duration: 0.55, ease } });
  };

  // Arrival: two hops for a reward moment, 0.9 s in all, so the last one lands before the 1.2 s hand-in card leaves.
  useEffect(() => {
    if (!full || !cheer) return;
    let cancelled = false;
    (async () => {
      for (let i = 0; i < CHEER_HOPS && !cancelled; i++) {
        await hop.start({ y: [0, -18, 0], scaleY: [1, 1.05, 0.96, 1], transition: { duration: CHEER_HOP_S, ease } });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [full, cheer, hop]);

  // An occasional hop while he breathes: only while the loop slot is his.
  useEffect(() => {
    if (!full || still || !loop) return;
    const id = window.setInterval(() => doHop(10), HOP_EVERY_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, still, loop, hop]);

  const arrive =
    level === "off"
      ? { initial: false as const, animate: { opacity: 1, scale: 1, y: 0 }, transition: { duration: 0 } }
      : level === "calm"
        ? { initial: { opacity: 0 }, animate: { opacity: 1, scale: 1, y: 0 }, transition: { duration: 0.35, ease } }
        : { initial: { opacity: 0, scale: 0.85, y: 8 }, animate: { opacity: 1, scale: 1, y: 0 }, transition: reward };

  return (
    // outer: arrival; middle: the hops (tap, cheer, occasional); inner: the breath. Three layers so none of the
    // three animations overwrites another's transform.
    <motion.div
      ref={frame}
      {...arrive}
      className={cn("inline-block shrink-0 select-none", className)}
      style={{ width: size, height: size, transformOrigin: "50% 100%" }}
      onPointerDown={() => doHop(12)}
    >
      <motion.div animate={hop} style={{ transformOrigin: "50% 100%" }}>
        <motion.div
          animate={full && loop && !still ? BREATH : { scaleY: 1, scaleX: 1, rotate: 0, y: 0 }}
          transition={full && loop && !still ? { duration: 4.2, repeat: Infinity, ease: "easeInOut", times: [0, 0.3, 0.55, 0.8, 1] } : { duration: 0.2 }}
          style={{ transformOrigin: "50% 100%" }}
        >
          <img src={FILE[pose]} width={size} height={size} alt="" draggable={false} className="block select-none" />
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
