/**
 * The board's clock: Remotion's frame number, turned into "milliseconds
 * since this entrance began", and a way for a board to say "keep the
 * Player running for this long".
 *
 * The Player does not run all the time. A board on a projector sits still
 * for most of a lesson, and redrawing a 1920x1080 board thirty times a
 * second to show nothing changing would cost a school laptop its fan and
 * battery. So the Player plays only while something is moving: the
 * entrance, a category switch, a child's points ticking up. Each of those
 * asks `hold(ms)`; BoardPlayer plays until the latest hold runs out, then
 * pauses on that frame. The idle loops (twinkles, bulbs) are CSS and keep
 * going while it is paused.
 */
import { createContext, useContext, useEffect, useRef, type CSSProperties } from "react";
import { useCurrentFrame, useVideoConfig, type SpringConfig } from "remotion";
import { sampleKeyframes, sampleSpring, type KeyframeTable } from "./keyframes";

export interface ClockApi {
  /** Keep playing for at least this many milliseconds from now. */
  hold: (ms: number) => void;
  /** False: draw every move at its end and never play. */
  motion: boolean;
}

export const ClockContext = createContext<ClockApi>({ hold: () => {}, motion: false });

export function useClock(): ClockApi {
  return useContext(ClockContext);
}

/** Milliseconds a value of Infinity stands for: "long finished". */
export const DONE = Number.POSITIVE_INFINITY;

/**
 * Milliseconds since the run named by `runKey` began. A new key starts a
 * new run at the current frame and holds the Player for `holdMs`. With
 * motion off it is always DONE, so every move is drawn at its end.
 */
export function useRunTime(runKey: unknown, holdMs: number): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { hold, motion } = useClock();
  const start = useRef<{ key: unknown; frame: number } | null>(null);
  if (!start.current || start.current.key !== runKey) start.current = { key: runKey, frame };
  useEffect(() => {
    if (motion) hold(holdMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);
  if (!motion) return DONE;
  return ((frame - start.current.frame) * 1000) / fps;
}

/**
 * A board's `anim(name, dur, delay)`, frame-driven: returns the style for
 * one entrance move at `elapsed`. Moves named in `springs` land on a
 * spring; the rest follow their keyframes. Before its delay a move holds
 * its first frame (CSS fill-mode both); after, its last.
 */
export function makeAnimator(
  tables: Record<string, KeyframeTable>,
  elapsed: number,
  fps: number,
  springs: Record<string, Partial<SpringConfig>> = {},
) {
  return (name: string, dur: number, delay: number, easing = "ease-out"): CSSProperties | undefined => {
    if (elapsed === DONE) return undefined;
    const table = tables[name];
    if (!table) return undefined;
    const local = elapsed - delay;
    const cfg = springs[name];
    if (cfg) return sampleSpring(table, Math.max(0, local), dur, fps, cfg);
    return sampleKeyframes(table, local / dur, easing);
  };
}

/* ----------------------------------------------------------- live numbers */

/** How long a live change takes to count up, and how long its "+N" shows. */
export const LIVE_COUNT_MS = 900;
export const LIVE_BADGE_MS = 2200;

/**
 * A score on the board. During the entrance it counts up from zero in its
 * window; afterwards, when the server sends a new number mid-lesson (a
 * teacher awards points, a voice award lands), it counts from the old
 * number to the new one and reports the change so the board can show
 * "+5" beside it. With motion off it is always the true number.
 */
export function useLiveNumber(
  /** Whose number this is. A different child in the same place is not a change. */
  id: string | undefined,
  value: number,
  entrance: { elapsed: number; w0: number; w1: number; dur: number } | null,
): { shown: number; delta: number; badge: number } {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { hold, motion } = useClock();
  const last = useRef<{ id: string | undefined; value: number; from: number; at: number; delta: number } | null>(null);

  if (last.current === null || last.current.id !== id) last.current = { id, value, from: value, at: -1e9, delta: 0 };
  if (last.current.value !== value) {
    const prev = last.current;
    // Count from wherever the number is on screen right now, so a second
    // award during the first one's count carries on instead of jumping.
    const sinceMs = ((frame - prev.at) * 1000) / fps;
    const onScreen = sinceMs < LIVE_COUNT_MS ? prev.from + (prev.value - prev.from) * easeOut(sinceMs / LIVE_COUNT_MS) : prev.value;
    last.current = { id, value, from: Math.round(onScreen), at: frame, delta: value - prev.value + (sinceMs < LIVE_BADGE_MS ? prev.delta : 0) };
  }
  const changedAt = last.current.at;
  useEffect(() => {
    if (motion && changedAt > 0) hold(LIVE_BADGE_MS + 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changedAt]);

  if (!motion) return { shown: value, delta: 0, badge: 0 };

  const since = ((frame - last.current.at) * 1000) / fps;
  if (since >= 0 && since < LIVE_BADGE_MS) {
    const x = Math.min(1, since / LIVE_COUNT_MS);
    const shown = Math.round(last.current.from + (value - last.current.from) * easeOut(x));
    // The badge rises in, holds, and fades over its last third.
    const p = since / LIVE_BADGE_MS;
    const badge = p < 0.12 ? p / 0.12 : p > 0.66 ? (1 - p) / 0.34 : 1;
    return { shown, delta: last.current.delta, badge };
  }

  if (entrance && entrance.elapsed !== DONE) {
    const t = Math.min(1, Math.max(0, entrance.elapsed / entrance.dur));
    const x = Math.min(1, Math.max(0, (t - entrance.w0) / (entrance.w1 - entrance.w0)));
    return { shown: Math.round(value * (1 - Math.pow(1 - x, 3))), delta: 0, badge: 0 };
  }
  return { shown: value, delta: 0, badge: 0 };
}

function easeOut(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return 1 - Math.pow(1 - c, 3);
}

/**
 * The "+5" that rises beside a score when it changes live. Styled by the
 * board (its font, its ink); this only places and fades it.
 */
export function LiveBadge({
  delta,
  badge,
  style,
}: {
  delta: number;
  badge: number;
  style?: CSSProperties;
}) {
  if (!delta || badge <= 0) return null;
  return (
    <span
      aria-hidden
      style={{
        position: "absolute",
        pointerEvents: "none",
        whiteSpace: "nowrap",
        opacity: badge,
        transform: `translateY(${(1 - badge) * 18}px) scale(${0.85 + 0.15 * badge})`,
        ...style,
      }}
    >
      {delta > 0 ? `+${delta}` : `${delta}`}
    </span>
  );
}

/**
 * Milliseconds since `key` last changed while the board was up: a new
 * child arriving on a podium step mid-lesson. DONE when it has not changed
 * since the board mounted, so the first entrance is left to the board's own
 * timeline. Holds the Player for `holdMs` after a change.
 */
export function useSinceChange(key: unknown, holdMs: number): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { hold, motion } = useClock();
  const seen = useRef<{ key: unknown; at: number | null }>({ key, at: null });
  if (seen.current.key !== key) seen.current = { key, at: frame };
  const at = seen.current.at;
  useEffect(() => {
    if (motion && at !== null) hold(holdMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  if (!motion || at === null) return DONE;
  return ((frame - at) * 1000) / fps;
}
