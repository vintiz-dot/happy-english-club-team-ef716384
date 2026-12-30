/**
 * TextReveal — crisp staggered masked word or line entrance on hero headers
 * and primary view transitions.
 *
 * Strictly budgeted under 320ms total (delay of last unit + unit duration <= 0.32s).
 * Never sets pointer-events: none; renders immediately under reduced motion / Off.
 */
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, useMotionLevel } from "./motion";

const BUDGET_S = 0.32;
const UNIT_S = 0.22;

export interface TextRevealProps {
  /** Plain text (split into masked words) or an array of lines/nodes. */
  text?: string;
  lines?: React.ReactNode[];
  as?: "span" | "p" | "h1" | "h2";
  className?: string;
}

export function TextReveal({ text, lines, as = "span", className }: TextRevealProps) {
  const level = useMotionLevel();
  const units: React.ReactNode[] = React.useMemo(() => {
    if (lines && lines.length > 0) return lines;
    if (typeof text === "string" && text.trim()) return text.trim().split(/\s+/);
    return [];
  }, [text, lines]);

  const Tag = as;

  if (!units.length) return null;

  if (level === "off") {
    return (
      <Tag className={className}>
        {lines ? units.map((u, i) => <span key={i} className="block">{u}</span>) : text}
      </Tag>
    );
  }

  const calm = level === "calm";
  const maxDelay = Math.max(0, BUDGET_S - UNIT_S);
  const step = units.length > 1 ? Math.min(0.028, maxDelay / (units.length - 1)) : 0;
  const wordMode = !lines;

  return (
    <Tag className={cn(wordMode ? "inline" : "block", className)}>
      {units.map((unit, i) => (
        <React.Fragment key={i}>
          <span className={cn("overflow-hidden align-bottom", wordMode ? "inline-block" : "block")}>
            <motion.span
              initial={calm ? { opacity: 0 } : { opacity: 0, y: "85%" }}
              animate={{ opacity: 1, y: "0%" }}
              transition={{ duration: UNIT_S, delay: calm ? 0 : i * step, ease }}
              className="inline-block will-change-transform"
            >
              {unit}
            </motion.span>
          </span>
          {wordMode && i < units.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </Tag>
  );
}
