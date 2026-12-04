/**
 * <Bi> for a copy entry that lives outside src/lib/copy/student.ts: a page area's own dictionary
 * (src/lib/copy/student<Area>.ts) passes the entry itself. English first, the Vietnamese beneath it in the small
 * type when the child's band (or the device switch) asks for it. docs/EXPERIENCE_DESIGN_BRIEF.md J2.
 * C11 STU (R2 m12): drawn by the portal's one bilingual line, `BiLines` (band/Bi.tsx).
 */
import { cn } from "@/lib/utils";
import { fill, type CopyEntry } from "@/lib/copy/student";
import { BiLines } from "@/components/student/band/Bi";

export function BiText({
  entry,
  vars,
  className,
  viClassName,
}: {
  entry: CopyEntry;
  vars?: Record<string, string | number>;
  className?: string;
  viClassName?: string;
}) {
  return (
    <BiLines en={fill(entry.en, vars)} vi={fill(entry.vi, vars)} className={cn("inline-block", className)} viClassName={viClassName} />
  );
}
