/**
 * One line of student copy, English first and the Vietnamese beneath it in the small type when the child's band
 * (or the device switch) asks for it. docs/EXPERIENCE_DESIGN_BRIEF.md J2.
 *
 * C11 STU (R2 m12, carried to R14: "five bilingual components"): `BiLines` below is the ONE place the student portal
 * draws a bilingual line: the rule (the band's `viBeneath`, or `always` on a page every reader gets in both languages)
 * and the markup (the Vietnamese a block beneath, `lang="vi"`, small and soft). `Bi` (keys of student.ts),
 * `band/BiText` and `walls/BiText` (an entry of a page area's own dictionary), `lessons/BiText` (studentLessons.ts) and
 * `looking/LkText` are now only the ways to look a line up; each draws through `BiLines`, so they can no longer drift.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fill, studentCopy, type StudentCopyKey } from "@/lib/copy/student";
import { useAgeBand } from "@/hooks/useAgeBand";

/** The Vietnamese line under the English: a block, the small type, soft ink (each caller may size it). */
export const VI_BENEATH = "block text-hec-small font-normal text-hec-ink-soft";

/** The one bilingual line: `en`, then `vi` beneath when the band reads it (or `always`), or `vi` first for family viewers. */
export function BiLines({
  en,
  vi,
  always = false,
  viFirst,
  className,
  viClassName,
}: {
  en: ReactNode;
  vi: ReactNode;
  /** show the Vietnamese whatever the band (a page every reader gets in both languages) */
  always?: boolean;
  /** show Vietnamese first and English beneath (defaults to `useAgeBand().viFirst`, true for family logins) */
  viFirst?: boolean;
  className?: string;
  viClassName?: string;
}) {
  const { viBeneath, viFirst: bandViFirst } = useAgeBand();
  const showVi = viBeneath || always;
  const leadVi = (viFirst ?? bandViFirst ?? false) && showVi;
  if (leadVi) {
    return (
      <span className={className}>
        <span lang="vi">{vi}</span>
        <span className={cn(VI_BENEATH, viClassName)}>
          {en}
        </span>
      </span>
    );
  }
  return (
    <span className={className}>
      <span>{en}</span>
      {showVi && (
        <span lang="vi" className={cn(VI_BENEATH, viClassName)}>
          {vi}
        </span>
      )}
    </span>
  );
}

export function Bi({
  k,
  vars,
  className,
  viClassName,
}: {
  k: StudentCopyKey;
  vars?: Record<string, string | number>;
  className?: string;
  viClassName?: string;
}) {
  const entry = studentCopy[k];
  return (
    <BiLines en={fill(entry.en, vars)} vi={fill(entry.vi, vars)} className={cn("inline-block", className)} viClassName={viClassName} />
  );
}
