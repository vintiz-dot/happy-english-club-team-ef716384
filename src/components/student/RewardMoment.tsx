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
 *
 * C8 STU (R11-STUDENT Y1, 2 Dec 2026): the card never grows past the screen, and Close is always in view. The young
 * card was 737 px tall in an 844 px phone with a two-line comment, and the layer could not scroll, so a longer comment,
 * the early band's larger Pip, browser bars or 200 % text pushed "Close", the moment's only button, off the screen.
 * Now the layer is capped at the dynamic viewport (100dvh) and padded clear of the safe areas; the card is a column
 * capped at that height: its words (Pip, the grade, the teacher's comment) scroll inside it, and its buttons sit in a
 * foot that does not scroll. The foot's hairline shows only while the words above it scroll; the scrolling part is
 * then reachable by keyboard too. On a short screen (740 px or less) Pip is drawn at 88 px. A card shorter than the
 * screen is centred and looks as before.
 *
 * C9 STU (R12-STUDENT Z1, Z8, 2 Dec 2026): on the tallest common phone (375 x 844) the young and early words still
 * needed that inner scroll, with "Read all / Đọc hết" half under the foot and a 1.3:1 hairline as the only sign that
 * more words followed. Now:
 *   - Pip is drawn at 88 px whenever the words are crowded: the caller says so (`compact`: a folded comment), or the
 *     words were seen to scroll (measured, then kept for this showing, so the size never flips back and forth), or the
 *     screen is short. A small Pip stands in ONE row beside the caller's `hero` (the grade's medallion), which saves
 *     the 100 px his own row took; the hero is then not drawn again in its place (`MomentHero`).
 *   - While the words scroll and more of them lie below, a fade in the card's own surface colour sits over their foot
 *     (it goes once the end is reached), and the foot's hairline is the strong line (3:1), not the 1.3:1 one.
 *   - Z8: when the words scroll on a short screen, or the foot has grown past 30 % of the card (200 % text), "See it"
 *     moves to the end of the words, where it scrolls with them, and Close stays alone in the foot (decided once per
 *     showing, for the same reason). The scrolling words are a named region while they are in the focus ring.
 *
 * C10 STU (R13-STUDENT A2, 2 Dec 2026): the first frame is already the right one. What depended on a measurement
 * after the first paint now follows from what is known when the moment is created (momentLayout.ts): on a short
 * screen (740 px or less) or at 150 % text or more, "See it" starts at the end of the words with Close alone in the
 * foot, and the foot is drawn as an edge (the strong hairline) from the start; the caller's `compact` (the grade
 * moment: a folded comment, or any phone in the young and early bands) makes Pip small from the start. The measurement
 * is kept as a correction only, and is taken again one frame after the moment appears and once the page's fonts have
 * arrived (a late Vietnamese letter set changes the words' height), applied before that frame is painted (flushSync),
 * so a late change is not painted in the old state first.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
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
import { PHONE_SCREEN, SHORT_SCREEN, rewardMomentStart, textScaleOf, type MomentScreen } from "@/components/student/momentLayout";

// Paper pieces: fixed positions and colours (no randomness: the same every time), brass and leaf only.
const PIECES = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 37) % 100) - 4,
  rest: 6 + ((i * 53) % 44),
  turn: ((i * 71) % 90) - 45,
  delay: (i % 8) * 0.035,
  tone: i % 3 === 0 ? "bg-hec-leaf" : "bg-hec-brass",
}));

/** Pip's size on a short screen (else 168 px for the early band, 112 px for the young). Y1: a screen 740 px tall or
 * less (momentLayout's SHORT_SCREEN) draws him small, so the grade and the teacher's words keep their room. */
const PIP_SHORT = 88;

/** Z8: a foot taller than this share of the card (200 % text) sends "See it" into the words when they scroll. */
const FOOT_SHARE = 0.3;

/** Z1: Pip stands beside the hero (so the hero's own place in the words draws nothing). */
const PipBesideContext = createContext(false);

/**
 * Z1: the moment's hero (the grade's medallion) in its own place among the words. When RewardMoment draws Pip small
 * it puts the hero in Pip's row instead, and this draws nothing, so the hero is never shown twice.
 */
