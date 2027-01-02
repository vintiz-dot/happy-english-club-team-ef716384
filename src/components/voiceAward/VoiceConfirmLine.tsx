/**
 * Corner confirmation line for saved voice / Pinky point awards.
 *
 * Sits at the bottom-right corner where Pinky's card lives (clear of the Classroom Tools
 * edge tab), stays 4 seconds, offers an Undo button for that specific award, never steals
 * focus, and never covers the middle of the screen.
 */
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Undo2 } from "lucide-react";
import { ease, motionDur, useMotionLevel } from "@/components/fx/motion";
import { undoButtonWords, type ConfirmLineItem } from "@/lib/voiceAward/confirmLine";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export function VoiceConfirmLine({
  items,
  cardOpen,
  onUndo,
  onFocusChange,
}: {
  items: ConfirmLineItem[];
  cardOpen: boolean;
  onUndo: (id: string) => void;
  onFocusChange?: (id: string, focused: boolean) => void;
}) {
  const motionLevel = useMotionLevel();
  if (typeof document === "undefined" || items.length === 0) return null;

  const full = motionLevel === "full";
  const off = motionLevel === "off";
  const vi = items[items.length - 1]?.lang === "vi";

  return createPortal(
    <div
      role="region"
      aria-label={vi ? "Xác nhận điểm" : "Point confirmations"}
      data-voice-confirm-region
      className={
        "pointer-events-none fixed right-14 z-[10003] flex max-w-[min(calc(100vw-4.5rem),28rem)] flex-col items-end gap-2 " +
        (cardOpen ? "bottom-52 sm:bottom-48" : "bottom-4 md:bottom-6")
      }
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            data-voice-confirm-line={item.id}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={(e) => e.stopPropagation()}
            onFocus={() => onFocusChange?.(item.id, true)}
            onBlur={() => onFocusChange?.(item.id, false)}
            style={{ pointerEvents: "auto" }}
            initial={off ? false : full ? { opacity: 0, y: 8 } : { opacity: 0 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              off
                ? { opacity: 0, transition: { duration: 0 } }
                : full
                  ? { opacity: 0, y: 6, transition: { duration: motionDur.menu, ease } }
                  : { opacity: 0, transition: { duration: motionDur.menu, ease } }
            }
            transition={off ? { duration: 0 } : { duration: motionDur.tab, ease }}
            className="flex w-fit max-w-full items-center gap-2.5 rounded-hec-lg border border-hec-line-strong bg-hec-raised px-3.5 py-2 text-hec-small text-hec-ink shadow-hec-3"
          >
            <span
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-hec-leaf text-hec-on-action"
              aria-hidden
            >
              <Check className="h-3.5 w-3.5" />
            </span>
            <span
              data-voice-confirm-text
              className="min-w-0 flex-1 whitespace-normal break-words text-hec-small font-semibold leading-snug text-hec-ink"
            >
              {item.text}
            </span>
            <button
              type="button"
              data-voice-confirm-undo
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onUndo(item.id)}
              className={`inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-hec-md border border-hec-line-strong bg-hec-surface px-2.5 text-hec-caption font-semibold text-hec-ink transition-colors duration-hec-hover hover:bg-hec-sunken ${FOCUS}`}
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden />
              {undoButtonWords(item.lang)}
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
