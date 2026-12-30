/**
 * The school's mark on the front door and the system screens: sign-in, reset, claim, not found, the loader, the
 * offline screen and the error screen (C1 AUTH-HOME, R2-AUTH Minor 6: one mark everywhere these screens show it).
 *
 * The mark is the HEC logo in gold, the one the public feedback form already shows: drawn on a transparent ground,
 * so it sits on the warm paper with no white disc (the green `/favicon.jpg` in a round frame glowed as a white disc
 * in dark mode and did not match the brass of the palette). Its file is the reception display's own copy; the path
 * is this one constant, so moving the file to `public/images/` is a one-line change (status file, Needs the lead).
 *
 * Decorative: the school's name is written beside it, so the picture has no alt text. It has a fixed size (no
 * layout shift while it loads) and, if the picture cannot be loaded (a cold start with no connection, say), it
 * leaves its place empty instead of showing a broken image; the name still says whose screen this is.
 *
 * Light on purpose (React and `cn` only): the loader, which every lazy page passes through, imports it.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The gold HEC logo, transparent. C12 (A41, ledger "the school mark is 60 KB"): the screens use a 180 x 159 WebP copy
 * (about 15 KB), enough for the largest size here (64 px tall) on a 2.5x screen and for 48 px at 3x; the 480 x 424
 * PNG (60 KB) stays in public/images for anything that needs the full size. A browser that cannot read WebP (Safari
 * before macOS 11) leaves the mark's place empty, as for a failed load, and the name still says whose screen it is.
 */
export const SCHOOL_MARK_SRC = "/images/hec-mark-gold-180.webp";
const RATIO = 480 / 424;

const HEIGHT = { sm: 40, md: 48, lg: 64 } as const;
const SIZE_CLASS = { sm: "h-10", md: "h-12", lg: "h-16" } as const;

export function SchoolMark({ size = "md", className }: { size?: keyof typeof HEIGHT; className?: string }) {
  const [failed, setFailed] = useState(false);
  const height = HEIGHT[size];
  const width = Math.round(height * RATIO);
  if (failed) return <span aria-hidden="true" className={cn("inline-block shrink-0", SIZE_CLASS[size], className)} style={{ width }} />;
  return (
    <img
      src={SCHOOL_MARK_SRC}
      alt=""
      width={width}
      height={height}
      decoding="async"
      onError={() => setFailed(true)}
      className={cn("w-auto shrink-0 object-contain", SIZE_CLASS[size], className)}
    />
  );
}

/** The mark and the school's name on one line: the masthead of every front-door and system screen. */
export function SchoolName({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className={cn("flex min-w-0 items-center", size === "sm" ? "gap-2 sm:gap-3" : "gap-3")}>
      <SchoolMark size={size} />
      <span
        className={cn(
          "min-w-0 whitespace-nowrap font-display font-medium text-hec-ink",
          size === "sm" ? "text-hec-body sm:text-hec-h3" : "text-hec-h2",
        )}
      >
        Happy English Club
      </span>
    </span>
  );
}
