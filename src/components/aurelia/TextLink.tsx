import * as React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS, type ActionTarget } from "./shared";

export interface TextLinkProps extends ActionTarget {
  children: React.ReactNode;
  /** Draw a small arrow after the text (for "See all" style links that stand alone). */
  arrow?: boolean;
  className?: string;
  /** Opens a plain `href` in a new tab (adds rel="noopener noreferrer"). */
  external?: boolean;
}

const BASE =
  "group inline-flex min-h-hec-target items-center gap-1.5 rounded-hec-sm text-hec-small font-medium text-hec-brass decoration-hec-brass/60 underline-offset-4 transition-colors duration-hec-hover ease-hec hover:text-hec-ink hover:underline hover:decoration-hec-brass";

/**
 * A link that stands alone ("See every payment"): brass text, 44 px tall, the
 * system's focus ring, and a directional trailing arrow slide on hover / focus.
 * `to` renders react-router's Link, `href` a plain anchor, `onClick` a button.
 */
export function TextLink({ to, href, onClick, children, arrow, className, external }: TextLinkProps) {
  const content = (
    <>
      <span className="min-w-0 whitespace-normal break-words">{children}</span>
      {/* C9 lead (R12-LI-AUTH Minor 10): one arrow form app-wide, the icon the rows use (lucide ArrowRight), not a
          text glyph beside it. Slides 4px forward on hover / keyboard focus. */}
      {arrow ? (
        <ArrowRight
          aria-hidden="true"
          className="h-4 w-4 shrink-0 transition-transform duration-hec-hover ease-hec group-hover:translate-x-1 group-focus-visible:translate-x-1 motion-reduce:transform-none [[data-hec-motion=off]_&]:transform-none"
        />
      ) : null}
    </>
  );
  const classes = cn(BASE, FOCUS, className);
  if (to !== undefined) {
    return (
      <Link to={to} onClick={onClick} className={classes}>
        {content}
      </Link>
    );
  }
  if (href !== undefined) {
    return (
      <a
        href={href}
        onClick={onClick}
        className={classes}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
      >
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={classes}>
      {content}
    </button>
  );
}
