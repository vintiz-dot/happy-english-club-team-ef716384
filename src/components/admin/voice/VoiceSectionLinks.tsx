/**
 * Admin > Voices: a route to each of the six regions (Aurelia C1 LI, 30 Nov 2026), on a phone and on a desktop.
 * Each link names the region and the state of its figures in words and an icon (never colour alone): not
 * reported, out of date, up to date, counted live, or from the code (sectionDiagnostics in src/lib/voiceAdmin.ts).
 * A link moves the page to its region and focus with it; the address keeps the region (#voice-models), so a
 * reload or a shared link opens there. Presentation only: it reads nothing and writes nothing.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import { VOICE_SECTIONS, type SectionDiagnostic, type VoiceSectionId } from "@/lib/voiceAdmin";
import { DIAGNOSTIC_STATE } from "./voiceKit";

/** Move to a region: scroll (smooth only at motion level "full") and put focus on it. Keeps the router's state. */
export function goToSection(anchor: string, smooth: boolean): boolean {
  const el = typeof document !== "undefined" ? document.getElementById(anchor) : null;
  if (!el) return false;
  el.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
  el.focus({ preventScroll: true });
  try {
    const url = new URL(window.location.href);
    url.hash = anchor;
    window.history.replaceState(window.history.state, "", url.toString());
  } catch {
    // An address that cannot be rewritten still moved the page; nothing else depends on it.
  }
  return true;
}

export function VoiceSectionLinks({ diagnostics, className }: { diagnostics: SectionDiagnostic[]; className?: string }) {
  const level = useMotionLevel();
  const by = new Map<VoiceSectionId, SectionDiagnostic>(diagnostics.map((d) => [d.id, d]));
  return (
    <nav aria-label="Regions of this page" className={cn("min-w-0", className)}>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {VOICE_SECTIONS.map((s, i) => {
          const d = by.get(s.id);
          const st = d ? DIAGNOSTIC_STATE[d.state] : null;
          const Icon = st?.icon ?? null;
          return (
            <li key={s.id} className="min-w-0">
              <a
                href={`#${s.anchor}`}
                onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
                  if (goToSection(s.anchor, level === "full")) e.preventDefault();
                }}
                className={cn(
                  "flex h-full min-h-hec-target min-w-0 flex-col justify-center gap-0.5 rounded-hec-md border border-hec-line bg-hec-raised px-3 py-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                  FOCUS,
                )}
              >
                <span className="text-hec-small font-semibold text-hec-ink">
                  <span className="sr-only">Region {i + 1}: </span>{s.short}
                </span>
                {st && Icon ? (
                  <span className={cn("inline-flex min-w-0 items-center gap-1 text-hec-caption", st.tone === "warn" ? "text-hec-warn" : "text-hec-ink-soft")}>
                    <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 break-words">{st.word}</span>
                  </span>
                ) : null}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
