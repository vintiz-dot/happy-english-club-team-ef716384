/**
 * One line of parent copy: the English, with the Vietnamese beneath it in the small type (docs/EXPERIENCE_DESIGN_BRIEF.md
 * J2). Used on headings and on sentences about something that needs action; pass `vi={false}` for plain English.
 * `viVars` replaces `vars` on the Vietnamese line (a date there is written in numbers, never an English month name).
 * `inline` puts the Vietnamese on the same line after a dot (short labels: badges, buttons, units).
 */
import { cn } from "@/lib/utils";
import { fill } from "@/lib/copy/student";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";

export function FamilyBi({
  k,
  vars,
  viVars,
  vi = true,
  inline = false,
  className,
  viClassName,
}: {
  k: FamilyCopyKey;
  vars?: Record<string, string | number>;
  viVars?: Record<string, string | number>;
  vi?: boolean;
  inline?: boolean;
  className?: string;
  viClassName?: string;
}) {
  const entry = familyCopy[k];
  const viText = fill(entry.vi, viVars ?? vars);
  if (inline) {
    return (
      <span className={className}>
        <span>{fill(entry.en, vars)}</span>
        {vi && (
          <span lang="vi" className={cn("font-normal text-hec-ink-faint", viClassName)}>
            {" · "}
            {viText}
          </span>
        )}
      </span>
    );
  }
  return (
    <span className={cn("inline-block", className)}>
      <span>{fill(entry.en, vars)}</span>
      {vi && (
        <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>
          {viText}
        </span>
      )}
    </span>
  );
}

/** The English and Vietnamese of a key as one plain string ("Try again · Thử lại"), for props that take a string. */
export function biText(k: FamilyCopyKey, vars?: Record<string, string | number>): string {
  const entry = familyCopy[k];
  return `${fill(entry.en, vars)} · ${fill(entry.vi, vars)}`;
}
