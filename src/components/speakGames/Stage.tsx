/**
 * The stage a speaking game is played on: the whole screen, at night (the design system's dark palette, whatever
 * the page's own theme), so stepping into a game feels like stepping somewhere else and nothing around it pulls
 * the eye. It is opened only by the child's own tap on Play, and "Stop the game" is always in the corner: what
 * was said so far is kept.
 *
 * Each speaking game has its own handcrafted `theme` motif (`sprint`, `treasure`, `coach`, `pip`) and displays
 * `playerBadge` (strictly the playing child's own avatar badge when playing solo) in the stage header.
 */
import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { SoundButton } from "./Juice";
import { en } from "./text";

export type StageTheme = "default" | "sprint" | "treasure" | "coach" | "pip";

function StageHeaderCrest({ theme }: { theme: StageTheme }) {
  if (theme === "sprint") {
    return (
      <span
        aria-hidden="true"
        className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hec-brass/50 bg-hec-brass/15 text-hec-brass sm:inline-flex"
      >
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
          <path d="M11 3h6M14 3v3M20.5 6.5l2-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="14" cy="15.5" r="8.5" stroke="currentColor" strokeWidth="2" />
          <path d="M14 15.5l4-3.5M2 13h3.5M1 17h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (theme === "treasure") {
    return (
      <span
        aria-hidden="true"
        className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hec-brass/50 bg-hec-brass/15 text-hec-brass sm:inline-flex"
      >
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
          <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeWidth="1.8" strokeDasharray="2.5 2" />
          <polygon points="14,4 16.6,11.4 24,14 16.6,16.6 14,24 11.4,16.6 4,14 11.4,11.4" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="14" cy="14" r="2" fill="currentColor" />
        </svg>
      </span>
    );
  }
  if (theme === "coach") {
    return (
      <span
        aria-hidden="true"
        className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-hec-md border border-hec-leaf/50 bg-hec-leaf-tint text-hec-leaf sm:inline-flex"
      >
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
          <path d="M4 6.5C4 5.4 4.9 4.5 6 4.5h6c1.1 0 2 .9 2 2v16c0-.8-.9-1.5-2-1.5H6c-1.1 0-2-.9-2-2v-12.5Z" stroke="currentColor" strokeWidth="1.9" />
          <path d="M24 6.5c0-1.1-.9-2-2-2h-6c-1.1 0-2 .9-2 2v16c0-.8.9-1.5 2-1.5h6c1.1 0 2-.9 2-2v-12.5Z" stroke="currentColor" strokeWidth="1.9" />
          <path d="M7 9.5h4M7 13h4M17 9.5h4M17 13h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (theme === "pip") {
    return (
      <span
        aria-hidden="true"
        className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-hec-md border border-hec-brass/50 bg-hec-brass/15 text-hec-brass sm:inline-flex"
      >
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
          <rect x="3.5" y="6" width="21" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.9" />
          <path d="M4.5 8l9.5 6.8L23.5 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="18" y="9" width="3.5" height="4" rx="0.6" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </span>
    );
  }
  return null;
}

function StageTrim({ theme }: { theme: StageTheme }) {
  if (theme === "sprint") {
    return (
      <div aria-hidden="true" className="flex h-1.5 w-full items-center bg-hec-sunken">
        <div className="h-full flex-1 border-y border-hec-brass/40 bg-hec-brass/15" />
      </div>
    );
  }
  if (theme === "treasure") {
    return (
      <div aria-hidden="true" className="flex h-1.5 w-full items-center justify-center overflow-hidden border-b border-hec-brass/30 bg-hec-sunken text-hec-brass/50">
        <svg viewBox="0 0 320 6" preserveAspectRatio="none" className="h-full w-full">
          <line x1="0" y1="3" x2="320" y2="3" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 5" />
        </svg>
      </div>
    );
  }
  if (theme === "coach") {
    return (
      <div aria-hidden="true" className="flex h-1.5 w-full items-center border-b border-hec-leaf/35 bg-hec-leaf-tint/50" />
    );
  }
  if (theme === "pip") {
    return (
      <div aria-hidden="true" className="flex h-2 w-full overflow-hidden border-b border-hec-line bg-hec-sunken">
        {Array.from({ length: 24 }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-full flex-1 -skew-x-12",
              i % 3 === 0 ? "bg-hec-brass-fill/80" : i % 3 === 1 ? "bg-hec-paper" : "bg-hec-leaf/75",
            )}
          />
        ))}
      </div>
    );
  }
  return null;
}

