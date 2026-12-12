/**
 * One line of wall copy: English first, the Vietnamese beneath in the small type when the child's band (or the
 * device switch) asks for it. The twin of band/Bi.tsx for entries in src/lib/copy/studentWalls.ts.
 * C11 STU (R2 m12): drawn by the portal's one bilingual line, `BiLines` (band/Bi.tsx); its `{name}` values are filled
 * by the same `fill` as every other student line.
 */
import { cn } from "@/lib/utils";
import { fill, type CopyEntry } from "@/lib/copy/student";
import { BiLines } from "@/components/student/band/Bi";

export function BiText({
  entry,
  vars,
  className,
  viClassName,
  always,
  viFirst,
}: {
  entry: CopyEntry;
  vars?: Record<string, string | number>;
  className?: string;
  viClassName?: string;
  /** show the Vietnamese whatever the band: for a page that was bilingual for everyone before the bands */
  always?: boolean;
  viFirst?: boolean;
}) {
  return (
    <BiLines
      en={fill(entry.en, vars)}
      vi={fill(entry.vi, vars)}
      always={always}
      viFirst={viFirst}
      className={cn("inline-block break-words", className)}
      viClassName={viClassName}
    />
  );
}
