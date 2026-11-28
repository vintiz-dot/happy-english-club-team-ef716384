import * as React from "react";
import { Link } from "react-router-dom";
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
  "inline-flex min-h-hec-target items-center gap-1 rounded-hec-sm text-hec-small font-medium text-hec-brass underline-offset-4 transition-colors duration-hec-hover ease-hec hover:underline";

/**
 * A link that stands alone ("See every payment"): brass text, 44 px tall, the
 * system's focus ring. `to` renders react-router's Link, `href` a plain anchor,
 * `onClick` a button that looks like a link.
 */
export function TextLink({ to, href, onClick, children, arrow, className, external }: TextLinkProps) {
  const content = (
    <>
      <span className="min-w-0 whitespace-normal break-words">{children}</span>
      {arrow ? (
        <span aria-hidden="true" className="shrink-0">
          →
        </span>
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
