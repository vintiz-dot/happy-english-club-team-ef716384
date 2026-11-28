/**
 * One line of front-door copy: the English, with the Vietnamese beneath it in the small type. The same
 * recipe as FamilyBi (components/family/FamilyBi.tsx), local to the auth screens because they render
 * before anyone is signed in and must not depend on the age-band or family contexts.
 *
 * Use `authEn(key)` where only one language fits (an aria-label, a placeholder).
 */
import { cn } from "@/lib/utils";
import { fill } from "@/lib/copy/student";
import { authCopy, type AuthCopyKey } from "@/lib/copy/auth";

export interface BiText {
  en: string;
  vi: string;
}

export function authEn(k: AuthCopyKey, vars?: Record<string, string | number>): string {
  return fill(authCopy[k].en, vars);
}

export function authText(k: AuthCopyKey): BiText {
  return { en: authCopy[k].en, vi: authCopy[k].vi };
}

export function BiLine({
  k,
  text,
  vars,
  className,
  viClassName,
}: {
  /** a key of src/lib/copy/auth.ts */
  k?: AuthCopyKey;
  /** or a ready pair (an error worked out by authErrors.ts) */
  text?: BiText;
  vars?: Record<string, string | number>;
  className?: string;
  viClassName?: string;
}) {
  const entry: BiText | null = k ? authCopy[k] : text ?? null;
  if (!entry) return null;
  return (
    <span className={cn("inline-block min-w-0 max-w-full whitespace-normal break-words", className)}>
      <span className="block">{fill(entry.en, vars)}</span>
      {entry.vi ? (
        <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>
          {fill(entry.vi, vars)}
        </span>
      ) : null}
    </span>
  );
}
