/**
 * One line of parent copy: the Vietnamese first, with the English beneath it in the small type.
 * Pass `vi={false}` for plain English.
 * `viVars` replaces `vars` on the Vietnamese line (a date there is written in numbers, never an English month name).
 * `inline` puts the English on the same line after a dot (short labels: badges, buttons, units).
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
  enClassName,
  viClassName,
}: {
  k: FamilyCopyKey;
  vars?: Record<string, string | number>;
  viVars?: Record<string, string | number>;
  vi?: boolean;
  inline?: boolean;
  className?: string;
  enClassName?: string;
  viClassName?: string;
}) {
  const entry = familyCopy[k];
  const enText = fill(entry.en, vars);
  const viText = fill(entry.vi, viVars ?? vars);
  const secondaryClass = enClassName ?? viClassName;
  if (inline) {
    return (
      <span className={className}>
        {vi ? (
          <>
            <span lang="vi">{viText}</span>
            <span className={cn("font-normal text-hec-ink-faint", secondaryClass)}>
              {" · "}
              {enText}
            </span>
          </>
        ) : (
          <span>{enText}</span>
        )}
      </span>
    );
  }
  return (
    <span className={cn("inline-block", className)}>
      {vi ? (
        <>
          <span lang="vi">{viText}</span>
          <span className={cn("block text-hec-small font-normal text-hec-ink-soft", secondaryClass)}>
            {enText}
          </span>
        </>
      ) : (
        <span>{enText}</span>
      )}
    </span>
  );
}

/** The Vietnamese and English of a key as one plain string ("Thử lại · Try again"), for props that take a string. */
export function biText(k: FamilyCopyKey, vars?: Record<string, string | number>): string {
  const entry = familyCopy[k];
  return `${fill(entry.vi, vars)} · ${fill(entry.en, vars)}`;
}
