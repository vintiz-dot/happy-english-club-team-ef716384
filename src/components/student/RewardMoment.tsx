/**
 * The shell of a student reward moment (docs/EXPERIENCE_DESIGN_BRIEF.md G2 to G5, I3): a grade the teacher marked,
 * a level reached. The words go in as children; the form follows the child's band:
 *   early   Pip (celebrating), large, on the reward spring, in under 1.2 s
 *   young   Pip (excited) and up to 24 small paper pieces in brass and leaf that fall once and settle, under 1.2 s
 *   junior  a card on the reward spring, under 1 s, no falling pieces
 *   teen    a Seal and the words in serif, no mascot, no emoji
 * Closes by a tap on the scrim around the card, Escape or the Close button (C3 STU, R6 N8: a tap on the card itself
 * no longer closes it); focus goes to Close, stays inside the card while it is up, and comes back. Calm = a fade only,
 * off = a still card. At full motion, where the device supports it, one tiny vibration (10 ms) as it appears.
 * Callers ask src/lib/momentGate.ts first: one moment per visit.
 *
 * C2 STU (R5 M2, m17): a key pressed BEFORE the moment was on screen is not for it (the Escape that closed a sheet
 * must not also dismiss a moment that came up behind it), and a key held down does not repeat into it. An optional
 * `action` is the moment's continuation ("See it" for a grade), a quiet button above Close.
 *
 * C7 STU (R10-STUDENT X1, 2 Dec 2026): the moment is drawn ABOVE the shell's floating controls. It was an inline
 * `fixed z-50` layer, and the assistant's bubble (also z-50, rendered later in the page) sat undimmed on the young
 * grade moment's only button, "Close / Đóng", live above the scrim of a modal. It is now portalled to <body> at
 * z-[110], like the hand-in moment (HandInMoment.tsx); <body> carries the band's attributes (BandScope), so the young
 * scale still applies. While it is up it marks <body> (`data-hec-moment`, src/lib/momentOnBody.ts) and the assistant
 * steps out until it closes. Focus, keys, the scrim and the card are unchanged.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Seal } from "@/components/fx/Seal";
import { PipImage, type PipPose } from "@/components/fx/PipImage";
import { Bi } from "@/components/student/band/Bi";
import { useAgeBand } from "@/hooks/useAgeBand";
import { dur, ease, reward, useMotionLevel } from "@/components/fx/motion";
import { BUTTON, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import { cn } from "@/lib/utils";
import { hidePagePip } from "@/lib/momentGate";
import { markMomentOnBody } from "@/lib/momentOnBody";

// Paper pieces: fixed positions and colours (no randomness: the same every time), brass and leaf only.
const PIECES = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 37) % 100) - 4,
  rest: 6 + ((i * 53) % 44),
  turn: ((i * 71) % 90) - 45,
  delay: (i % 8) * 0.035,
  tone: i % 3 === 0 ? "bg-hec-leaf" : "bg-hec-brass",
}));

/** Was this event made before `since` (performance.now() at the moment's arrival)? Old browsers stamp epoch ms. */
function madeBefore(e: Event, since: { perf: number; epoch: number }): boolean {
  const t = e.timeStamp;
  if (!Number.isFinite(t) || t <= 0) return false;
  return t > 1e12 ? t < since.epoch : t < since.perf;
}

export function RewardMoment({
  label,
  onClose,
  children,
  action,
}: {
  /** spoken for a screen reader, and the Seal's words for the teen band */
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** the moment's continuation, a quiet button above Close (it closes the moment itself) */
  action?: { label: ReactNode; onClick: () => void };
}) {
  const { band } = useAgeBand();
  const level = useMotionLevel();
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const full = level === "full";
  const still = level === "off";
  // the latest close handler, so the focus and key effect below runs once per showing (not on every parent render)
  const close = useRef(onClose);
  close.current = onClose;

  // focus: to Close while it is up, kept inside the card (C3 STU, R6 N8: it is a modal dialog, so Tab never walks
  // into the page behind the scrim), and back to where it was
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const since = { perf: typeof performance !== "undefined" ? performance.now() : 0, epoch: Date.now() };
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        const buttons = Array.from(cardRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]") ?? []);
        if (buttons.length === 0) return;
        e.preventDefault();
        const at = buttons.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (at <= 0 ? buttons.length - 1 : at - 1) : at === -1 || at === buttons.length - 1 ? 0 : at + 1;
        buttons[next].focus({ preventScroll: true });
        return;
      }
      if (e.key !== "Escape" || e.repeat || madeBefore(e, since)) return;
      close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (before && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  // X1: <body> says a moment is open while this one is up (the assistant's bubble steps out); taken away on close and
  // on unmount. A layout effect, so the mark is there on the frame the moment is first painted.
  useLayoutEffect(() => markMomentOnBody(), []);

  // this moment draws its own Pip in the early and young bands: the page's Pip steps out while it is up
  useEffect(() => {
    if (band === "early" || band === "young") return hidePagePip();
    return undefined;
  }, [band]);

  // one tiny haptic tick where the device has one (never for staff: this is a student moment)
  useEffect(() => {
    if (level !== "full") return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(10);
    } catch {
      /* no vibration: nothing to do */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // one entrance per band; calm is a fade, off is none
  const cardMotion = still
    ? { initial: false as const, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0 } }
    : !full
      ? { initial: { opacity: 0 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: dur.reveal, ease } }
      : band === "teen"
        ? { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: dur.reveal, ease } }
        : { initial: { opacity: 0, y: 16, scale: 0.94 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: reward };

  const pip: PipPose | null = band === "early" ? "celebrating" : band === "young" ? "excited" : null;
  const pipSize = band === "early" ? 168 : 112;

  // X1: drawn on <body> (not inside the page, whose floating controls come later in it), above every overlay
  if (typeof document === "undefined") return null;
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[110] flex cursor-pointer items-center justify-center p-4"
      onClick={onClose}
      initial={still ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: still ? 0 : dur.reveal, ease }}
    >
      <div className="absolute inset-0 bg-hec-scrim/60" />
      {/* C3 STU (R6 N8): a tap on the card (the grade, the teacher's words) does not close it; only the scrim around
          it and its buttons do */}
      <motion.div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full max-w-sm cursor-default rounded-hec-lg border border-hec-line bg-hec-raised p-6 text-center shadow-hec-3 sm:p-8"
        {...cardMotion}
      >
        {band === "young" && full && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-2 h-24">
            {PIECES.map((p, i) => (
              <motion.span
                key={i}
                className={cn("absolute block h-3 w-1.5 rounded-[1px]", p.tone)}
                style={{ left: `${p.x}%` }}
                initial={{ y: -130, opacity: 0, rotate: p.turn * 3 }}
                animate={{ y: p.rest, opacity: 1, rotate: p.turn }}
                transition={{ duration: 0.8, delay: p.delay, ease }}
              />
            ))}
          </div>
        )}

        {pip && (
          <PipImage pose={pip} size={pipSize} cheer className="mx-auto mb-3 block" />
        )}
        {band === "teen" && <Seal show label={label} className="mx-auto mb-3" size={44} />}

        {children}

        {action && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              action.onClick();
            }}
            className={cn(BUTTON_SECONDARY, "mt-5 w-full")}
          >
            {action.label}
          </button>
        )}

        <button
          ref={closeRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className={cn(BUTTON, action ? "mt-3" : "mt-5", "w-full bg-hec-action text-hec-on-action hover:bg-hec-action/90", FOCUS)}
        >
          <Bi k="grade.close" />
        </button>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
