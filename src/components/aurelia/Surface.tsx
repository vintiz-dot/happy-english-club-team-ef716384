import * as React from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { FOCUS } from "./shared";

/** The five surfaces. "plain" is the card of nova/ivory.ts `CARD`. */
export type SurfaceTone = "plain" | "raised" | "sunken" | "honey" | "quiet";
export type SurfacePadding = "none" | "sm" | "md" | "lg";

const TONE: Record<SurfaceTone, string> = {
  /** a card at rest: hairline, surface, the first shadow */
  plain: "border border-hec-line bg-hec-surface shadow-hec-1",
  /** something lifted above the page: a summary that floats beside a table */
  raised: "border border-hec-line bg-hec-raised shadow-hec-2",
  /** a well: grouped controls, a quoted note. No edge, no shadow */
  sunken: "bg-hec-sunken",
  /** the warm card of the young scale only */
  honey: "border border-hec-line bg-hec-honey shadow-hec-1",
  /** a hairline outline only, on the page colour */
  quiet: "border border-hec-line",
};

const PADDING: Record<SurfacePadding, string> = {
  none: "",
  sm: "p-4",
  md: "p-4 sm:p-6",
  lg: "p-6 sm:p-8",
};

/**
 * Hover and focus lift, done by fading a pseudo-element's shadow (never by
 * animating box-shadow itself, never by scaling).
 */
const INTERACTIVE = cn(
  "relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:opacity-0 after:shadow-hec-2 after:transition-opacity after:duration-hec-hover after:ease-hec hover:after:opacity-100 focus-visible:after:opacity-100",
  FOCUS,
);

/** The class string of a surface, for elements that cannot be a `Surface` (a Radix trigger, say). */
export function surfaceClass(tone: SurfaceTone = "plain", padding: SurfacePadding = "md", interactive = false): string {
  return cn("min-w-0 rounded-hec-lg", TONE[tone], PADDING[padding], interactive && INTERACTIVE);
}

export interface SurfaceProps extends React.HTMLAttributes<HTMLElement> {
  /** Default "plain". */
  tone?: SurfaceTone;
  /** Default "md" (16 px, 24 px from `sm`). */
  padding?: SurfacePadding;
  /**
   * The whole surface responds to hover and focus (shadow fade, focus ring).
   * Use it when the surface itself is pressable: pass `as="button"` with
   * `onClick`, or use `SurfaceLink` for navigation.
   */
  interactive?: boolean;
  /** Default "div". */
  as?: "div" | "section" | "article" | "aside" | "li" | "button";
}

/** The one card recipe. Reach for it only when the content really is a separate object. */
export const Surface = React.forwardRef<HTMLElement, SurfaceProps>(
  ({ tone = "plain", padding = "md", interactive = false, as = "div", className, children, ...rest }, ref) => {
    return React.createElement(
      as,
      {
        ref,
        // A Surface rendered as a button never submits a form by accident.
        type: as === "button" ? "button" : undefined,
        className: cn(surfaceClass(tone, padding, interactive), as === "button" && "block w-full text-left", className),
        ...rest,
      },
      children,
    );
  },
);
Surface.displayName = "Surface";

export interface SurfaceLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  /** In-app route (react-router `Link`). */
  to?: string;
  /** Plain link. */
  href?: string;
  tone?: SurfaceTone;
  padding?: SurfacePadding;
}

/** A whole surface that is one link: hover lift, focus ring, 44 px or taller. */
export const SurfaceLink = React.forwardRef<HTMLAnchorElement, SurfaceLinkProps>(
  ({ to, href, tone = "plain", padding = "md", className, children, ...rest }, ref) => {
    const classes = cn(surfaceClass(tone, padding, true), "block min-h-hec-target text-hec-ink", className);
    if (to !== undefined) {
      return (
        <Link ref={ref} to={to} className={classes} {...rest}>
          {children}
        </Link>
      );
    }
    return (
      <a ref={ref} href={href} className={classes} {...rest}>
        {children}
      </a>
    );
  },
);
SurfaceLink.displayName = "SurfaceLink";
