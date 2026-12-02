/**
 * Class highlights words, from the copy file (src/lib/copy/classHighlights.ts): English as the line, the
 * Vietnamese beneath it at caption size with lang="vi". Nothing here is inline text of the page's own.
 */
import { hlEn, hlVi } from "@/lib/copy/classHighlights";
import { cn } from "@/lib/utils";

type Vars = Record<string, string | number>;

/** English, then the Vietnamese under it (for a sentence or a label in the page). */
export function Bi({ k, vars, className, viClassName }: { k: string; vars?: Vars; className?: string; viClassName?: string }) {
  return (
    <>
      <span className={className}>{hlEn(k, vars)}</span>
      <span lang="vi" className={cn("block text-hec-caption text-hec-ink-soft", viClassName)}>{hlVi(k, vars)}</span>
    </>
  );
}

/** The same inside a button: centred, the Vietnamese smaller beneath (the pattern of the video recorder's buttons). */
export function BiLabel({ k, vars }: { k: string; vars?: Vars }) {
  return (
    <span className="flex flex-col items-center leading-tight">
      <span>{hlEn(k, vars)}</span>
      <span lang="vi" className="text-hec-caption font-normal opacity-80">{hlVi(k, vars)}</span>
    </span>
  );
}
