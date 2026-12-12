/**
 * One line of the "looking" copy (the `lk.*` keys and any other key of src/lib/copy/student.ts): English, with the
 * Vietnamese beneath when the child's band or the device switch asks for it, or always (`always`) on a page that is
 * read by parents too, such as the class reports. Same rule as band/Bi, with the `always` switch that one lacks.
 * C11 STU (R2 m12): drawn by the portal's one bilingual line, `BiLines` (band/Bi.tsx).
 */
import { cn } from "@/lib/utils";
import { fill, studentCopy, type StudentCopyKey } from "@/lib/copy/student";
import { BiLines } from "@/components/student/band/Bi";

export function LkText({
  k,
  vars,
  always,
  viFirst,
  className,
  viClassName,
}: {
  k: StudentCopyKey;
  vars?: Record<string, string | number>;
  always?: boolean;
  viFirst?: boolean;
  className?: string;
  viClassName?: string;
}) {
  const entry = studentCopy[k];
  return (
    <BiLines
      en={fill(entry.en, vars)}
      vi={fill(entry.vi, vars)}
      always={always}
      viFirst={viFirst}
      className={cn("inline-block min-w-0 break-words", className)}
      viClassName={viClassName}
    />
  );
}
