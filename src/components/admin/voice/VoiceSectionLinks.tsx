/**
 * Admin > Voices: a route to each of the six regions (Aurelia C1 LI, 30 Nov 2026), on a phone and on a desktop.
 * Each link names the region and the state of its figures in words and an icon (never colour alone): not
 * reported, out of date, up to date, counted live, or no figures (sectionDiagnostics in src/lib/voiceAdmin.ts).
 * A link moves the page to its region and focus with it; the address keeps the region (#voice-models), so a
 * reload or a shared link opens there. Presentation only: it reads nothing and writes nothing.
 */
import * as React from "react";
import { ArrowUp, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import { VOICE_SECTIONS, type SectionDiagnostic, type VoiceSectionId } from "@/lib/voiceAdmin";
import { diagnosticState } from "./voiceKit";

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

/** The links' own anchor, so each region can lead back to them (C2, R5 Minor 10). */
export const REGIONS_ANCHOR = "voice-regions";

/**
 * At the end of a region: back to the list of regions (focus goes with it). `from` names the region in the spoken name,
 * so the six links are told apart in a list of links (C4, R7: "Back to the regions, from Reliability").
 */
export function BackToRegions({ className, from }: { className?: string; from?: string }) {
  const level = useMotionLevel();
  return (
    <p className={cn("mt-4", className)}>
      <a
        href={`#${REGIONS_ANCHOR}`}
        aria-label={from ? `Back to the regions, from ${from}` : undefined}
        onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
          if (goToSection(REGIONS_ANCHOR, level === "full")) e.preventDefault();
        }}
        className={cn("inline-flex min-h-hec-target items-center gap-1 rounded-hec-sm px-1 text-hec-small font-medium text-hec-brass underline-offset-4 hover:underline", FOCUS)}
      >
        <ArrowUp aria-hidden="true" className="h-4 w-4" />
        Back to the regions
      </a>
    </p>
  );
}

export function VoiceSectionLinks({ diagnostics, className }: { diagnostics: SectionDiagnostic[]; className?: string }) {
  const level = useMotionLevel();
  const by = new Map<VoiceSectionId, SectionDiagnostic>(diagnostics.map((d) => [d.id, d]));
  return (
    <nav id={REGIONS_ANCHOR} tabIndex={-1} aria-label="Regions of this page" className={cn("min-w-0 scroll-mt-24 focus:outline-none", className)}>
      {/* Six in a row only from 2xl: at 1280 a sixth of the width wrapped "Partly out of date" (C5, R8 Minor 7). */}
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6">
        {VOICE_SECTIONS.map((s, i) => {
          const d = by.get(s.id);
          const st = d ? diagnosticState(d) : null;
          const Icon = st?.icon ?? null;
          return (
            <li key={s.id} className="min-w-0">
              <a
                href={`#${s.anchor}`}
                onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
                  if (goToSection(s.anchor, level === "full")) e.preventDefault();
                }}
                className={cn(
                  "flex h-full min-h-hec-target min-w-0 items-center gap-2 rounded-hec-md border border-hec-line bg-hec-raised px-3 py-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                  FOCUS,
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                  <span className="text-hec-small font-semibold text-hec-ink">
                    <span className="sr-only">Region {i + 1}: </span>{s.short}
                  </span>
                  {st && Icon ? (
                    // The icon sits on the first line if the word wraps (C4, R7 Minor 8: it floated mid-tile).
                    <span className={cn("inline-flex min-w-0 items-start gap-1 text-hec-caption", st.tone === "warn" ? "text-hec-warn" : "text-hec-ink-soft")}>
                      <Icon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 break-words">{st.word}</span>
                    </span>
                  ) : null}
                </span>
                {/* The link cue (C2, R5 Minor 10): a tile that moves the page, not a status card. */}
                <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-hec-ink-soft" />
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
