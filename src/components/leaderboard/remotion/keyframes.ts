/**
 * The boards' entrance keyframes, played on Remotion's frame clock.
 *
 * The three display boards were drawn with CSS @keyframes, and every
 * entrance move (a step rising, a disc dropping, a crown popping) is
 * already written there with the timing the designer chose. Rather than
 * retype sixty keyframes as JavaScript, each board keeps its CSS text and
 * this file reads it once: `parseKeyframes` turns the text into stops, and
 * `sampleKeyframes` gives the style at any moment. The board then sets
 * that style from `useCurrentFrame()`, so the move is drawn by the frame
 * number instead of by the browser's animation engine. That is what makes
 * the timeline one thing: it can be paused, replayed from any point,
 * rendered to a video frame by frame, and run alongside live changes.
 *
 * Moves that land (a step rising, a disc dropping, a crown popping) do
 * not use their hand-drawn bounce stops. They run on Remotion's
 * `spring()` from their first stop to rest, so the overshoot is physics,
 * the same on every board, and settles instead of snapping. Everything
 * else (fades, slides, confetti) samples the stops exactly as drawn.
 *
 * Only what entrance keyframes use is understood: opacity, a transform
 * made of translate/translateX/translateY/rotate/scale/scaleX/scaleY, and
 * filter: blur(). Idle loops (spinning stars, blinking bulbs) stay CSS:
 * they run on the graphics card for free while the Player is paused.
 *
 * Imports only `remotion`, whose maths is pure, so a test can load it.
 */
import { Easing, spring, type SpringConfig } from "remotion";
import type { CSSProperties } from "react";

interface Xf {
  tx: number;
  ty: number;
  /** "px", or "%" of the element's own size (a sweep of light across a step). */
  unit?: "px" | "%";
  rot: number;
  sx: number;
  sy: number;
}

interface Stop {
  at: number;
  opacity?: number;
  xf?: Xf;
  blur?: number;
}

export type KeyframeTable = Stop[];

const IDENTITY: Xf = { tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 };

function num(s: string): number {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function parseTransform(v: string): Xf {
  const xf = { ...IDENTITY };
  if (v.trim() === "none") return xf;
  const re = /([a-zA-Z]+)\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(v))) {
    const args = m[2].split(",").map((a) => a.trim());
    if (m[1].startsWith("translate") && args.some((a) => a.endsWith("%"))) xf.unit = "%";
    switch (m[1]) {
      case "translate":
        xf.tx = num(args[0]);
        xf.ty = args[1] !== undefined ? num(args[1]) : 0;
        break;
      case "translateX":
        xf.tx = num(args[0]);
        break;
      case "translateY":
        xf.ty = num(args[0]);
        break;
      case "rotate":
        xf.rot = num(args[0]);
        break;
      case "scale":
        xf.sx = num(args[0]);
        xf.sy = args[1] !== undefined ? num(args[1]) : xf.sx;
        break;
      case "scaleX":
        xf.sx = num(args[0]);
        break;
      case "scaleY":
        xf.sy = num(args[0]);
        break;
      default:
        // skew, percentages and the like belong to idle loops, which stay CSS.
        break;
    }
  }
  return xf;
}

/** Every @keyframes block in a board's CSS text, by name. */
export function parseKeyframes(css: string): Record<string, KeyframeTable> {
  const out: Record<string, KeyframeTable> = {};
  const block = /@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g;
  let b: RegExpExecArray | null;
  while ((b = block.exec(css))) {
    const stops: Stop[] = [];
    const sel = /([^{}]+)\{([^{}]*)\}/g;
    let s: RegExpExecArray | null;
    while ((s = sel.exec(b[2]))) {
      const decl: Omit<Stop, "at"> = {};
      for (const part of s[2].split(";")) {
        const i = part.indexOf(":");
        if (i < 0) continue;
        const prop = part.slice(0, i).trim();
        const val = part.slice(i + 1).trim();
        if (prop === "opacity") decl.opacity = num(val);
        else if (prop === "transform") decl.xf = parseTransform(val);
        else if (prop === "filter") {
          const m = /blur\(([^)]*)\)/.exec(val);
          decl.blur = m ? num(m[1]) : 0;
        }
      }
      for (const raw of s[1].split(",")) {
        const t = raw.trim();
        const at = t === "from" ? 0 : t === "to" ? 1 : num(t) / 100;
        stops.push({ at, ...decl });
      }
    }
    stops.sort((x, y) => x.at - y.at);
    out[b[1]] = stops;
  }
  return out;
}

/* --------------------------------------------------------------- easing */

const EASE: Record<string, (t: number) => number> = {
  linear: (t) => t,
  ease: Easing.bezier(0.25, 0.1, 0.25, 1),
  "ease-in": Easing.bezier(0.42, 0, 1, 1),
  "ease-out": Easing.bezier(0, 0, 0.58, 1),
  "ease-in-out": Easing.bezier(0.42, 0, 0.58, 1),
};

