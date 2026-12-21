/**
 * Hushbreakers: the small drawn pieces of the screen (a gem, the clock ring, the microphone, the sound wave).
 * Sizes come from hush.css; nothing here knows the rules.
 */
import { forwardRef, type CSSProperties } from "react";

export const Gem = ({ colour = "#e8a838" }: { colour?: string }) => (
  <svg viewBox="0 0 26 30" aria-hidden="true">
    <path d="M13 1 25 11 13 29 1 11Z" fill={colour} stroke="#1a1612" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M13 1 25 11H1Z" fill="#fffdf5" opacity=".48" />
    <path d="M13 11v18L1 11Z" fill="#1a1612" opacity=".18" />
  </svg>
);

export const Shield = () => (
  <svg className="hb-shield" viewBox="0 0 40 40" role="img" aria-label="Shield">
    <path d="M20 3 35 9v10c0 9-6 15-15 18C11 34 5 28 5 19V9Z" fill="#e8a838" stroke="#1a1612" strokeWidth="2.2" />
    <path d="M20 3v34C11 34 5 28 5 19V9Z" fill="#fffdf5" opacity=".32" />
  </svg>
);

/** Comic-book inked onomatopoeia / praise stamp ("Juicy Text" feedback, Fabre et al. 2025). */
export function JuicyStamp({ word, ok = true }: { word: string; ok?: boolean }) {
  return (
    <span className="hb-juicy-stamp hb-d" data-ok={ok ? "true" : "false"} aria-hidden="true">
      {word}
    </span>
  );
}

/** A ring that empties as the time runs, with the seconds (or a word) in the middle. */
export function Clock({ left, of, label, colour = "#ffd166" }: { left: number; of: number; label?: string; colour?: string }) {
  const part = of > 0 ? Math.max(0, Math.min(1, left / of)) : 1;
  return (
    <div className="hb-clock" role="timer" aria-label={label ?? `${Math.ceil(left)} seconds left`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="9" />
        <circle cx="50" cy="50" r="42" fill="none" stroke={colour} strokeWidth="9" strokeLinecap="round" strokeDasharray="264" strokeDashoffset={264 * (1 - part)} style={{ transition: "stroke-dashoffset .25s linear" }} />
      </svg>
      <span className="hb-d" data-word={label ? "true" : undefined}>{label ?? Math.ceil(left)}</span>
    </div>
  );
}

export const MicDot = ({ off }: { off?: boolean }) => (
  <div className="hb-mic-dot" data-off={off ? "true" : "false"} aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <rect x="8.5" y="2" width="7" height="13" rx="3.5" fill="#fff" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v4" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {off && <path d="M4 3l16 18" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />}
    </svg>
  </div>
);

/** Bars that move with the voice: the screen sets each bar's height itself, many times a second. */
export const Wave = forwardRef<HTMLDivElement, { bars?: number }>(function Wave({ bars = 30 }, ref) {
  return (
    <div className="hb-wave" ref={ref} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => <i key={i} />)}
    </div>
  );
});

export const tint = (colour: string): CSSProperties => ({ ["--c" as string]: colour });