function StageBackdrop({ theme }: { theme: StageTheme }) {
  if (theme === "sprint") {
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden text-hec-brass/10">
        <svg viewBox="0 0 400 220" className="absolute -left-16 bottom-0 h-56 w-96" fill="none">
          <path d="M0 210 C90 210 170 150 220 40" stroke="currentColor" strokeWidth="2.5" />
          <path d="M0 190 C80 190 150 135 198 40" stroke="currentColor" strokeWidth="2" strokeDasharray="8 6" />
          <path d="M0 170 C70 170 130 120 176 40" stroke="currentColor" strokeWidth="2.5" />
        </svg>
        <svg viewBox="0 0 400 220" className="absolute -right-16 top-16 h-56 w-96 rotate-180" fill="none">
          <path d="M0 210 C90 210 170 150 220 40" stroke="currentColor" strokeWidth="2.5" />
          <path d="M0 190 C80 190 150 135 198 40" stroke="currentColor" strokeWidth="2" strokeDasharray="8 6" />
        </svg>
      </div>
    );
  }
  if (theme === "treasure") {
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden text-hec-brass/10">
        <svg viewBox="0 0 220 220" className="absolute -bottom-14 -right-14 h-64 w-64" fill="none">
          <circle cx="110" cy="110" r="96" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 5" />
          <circle cx="110" cy="110" r="72" stroke="currentColor" strokeWidth="1.5" />
          <polygon points="110,22 124,96 198,110 124,124 110,198 96,124 22,110 96,96" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </div>
    );
  }
  if (theme === "coach") {
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden text-hec-leaf/10">
        <svg viewBox="0 0 180 180" className="absolute bottom-6 left-4 h-40 w-40" fill="none">
          <rect x="16" y="24" width="60" height="32" rx="6" stroke="currentColor" strokeWidth="2" />
          <path d="M88 40h16M96 32v16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="116" y="24" width="48" height="32" rx="6" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>
    );
  }
  if (theme === "pip") {
    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden text-hec-brass/10">
        <svg viewBox="0 0 220 120" className="absolute bottom-6 right-6 h-28 w-52" fill="none">
          <circle cx="48" cy="60" r="34" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" />
          <path d="M96 44c14-8 28 8 42 0s28 8 42 0M96 60c14-8 28 8 42 0s28 8 42 0M96 76c14-8 28 8 42 0s28 8 42 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  return null;
}

/** `overlay`: the game's pops and cheers, drawn over the stage and never in the way of a press. */
export function Stage({
  title,
  onQuit,
  bar,
  overlay,
  theme = "default",
  playerBadge,
  children,
}: {
  title: string;
  onQuit: () => void;
  bar?: ReactNode;
  overlay?: ReactNode;
  theme?: StageTheme;
  playerBadge?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  return (
    <div className="dark">
      <div
        data-hec-theme="ivory"
        data-speak-stage
        data-speak-stage-theme={theme}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-hec-paper text-hec-ink"
      >
        {/* the task's seconds draining: transform only */}
        <style>{"@keyframes speak-drain{from{transform:scaleX(1)}to{transform:scaleX(0)}}"}</style>
        <StageBackdrop theme={theme} />
        <header
          className={cn(
            "sticky top-0 z-10 flex flex-col shadow-hec-1",
            theme === "default" ? "border-b border-hec-line bg-hec-paper" : "bg-hec-surface",
          )}
        >
          <div className="flex items-center gap-2.5 px-3 py-2 sm:gap-3 sm:px-6">
            <button
              type="button" onClick={onQuit} aria-label={en("quit")} title={en("quit")}
              className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hec-line-strong bg-hec-raised text-hec-ink transition-all duration-hec-1 ease-hec hover:bg-hec-sunken motion-safe:active:scale-95", FOCUS)}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <StageHeaderCrest theme={theme} />
            <p className="min-w-0 shrink truncate font-display text-hec-h3 font-medium text-hec-ink">{title}</p>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {playerBadge}
              {bar}
              <SoundButton />
            </div>
          </div>
          <StageTrim theme={theme} />
        </header>
        <main className="relative z-[1] flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-8">{children}</main>
        {overlay}
      </div>
    </div>
  );
}

/** A figure in the stage's bar: an icon, a number, and what it is for a screen reader. */
export function BarFigure({ icon, value, label, tone = "ink" }: { icon: ReactNode; value: ReactNode; label: string; tone?: "ink" | "brass" | "leaf" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-hec-body font-semibold tabular-nums",
        tone === "brass"
          ? "border-hec-brass/50 bg-hec-brass/10 text-hec-brass"
          : tone === "leaf"
            ? "border-hec-leaf/50 bg-hec-leaf-tint text-hec-leaf"
            : "border-hec-line-strong bg-hec-raised/60 text-hec-ink",
      )}
    >
      <span aria-hidden="true" className="inline-flex">{icon}</span>
      <span aria-label={label}>{value}</span>
    </span>
  );
}
