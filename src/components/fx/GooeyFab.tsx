/**
 * GooeyFab — fluid spring morph/expansion on `+` floating action buttons when
 * revealing quick-action menus, smoothly rotating `+` 45° into `×`.
 *
 * Uses an isolated SVG alpha-contrast gooey filter during the spring expansion
 * in "full" mode, falling back to crisp opacity/scale in "calm" and instant
 * state switches in "off" / reduced motion.
 */
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { ease, motionDur, snappy, useMotionLevel } from "./motion";

export interface GooeyFabAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

export interface GooeyFabProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  actions?: GooeyFabAction[];
  openLabel?: string;
  closeLabel?: string;
  /** Optional custom closed icon alongside or instead of `+` (rotates + morphs into `×`). */
  closedIcon?: React.ReactNode;
  className?: string;
  buttonClassName?: string;
}

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export const GooeyFab = React.forwardRef<HTMLButtonElement, GooeyFabProps>(
  (
    {
      open,
      onOpenChange,
      actions,
      openLabel = "Open quick actions",
      closeLabel = "Close quick actions",
      closedIcon,
      className,
      buttonClassName,
    },
    ref,
  ) => {
    const level = useMotionLevel();
    const filterId = `hec-gooey-${React.useId().replace(/:/g, "")}`;
    const [filtering, setFiltering] = React.useState(false);

    React.useEffect(() => {
      if (level !== "full" || !actions?.length) {
        setFiltering(false);
        return;
      }
      setFiltering(true);
      const t = window.setTimeout(() => setFiltering(false), 320);
      return () => window.clearTimeout(t);
    }, [open, level, actions?.length]);

    const toggle = () => {
      haptics.tap();
      onOpenChange(!open);
    };

    const still = level === "off";
    const calm = level === "calm";

    return (
      <div
        className={cn("compositing-group relative inline-flex flex-col items-end", className)}
        style={filtering && actions?.length ? { filter: `url(#${filterId})` } : undefined}
      >
        {level === "full" && actions && actions.length > 0 ? (
          <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0 overflow-hidden">
            <defs>
              <filter id={filterId}>
                <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
                <feColorMatrix
                  in="blur"
                  mode="matrix"
                  values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                  result="goo"
                />
                <feComposite in="SourceGraphic" in2="goo" operator="atop" />
              </filter>
            </defs>
          </svg>
        ) : null}

        <AnimatePresence>
          {open && actions && actions.length > 0 ? (
            <motion.ul
              role="menu"
              initial={still ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={still ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: motionDur.hover } }}
              className="mb-2.5 flex flex-col items-end gap-2"
            >
              {actions.map((action, idx) => {
                const offset = (actions.length - idx) * 14;
                return (
                  <motion.li
                    key={action.id}
                    role="none"
                    initial={still ? false : calm ? { opacity: 0 } : { opacity: 0, y: offset, scale: 0.78 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      still
                        ? { opacity: 0, transition: { duration: 0 } }
                        : calm
                          ? { opacity: 0 }
                          : { opacity: 0, y: offset * 0.7, scale: 0.8 }
                    }
                    transition={
                      still
                        ? { duration: 0 }
                        : calm
                          ? { duration: motionDur.menu, ease }
                          : { ...snappy, delay: (actions.length - 1 - idx) * 0.025 }
                    }
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        haptics.tap();
                        action.onSelect();
                        onOpenChange(false);
                      }}
                      className={cn(
                        "inline-flex min-h-hec-target items-center gap-2 whitespace-nowrap rounded-full border border-hec-line bg-hec-raised px-4 py-2 text-hec-small font-medium text-hec-ink shadow-hec-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                        FOCUS,
                      )}
                    >
                      {action.icon ? <span aria-hidden="true" className="shrink-0 text-hec-brass">{action.icon}</span> : null}
                      <span>{action.label}</span>
                    </button>
                  </motion.li>
                );
              })}
            </motion.ul>
          ) : null}
        </AnimatePresence>

        <button
          ref={ref}
          type="button"
          onClick={toggle}
          aria-label={open ? closeLabel : openLabel}
          aria-expanded={open}
          className={cn(
            "inline-flex h-12 w-12 items-center justify-center rounded-full border border-hec-line bg-hec-action text-hec-on-action shadow-hec-action transition-colors duration-hec-hover ease-hec hover:bg-hec-action/92 motion-safe:active:scale-[0.92]",
            FOCUS,
            buttonClassName,
          )}
        >
          {closedIcon && !open ? (
            <motion.span
              key="custom-closed"
              initial={still ? false : { scale: 0.72, opacity: 0, rotate: -45 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={still ? { duration: 0 } : snappy}
              className="inline-flex items-center justify-center"
            >
              {closedIcon}
            </motion.span>
          ) : (
            <motion.span
              animate={{ rotate: open ? 45 : 0, scale: open ? 1.04 : 1 }}
              transition={still ? { duration: 0 } : snappy}
              className="inline-flex items-center justify-center"
            >
              <Plus className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
            </motion.span>
          )}
        </button>
      </div>
    );
  },
);
GooeyFab.displayName = "GooeyFab";
