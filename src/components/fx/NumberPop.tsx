/**
 * NumberPop — spring-animated tabular digit roll/pop-in when counters, totals,
 * badges, or non-money metrics update.
 *
 * Respects the repository's money invariant: currency strings never animate.
 * Under reduced motion / Motion Off, renders the updated tabular value at once.
 */
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { looksLikeMoney } from "./DataReveal";
import { ease, motionDur, snappy, useMotionLevel } from "./motion";

export interface NumberPopProps extends React.HTMLAttributes<HTMLSpanElement> {
  value: number | string;
  format?: (value: number | string) => string;
}

export function NumberPop({ value, format, className, ...rest }: NumberPopProps) {
  const level = useMotionLevel();
  const text = format ? format(value) : typeof value === "number" ? value.toLocaleString("en-US") : String(value);
  const numeric = typeof value === "number" ? value : Number(value);
  const prevRef = React.useRef<number>(Number.isFinite(numeric) ? numeric : 0);
  const direction = Number.isFinite(numeric) && numeric < prevRef.current ? -1 : 1;

  React.useEffect(() => {
    if (Number.isFinite(numeric)) prevRef.current = numeric;
  }, [numeric]);

  if (looksLikeMoney(text)) {
    if (import.meta.env.DEV) {
      console.warn("NumberPop received a money-formatted string; money values must render statically.");
    }
    return (
      <span className={cn("tabular-nums whitespace-nowrap", className)} {...rest}>
        {text}
      </span>
    );
  }

  if (level === "off") {
    return (
      <span className={cn("tabular-nums whitespace-nowrap", className)} {...rest}>
        {text}
      </span>
    );
  }

  const calm = level === "calm";

  return (
    <span
      className={cn("compositing-group relative -my-0.5 inline-flex items-center overflow-hidden py-0.5 tabular-nums whitespace-nowrap", className)}
      {...rest}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          initial={calm ? { opacity: 0 } : { opacity: 0, y: direction * 8, scale: 0.88 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={calm ? { opacity: 0 } : { opacity: 0, y: direction * -8, scale: 0.92 }}
          transition={calm ? { duration: motionDur.menu, ease } : snappy}
          className="inline-block"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
