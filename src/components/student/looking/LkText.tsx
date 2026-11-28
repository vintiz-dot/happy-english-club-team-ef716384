/**
 * One line of the "looking" copy (the `lk.*` keys and any other key of src/lib/copy/student.ts): English, with the
 * Vietnamese beneath when the child's band or the device switch asks for it, or always (`always`) on a page that is
 * read by parents too, such as the class reports. Same rule as band/Bi, with the `always` switch that one lacks.
 */
import { cn } from "@/lib/utils";
import { fill, studentCopy, type StudentCopyKey } from "@/lib/copy/student";
import { useAgeBand } from "@/hooks/useAgeBand";

export function LkText({
  k,
  vars,
  always,
  className,
  viClassName,
}: {
  k: StudentCopyKey;
  vars?: Record<string, string | number>;
  always?: boolean;
  className?: string;
  viClassName?: string;
}) {
  const { viBeneath } = useAgeBand();
  const entry = studentCopy[k];
  return (
    <span className={cn("inline-block min-w-0 break-words", className)}>
      <span>{fill(entry.en, vars)}</span>
      {(viBeneath || always) && (
        <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>
          {fill(entry.vi, vars)}
        </span>
      )}
    </span>
  );
}
