/**
 * AssistantLauncher — floating entry point for the HEC assistant.
 *
 * A bottom-right bubble available on every authenticated page; opens the
 * read-only, RLS-scoped AssistantChat in a slide-up panel. Conversation
 * state lives in AssistantChat and survives open/close within the page
 * (the panel is kept mounted, just hidden) but is never persisted.
 *
 * Aurelia FAM-SHELL: the panel header says "AI assistant" in words (and in
 * Vietnamese for a family); Escape closes it and returns focus to the bubble;
 * a child in the early age band is not offered it (the child's own pages use
 * pictures and a parent's help, not a typed chat).
 *
 * C7 STU (R10-STUDENT X1): it steps out while a student moment is open (a grade, a level reached, the hand-in card).
 * Those moments mark <body> with `data-hec-moment` while they are up (src/lib/momentOnBody.ts); the bubble and an open
 * panel are hidden (not unmounted, so a conversation is kept) until the mark goes, and Escape is the moment's then.
 * The bubble had been drawn bright and tappable on the young grade moment's only button.
 */
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useAgeBand } from "@/hooks/useAgeBand";
import { AssistantChat } from "./AssistantChat";
import { Button } from "@/components/ui/button";
import { Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMotionLevel } from "@/components/fx/motion";
import { familyCopy } from "@/lib/copy/family";
import { momentOnBody, useMomentOnBody } from "@/lib/momentOnBody";

export function AssistantLauncher() {
  const { user, role } = useAuth();
  // `natural` is the child's real age band (from the date of birth alone);
  // `band` is shifted one band up when the child picks the Classic look. The
  // rule follows the child's age, not the look they chose.
  const { natural } = useAgeBand();
  const motion = useMotionLevel();
  const [open, setOpen] = useState(false);
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // a student moment is up over the page: the bubble (and an open panel) step out until it closes
  const momentUp = useMomentOnBody();

  // Opening moves focus into the panel, so a keyboard or screen-reader user lands in it.
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  // Escape closes the panel, as the close button does.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // while a moment is up, Escape closes the moment, not the hidden panel behind it
      if (e.key === "Escape" && !momentOnBody()) {
        setOpen(false);
        bubbleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!user) return null;

  // Not offered to a signed-in child (student role) whose NATURAL band is early,
  // whatever look they chose; it counts only once the date of birth is known.
  // A parent (family role) viewing an early-band child still gets it: the parent reads it.
  if (role === "student" && natural.known && natural.band === "early") return null;

  const aboveBar = role === "student" || role === "family"; // both have a bottom bar on a phone (family: Aurelia T11)
  const bilingual = role === "family";
  return (
    <>
      {open && (
        <div
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-label="AI assistant"
          className={cn(
            "fixed inset-x-4 z-50 focus:outline-none mx-auto max-w-sm sm:left-auto sm:right-6 sm:mx-0 sm:w-[380px] sm:max-w-none",
            aboveBar
              ? "bottom-[calc(var(--hec-bottom-bar,3.75rem)+4.75rem)] md:bottom-24"
              : "bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-24",
            momentUp && "hidden",
          )}
        >
          <div
            className={cn(
              "flex h-[min(70dvh,560px)] flex-col rounded-hec-lg border border-hec-line bg-hec-raised text-hec-ink shadow-hec-3",
              // An overlay opens in the overlay time (280 ms), and follows the app's motion level:
              // full = fade and a short rise, calm = fade only, off = no entrance (review R2 m8).
              motion === "full" && "animate-in fade-in slide-in-from-bottom-2 duration-hec-overlay ease-hec",
              motion === "calm" && "animate-in fade-in duration-hec-overlay ease-hec",
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-hec-line py-1 pl-4 pr-1">
              <p className="flex items-center gap-2 text-hec-body font-medium">
                <Sparkles className="h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
                <span className="min-w-0">
                  {bilingual ? (
                    <>
                      <span lang="vi">{familyCopy["assistant.panelTitle"].vi}</span>
                      <span className="block text-hec-caption font-normal text-hec-ink-soft">
                        {familyCopy["assistant.panelTitle"].en}
                      </span>
                    </>
                  ) : (
                    familyCopy["assistant.panelTitle"].en
                  )}
                </span>
              </p>
              <Button variant="ghost" size="icon" onClick={() => { setOpen(false); bubbleRef.current?.focus(); }} aria-label="Close the assistant">
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="flex-1 min-h-0 p-3">
              <AssistantChat className="h-full" />
            </div>
          </div>
        </div>
      )}
      <button
        ref={bubbleRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close the AI assistant" : "Open the AI assistant"}
        aria-expanded={open}
        className={cn(
          "fixed right-4 z-50 inline-flex h-12 w-12 items-center justify-center rounded-full border border-hec-line bg-hec-surface text-hec-ink shadow-hec-2 transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken md:right-6",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
          // The bar publishes its real height (the early band's bar is taller): sit just above it.
          aboveBar ? "bottom-[calc(var(--hec-bottom-bar,3.75rem)+1rem)] md:bottom-6" : "bottom-[calc(1rem+env(safe-area-inset-bottom))] md:bottom-6",
          momentUp && "hidden",
        )}
      >
        {open ? <X className="h-5 w-5" /> : <Sparkles className="h-5 w-5 text-hec-brass" />}
      </button>
    </>
  );
}
