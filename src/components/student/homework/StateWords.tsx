/**
 * The words of a homework's state badge and of its date line, in both languages where the child reads Vietnamese
 * (C8 STU, R11-STUDENT Y4, 2 Dec 2026). The young sheet's header was its one English-only part ("Graded", "Due Sun
 * 29 Nov") under a page where every other line has its Vietnamese beneath; the list's cards the same. For the bands
 * that read Vietnamese (`beneath`: always for Grade 1-3, a device switch for the older bands) the badge carries its
 * Vietnamese under its English inside the pill, and the date line its own beneath it, the date in the Vietnamese form
 * the graded result already uses ("Hạn nộp 29/11", "Đã chấm 2/12"). Otherwise exactly the English words as before.
 * Presentation only: the state and the date are `calmState` / `dateLine`'s (homeworkLook.ts).
 */
import { useCopy } from "@/lib/copy/useCopy";
import type { StudentCopyKey } from "@/lib/copy/student";
import type { LineSpec } from "./homeworkLook";

/** The badge's word (the child of a StatusBadge), with its Vietnamese beneath for the bands that read it (Vietnamese first for family). */
export function BadgeWords({ k }: { k: StudentCopyKey }) {
  const { en, vi, beneath, viFirst } = useCopy();
  if (!beneath) return <>{en(k)}</>;
  if (viFirst) {
    return (
      <span className="flex flex-col leading-tight">
        <span lang="vi">{vi(k)}</span>
        <span className="font-normal">{en(k)}</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col leading-tight">
      <span>{en(k)}</span>
      <span lang="vi" className="font-normal">{vi(k)}</span>
    </span>
  );
}

/** A date line's words, with its Vietnamese beneath in the caption for the bands that read it (Vietnamese first for family). */
export function DateWords({ line }: { line: LineSpec }) {
  const { en, vi, beneath, viFirst } = useCopy();
  if (!beneath) return <>{en(line.key, line.vars)}</>;
  if (viFirst) {
    return (
      <span className="flex min-w-0 flex-col">
        <span lang="vi">{vi(line.key, line.viVars ?? line.vars)}</span>
        <span className="text-hec-caption">{en(line.key, line.vars)}</span>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 flex-col">
      <span>{en(line.key, line.vars)}</span>
      <span lang="vi" className="text-hec-caption">{vi(line.key, line.viVars ?? line.vars)}</span>
    </span>
  );
}
