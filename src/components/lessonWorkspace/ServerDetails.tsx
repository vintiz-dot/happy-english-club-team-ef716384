import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";
import { Disclosure, useMotionLevel } from "@/components/fx";

/**
 * What the server answered, one press away behind "Details" (Project Aurelia C3, R6 Major 1). A failure is said
 * first in the house's own words, with what is safe and what to do; the server's message is kept for the office or
 * the developer, never shown as the message itself. Renders nothing when there is no detail.
 *
 * The reveal is the kit's Disclosure (grid rows, `tab` duration, instant at motion level "off"); the chevron turns
 * only while motion is on.
 */
export function ServerDetails({ detail, label = "Details", className }: { detail: string | null | undefined; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const level = useMotionLevel();
  if (!detail) return null;
  return (
    <div className={cn("min-w-0", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex min-h-hec-target items-center gap-1 rounded-hec-md px-1 text-hec-small font-medium text-hec-ink underline-offset-4 hover:underline",
          FOCUS,
        )}
      >
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0",
            level !== "off" && "transition-transform duration-hec-tab ease-hec motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
        {label}
      </button>
      <Disclosure id={id} open={open}>
        <p className="mt-1 whitespace-pre-wrap break-words rounded-hec-sm bg-hec-sunken px-3 py-2 text-hec-caption text-hec-ink-soft">
          {detail}
        </p>
      </Disclosure>
    </div>
  );
}