export function easingOf(name: string): (t: number) => number {
  if (EASE[name]) return EASE[name];
  const m = /cubic-bezier\(([^)]*)\)/.exec(name);
  if (m) {
    const [a, b, c, d] = m[1].split(",").map(num);
    const fn = Easing.bezier(a, b, c, d);
    EASE[name] = fn;
    return fn;
  }
  return EASE.ease;
}

/* ------------------------------------------------------------- sampling */

type Key = "opacity" | "xf" | "blur";
const BASE: { opacity: number; xf: Xf; blur: number } = { opacity: 1, xf: IDENTITY, blur: 0 };

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpXf(a: Xf, b: Xf, t: number): Xf {
  return {
    unit: a.unit ?? b.unit,
    tx: lerp(a.tx, b.tx, t),
    ty: lerp(a.ty, b.ty, t),
    rot: lerp(a.rot, b.rot, t),
    sx: lerp(a.sx, b.sx, t),
    sy: lerp(a.sy, b.sy, t),
  };
}

/**
 * One property's value at progress p, as CSS does it: between the two
 * nearest stops that set the property, with the timing function applied
 * to that interval. A property no stop sets at 0% or 100% takes the
 * element's own value there.
 */
function track<K extends Key>(table: KeyframeTable, key: K, p: number, ease: (t: number) => number) {
  const pts = table.filter((s) => s[key] !== undefined) as Array<Stop & Record<K, NonNullable<Stop[K]>>>;
  if (pts.length === 0) return undefined;
  const list = [...pts];
  if (list[0].at > 0) list.unshift({ at: 0, [key]: BASE[key] } as never);
  if (list[list.length - 1].at < 1) list.push({ at: 1, [key]: BASE[key] } as never);
  let i = 0;
  while (i < list.length - 2 && p > list[i + 1].at) i += 1;
  const a = list[i];
  const b = list[i + 1];
  const span = b.at - a.at;
  const local = span <= 0 ? 1 : Math.min(1, Math.max(0, (p - a.at) / span));
  const t = ease(local);
  if (key === "xf") return lerpXf(a.xf as Xf, b.xf as Xf, t) as never;
  return lerp(a[key] as number, b[key] as number, t) as never;
}

function toStyle(opacity: number | undefined, xf: Xf | undefined, blur: number | undefined): CSSProperties {
  const style: CSSProperties = {};
  if (opacity !== undefined) style.opacity = Math.round(opacity * 1000) / 1000;
  if (xf) {
    const same = xf.tx === 0 && xf.ty === 0 && xf.rot === 0 && xf.sx === 1 && xf.sy === 1;
    style.transform = same
      ? "none"
      : `translate(${xf.tx.toFixed(2)}${xf.unit ?? "px"}, ${xf.ty.toFixed(2)}${xf.unit ?? "px"}) rotate(${xf.rot.toFixed(2)}deg) scale(${xf.sx.toFixed(4)}, ${xf.sy.toFixed(4)})`;
  }
  if (blur !== undefined) style.filter = blur > 0.01 ? `blur(${blur.toFixed(2)}px)` : "none";
  return style;
}

export function sampleKeyframes(table: KeyframeTable, p: number, easing = "ease-out"): CSSProperties {
  const ease = easingOf(easing);
  const q = Math.min(1, Math.max(0, p));
  return toStyle(track(table, "opacity", q, ease), track(table, "xf", q, ease), track(table, "blur", q, ease));
}

/* -------------------------------------------------------------- springs */

/**
 * A landing move on a spring: from the table's first stop to rest. The
 * spring is stretched to the move's drawn length, so the choreography
 * (who lands when) is unchanged; only the curve is physics.
 */
export function sampleSpring(
  table: KeyframeTable,
  elapsedMs: number,
  durMs: number,
  fps: number,
  config: Partial<SpringConfig>,
): CSSProperties {
  const first = table[0] ?? { at: 0 };
  const frame = (elapsedMs / 1000) * fps;
  const s = spring({ frame, fps, config, durationInFrames: Math.max(1, Math.round((durMs / 1000) * fps)) });
  const from = { opacity: first.opacity, xf: first.xf, blur: first.blur };
  // Opacity is not a spring: a value above 1 means nothing, and a fade that
  // bounced would flicker. It reaches full in the first third.
  const op = from.opacity === undefined ? undefined : lerp(from.opacity, 1, Math.min(1, Math.max(0, s / 0.35)));
  const xf = from.xf ? lerpXf(from.xf, IDENTITY, s) : undefined;
  const blur = from.blur === undefined ? undefined : lerp(from.blur, 0, Math.min(1, Math.max(0, s)));
  return toStyle(op, xf, blur);
}

/** Damping for a bouncy landing (about 0.55 of critical) and a calm one (critical). */
export const BOUNCY: Partial<SpringConfig> = { mass: 1, stiffness: 180, damping: 15 };
export const SETTLE: Partial<SpringConfig> = { mass: 1, stiffness: 180, damping: 27, overshootClamping: true };
