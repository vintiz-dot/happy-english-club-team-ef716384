/**
 * Shared pieces of the Aurelia primitives (docs/project-aurelia/DESIGN_SYSTEM.md).
 * Class strings and small types only: no React, no data.
 */
import { FOCUS } from "@/components/student/nova/ivory";

export { FOCUS };

/** A heading element, for primitives that render a title (`as` / `headingAs`). */
export type HeadingLevel = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

/** The state tones shared by StatusBadge, Timeline and friends. */
export type Tone = "neutral" | "success" | "warn" | "danger" | "brass";

/**
 * Something a person can follow or press. Give exactly one of `to` (an in-app
 * route, rendered with react-router's Link), `href` (an external or download
 * link) or `onClick` (a button).
 */
export interface ActionTarget {
  /** In-app route, rendered with react-router's `Link`. */
  to?: string;
  /** Plain link: another site, a file, a `mailto:`. */
  href?: string;
  /** Button behaviour when there is nowhere to go. */
  onClick?: () => void;
}

/** A labelled action, as accepted by Stat, Timeline and RowItem. */
export interface ActionSpec extends ActionTarget {
  /** Verb + object, e.g. "See every payment". */
  label: string;
}

/** Text colour of each tone (an icon or a word; never a fill). */
export const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-hec-ink-soft",
  success: "text-hec-leaf",
  warn: "text-hec-warn",
  danger: "text-hec-danger",
  brass: "text-hec-brass",
};

/** The quiet panel of each tone (DESIGN_SYSTEM s.14). */
export const TONE_PANEL: Record<Tone, string> = {
  neutral: "border-hec-line bg-hec-sunken",
  success: "border-hec-leaf/30 bg-hec-leaf-tint",
  warn: "border-hec-warn/30 bg-hec-warn-tint",
  danger: "border-hec-danger/30 bg-hec-danger-tint",
  brass: "border-hec-brass/40 bg-transparent",
};

/** The solid dot of each tone (Timeline markers). */
export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-hec-line-strong",
  success: "bg-hec-leaf",
  warn: "bg-hec-warn",
  danger: "bg-hec-danger",
  brass: "bg-hec-brass",
};

/** A name or title that must never be cut: it wraps instead (DESIGN_SYSTEM s.13). */
export const NAME = "min-w-0 whitespace-normal break-words text-balance [hyphens:none]";

/** Small uppercase English label (only on short English labels, never on Vietnamese). */
export const EYEBROW = "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft";