export function MomentHero({ children }: { children: ReactNode }) {
  const beside = useContext(PipBesideContext);
  return beside ? null : <>{children}</>;
}

/** Does the screen match this media query now? False where it cannot be asked (a server, a test without matchMedia). */
function screenMatches(query: string): boolean {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

/**
 * Does the screen match `query`? Known at the first render (C10 STU, R13 A2: the first frame decides from it), then
 * follows the window as it changes (a phone turned, browser bars in and out).
 */
export function useScreenQuery(query: string): boolean {
  const [on, setOn] = useState(() => screenMatches(query));
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    let found: MediaQueryList | null = null;
    try {
      found = window.matchMedia(query);
    } catch {
      found = null;
    }
    if (!found) return undefined;
    const list = found;
    const update = () => setOn(list.matches);
    update();
    list.addEventListener?.("change", update);
    return () => list.removeEventListener?.("change", update);
  }, [query]);
  return on;
}

/** The text scale now: the root's computed font size against 16 px (200 % text = 2); 1 when it cannot be read. */
export function readTextScale(): number {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return 1;
    return textScaleOf(window.getComputedStyle(document.documentElement).fontSize);
  } catch {
    return 1;
  }
}

/** C10 STU (R13 A2): what is known about the screen as a moment is created (the first frame is laid out from it). */
export function readMomentScreen(): MomentScreen {
  return { short: screenMatches(SHORT_SCREEN), phone: screenMatches(PHONE_SCREEN), textScale: readTextScale() };
}

/**
 * C10 STU (R13 A2): runs `measure` one frame after the moment appears and once the page's fonts are ready, until the
 * returned function is called. Either can change the words' height after the first paint (a late Vietnamese letter
 * set, the bars); `measure` is told to apply its answer before that frame is painted.
 */
