/**
 * The stage a speaking game is played on: the whole screen, at night (the design system's dark palette, whatever
 * the page's own theme), so stepping into a game feels like stepping somewhere else and nothing around it pulls
 * the eye. It is opened only by the child's own tap on Play, and "Stop the game" is always in the corner: what
 * was said so far is kept.
 */
import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";
import { SoundButton } from "./Juice";
import { en } from "./text";

/** `overlay`: the game's pops and cheers, drawn over the stage and never in the way of a press. */
export function Stage({ title, onQuit, bar, overlay, children }: { title: string; onQuit: () => void; bar?: ReactNode; overlay?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, []);

  return (
    <div className="dark">
      <div data-hec-theme="ivory" data-speak-stage role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-hec-paper text-hec-ink">
        {/* the task's seconds draining: transform only */}
        <style>{"@keyframes speak-drain{from{transform:scaleX(1)}to{transform:scaleX(0)}}"}</style>
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-hec-line bg-hec-paper/95 px-3 py-2 backdrop-blur sm:px-6">
          <button
            type="button" onClick={onQuit} aria-label={en("quit")} title={en("quit")}
            className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hec-line-strong bg-hec-raised text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken motion-safe:active:scale-95", FOCUS)}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <p className="min-w-0 shrink truncate font-display text-hec-h3 font-medium text-hec-ink">{title}</p>
          <div className="ml-auto flex items-center gap-3">{bar}<SoundButton /></div>
        </header>
        <main className="flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-8">{children}</main>
        {overlay}
      </div>
    </div>
  );
}

/** A figure in the stage's bar: an icon, a number, and what it is for a screen reader. */
export function BarFigure({ icon, value, label, tone = "ink" }: { icon: ReactNode; value: ReactNode; label: string; tone?: "ink" | "brass" }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-hec-body font-semibold tabular-nums", tone === "brass" ? "border-hec-brass/50 text-hec-brass" : "border-hec-line-strong text-hec-ink")}>
      <span aria-hidden="true" className="inline-flex">{icon}</span>
      <span aria-label={label}>{value}</span>
    </span>
  );
}
