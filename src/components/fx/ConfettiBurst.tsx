/**
 * ConfettiBurst — lightweight, GPU-friendly particle burst wired strictly to
 * genuine high-value milestone completions (achievements, deck completion,
 * major student rewards).
 *
 * Pure transform + opacity on 18 deterministic particles using the Aurelia
 * palette tokens; auto-unmounts once complete and renders nothing in "calm" /
 * "off" or reduced-motion modes.
 */
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, motionDur, useMotionLevel } from "./motion";

export interface ConfettiBurstProps {
  /** Fires one burst each time `active` transitions to true. */
  active: boolean;
  /** Radius in px (default 88). */
  spread?: number;
  className?: string;
}

const TONES = [
  "bg-hec-brass",
  "bg-hec-leaf",
  "bg-hec-chart-1",
  "bg-hec-chart-4",
  "bg-hec-brass-fill",
] as const;

const COUNT = 18;

function buildParticles(spread: number) {
  return Array.from({ length: COUNT }, (_, i) => {
    const angle = (i / COUNT) * Math.PI * 2 - Math.PI / 2 + (i % 2 === 0 ? 0.08 : -0.08);
    const dist = spread * (i % 3 === 0 ? 1.05 : i % 3 === 1 ? 0.82 : 0.66);
    return {
      x: Math.round(Math.cos(angle) * dist),
      y: Math.round(Math.sin(angle) * dist),
      rotate: (i % 2 === 0 ? 1 : -1) * (60 + (i * 23) % 120),
      delay: (i % 4) * 0.025,
      tone: TONES[i % TONES.length],
      pill: i % 2 === 0,
    };
  });
}

export function ConfettiBurst({ active, spread = 88, className }: ConfettiBurstProps) {
  const level = useMotionLevel();
  const [visible, setVisible] = React.useState(false);
  const particles = React.useMemo(() => buildParticles(spread), [spread]);

  React.useEffect(() => {
    if (!active || level !== "full") {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), (motionDur.celebrate + 0.2) * 1000);
    return () => window.clearTimeout(timer);
  }, [active, level]);

  if (!visible || level !== "full") return null;

  return (
    <span
      aria-hidden="true"
      className={cn("compositing-group pointer-events-none absolute inset-0 overflow-visible", className)}
    >
      {particles.map((p, i) => (
        <motion.span
          key={i}
          className={cn(
            "absolute left-1/2 top-1/2 -ml-1 -mt-1 block",
            p.pill ? "h-2.5 w-1.5 rounded-sm" : "h-2 w-2 rounded-full",
            p.tone,
          )}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.4, rotate: 0 }}
          animate={{
            x: p.x,
            y: p.y + 10,
            opacity: [0, 1, 1, 0],
            scale: [0.4, 1, 0.9, 0.5],
            rotate: p.rotate,
          }}
          transition={{
            delay: p.delay,
            duration: Math.max(0.35, motionDur.celebrate - p.delay),
            ease,
          }}
        />
      ))}
    </span>
  );
}
