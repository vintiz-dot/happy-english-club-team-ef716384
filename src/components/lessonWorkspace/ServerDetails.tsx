import { DetailsDisclosure } from "@/components/shared/DetailsDisclosure";

/**
 * What the server answered, one press away behind "Details" (Project Aurelia C3, R6 Major 1). A failure is said
 * first in the house's own words, with what is safe and what to do; the server's message is kept for the office or
 * the developer, never shown as the message itself. Renders nothing when there is no detail.
 *
 * Aurelia C7 (R10 Minor 7): the disclosure itself is the one shared build (src/components/shared/DetailsDisclosure.tsx),
 * which Admin > Voices and the lesson monitor's privacy line use too. This name and its props stay, for every caller.
 */
export function ServerDetails({ detail, label = "Details", className }: { detail: string | null | undefined; label?: string; className?: string }) {
  return <DetailsDisclosure label={label} text={detail} className={className} />;
}
