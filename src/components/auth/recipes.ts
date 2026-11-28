/**
 * The front door's shared class recipes (Aurelia AUTH round 3, R2-AUTH Minor 12): one copy each, imported by the
 * sign-in, reset and claim pages instead of being restated in every file.
 */
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/student/nova/ivory";

/** A text button that reads as a link (brass, underlined on hover), with the 44 px target and the focus ring. */
export const LINK_BUTTON = cn(
  "inline-flex min-h-hec-target items-center rounded-hec-sm px-1 text-left text-hec-small font-semibold text-hec-brass underline-offset-4 hover:underline",
  FOCUS,
);

/** A disabled primary button that looks disabled, not loud (R1). */
export const SUBMIT_DISABLED =
  "disabled:border disabled:border-hec-line disabled:bg-hec-sunken disabled:text-hec-ink-faint disabled:opacity-100";

/** A plain brass link inside a sentence or under a notice. */
export const BRASS_LINK = cn(
  "inline-flex min-h-hec-target items-center rounded-hec-sm text-hec-small font-semibold text-hec-brass underline-offset-4 hover:underline",
  FOCUS,
);