export function remeasureAfterFirstPaint(measure: () => void): () => void {
  let gone = false;
  let frame = 0;
  const run = () => {
    if (!gone) measure();
  };
  try {
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") frame = window.requestAnimationFrame(run);
  } catch {
    frame = 0;
  }
  try {
    const ready: Promise<unknown> | undefined =
      typeof document !== "undefined" ? (document as { fonts?: { ready?: Promise<unknown> } }).fonts?.ready : undefined;
    ready?.then(run, () => undefined);
  } catch {
    /* no font loading API: the frame above and the observer are enough */
  }
  return () => {
    gone = true;
    try {
      if (frame && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(frame);
    } catch {
      /* nothing to cancel */
    }
  };
}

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
  compact = false,
  hero,
}: {
  /** spoken for a screen reader, and the Seal's words for the teen band */
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** the moment's continuation, a quiet button above Close (it closes the moment itself) */
  action?: { label: ReactNode; onClick: () => void };
  /** Z1: the words are crowded (a folded comment): Pip is drawn small (88 px) whatever the screen's height */
  compact?: boolean;
  /**
   * Z1: what a small Pip stands beside, in one row at the top of the words (the grade's medallion). The caller also
   * puts it in its own place, wrapped in `MomentHero`, which draws it only while Pip is large (or there is no Pip).
   */
  hero?: ReactNode;
}) {
  const { band } = useAgeBand();
  const level = useMotionLevel();
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  /** Y1: the card's words, which scroll inside it when they are taller than the screen allows */
  const bodyRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  /** Z1: more words lie below what is in view (the fade over their foot says so) */
  const [more, setMore] = useState(false);
  /** Z1: the words were seen to scroll during this showing: Pip stays small from then on (no flipping back) */
  const [crowded, setCrowded] = useState(false);
  /**
   * A2 (C10): the first frame's layout, from what is known as the moment is created (a short screen, 150 % text or
   * more): "See it" in the words and the foot an edge from the start. Kept for the showing.
   */
  const [start] = useState(() => rewardMomentStart(readMomentScreen()));
  /** Z8: a measurement later found the foot too tall while the words scroll: "See it" joins the words (kept) */
  const [seeMeasured, setSeeMeasured] = useState(false);
  /** Z8: "See it" sits at the end of the words, and Close alone in the foot (decided once per showing) */
  const seeInWords = start.seeInWords || seeMeasured;
  const short = useScreenQuery(SHORT_SCREEN);
  const shortRef = useRef(short);
  shortRef.current = short;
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
        // (Y1: the words' scrolling part is in the ring while it scrolls, so a keyboard can read to the end)
        const buttons = Array.from(
          cardRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [data-moment-words][tabindex="0"]') ?? [],
        );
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

  /** the measure below, kept so a change it caused (a smaller Pip, "See it" moved) is measured on the same frame */
  const recheck = useRef<() => void>(() => undefined);

  // Y1: do the words scroll? (then the foot shows its hairline and the words take a place in the focus ring). Measured
  // on the frame it first paints and again whenever the card or the words change size ("Read all", a turned phone).
  // Z1: and is more of them below what is in view (the fade); the first time they scroll, Pip is drawn small for the
  // rest of this showing. Z8: and, on a short screen or with a foot past 30 % of the card, "See it" joins the words.
  // A2 (C10): the measurement is a correction of the first frame's layout (above), not its source. It runs before the
  // first paint, on every size change, one frame after the moment appears and when the fonts arrive; the last two
  // apply their answer at once (flushSync), so a late font is never painted in the old layout first.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return undefined;
    const check = () => {
      const over = body.scrollHeight > body.clientHeight + 1;
      setScrolls(over);
      setMore(over && body.scrollTop + body.clientHeight < body.scrollHeight - 2);
      if (!over) return;
      setCrowded(true);
      const foot = footRef.current;
      const card = cardRef.current;
      const footTall = !!foot && !!card && card.offsetHeight > 0 && foot.offsetHeight > card.offsetHeight * FOOT_SHARE;
      if (shortRef.current || footTall) setSeeMeasured(true);
    };
    recheck.current = check;
    check();
    const stopLater = remeasureAfterFirstPaint(() => {
      try {
        flushSync(check);
      } catch {
        check();
      }
    });
    if (typeof ResizeObserver === "undefined") return stopLater;
    const watch = new ResizeObserver(() => check());
    watch.observe(body);
    if (wordsRef.current) watch.observe(wordsRef.current);
    return () => {
      stopLater();
      watch.disconnect();
    };
  }, []);

  /** Z1: the fade over the words' foot goes once the child has scrolled to their end, and comes back above it */
  const onWordsScroll = () => {
    const body = bodyRef.current;
    if (!body) return;
    setMore(body.scrollHeight > body.clientHeight + 1 && body.scrollTop + body.clientHeight < body.scrollHeight - 2);
  };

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

  // Z1: small whenever the words are crowded (the caller's fold, seen to scroll, or a short screen). A2 (C10): the
  // grade moment's `compact` is decided at its first render (a folded comment, or a phone in the young and early bands)
  const small = short || compact || crowded;
  /** A2 (C10): the foot is an edge (the strong hairline) while the words scroll, and on a short screen or at 150 % text
   *  from the first frame (momentLayout `rewardMomentStart`), whatever a measurement says yet */
  const edge = scrolls || short || start.edge;

  // Z1: a smaller Pip or "See it" moved changes what scrolls: measured again before that frame is painted (the
  // observer's own call would come a frame later, after a paint with the old hairline and fade)
  useLayoutEffect(() => {
    recheck.current();
  }, [small, seeInWords]);

  // one entrance per band; calm is a fade, off is none
  const cardMotion = still
    ? { initial: false as const, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0 } }
    : !full
      ? { initial: { opacity: 0 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: dur.reveal, ease } }
      : band === "teen"
        ? { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: dur.reveal, ease } }
        : { initial: { opacity: 0, y: 16, scale: 0.94 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: reward };

  const pip: PipPose | null = band === "early" ? "celebrating" : band === "young" ? "excited" : null;
  const pipSize = small ? PIP_SHORT : band === "early" ? 168 : 112;
  /** Z1: a small Pip stands beside the hero, in one row (the hero's own place then draws nothing) */
  const beside = !!pip && small && hero !== undefined && hero !== null;
  /** "See it" (the moment's continuation): in the foot above Close, or (Z8) at the end of the words */
  const seeButton = action ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        action.onClick();
      }}
      className={cn(BUTTON_SECONDARY, "w-full", seeInWords && "mt-4")}
    >
      {action.label}
    </button>
  ) : null;

  // X1: drawn on <body> (not inside the page, whose floating controls come later in it), above every overlay
  if (typeof document === "undefined") return null;
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      // Y1: the screen as it is now (100dvh: the browser's bars taken off), clear of the notch and the home bar. A
      // column, so the card is centred by its auto margins: if it ever were taller than this, its top stays reachable
      // by scrolling the layer (centring by alignment would cut it off above the screen).
      className="fixed inset-0 z-[110] flex max-h-[100dvh] cursor-pointer flex-col overflow-y-auto overscroll-contain px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
      data-hec-moment-layer=""
      onClick={onClose}
      initial={still ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: still ? 0 : dur.reveal, ease }}
    >
      <div className="fixed inset-0 bg-hec-scrim/60" />
      {/* C3 STU (R6 N8): a tap on the card (the grade, the teacher's words) does not close it; only the scrim around
          it and its buttons do. Y1: a column no taller than the layer: the words scroll, the foot with Close does not */}
      <motion.div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 m-auto flex max-h-full w-full max-w-sm shrink-0 cursor-default flex-col rounded-hec-lg border border-hec-line bg-hec-raised text-center shadow-hec-3"
        data-hec-moment-card=""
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

        {/* Y1: the words. They scroll inside the card when the screen is too short for them (the foot stays put). Z1: a
            frame around them holds the fade that says more words follow */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={bodyRef}
            data-moment-words=""
            tabIndex={scrolls ? 0 : undefined}
            role={scrolls ? "region" : undefined}
            aria-label={scrolls ? label : undefined}
            onScroll={onWordsScroll}
            className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-2 pt-6 sm:px-8 sm:pt-8", scrolls && FOCUS)}
          >
            <div ref={wordsRef}>
              <PipBesideContext.Provider value={beside}>
                {/* Z1: when small, Pip stands beside the grade in one row (his own row above the words cost 100 px);
                    one place for him either way, so he is not drawn anew (and does not pop in again) when it changes.
                    The row wraps when the two do not fit side by side (200 % text: the medallion is 192 px), so the
                    words never scroll sideways */}
                {pip ? (
                  <div data-moment-pip-row={beside ? "" : undefined} className={cn("mb-3 flex flex-wrap items-center justify-center", beside && "gap-4")}>
                    <PipImage pose={pip} size={pipSize} cheer className="block shrink-0" />
                    {beside && <div className="shrink-0">{hero}</div>}
                  </div>
                ) : null}
                {band === "teen" && <Seal show label={label} className="mx-auto mb-3" size={44} />}

                {children}
              </PipBesideContext.Provider>
              {/* Z8: on a short screen (or at 200 % text) "See it" scrolls with the words, at their end */}
              {seeInWords && seeButton}
            </div>
          </div>
          {/* Z1: more words below: a fade in the card's own colour over the words' foot (never over the buttons) */}
          {more && (
            <div
              aria-hidden
              data-moment-fade=""
              className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-hec-raised"
            />
          )}
        </div>

        {/* Y1: the foot never scrolls, so Close (and "See it") are always on the screen; its hairline shows while the
            words above it scroll (the border is always 1 px, only its colour changes, so nothing moves). Z1: the strong
            line (3:1), so it reads as an edge. A2 (C10): on a short screen, or at 150 % text or more, it is an edge from
            the first frame (not a state a measurement turns on) */}
        <div
          ref={footRef}
          data-moment-foot=""
          data-moment-edge={edge ? "" : undefined}
          className={cn(
            "shrink-0 border-t px-6 pb-6 pt-3 sm:px-8 sm:pb-8",
            edge ? "border-hec-line-strong" : "border-transparent",
          )}
        >
          {!seeInWords && seeButton}

          <button
            ref={closeRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className={cn(BUTTON, action && !seeInWords && "mt-3", "w-full bg-hec-action text-hec-on-action hover:bg-hec-action/90", FOCUS)}
          >
            <Bi k="grade.close" viClassName="text-hec-on-action/80" />
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
