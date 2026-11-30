/**
 * The school's mascot, Pip, on the sign-in brand panel (owner, 30 Nov 2026: he replaced the drawn exercise-book
 * mark and is animated everywhere he appears). Decorative: the school's name sits above him, so the picture has no
 * alt text. He pops in once, breathes and now and then hops, within the motion level and the loop limit of
 * PipImage (still at "calm" and "off", and for a device that asks for reduced motion). No storage is written.
 */
import { PipImage } from "@/components/fx/PipImage";
import { cn } from "@/lib/utils";

export function AuthMark({ className }: { className?: string }) {
  return <PipImage pose="hello" size={176} className={cn("block", className)} />;
}
