import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";
import { Disclosure, useMotionLevel } from "@/components/fx";

/**
 * One thing a press away: a quiet button with a chevron, and what it opens under it (Project Aurelia C7, R10-LI-AUTH
 * Minor 7). The ONE build of this disclosure for lesson intelligence: the server's own words behind "Details"
 * (ServerDetails, src/components/lessonWorkspace/ServerDetails.tsx), Admin > Voices' "What these figures are" and
 * "Details for the developer" (src/components/admin/voice/VoiceObservatory.tsx), and the lesson monitor's "Where the
 * audio goes" (src/pages/TeacherLessonReports.tsx). There were three copies of the same few lines.
 *
 * Here, not under lessonWorkspace/, so admin does not import a lesson workspace part again (R9 Minor 10). It belongs in
 * the kit (`@/components/aurelia`, lead-only): moving it there is a rename of this import.
 *
 * - The reveal is the kit's Disclosure (grid rows, `tab` duration, instant at motion level "off"); the chevron turns only
 *   while motion is on. The content stays mounted (inert and hidden while closed).
 * - The button is a 44 px target with the house's focus ring, `aria-expanded` and `aria-controls`.
 * - `text` gives the usual body: the words as they are, in a sunken caption box (whitespace kept, long words broken).
 *   Renders nothing when neither `text` nor `children` has anything to show.
 */
export function DetailsDisclosure({ label, text, children, className, triggerClassName, defaultOpen = false }: {
  /** The button's own words ("Details", "Where the audio goes"); its accessible name. */
  label: ReactNode;
  /** Plain words to show in the sunken caption box. Ignored when `children` is given. */
  text?: string | null;
  /** Anything else to reveal. */
  children?: ReactNode;
  className?: string;
  /** Extra classes for the button (e.g. a negative margin to line its text up with the paragraph above). */
  triggerClassName?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const level = useMotionLevel();
  const body = children ?? (text ? <DetailsText>{text}</DetailsText> : null);
  if (body === null || body === undefined || body === false) return null;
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
          triggerClassName,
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
        {body}
      </Disclosure>
    </div>
  );
}

/** The usual body: words as they are, in a sunken caption box. */
export function DetailsText({ children }: { children: ReactNode }) {
  return (
    <p className="mt-1 whitespace-pre-wrap break-words rounded-hec-sm bg-hec-sunken px-3 py-2 text-hec-caption text-hec-ink-soft">
      {children}
    </p>
  );
}
